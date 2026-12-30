import React, { useEffect, useState } from "react";
import {
  X,
  Settings2,
  Lightbulb,
  Edit3,
  Flag,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Save,
  RotateCcw,
  BookOpen,
  Loader2,
  Undo2,
  Zap,
  MoreHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useHideMobileBottomNav } from "@/contexts/MobileChromeContext";
import { MobileActionDock } from "@/components/mobile/MobileActionDock";
import { cn } from "@/lib/utils";
import {
  MODALITY_METADATA,
  type FsrsRating,
  type SmartCardEditablePatch,
  type SmartCardProgress,
  type SmartConfidenceLevel,
  type SmartEvalState,
  type SmartFlashcardConfig,
  type SmartSessionStep,
} from "@/lib/smart-flashcards/types";
import { ReadUnderstandCard } from "./modalities/ReadUnderstandCard";
import { MultipleChoiceCard } from "./modalities/MultipleChoiceCard";
import { TrueFalseCard } from "./modalities/TrueFalseCard";
import { ClozeCard } from "./modalities/ClozeCard";
import { CategorizeCard } from "./modalities/CategorizeCard";
import { MatchingCard } from "./modalities/MatchingCard";
import { OpenQuestionCard } from "./modalities/OpenQuestionCard";

interface SmartArenaViewProps {
  step: SmartSessionStep;
  stepIdx: number;
  totalSteps: number;
  sessionQueue?: SmartSessionStep[];
  config: SmartFlashcardConfig;
  progress?: SmartCardProgress;
  movesLeft: number;
  evalState: SmartEvalState;
  attemptFeedback: string | null;
  hintRevealed: boolean;
  showDeepDive: boolean;
  isSettingsOpen: boolean;
  isExpandingSession?: boolean;
  expandingDelta?: number;
  isCourseSidebarOpen?: boolean;
  hasCourseSource?: boolean;
  canUndo?: boolean;
  cramMode48h?: boolean;
  selectedConfidence?: SmartConfidenceLevel | null;
  lastOutcomeConvictionError?: boolean;
  transientConfidenceNotice?: string | null;
  onSelectConfidence?: (level: SmartConfidenceLevel | null) => void;
  onUndo?: () => void;
  onToggleCourseSidebar?: () => void;
  onToggleDeepDive: () => void;
  onRevealHint: () => void;
  onSuccess: (isPartial?: boolean, explicitRating?: FsrsRating) => void;
  onWrong: (hint: string, immediateFail?: boolean) => void;
  onDirectRate: (rating: FsrsRating) => void;
  onNext: () => void;
  onEditCard: (patch: SmartCardEditablePatch) => Promise<boolean>;
  onReportCard: (reason: string) => Promise<boolean>;
  onOpenSettings: () => void;
  onExit: () => void;
}

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

/**
 * Sépare clairement les cartes de base de la session (dénominateur fixe)
 * des cartes réinjectées par la Boucle de maîtrise (Mastery Loop).
 */
export function computeSmartArenaProgress(
  queue: ReadonlyArray<Pick<SmartSessionStep, "isRemediationPass">> | undefined,
  stepIdx: number,
  fallbackTotal: number
): {
  baseTotal: number;
  basePosition: number;
  remediationTotal: number;
  remediationPosition: number;
  inRemediationPhase: boolean;
  progressRatio: number;
} {
  if (!queue || queue.length === 0) {
    const safeTotal = Math.max(1, fallbackTotal);
    const pos = Math.min(safeTotal, stepIdx + 1);
    return {
      baseTotal: safeTotal,
      basePosition: pos,
      remediationTotal: 0,
      remediationPosition: 0,
      inRemediationPhase: false,
      progressRatio: Math.min(1, pos / safeTotal),
    };
  }

  let baseTotal = 0;
  let remediationTotal = 0;
  let baseSeen = 0;
  let remediationSeen = 0;
  for (let i = 0; i < queue.length; i++) {
    const isRem = Boolean(queue[i].isRemediationPass);
    if (isRem) {
      remediationTotal++;
      if (i <= stepIdx) remediationSeen++;
    } else {
      baseTotal++;
      if (i <= stepIdx) baseSeen++;
    }
  }

  const currentIsRem = Boolean(queue[stepIdx]?.isRemediationPass);
  const safeBaseTotal = Math.max(1, baseTotal);
  // N'entre en phase ambre « Maîtrise » qu'une fois les cartes de base terminées :
  // si une reprise B5 est intercalée en milieu de file, la barre reste fluide sans sauter à 100 %.
  const inRemediationPhase = currentIsRem && baseSeen >= baseTotal;
  return {
    baseTotal: safeBaseTotal,
    basePosition: Math.min(safeBaseTotal, Math.max(1, baseSeen)),
    remediationTotal,
    remediationPosition: Math.max(1, remediationSeen),
    inRemediationPhase,
    progressRatio: inRemediationPhase
      ? Math.min(1, remediationSeen / Math.max(1, remediationTotal))
      : Math.min(1, baseSeen / safeBaseTotal),
  };
}

