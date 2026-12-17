import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type {
  CognitiveErrorCause,
  CourseChapterBlock,
  CourseSourceItem,
  OptionLetter,
  QuizQuestion,
  QuizSeriesSession,
} from "@/types/quiz";
import {
  computeSeriesStats,
  formatCountdown,
  getEffectivePickedLetters,
  isLockedProgressiveStep,
  LETTERS,
  resolveCaseInitialVignette,
  scrollAppToTop,
} from "@/lib/qcmConstructeurHelpers";
import { sanitizeChapterTitleDisplay } from "@/lib/qcmPedagogyEngine";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QuestionCard } from "./QuestionCard";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  Download,
  FolderOpen,
  Grid2X2,
  Layers,
  LayoutList,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Timer,
} from "lucide-react";

export interface ContinueSeriesRequest {
  mode: "chapters" | "append";
  chapterIndices: number[];
  questionCount: number;
}

interface PassationWorkspaceProps {
  series: QuizSeriesSession;
  sourceCourse: CourseSourceItem | null;
  sourceChapters: CourseChapterBlock[];
  completedChapterIndices?: number[];
  resetNonce?: number;
  examMode: boolean;
  examSecondsLeft: number | null;
  focusedQuestionIndex: number;
  passationLayout: "focused" | "list";
  showDebrief: boolean;
  struckOptions: Record<string, Record<string, boolean>>;
  revealedHints: Record<string, boolean>;
  isGenerating: boolean;
  isExportingPdf: boolean;
  onFocusIndexChange: (idx: number) => void;
  onLayoutChange: (layout: "focused" | "list") => void;
  onToggleExamMode: (nextExam: boolean) => void;
  onPickOption: (q: QuizQuestion, letter: OptionLetter) => void;
  onToggleStrike: (questionId: string, letter: OptionLetter) => void;
  onRevealHint: (questionId: string) => void;
  onValidateQuestion: (q: QuizQuestion) => void;
  onRetryQuestion: (q: QuizQuestion) => void;
  onLogErrorCause: (q: QuizQuestion, cause: CognitiveErrorCause) => void;
  onFinishSeries: () => void;
  onExitDebrief: () => void;
  onAppendQuestions: (count?: number) => void;
  onContinueSeries: (req: ContinueSeriesRequest) => void;
  onAdvanceNextChapter: (nextChapterIdx: number) => void;
  onReviewMissed: () => void;
  onResetSeries: () => void;
  onExportPdf: () => void;
  onGoToStudio: () => void;
}

