import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type {
  CourseChapterBlock,
  CourseDocumentUnit,
  CourseSourceItem,
  QuizQuestion,
} from "@/types/quiz";
import {
  formatSourceRangeLabel,
  parseCourseContentIntoUnits,
  resolveSourceAnchorUnit,
  sanitizeChapterTitleDisplay,
} from "@/lib/qcmPedagogyEngine";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Lock,
  Quote,
  Search,
  X,
} from "lucide-react";

interface SyncedCourseViewerProps {
  isOpen: boolean;
  onClose: () => void;
  course: CourseSourceItem | null;
  chapters: CourseChapterBlock[];
  activeChapterIndex?: number;
  activeQuestion: QuizQuestion | null;
  activeQuestionNumber: number;
  isQuestionValidated: boolean;
  examMode: boolean;
  /** Incrémenté lorsque l'utilisateur clique explicitement sur « Voir dans le cours » */
  syncRequestNonce: number;
  requestedUnitIndex: number | null;
  requestedQuote: string | null;
}

function normalizeForMatch(raw: string): string {
  return (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Surligne un extrait verbatim (ou terme de recherche) dans un paragraphe
 * sans casser la typographie ni injecter de HTML brut.
 */
function renderHighlightedParagraph(
  paragraph: string,
  highlightQuote: string | null,
  searchQuery: string
): { node: React.ReactNode; matchedAnchor: boolean } {
  const cleanSearch = searchQuery.trim();
  if (cleanSearch.length >= 2) {
    const escaped = cleanSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = paragraph.split(new RegExp(`(${escaped})`, "gi"));
    if (parts.length > 1) {
      return {
        matchedAnchor: false,
        node: parts.map((part, i) =>
          i % 2 === 1 ? (
            <mark
              key={i}
              className="rounded bg-amber-500/25 px-0.5 font-medium text-foreground"
            >
              {part}
            </mark>
          ) : (
            <React.Fragment key={i}>{part}</React.Fragment>
          )
        ),
      };
    }
  }

  const quote = (highlightQuote || "").trim();
  if (quote.length < 8) {
    return { node: paragraph, matchedAnchor: false };
  }

  // 1. Correspondance directe (insensible à la casse)
  const lowerPara = paragraph.toLowerCase();
  const lowerQuote = quote.toLowerCase();
  const directIdx = lowerPara.indexOf(lowerQuote);
  if (directIdx !== -1) {
    const before = paragraph.slice(0, directIdx);
    const hit = paragraph.slice(directIdx, directIdx + quote.length);
    const after = paragraph.slice(directIdx + quote.length);
    return {
      matchedAnchor: true,
      node: (
        <>
          {before}
          <mark
            data-source-highlight="true"
            className="rounded bg-primary/15 px-1 py-0.5 font-medium text-foreground ring-1 ring-primary/30"
          >
            {hit}
          </mark>
          {after}
        </>
      ),
    };
  }

  // 2. Correspondance souple par phrase sur les mots significatifs (>= 4 lettres)
  const quoteTokens = Array.from(
    new Set(normalizeForMatch(quote).split(" ").filter((t) => t.length >= 4))
  );
  if (quoteTokens.length >= 2) {
    const sentences = paragraph.split(/(?<=[.!?;:])\s+/);
    let bestIdx = -1;
    let bestScore = 0;
    sentences.forEach((sentence, idx) => {
      const normSent = normalizeForMatch(sentence);
      let hits = 0;
      for (const tok of quoteTokens) {
        if (normSent.includes(tok)) hits++;
      }
      const ratio = hits / quoteTokens.length;
      if (hits >= 2 && ratio > bestScore) {
        bestScore = ratio;
        bestIdx = idx;
      }
    });

    if (bestIdx !== -1 && bestScore >= 0.45) {
      return {
        matchedAnchor: true,
        node: sentences.map((sent, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 ? " " : ""}
            {idx === bestIdx ? (
              <mark
                data-source-highlight="true"
                className="rounded bg-primary/15 px-1 py-0.5 font-medium text-foreground ring-1 ring-primary/30"
              >
                {sent}
              </mark>
            ) : (
              sent
            )}
          </React.Fragment>
        )),
      };
    }
  }

  return { node: paragraph, matchedAnchor: false };
}

export const SyncedCourseViewer: React.FC<SyncedCourseViewerProps> = ({
  isOpen,
  onClose,
  course,
  chapters,
  activeChapterIndex,
  activeQuestion,
  activeQuestionNumber,
  isQuestionValidated,
  examMode,
  syncRequestNonce,
  requestedUnitIndex,
  requestedQuote,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const allUnits: CourseDocumentUnit[] = useMemo(() => {
    if (!course) return [];
    if (course.documentUnits && course.documentUnits.length > 0) {
      return course.documentUnits;
    }
    return parseCourseContentIntoUnits(course.content);
  }, [course]);

  const activeChapter = useMemo(() => {
    if (typeof activeChapterIndex !== "number") return null;
    return chapters[activeChapterIndex] || null;
  }, [chapters, activeChapterIndex]);

  const hasPdfPreview = Boolean(
    course?.sourceFileUrl &&
      (!course.sourceFileMime || course.sourceFileMime.includes("pdf"))
  );

  const [viewMode, setViewMode] = useState<"structured" | "pdf">("structured");
  const [scope, setScope] = useState<"chapter" | "all">("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUnitIndex, setSelectedUnitIndex] = useState<number>(() =>
    allUnits[0]?.unitIndex ?? 1
  );

  // Permet de filtrer sur la partie en cours si elle couvre un sous-ensemble réel du cours
  const hasScopedChapterRange = useMemo(() => {
    if (!activeChapter?.sourceRange || allUnits.length <= 1) return false;
    const { startUnit, endUnit } = activeChapter.sourceRange;
    const subsetCount = allUnits.filter(
      (u) => u.unitIndex >= startUnit && u.unitIndex <= endUnit
    ).length;
    return subsetCount > 0 && subsetCount < allUnits.length;
  }, [activeChapter, allUnits]);

  const visibleUnits = useMemo(() => {
    let base = allUnits;
    if (scope === "chapter" && hasScopedChapterRange && activeChapter?.sourceRange) {
      const { startUnit, endUnit } = activeChapter.sourceRange;
      base = allUnits.filter((u) => u.unitIndex >= startUnit && u.unitIndex <= endUnit);
    }
    const q = normalizeForMatch(searchQuery);
    if (q.length >= 2) {
      return base.filter((u) =>
        normalizeForMatch(`${u.label} ${u.heading || ""} ${u.text}`).includes(q)
      );
    }
    return base;
  }, [allUnits, scope, hasScopedChapterRange, activeChapter, searchQuery]);

  // Unité ancrée à la question active (uniquement visible une fois la question validée hors mode examen)
  const anchoredUnitIndex = useMemo(() => {
    if (examMode || !isQuestionValidated || !activeQuestion) return null;
    return resolveSourceAnchorUnit(allUnits, activeQuestion.sourceAnchor, activeChapter);
  }, [examMode, isQuestionValidated, activeQuestion, allUnits, activeChapter]);

  const activeHighlightQuote = useMemo(() => {
    if (examMode || !isQuestionValidated) return null;
    return requestedQuote || activeQuestion?.sourceAnchor?.exactQuote || null;
  }, [examMode, isQuestionValidated, requestedQuote, activeQuestion]);

  // Réinitialise le mode PDF si le cours actif ne dispose pas d'un fichier PDF en session
  useEffect(() => {
    if (!hasPdfPreview && viewMode === "pdf") {
      setViewMode("structured");
    }
  }, [hasPdfPreview, viewMode]);

  // Auto-synchronisation lorsque l'utilisateur clique « Voir dans le cours »
  useEffect(() => {
    if (!isOpen || examMode || syncRequestNonce === 0) return;
    const target =
      requestedUnitIndex ??
      anchoredUnitIndex ??
      activeChapter?.sourceRange?.startUnit ??
      allUnits[0]?.unitIndex ??
      1;
    if (scope === "chapter" && hasScopedChapterRange && activeChapter?.sourceRange) {
      if (
        target < activeChapter.sourceRange.startUnit ||
        target > activeChapter.sourceRange.endUnit
      ) {
        setScope("all");
      }
    }
    setSearchQuery("");
    setSelectedUnitIndex(target);
  }, [
    syncRequestNonce,
    requestedUnitIndex,
    anchoredUnitIndex,
    activeChapter,
    allUnits,
    examMode,
    hasScopedChapterRange,
    isOpen,
    scope,
  ]);

  // Synchronisation automatique fluide à chaque changement de question validée
  useEffect(() => {
    if (!isOpen || examMode) return;
    if (anchoredUnitIndex !== null) {
      setSelectedUnitIndex(anchoredUnitIndex);
      return;
    }
    if (
      activeChapter?.sourceRange &&
      allUnits.some((u) => u.unitIndex === activeChapter.sourceRange!.startUnit)
    ) {
      const inChapter =
        selectedUnitIndex >= activeChapter.sourceRange.startUnit &&
        selectedUnitIndex <= activeChapter.sourceRange.endUnit;
      if (!inChapter) {
        setSelectedUnitIndex(activeChapter.sourceRange.startUnit);
      }
    } else if (allUnits.length > 0 && !allUnits.some((u) => u.unitIndex === selectedUnitIndex)) {
      setSelectedUnitIndex(allUnits[0].unitIndex);
    }
  }, [
    isOpen,
    examMode,
    anchoredUnitIndex,
    activeQuestion?.id,
    activeChapter,
    allUnits,
    selectedUnitIndex,
  ]);

  // Défilement automatique vers le passage surligné lorsqu'on arrive sur l'unité ancrée
  useEffect(() => {
    if (!isOpen || examMode || viewMode !== "structured") return;
    const timer = window.setTimeout(() => {
      const container = bodyScrollRef.current;
      if (!container) return;
      const mark = container.querySelector<HTMLElement>('[data-source-highlight="true"]');
      if (mark) {
        mark.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center" });
      } else {
        container.scrollTop = 0;
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, examMode, viewMode, selectedUnitIndex, activeHighlightQuote, prefersReducedMotion]);

  // Ferme le tiroir mobile/tablette avec Échap
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (searchOpen && searchQuery) {
          setSearchQuery("");
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, searchOpen, searchQuery]);

  const currentUnitPos = visibleUnits.findIndex((u) => u.unitIndex === selectedUnitIndex);
  const resolvedPos = currentUnitPos >= 0 ? currentUnitPos : 0;
  const currentUnit = visibleUnits[resolvedPos] || allUnits[0] || null;

  const ownerChapter = useMemo(() => {
    if (!currentUnit || chapters.length === 0) return null;
    return (
      chapters.find(
        (ch) =>
          ch.sourceRange &&
          currentUnit.unitIndex >= ch.sourceRange.startUnit &&
          currentUnit.unitIndex <= ch.sourceRange.endUnit
      ) || null
    );
  }, [chapters, currentUnit]);

  const paragraphs = useMemo(() => {
    if (!currentUnit?.text) return [];
    return currentUnit.text
      .split(/\n{2,}|\n/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
  }, [currentUnit]);

  if (!isOpen) return null;

  const canGoPrev = resolvedPos > 0;
  const canGoNext = resolvedPos + 1 < visibleUnits.length;

  const unitKindTitle =
    currentUnit?.kind === "slide"
      ? "Diapositive"
      : currentUnit?.kind === "page"
      ? "Page"
      : "Section";

  const isSyncedToActiveAnchor =
    Boolean(currentUnit && anchoredUnitIndex !== null && currentUnit.unitIndex === anchoredUnitIndex);

  const panelBody = (
    <div
      data-synced-course-viewer="true"
      className="flex h-full flex-col overflow-hidden bg-card text-foreground"
    >
      {/* En-tête éditorial compact */}
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">
              {course?.title || "Support de cours"}
            </h2>
            <p className="truncate text-xs text-muted-foreground tabular-nums">
              {allUnits.length > 0
                ? `${allUnits.length} ${
                    allUnits[0].kind === "slide"
                      ? "diapositives"
                      : allUnits[0].kind === "page"
                      ? "pages"
                      : "sections"
                  }`
                : "Support texte"}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!examMode && viewMode === "structured" && allUnits.length > 0 && (
            <button
              type="button"
              aria-label={searchOpen ? "Fermer la recherche dans le cours" : "Rechercher dans le cours"}
              aria-pressed={searchOpen}
              onClick={() => {
                setSearchOpen((v) => {
                  const next = !v;
                  if (next) {
                    window.setTimeout(() => searchInputRef.current?.focus(), 40);
                  } else {
                    setSearchQuery("");
                  }
                  return next;
                });
              }}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                searchOpen
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la visionneuse du cours"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-[background-color,color,transform] duration-150 ease-out hover:bg-secondary hover:text-foreground active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Verrouillage honnête en Mode Examen */}
      {examMode ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            Support masqué en mode examen
          </p>
          <p className="mt-1.5 max-w-[32ch] text-xs leading-relaxed text-muted-foreground">
            Le polycopié se déverrouille automatiquement dès la fin de l'épreuve chronométrée pour la correction.
          </p>
        </div>
      ) : !course || allUnits.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            Support source indisponible
          </p>
          <p className="mt-1.5 max-w-[34ch] text-xs leading-relaxed text-muted-foreground">
            Le texte d'origine de cette série n'est plus dans votre bibliothèque locale.
          </p>
        </div>
      ) : (
        <>
          {/* Barre de contrôles synchronisée (Mode PDF/Texte + Portée + Recherche) */}
          <div className="space-y-2.5 border-b border-border bg-secondary/25 px-4 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {hasPdfPreview ? (
                <div
                  role="tablist"
                  aria-label="Format de lecture du support"
                  className="inline-flex rounded-lg border border-border bg-background p-0.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === "structured"}
                    onClick={() => setViewMode("structured")}
                    className={`min-h-[30px] rounded-md px-2.5 text-xs font-medium transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      viewMode === "structured"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Slides & Repères
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === "pdf"}
                    onClick={() => setViewMode("pdf")}
                    className={`min-h-[30px] rounded-md px-2.5 text-xs font-medium transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      viewMode === "pdf"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    PDF original
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {currentUnit && (
                    <span className="font-mono-metric font-semibold text-foreground tabular-nums">
                      {unitKindTitle} {currentUnit.unitIndex} / {allUnits[allUnits.length - 1].unitIndex}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                {hasScopedChapterRange && viewMode === "structured" && (
                  <div
                    role="tablist"
                    aria-label="Portée du cours affiché"
                    className="inline-flex rounded-lg border border-border bg-background p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scope === "chapter"}
                      onClick={() => setScope("chapter")}
                      className={`min-h-[28px] rounded-md px-2 text-[11px] font-medium transition-[background-color,color] duration-150 ${
                        scope === "chapter"
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Cette partie
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={scope === "all"}
                      onClick={() => setScope("all")}
                      className={`min-h-[28px] rounded-md px-2 text-[11px] font-medium transition-[background-color,color] duration-150 ${
                        scope === "all"
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Tout
                    </button>
                  </div>
                )}

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!canGoPrev}
                    aria-label={`${unitKindTitle} précédente`}
                    onClick={() => {
                      if (canGoPrev) setSelectedUnitIndex(visibleUnits[resolvedPos - 1].unitIndex);
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.96] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={!canGoNext}
                    aria-label={`${unitKindTitle} suivante`}
                    onClick={() => {
                      if (canGoNext) setSelectedUnitIndex(visibleUnits[resolvedPos + 1].unitIndex);
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary active:scale-[0.96] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Recherche inline */}
            {searchOpen && viewMode === "structured" && (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="synced-course-viewer-search"
                  name="courseSearch"
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un seuil, un terme ou une diapo…"
                  aria-label="Rechercher dans le support du cours"
                  className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Effacer la recherche"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            {/* Rail numérique d'accès direct aux diapositives / pages */}
            {visibleUnits.length > 1 && (
              <div
                role="navigation"
                aria-label="Navigation directe par diapositive ou page"
                className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar"
              >
                {visibleUnits.map((unit) => {
                  const isCurrent = currentUnit?.unitIndex === unit.unitIndex;
                  const isAnchor = anchoredUnitIndex === unit.unitIndex;
                  return (
                    <button
                      key={unit.unitIndex}
                      type="button"
                      aria-current={isCurrent ? "page" : undefined}
                      title={unit.heading ? `${unit.label} — ${unit.heading}` : unit.label}
                      onClick={() => setSelectedUnitIndex(unit.unitIndex)}
                      className={`inline-flex h-7 min-w-[30px] shrink-0 items-center justify-center rounded-md border px-1.5 font-mono-metric text-[11px] font-medium tabular-nums transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        isCurrent
                          ? "border-primary bg-primary text-primary-foreground"
                          : isAnchor
                          ? "border-primary/60 bg-primary/10 text-primary font-semibold"
                          : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                      }`}
                    >
                      {unit.unitIndex}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Corps principal : PDF original synchronisé OU lecteur structuré avec surlignage verbatim */}
          {viewMode === "pdf" && hasPdfPreview && course.sourceFileUrl ? (
            <div className="flex flex-1 flex-col bg-secondary/20">
              <div className="flex items-center justify-between border-b border-border px-4 py-2 text-xs text-muted-foreground">
                <span className="font-mono-metric tabular-nums">
                  Page {currentUnit?.unitIndex || 1} synchronisée
                </span>
                <a
                  href={`${course.sourceFileUrl}#page=${currentUnit?.unitIndex || 1}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline underline-offset-4"
                >
                  <span>Ouvrir plein écran</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
              <iframe
                key={`${course.sourceFileUrl}#page=${currentUnit?.unitIndex || 1}`}
                src={`${course.sourceFileUrl}#page=${currentUnit?.unitIndex || 1}&view=FitH`}
                title={`${course.title} — Page ${currentUnit?.unitIndex || 1}`}
                className="h-full w-full flex-1 border-0 bg-background"
              />
            </div>
          ) : (
            <div
              ref={bodyScrollRef}
              className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
            >
              {visibleUnits.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Aucun passage trouvé pour « {searchQuery} ».
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-xs font-medium text-primary underline underline-offset-4"
                  >
                    Réinitialiser la recherche
                  </button>
                </div>
              ) : (
                currentUnit && (
                  <>
                    {/* Bandeau d'ancrage lorsqu'une question validée pointe sur cette diapo/page */}
                    {isSyncedToActiveAnchor && activeHighlightQuote && (
                      <div className="rounded-xl bg-primary/10 px-3.5 py-2.5 text-xs">
                        <div className="flex items-center gap-1.5 font-semibold text-primary">
                          <Quote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Passage cité pour Q{activeQuestionNumber}</span>
                        </div>
                        <p className="mt-1 italic leading-relaxed text-foreground/90">
                          « {activeHighlightQuote} »
                        </p>
                      </div>
                    )}

                    {/* En-tête de la diapositive / page courante */}
                    <div className="space-y-1 border-b border-border/80 pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="font-mono-metric font-semibold text-foreground tabular-nums">
                          {currentUnit.label}
                        </span>
                        {ownerChapter && (
                          <span className="truncate text-[11px] text-muted-foreground">
                            Partie {ownerChapter.index + 1} — {sanitizeChapterTitleDisplay(ownerChapter.title)}
                            {ownerChapter.sourceRange
                              ? ` (${formatSourceRangeLabel(ownerChapter.sourceRange)})`
                              : ""}
                          </span>
                        )}
                      </div>
                      {currentUnit.heading &&
                        normalizeForMatch(currentUnit.heading) !==
                          normalizeForMatch(currentUnit.label) && (
                          <h3 className="text-base font-semibold leading-snug text-foreground">
                            {currentUnit.heading}
                          </h3>
                        )}
                    </div>

                    {/* Texte de la diapositive / page avec mesure de lecture confortable */}
                    <div className="space-y-3 text-sm leading-[1.7] text-foreground/95">
                      {paragraphs.map((para, idx) => {
                        const { node } = renderHighlightedParagraph(
                          para,
                          isSyncedToActiveAnchor ? activeHighlightQuote : null,
                          searchQuery
                        );
                        const isBullet = /^[-•–▪▸*]\s+/.test(para);
                        return (
                          <p
                            key={idx}
                            className={
                              isBullet
                                ? "pl-3 text-[13.5px] leading-[1.65] text-foreground/90"
                                : "max-w-[65ch] break-words"
                            }
                          >
                            {node}
                          </p>
                        );
                      })}
                    </div>

                    {/* Raccourci retour à la source ancrée si l'étudiant a navigué sur une autre diapo */}
                    {anchoredUnitIndex !== null &&
                      currentUnit.unitIndex !== anchoredUnitIndex && (
                        <div className="border-t border-border pt-3">
                          <button
                            type="button"
                            onClick={() => setSelectedUnitIndex(anchoredUnitIndex)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-primary/10 px-3 text-xs font-semibold text-primary transition-[background-color,transform] duration-150 hover:bg-primary/15 active:scale-[0.98]"
                          >
                            <Quote className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              Revenir à la source de Q{activeQuestionNumber} ({unitKindTitle}{" "}
                              {anchoredUnitIndex})
                            </span>
                          </button>
                        </div>
                      )}
                  </>
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <>
      {/* DESKTOP (>= 1280px) : Panneau latéral fixe synchronisé (Split-Pane sans écraser la carte) */}
      <AnimatePresence initial={false}>
        <motion.aside
          key="desktop-synced-viewer"
          aria-label="Visionneuse synchronisée du support de cours"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
          transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          className="hidden xl:block sticky top-[72px] h-[calc(100dvh-5.5rem)] w-[430px] shrink-0 overflow-hidden rounded-2xl border border-border shadow-[0_12px_32px_-16px_rgba(24,23,21,0.16)]"
        >
          {panelBody}
        </motion.aside>
      </AnimatePresence>

      {/* TABLET & MOBILE (< 1280px) : Tiroir latéral fluide (z-50 + scrim + Échap) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Visionneuse synchronisée du support de cours"
        className="fixed inset-0 z-50 flex justify-end xl:hidden"
      >
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 bg-foreground/25 backdrop-blur-[2px]"
        />
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: "100%" }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: "100%" }}
          transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
          className="relative z-10 h-full w-full max-w-[440px] border-l border-border bg-card shadow-2xl"
        >
          {panelBody}
        </motion.div>
      </div>
    </>
  );
};