export const SmartArenaView: React.FC<SmartArenaViewProps> = ({
  step,
  stepIdx,
  totalSteps,
  sessionQueue,
  config,
  progress,
  movesLeft,
  evalState,
  attemptFeedback,
  hintRevealed,
  showDeepDive,
  isSettingsOpen,
  isExpandingSession = false,
  expandingDelta = 0,
  isCourseSidebarOpen = false,
  hasCourseSource = false,
  canUndo = false,
  cramMode48h = false,
  selectedConfidence = null,
  lastOutcomeConvictionError = false,
  transientConfidenceNotice = null,
  onSelectConfidence,
  onUndo,
  onToggleCourseSidebar,
  onToggleDeepDive,
  onRevealHint,
  onSuccess,
  onWrong,
  onDirectRate,
  onNext,
  onEditCard,
  onReportCard,
  onOpenSettings,
  onExit,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editSection, setEditSection] = useState("");
  const [editPrompt, setEditPrompt] = useState("");
  const [editAnswer, setEditAnswer] = useState("");
  const [editHint, setEditHint] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [isReporting, setIsReporting] = useState(false);
  const [reportText, setReportText] = useState("");
  const [reportSent, setReportSent] = useState(false);
  const [sendingReport, setSendingReport] = useState(false);

  useEffect(() => {
    setIsEditing(false);
    setIsReporting(false);
    setReportText("");
    setReportSent(false);
  }, [step.stepKey]);

  const isOverlayOpen = isSettingsOpen || isEditing || isReporting;
  const isEvaluated = evalState !== "idle";
  useHideMobileBottomNav(true);
  const modalityMeta = MODALITY_METADATA.find((m) => m.id === step.modality);
  const arenaProgress = computeSmartArenaProgress(sessionQueue, stepIdx, totalSteps);
  const flashFeedbackText =
    evalState === "incorrect"
      ? step.card.shortWhyWrong || step.card.deepDive.expectedSummary
      : step.card.deepDive.expectedSummary;

  const openEditor = () => {
    setEditSection(step.card.courseSection);
    setEditPrompt(step.card.prompt);
    setEditAnswer(step.card.answer);
    setEditHint(step.card.hint);
    setIsEditing(true);
  };

  const handleSaveEdit = async () => {
    if (!editPrompt.trim() || !editAnswer.trim() || savingEdit) return;
    setSavingEdit(true);
    try {
      const ok = await onEditCard({
        courseSection: editSection,
        prompt: editPrompt,
        answer: editAnswer,
        hint: editHint,
      });
      if (ok) setIsEditing(false);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reportText.trim().length < 3 || sendingReport) return;
    setSendingReport(true);
    try {
      const ok = await onReportCard(reportText);
      if (ok) {
        setReportSent(true);
        setReportText("");
      }
    } finally {
      setSendingReport(false);
    }
  };

  // Raccourcis globaux Arène : H (indice), Entrée (continuer après évaluation), Echap (fermer/quitter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const inInput =
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.tagName === "SELECT" ||
          (el as HTMLElement).isContentEditable);

      if (e.key === "Escape") {
        if (isCourseSidebarOpen && onToggleCourseSidebar) {
          e.preventDefault();
          onToggleCourseSidebar();
          return;
        }
        if (isEditing) {
          e.preventDefault();
          setIsEditing(false);
          return;
        }
        if (isReporting) {
          e.preventDefault();
          setIsReporting(false);
          return;
        }
        if (!isSettingsOpen && !inInput) {
          e.preventDefault();
          onExit();
        }
        return;
      }

      if (inInput || isOverlayOpen) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && canUndo && onUndo) {
        e.preventDefault();
        onUndo();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if ((e.key === "h" || e.key === "H") && !isEvaluated && step.card.hint) {
        e.preventDefault();
        onRevealHint();
      } else if ((e.key === "s" || e.key === "S") && hasCourseSource && onToggleCourseSidebar) {
        e.preventDefault();
        onToggleCourseSidebar();
      } else if (e.key === "Enter" && isEvaluated && step.modality !== "read_understand") {
        e.preventDefault();
        onNext();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isEditing,
    isReporting,
    isSettingsOpen,
    isCourseSidebarOpen,
    isOverlayOpen,
    isEvaluated,
    hasCourseSource,
    canUndo,
    onUndo,
    onToggleCourseSidebar,
    step.card.hint,
    step.modality,
    onRevealHint,
    onNext,
    onExit,
  ]);

  const showMovesDots =
    step.modality !== "read_understand" &&
    step.modality !== "true_false" &&
    step.modality !== "open_question";

  return (
    <div className="mx-auto max-w-2xl overflow-x-hidden space-y-5 px-4 sm:px-6 py-5 sm:py-6 pb-20">
      {/* Header Flow State minimaliste : [×] + barre 3px + compteur tabulaire + [⚙] */}
      <header className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onExit}
          aria-label="Quitter la session"
          className="flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div
          role="progressbar"
          aria-valuenow={
            arenaProgress.inRemediationPhase
              ? arenaProgress.remediationPosition
              : arenaProgress.basePosition
          }
          aria-valuemin={1}
          aria-valuemax={
            arenaProgress.inRemediationPhase
              ? Math.max(1, arenaProgress.remediationTotal)
              : arenaProgress.baseTotal
          }
          className="h-[3px] flex-1 overflow-hidden rounded-full bg-secondary"
        >
          <div
            className={cn(
              "h-full w-full origin-left rounded-full transition-transform duration-200 ease-out",
              arenaProgress.inRemediationPhase ? "bg-amber-500" : "bg-primary"
            )}
            style={{ transform: `scaleX(${arenaProgress.progressRatio})` }}
          />
        </div>

        {arenaProgress.inRemediationPhase ? (
          <span
            title="Boucle de maîtrise : reprise des cartes ratées sous un autre format"
            className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums shrink-0"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>
              Maîtrise {arenaProgress.remediationPosition} / {arenaProgress.remediationTotal}
            </span>
          </span>
        ) : (
          <div className="inline-flex items-center gap-1.5 shrink-0">
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {arenaProgress.basePosition} / {arenaProgress.baseTotal}
            </span>
            {arenaProgress.remediationTotal > 0 && (
              <span
                title="Boucle de maîtrise active : ces cartes ratées reviendront sous un autre format"
                className="hidden sm:inline-flex items-center rounded-md bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-amber-700 dark:text-amber-300 tabular-nums"
              >
                +{arenaProgress.remediationTotal} à revoir
              </span>
            )}
          </div>
        )}

        {isExpandingSession && (
          <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-primary tabular-nums shrink-0">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            <span>+{expandingDelta || 4} cartes…</span>
          </span>
        )}

        {cramMode48h && (
          <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300 shrink-0">
            <Zap className="h-3 w-3" aria-hidden="true" />
            <span>Sprint 48h</span>
          </span>
        )}

        {canUndo && onUndo && (
          <button
            type="button"
            onClick={onUndo}
            aria-label="Annuler la dernière validation (Ctrl+Z)"
            title="Annuler (Ctrl+Z)"
            className="flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {hasCourseSource && onToggleCourseSidebar && (
          <button
            type="button"
            onClick={onToggleCourseSidebar}
            aria-pressed={isCourseSidebarOpen}
            aria-label="Voir le cours original (V ou S)"
            title="Voir le cours (V / S)"
            className={cn(
              "inline-flex h-9 w-9 sm:w-auto sm:h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-0 sm:px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isCourseSidebarOpen
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border/80 bg-card text-foreground hover:bg-secondary"
            )}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Voir le cours</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Paramètres de session"
          className="flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      {/* Carte focale unique — Règle des 2 signaux max */}
      <article className="rounded-2xl border border-border bg-card p-5 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-3.5">
          <div className="min-w-0 flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground truncate">
              {step.card.courseSection}
            </span>
            {step.isRemediationPass && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300 shrink-0">
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reprise</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-foreground/75">
              {modalityMeta?.shortLabel || step.modality}
            </span>

            {showMovesDots && (
              <div
                aria-label={`${movesLeft} essai(s) restant(s)`}
                className="flex items-center gap-1 px-1"
              >
                {Array.from({ length: config.maxMovesPerCard }).map((_, idx) => (
                  <span
                    key={idx}
                    className={cn(
                      "h-1.5 w-1.5 rounded-full transition-colors",
                      idx < movesLeft ? "bg-primary" : "bg-border"
                    )}
                  />
                ))}
              </div>
            )}

            {!isEvaluated && step.card.hint && (
              <button
                type="button"
                onClick={onRevealHint}
                disabled={hintRevealed}
                aria-label="Afficher un indice (H)"
                title="Indice (H)"
                className={cn(
                  "flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-7 sm:w-7 items-center justify-center rounded-lg transition-colors",
                  hintRevealed
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={isEditing ? () => setIsEditing(false) : openEditor}
                aria-label="Modifier cette carte"
                title="Modifier cette carte"
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-lg transition-colors",
                  isEditing
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsReporting((v) => !v);
                  setReportSent(false);
                }}
                aria-label="Signaler une imprécision"
                title="Signaler une imprécision"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center sm:hidden">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Options de cette carte"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 rounded-xl p-1">
                  <DropdownMenuItem
                    onClick={isEditing ? () => setIsEditing(false) : openEditor}
                    className="rounded-lg text-xs gap-2 py-2"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Modifier cette carte</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      setIsReporting((v) => !v);
                      setReportSent(false);
                    }}
                    className="rounded-lg text-xs gap-2 py-2"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>Signaler une imprécision</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>

        {/* Édition inline style RemNote */}
        {isEditing ? (
          <div className="space-y-3.5">
            <div className="space-y-1">
              <label htmlFor="smart-arena-edit-section" className="text-xs font-medium text-muted-foreground">Section</label>
              <Input
                id="smart-arena-edit-section"
                name="editSection"
                value={editSection}
                onChange={(e) => setEditSection(e.target.value)}
                className="rounded-xl text-sm"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="smart-arena-edit-prompt" className="text-xs font-medium text-muted-foreground">Énoncé</label>
              <Textarea
                id="smart-arena-edit-prompt"
                name="editPrompt"
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                rows={2}
                className="rounded-xl text-sm"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="smart-arena-edit-answer" className="text-xs font-medium text-muted-foreground">Réponse</label>
              <Textarea
                id="smart-arena-edit-answer"
                name="editAnswer"
                value={editAnswer}
                onChange={(e) => setEditAnswer(e.target.value)}
                rows={3}
                className="rounded-xl text-sm"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="smart-arena-edit-hint" className="text-xs font-medium text-muted-foreground">Indice</label>
              <Input
                id="smart-arena-edit-hint"
                name="editHint"
                value={editHint}
                onChange={(e) => setEditHint(e.target.value)}
                className="rounded-xl text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditing(false)}
                className="rounded-xl text-xs"
              >
                Annuler
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingEdit}
                onClick={() => void handleSaveEdit()}
                className="rounded-xl text-xs gap-1.5"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Enregistrer</span>
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* Smart Hint si révélé */}
            {hintRevealed && step.card.hint && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                <strong className="font-semibold">Indice : </strong>
                {step.card.hint}
              </div>
            )}

            {/* Modalité active (clé step.stepKey = réinitialisation propre garantie) */}
            <div key={step.stepKey}>
              {step.modality === "read_understand" && (
                <ReadUnderstandCard
                  card={step.card}
                  effectivePrompt={step.effectivePrompt}
                  swapQuestionAnswer={config.swapQuestionAnswer}
                  progress={progress}
                  desiredRetention={config.desiredRetention}
                  isOverlayOpen={isOverlayOpen}
                  onRate={onDirectRate}
                />
              )}

              {step.modality === "multiple_choice" && (
                <MultipleChoiceCard
                  card={step.card}
                  evalState={evalState}
                  isOverlayOpen={isOverlayOpen}
                  onSuccess={(partial) => onSuccess(partial)}
                  onWrong={(hint) => onWrong(hint)}
                />
              )}

              {step.modality === "true_false" && (
                <TrueFalseCard
                  card={step.card}
                  evalState={evalState}
                  isOverlayOpen={isOverlayOpen}
                  onSuccess={() => onSuccess(false)}
                  onWrong={(hint, immediate) => onWrong(hint, immediate)}
                />
              )}

              {(step.modality === "word_bank" || step.modality === "fill_blank") && (
                <ClozeCard
                  card={step.card}
                  stepKey={step.stepKey}
                  mode={step.modality}
                  fuzzyTolerance={config.fuzzyTolerance}
                  evalState={evalState}
                  isOverlayOpen={isOverlayOpen}
                  onSuccess={(partial) => onSuccess(partial)}
                  onWrong={(hint) => onWrong(hint)}
                />
              )}

              {step.modality === "categorize" && (
                <CategorizeCard
                  card={step.card}
                  stepKey={step.stepKey}
                  evalState={evalState}
                  onSuccess={(partial) => onSuccess(partial)}
                  onWrong={(hint) => onWrong(hint)}
                />
              )}

              {step.modality === "matching" && (
                <MatchingCard
                  card={step.card}
                  stepKey={step.stepKey}
                  evalState={evalState}
                  isOverlayOpen={isOverlayOpen}
                  onSuccess={(partial) => onSuccess(partial)}
                  onWrong={(hint) => onWrong(hint)}
                />
              )}

              {step.modality === "open_question" && (
                <OpenQuestionCard
                  card={step.card}
                  effectivePrompt={step.effectivePrompt}
                  evalState={evalState}
                  onConfirmOutcome={(status, rating) => {
                    if (status === "incorrect") {
                      onWrong("À reprendre sous un nouvel angle", true);
                    } else {
                      onSuccess(status === "partial", rating);
                    }
                  }}
                />
              )}
            </div>

            {/* Retour intermédiaire si essai restant */}
            {attemptFeedback && !isEvaluated && (
              <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                {attemptFeedback}
              </p>
            )}

            {/* Panneau de verdict & Explication flash 1 phrase (A7) + deepDive replié derrière « Expliquer » */}
            {isEvaluated && step.modality !== "read_understand" && (
              <div className="space-y-3 border-t border-border pt-4 animate-in fade-in duration-150">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-sm font-semibold",
                        evalState === "correct"
                          ? "text-emerald-700 dark:text-emerald-300"
                          : evalState === "partial"
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-rose-700 dark:text-rose-300"
                      )}
                    >
                      {evalState === "correct"
                        ? "Exact"
                        : evalState === "partial"
                        ? "Validé avec reprise"
                        : config.masteryLoop && step.attemptPass < 3
                        ? "À consolider — la carte reviendra sous un autre format"
                        : "À revoir"}
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {flashFeedbackText}
                    </p>
                  </div>

                  <MobileActionDock responsiveInline className="shrink-0">
                    {canUndo && onUndo && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onUndo}
                        aria-label="Annuler la dernière validation"
                        title="Annuler la dernière validation (Ctrl+Z)"
                        className="h-10 w-10 md:w-auto md:h-9 rounded-xl px-0 md:px-3 text-xs gap-1 shrink-0"
                      >
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden md:inline">Annuler</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-expanded={showDeepDive}
                      onClick={onToggleDeepDive}
                      className="h-10 md:h-9 md:border-transparent md:bg-transparent md:hover:bg-accent rounded-xl px-3.5 md:px-3 text-xs gap-1 shrink-0"
                    >
                      <span>Expliquer</span>
                      {showDeepDive ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={onNext}
                      className="h-10 flex-1 md:flex-none md:h-9 rounded-xl bg-foreground text-background md:bg-primary md:text-primary-foreground px-4 text-xs font-semibold gap-1.5"
                    >
                      <span>{stepIdx + 1 < totalSteps ? "Continuer" : "Voir le bilan"}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </MobileActionDock>
                </div>

                {showDeepDive && (
                  <div className="rounded-xl border border-border bg-secondary/35 p-4 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
                    <p className="text-foreground/90">
                      {renderInlineBold(step.card.deepDive.coreExplanation)}
                    </p>
                    {step.card.deepDive.distinctionOrCounterExample && (
                      <p>
                        <strong className="text-foreground">Distinction : </strong>
                        {step.card.deepDive.distinctionOrCounterExample}
                      </p>
                    )}
                    {step.card.deepDive.commonPitfall && (
                      <p>
                        <strong className="text-foreground">Piège d&apos;examen : </strong>
                        {step.card.deepDive.commonPitfall}
                      </p>
                    )}
                    {step.card.deepDive.causalChainProTip && (
                      <p className="font-mono text-[11px] text-foreground/85 pt-1">
                        {step.card.deepDive.causalChainProTip}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Formulaire réel de signalement (table smart_card_reports) */}
        {isReporting && (
          <form
            onSubmit={(e) => void handleSendReport(e)}
            className="border-t border-border pt-4 space-y-2.5"
          >
            {reportSent ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-300">
                Signalement enregistré. Merci pour votre retour.
              </p>
            ) : (
              <>
                <label htmlFor="smart-arena-report-text" className="text-xs font-medium text-muted-foreground">
                  Signaler une imprécision sur cette carte
                </label>
                <div className="flex gap-2">
                  <Input
                    id="smart-arena-report-text"
                    name="reportText"
                    value={reportText}
                    onChange={(e) => setReportText(e.target.value)}
                    placeholder="Décrivez brièvement l'erreur constatée…"
                    className="h-9 rounded-xl text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={reportText.trim().length < 3 || sendingReport}
                    className="h-9 rounded-xl text-xs shrink-0"
                  >
                    Envoyer
                  </Button>
                </div>
              </>
            )}
          </form>
        )}
      </article>
    </div>
  );
};