export const PassationWorkspace: React.FC<PassationWorkspaceProps> = ({
  series,
  sourceCourse,
  sourceChapters,
  completedChapterIndices = [],
  resetNonce = 0,
  examMode,
  examSecondsLeft,
  focusedQuestionIndex,
  passationLayout,
  showDebrief,
  struckOptions,
  revealedHints,
  isGenerating,
  isExportingPdf,
  onFocusIndexChange,
  onLayoutChange,
  onToggleExamMode,
  onPickOption,
  onToggleStrike,
  onRevealHint,
  onValidateQuestion,
  onRetryQuestion,
  onLogErrorCause,
  onFinishSeries,
  onExitDebrief,
  onAppendQuestions,
  onContinueSeries,
  onAdvanceNextChapter,
  onReviewMissed,
  onResetSeries,
  onExportPdf,
  onGoToStudio,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [bannerOpen, setBannerOpen] = useState(false);
  const [gridOpen, setGridOpen] = useState(false);
  const [confirmExitExam, setConfirmExitExam] = useState(false);
  const [confirmFinishUnanswered, setConfirmFinishUnanswered] = useState(false);
  const [continueModalOpen, setContinueModalOpen] = useState(false);
  const [continueMode, setContinueMode] = useState<"chapters" | "append">("chapters");
  const [selectedContinueChapters, setSelectedContinueChapters] = useState<number[]>([]);
  const [continueQuestionCount, setContinueQuestionCount] = useState<number>(10);

  const hoveredOptionRef = useRef<{ qId: string; letter: OptionLetter } | null>(null);
  const confirmFinishRef = useRef<HTMLDivElement | null>(null);

  const stats = useMemo(() => computeSeriesStats(series), [series]);
  const toReviewCount = stats.wrong + stats.unanswered;
  const safeIdx = Math.min(
    Math.max(0, focusedQuestionIndex),
    Math.max(0, series.questions.length - 1)
  );
  const currentQ = series.questions[safeIdx];

  // Progression réelle en Mode Examen (inclut les réponses cochées avant clôture finale)
  const pickedOrValidatedCount = useMemo(() => {
    let count = 0;
    for (const q of series.questions) {
      const a = series.userAnswers?.[q.id];
      if (a?.validated || getEffectivePickedLetters(a).length > 0) {
        count++;
      }
    }
    return count;
  }, [series.questions, series.userAnswers]);

  const displayedCompletedCount = examMode ? pickedOrValidatedCount : stats.answered;
  const displayedProgressPct =
    stats.total > 0 ? Math.round((displayedCompletedCount / stats.total) * 100) : 0;

  const hasTrainingChapter =
    typeof series.trainingChapterIndex === "number" &&
    sourceCourse !== null &&
    sourceChapters.length > 0;
  const currentChapterObj = hasTrainingChapter
    ? sourceChapters[series.trainingChapterIndex!] || null
    : null;
  const hasNextChapter =
    hasTrainingChapter && series.trainingChapterIndex! + 1 < sourceChapters.length;
  const canAppendMore =
    Boolean(sourceCourse && sourceCourse.content.trim().length >= 60) &&
    !series.isFsrsReviewSession &&
    (!currentChapterObj || series.questions.length < currentChapterObj.maxQuestions);

  // Nombre réel de questions encore sans aucune sélection ni validation
  const unpickedRemainingCount = Math.max(0, stats.total - pickedOrValidatedCount);

  // Réinitialise les confirmations éphémères lorsqu'on change de série
  useEffect(() => {
    setConfirmExitExam(false);
    setConfirmFinishUnanswered(false);
    setGridOpen(false);
    setContinueModalOpen(false);
  }, [series.id]);

  const canContinueSeries =
    Boolean(sourceCourse && sourceCourse.content.trim().length >= 60) &&
    !series.isFsrsReviewSession &&
    (sourceChapters.length > 0 || canAppendMore);

  const openContinueModal = () => {
    const completedSet = new Set(completedChapterIndices);
    const currentIdx =
      typeof series.trainingChapterIndex === "number" ? series.trainingChapterIndex : -1;

    if (sourceChapters.length > 1) {
      const nextUnfinished =
        sourceChapters.find(
          (ch) => ch.index > currentIdx && !completedSet.has(ch.index)
        ) ||
        sourceChapters.find((ch) => ch.index !== currentIdx && !completedSet.has(ch.index)) ||
        (currentIdx >= 0 && currentIdx + 1 < sourceChapters.length
          ? sourceChapters[currentIdx + 1]
          : null);

      if (nextUnfinished) {
        setContinueMode("chapters");
        setSelectedContinueChapters([nextUnfinished.index]);
      } else {
        setContinueMode("append");
        setSelectedContinueChapters(currentIdx >= 0 ? [currentIdx] : [0]);
      }
    } else {
      setContinueMode("append");
      setSelectedContinueChapters([0]);
    }
    setContinueQuestionCount(10);
    setContinueModalOpen(true);
  };

  const toggleContinueChapter = (idx: number) => {
    setSelectedContinueChapters((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const handleConfirmContinue = () => {
    if (continueMode === "chapters" && selectedContinueChapters.length === 0) return;
    setContinueModalOpen(false);
    onContinueSeries({
      mode: continueMode,
      chapterIndices: selectedContinueChapters,
      questionCount: continueQuestionCount,
    });
  };

  // Ferme automatiquement l'alerte de questions non répondues si toutes sont finalement renseignées
  useEffect(() => {
    if (confirmFinishUnanswered && unpickedRemainingCount === 0) {
      setConfirmFinishUnanswered(false);
    }
  }, [confirmFinishUnanswered, unpickedRemainingCount]);

  // Raccourcis clavier sûrs (incluant Échap pour replier la banderole)
  useEffect(() => {
    if (showDebrief || series.questions.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "Escape") {
        if (confirmExitExam) {
          setConfirmExitExam(false);
          return;
        }
        if (gridOpen) {
          setGridOpen(false);
          return;
        }
        if (bannerOpen) {
          setBannerOpen(false);
          return;
        }
      }

      const q = series.questions[safeIdx];
      if (!q) return;
      const locked = isLockedProgressiveStep(
        series.questions,
        safeIdx,
        series.userAnswers,
        examMode
      );
      const key = e.key.toLowerCase();

      if (key === "j" || (passationLayout === "focused" && e.key === "ArrowRight")) {
        e.preventDefault();
        if (safeIdx + 1 < series.questions.length) {
          onFocusIndexChange(safeIdx + 1);
          scrollAppToTop("smooth");
        }
        return;
      }
      if (key === "k" || (passationLayout === "focused" && e.key === "ArrowLeft")) {
        e.preventDefault();
        if (safeIdx > 0) {
          onFocusIndexChange(safeIdx - 1);
          scrollAppToTop("smooth");
        }
        return;
      }

      if (locked) return;

      const ans = series.userAnswers?.[q.id];
      const letterIdx = ["a", "b", "c", "d", "e"].indexOf(key);
      if (letterIdx !== -1 && !ans?.validated) {
        e.preventDefault();
        onPickOption(q, LETTERS[letterIdx]);
        return;
      }

      if (key === "x" && !ans?.validated) {
        if (hoveredOptionRef.current && hoveredOptionRef.current.qId === q.id) {
          e.preventDefault();
          onToggleStrike(q.id, hoveredOptionRef.current.letter);
        }
        return;
      }

      if (
        key === "i" &&
        !ans?.validated &&
        !examMode &&
        !series.isCompetitionLevel &&
        q.clinicalHint
      ) {
        e.preventDefault();
        onRevealHint(q.id);
        return;
      }

      if (e.key === "Enter") {
        if (target?.closest('button, a, [role="button"], [role="menuitem"]')) return;
        if (!examMode && !ans?.validated && getEffectivePickedLetters(ans).length > 0) {
          e.preventDefault();
          onValidateQuestion(q);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    bannerOpen,
    confirmExitExam,
    examMode,
    gridOpen,
    onFocusIndexChange,
    onPickOption,
    onRevealHint,
    onToggleStrike,
    onValidateQuestion,
    passationLayout,
    safeIdx,
    series,
    showDebrief,
  ]);

  const handleRequestFinish = () => {
    if (unpickedRemainingCount > 0 && !confirmFinishUnanswered) {
      setConfirmFinishUnanswered(true);
      window.setTimeout(() => {
        confirmFinishRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 40);
      return;
    }
    setConfirmFinishUnanswered(false);
    setBannerOpen(false);
    setGridOpen(false);
    onFinishSeries();
    scrollAppToTop("smooth");
  };

  const toggleBanner = () => {
    setBannerOpen((open) => {
      if (open) {
        setGridOpen(false);
        setConfirmExitExam(false);
      }
      return !open;
    });
  };

  // Garde de sécurité si une série ne contient aucune question
  if (series.questions.length === 0) {
    return (
      <div
        className="mx-auto flex min-h-[calc(100vh-11rem)] max-w-[640px] flex-col items-center justify-center py-16 text-center"
        data-qcm-surface="true"
      >
        <h2 className="font-serif text-2xl font-semibold text-foreground">
          Cette série ne contient aucune question
        </h2>
        <p className="mt-2 max-w-[400px] text-sm text-muted-foreground">
          Retournez dans le compositeur pour générer une nouvelle série sur votre cours.
        </p>
        <button
          type="button"
          onClick={() => {
            onGoToStudio();
            scrollAppToTop("auto");
          }}
          className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          <span>Retourner dans Créer</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  // ÉCRAN DE BILAN FINAL /20 (refonte éditoriale calme, anneau SVG animé, mini-modal Poursuivre, zéro Anki/CSV)
  if (showDebrief) {
    const cleanSeriesTitle = sanitizeChapterTitleDisplay(
      series.displayTitle.replace(/\s+[—–]\s+/g, " · ")
    );
    const scoreTone =
      stats.scoreOutOf20 >= 15
        ? {
            ring: "#14533E",
            badgeBg: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
            verdict: "Maîtrise solide sur cette partie. Vous pouvez enchaîner sereinement.",
          }
        : stats.scoreOutOf20 >= 10
        ? {
            ring: "#C87D1A",
            badgeBg: "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-600/25",
            verdict: "Bases acquises avec quelques points fragiles enregistrés en FSRS-6.",
          }
        : {
            ring: "#C95634",
            badgeBg: "bg-rose-500/12 text-rose-800 dark:text-rose-300 border-rose-600/25",
            verdict: "Notions à consolider : reprenez vos erreurs avant d'avancer.",
          };

    const ringRadius = 42;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const scoreRatio = Math.max(0, Math.min(1, stats.scoreOutOf20 / 20));
    const ringDashOffset = ringCircumference * (1 - scoreRatio);
    const completedSet = new Set(completedChapterIndices);
    const selectedBlocksSummary = selectedContinueChapters
      .map((i) => sourceChapters[i])
      .filter(Boolean);
    const maxQuestionsForSelection =
      continueMode === "append"
        ? currentChapterObj
          ? Math.max(4, currentChapterObj.maxQuestions - series.questions.length)
          : 20
        : Math.min(
            35,
            Math.max(
              5,
              selectedBlocksSummary.reduce((acc, ch) => acc + ch.maxQuestions, 0)
            )
          );

    return (
      <div
        className="mx-auto flex min-h-[calc(100vh-11rem)] max-w-[740px] flex-col justify-center space-y-5 pb-28"
        data-qcm-surface="true"
      >
        <motion.section
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden rounded-2xl border border-border/90 bg-card shadow-[0_18px_46px_-26px_rgba(20,24,22,0.22)]"
        >
          {/* Bandeau supérieur éditorial : Anneau de note + Identité de la série */}
          <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold ${scoreTone.badgeBg}`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Série terminée</span>
                </span>
                {series.folderName && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    <FolderOpen className="h-3 w-3" aria-hidden="true" />
                    <span>{series.folderName}</span>
                  </span>
                )}
              </div>

              <div>
                <h2 className="font-serif text-[24px] sm:text-[27px] font-normal leading-[1.2] tracking-[-0.015em] text-foreground">
                  {cleanSeriesTitle}
                </h2>
                <p className="mt-1 text-xs font-medium text-muted-foreground">
                  {series.courseRootTitle}
                  {hasTrainingChapter && (
                    <span className="font-mono-metric tabular-nums">
                      {" "}· Partie {series.trainingChapterIndex! + 1}/{sourceChapters.length}
                    </span>
                  )}
                </p>
              </div>

              <p className="max-w-[54ch] text-[13px] leading-relaxed text-muted-foreground">
                {scoreTone.verdict}
              </p>
            </div>

            {/* Jauge circulaire de précision /20 */}
            <div className="relative flex h-[112px] w-[112px] shrink-0 items-center justify-center self-start sm:self-center">
              <svg
                viewBox="0 0 100 100"
                className="h-full w-full -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-secondary"
                />
                <motion.circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke={scoreTone.ring}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  initial={
                    prefersReducedMotion
                      ? { strokeDashoffset: ringDashOffset }
                      : { strokeDashoffset: ringCircumference }
                  }
                  animate={{ strokeDashoffset: ringDashOffset }}
                  transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
                <span className="font-mono-metric text-[24px] font-bold leading-none text-foreground">
                  {stats.scoreOutOf20}
                </span>
                <span className="mt-0.5 font-mono-metric text-[10.5px] font-medium text-muted-foreground">
                  / 20 · {stats.accuracy}%
                </span>
              </div>
            </div>
          </div>

          {/* Jauge proportionnelle 3 segments + 3 compteurs harmonisés */}
          <div className="border-t border-border/80 bg-secondary/25 px-6 py-5 sm:px-7 space-y-4">
            <div
              className="flex h-2 w-full overflow-hidden rounded-full bg-border/70"
              aria-label={`Répartition : ${stats.exact} exactes, ${stats.partial} partielles, ${toReviewCount} à reprendre`}
            >
              {stats.exact > 0 && (
                <div
                  className="h-full bg-[#14533E] dark:bg-emerald-500 transition-transform duration-300"
                  style={{ width: `${(stats.exact / Math.max(1, stats.total)) * 100}%` }}
                />
              )}
              {stats.partial > 0 && (
                <div
                  className="h-full bg-amber-500"
                  style={{ width: `${(stats.partial / Math.max(1, stats.total)) * 100}%` }}
                />
              )}
              {toReviewCount > 0 && (
                <div
                  className="h-full bg-rose-500"
                  style={{ width: `${(toReviewCount / Math.max(1, stats.total)) * 100}%` }}
                />
              )}
            </div>

            <dl className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-border/80 bg-card px-3.5 py-3">
                <dt className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-[#14533E] dark:bg-emerald-500" aria-hidden="true" />
                  <span>Exactes</span>
                </dt>
                <dd className="mt-1 font-mono-metric text-[22px] font-semibold text-foreground tabular-nums">
                  {stats.exact}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    / {stats.total}
                  </span>
                </dd>
              </div>

              <div className="rounded-xl border border-border/80 bg-card px-3.5 py-3">
                <dt className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
                  <span>Partielles</span>
                </dt>
                <dd className="mt-1 font-mono-metric text-[22px] font-semibold text-foreground tabular-nums">
                  {stats.partial}
                </dd>
              </div>

              <div className="rounded-xl border border-border/80 bg-card px-3.5 py-3">
                <dt className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
                  <span>À reprendre</span>
                </dt>
                <dd className="mt-1 font-mono-metric text-[22px] font-semibold text-foreground tabular-nums">
                  {toReviewCount}
                </dd>
              </div>
            </dl>

            {toReviewCount > 0 && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Les {toReviewCount} question{toReviewCount > 1 ? "s" : ""} à consolider{" "}
                {toReviewCount > 1 ? "sont déjà planifiées" : "est déjà planifiée"} dans vos
                révisions espacées FSRS-6.
              </p>
            )}
          </div>

          {/* Barre d'actions hiérarchisée : Primaire (Poursuivre / Reprendre erreurs) + Secondaires propres */}
          <div className="border-t border-border/80 px-6 py-5 sm:px-7 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {canContinueSeries && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={openContinueModal}
                  className="inline-flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[13px] font-semibold text-primary-foreground shadow-xs transition-[opacity,transform] duration-150 hover:opacity-92 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Poursuivre la série</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              {toReviewCount > 0 && (
                <button
                  type="button"
                  onClick={onReviewMissed}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-semibold transition-[opacity,background-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    !canContinueSeries
                      ? "bg-primary text-primary-foreground hover:opacity-90"
                      : "border border-primary/40 bg-primary/8 text-primary hover:bg-primary/14"
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Reprendre{" "}
                    {toReviewCount === 1
                      ? "l'erreur (1)"
                      : `les erreurs (${toReviewCount})`}
                  </span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onExitDebrief();
                    scrollAppToTop("smooth");
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <BookOpen className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>Correction détaillée</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onResetSeries();
                    scrollAppToTop("smooth");
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>Refaire à zéro</span>
                </button>

                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={onExportPdf}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/60 disabled:opacity-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isExportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span>Exporter PDF</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onGoToStudio();
                  scrollAppToTop("auto");
                }}
                className="text-xs font-medium text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground"
              >
                Nouvelle série
              </button>
            </div>
          </div>
        </motion.section>

        {/* MINI-MODAL « POURSUIVRE LA SÉRIE » (Choix des chapitres + volume QCM -> lance LiveGenerationOrb) */}
        <Dialog open={continueModalOpen} onOpenChange={setContinueModalOpen}>
          <DialogContent className="sm:max-w-[500px] rounded-2xl border border-border bg-card p-0 overflow-hidden gap-0">
            <DialogHeader className="border-b border-border/80 px-5 pt-5 pb-4">
              <DialogTitle className="font-serif text-[21px] font-normal text-foreground">
                Poursuivre la série
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Choisissez les parties et le volume de QCM. La progression s'affichera en direct dans la jauge circulaire en bas à droite.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-5 px-5 py-5 max-h-[68vh] overflow-y-auto">
              {/* Choix du mode de poursuite */}
              {sourceChapters.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Mode de poursuite"
                  className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-secondary/50 p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={continueMode === "chapters"}
                    onClick={() => {
                      setContinueMode("chapters");
                      if (selectedContinueChapters.length === 0) {
                        const fallbackIdx =
                          typeof series.trainingChapterIndex === "number" &&
                          series.trainingChapterIndex + 1 < sourceChapters.length
                            ? series.trainingChapterIndex + 1
                            : 0;
                        setSelectedContinueChapters([fallbackIdx]);
                      }
                    }}
                    className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                      continueMode === "chapters"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Chapitres suivants</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={continueMode === "append"}
                    disabled={!canAppendMore}
                    onClick={() => setContinueMode("append")}
                    className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-45 ${
                      continueMode === "append"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Approfondir cette partie</span>
                  </button>
                </div>
              )}

              {/* Sélection des chapitres */}
              {continueMode === "chapters" && sourceChapters.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">
                      Parties à inclure ({selectedContinueChapters.length} sélectionnée
                      {selectedContinueChapters.length > 1 ? "s" : ""})
                    </span>
                    <span className="font-mono-metric text-[11px] text-muted-foreground tabular-nums">
                      {sourceChapters.length} parties
                    </span>
                  </div>

                  <div className="max-h-56 divide-y divide-border/80 overflow-y-auto rounded-xl border border-border bg-background/60">
                    {sourceChapters.map((ch) => {
                      const isPicked = selectedContinueChapters.includes(ch.index);
                      const isCurrent = series.trainingChapterIndex === ch.index;
                      const isDone = completedSet.has(ch.index);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => toggleContinueChapter(ch.index)}
                          className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                            isPicked ? "bg-primary/8" : "hover:bg-secondary/50"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] transition-colors ${
                                isPicked
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-card text-transparent"
                              }`}
                            >
                              <Check className="h-3 w-3" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground">
                                Partie {ch.index + 1} · {sanitizeChapterTitleDisplay(ch.title)}
                              </p>
                              <p className="font-mono-metric text-[11px] text-muted-foreground tabular-nums">
                                {ch.wordCount} mots · jusqu'à {ch.maxQuestions} QCM
                              </p>
                            </div>
                          </div>

                          {isCurrent ? (
                            <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                              Actuelle
                            </span>
                          ) : isDone ? (
                            <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              Faite
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-border bg-secondary/35 p-3.5 text-xs leading-relaxed text-muted-foreground">
                  De nouveaux QCM inédits seront ajoutés à la suite de{" "}
                  <strong className="text-foreground">{cleanSeriesTitle}</strong> sans répéter les
                  notions déjà évaluées.
                </div>
              )}

              {/* Sélecteur de nombre de QCM */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">Nombre de QCM à générer</span>
                  <span className="font-mono-metric text-[11px] text-muted-foreground tabular-nums">
                    Plafond recommandé : {maxQuestionsForSelection}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[5, 10, 15, 20].map((count) => {
                    const active = continueQuestionCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setContinueQuestionCount(count)}
                        className={`min-h-[40px] rounded-xl border font-mono-metric text-xs font-semibold tabular-nums transition-colors active:scale-[0.98] ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-secondary/60"
                        }`}
                      >
                        {count} QCM
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border/80 bg-secondary/30 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setContinueModalOpen(false)}
                className="min-h-[38px] rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground hover:bg-secondary/60"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={
                  isGenerating ||
                  (continueMode === "chapters" && selectedContinueChapters.length === 0)
                }
                onClick={handleConfirmContinue}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-92 disabled:opacity-45"
              >
                <span>Continuer ({continueQuestionCount} QCM)</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // Bloc partagé de confirmation + pied de passation (utilisé dans les deux modes centré / liste)
  const finishConfirmationBlock = confirmFinishUnanswered ? (
    <div
      ref={confirmFinishRef}
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs"
    >
      <span className="leading-relaxed text-foreground">
        Il reste {unpickedRemainingCount} question{unpickedRemainingCount > 1 ? "s" : ""} sans
        réponse :{" "}
        {unpickedRemainingCount > 1
          ? "elles seront enregistrées dans vos révisions FSRS-6 à reprendre."
          : "elle sera enregistrée dans vos révisions FSRS-6 à reprendre."}
      </span>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setConfirmFinishUnanswered(false)}
          className="min-h-[36px] rounded-lg border border-border bg-card px-3 font-medium text-foreground hover:bg-secondary/50"
        >
          Continuer
        </button>
        <button
          type="button"
          onClick={handleRequestFinish}
          className="min-h-[36px] rounded-lg bg-primary px-3 font-semibold text-primary-foreground hover:opacity-90"
        >
          Oui, terminer
        </button>
      </div>
    </div>
  ) : null;

  const passationFooterBlock = (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
      <div className="flex flex-wrap items-center gap-2">
        {canAppendMore && (
          <button
            type="button"
            disabled={isGenerating}
            aria-busy={isGenerating}
            onClick={() => onAppendQuestions()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/60 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isGenerating
                ? "Génération en cours…"
                : currentChapterObj
                ? "+ 10 questions sur cette partie"
                : "+ 10 nouvelles questions"}
            </span>
          </button>
        )}

        {hasNextChapter && (
          <button
            type="button"
            disabled={isGenerating}
            aria-busy={isGenerating}
            onClick={() => onAdvanceNextChapter(series.trainingChapterIndex! + 1)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isGenerating
                ? "Préparation de la partie suivante…"
                : `Passer à la partie ${series.trainingChapterIndex! + 2}/${sourceChapters.length}`}
            </span>
          </button>
        )}
      </div>

      {(passationLayout === "list" || safeIdx + 1 < series.questions.length) && (
        <button
          type="button"
          onClick={handleRequestFinish}
          className="min-h-[42px] rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Terminer la série
        </button>
      )}
    </footer>
  );

  return (
    <div className="relative w-full pb-28" data-qcm-surface="true">
      {/* ========================================================================
          WIDGET FLÈCHE DÉCALÉ & BANDEROLE DÉROULANTE (TAPIS DÉROULANT GPU)
          Hauteur nulle (h-0) au repos : ne pousse jamais la carte et ne masque
          jamais les assertions ou justifications lors du défilement !
         ======================================================================== */}
      <div className="pointer-events-none sticky top-[116px] z-30 h-0 overflow-visible md:top-[68px]">
        <div className="pointer-events-none flex w-full items-start justify-end gap-2">
          {/* BANDEROLE HORIZONTALE DÉROULÉE DEPUIS LA FLÈCHE (CLIP-PATH GPU) */}
          <AnimatePresence initial={false}>
            {bannerOpen && (
              <motion.div
                id="passation-control-banner"
                data-passation-banner-panel="true"
                role="region"
                aria-label="Barre de contrôle et progression de la passation"
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        clipPath: "inset(0% 0% 0% 100% round 14px)",
                        x: 16,
                      }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : {
                        opacity: 1,
                        clipPath: "inset(0% 0% 0% 0% round 14px)",
                        x: 0,
                      }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        clipPath: "inset(0% 0% 0% 100% round 14px)",
                        x: 12,
                      }
                }
                transition={{
                  duration: prefersReducedMotion ? 0.01 : 0.28,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="pointer-events-auto min-w-0 flex-1 max-w-[860px] rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-[0_14px_36px_-14px_rgba(24,23,21,0.22)] backdrop-blur-md dark:shadow-[0_18px_42px_-14px_rgba(0,0,0,0.65)]"
              >
                  {/* Ligne horizontale principale de la banderole */}
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
                    {/* Pôle 1 : Leçon + Barre de progression horizontale */}
                    <div className="min-w-[180px] flex-1 space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <h2 className="truncate text-sm font-semibold text-foreground">
                          {series.displayTitle}
                        </h2>
                        <div className="flex shrink-0 items-center gap-2.5 font-mono-metric text-xs text-muted-foreground tabular-nums">
                          <span>
                            {displayedCompletedCount}/{stats.total}{" "}
                            {examMode ? "répondues" : "validées"}
                          </span>
                          {stats.answered > 0 && !examMode && (
                            <span className="font-semibold text-foreground">
                              {stats.accuracy}%
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        role="progressbar"
                        aria-valuenow={displayedProgressPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label="Progression de la série"
                        className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
                      >
                        <div
                          className="h-full w-full origin-left bg-primary transition-transform duration-300 motion-reduce:transition-none"
                          style={{ transform: `scaleX(${displayedProgressPct / 100})` }}
                        />
                      </div>
                    </div>

                    {/* Pôle 2 : Contrôles horizontaux (Vue liste | Grille | Mode examen | Chrono) */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {examMode && examSecondsLeft !== null && (
                        <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-secondary px-2.5 font-mono-metric text-xs font-semibold text-foreground tabular-nums">
                          <Timer className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>{formatCountdown(examSecondsLeft)}</span>
                        </span>
                      )}

                      <button
                        type="button"
                        aria-pressed={passationLayout === "list"}
                        onClick={() =>
                          onLayoutChange(passationLayout === "focused" ? "list" : "focused")
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {passationLayout === "focused" ? (
                          <>
                            <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Vue liste</span>
                          </>
                        ) : (
                          <>
                            <Square className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>1 par 1</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        aria-expanded={gridOpen}
                        onClick={() => setGridOpen((v) => !v)}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          gridOpen
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-background text-foreground hover:bg-secondary/70"
                        }`}
                      >
                        <Grid2X2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Grille</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (examMode && examSecondsLeft !== null && examSecondsLeft > 0) {
                            setConfirmExitExam(true);
                          } else {
                            onToggleExamMode(!examMode);
                          }
                        }}
                        className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          examMode
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-secondary/70"
                        }`}
                      >
                        {examMode ? "Mode examen actif" : "Mode examen"}
                      </button>
                    </div>
                  </div>

                  {/* Confirmation de sortie du Mode Examen */}
                  {confirmExitExam && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs">
                      <span className="text-foreground">
                        Quitter le mode examen arrêtera le chronomètre et affichera les corrections.
                        Confirmer ?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmExitExam(false)}
                          className="min-h-[32px] rounded-md border border-border bg-card px-2.5 font-medium text-foreground hover:bg-secondary/60"
                        >
                          Rester en examen
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmExitExam(false);
                            onToggleExamMode(false);
                          }}
                          className="min-h-[32px] rounded-md bg-primary px-2.5 font-semibold text-primary-foreground hover:opacity-90"
                        >
                          Quitter l'examen
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Grille de navigation dépliable + exports rapides */}
                  {gridOpen && (
                    <div className="mt-3 space-y-2.5 border-t border-border pt-3">
                      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10">
                        {series.questions.map((q, idx) => {
                          const a = series.userAnswers?.[q.id];
                          const locked = isLockedProgressiveStep(
                            series.questions,
                            idx,
                            series.userAnswers,
                            examMode
                          );
                          let cls = "border-border bg-background text-foreground hover:bg-secondary";
                          if (locked) {
                            cls =
                              "cursor-not-allowed border-dashed border-border bg-secondary/30 text-muted-foreground";
                          } else if (a?.validated && !examMode) {
                            cls = a.isCorrect
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-rose-600 bg-rose-600 text-white";
                          } else if (getEffectivePickedLetters(a).length > 0) {
                            cls = "border-primary bg-primary/10 font-semibold text-foreground";
                          }
                          if (idx === safeIdx && !locked) {
                            cls += " ring-2 ring-ring ring-offset-1 ring-offset-card";
                          }

                          return (
                            <button
                              key={q.id}
                              type="button"
                              disabled={locked}
                              aria-label={
                                locked
                                  ? `Question ${idx + 1} verrouillée`
                                  : `Aller à la question ${idx + 1}`
                              }
                              onClick={() => {
                                onFocusIndexChange(idx);
                                setGridOpen(false);
                                setBannerOpen(false);
                                if (passationLayout === "list") {
                                  window.setTimeout(() => {
                                    document
                                      .getElementById(`card-${q.id}`)
                                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                                  }, 60);
                                } else {
                                  scrollAppToTop("smooth");
                                }
                              }}
                              className={`flex h-9 items-center justify-center rounded-lg border font-mono-metric text-xs tabular-nums transition-colors ${cls}`}
                            >
                              {locked ? <Lock className="h-3 w-3" aria-hidden="true" /> : idx + 1}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isExportingPdf}
                            onClick={onExportPdf}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-foreground hover:bg-secondary"
                          >
                            {isExportingPdf ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>Exporter PDF</span>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setGridOpen(false);
                            setBannerOpen(false);
                            onResetSeries();
                            scrollAppToTop("smooth");
                          }}
                          className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                        >
                          Refaire à zéro
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* WIDGET FLÈCHE DÉCALÉ (déroule / replie le tapis de la banderole) */}
            <button
              type="button"
              data-passation-banner-trigger="true"
              aria-expanded={bannerOpen}
              aria-controls="passation-control-banner"
              aria-label={
                bannerOpen
                  ? "Replier la banderole de contrôle et de progression"
                  : "Dérouler la banderole de progression et d'options"
              }
              title={bannerOpen ? "Replier la banderole (Échap)" : "Progression et options"}
              onClick={toggleBanner}
              className={`pointer-events-auto group relative flex min-h-[42px] shrink-0 items-center gap-2 overflow-hidden rounded-xl border px-3 text-xs font-semibold shadow-[0_8px_24px_-10px_rgba(24,23,21,0.2)] backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                bannerOpen
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card/95 text-foreground hover:border-primary/60 hover:bg-card"
              }`}
            >
              <ChevronLeft
                className={`h-4 w-4 shrink-0 transition-transform duration-250 ease-out motion-reduce:transition-none ${
                  bannerOpen ? "rotate-180" : "group-hover:-translate-x-0.5"
                }`}
                aria-hidden="true"
              />
              {!bannerOpen && (
                <span className="flex items-center gap-2 font-mono-metric tabular-nums">
                  <span>
                    {displayedCompletedCount}/{stats.total}
                  </span>
                  {examMode && examSecondsLeft !== null && (
                    <span className="inline-flex items-center gap-1 rounded bg-primary/12 px-1.5 py-0.5 text-[11px] text-primary">
                      <Timer className="h-3 w-3" aria-hidden="true" />
                      {formatCountdown(examSecondsLeft)}
                    </span>
                  )}
                </span>
              )}
              {/* Micro-filet de progression en bordure inférieure quand le widget est replié */}
              {!bannerOpen && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-secondary"
                >
                  <span
                    className="block h-full w-full origin-left bg-primary transition-transform duration-300 motion-reduce:transition-none"
                    style={{ transform: `scaleX(${displayedProgressPct / 100})` }}
                  />
                </span>
              )}
            </button>
        </div>
      </div>

      {/* ========================================================================
          ZONE DE LECTURE CENTRÉE
          - Mode 1 par 1 : parfaitement centré horizontalement ET verticalement
          - Mode Vue liste : colonne centrée fluide sans aucun bandeau obstructif
         ======================================================================== */}
      {passationLayout === "focused" && currentQ ? (
        <div
          data-passation-focused-stage="true"
          className="mx-auto flex min-h-[calc(100vh-11rem)] w-full max-w-[740px] flex-col justify-center space-y-5 pt-14 xl:pt-4"
        >
          <QuestionCard
            key={`${currentQ.id}-${resetNonce}`}
            question={currentQ}
            questionIndex={safeIdx}
            totalQuestions={series.questions.length}
            answer={series.userAnswers?.[currentQ.id]}
            examMode={examMode}
            isCompetitionLevel={Boolean(series.isCompetitionLevel)}
            isLocked={isLockedProgressiveStep(
              series.questions,
              safeIdx,
              series.userAnswers,
              examMode
            )}
            initialVignette={resolveCaseInitialVignette(series.questions, currentQ)}
            struckMap={struckOptions[currentQ.id]}
            hintRevealed={Boolean(revealedHints[currentQ.id])}
            onFocusCard={() => {}}
            onJumpToPreviousStep={
              safeIdx > 0
                ? () => {
                    onFocusIndexChange(safeIdx - 1);
                    scrollAppToTop("smooth");
                  }
                : undefined
            }
            onPickOption={(l) => onPickOption(currentQ, l)}
            onToggleStrike={(l) => onToggleStrike(currentQ.id, l)}
            onHoverOptionRef={(l) => {
              hoveredOptionRef.current = l ? { qId: currentQ.id, letter: l } : null;
            }}
            onRevealHint={() => onRevealHint(currentQ.id)}
            onValidate={() => onValidateQuestion(currentQ)}
            onRetry={() => onRetryQuestion(currentQ)}
            onLogErrorCause={(c) => onLogErrorCause(currentQ, c)}
          />

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={safeIdx === 0}
              onClick={() => {
                onFocusIndexChange(safeIdx - 1);
                scrollAppToTop("smooth");
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-4 text-xs font-medium text-foreground transition-colors hover:bg-secondary/60 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Précédente</span>
            </button>

            <span className="font-mono-metric text-xs text-muted-foreground tabular-nums">
              {safeIdx + 1} / {series.questions.length}
            </span>

            {safeIdx + 1 < series.questions.length ? (
              <button
                type="button"
                onClick={() => {
                  onFocusIndexChange(safeIdx + 1);
                  scrollAppToTop("smooth");
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-foreground px-4 text-xs font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Suivante</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestFinish}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Terminer et voir mon bilan</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {finishConfirmationBlock}
          {passationFooterBlock}
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[740px] space-y-5 pt-14 xl:pt-4">
          <div className="space-y-4">
            {series.questions.map((q, idx) => (
              <QuestionCard
                key={`${q.id}-${resetNonce}`}
                question={q}
                questionIndex={idx}
                totalQuestions={series.questions.length}
                answer={series.userAnswers?.[q.id]}
                examMode={examMode}
                isCompetitionLevel={Boolean(series.isCompetitionLevel)}
                isLocked={isLockedProgressiveStep(
                  series.questions,
                  idx,
                  series.userAnswers,
                  examMode
                )}
                initialVignette={resolveCaseInitialVignette(series.questions, q)}
                struckMap={struckOptions[q.id]}
                hintRevealed={Boolean(revealedHints[q.id])}
                onFocusCard={() => onFocusIndexChange(idx)}
                onJumpToPreviousStep={
                  idx > 0
                    ? () => {
                        const prevId = series.questions[idx - 1]?.id;
                        if (prevId) {
                          document
                            .getElementById(`card-${prevId}`)
                            ?.scrollIntoView({ behavior: "smooth", block: "center" });
                        }
                      }
                    : undefined
                }
                onPickOption={(l) => onPickOption(q, l)}
                onToggleStrike={(l) => onToggleStrike(q.id, l)}
                onHoverOptionRef={(l) => {
                  hoveredOptionRef.current = l ? { qId: q.id, letter: l } : null;
                }}
                onRevealHint={() => onRevealHint(q.id)}
                onValidate={() => onValidateQuestion(q)}
                onRetry={() => onRetryQuestion(q)}
                onLogErrorCause={(c) => onLogErrorCause(q, c)}
              />
            ))}
          </div>

          {finishConfirmationBlock}
          {passationFooterBlock}
        </div>
      )}
    </div>
  );
};
