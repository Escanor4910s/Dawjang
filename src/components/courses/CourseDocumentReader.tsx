// src/components/courses/CourseDocumentReader.tsx
// Lecteur de cours immersif sans boîte modale (flou d'arrière-plan façon Craft / Apple Preview / Readwise) :
// Reconstruit fidèlement les diapositives et pages du professeur (titres, sous-titres, listes, paragraphes
// recollés sans sauts de ligne parasites), navigation clavier ←/→ en mode Diapos, sommaire latéral
// et recherche déroulante en tapis.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Award,
  BookOpen,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  ListTree,
  MoreHorizontal,
  Pencil,
  Presentation,
  ScrollText,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ExpandableSearch } from "@/components/ui/ExpandableSearch";
import {
  parseCourseDocument,
  type CourseDocumentBlock,
  type CourseDocumentPage,
} from "@/lib/courseDocumentFormatter";
import { cn } from "@/lib/utils";

export interface CourseReaderCourse {
  id: string;
  title: string;
  subject: string;
  content: string;
  wordCount?: number;
}

interface CourseDocumentReaderProps {
  course: CourseReaderCourse | null;
  objectives: string[];
  isMastered: boolean;
  onClose: () => void;
  onSaveMetadata: (id: string, title: string, subject: string) => Promise<void>;
  onDelete: (id: string) => void;
  onToggleMastered: () => void;
  onLaunchSummary: (e?: React.MouseEvent) => void;
  onLaunchQcm: (e?: React.MouseEvent) => void;
  onLaunchRemFlashcards?: (e?: React.MouseEvent) => void;
  onLaunchFlashcards: (e?: React.MouseEvent) => void;
}

function highlightText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={idx}
        className="rounded px-0.5 bg-primary/20 text-foreground font-medium"
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
}

function pageMatchesQuery(page: CourseDocumentPage, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (page.title?.toLowerCase().includes(q)) return true;
  if (page.label.toLowerCase().includes(q)) return true;
  return page.blocks.some((b) => {
    if (b.text?.toLowerCase().includes(q)) return true;
    return b.items?.some((it) => it.toLowerCase().includes(q)) ?? false;
  });
}

const BlockRenderer: React.FC<{
  block: CourseDocumentBlock;
  query: string;
  isSlideMode: boolean;
}> = ({ block, query, isSlideMode }) => {
  if (block.kind === "heading" && block.text) {
    return (
      <h3
        className={cn(
          "font-display font-semibold tracking-tight text-foreground pt-3 first:pt-0",
          isSlideMode ? "text-[18px] leading-snug" : "text-[17px] leading-snug border-b border-border/60 pb-1.5"
        )}
      >
        {highlightText(block.text, query)}
      </h3>
    );
  }

  if (block.kind === "subheading" && block.text) {
    return (
      <h4 className="font-display text-[15px] font-semibold text-foreground/95 pt-2">
        {highlightText(block.text, query)}
      </h4>
    );
  }

  if (block.kind === "callout" && block.text) {
    return (
      <div className="rounded-xl border border-primary/25 bg-primary/[0.06] px-4 py-3 text-[14px] leading-relaxed text-foreground">
        {highlightText(block.text, query)}
      </div>
    );
  }

  if (block.kind === "list" && block.items && block.items.length > 0) {
    return (
      <ul className="space-y-2 pl-5 list-disc marker:text-primary/70 text-[14.5px] leading-[1.68] text-foreground/90">
        {block.items.map((item, idx) => (
          <li key={idx} className="pl-0.5">
            {highlightText(item, query)}
          </li>
        ))}
      </ul>
    );
  }

  if (block.text) {
    return (
      <p className="text-[15px] leading-[1.75] text-foreground/90 text-pretty">
        {highlightText(block.text, query)}
      </p>
    );
  }

  return null;
};

