// src/components/smart-flashcards/SmartDeckDetailView.tsx
// Paquet maître unique par leçon : reprise 1-clic (C4), carte de chapitre calme (D2),
// pastille unique de couverture 100 % (C3 simplifié) et calculs mémoïsés (D5).

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  ChevronDown,
  Loader2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  X,
  Zap,
} from "lucide-react";
import type { SmartGenerationError } from "@/lib/smart-flashcards/smartAiGenerator";
import type {
  SmartChapterSessionRecord,
  SmartDeckSection,
} from "@/lib/smart-flashcards/courseOutline";
import {
  computeReadinessScore,
  computeSubPackStage,
} from "@/lib/smart-flashcards/fsrsExamAndLeech";
import { COGNITIVE_ANGLES } from "@/lib/smart-flashcards/noveltyEngine";
import {
  buildUnitCoverageAudit,
  computeChapterCoverageState,
} from "@/lib/smart-flashcards/chapterCoverageEngine";
import type { SmartDeck, SmartFlashcardConfig } from "@/lib/smart-flashcards/types";
import { ChapterVerifiedBadge } from "./ChapterVerifiedBadge";
import {
  SmartChapterConfigModal,
  type SmartChapterGenerationPayload,
} from "./SmartChapterConfigModal";

interface SmartDeckDetailViewProps {
  deck: SmartDeck;
  chapterSessions: SmartChapterSessionRecord[];
  dueCount: number;
  examDateMs: number | null;
  cramMode48h: boolean;
  isFreePlan: boolean;
  generatingSectionId: string | null;
  generationError?: SmartGenerationError | null;
  onClearError?: () => void;
  config: SmartFlashcardConfig;
  onBack: () => void;
  onChangeExamDate: (examDateMs: number | null) => void;
  onToggleCramMode: (enabled: boolean) => void;
  onOpenSourceSidebar: (sectionId?: string, pageNumber?: number | null) => void;
  onContinueDeck: () => void;
  onStudyWholeDeck: (options?: { cramMode?: boolean }) => void;
  onStudyChapter: (chapterId: string) => void;
  onReplayChapterSession: (session: SmartChapterSessionRecord) => void;
  onStudyLeechesWithCourse: (leechCardIds: string[]) => void;
  onGenerateChapterSession: (
    params: { chapter: SmartDeckSection } & SmartChapterGenerationPayload
  ) => Promise<void>;
}

