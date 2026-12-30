import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type {
  CognitiveErrorCause,
  OptionLetter,
  QuizQuestion,
  UserQuestionAnswerState,
} from "@/types/quiz";
import {
  formatJumelageSecondClause,
  getArchetypeLabel,
  getEffectiveCorrectLetters,
  getEffectivePickedLetters,
  isLockedProgressiveStep,
  isMultiSelectArchetype,
} from "@/lib/qcmConstructeurHelpers";
import { cleanVisibleText, formatReadableSourceLabel } from "./QuestionCard";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Flame,
  Layers,
  Lightbulb,
  Link2,
  Lock,
  Quote,
  RotateCcw,
  ShieldAlert,
  Strikethrough,
  X,
} from "lucide-react";

interface FocusQuestionStageProps {
  question: QuizQuestion;
  questionIndex: number;
  totalQuestions: number;
  /** État synthétique de toute la série pour le ruban de rythme en tête */
  seriesQuestions: QuizQuestion[];
  seriesAnswers?: Record<string, UserQuestionAnswerState>;
  resetNonce?: number;
  answer?: UserQuestionAnswerState;
  examMode: boolean;
  isCompetitionLevel: boolean;
  isLocked: boolean;
  initialVignette?: string;
  struckMap?: Record<string, boolean>;
  hintRevealed: boolean;
  currentStreak: number;
  onJumpToIndex: (idx: number) => void;
  onJumpToPreviousStep?: () => void;
  onPickOption: (letter: OptionLetter) => void;
  onToggleStrike: (letter: OptionLetter) => void;
  onHoverOptionRef: (letter: OptionLetter | null) => void;
  onRevealHint: () => void;
  onValidate: () => void;
  onRetry: () => void;
  onLogErrorCause: (cause: CognitiveErrorCause) => void;
  onOpenSourceUnit?: (unitIndex?: number, quote?: string) => void;
}

const GROUPAGE_KEYS: Array<{
  letter: OptionLetter;
  formula: string;
  detail: string;
}> = [
  { letter: "A", formula: "1 · 2 · 3", detail: "seulement" },
  { letter: "B", formula: "1 · 3", detail: "seulement" },
  { letter: "C", formula: "2 · 4", detail: "seulement" },
  { letter: "D", formula: "4", detail: "seule" },
  { letter: "E", formula: "Autre", detail: "combinaison" },
];

const JUMELAGE_KEYS: Array<{
  letter: OptionLetter;
  p1: "V" | "F";
  p2: "V" | "F";
  link: "causal" | "none" | "na";
  symbol: string;
  caption: string;
}> = [
  { letter: "A", p1: "V", p2: "V", link: "causal", symbol: "V → V", caption: "Vraies · liées" },
  { letter: "B", p1: "V", p2: "V", link: "none", symbol: "V ↮ V", caption: "Vraies · non liées" },
  { letter: "C", p1: "V", p2: "F", link: "na", symbol: "V · F", caption: "1re vraie · 2e fausse" },
  { letter: "D", p1: "F", p2: "V", link: "na", symbol: "F · V", caption: "1re fausse · 2e vraie" },
  { letter: "E", p1: "F", p2: "F", link: "na", symbol: "F · F", caption: "Deux fausses" },
];

const ERROR_CAUSES: Array<{ id: CognitiveErrorCause; label: string }> = [
  { id: "notion_inconnue", label: "Notion à revoir" },
  { id: "enonce_mal_lu", label: "Énoncé mal lu" },
  { id: "hesitation_2", label: "Hésitation entre 2" },
];

const LINK_TONES = [
  "bg-sky-500/15 text-sky-700 border-sky-500/35 dark:text-sky-300",
  "bg-emerald-500/15 text-emerald-700 border-emerald-500/35 dark:text-emerald-300",
  "bg-amber-500/15 text-amber-800 border-amber-500/35 dark:text-amber-300",
  "bg-violet-500/15 text-violet-700 border-violet-500/35 dark:text-violet-300",
  "bg-rose-500/15 text-rose-700 border-rose-500/35 dark:text-rose-300",
] as const;

const CLINICAL_STAGE_BEFORE_NUM_RE =
  /\b(?:stade|grade|phase|type|classe|niveau|groupe|[ée]tape|jour|heure|mois|an|ans)\s*$/i;

function cleanStemForDisplay(stem: string, isGroupage: boolean): string {
  let s = cleanVisibleText(stem)
    .replace(
      /(?:^|\s)Avant\s+de\s+(?:les\s+examiner|lire\s+les\s+(?:propositions|options)|r[ée]pondre)[^.!?]*[.!?]\s*/gi,
      " "
    )
    .replace(/(?:^|\s)Interrogez-vous\s+sur[^.!?]*[.!?]\s*/gi, " ")
    .replace(/(?:^|\s)R[ée]fl[ée]chissez\s+[àa][^.!?]*[.!?]\s*/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (isGroupage) {
    const idx = s.search(/(?:^|\s)1[.)]\s+/);
    if (idx >= 0) {
      const before = s.slice(0, idx);
      const after = s.slice(idx);
      const precededByStageWord = CLINICAL_STAGE_BEFORE_NUM_RE.test(before);
      const looksLikeAssertionList =
        !precededByStageWord &&
        /\b2[.)]\s+/.test(after) &&
        (/\b3[.)]\s+/.test(after) || /(?:^|[:?!\n])\s*$/.test(before));
      if (looksLikeAssertionList) {
        s = before.trim();
      }
    }
    s = s
      .replace(/^(?:Quatre|Cinq)\s+assertions\s+(?:concernant|relatives\s+[àa]|sur)\s+/i, "À propos de ")
      .replace(/\s*sont\s+propos[ée]es\s*[.:]?\s*/i, " : ")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  return s.length >= 12 ? s : "Parmi les assertions suivantes, lesquelles sont exactes ?";
}