export const CourseDocumentReader: React.FC<CourseDocumentReaderProps> = ({
  course,
  objectives,
  isMastered,
  onClose,
  onSaveMetadata,
  onDelete,
  onToggleMastered,
  onLaunchSummary,
  onLaunchQcm,
  onLaunchRemFlashcards,
  onLaunchFlashcards,
}) => {
  const reducedMotion = Boolean(useReducedMotion());
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"document" | "slides">("document");
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [showOutline, setShowOutline] = useState(false);
  const [editingMeta, setEditingMeta] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftSubject, setDraftSubject] = useState("");
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const parsed = useMemo(
    () => parseCourseDocument(course?.content || ""),
    [course?.content]
  );

  const courseId = course?.id ?? null;

  // Initialise le mode optimal à l'ouverture du cours
  useEffect(() => {
    if (!courseId) return;
    setSearchQuery("");
    setEditingMeta(false);
    setActiveSlideIdx(0);
    setViewMode(parsed.isSlideDeck && parsed.pages.length > 1 ? "slides" : "document");
    setShowOutline(parsed.pages.length > 2);
  }, [courseId, parsed.isSlideDeck, parsed.pages.length]);

  const visiblePages = useMemo(
    () => parsed.pages.filter((p) => pageMatchesQuery(p, searchQuery)),
    [parsed.pages, searchQuery]
  );

  // Borne l'index de diapositive active lorsque la recherche filtre les pages
  useEffect(() => {
    if (activeSlideIdx >= visiblePages.length && visiblePages.length > 0) {
      setActiveSlideIdx(0);
    }
  }, [activeSlideIdx, visiblePages.length]);

  // Raccourcis clavier (Esc pour fermer, ←/→ pour naviguer entre diapositives)
  useEffect(() => {
    if (!course) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingMeta) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (viewMode === "slides" && e.key === "ArrowRight") {
        e.preventDefault();
        setActiveSlideIdx((i) => Math.min(visiblePages.length - 1, i + 1));
      } else if (viewMode === "slides" && e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveSlideIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [course, editingMeta, onClose, viewMode, visiblePages.length]);

  // Verrouille le scroll arrière-plan tant que le lecteur est ouvert
  useEffect(() => {
    if (!course || typeof document === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    const mainEl = document.querySelector<HTMLElement>('[data-app-scroll-container="true"]');
    const prevMainOverflow = mainEl?.style.overflowY ?? "";
    document.body.style.overflow = "hidden";
    if (mainEl) mainEl.style.overflowY = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      if (mainEl) mainEl.style.overflowY = prevMainOverflow;
    };
  }, [course]);

  const jumpToPage = (idx: number) => {
    if (viewMode === "slides") {
      setActiveSlideIdx(idx);
      return;
    }
    const target = scrollContainerRef.current?.querySelector<HTMLElement>(
      `[data-course-page-idx="${idx}"]`
    );
    target?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {course && (
        <motion.div
          key={course.id}
          role="dialog"
          aria-modal="true"
          aria-label={`Lecture du cours : ${course.title}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          onClick={onClose}
          className="fixed inset-0 z-[75] flex flex-col bg-background/85 backdrop-blur-xl"
        >
          {/* BARRE FLOTTANTE SUPÉRIEURE ÉPURÉE */}
          <header
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 border-b border-border/70 bg-card/85 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md"
          >
            <div className="mx-auto flex h-14 max-w-[1220px] items-center justify-between gap-3 px-4 sm:px-6">
              {/* Gauche : Retour + Titre & Matière */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer le lecteur"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-background text-muted-foreground transition-[color,background-color,transform] duration-150 hover:bg-secondary hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>

                {editingMeta ? (
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                    <Input
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      placeholder="Titre du cours"
                      className="h-8 max-w-xs text-xs font-medium"
                    />
                    <Input
                      value={draftSubject}
                      onChange={(e) => setDraftSubject(e.target.value)}
                      placeholder="Matière"
                      list="dawjang-subjects-datalist"
                      className="h-8 w-36 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={async () => {
                        await onSaveMetadata(course.id, draftTitle, draftSubject);
                        setEditingMeta(false);
                      }}
                      className="h-8 rounded-lg text-xs"
                    >
                      Enregistrer
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingMeta(false)}
                      className="h-8 rounded-lg text-xs"
                    >
                      Annuler
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="hidden sm:inline-flex shrink-0 items-center rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {course.subject}
                    </span>
                    <h2 className="truncate font-display text-[15px] font-semibold tracking-tight text-foreground">
                      {course.title}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftTitle(course.title);
                        setDraftSubject(course.subject);
                        setEditingMeta(true);
                      }}
                      aria-label="Modifier le titre ou la matière"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {/* Droite : Recherche loupe + Switch Document/Diapos + Sommaire + Actions */}
              <div className="flex items-center gap-1.5 shrink-0">
                <ExpandableSearch
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Chercher dans le cours…"
                  ariaLabel="Rechercher dans ce cours"
                  align="right"
                  expandedWidthClass="w-[180px] sm:w-[230px]"
                />

                {parsed.isMultiPage && (
                  <div
                    role="tablist"
                    aria-label="Format de lecture"
                    className="hidden sm:inline-flex items-center rounded-xl border border-border/80 bg-secondary/60 p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewMode === "document"}
                      onClick={() => setViewMode("document")}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors",
                        viewMode === "document"
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <ScrollText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Continu</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewMode === "slides"}
                      onClick={() => setViewMode("slides")}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors",
                        viewMode === "slides"
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Presentation className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pages</span>
                    </button>
                  </div>
                )}

                {parsed.pages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowOutline((v) => !v)}
                    aria-pressed={showOutline}
                    aria-label="Afficher ou masquer le plan du cours"
                    title="Plan du cours"
                    className={cn(
                      "hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors active:scale-95",
                      showOutline
                        ? "border-foreground/20 bg-secondary text-foreground"
                        : "border-border/80 bg-card text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <ListTree className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}

                <Button
                  type="button"
                  size="sm"
                  onClick={onLaunchSummary}
                  className="hidden md:inline-flex h-9 gap-1.5 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground px-3 text-xs font-medium active:scale-[0.97]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Synthèse</span>
                </Button>

                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Autres actions sur ce cours"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border/80 bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-95"
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52 rounded-xl p-1">
                    {parsed.isMultiPage && (
                      <DropdownMenuItem
                        onClick={() =>
                          setViewMode((m) => (m === "document" ? "slides" : "document"))
                        }
                        className="rounded-lg text-xs cursor-pointer gap-2 py-2 sm:hidden"
                      >
                        {viewMode === "document" ? (
                          <>
                            <Presentation className="h-3.5 w-3.5 text-primary" />
                            <span>Affichage par pages</span>
                          </>
                        ) : (
                          <>
                            <ScrollText className="h-3.5 w-3.5 text-primary" />
                            <span>Lecture continue</span>
                          </>
                        )}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onClick={onLaunchSummary}
                      className="rounded-lg text-xs cursor-pointer gap-2 py-2 md:hidden"
                    >
                      <FileText className="h-3.5 w-3.5 text-primary" />
                      Créer une synthèse
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={onLaunchQcm}
                      className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                    >
                      <CheckSquare className="h-3.5 w-3.5 text-primary" />
                      Générer des QCM
                    </DropdownMenuItem>
                    {onLaunchRemFlashcards && (
                      <DropdownMenuItem
                        onClick={onLaunchRemFlashcards}
                        className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                      >
                        <Layers className="h-3.5 w-3.5 text-primary" />
                        Flashcards (FSRS-6)
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onClick={onLaunchFlashcards}
                      className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                    >
                      <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                      Smart Flashcards
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={onToggleMastered}
                      className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                    >
                      <Award className="h-3.5 w-3.5 text-primary" />
                      {isMastered ? "Déjà maîtrisé" : "Marquer maîtrisé (+20 XP)"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => onDelete(course.id)}
                      className="rounded-lg text-xs cursor-pointer gap-2 py-2 text-destructive focus:text-destructive focus:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer ce cours
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          {/* CORPS DE LECTURE : SOMMAIRE OPTIONNEL + FEUILLE DE COURS */}
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {/* Sommaire latéral propre sur grand écran */}
            {showOutline && visiblePages.length > 1 && (
              <aside
                onClick={(e) => e.stopPropagation()}
                className="hidden lg:flex w-64 shrink-0 flex-col border-r border-border/70 bg-card/55 overflow-y-auto px-3 py-4"
              >
                <p className="px-2.5 pb-2 text-[11px] font-semibold text-muted-foreground">
                  Navigation ({visiblePages.length})
                </p>
                <nav className="space-y-0.5" aria-label="Sommaire du cours">
                  {visiblePages.map((page, idx) => {
                    const active = viewMode === "slides" && idx === activeSlideIdx;
                    return (
                      <button
                        key={page.index}
                        type="button"
                        onClick={() => jumpToPage(idx)}
                        className={cn(
                          "w-full flex items-baseline gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                          active
                            ? "bg-primary/10 text-primary font-semibold"
                            : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                        )}
                      >
                        <span className="font-mono text-[10.5px] opacity-70 tabular-nums shrink-0">
                          {String(page.index).padStart(2, "0")}
                        </span>
                        <span className="truncate">{page.title || page.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </aside>
            )}

            {/* Surface de lecture centrée */}
            <div
              ref={scrollContainerRef}
              onClick={onClose}
              className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-8 py-6 sm:py-9"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="mx-auto w-full max-w-[780px] space-y-6"
              >
                {/* Objectifs pédagogiques repérés (repliés / sobres, uniquement en vue continue sans recherche) */}
                {objectives.length > 0 && !searchQuery.trim() && viewMode === "document" && (
                  <details className="group rounded-2xl border border-border/80 bg-card/90 px-5 py-3.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-foreground select-none">
                      <span className="inline-flex items-center gap-2">
                        <Target className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span>
                          Objectifs repérés ({objectives.length})
                        </span>
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground transition-transform duration-150 group-open:rotate-90" />
                    </summary>
                    <ol className="mt-3 space-y-1.5 border-t border-border/60 pt-3 pl-4 list-decimal text-xs leading-relaxed text-muted-foreground">
                      {objectives.slice(0, 10).map((obj, idx) => (
                        <li key={idx}>{obj}</li>
                      ))}
                    </ol>
                  </details>
                )}

                {visiblePages.length === 0 ? (
                  <div className="rounded-2xl border border-border/80 bg-card px-6 py-16 text-center space-y-2">
                    <BookOpen className="h-6 w-6 mx-auto text-muted-foreground/60" />
                    <p className="text-sm font-medium text-foreground">
                      {searchQuery
                        ? `Aucun passage trouvé pour « ${searchQuery} »`
                        : "Ce support ne contient pas de texte exploitable."}
                    </p>
                  </div>
                ) : viewMode === "slides" ? (
                  /* MODE DIAPOSITIVES / PAGES FIDÈLES AVEC NAVIGATION ← / → */
                  (() => {
                    const page = visiblePages[Math.min(activeSlideIdx, visiblePages.length - 1)];
                    return (
                      <div className="space-y-4">
                        <article className="min-h-[420px] rounded-2xl border border-border/90 bg-card px-4 py-5 sm:px-10 sm:py-9 shadow-[0_24px_60px_-28px_rgba(15,18,16,0.22)] flex flex-col justify-between gap-6">
                          <div className="space-y-5">
                            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/60">
                              <span className="text-xs font-medium text-primary">
                                {page.label}
                              </span>
                              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                {activeSlideIdx + 1} / {visiblePages.length}
                              </span>
                            </div>

                            {page.title && (
                              <h3 className="font-display text-xl sm:text-[22px] font-semibold tracking-tight text-foreground leading-snug">
                                {highlightText(page.title, searchQuery)}
                              </h3>
                            )}

                            <div className="space-y-3.5">
                              {page.blocks.map((block, bIdx) => (
                                <BlockRenderer
                                  key={bIdx}
                                  block={block}
                                  query={searchQuery}
                                  isSlideMode={true}
                                />
                              ))}
                            </div>
                          </div>
                        </article>

                        {/* Contrôles de pagination clavier & souris */}
                        <div className="flex items-center justify-between gap-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={activeSlideIdx === 0}
                            onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                            className="h-9 gap-1.5 rounded-xl text-xs"
                          >
                            <ChevronLeft className="h-4 w-4" />
                            <span>Précédent</span>
                          </Button>

                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {activeSlideIdx + 1} / {visiblePages.length}
                          </span>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={activeSlideIdx >= visiblePages.length - 1}
                            onClick={() =>
                              setActiveSlideIdx((i) => Math.min(visiblePages.length - 1, i + 1))
                            }
                            className="h-9 gap-1.5 rounded-xl text-xs"
                          >
                            <span>Suivant</span>
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  /* MODE DOCUMENT CONTINU (FEUILLES A4 ÉDITORIALES PROPRES) */
                  <div className="space-y-6 pb-16">
                    {visiblePages.map((page, idx) => (
                      <article
                        key={page.index}
                        data-course-page-idx={idx}
                        className="rounded-2xl border border-border/80 bg-card px-4 py-5 sm:px-10 sm:py-9 shadow-[0_12px_36px_-24px_rgba(15,18,16,0.16)] space-y-4"
                      >
                        {parsed.isMultiPage && (
                          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border/50">
                            <span className="text-[11.5px] font-medium text-muted-foreground">
                              {page.label}
                            </span>
                            {page.title && (
                              <span className="truncate text-[11.5px] font-medium text-foreground/75">
                                {page.title}
                              </span>
                            )}
                          </div>
                        )}

                        {page.title && (
                          <h3 className="font-display text-lg sm:text-[20px] font-semibold tracking-tight text-foreground leading-snug">
                            {highlightText(page.title, searchQuery)}
                          </h3>
                        )}

                        <div className="space-y-3.5">
                          {page.blocks.map((block, bIdx) => (
                            <BlockRenderer
                              key={bIdx}
                              block={block}
                              query={searchQuery}
                              isSlideMode={false}
                            />
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default CourseDocumentReader;
