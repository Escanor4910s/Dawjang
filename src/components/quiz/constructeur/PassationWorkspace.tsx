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
import type { TraversalOrder } from "@/types/qcmTrack";
import {
  computeSeriesStats,
  formatCountdown,
  getEffectivePickedLetters,
  isLockedProgressiveStep,
  LETTERS,
  resolveCaseInitialVignette,
  scrollAppToTop,
} from "@/lib/qcmConstructeurHelpers";
import {
  formatSourceRangeLabel,
  parseCourseContentIntoUnits,
  resolveSourceAnchorUnit,
  sanitizeChapterTitleDisplay,
} from "@/lib/qcmPedagogyEngine";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QuestionCard } from "./QuestionCard";
import { FocusQuestionStage } from "./FocusQuestionStage";
import { SyncedCourseViewer } from "./SyncedCourseViewer";
import {
  useMobileFocusChrome,
  useMobileMorphDock,
} from "@/contexts/MobileChromeContext";
import { ShareVictoryCard } from "@/components/mobile/ShareVictoryCard";
import { useGamification } from "@/hooks/useGamification";
import { triggerHaptic } from "@/lib/mobileMotion";
import { MobilePassationDrawer } from "./MobilePassationDrawer";
import {
  useOptionalCourseViewer,
  useSyncCourseSource,
} from "@/contexts/CourseViewerContext";
import { extractPageNumberFromLabel, isCourseUuid } from "@/lib/pdf/courseSourceRef";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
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
  Pause,
  Plus,
  RotateCcw,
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
  isTriggerSpinning?: (triggerKey: string) => boolean;
  isTriggerDisabled?: (triggerKey: string, allowSecondOrb?: boolean) => boolean;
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
  onRedirectToLibrary?: () => void;
  onAppendQuestions: (count?: number) => void;
  onContinueSeries: (req: ContinueSeriesRequest) => void;
  onAdvanceNextChapter: (nextChapterIdx: number) => void;
  onReviewMissed: () => void;
  onResetSeries: () => void;
  onExportPdf: () => void;
  onGoToStudio: () => void;
  onCourseViewerOpenChange?: (open: boolean) => void;
  /** Actions Track v3 : démarrage Couverture C(N+1) et reprise opt-in des erreurs */
  onStartNextCoverageCycle?: (traversalOrder: TraversalOrder, count: number) => void;
  onLaunchOptInMissedSession?: (missedOnly: boolean, injectCount: number) => void;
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
  isTriggerSpinning,
  isTriggerDisabled,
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
  onRedirectToLibrary,
  onAppendQuestions,
  onContinueSeries,
  onAdvanceNextChapter,
  onReviewMissed,
  onResetSeries,
  onExportPdf,
  onGoToStudio,
  onCourseViewerOpenChange,
  onStartNextCoverageCycle,
  onLaunchOptInMissedSession,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { streakDays } = useGamification();
  const [bannerOpen, setBannerOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const isPassationActive = !showDebrief && series.questions.length > 0;
  // Mode Focus mobile : démonte le header global (+50px) et bascule la capsule flottante
  useMobileFocusChrome(isPassationActive, { hideHeader: true, hideNav: true });
  const [gridOpen, setGridOpen] = useState(false);
  const [courseViewerOpen, setCourseViewerOpen] = useState(false);
  const [viewerSyncNonce, setViewerSyncNonce] = useState(0);
  const [viewerRequestedUnit, setViewerRequestedUnit] = useState<number | null>(null);
  const [viewerRequestedQuote, setViewerRequestedQuote] = useState<string | null>(null);
  const [confirmExitExam, setConfirmExitExam] = useState(false);
  const [confirmFinishUnanswered, setConfirmFinishUnanswered] = useState(false);
  const [continueModalOpen, setContinueModalOpen] = useState(false);
  const [continueMode, setContinueMode] = useState<"chapters" | "append">("chapters");
  const [selectedContinueChapters, setSelectedContinueChapters] = useState<number[]>([]);
  const [continueQuestionCount, setContinueQuestionCount] = useState<number>(10);
  const [redirectSeconds, setRedirectSeconds] = useState<number>(5);
  const [redirectPaused, setRedirectPaused] = useState<boolean>(false);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);

  const hoveredOptionRef = useRef<{ qId: string; letter: OptionLetter } | null>(null);
  const confirmFinishRef = useRef<HTMLDivElement | null>(null);

  const stats = useMemo(() => computeSeriesStats(series), [series]);
  const currentStreak = useMemo(() => {
    let s = 0;
    for (const q of series.questions) {
      const a = series.userAnswers?.[q.id];
      if (!a?.validated) continue;
      if (a.isCorrect) s++;
      else s = 0;
    }
    return s;
  }, [series.questions, series.userAnswers]);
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
    !series.isFsrsReviewSession;
  const hasCourseSupport = Boolean(sourceCourse && sourceCourse.content.trim().length >= 40);
  const pdfViewer = useOptionalCourseViewer();
  const resolvedCourseTitle =
    sourceCourse?.title || series.courseRootTitle?.trim() || series.displayTitle;
  const resolvedCourseDocumentId = isCourseUuid(sourceCourse?.id)
    ? sourceCourse.id
    : isCourseUuid(series.trainingSourceCourseId)
    ? series.trainingSourceCourseId
    : sourceCourse?.id || series.trainingSourceCourseId || "";
  const useUnifiedPdfViewer = Boolean(
    pdfViewer && (sourceCourse || series.courseRootTitle?.trim())
  );
  const canShowCourseViewer = useUnifiedPdfViewer || hasCourseSupport;
  const isCurrentQValidated = Boolean(currentQ && series.userAnswers?.[currentQ.id]?.validated);

  const syncedCourseRef = useMemo(() => {
    if (!useUnifiedPdfViewer || examMode || showDebrief) return null;
    const targetPage =
      currentQ?.sourceRef?.page ??
      currentQ?.sourceAnchor?.unitIndex ??
      extractPageNumberFromLabel(currentQ?.sourceAnchor?.pageOrSlide) ??
      currentChapterObj?.sourceRange?.startUnit ??
      1;
    const targetQuote = isCurrentQValidated
      ? currentQ?.sourceRef?.quote || currentQ?.sourceAnchor?.exactQuote || undefined
      : undefined;
    return {
      documentId: resolvedCourseDocumentId,
      page: targetPage,
      quote: targetQuote,
      title: resolvedCourseTitle,
    };
  }, [
    useUnifiedPdfViewer,
    resolvedCourseDocumentId,
    resolvedCourseTitle,
    examMode,
    showDebrief,
    currentQ,
    isCurrentQValidated,
    currentChapterObj,
  ]);

  useSyncCourseSource(syncedCourseRef);

  const isAnyCourseViewerOpen = useUnifiedPdfViewer
    ? Boolean(pdfViewer?.isOpen)
    : courseViewerOpen;

  // Nombre réel de questions encore sans aucune sélection ni validation
  const unpickedRemainingCount = Math.max(0, stats.total - pickedOrValidatedCount);

  // Synchronise l'état de la visionneuse vers le parent + verrouille en mode examen / bilan
  useEffect(() => {
    if (examMode || showDebrief) {
      setCourseViewerOpen(false);
      pdfViewer?.closeViewer();
      pdfViewer?.syncActiveItem(null);
    }
  }, [examMode, showDebrief, pdfViewer]);

  useEffect(() => {
    onCourseViewerOpenChange?.(isAnyCourseViewerOpen && !examMode && !showDebrief);
  }, [isAnyCourseViewerOpen, examMode, showDebrief, onCourseViewerOpenChange]);

  // Suivi discret du défilement (vue liste longue ou explications détaillées) pour le retour en haut en 1 geste
  useEffect(() => {
    if (!isPassationActive || typeof document === "undefined" || typeof window === "undefined") {
      setShowScrollTop(false);
      return;
    }

    let rafId: number | null = null;
    let scheduled = false;

    const evaluateScroll = () => {
      scheduled = false;
      rafId = null;
      const splitPane = document.querySelector<HTMLElement>('[data-study-scroll-pane="true"]');
      const appMain = document.querySelector<HTMLElement>('[data-app-scroll-container="true"]');

      let scrollTop = 0;
      let scrollHeight = 0;
      let clientHeight = 0;

      if (splitPane && splitPane.scrollHeight > splitPane.clientHeight + 2) {
        scrollTop = splitPane.scrollTop;
        scrollHeight = splitPane.scrollHeight;
        clientHeight = splitPane.clientHeight;
      } else if (appMain && appMain.scrollHeight > appMain.clientHeight + 2) {
        scrollTop = appMain.scrollTop;
        scrollHeight = appMain.scrollHeight;
        clientHeight = appMain.clientHeight;
      } else {
        const docEl = document.documentElement;
        scrollTop = window.scrollY || docEl.scrollTop || 0;
        scrollHeight = docEl.scrollHeight || 0;
        clientHeight = window.innerHeight || docEl.clientHeight || 0;
      }

      const maxScroll = Math.max(0, scrollHeight - clientHeight);
      if (maxScroll < 220) {
        setShowScrollTop((prev) => (prev ? false : prev));
        return;
      }

      const enterThreshold = Math.min(360, Math.max(200, Math.round(maxScroll * 0.65)));
      const exitThreshold = Math.min(140, Math.round(enterThreshold * 0.55));
      setShowScrollTop((prev) => (prev ? scrollTop >= exitThreshold : scrollTop >= enterThreshold));
    };

    const scheduleEvaluate = () => {
      if (scheduled) return;
      scheduled = true;
      rafId = window.requestAnimationFrame(evaluateScroll);
    };

    const splitPane = document.querySelector<HTMLElement>('[data-study-scroll-pane="true"]');
    const appMain = document.querySelector<HTMLElement>('[data-app-scroll-container="true"]');

    splitPane?.addEventListener("scroll", scheduleEvaluate, { passive: true });
    appMain?.addEventListener("scroll", scheduleEvaluate, { passive: true });
    window.addEventListener("scroll", scheduleEvaluate, { passive: true });
    window.addEventListener("resize", scheduleEvaluate, { passive: true });
    evaluateScroll();

    return () => {
      if (scheduled && rafId !== null) window.cancelAnimationFrame(rafId);
      splitPane?.removeEventListener("scroll", scheduleEvaluate);
      appMain?.removeEventListener("scroll", scheduleEvaluate);
      window.removeEventListener("scroll", scheduleEvaluate);
      window.removeEventListener("resize", scheduleEvaluate);
    };
  }, [isPassationActive, passationLayout, series.id, safeIdx, isAnyCourseViewerOpen]);

  const handleToggleCourseSupport = () => {
    if (examMode || !canShowCourseViewer) return;
    if (useUnifiedPdfViewer && pdfViewer) {
      if (pdfViewer.isOpen) {
        pdfViewer.closeViewer();
      } else {
        void pdfViewer.openCourseAt(
          syncedCourseRef ?? {
            documentId: resolvedCourseDocumentId,
            page: currentChapterObj?.sourceRange?.startUnit ?? 1,
            title: resolvedCourseTitle,
          }
        );
      }
      return;
    }
    if (!sourceCourse) return;
    setCourseViewerOpen((v) => !v);
  };
  const handleToggleCourseSupportRef = useRef(handleToggleCourseSupport);
  handleToggleCourseSupportRef.current = handleToggleCourseSupport;

  const handleOpenSourceForQuestion = (q: QuizQuestion) => {
    if (examMode || !canShowCourseViewer) return;
    if (useUnifiedPdfViewer && pdfViewer) {
      const targetPage =
        q.sourceRef?.page ??
        q.sourceAnchor?.unitIndex ??
        extractPageNumberFromLabel(q.sourceAnchor?.pageOrSlide) ??
        currentChapterObj?.sourceRange?.startUnit ??
        1;
      const targetQuote = q.sourceRef?.quote || q.sourceAnchor?.exactQuote || undefined;
      void pdfViewer.openCourseAt({
        documentId: resolvedCourseDocumentId,
        page: targetPage,
        quote: targetQuote,
        title: resolvedCourseTitle,
      });
      return;
    }
    if (!sourceCourse) return;
    const units =
      sourceCourse.documentUnits && sourceCourse.documentUnits.length > 0
        ? sourceCourse.documentUnits
        : parseCourseContentIntoUnits(sourceCourse.content);
    const resolvedUnit = resolveSourceAnchorUnit(units, q.sourceAnchor, currentChapterObj);
    setViewerRequestedUnit(resolvedUnit);
    setViewerRequestedQuote(q.sourceAnchor?.exactQuote || null);
    setViewerSyncNonce((n) => n + 1);
    setCourseViewerOpen(true);
  };

  // Réinitialise les confirmations éphémères lorsqu'on change de série
  useEffect(() => {
    setConfirmExitExam(false);
    setConfirmFinishUnanswered(false);
    setGridOpen(false);
    setContinueModalOpen(false);
  }, [series.id]);

  // Redirection automatique vers « Mes séries » après 5s sur le bilan (pausable à tout moment)
  useEffect(() => {
    if (!showDebrief) {
      setRedirectSeconds(5);
      setRedirectPaused(false);
      return;
    }
    setRedirectSeconds(5);
    setRedirectPaused(false);
  }, [showDebrief, series.id]);

  useEffect(() => {
    if (!showDebrief || !onRedirectToLibrary || redirectPaused || continueModalOpen) return;
    if (redirectSeconds <= 0) {
      onRedirectToLibrary();
      return;
    }
    const timer = window.setTimeout(() => {
      setRedirectSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [showDebrief, onRedirectToLibrary, redirectPaused, continueModalOpen, redirectSeconds]);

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

      const insideRadiogroup = Boolean(target?.closest('[role="radiogroup"]'));

      if (
        key === "j" ||
        (passationLayout === "focused" && e.key === "ArrowRight" && !insideRadiogroup)
      ) {
        e.preventDefault();
        if (safeIdx + 1 < series.questions.length) {
          onFocusIndexChange(safeIdx + 1);
          scrollAppToTop("smooth");
        }
        return;
      }
      if (
        key === "k" ||
        (passationLayout === "focused" && e.key === "ArrowLeft" && !insideRadiogroup)
      ) {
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

      if (key === "s" && !examMode && canShowCourseViewer) {
        e.preventDefault();
        handleToggleCourseSupportRef.current();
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
    canShowCourseViewer,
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
    setMobileDrawerOpen(false);
    onFinishSeries();
    scrollAppToTop("smooth");
  };

  const handleRequestFinishRef = useRef(handleRequestFinish);
  handleRequestFinishRef.current = handleRequestFinish;
  const onValidateQuestionRef = useRef(onValidateQuestion);
  onValidateQuestionRef.current = onValidateQuestion;
  const onFocusIndexChangeRef = useRef(onFocusIndexChange);
  onFocusIndexChangeRef.current = onFocusIndexChange;

  const currentQuestionPickedCount = currentQ
    ? getEffectivePickedLetters(series.userAnswers?.[currentQ.id]).length
    : 0;
  const canQuickValidateMobile =
    passationLayout === "focused" &&
    !examMode &&
    Boolean(currentQ) &&
    !isCurrentQValidated &&
    currentQuestionPickedCount > 0;

  // Contrôles injectés dans la capsule flottante unique MobileMorphDock (zéro double barre)
  const morphDockControls = useMemo(() => {
    if (!isPassationActive) return null;
    const totalCount = series.questions.length;

    return (
      <>
        {passationLayout === "focused" && (
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => {
              triggerHaptic("light");
              onFocusIndexChangeRef.current(safeIdx - 1);
              scrollAppToTop("smooth");
            }}
            aria-label="Question précédente"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] border border-border/80 bg-background text-foreground transition-transform active:scale-90 disabled:opacity-35"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            setMobileDrawerOpen(true);
          }}
          aria-label="Ouvrir la grille et les options"
          className="inline-flex h-10 items-center gap-1.5 rounded-[15px] border border-border/80 bg-background px-3 font-mono-metric text-xs font-semibold tabular-nums text-foreground transition-transform active:scale-95"
        >
          {examMode && examSecondsLeft !== null ? (
            <>
              <Timer className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{formatCountdown(examSecondsLeft)}</span>
            </>
          ) : (
            <>
              <Grid2X2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>
                {passationLayout === "focused"
                  ? `${safeIdx + 1}/${totalCount}`
                  : `${displayedCompletedCount}/${stats.total}`}
              </span>
            </>
          )}
        </button>

        {canShowCourseViewer && !examMode && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              handleToggleCourseSupportRef.current();
            }}
            aria-pressed={isAnyCourseViewerOpen}
            aria-label="Voir le cours"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] border transition-transform active:scale-90 ${
              isAnyCourseViewerOpen
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border/80 bg-background text-foreground"
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

        {canQuickValidateMobile && currentQ ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              onValidateQuestionRef.current(currentQ);
            }}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[16px] bg-primary px-4 text-xs font-semibold text-primary-foreground transition-transform active:scale-[0.97]"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Valider</span>
          </button>
        ) : passationLayout === "focused" && safeIdx + 1 < totalCount ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onFocusIndexChangeRef.current(safeIdx + 1);
              scrollAppToTop("smooth");
            }}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[16px] bg-foreground px-4 text-xs font-semibold text-background transition-transform active:scale-[0.97]"
          >
            <span>Suivante</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              handleRequestFinishRef.current();
            }}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[16px] bg-primary px-4 text-xs font-semibold text-primary-foreground transition-transform active:scale-[0.97]"
          >
            <span>Terminer</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </>
    );
  }, [
    isPassationActive,
    passationLayout,
    safeIdx,
    series.questions.length,
    examMode,
    examSecondsLeft,
    displayedCompletedCount,
    stats.total,
    canShowCourseViewer,
    isAnyCourseViewerOpen,
    canQuickValidateMobile,
    currentQ,
  ]);

  useMobileMorphDock(morphDockControls, displayedProgressPct, isPassationActive);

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
        <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground">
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
            ringClass: "text-emerald-600 dark:text-emerald-400",
            badgeBg: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-600/25",
            verdict: "Maîtrise solide sur cette partie. Vous pouvez enchaîner sereinement.",
          }
        : stats.scoreOutOf20 >= 10
        ? {
            ringClass: "text-amber-500 dark:text-amber-400",
            badgeBg: "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-600/25",
            verdict: "Bases acquises avec quelques points fragiles enregistrés en FSRS-6.",
          }
        : {
            ringClass: "text-rose-500 dark:text-rose-400",
            badgeBg: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-600/25",
            verdict: "Notions à consolider : reprenez vos erreurs avant d'avancer.",
          };

    const ringRadius = 42;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const scoreRatio = Math.max(0, Math.min(1, stats.scoreOutOf20 / 20));
    const ringDashOffset = ringCircumference * (1 - scoreRatio);
    const completedSet = new Set(completedChapterIndices);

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
          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-7">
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
                <h2 className="font-display text-[22px] sm:text-[25px] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground">
                  {cleanSeriesTitle}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-medium text-muted-foreground">
                  <span>{series.courseRootTitle}</span>
                  {hasTrainingChapter && (
                    <span className="font-mono-metric tabular-nums text-foreground/80">
                      Partie {series.trainingChapterIndex! + 1}/{sourceChapters.length}
                    </span>
                  )}
                </div>
              </div>

              <p className="max-w-[54ch] text-[13px] leading-relaxed text-muted-foreground">
                {scoreTone.verdict}
              </p>
            </div>

            {/* Jauge circulaire de précision /20 */}
            <div className="relative flex h-24 w-24 sm:h-[112px] sm:w-[112px] shrink-0 items-center justify-center self-start sm:self-center">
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
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                  className={scoreTone.ringClass}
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
                <span className="mt-1 font-mono-metric text-[10.5px] font-medium text-muted-foreground">
                  sur 20 ({stats.accuracy}%)
                </span>
              </div>
            </div>
          </div>

          {/* Jauge proportionnelle 3 segments + 3 compteurs harmonisés */}
          <div className="border-t border-border/80 bg-secondary/25 px-4 py-4 sm:px-7 sm:py-5 space-y-4">
            <div
              className="flex h-2 w-full overflow-hidden rounded-full bg-border/70"
              aria-label={`Répartition : ${stats.exact} exactes, ${stats.partial} partielles, ${toReviewCount} à reprendre`}
            >
              {stats.exact > 0 && (
                <div
                  className="h-full bg-emerald-600 dark:bg-emerald-500 transition-transform duration-300"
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

            <dl className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border/80 bg-background/70 py-3">
              <div className="px-2.5 sm:px-4">
                <dt className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Exactes
                </dt>
                <dd className="mt-1 font-mono-metric text-[19px] sm:text-[22px] font-semibold text-foreground tabular-nums">
                  {stats.exact}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    / {stats.total}
                  </span>
                </dd>
              </div>

              <div className="px-2.5 sm:px-4">
                <dt className="text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">
                  Partielles
                </dt>
                <dd className="mt-1 font-mono-metric text-[19px] sm:text-[22px] font-semibold text-foreground tabular-nums">
                  {stats.partial}
                </dd>
              </div>

              <div className="px-2.5 sm:px-4">
                <dt className="text-[11.5px] font-semibold text-rose-700 dark:text-rose-300">
                  À reprendre
                </dt>
                <dd className="mt-1 font-mono-metric text-[19px] sm:text-[22px] font-semibold text-foreground tabular-nums">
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

            {/* Couverture réelle Track v3 & Pastille C(N) atteinte */}
            {(typeof series.coverageAfterPct === "number" || series.cycleNumber) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-background/80 px-4 py-2.5 text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-metric font-semibold text-foreground">
                    Cycle C{series.cycleNumber || 1}
                  </span>
                  {typeof series.coverageBeforePct === "number" &&
                  typeof series.coverageAfterPct === "number" ? (
                    <span className="text-muted-foreground">
                      Couverture : {Math.round(series.coverageBeforePct)}% →{" "}
                      <strong className="font-mono-metric text-foreground">
                        {Math.round(series.coverageAfterPct)}%
                      </strong>
                    </span>
                  ) : typeof series.coverageAfterPct === "number" ? (
                    <span className="text-muted-foreground">
                      Couverture :{" "}
                      <strong className="font-mono-metric text-foreground">
                        {Math.round(series.coverageAfterPct)}%
                      </strong>
                    </span>
                  ) : null}
                  {series.badgeUnlockedNow && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-600/30 bg-emerald-500/10 px-2 py-0.5 font-mono-metric text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
                      />
                      <span>Pastille C{series.cycleNumber || 1} validée (100 %)</span>
                    </span>
                  )}
                </div>

                {(series.badgeUnlockedNow || series.coverageAfterPct === 100) &&
                  onStartNextCoverageCycle && (
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => {
                        setRedirectPaused(true);
                        onStartNextCoverageCycle(series.traversalOrder || "progressive", 10);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-[11.5px] font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-45"
                    >
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Démarrer Couverture C{(series.cycleNumber || 1) + 1}</span>
                    </button>
                  )}
              </div>
            )}

            {/* Proposition opt-in stricte de reprise des erreurs (jamais forcée dans les sessions inédites) */}
            {(series.pendingMissedCount ?? 0) > 0 && onLaunchOptInMissedSession && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border/80 bg-background/80 px-4 py-2.5 text-xs">
                <span className="text-muted-foreground tabular-nums">
                  <strong className="font-semibold text-foreground">
                    {series.pendingMissedCount} erreur{(series.pendingMissedCount || 0) > 1 ? "s" : ""}
                  </strong>{" "}
                  en attente sur cette partie (jamais réinjectées sans votre accord).
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => {
                      setRedirectPaused(true);
                      onLaunchOptInMissedSession(true, series.pendingMissedCount || 1);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-45"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reprendre ({series.pendingMissedCount})</span>
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => {
                      setRedirectPaused(true);
                      onLaunchOptInMissedSession(false, Math.min(3, series.pendingMissedCount || 1));
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-45"
                  >
                    <span>Mixte +{Math.min(3, series.pendingMissedCount || 1)} reprises</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Barre d'actions hiérarchisée : Primaire (Poursuivre / Reprendre erreurs) + Secondaires propres */}
          <div className="border-t border-border/80 px-6 py-5 sm:px-7 space-y-3">
            {onRedirectToLibrary && !redirectPaused && !continueModalOpen && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/35 px-3.5 py-2 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  Retour vers « Mes séries » dans{" "}
                  <strong className="font-semibold text-foreground">{redirectSeconds} s</strong>
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setRedirectPaused(true)}
                    className="inline-flex items-center gap-1 font-medium text-foreground hover:text-primary transition-colors"
                  >
                    <Pause className="h-3 w-3" aria-hidden="true" />
                    <span>Rester ici</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRedirectToLibrary()}
                    className="font-semibold text-primary hover:underline underline-offset-4"
                  >
                    Y aller maintenant
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {canContinueSeries && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setRedirectPaused(true);
                    openContinueModal();
                  }}
                  className="inline-flex min-h-[44px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[13px] font-semibold text-primary-foreground shadow-sm transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Poursuivre la série</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              {toReviewCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setRedirectPaused(true);
                    onReviewMissed();
                  }}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-semibold transition-[opacity,background-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    !canContinueSeries
                      ? "bg-primary text-primary-foreground hover:opacity-90"
                      : "border border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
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
                    setRedirectPaused(true);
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
                    setRedirectPaused(true);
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
                  onClick={() => {
                    setRedirectPaused(true);
                    onExportPdf();
                  }}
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
                  setRedirectPaused(true);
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

        {/* Carte virale de partage promo & défi Duel */}
        <ShareVictoryCard
          title={cleanSeriesTitle}
          scoreOutOf20={stats.scoreOutOf20}
          accuracyPct={stats.accuracy}
          subject={series.folderName || series.courseRootTitle}
          streakDays={streakDays}
        />

        {/* MINI-MODAL « POURSUIVRE LA SÉRIE » (Choix des chapitres + volume QCM -> lance LiveGenerationOrb) */}
        <Dialog open={continueModalOpen} onOpenChange={setContinueModalOpen}>
          <DialogContent className="sm:max-w-[500px] rounded-2xl border border-border bg-card p-0 overflow-hidden gap-0">
            <DialogHeader className="border-b border-border/80 px-5 pt-5 pb-4">
              <DialogTitle className="font-display text-[20px] font-semibold tracking-tight text-foreground">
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
                        ? "bg-card text-foreground shadow-sm"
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
                        ? "bg-card text-foreground shadow-sm"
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
                            isPicked ? "bg-primary/10" : "hover:bg-secondary/50"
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
                                Partie {ch.index + 1} — {sanitizeChapterTitleDisplay(ch.title)}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 font-mono-metric text-[11px] text-muted-foreground tabular-nums">
                                <span>{ch.wordCount.toLocaleString("fr-FR")} mots</span>
                                {ch.sourceRange && (
                                  <span>{formatSourceRangeLabel(ch.sourceRange)}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {isCurrent ? (
                            <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                              Actuelle
                            </span>
                          ) : isDone ? (
                            <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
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
                  <span className="text-[11px] text-muted-foreground">
                    Renouvellement garanti sans doublons
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[5, 7, 10, 15, 20].map((count) => {
                    const active = continueQuestionCount === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setContinueQuestionCount(count)}
                        className={`min-h-[40px] rounded-xl border font-mono-metric text-xs font-semibold tabular-nums transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-secondary/60"
                        }`}
                      >
                        {count}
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
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-92 disabled:opacity-45"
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

  const append5Key = `append:${series.id}:5`;
  const append10Key = `append:${series.id}:10`;
  const nextPartKey = `next-part:${series.id}`;
  const spin5 = isTriggerSpinning ? isTriggerSpinning(append5Key) : false;
  const spin10 = isTriggerSpinning ? isTriggerSpinning(append10Key) : false;
  const spinNextPart = isTriggerSpinning ? isTriggerSpinning(nextPartKey) : false;
  const dis5 = isTriggerDisabled ? isTriggerDisabled(append5Key, true) : isGenerating;
  const dis10 = isTriggerDisabled ? isTriggerDisabled(append10Key, true) : isGenerating;
  const disNextPart = isTriggerDisabled ? isTriggerDisabled(nextPartKey, false) : isGenerating;

  const passationFooterBlock = (
    <>
      {(spin5 || spin10) && (
        <div
          role="status"
          aria-live="polite"
          className="hidden md:flex items-center gap-2.5 rounded-xl border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs text-foreground"
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" aria-hidden="true" />
          <span className="tabular-nums">
            Ajout de +{spin10 ? 10 : 5} QCM inédits en cours — vous pouvez continuer à répondre sans
            interruption.
          </span>
        </div>
      )}
      <footer className="hidden md:flex flex-wrap items-center justify-between gap-3 border-t border-border/80 pt-5">
      <div className="flex flex-wrap items-center gap-2">
        {canAppendMore && (
          <div
            role="group"
            aria-label="Ajouter des QCM à cette série"
            className="inline-flex items-center overflow-hidden rounded-xl border border-border bg-card"
          >
            <button
              type="button"
              disabled={dis5}
              aria-busy={spin5}
              aria-label="Ajouter 5 QCM"
              title={
                spin5
                  ? "Ajout de +5 QCM en cours…"
                  : "Ajouter 5 QCM inédits (un 2e lot peut être mis en file)"
              }
              onClick={() => onAppendQuestions(5)}
              className="inline-flex min-h-[42px] items-center gap-1.5 border-r border-border px-3.5 text-xs font-semibold tabular-nums text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary/60 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              {spin5 ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              )}
              <span>+5 QCM</span>
            </button>
            <button
              type="button"
              disabled={dis10}
              aria-busy={spin10}
              aria-label="Ajouter 10 QCM"
              title={
                spin10
                  ? "Ajout de +10 QCM en cours…"
                  : "Ajouter 10 QCM inédits (un 2e lot peut être mis en file)"
              }
              onClick={() => onAppendQuestions(10)}
              className="inline-flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-semibold tabular-nums text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary/60 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              {spin10 ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              )}
              <span>+10 QCM</span>
            </button>
          </div>
        )}

        {hasNextChapter && (
          <button
            type="button"
            disabled={disNextPart}
            aria-busy={spinNextPart}
            onClick={() => onAdvanceNextChapter(series.trainingChapterIndex! + 1)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {spinNextPart ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {spinNextPart
                ? "Préparation…"
                : `Partie ${series.trainingChapterIndex! + 2}/${sourceChapters.length}`}
            </span>
          </button>
        )}
      </div>

      {(passationLayout === "list" || safeIdx + 1 < series.questions.length) && (
        <button
          type="button"
          onClick={handleRequestFinish}
          className="min-h-[42px] rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Terminer la série
        </button>
      )}
      </footer>
    </>
  );

  return (
    <div className="relative w-full pb-24 md:pb-28" data-qcm-surface="true">
      {/* MICRO-BARRE CONTEXTUELLE MOBILE (safe-area-top uniquement en mode examen où la barre d'onglets est masquée) */}
      <div
        className={`mb-3 flex items-center justify-between gap-2 md:hidden ${
          examMode ? "pt-[env(safe-area-inset-top,0px)]" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            if (onRedirectToLibrary) onRedirectToLibrary();
            else onGoToStudio();
          }}
          aria-label="Quitter la passation"
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground active:bg-secondary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Séries</span>
        </button>

        <p className="min-w-0 flex-1 truncate text-center text-xs font-semibold text-foreground">
          {series.displayTitle}
        </p>

        <span className="shrink-0 font-mono-metric text-[11px] font-semibold text-muted-foreground tabular-nums">
          {stats.answered > 0 && !examMode
            ? `${stats.accuracy}%`
            : `${displayedCompletedCount}/${stats.total}`}
        </span>
      </div>
      {/* ========================================================================
          WIDGET FLÈCHE DÉCALÉ & BANDEROLE DÉROULANTE (TAPIS DÉROULANT GPU)
          Hauteur nulle (h-0) au repos : ne pousse jamais la carte et ne masque
          jamais les assertions ou justifications lors du défilement !
         ======================================================================== */}
      <div className="hidden md:block pointer-events-none sticky top-[116px] z-30 h-0 overflow-visible md:top-[68px]">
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

                      {canShowCourseViewer && (
                        <button
                          type="button"
                          disabled={examMode}
                          aria-pressed={isAnyCourseViewerOpen}
                          title={
                            examMode
                              ? "Support masqué en mode examen"
                              : isAnyCourseViewerOpen
                              ? "Masquer le support du cours (V)"
                              : "Ouvrir le support du cours (V)"
                          }
                          onClick={() => {
                            handleToggleCourseSupport();
                            setBannerOpen(false);
                          }}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            isAnyCourseViewerOpen
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-background text-foreground hover:bg-secondary/70"
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Voir le cours</span>
                        </button>
                      )}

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

            {/* RACCOURCI DIRECT VISIONNEUSE SLIDES / PDF (hors mode examen, quand banderole repliée) */}
            {canShowCourseViewer && !examMode && !bannerOpen && (
              <button
                type="button"
                data-synced-viewer-trigger="true"
                aria-pressed={isAnyCourseViewerOpen}
                aria-label={
                  isAnyCourseViewerOpen
                    ? "Fermer le support du cours"
                    : "Ouvrir le support du cours (raccourci V)"
                }
                title={isAnyCourseViewerOpen ? "Fermer le support (V)" : "Voir le cours (V)"}
                onClick={handleToggleCourseSupport}
                className={`pointer-events-auto inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold shadow-[0_8px_24px_-10px_rgba(24,23,21,0.18)] backdrop-blur-md transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isAnyCourseViewerOpen
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card/95 text-foreground hover:border-primary/60 hover:bg-card"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Voir le cours</span>
              </button>
            )}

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
                    <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">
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
          ZONE DE LECTURE CENTRÉE + VISIONNEUSE SYNCHRONISÉE SLIDES / PDF
          - Support fermé : mode 1 par 1 parfaitement centré horizontalement & verticalement
          - Support ouvert (xl+) : split-pane synchronisé sans écraser la carte (<1280px : tiroir)
         ======================================================================== */}
      <div
        className={
          courseViewerOpen && !examMode
            ? "mx-auto flex w-full max-w-[1240px] items-start justify-center gap-6"
            : "w-full"
        }
      >
        <div className="min-w-0 flex-1">
          {passationLayout === "focused" && currentQ ? (
            <div
              data-passation-focused-stage="true"
              className="mx-auto flex md:min-h-[calc(100vh-11rem)] w-full max-w-[740px] flex-col justify-center space-y-5 pt-2 md:pt-14 xl:pt-4"
            >
              <FocusQuestionStage
                key={series.id}
                question={currentQ}
                questionIndex={safeIdx}
                totalQuestions={series.questions.length}
                seriesQuestions={series.questions}
                seriesAnswers={series.userAnswers}
                resetNonce={resetNonce}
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
                currentStreak={currentStreak}
                onJumpToIndex={(idx) => {
                  onFocusIndexChange(idx);
                  scrollAppToTop("smooth");
                }}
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
                onOpenSourceUnit={
                  canShowCourseViewer && !examMode
                    ? () => handleOpenSourceForQuestion(currentQ)
                    : undefined
                }
              />

              <div className="hidden md:flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={safeIdx === 0}
                  onClick={() => {
                    onFocusIndexChange(safeIdx - 1);
                    scrollAppToTop("smooth");
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-4 text-xs font-medium text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary/60 active:scale-[0.98] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-foreground px-4 text-xs font-semibold text-background transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>Suivante</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRequestFinish}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            <div className="mx-auto w-full max-w-[740px] space-y-5 pt-2 md:pt-14 xl:pt-4">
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
                    currentStreak={currentStreak}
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
                    onOpenSourceAnchor={
                      canShowCourseViewer && !examMode
                        ? () => {
                            onFocusIndexChange(idx);
                            handleOpenSourceForQuestion(q);
                          }
                        : undefined
                    }
                  />
                ))}
              </div>

              {finishConfirmationBlock}
              {passationFooterBlock}
            </div>
          )}
        </div>

        <SyncedCourseViewer
          isOpen={!useUnifiedPdfViewer && courseViewerOpen && !examMode}
          onClose={() => setCourseViewerOpen(false)}
          course={sourceCourse}
          chapters={sourceChapters}
          activeChapterIndex={series.trainingChapterIndex}
          activeQuestion={currentQ || null}
          activeQuestionNumber={safeIdx + 1}
          isQuestionValidated={Boolean(currentQ && series.userAnswers?.[currentQ.id]?.validated)}
          examMode={examMode}
          syncRequestNonce={viewerSyncNonce}
          requestedUnitIndex={viewerRequestedUnit}
          requestedQuote={viewerRequestedQuote}
        />
      </div>

      {/* Flèche discrète de retour en haut (apparaît après défilement, sans gêner le dock ni l'orbe) */}
      <AnimatePresence>
        {showScrollTop && !mobileDrawerOpen && !continueModalOpen && (
          <motion.button
            key="passation-scroll-top"
            type="button"
            data-passation-scroll-top="true"
            aria-label="Revenir en haut du QCM"
            title="Revenir en haut"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 10, scale: 0.94 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    y: 8,
                    scale: 0.94,
                    transition: {
                      duration: 0.13,
                      ease: [0.23, 1, 0.32, 1],
                    },
                  }
            }
            transition={{
              duration: prefersReducedMotion ? 0.01 : 0.18,
              ease: [0.23, 1, 0.32, 1],
            }}
            onClick={() => {
              triggerHaptic("light");
              scrollAppToTop(prefersReducedMotion ? "auto" : "smooth");
            }}
            className={`fixed right-4 z-30 flex h-11 w-11 items-center justify-center rounded-full border border-border/90 bg-card/95 text-foreground shadow-[0_6px_20px_-6px_rgba(15,15,18,0.22)] backdrop-blur-md transition-[background-color,border-color,transform] duration-150 hover:border-foreground/30 hover:bg-card active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.65)] md:bottom-6 md:right-[92px] ${
              isGenerating
                ? "bottom-[calc(var(--mobile-dock-offset,5.25rem)+3.25rem)]"
                : "bottom-[calc(var(--mobile-dock-offset,5.25rem)+0.5rem)]"
            }`}
          >
            <ArrowUp className="h-[18px] w-[18px] stroke-[2]" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>

      <MobilePassationDrawer
        open={mobileDrawerOpen}
        onOpenChange={setMobileDrawerOpen}
        series={series}
        safeIdx={safeIdx}
        displayedCompletedCount={displayedCompletedCount}
        totalQuestions={stats.total}
        accuracyPct={stats.accuracy}
        hasAnsweredAny={stats.answered > 0}
        examMode={examMode}
        examSecondsLeft={examSecondsLeft}
        passationLayout={passationLayout}
        canAppendMore={canAppendMore}
        hasNextChapter={hasNextChapter}
        nextChapterLabel={
          hasNextChapter
            ? `Partie ${series.trainingChapterIndex! + 2}/${sourceChapters.length}`
            : undefined
        }
        isGenerating={isGenerating}
        spin5={spin5}
        spin10={spin10}
        spinNextPart={spinNextPart}
        dis5={dis5}
        dis10={dis10}
        disNextPart={disNextPart}
        isExportingPdf={isExportingPdf}
        onJumpToQuestion={onFocusIndexChange}
        onLayoutChange={onLayoutChange}
        onToggleExamMode={onToggleExamMode}
        onAppendQuestions={onAppendQuestions}
        onAdvanceNextChapter={
          hasNextChapter
            ? () => onAdvanceNextChapter(series.trainingChapterIndex! + 1)
            : undefined
        }
        onExportPdf={onExportPdf}
        onResetSeries={onResetSeries}
        onFinishSeries={handleRequestFinish}
      />
    </div>
  );
};