function inferGroupageFromScratch(
  scratch: Record<number, "V" | "F" | undefined>,
  totalAssertions: number
): OptionLetter | null {
  const count = Math.max(4, Math.min(5, totalAssertions || 4));
  const nums = Array.from({ length: count }, (_, i) => i + 1);
  if (nums.some((n) => scratch[n] !== "V" && scratch[n] !== "F")) return null;
  const trues = nums.filter((n) => scratch[n] === "V").join(",");
  if (trues === "1,2,3") return "A";
  if (trues === "1,3") return "B";
  if (trues === "2,4") return "C";
  if (trues === "4") return "D";
  return "E";
}

function parseAssociationCombo(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of (text || "").matchAll(/([1-5])\s*(?:->|[-–—→:=/])\s*([A-E])\b/gi)) {
    map.set(m[1], m[2].toUpperCase());
  }
  return map;
}

function renderStemWithPivots(
  stem: string,
  pivots: string[] | undefined,
  enabled: boolean
): React.ReactNode {
  if (!enabled || !pivots?.length) return stem;
  const escaped = pivots
    .map((p) => p.trim())
    .filter((p) => p.length >= 3)
    .sort((a, b) => b.length - a.length)
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!escaped.length) return stem;
  const parts = stem.split(new RegExp(`(${escaped.join("|")})`, "gi"));
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded bg-amber-500/20 px-1 py-0.5 font-semibold text-foreground">
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export const FocusQuestionStage: React.FC<FocusQuestionStageProps> = ({
  question: q,
  questionIndex,
  totalQuestions,
  seriesQuestions,
  seriesAnswers,
  resetNonce = 0,
  answer,
  examMode,
  isCompetitionLevel,
  isLocked,
  initialVignette,
  struckMap,
  hintRevealed,
  currentStreak,
  onJumpToIndex,
  onJumpToPreviousStep,
  onPickOption,
  onToggleStrike,
  onHoverOptionRef,
  onRevealHint,
  onValidate,
  onRetry,
  onLogErrorCause,
  onOpenSourceUnit,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [groupScratch, setGroupScratch] = useState<Record<number, "V" | "F" | undefined>>({});
  const [hoveredAssocLetter, setHoveredAssocLetter] = useState<OptionLetter | null>(null);
  const [hoveredJumelageLetter, setHoveredJumelageLetter] = useState<OptionLetter | null>(null);
  const [showPivots, setShowPivots] = useState(false);
  const [showVignetteRecap, setShowVignetteRecap] = useState(false);
  const [showCausePicker, setShowCausePicker] = useState(false);
  const [inlineHint, setInlineHint] = useState(false);
  const [pulseState, setPulseState] = useState<"ok" | "ko" | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setGroupScratch({});
    setHoveredAssocLetter(null);
    setHoveredJumelageLetter(null);
    setShowPivots(false);
    setShowVignetteRecap(false);
    setShowCausePicker(false);
    setInlineHint(false);
    setPulseState(null);
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
  }, [q.id, resetNonce]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = null;
      }
    };
  }, []);

  const validated = Boolean(answer?.validated);
  const pickedLetters = getEffectivePickedLetters(answer);
  const correctLetters = getEffectiveCorrectLetters(q);
  const multiSelect = isMultiSelectArchetype(q);

  const isGroupage = Boolean(q.groupageStatements && q.groupageStatements.length > 0);
  const isJumelage = Boolean(q.jumelageData);
  const isAssociation = Boolean(
    q.matchingColumns &&
      q.matchingColumns.leftItems.length > 0 &&
      q.matchingColumns.rightItems.length > 0
  );
  const isCensure = q.archetype === "censure" && !isGroupage && !isJumelage && !isAssociation;
  const isFixedGrid = isGroupage || isJumelage || isAssociation;

  const displayStem = useMemo(() => cleanStemForDisplay(q.stem, isGroupage), [q.stem, isGroupage]);
  const cleanExplanation = useMemo(() => cleanVisibleText(q.globalExplanation), [q.globalExplanation]);
  const cleanHint = useMemo(() => cleanVisibleText(q.clinicalHint), [q.clinicalHint]);
  const canShowHint = !examMode && !isCompetitionLevel && !validated && Boolean(cleanHint);
  const hasPerItemRationales =
    !isFixedGrid && q.options.some((o) => cleanVisibleText(o.rationale).length > 4);

  const assertionCount = q.groupageStatements?.length || 0;
  const suggestedGroupKey = useMemo(
    () => (isGroupage && !validated ? inferGroupageFromScratch(groupScratch, assertionCount) : null),
    [isGroupage, validated, groupScratch, assertionCount]
  );

  // Raccourcis clavier 1–5 pour le scratchpad Groupage en mode Focus
  useEffect(() => {
    if (!isGroupage || validated) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === "INPUT" ||
          t.tagName === "TEXTAREA" ||
          t.tagName === "SELECT" ||
          t.isContentEditable)
      ) {
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= assertionCount) {
        e.preventDefault();
        setGroupScratch((prev) => ({
          ...prev,
          [n]: prev[n] === undefined ? "V" : prev[n] === "V" ? "F" : undefined,
        }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isGroupage, validated, assertionCount]);

  // Association live pairing
  const activeAssocMap = useMemo(() => {
    if (!isAssociation) return new Map<string, string>();
    const target =
      hoveredAssocLetter ||
      (validated && !examMode ? correctLetters[0] : pickedLetters[0]) ||
      null;
    if (!target) return new Map<string, string>();
    const opt = q.options.find((o) => o.letter === target);
    return opt ? parseAssociationCombo(opt.text) : new Map<string, string>();
  }, [isAssociation, hoveredAssocLetter, validated, examMode, correctLetters, pickedLetters, q.options]);

  const assocRightIndex = useMemo(() => {
    const rev = new Map<string, number>();
    activeAssocMap.forEach((rLet, lId) => {
      const idx = Number(lId) - 1;
      if (idx >= 0) rev.set(rLet, idx);
    });
    return rev;
  }, [activeAssocMap]);

  // Jumelage active preview (hover or selected or expected)
  const activeJumelageMeta = useMemo(() => {
    if (!isJumelage) return null;
    const activeLet =
      hoveredJumelageLetter ||
      (validated && !examMode ? correctLetters[0] : pickedLetters[0]) ||
      null;
    return activeLet ? JUMELAGE_KEYS.find((k) => k.letter === activeLet) || null : null;
  }, [isJumelage, hoveredJumelageLetter, validated, examMode, correctLetters, pickedLetters]);

  const triggerValidate = () => {
    if (pickedLetters.length === 0) {
      setInlineHint(true);
      return;
    }
    setInlineHint(false);
    const isExact = multiSelect
      ? pickedLetters.length === correctLetters.length &&
        pickedLetters.every((l) => correctLetters.includes(l))
      : pickedLetters[0] === correctLetters[0];
    setPulseState(isExact ? "ok" : "ko");
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(isExact ? 10 : [14, 24, 14]);
    }
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = window.setTimeout(() => {
      setPulseState(null);
      pulseTimerRef.current = null;
    }, 550);
    onValidate();
  };

  if (isLocked && q.clinicalCase) {
    return (
      <div className="space-y-4">
        <article
          id={`card-${q.id}`}
          data-qcm-card="true"
          data-focus-stage-card="true"
          className="space-y-3 rounded-2xl border border-dashed border-border bg-card p-8 text-center"
        >
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="font-display text-base font-semibold text-foreground">
            {q.clinicalCase.stepLabel || `Étape ${q.clinicalCase.stepIndex}`} verrouillée
          </p>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
            Validez l'étape {q.clinicalCase.stepIndex - 1} du dossier «{" "}
            {cleanVisibleText(q.clinicalCase.caseTitle)} » pour révéler la suite.
          </p>
          {onJumpToPreviousStep && (
            <button
              type="button"
              onClick={onJumpToPreviousStep}
              className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Revenir à l'étape {q.clinicalCase.stepIndex - 1}</span>
            </button>
          )}
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* ====================================================================
          RUBAN DE RYTHME GAMIFIÉ (SOBRE · TACTILE · ANTI-AI SLOP)
          Micro-segments cliquables (ou barre continue compacte sur mobile > 12 QCM) + série ×N
         ==================================================================== */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        {seriesQuestions.length > 12 && (
          <div
            data-mobile-compact-ribbon="true"
            aria-label="Progression de la session"
            className="flex flex-1 items-center sm:hidden"
          >
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/80">
              <div
                className="h-full w-full origin-left bg-foreground transition-transform duration-200 motion-reduce:transition-none"
                style={{
                  transform: `scaleX(${Math.min(1, (questionIndex + 1) / Math.max(1, totalQuestions))})`,
                }}
              />
            </div>
          </div>
        )}

        <div
          className={`${
            seriesQuestions.length > 12 ? "hidden sm:flex" : "flex"
          } flex-1 items-center gap-1`}
          aria-label="Progression de la session"
        >
          {seriesQuestions.map((sq, idx) => {
            const sa = seriesAnswers?.[sq.id];
            const isCurr = idx === questionIndex;
            const stepLocked = isLockedProgressiveStep(
              seriesQuestions,
              idx,
              seriesAnswers,
              examMode
            );
            let barCls = "bg-border/80 hover:bg-foreground/30";
            if (stepLocked) {
              barCls = "bg-border/45";
            } else if (sa?.validated && !examMode) {
              barCls = sa.isCorrect
                ? "bg-emerald-600 dark:bg-emerald-400"
                : "bg-rose-500";
            } else if (getEffectivePickedLetters(sa).length > 0) {
              barCls = "bg-primary/65";
            }
            return (
              <button
                key={sq.id}
                type="button"
                disabled={stepLocked}
                onClick={() => onJumpToIndex(idx)}
                aria-label={
                  stepLocked ? `Question ${idx + 1} verrouillée` : `Question ${idx + 1}`
                }
                aria-current={isCurr ? "step" : undefined}
                className="group relative flex-1 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded disabled:cursor-not-allowed"
              >
                <span
                  className={`block w-full rounded-full transition-[height,background-color] duration-200 ${
                    isCurr ? "h-[5px] bg-foreground" : `h-[3px] ${barCls}`
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-2 font-mono-metric text-[11px] tabular-nums">
          <span className="text-muted-foreground">
            {String(questionIndex + 1).padStart(2, "0")}/{String(totalQuestions).padStart(2, "0")}
          </span>
          <AnimatePresence>
            {!examMode && currentStreak >= 2 && (
              <motion.span
                key={`streak-${currentStreak}`}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                className="inline-flex h-5 items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-2 font-semibold text-emerald-700 dark:text-emerald-300"
              >
                <Flame className="h-3 w-3" aria-hidden="true" />
                <span>×{currentStreak}</span>
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ====================================================================
          SCÈNE PRINCIPALE DE LA QUESTION (ANIMATION SPRING À CHAQUE TRANSITION)
         ==================================================================== */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.article
          key={`${q.id}-${resetNonce}`}
          id={`card-${q.id}`}
          data-qcm-card="true"
          data-focus-stage-card="true"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={
            prefersReducedMotion
              ? { opacity: 1 }
              : pulseState === "ko"
              ? { opacity: 1, y: 0, x: [0, -6, 6, -3, 3, 0] }
              : { opacity: 1, y: 0, x: 0 }
          }
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          className={`overflow-hidden rounded-2xl border bg-card transition-colors duration-200 ${
            validated && !examMode
              ? answer?.isCorrect
                ? "border-emerald-600/40"
                : "border-rose-500/40"
              : "border-border/90"
          }`}
        >
          {/* Bandeau supérieur de signature du format */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/75 px-5 py-3.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono-metric text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground">
                {getArchetypeLabel(q.archetype)}
              </span>
              {isGroupage && (
                <span className="font-mono-metric text-[11px] text-muted-foreground tabular-nums">
                  {assertionCount} assertions · code optique
                </span>
              )}
              {isCensure && !validated && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Isolez l'unique affirmation fausse</span>
                </span>
              )}
              {multiSelect && !validated && (
                <span className="rounded-md bg-secondary px-2 py-0.5 font-mono-metric text-[11px] font-medium text-foreground tabular-nums">
                  {pickedLetters.length} / 5 retenue{pickedLetters.length > 1 ? "s" : ""}
                </span>
              )}
            </div>

            {canShowHint && (
              <button
                type="button"
                aria-pressed={hintRevealed}
                onClick={onRevealHint}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  hintRevealed
                    ? "border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{hintRevealed ? "Masquer" : "Indice"}</span>
                <kbd className="hidden rounded bg-secondary px-1 font-mono-metric text-[10px] sm:inline">
                  I
                </kbd>
              </button>
            )}
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            {/* FORMAT 7 : DOSSIER / CAS APPLIQUÉ */}
            {q.clinicalCase && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>{cleanVisibleText(q.clinicalCase.caseTitle)}</span>
                    {q.clinicalCase.totalSteps > 1 && (
                      <span className="font-mono-metric text-[11px] font-normal text-muted-foreground tabular-nums">
                        · Étape {q.clinicalCase.stepIndex}/{q.clinicalCase.totalSteps}
                      </span>
                    )}
                  </div>
                  {q.clinicalCase.stepIndex > 1 && initialVignette && (
                    <button
                      type="button"
                      aria-expanded={showVignetteRecap}
                      onClick={() => setShowVignetteRecap((v) => !v)}
                      className="inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span>{showVignetteRecap ? "Masquer le contexte" : "Contexte initial"}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          showVignetteRecap ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </div>

                {(q.clinicalCase.stepIndex === 1 || showVignetteRecap) && initialVignette && (
                  <div className="rounded-xl border border-border/75 bg-secondary/30 p-4 text-sm leading-[1.68] text-foreground">
                    {cleanVisibleText(initialVignette)}
                  </div>
                )}

                {q.clinicalCase.progressiveReveal && (
                  <div className="rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3 text-sm leading-relaxed text-foreground">
                    <p className="mb-1 text-xs font-semibold text-primary">
                      Évolution / Données nouvelles
                    </p>
                    {cleanVisibleText(q.clinicalCase.progressiveReveal)}
                  </div>
                )}
              </div>
            )}

            {/* ÉNONCÉ PRINCIPAL */}
            <h2 className="max-w-[64ch] font-display text-[17.5px] font-semibold leading-[1.52] tracking-[-0.015em] text-foreground sm:text-[19px]">
              {renderStemWithPivots(displayStem, q.pivotClues, validated && showPivots)}
            </h2>

            {/* INDICE SOCRATIQUE */}
            <AnimatePresence initial={false}>
              {hintRevealed && cleanHint && !validated && (
                <motion.div
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                >
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[13px] leading-relaxed text-foreground">
                    <Lightbulb
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                      aria-hidden="true"
                    />
                    <p>{cleanHint}</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ================================================================
                INSTRUMENT 1 : GROUPAGE 1–5 (TABLEAU D'ASSERTIONS + PAVÉ OPTIQUE)
               ================================================================ */}
            {isGroupage && q.groupageStatements ? (
              <div className="space-y-5">
                <div className="overflow-hidden rounded-xl border border-border/80">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-secondary/30 px-4 py-2 text-[11px] text-muted-foreground">
                    <span>
                      Évaluez les {assertionCount} assertions (touches 1–{assertionCount})
                    </span>
                    {suggestedGroupKey && (
                      <span className="font-mono-metric font-semibold text-primary">
                        Votre déduction → {suggestedGroupKey}
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-border/65 bg-background/50">
                    {q.groupageStatements.map((stmt, idx) => {
                      const num = stmt.num || idx + 1;
                      const mark = groupScratch[num];
                      return (
                        <div
                          key={num}
                          className="flex items-start justify-between gap-2.5 px-3.5 py-3.5 text-sm leading-[1.58] sm:gap-3 sm:px-4"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-card font-mono-metric text-xs font-bold text-foreground tabular-nums">
                              {num}
                            </span>
                            <p className="min-w-0 flex-1 break-words text-foreground">
                              {cleanVisibleText(stmt.text)}
                            </p>
                          </div>

                          {validated && !examMode && typeof stmt.isTrue === "boolean" ? (
                            <span
                              className={`shrink-0 rounded-md px-2.5 py-0.5 font-mono-metric text-[11px] font-semibold ${
                                stmt.isTrue
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              }`}
                            >
                              {stmt.isTrue ? "Vraie" : "Fausse"}
                            </span>
                          ) : !validated ? (
                            <div
                              role="group"
                              aria-label={`Évaluation de l'assertion ${num}`}
                              className="inline-flex shrink-0 overflow-hidden rounded-lg border border-border bg-card"
                            >
                              {(["V", "F"] as const).map((val) => {
                                const active = mark === val;
                                return (
                                  <button
                                    key={val}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() =>
                                      setGroupScratch((prev) => ({
                                        ...prev,
                                        [num]: prev[num] === val ? undefined : val,
                                      }))
                                    }
                                    className={`h-8 w-8 font-mono-metric text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                                      active
                                        ? val === "V"
                                          ? "bg-emerald-600 text-white"
                                          : "bg-rose-600 text-white"
                                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                                    }`}
                                  >
                                    {val}
                                  </button>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="sr-only">
                  Barème : A = 1, 2, 3 — B = 1, 3 — C = 2, 4 — D = 4 seule — E = Autre combinaison
                </p>

                {/* Pavé optique 5 touches tactiles */}
                <div
                  role="radiogroup"
                  aria-label="Combinaison Groupage A à E"
                  className="grid grid-cols-2 gap-2.5 sm:grid-cols-5"
                >
                  {GROUPAGE_KEYS.map((keyObj) => {
                    const isPicked = pickedLetters.includes(keyObj.letter);
                    const isExpected = correctLetters.includes(keyObj.letter);
                    const isSuggested = suggestedGroupKey === keyObj.letter && !isPicked;

                    let cls =
                      "border-border bg-background hover:border-foreground/40 hover:bg-secondary/35";
                    if (validated && !examMode) {
                      if (isExpected) cls = "border-emerald-600 bg-emerald-500/15";
                      else if (isPicked) cls = "border-rose-600 bg-rose-500/15";
                      else cls = "border-border/50 opacity-45";
                    } else if (isPicked) {
                      cls = "border-primary bg-primary/10 ring-1 ring-primary/35";
                    } else if (isSuggested) {
                      cls = "border-primary/60 border-dashed bg-primary/5";
                    }

                    return (
                      <motion.button
                        key={keyObj.letter}
                        type="button"
                        role="radio"
                        aria-checked={isPicked}
                        aria-label={`Option ${keyObj.letter} : ${keyObj.formula} ${keyObj.detail}`}
                        disabled={validated}
                        whileTap={validated || prefersReducedMotion ? undefined : { scale: 0.96 }}
                        onClick={() => {
                          setInlineHint(false);
                          onPickOption(keyObj.letter);
                        }}
                        className={`flex flex-col items-center justify-center rounded-xl border px-2 py-3.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${cls}`}
                      >
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-lg font-mono-metric text-sm font-bold ${
                            validated && !examMode
                              ? isExpected
                                ? "bg-emerald-600 text-white"
                                : isPicked
                                ? "bg-rose-600 text-white"
                                : "bg-secondary text-muted-foreground"
                              : isPicked
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-foreground"
                          }`}
                        >
                          {keyObj.letter}
                        </span>
                        <span className="mt-2 font-mono-metric text-xs font-semibold text-foreground tabular-nums">
                          {keyObj.formula}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{keyObj.detail}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            ) : isJumelage && q.jumelageData ? (
              /* ==============================================================
                 INSTRUMENT 2 : JUMELAGE (PONT CAUSAL INTERACTIF + 5 TUILES)
                 ============================================================== */
              <div className="space-y-5">
                <div className="grid grid-cols-1 items-stretch gap-2.5 md:grid-cols-[1fr_auto_1fr]">
                  {/* Proposition I */}
                  <div
                    className={`rounded-xl border p-4 transition-colors duration-200 ${
                      activeJumelageMeta
                        ? activeJumelageMeta.p1 === "V"
                          ? "border-emerald-600/45 bg-emerald-500/5"
                          : "border-rose-500/45 bg-rose-500/5"
                        : "border-border/80 bg-secondary/25"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-metric text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Proposition I
                      </span>
                      {activeJumelageMeta && (
                        <span
                          className={`font-mono-metric text-[10px] font-bold ${
                            activeJumelageMeta.p1 === "V"
                              ? "text-emerald-700 dark:text-emerald-300"
                              : "text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {activeJumelageMeta.p1 === "V" ? "VRAIE" : "FAUSSE"}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm leading-[1.6] text-foreground">
                      {cleanVisibleText(q.jumelageData.statementOne)}
                    </p>
                  </div>

                  {/* Nœud central du Pont Causal */}
                  <div className="flex flex-col items-center justify-center py-1">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-metric text-[10.5px] font-bold tracking-wider transition-colors ${
                        activeJumelageMeta?.link === "causal"
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : activeJumelageMeta?.link === "none"
                          ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          : "border-primary/35 bg-primary/10 text-primary"
                      }`}
                    >
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                      <span>{q.jumelageData.connector || "PARCE QUE"}</span>
                    </span>
                  </div>

                  {/* Proposition II */}
                  <div
                    className={`rounded-xl border p-4 transition-colors duration-200 ${
                      activeJumelageMeta
                        ? activeJumelageMeta.p2 === "V"
                          ? "border-emerald-600/45 bg-emerald-500/5"
                          : "border-rose-500/45 bg-rose-500/5"
                        : "border-border/80 bg-secondary/25"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-metric text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Proposition II
                      </span>
                      {activeJumelageMeta && (
                        <span
                          className={`font-mono-metric text-[10px] font-bold ${
                            activeJumelageMeta.p2 === "V"
                              ? "text-emerald-700 dark:text-emerald-300"
                              : "text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {activeJumelageMeta.p2 === "V" ? "VRAIE" : "FAUSSE"}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm leading-[1.6] text-foreground">
                      {cleanVisibleText(formatJumelageSecondClause(q.jumelageData.statementTwo))}
                    </p>
                  </div>
                </div>

                {/* 5 Tuiles Logiques (survol = prévisualisation directe sur le pont !) */}
                <div
                  className="grid grid-cols-1 gap-2 sm:grid-cols-5"
                  role="radiogroup"
                  aria-label="Matrice de Jumelage A à E"
                >
                  {JUMELAGE_KEYS.map((item) => {
                    const isPicked = pickedLetters.includes(item.letter);
                    const isExpected = correctLetters.includes(item.letter);

                    let cls =
                      "border-border bg-background hover:border-foreground/40 hover:bg-secondary/35";
                    if (validated && !examMode) {
                      if (isExpected) cls = "border-emerald-600 bg-emerald-500/15";
                      else if (isPicked) cls = "border-rose-600 bg-rose-500/15";
                      else cls = "border-border/50 opacity-45";
                    } else if (isPicked) {
                      cls = "border-primary bg-primary/10 ring-1 ring-primary/35";
                    }

                    return (
                      <motion.button
                        key={item.letter}
                        type="button"
                        role="radio"
                        aria-checked={isPicked}
                        aria-label={`Option ${item.letter} : ${item.caption}`}
                        disabled={validated}
                        whileTap={validated || prefersReducedMotion ? undefined : { scale: 0.96 }}
                        onMouseEnter={() => setHoveredJumelageLetter(item.letter)}
                        onMouseLeave={() => setHoveredJumelageLetter(null)}
                        onClick={() => {
                          setInlineHint(false);
                          onPickOption(item.letter);
                        }}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-col sm:justify-center sm:px-2 sm:py-3.5 sm:text-center ${cls}`}
                      >
                        <div className="flex items-center gap-2 sm:flex-col sm:gap-1.5">
                          <span
                            className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono-metric text-xs font-bold ${
                              validated && !examMode
                                ? isExpected
                                  ? "bg-emerald-600 text-white"
                                  : isPicked
                                  ? "bg-rose-600 text-white"
                                  : "bg-secondary text-muted-foreground"
                                : isPicked
                                ? "bg-primary text-primary-foreground"
                                : "bg-secondary text-foreground"
                            }`}
                          >
                            {item.letter}
                          </span>
                          <span className="font-mono-metric text-xs font-bold text-foreground">
                            {item.symbol}
                          </span>
                        </div>
                        <span className="text-[10.5px] leading-tight text-muted-foreground">
                          {item.caption}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            ) : isAssociation && q.matchingColumns ? (
              /* ==============================================================
                 INSTRUMENT 3 : ASSOCIATION (TABLEAU BIPARTITE À SURLIGNAGE CROISÉ)
                 ============================================================== */
              <div className="space-y-5">
                <div className="overflow-hidden rounded-xl border border-border/85">
                  <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    <div className="space-y-2 bg-secondary/20 p-4">
                      <p className="font-mono-metric text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {q.matchingColumns.leftColumnTitle}
                      </p>
                      <ul className="space-y-1.5">
                        {q.matchingColumns.leftItems.map((it, lIdx) => {
                          const pairedRight = activeAssocMap.get(it.id);
                          const tone =
                            pairedRight !== undefined
                              ? LINK_TONES[lIdx % LINK_TONES.length]
                              : "border-border bg-card text-foreground";
                          return (
                            <li
                              key={it.id}
                              className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-[13px] leading-relaxed transition-colors ${
                                pairedRight ? "border-border bg-card" : "border-transparent"
                              }`}
                            >
                              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                <span
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border font-mono-metric text-[11px] font-bold ${tone}`}
                                >
                                  {it.id}
                                </span>
                                <span className="min-w-0 flex-1 break-words text-foreground">
                                  {cleanVisibleText(it.text)}
                                </span>
                              </div>
                              {pairedRight && (
                                <span
                                  className={`shrink-0 rounded border px-1.5 py-0.5 font-mono-metric text-[10px] font-bold ${tone}`}
                                >
                                  → {pairedRight}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <div className="space-y-2 bg-card p-4">
                      <p className="font-mono-metric text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {q.matchingColumns.rightColumnTitle}
                      </p>
                      <ul className="space-y-1.5">
                        {q.matchingColumns.rightItems.map((it) => {
                          const leftIdx = assocRightIndex.get(it.id.toUpperCase());
                          const tone =
                            leftIdx !== undefined
                              ? LINK_TONES[leftIdx % LINK_TONES.length]
                              : "border-border bg-secondary/50 text-foreground";
                          return (
                            <li
                              key={it.id}
                              className={`flex items-start gap-2.5 rounded-lg border px-2.5 py-2 text-[13px] leading-relaxed transition-colors ${
                                leftIdx !== undefined
                                  ? "border-border bg-secondary/20"
                                  : "border-transparent"
                              }`}
                            >
                              <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border font-mono-metric text-[11px] font-bold ${tone}`}
                              >
                                {it.id}
                              </span>
                              <span className="min-w-0 flex-1 break-words text-foreground">
                                {cleanVisibleText(it.text)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>
                </div>

                <div
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Combinaisons d'association A à E"
                >
                  {q.options.map((opt) => {
                    const isPicked = pickedLetters.includes(opt.letter);
                    const isExpected = correctLetters.includes(opt.letter);
                    let cls =
                      "border-border bg-background hover:border-foreground/40 hover:bg-secondary/30";
                    if (validated && !examMode) {
                      if (isExpected) cls = "border-emerald-600 bg-emerald-500/15";
                      else if (isPicked) cls = "border-rose-600 bg-rose-500/15";
                      else cls = "border-border/50 opacity-45";
                    } else if (isPicked) {
                      cls = "border-primary bg-primary/10 ring-1 ring-primary/30";
                    }
                    return (
                      <motion.button
                        key={opt.letter}
                        type="button"
                        role="radio"
                        aria-checked={isPicked}
                        aria-label={`Option ${opt.letter} : ${cleanVisibleText(opt.text)}`}
                        disabled={validated}
                        whileTap={validated || prefersReducedMotion ? undefined : { scale: 0.98 }}
                        onMouseEnter={() => setHoveredAssocLetter(opt.letter)}
                        onMouseLeave={() => setHoveredAssocLetter(null)}
                        onClick={() => {
                          setInlineHint(false);
                          onPickOption(opt.letter);
                        }}
                        className={`flex min-h-[46px] items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${cls}`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono-metric text-xs font-bold ${
                            validated && !examMode
                              ? isExpected
                                ? "bg-emerald-600 text-white"
                                : isPicked
                                ? "bg-rose-600 text-white"
                                : "bg-secondary text-muted-foreground"
                              : isPicked
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-foreground"
                          }`}
                        >
                          {opt.letter}
                        </span>
                        <span className="font-mono-metric text-xs font-medium text-foreground tabular-nums">
                          {cleanVisibleText(opt.text)}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* ==============================================================
                 INSTRUMENTS 4, 5 & 6 : ÉLECTION · CENSURE (TAMPON) · QRM (MULTI)
                 ============================================================== */
              <div
                className="space-y-2.5"
                role={multiSelect ? "group" : "radiogroup"}
                aria-label="Propositions de réponse"
              >
                {q.options.map((opt) => {
                  const isPicked = pickedLetters.includes(opt.letter);
                  const isExpected = correctLetters.includes(opt.letter);
                  const isStruck = Boolean(struckMap?.[opt.letter]);

                  let rowCls =
                    "border-border/85 bg-background hover:border-foreground/35 hover:bg-secondary/25";
                  let tagText: string | null = null;
                  let tagCls = "";

                  if (validated && !examMode) {
                    if (isExpected && isPicked) {
                      rowCls = "border-emerald-600/60 bg-emerald-500/10";
                      tagText = isCensure ? "Intrus isolé" : "Exacte";
                      tagCls = "text-emerald-700 dark:text-emerald-300";
                    } else if (isExpected && !isPicked) {
                      rowCls = "border-amber-600/60 bg-amber-500/10";
                      tagText = isCensure ? "Intrus attendu" : "Attendue";
                      tagCls = "text-amber-700 dark:text-amber-300";
                    } else if (!isExpected && isPicked) {
                      rowCls = "border-rose-600/60 bg-rose-500/10";
                      tagText = isCensure ? "Était vraie" : "À tort";
                      tagCls = "text-rose-700 dark:text-rose-300";
                    } else {
                      rowCls = "border-border/55 bg-background/60 opacity-65";
                      if (isCensure) {
                        tagText = "Vraie";
                        tagCls = "text-muted-foreground";
                      }
                    }
                  } else if (isPicked) {
                    rowCls = isCensure
                      ? "border-rose-500/75 bg-rose-500/10 ring-1 ring-rose-500/30"
                      : "border-primary bg-primary/10 ring-1 ring-primary/30";
                  }

                  return (
                    <motion.div
                      key={opt.letter}
                      whileHover={validated || prefersReducedMotion ? undefined : { x: 2 }}
                      transition={{ duration: 0.12 }}
                      onMouseEnter={() => onHoverOptionRef(opt.letter)}
                      onMouseLeave={() => onHoverOptionRef(null)}
                      onContextMenu={(e) => {
                        if (validated) return;
                        e.preventDefault();
                        onToggleStrike(opt.letter);
                      }}
                      className={`relative flex items-stretch overflow-hidden rounded-xl border transition-colors ${rowCls}`}
                    >
                      <button
                        type="button"
                        role={multiSelect ? "checkbox" : "radio"}
                        aria-checked={isPicked}
                        disabled={validated}
                        onClick={() => {
                          setInlineHint(false);
                          onPickOption(opt.letter);
                        }}
                        className="flex min-h-[50px] flex-1 items-start gap-3.5 px-4 py-3.5 text-left disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border font-mono-metric text-xs font-bold transition-colors ${
                            multiSelect ? "rounded-md" : "rounded-full"
                          } ${
                            validated && !examMode
                              ? isExpected
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : isPicked
                                ? "border-rose-600 bg-rose-600 text-white"
                                : "border-border bg-secondary text-muted-foreground"
                              : isPicked
                              ? isCensure
                                ? "border-rose-600 bg-rose-600 text-white"
                                : "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground"
                          }`}
                        >
                          {multiSelect && isPicked && !validated ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : isCensure && isPicked && !validated ? (
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            opt.letter
                          )}
                        </span>

                        <span
                          className={`flex-1 break-words text-[14.5px] leading-[1.55] text-foreground ${
                            isStruck && !validated
                              ? "text-muted-foreground line-through"
                              : isCensure && isPicked && !validated
                              ? "decoration-rose-500/70 line-through"
                              : ""
                          }`}
                        >
                          {cleanVisibleText(opt.text)}
                        </span>

                        {isCensure && isPicked && !validated && (
                          <span className="shrink-0 self-center rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 font-mono-metric text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                            Intrus
                          </span>
                        )}

                        {tagText && (
                          <span className={`shrink-0 self-center text-xs font-semibold ${tagCls}`}>
                            {tagText}
                          </span>
                        )}
                      </button>

                      {!validated && (
                        <button
                          type="button"
                          aria-pressed={isStruck}
                          aria-label={`Rayer l'option ${opt.letter} par élimination`}
                          onClick={() => onToggleStrike(opt.letter)}
                          className="flex w-11 shrink-0 items-center justify-center border-l border-border/50 text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <Strikethrough className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}

            {inlineHint && !validated && (
              <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                Sélectionnez au moins une réponse avant de valider.
              </p>
            )}

            {/* BOUTON DE VALIDATION */}
            {examMode ? (
              pickedLetters.length > 0 && (
                <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Réponse enregistrée ({pickedLetters.join(", ")})</span>
                </p>
              )
            ) : (
              <div className="flex items-center justify-between gap-2 pt-1">
                {!validated ? (
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                    onClick={triggerValidate}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isCensure ? "Censurer cet intrus" : "Valider"}</span>
                    <kbd className="hidden rounded bg-primary-foreground/15 px-1.5 py-0.5 font-mono-metric text-[10px] sm:inline">
                      ↵
                    </kbd>
                  </motion.button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setGroupScratch({});
                      setHoveredAssocLetter(null);
                      setHoveredJumelageLetter(null);
                      onRetry();
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Refaire</span>
                  </button>
                )}
              </div>
            )}

            {/* CORRECTION ÉDITORIALE */}
            <AnimatePresence initial={false}>
              {validated && !examMode && (
                <motion.div
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                  className="space-y-4 border-t border-border/80 pt-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
                          answer?.isCorrect
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {answer?.isCorrect ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {answer?.isCorrect
                            ? "Bonne réponse"
                            : `Attendue : ${correctLetters.join(", ")}`}
                        </span>
                      </span>

                      {multiSelect && typeof answer?.discordanceScore === "number" && (
                        <span className="rounded-md border border-border bg-secondary/45 px-2 py-0.5 font-mono-metric text-[11px] font-semibold text-foreground tabular-nums">
                          {answer.discordanceScore} / 1 pt
                        </span>
                      )}

                      {q.r2cUnacceptable && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          <span>Point critique</span>
                        </span>
                      )}
                    </div>

                    {q.pivotClues && q.pivotClues.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowPivots((v) => !v)}
                        className="rounded text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {showPivots ? "Masquer pivots" : "Mots-clés pivots"}
                      </button>
                    )}
                  </div>

                  <p className="max-w-[66ch] text-sm leading-[1.68] text-foreground">
                    {cleanExplanation}
                  </p>

                  {hasPerItemRationales && (
                    <div className="space-y-2 rounded-xl bg-secondary/35 p-4">
                      <p className="text-xs font-semibold text-foreground">
                        Analyse proposition par proposition
                      </p>
                      <ul className="space-y-1.5">
                        {q.options.map((opt) => {
                          const rat = cleanVisibleText(opt.rationale);
                          if (rat.length <= 4) return null;
                          const isExp = correctLetters.includes(opt.letter);
                          return (
                            <li
                              key={opt.letter}
                              className="flex items-start gap-2 text-xs leading-relaxed text-foreground sm:text-[13px]"
                            >
                              <span
                                className={`shrink-0 font-mono-metric font-semibold ${
                                  isExp
                                    ? isCensure
                                      ? "text-rose-700 dark:text-rose-300"
                                      : "text-emerald-700 dark:text-emerald-300"
                                    : "text-muted-foreground"
                                }`}
                              >
                                {opt.letter}.
                              </span>
                              <span>{rat}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {(() => {
                    const effectiveQuote = cleanVisibleText(
                      q.sourceAnchor?.exactQuote || q.sourceRef?.quote
                    );
                    const effectivePage = q.sourceAnchor?.unitIndex ?? q.sourceRef?.page;
                    const effectiveLabel = formatReadableSourceLabel(
                      q.sourceAnchor?.pageOrSlide ||
                        q.sourceAnchor?.unitLabel ||
                        q.sourceRef?.label,
                      effectivePage
                    );
                    if (!effectiveQuote && !(onOpenSourceUnit && effectivePage)) return null;
                    return (
                      <blockquote className="flex flex-wrap items-start justify-between gap-3 border-l-2 border-primary/50 pl-3.5 text-xs">
                        <div className="flex min-w-0 flex-1 items-start gap-2">
                          <Quote
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-semibold text-foreground">{effectiveLabel}</p>
                            {effectiveQuote && (
                              <p className="break-words italic text-muted-foreground">
                                « {effectiveQuote} »
                              </p>
                            )}
                          </div>
                        </div>

                        {onOpenSourceUnit && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenSourceUnit(effectivePage, effectiveQuote || undefined)
                            }
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Ouvrir dans le cours</span>
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </blockquote>
                    );
                  })()}

                  {!answer?.isCorrect && (
                    <div className="pt-1">
                      {!showCausePicker && !answer?.errorCause ? (
                        <button
                          type="button"
                          onClick={() => setShowCausePicker(true)}
                          className="rounded text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          Noter la cause de mon erreur (optionnel)
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="mr-1 text-xs text-muted-foreground">Cause :</span>
                          {ERROR_CAUSES.map((c) => {
                            const active = answer?.errorCause === c.id;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onLogErrorCause(c.id)}
                                className={`h-7 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                  active
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-card text-foreground hover:bg-secondary"
                                }`}
                              >
                                {c.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.article>
      </AnimatePresence>
    </div>
  );
};