function toDateInputValue(ts: number | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatDaysUntilExam(examDateMs: number | null): {
  label: string;
  isUrgent: boolean;
} | null {
  if (!examDateMs) return null;
  const diffDays = Math.ceil((examDateMs - Date.now()) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return { label: "Aujourd'hui", isUrgent: true };
  if (diffDays === 1) return { label: "J-1", isUrgent: true };
  return { label: `J-${diffDays}`, isUrgent: diffDays <= 3 };
}

export const SmartDeckDetailView: React.FC<SmartDeckDetailViewProps> = ({
  deck,
  chapterSessions,
  dueCount,
  examDateMs,
  cramMode48h,
  isFreePlan,
  generatingSectionId,
  generationError = null,
  onClearError,
  config,
  onBack,
  onChangeExamDate,
  onToggleCramMode,
  onOpenSourceSidebar,
  onContinueDeck,
  onStudyWholeDeck,
  onStudyChapter,
  onReplayChapterSession,
  onStudyLeechesWithCourse,
  onGenerateChapterSession,
}) => {
  const chapters = deck.sections || [];
  const [modalChapter, setModalChapter] = useState<SmartDeckSection | null>(null);
  const [expandedDetailsByChapter, setExpandedDetailsByChapter] = useState<
    Record<string, boolean>
  >({});

  const readiness = useMemo(
    () => computeReadinessScore(deck.cards, deck.progress),
    [deck.cards, deck.progress]
  );

  const examCountdown = useMemo(() => formatDaysUntilExam(examDateMs), [examDateMs]);

  const sessionsByChapter = useMemo(() => {
    const map: Record<string, SmartChapterSessionRecord[]> = {};
    for (const s of chapterSessions) {
      if (!map[s.chapterId]) map[s.chapterId] = [];
      map[s.chapterId].push(s);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => b.sessionNumber - a.sessionNumber);
    }
    return map;
  }, [chapterSessions]);

  // Mémoïsation complète des calculs de couverture et de préparation par Grand Chapitre (D5)
  const chapterRows = useMemo(() => {
    const cardsByChapter = new Map<string, SmartDeck["cards"]>();
    for (const card of deck.cards) {
      if (!card.sectionId) continue;
      const list = cardsByChapter.get(card.sectionId) || [];
      list.push(card);
      cardsByChapter.set(card.sectionId, list);
    }

    return chapters.map((chapter, idx) => {
      const chapterCards = cardsByChapter.get(chapter.id) || [];
      const history = sessionsByChapter[chapter.id] || [];
      const prevChapter = idx > 0 ? chapters[idx - 1] : null;
      const isPrevUnlocked =
        !prevChapter || (cardsByChapter.get(prevChapter.id)?.length ?? 0) > 0;

      const { stage, readinessPct } = computeSubPackStage({
        cards: chapterCards,
        progressMap: deck.progress,
        isPreviousUnlocked: isPrevUnlocked,
      });

      const coverage = computeChapterCoverageState(chapter, chapterCards);
      const unitAudit = coverage.isFullyCovered
        ? buildUnitCoverageAudit({
            coverage,
            chapterCards,
            chapterSessions: history,
            progressMap: deck.progress,
          })
        : [];

      return {
        chapter,
        chapterCards,
        history,
        stage,
        readinessPct,
        isGenerated: chapterCards.length > 0,
        coverage,
        unitAudit,
      };
    });
  }, [chapters, deck.cards, deck.progress, sessionsByChapter]);

  const unlockedChaptersCount = useMemo(
    () => chapterRows.filter((row) => row.isGenerated).length,
    [chapterRows]
  );

  const coveragePct =
    chapters.length > 0
      ? Math.round((unlockedChaptersCount / chapters.length) * 100)
      : 100;

  const modalRow = useMemo(
    () =>
      modalChapter
        ? chapterRows.find((r) => r.chapter.id === modalChapter.id) ?? null
        : null,
    [modalChapter, chapterRows]
  );

  return (
    <>
      <main className="flex-1 w-full max-w-3xl mx-auto overflow-x-hidden space-y-6 pb-12">
        {/* En-tête du Paquet Maître unique */}
        <section className="rounded-2xl bg-card border border-border p-4 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Paquets</span>
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              <label className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs text-muted-foreground hover:border-foreground/30 transition-colors cursor-pointer">
                <Calendar className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {examCountdown ? `Examen ${examCountdown.label}` : "Examen"}
                </span>
                <input
                  id="smart-deck-exam-date"
                  name="examDate"
                  type="date"
                  aria-label="Date d'examen"
                  value={toDateInputValue(examDateMs)}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) onChangeExamDate(null);
                    else {
                      const parsed = new Date(`${val}T09:00:00`).getTime();
                      onChangeExamDate(Number.isFinite(parsed) ? parsed : null);
                    }
                  }}
                  className="bg-transparent text-xs text-foreground focus:outline-none w-[112px] cursor-pointer"
                />
              </label>

              <button
                type="button"
                onClick={() => onOpenSourceSidebar()}
                className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-secondary text-xs font-medium text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <BookOpen className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                <span>Voir le cours</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {deck.title}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-muted-foreground tabular-nums">
                <span>{deck.subjectTag}</span>
                <span>{deck.cards.length} cartes</span>
                {dueCount > 0 && (
                  <span className="font-semibold text-primary">{dueCount} à réviser</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="text-right">
                <p className="text-xl font-semibold tracking-tight text-primary tabular-nums leading-none">
                  {readiness.readinessPct}%
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Préparation</p>
              </div>

              {chapters.length > 0 ? (
                <button
                  type="button"
                  disabled={Boolean(generatingSectionId)}
                  onClick={onContinueDeck}
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2.5 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground text-xs font-semibold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {generatingSectionId ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  )}
                  <span>Continuer</span>
                </button>
              ) : deck.cards.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onStudyWholeDeck({ cramMode: cramMode48h })}
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2.5 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>{cramMode48h ? "Sprint 48h" : "Continuer"}</span>
                </button>
              ) : null}

              {chapters.length > 0 && deck.cards.length > 0 && (
                <button
                  type="button"
                  onClick={() => onStudyWholeDeck({ cramMode: cramMode48h })}
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-secondary text-xs font-medium text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>{cramMode48h ? "Sprint 48h" : "Tout réviser"}</span>
                </button>
              )}
            </div>
          </div>

          {/* Barre de progression globale des Grands Chapitres */}
          {chapters.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                <span>Progression du cours</span>
                <span>
                  {unlockedChaptersCount} / {chapters.length} grands chapitres ({coveragePct}%)
                </span>
              </div>
              <div
                role="img"
                aria-label={`Progression du cours : ${unlockedChaptersCount} sur ${chapters.length} grands chapitres (${coveragePct} %)`}
                className="h-1.5 w-full rounded-full bg-secondary overflow-hidden"
              >
                <div
                  className="h-full w-full origin-left bg-primary transition-transform duration-300"
                  style={{ transform: `scaleX(${Math.max(0.04, coveragePct / 100)})` }}
                />
              </div>
            </div>
          )}

          {(examCountdown?.isUrgent || cramMode48h) && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-secondary/45 border border-border">
              <div className="flex items-center gap-2 text-xs text-foreground">
                <Zap className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                <span>
                  <strong>Sprint 48h</strong> — révision libre sans modifier vos intervalles FSRS.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={cramMode48h}
                aria-label="Activer le mode Sprint 48h"
                onClick={() => onToggleCramMode(!cramMode48h)}
                className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  cramMode48h ? "bg-primary" : "bg-border"
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-background shadow-sm transition-transform ${
                    cramMode48h ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          )}
        </section>

        {/* Erreur inline claire sur Continuer / Générer (quota, réseau) */}
        {generationError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{generationError.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {generationError.upgradeRequired && (
                <a
                  href="/tarifs"
                  className="inline-flex min-h-[36px] items-center rounded-lg bg-foreground px-3 text-xs font-semibold text-background hover:bg-primary hover:text-primary-foreground transition-colors"
                >
                  Voir les offres
                </a>
              )}
              {onClearError && (
                <button
                  type="button"
                  onClick={onClearError}
                  aria-label="Fermer l'alerte"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg hover:bg-rose-500/15 transition-colors"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Alerte discrète Sangsues uniquement si présente */}
        {readiness.leechCardIds.length > 0 && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {readiness.leechCardIds.length} notion
                {readiness.leechCardIds.length > 1
                  ? "s résistantes détectées"
                  : " résistante détectée"}
                .
              </span>
            </div>
            <button
              type="button"
              onClick={() => onStudyLeechesWithCourse(readiness.leechCardIds)}
              className="min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-card border border-amber-500/40 text-xs font-semibold text-foreground hover:border-primary transition-colors shrink-0 self-start sm:self-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Réviser avec le cours ouvert
            </button>
          </div>
        )}

        {/* TRACK PAR GRANDS CHAPITRES — Carte calme (D2) : 1 signal principal, détails repliés */}
        {chapterRows.length > 0 ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold text-foreground">Plan de la leçon</h2>
              <span className="text-xs text-muted-foreground">
                Sessions illimitées par chapitre
              </span>
            </div>

            <div className="relative pl-5 space-y-3">
              {chapterRows.length > 1 && (
                <span
                  aria-hidden="true"
                  className="absolute left-[11px] top-6 bottom-6 w-px bg-border"
                />
              )}

              {chapterRows.map((row) => {
                const {
                  chapter,
                  chapterCards,
                  history,
                  stage,
                  readinessPct,
                  isGenerated,
                  coverage,
                  unitAudit,
                } = row;
                const isBusy = generatingSectionId === chapter.id;
                const isDetailsOpen = Boolean(expandedDetailsByChapter[chapter.id]);
                const coverageAriaLabel =
                  coverage.totalUnits > 1
                    ? `Couverture : ${coverage.coveredCount}/${coverage.totalUnits} blocs (${coverage.coveragePct} %)`
                    : `Préparation : ${readinessPct} %`;

                return (
                  <div key={chapter.id} className="relative">
                    {/* Nœud minimaliste du Track */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-5 top-5 w-3 h-3 rounded-full border-2 ${
                        coverage.isFullyCovered
                          ? "bg-emerald-500 border-emerald-500"
                          : isGenerated
                          ? "bg-primary border-primary"
                          : stage === "ready"
                          ? "bg-card border-primary"
                          : "bg-card border-border"
                      }`}
                    />

                    <article
                      className={`rounded-2xl border transition-colors ${
                        coverage.isFullyCovered
                          ? "bg-card border-emerald-500/35"
                          : stage === "ready"
                          ? "bg-card border-primary/45"
                          : isGenerated
                          ? "bg-card border-border"
                          : "bg-secondary/20 border-border/75"
                      }`}
                    >
                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0 flex items-center gap-2">
                            {!isGenerated && (
                              <Lock
                                className="w-3.5 h-3.5 text-muted-foreground shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <h3 className="text-sm sm:text-base font-semibold text-foreground leading-snug truncate">
                              {chapter.title}
                            </h3>
                            {coverage.isFullyCovered && (
                              <ChapterVerifiedBadge
                                coveredCount={coverage.coveredCount}
                                totalUnits={coverage.totalUnits}
                                auditItems={unitAudit}
                                readinessPct={readinessPct}
                                onOpenCourseAtUnit={(pageNumber) =>
                                  onOpenSourceSidebar(chapter.id, pageNumber)
                                }
                              />
                            )}
                          </div>

                          {/* Actions propres du Grand Chapitre */}
                          <div className="flex w-full sm:w-auto items-center gap-2 shrink-0 [&>button]:flex-1 sm:[&>button]:flex-none justify-center">
                            {isGenerated ? (
                              <>
                                <button
                                  type="button"
                                  disabled={Boolean(generatingSectionId)}
                                  onClick={() => setModalChapter(chapter)}
                                  className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-background hover:border-primary text-xs font-medium text-foreground disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  title="Configurer et générer une nouvelle session inédite"
                                >
                                  {isBusy ? (
                                    <Loader2
                                      className="w-3.5 h-3.5 animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>Configurer</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => onStudyChapter(chapter.id)}
                                  className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-foreground text-background hover:bg-primary hover:text-primary-foreground text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                                  <span>Réviser</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={Boolean(generatingSectionId)}
                                onClick={() => setModalChapter(chapter)}
                                className={`inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                  stage === "ready"
                                    ? "bg-primary text-primary-foreground hover:opacity-90"
                                    : "border border-border bg-card text-foreground hover:border-primary"
                                }`}
                              >
                                {isBusy ? (
                                  <>
                                    <Loader2
                                      className="w-3.5 h-3.5 animate-spin"
                                      aria-hidden="true"
                                    />
                                    <span>Génération…</span>
                                  </>
                                ) : (
                                  <span>Générer</span>
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Jauge sobre unique + bouton discret de détails/historique repliés */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-muted-foreground tabular-nums">
                              {isGenerated
                                ? `Préparation ${readinessPct}%${
                                    coverage.totalUnits > 1
                                      ? ` · ${coverage.coveredCount}/${coverage.totalUnits} blocs`
                                      : ""
                                  }`
                                : "Non commencé"}
                            </span>

                            <button
                              type="button"
                              aria-expanded={isDetailsOpen}
                              onClick={() =>
                                setExpandedDetailsByChapter((prev) => ({
                                  ...prev,
                                  [chapter.id]: !prev[chapter.id],
                                }))
                              }
                              className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <span>
                                {history.length > 0
                                  ? `Détails & historique (${history.length})`
                                  : "Détails"}
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  isDetailsOpen ? "rotate-180" : ""
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          </div>

                          {isGenerated &&
                            (coverage.totalUnits > 1 && coverage.totalUnits <= 16 ? (
                              <div
                                role="img"
                                aria-label={coverageAriaLabel}
                                className="grid gap-1"
                                style={{
                                  gridTemplateColumns: `repeat(${coverage.totalUnits}, minmax(0, 1fr))`,
                                }}
                              >
                                {coverage.units.map((u) => {
                                  const covered =
                                    (coverage.cardCountByUnitId[u.id] || 0) > 0;
                                  return (
                                    <span
                                      key={u.id}
                                      title={`${u.label} — ${
                                        covered ? "Couvert" : "Non encore couvert"
                                      }`}
                                      className={`h-1.5 rounded-full transition-colors ${
                                        covered
                                          ? coverage.isFullyCovered
                                            ? "bg-emerald-500"
                                            : "bg-primary"
                                          : "bg-secondary"
                                      }`}
                                    />
                                  );
                                })}
                              </div>
                            ) : (
                              <div
                                role="img"
                                aria-label={coverageAriaLabel}
                                className="h-1.5 w-full rounded-full bg-secondary overflow-hidden"
                              >
                                <div
                                  className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${
                                    coverage.isFullyCovered
                                      ? "bg-emerald-500"
                                      : "bg-primary"
                                  }`}
                                  style={{
                                    transform: `scaleX(${Math.max(
                                      0.05,
                                      (coverage.totalUnits > 1
                                        ? coverage.coveragePct
                                        : readinessPct) / 100
                                    )})`,
                                  }}
                                />
                              </div>
                            ))}
                        </div>
                      </div>

                      {/* Métadonnées secondaires + sous-parties + historique repliés par défaut (D2) */}
                      {isDetailsOpen && (
                        <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-border/60 bg-background/40 rounded-b-2xl space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground tabular-nums">
                            <span>
                              {chapter.wordCount.toLocaleString("fr-FR")} mots
                              {chapter.pageStart ? ` · p. ${chapter.pageStart}` : ""}
                              {isGenerated ? ` · ${chapterCards.length} cartes` : ""}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenSourceSidebar(chapter.id)}
                              className="font-sans text-xs font-medium text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                            >
                              Ouvrir le passage du cours
                            </button>
                          </div>

                          {chapter.subSections && chapter.subSections.length > 0 && (
                            <p className="text-xs text-muted-foreground leading-relaxed">
                              {chapter.subSections.map((s) => s.title).join(" · ")}
                            </p>
                          )}

                          {history.length > 0 && (
                            <div className="space-y-1.5 pt-1 border-t border-border/50">
                              {history.map((rec) => {
                                const angleLabel =
                                  COGNITIVE_ANGLES.find((a) => a.id === rec.angleId)?.label ||
                                  "Session";
                                return (
                                  <div
                                    key={rec.id}
                                    className="flex items-center justify-between gap-2 py-1 text-xs"
                                  >
                                    <div className="min-w-0 flex items-center gap-2">
                                      <span className="font-mono font-semibold text-foreground tabular-nums shrink-0">
                                        #{rec.sessionNumber}
                                      </span>
                                      <span className="text-muted-foreground truncate">
                                        {angleLabel} · {rec.cardIds.length} cartes
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-3 shrink-0">
                                      <span className="font-mono text-foreground tabular-nums">
                                        {rec.scorePct}%
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onReplayChapterSession(rec)}
                                        className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                        title="Rejouer cette session"
                                      >
                                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                        <span>Rejouer</span>
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="rounded-2xl border border-border bg-card p-6 text-center space-y-2">
            <p className="text-sm font-medium text-foreground">
              Paquet classique ({deck.cards.length} cartes)
            </p>
            <p className="text-xs text-muted-foreground">
              Ce paquet a été créé avant le Track par Grands Chapitres. Lancez une révision
              ci-dessus ou réimportez le cours pour débloquer son plan détaillé.
            </p>
          </section>
        )}
      </main>

      {/* Modale native de configuration Smart Flashcards sur le Grand Chapitre */}
      {modalRow && (
        <SmartChapterConfigModal
          chapter={modalRow.chapter}
          coverage={modalRow.coverage}
          chapterCards={modalRow.chapterCards}
          progressMap={deck.progress}
          nextSessionNumber={modalRow.history.length + 1}
          currentConfig={config}
          isFreePlan={isFreePlan}
          isSubmitting={generatingSectionId === modalRow.chapter.id}
          onClose={() => setModalChapter(null)}
          onConfirm={async (payload) => {
            const target = modalRow.chapter;
            setModalChapter(null);
            await onGenerateChapterSession({ chapter: target, ...payload }).catch(
              () => {}
            );
          }}
        />
      )}
    </>
  );
};
