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
  isMultiSelectArchetype,
} from "@/lib/qcmConstructeurHelpers";
import {
  AlertTriangle,
  ArrowLeft,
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

interface QuestionCardProps {
  question: QuizQuestion;
  questionIndex: number;
  totalQuestions: number;
  answer?: UserQuestionAnswerState;
  examMode: boolean;
  isCompetitionLevel: boolean;
  isLocked: boolean;
  initialVignette?: string;
  struckMap?: Record<string, boolean>;
  hintRevealed: boolean;
  /** Série de bonnes réponses consécutives en cours (gamification sobre) */
  currentStreak?: number;
  onFocusCard: () => void;
  onJumpToPreviousStep?: () => void;
  onPickOption: (letter: OptionLetter) => void;
  onToggleStrike: (letter: OptionLetter) => void;
  onHoverOptionRef: (letter: OptionLetter | null) => void;
  onRevealHint: () => void;
  onValidate: () => void;
  onRetry: () => void;
  onLogErrorCause: (cause: CognitiveErrorCause) => void;
  onOpenSourceAnchor?: (anchor: NonNullable<QuizQuestion["sourceAnchor"]>) => void;
}

const SIMPLE_ERROR_CAUSES: Array<{ id: CognitiveErrorCause; label: string }> = [
  { id: "notion_inconnue", label: "Notion à revoir" },
  { id: "enonce_mal_lu", label: "Énoncé mal lu" },
  { id: "hesitation_2", label: "Hésitation entre 2" },
];

const GROUPAGE_CODES: Array<{
  letter: OptionLetter;
  shortCombo: string;
  nums: number[];
}> = [
  { letter: "A", shortCombo: "1 · 2 · 3", nums: [1, 2, 3] },
  { letter: "B", shortCombo: "1 · 3", nums: [1, 3] },
  { letter: "C", shortCombo: "2 · 4", nums: [2, 4] },
  { letter: "D", shortCombo: "4 seule", nums: [4] },
  { letter: "E", shortCombo: "Autre", nums: [] },
];

const JUMELAGE_MATRIX: Array<{
  letter: OptionLetter;
  symbol: string;
  shortLabel: string;
}> = [
  { letter: "A", symbol: "V → V", shortLabel: "Vraies · liées" },
  { letter: "B", symbol: "V ↮ V", shortLabel: "Vraies · sans lien" },
  { letter: "C", symbol: "V · F", shortLabel: "1re vraie · 2e fausse" },
  { letter: "D", symbol: "F · V", shortLabel: "1re fausse · 2e vraie" },
  { letter: "E", symbol: "F · F", shortLabel: "Toutes deux fausses" },
];

const PAIR_ACCENT_BADGES = [
  "bg-sky-500/15 text-sky-700 border-sky-500/35 dark:text-sky-300",
  "bg-emerald-500/15 text-emerald-700 border-emerald-500/35 dark:text-emerald-300",
  "bg-amber-500/15 text-amber-800 border-amber-500/35 dark:text-amber-300",
  "bg-violet-500/15 text-violet-700 border-violet-500/35 dark:text-violet-300",
  "bg-rose-500/15 text-rose-700 border-rose-500/35 dark:text-rose-300",
] as const;

const RNA_SPLICING_CONTEXT_RE =
  /\b(?:arn|rna|snrna|snrnp|spliceosom|[ée]pissage|intron|ribonucl)/i;

const CLINICAL_STAGE_BEFORE_NUM_RE =
  /\b(?:stade|grade|phase|type|classe|niveau|groupe|[ée]tape|jour|heure|mois|an|ans)\s*$/i;

/**
 * Nettoyage défensif à l'affichage (garantit zéro fuite technique même sur l'historique existant).
 * Préserve les snRNA biologiques (U1), (U2), (U12) en contexte ARN/épissage.
 */
export function cleanVisibleText(raw?: string | null): string {
  if (!raw) return "";
  let s = String(raw);
  const isRnaContext = RNA_SPLICING_CONTEXT_RE.test(s);

  s = s
    .replace(
      /\s*[\(\[]\s*(?:(?:voir|cf\.?|ref\.?)\s+)?(?:crs|seg|chash|qv2|chap)_[a-z0-9_]+(?:\s*[,;|/&\s]+\s*(?:crs|seg|chash|qv2|chap)_[a-z0-9_]+)*\s*[\)\]]/gi,
      ""
    )
    .replace(/\s*\[\s*(?:crs|seg|chash|qv2|chap)_[a-z0-9_]+\|[^\]]*\]/gi, "")
    .replace(/\b(?:crs|seg|chash|qv2|chap)_[a-z0-9_]{4,}\b/gi, "")
    .replace(/\s*\[\s*U\d{1,4}\s*\]/g, "");

  if (!isRnaContext) {
    s = s.replace(/\s*\(\s*U\d{1,4}\s*\)/g, "");
  }

  return s
    .replace(/\(\s*(?:(?:voir|cf\.?|ref\.?)\s*)?[,;:\-–—]*\s*\)/gi, "")
    .replace(/\[\s*(?:(?:voir|cf\.?|ref\.?)\s*)?[,;:\-–—]*\s*\]/gi, "")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function cleanDisplayStem(stem: string, isGroupage: boolean): string {
  let clean = cleanVisibleText(stem)
    .replace(
      /(?:^|\s)Avant\s+de\s+(?:les\s+examiner|lire\s+les\s+(?:propositions|options)|r[ée]pondre)[^.!?]*[.!?]\s*/gi,
      " "
    )
    .replace(/(?:^|\s)Interrogez-vous\s+sur[^.!?]*[.!?]\s*/gi, " ")
    .replace(/(?:^|\s)R[ée]fl[ée]chissez\s+[àa][^.!?]*[.!?]\s*/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (isGroupage) {
    const inlineIdx = clean.search(/(?:^|\s)1[.)]\s+/);
    if (inlineIdx >= 0) {
      const before = clean.slice(0, inlineIdx);
      const after = clean.slice(inlineIdx);
      const precededByStageWord = CLINICAL_STAGE_BEFORE_NUM_RE.test(before);
      const looksLikeAssertionList =
        !precededByStageWord &&
        /\b2[.)]\s+/.test(after) &&
        (/\b3[.)]\s+/.test(after) || /(?:^|[:?!\n])\s*$/.test(before));
      if (looksLikeAssertionList) {
        clean = before.trim();
      }
    }
    clean = clean
      .replace(/^(?:Quatre|Cinq)\s+assertions\s+(?:concernant|relatives\s+[àa]|sur)\s+/i, "À propos de ")
      .replace(/\s*sont\s+propos[ée]es\s*[.:]?\s*/i, " : ")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  return clean.length >= 12
    ? clean
    : "Parmi les assertions suivantes, lesquelles sont exactes ?";
}

export function formatReadableSourceLabel(
  rawLabel?: string,
  unitIndex?: number
): string {
  const clean = (rawLabel || "").trim();
  if (clean && !/^unit[ée]\s+\d+$/i.test(clean)) return clean;
  if (typeof unitIndex === "number" && unitIndex > 0) {
    return `Section ${unitIndex}`;
  }
  return "Passage du cours";
}

function parseAssociationPairsFromCombo(comboText: string): Map<string, string> {
  const map = new Map<string, string>();
  const matches = (comboText || "").matchAll(/([1-5])\s*(?:->|[-–—→:=/])\s*([A-E])\b/gi);
  for (const m of matches) {
    map.set(m[1], m[2].toUpperCase());
  }
  return map;
}

function inferGroupageLetterFromScratchpad(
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

function renderStemWithPivots(
  stem: string,
  pivotClues: string[] | undefined,
  enabled: boolean
): React.ReactNode {
  if (!enabled || !pivotClues || pivotClues.length === 0) return stem;
  const escaped = pivotClues
    .map((c) => c.trim())
    .filter((c) => c.length >= 3)
    .sort((a, b) => b.length - a.length)
    .map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (escaped.length === 0) return stem;
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = stem.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="rounded bg-amber-500/20 px-1 py-0.5 font-semibold text-foreground">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const QuestionCard: React.FC<QuestionCardProps> = React.memo(
  ({
    question: q,
    questionIndex,
    totalQuestions,
    answer,
    examMode,
    isCompetitionLevel,
    isLocked,
    initialVignette,
    struckMap,
    hintRevealed,
    currentStreak = 0,
    onFocusCard,
    onJumpToPreviousStep,
    onPickOption,
    onToggleStrike,
    onHoverOptionRef,
    onRevealHint,
    onValidate,
    onRetry,
    onLogErrorCause,
    onOpenSourceAnchor,
  }) => {
    const prefersReducedMotion = useReducedMotion();
    const [showPivots, setShowPivots] = useState(false);
    const [showVignetteRecap, setShowVignetteRecap] = useState(false);
    const [showCausePicker, setShowCausePicker] = useState(false);
    const [inlinePickHint, setInlinePickHint] = useState(false);

    // Scratchpad interactif Groupage (1..4 -> V/F) & survol croisé Association
    const [groupScratch, setGroupScratch] = useState<Record<number, "V" | "F" | undefined>>({});
    const [hoveredComboLetter, setHoveredComboLetter] = useState<OptionLetter | null>(null);
    const [validationPulse, setValidationPulse] = useState<"correct" | "wrong" | null>(null);
    const pulseTimerRef = useRef<number | null>(null);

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
    const isCensure =
      q.archetype === "censure" && !isGroupage && !isJumelage && !isAssociation;
    const isFixedCodeGrid = isGroupage || isJumelage || isAssociation;

    const cleanStem = useMemo(
      () => cleanDisplayStem(q.stem, isGroupage),
      [q.stem, isGroupage]
    );
    const cleanGlobalExplanation = useMemo(
      () => cleanVisibleText(q.globalExplanation),
      [q.globalExplanation]
    );
    const cleanHint = useMemo(() => cleanVisibleText(q.clinicalHint), [q.clinicalHint]);
    const cleanQuote = useMemo(
      () => cleanVisibleText(q.sourceAnchor?.exactQuote || q.sourceRef?.quote),
      [q.sourceAnchor?.exactQuote, q.sourceRef?.quote]
    );

    const canShowHint =
      !examMode && !isCompetitionLevel && !validated && Boolean(cleanHint);
    const hasPerItemRationales =
      !isFixedCodeGrid &&
      q.options.some((o) => cleanVisibleText(o.rationale).length > 4);
    const effectiveSourcePage = q.sourceAnchor?.unitIndex ?? q.sourceRef?.page;
    const readableSourceLabel =
      q.sourceAnchor || q.sourceRef
        ? formatReadableSourceLabel(
            q.sourceAnchor?.pageOrSlide || q.sourceAnchor?.unitLabel || q.sourceRef?.label,
            effectiveSourcePage
          )
        : "";

    const groupageCount = q.groupageStatements?.length || 0;
    const suggestedGroupLetter = useMemo(
      () =>
        isGroupage && !validated
          ? inferGroupageLetterFromScratchpad(groupScratch, groupageCount)
          : null,
      [isGroupage, validated, groupScratch, groupageCount]
    );

    const activeAssociationMap = useMemo(() => {
      if (!isAssociation) return new Map<string, string>();
      const targetLetter =
        hoveredComboLetter ||
        (validated && !examMode ? correctLetters[0] : pickedLetters[0]) ||
        null;
      if (!targetLetter) return new Map<string, string>();
      const opt = q.options.find((o) => o.letter === targetLetter);
      return opt ? parseAssociationPairsFromCombo(opt.text) : new Map<string, string>();
    }, [
      isAssociation,
      hoveredComboLetter,
      validated,
      examMode,
      correctLetters,
      pickedLetters,
      q.options,
    ]);

    const rightToLeftIndex = useMemo(() => {
      const rev = new Map<string, number>();
      activeAssociationMap.forEach((rightLet, leftId) => {
        const idx = Number(leftId) - 1;
        if (idx >= 0) rev.set(rightLet, idx);
      });
      return rev;
    }, [activeAssociationMap]);

    const cycleScratchpad = (num: number) => {
      if (validated) return;
      setGroupScratch((prev) => {
        const curr = prev[num];
        const nextVal = curr === undefined ? "V" : curr === "V" ? "F" : undefined;
        return { ...prev, [num]: nextVal };
      });
    };

    const handleValidateClick = () => {
      if (pickedLetters.length === 0) {
        setInlinePickHint(true);
        return;
      }
      setInlinePickHint(false);
      const isExact = multiSelect
        ? pickedLetters.length === correctLetters.length &&
          pickedLetters.every((l) => correctLetters.includes(l))
        : pickedLetters[0] === correctLetters[0];
      setValidationPulse(isExact ? "correct" : "wrong");
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(isExact ? 10 : [16, 28, 16]);
      }
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      pulseTimerRef.current = window.setTimeout(() => {
        setValidationPulse(null);
        pulseTimerRef.current = null;
      }, 650);
      onValidate();
    };

    if (isLocked && q.clinicalCase) {
      return (
        <article
          id={`card-${q.id}`}
          data-qcm-card="true"
          className="scroll-mt-20 space-y-3 rounded-2xl border border-dashed border-border bg-card p-7 text-center"
        >
          <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            {q.clinicalCase.stepLabel || `Étape ${q.clinicalCase.stepIndex}`} verrouillée
          </p>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
            Validez l'étape {q.clinicalCase.stepIndex - 1} du dossier « {q.clinicalCase.caseTitle} »
            pour révéler la suite.
          </p>
          {onJumpToPreviousStep && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onJumpToPreviousStep}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Revenir à l'étape {q.clinicalCase.stepIndex - 1}</span>
              </button>
            </div>
          )}
        </article>
      );
    }

    return (
      <motion.article
        id={`card-${q.id}`}
        data-qcm-card="true"
        onClick={onFocusCard}
        onFocusCapture={onFocusCard}
        animate={
          prefersReducedMotion || !validationPulse
            ? { x: 0 }
            : validationPulse === "wrong"
            ? { x: [0, -5, 5, -3, 3, 0] }
            : { x: 0 }
        }
        transition={{ duration: 0.28, ease: "easeOut" }}
        className={`scroll-mt-20 space-y-5 rounded-2xl border bg-card p-5 transition-colors duration-200 sm:p-6 ${
          validated && !examMode
            ? answer?.isCorrect
              ? "border-emerald-600/35"
              : "border-rose-500/35"
            : "border-border/90"
        }`}
      >
        {/* EN-TÊTE SOBRE + SIGNATURE DU FORMAT */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-metric text-xs font-semibold text-foreground tabular-nums">
              Q{questionIndex + 1}/{totalQuestions}
            </span>
            <span className="rounded-md bg-secondary/80 px-2 py-0.5 text-[11px] font-semibold text-foreground">
              {getArchetypeLabel(q.archetype)}
            </span>
            {multiSelect && !validated && (
              <span className="font-mono-metric text-[11px] text-muted-foreground tabular-nums">
                {pickedLetters.length > 0
                  ? `${pickedLetters.length} cochée${pickedLetters.length > 1 ? "s" : ""}`
                  : "1 à 5 réponses"}
              </span>
            )}
            {isCensure && !validated && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                <span>Repérez l'unique fausse</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <AnimatePresence>
              {!examMode && validated && answer?.isCorrect && currentStreak >= 2 && (
                <motion.span
                  initial={
                    prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 3 }
                  }
                  animate={
                    prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }
                  }
                  exit={{ opacity: 0 }}
                  className="inline-flex h-6 items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-2 font-mono-metric text-[11px] font-semibold text-emerald-700 tabular-nums dark:text-emerald-300"
                >
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  <span>×{currentStreak}</span>
                </motion.span>
              )}
            </AnimatePresence>

            {canShowHint && (
              <button
                type="button"
                aria-pressed={hintRevealed}
                onClick={(e) => {
                  e.stopPropagation();
                  onRevealHint();
                }}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  hintRevealed
                    ? "border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                    : "border-border text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                }`}
              >
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{hintRevealed ? "Masquer l'indice" : "Indice (I)"}</span>
              </button>
            )}
          </div>
        </div>

        {/* LAYOUT 7 : DOSSIER / CAS APPLIQUÉ (FIL D'ÉTAPES + VIGNETTE REPLIABLE) */}
        {q.clinicalCase && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                  <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>{cleanVisibleText(q.clinicalCase.caseTitle)}</span>
                </span>
                {q.clinicalCase.totalSteps > 1 && (
                  <div
                    className="inline-flex items-center gap-1"
                    aria-label={q.clinicalCase.stepLabel}
                  >
                    {Array.from({ length: q.clinicalCase.totalSteps }, (_, si) => (
                      <span
                        key={si}
                        className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                          si + 1 === q.clinicalCase!.stepIndex
                            ? "w-4 bg-primary"
                            : si + 1 < q.clinicalCase!.stepIndex
                            ? "w-1.5 bg-emerald-600/70"
                            : "w-1.5 bg-border"
                        }`}
                      />
                    ))}
                    <span className="ml-1 font-mono-metric text-[11px] text-muted-foreground tabular-nums">
                      {q.clinicalCase.stepIndex}/{q.clinicalCase.totalSteps}
                    </span>
                  </div>
                )}
              </div>

              {q.clinicalCase.stepIndex > 1 && initialVignette && (
                <button
                  type="button"
                  aria-expanded={showVignetteRecap}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowVignetteRecap((v) => !v);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  <span>
                    {showVignetteRecap ? "Masquer l'énoncé initial" : "Énoncé initial"}
                  </span>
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
              <div className="rounded-xl border border-border/70 bg-secondary/35 p-4 text-[13.5px] leading-[1.65] text-foreground">
                {cleanVisibleText(initialVignette)}
              </div>
            )}

            {q.clinicalCase.progressiveReveal && (
              <div className="space-y-1 rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-[13.5px]">
                <p className="text-xs font-semibold text-primary">Nouvelles données</p>
                <p className="leading-[1.6] text-foreground">
                  {cleanVisibleText(q.clinicalCase.progressiveReveal)}
                </p>
              </div>
            )}
          </div>
        )}

        {/* ÉNONCÉ PRINCIPAL */}
        <h3 className="max-w-[66ch] text-[15.5px] font-semibold leading-[1.58] tracking-[-0.01em] text-foreground sm:text-[16.5px]">
          {renderStemWithPivots(cleanStem, q.pivotClues, validated && showPivots)}
        </h3>

        {/* INDICE SOCRATIQUE */}
        <AnimatePresence initial={false}>
          {hintRevealed && cleanHint && !validated && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-foreground sm:text-[13px]"
            >
              <Lightbulb
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                aria-hidden="true"
              />
              <p>{cleanHint}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* LAYOUT 4 : GROUPAGE (SCRATCHPAD V/F INTERACTIF + GRILLE OPTIQUE 5 COLONNES) */}
        {isGroupage && q.groupageStatements ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-border/80 bg-secondary/20">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2 text-[11px] text-muted-foreground">
                <span>Assertions à évaluer</span>
                {!validated && <span>Cliquez V / F pour tester votre combinaison</span>}
              </div>
              <div className="divide-y divide-border/60">
                {q.groupageStatements.map((stmt, sIdx) => {
                  const num = stmt.num || sIdx + 1;
                  const scratchVal = groupScratch[num];
                  return (
                    <div
                      key={num}
                      className="flex items-start justify-between gap-3 px-3.5 py-3 text-sm leading-relaxed"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-card font-mono-metric text-[11px] font-semibold text-foreground ring-1 ring-border tabular-nums">
                          {num}
                        </span>
                        <p className="text-foreground">{cleanVisibleText(stmt.text)}</p>
                      </div>

                      {validated && !examMode && typeof stmt.isTrue === "boolean" ? (
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 font-mono-metric text-[11px] font-semibold ${
                            stmt.isTrue
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {stmt.isTrue ? "Vraie" : "Fausse"}
                        </span>
                      ) : !validated ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cycleScratchpad(num);
                          }}
                          title="Brouillon : cliquer pour marquer Vrai ou Faux"
                          aria-label={`Marquer l'assertion ${num} comme vraie ou fausse (actuel : ${
                            scratchVal || "indéfini"
                          })`}
                          className={`min-h-[32px] min-w-[36px] shrink-0 rounded-md border font-mono-metric text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            scratchVal === "V"
                              ? "border-emerald-600/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : scratchVal === "F"
                              ? "border-rose-600/50 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : "border-border bg-card text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {scratchVal || "—"}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="sr-only">
              Barème : A = 1, 2, 3 — B = 1, 3 — C = 2, 4 — D = 4 seule — E = Autre combinaison
            </p>

            {/* Grille optique horizontale 5 colonnes (A–E) */}
            <div
              role="radiogroup"
              aria-label="Code de combinaison Groupage A à E"
              className="grid grid-cols-2 gap-2 sm:grid-cols-5"
            >
              {GROUPAGE_CODES.map((code) => {
                const isPicked = pickedLetters.includes(code.letter);
                const isExpected = correctLetters.includes(code.letter);
                const isSuggested = suggestedGroupLetter === code.letter && !isPicked;

                let cellCls =
                  "border-border bg-card hover:border-foreground/35 hover:bg-secondary/30";
                if (validated && !examMode) {
                  if (isExpected) {
                    cellCls =
                      "border-emerald-600 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200";
                  } else if (isPicked) {
                    cellCls =
                      "border-rose-600 bg-rose-500/15 text-rose-800 dark:text-rose-200";
                  } else {
                    cellCls = "border-border/60 bg-card/60 opacity-55";
                  }
                } else if (isPicked) {
                  cellCls = "border-primary bg-primary/10 ring-1 ring-primary/30";
                } else if (isSuggested) {
                  cellCls = "border-primary/60 border-dashed bg-primary/5";
                }

                return (
                  <motion.button
                    key={code.letter}
                    type="button"
                    role="radio"
                    aria-checked={isPicked}
                    data-suggested={isSuggested ? "true" : undefined}
                    disabled={validated}
                    whileTap={validated || prefersReducedMotion ? undefined : { scale: 0.97 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setInlinePickHint(false);
                      onPickOption(code.letter);
                    }}
                    className={`flex min-h-[68px] flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${cellCls}`}
                  >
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
                      {code.letter}
                    </span>
                    <span className="mt-1.5 font-mono-metric text-[11px] font-medium text-foreground tabular-nums">
                      {code.shortCombo}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        ) : isJumelage && q.jumelageData ? (
          /* LAYOUT 5 : JUMELAGE (PONT CAUSAL + MATRICE SYMBOLIQUE V→V / V↮V) */
          <div className="space-y-4">
            <div className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-[1fr_auto_1fr]">
              <div className="rounded-xl border border-border/80 bg-secondary/25 p-3.5">
                <span className="font-mono-metric text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Proposition 1
                </span>
                <p className="mt-1 text-sm leading-relaxed text-foreground">
                  {cleanVisibleText(q.jumelageData.statementOne)}
                </p>
              </div>

              <div className="flex items-center justify-center py-0.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary/10 px-3 py-1 font-mono-metric text-[10.5px] font-bold tracking-wider text-primary">
                  <Link2 className="h-3 w-3" aria-hidden="true" />
                  <span>{q.jumelageData.connector || "PARCE QUE"}</span>
                </span>
              </div>

              <div className="rounded-xl border border-border/80 bg-secondary/25 p-3.5">
                <span className="font-mono-metric text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Proposition 2
                </span>
                <p className="mt-1 text-sm leading-relaxed text-foreground">
                  {cleanVisibleText(formatJumelageSecondClause(q.jumelageData.statementTwo))}
                </p>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Relation causale A à E"
              className="grid grid-cols-1 gap-2 sm:grid-cols-5"
            >
              {JUMELAGE_MATRIX.map((cell) => {
                const isPicked = pickedLetters.includes(cell.letter);
                const isExpected = correctLetters.includes(cell.letter);

                let cellCls =
                  "border-border bg-card hover:border-foreground/35 hover:bg-secondary/30";
                if (validated && !examMode) {
                  if (isExpected) {
                    cellCls = "border-emerald-600 bg-emerald-500/15";
                  } else if (isPicked) {
                    cellCls = "border-rose-600 bg-rose-500/15";
                  } else {
                    cellCls = "border-border/60 bg-card/60 opacity-50";
                  }
                } else if (isPicked) {
                  cellCls = "border-primary bg-primary/10 ring-1 ring-primary/30";
                }

                return (
                  <motion.button
                    key={cell.letter}
                    type="button"
                    role="radio"
                    aria-checked={isPicked}
                    disabled={validated}
                    whileTap={validated || prefersReducedMotion ? undefined : { scale: 0.97 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setInlinePickHint(false);
                      onPickOption(cell.letter);
                    }}
                    className={`flex min-h-[48px] flex-row items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-col sm:justify-center sm:px-2 sm:py-3 sm:text-center ${cellCls}`}
                  >
                    <div className="flex items-center gap-2 sm:flex-col sm:gap-1.5">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-md font-mono-metric text-xs font-bold ${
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
                        {cell.letter}
                      </span>
                      <span className="font-mono-metric text-xs font-bold tracking-tight text-foreground">
                        {cell.symbol}
                      </span>
                    </div>
                    <span className="text-[11px] leading-tight text-muted-foreground">
                      {cell.shortLabel}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        ) : isAssociation && q.matchingColumns ? (
          /* LAYOUT 6 : ASSOCIATION (2 COLONNES À SURLIGNAGE CROISÉ + PILULES MONOSPACE) */
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-border/85">
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border">
                <div className="min-w-0 space-y-1.5 bg-secondary/25 p-3.5">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {q.matchingColumns.leftColumnTitle}
                  </p>
                  <ul className="space-y-1.5">
                    {q.matchingColumns.leftItems.map((it, lIdx) => {
                      const pairedRight = activeAssociationMap.get(it.id);
                      const badgeCls =
                        pairedRight !== undefined
                          ? PAIR_ACCENT_BADGES[lIdx % PAIR_ACCENT_BADGES.length]
                          : "border-border bg-card text-foreground";
                      return (
                        <li
                          key={it.id}
                          className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs leading-relaxed transition-colors ${
                            pairedRight
                              ? "border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                              : "border-transparent"
                          }`}
                        >
                          <div className="flex min-w-0 items-start gap-2">
                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border font-mono-metric text-[11px] font-semibold tabular-nums ${badgeCls}`}
                            >
                              {it.id}
                            </span>
                            <span className="min-w-0 break-words text-foreground">
                              {cleanVisibleText(it.text)}
                            </span>
                          </div>
                          {pairedRight && (
                            <span
                              className={`shrink-0 rounded border px-1.5 py-0.5 font-mono-metric text-[10px] font-bold ${badgeCls}`}
                            >
                              → {pairedRight}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="min-w-0 space-y-1.5 bg-card p-3.5">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {q.matchingColumns.rightColumnTitle}
                  </p>
                  <ul className="space-y-1.5">
                    {q.matchingColumns.rightItems.map((it) => {
                      const matchedLeftIdx = rightToLeftIndex.get(it.id.toUpperCase());
                      const badgeCls =
                        matchedLeftIdx !== undefined
                          ? PAIR_ACCENT_BADGES[matchedLeftIdx % PAIR_ACCENT_BADGES.length]
                          : "border-border bg-secondary/50 text-foreground";
                      return (
                        <li
                          key={it.id}
                          className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-relaxed transition-colors ${
                            matchedLeftIdx !== undefined
                              ? "border-border bg-secondary/25"
                              : "border-transparent"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border font-mono-metric text-[11px] font-semibold ${badgeCls}`}
                          >
                            {it.id}
                          </span>
                          <span className="min-w-0 break-words text-foreground">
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
                  "border-border bg-card hover:border-foreground/35 hover:bg-secondary/30";
                if (validated && !examMode) {
                  if (isExpected) cls = "border-emerald-600 bg-emerald-500/15";
                  else if (isPicked) cls = "border-rose-600 bg-rose-500/15";
                  else cls = "border-border/60 opacity-50";
                } else if (isPicked) {
                  cls = "border-primary bg-primary/10 ring-1 ring-primary/30";
                }

                return (
                  <button
                    key={opt.letter}
                    type="button"
                    role="radio"
                    aria-checked={isPicked}
                    disabled={validated}
                    onMouseEnter={() => setHoveredComboLetter(opt.letter)}
                    onMouseLeave={() => setHoveredComboLetter(null)}
                    onFocus={() => setHoveredComboLetter(opt.letter)}
                    onBlur={() => setHoveredComboLetter(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setInlinePickHint(false);
                      onPickOption(opt.letter);
                    }}
                    className={`flex min-h-[44px] items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${cls}`}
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
                    <span className="font-mono-metric text-xs font-medium tracking-tight text-foreground tabular-nums">
                      {cleanVisibleText(opt.text)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* LAYOUTS 1, 2 & 3 : ÉLECTION · CENSURE (TAMPON FAUX) · QRM (MULTI) */
          <div
            className="space-y-2"
            role={multiSelect ? "group" : "radiogroup"}
            aria-label="Propositions de réponse"
          >
            {q.options.map((opt) => {
              const isPicked = pickedLetters.includes(opt.letter);
              const isExpected = correctLetters.includes(opt.letter);
              const isStruck = Boolean(struckMap?.[opt.letter]);

              let rowCls =
                "border-border/85 bg-card hover:border-foreground/30 hover:bg-secondary/35";
              let badgeLabel: string | null = null;
              let badgeCls = "";

              if (validated && !examMode) {
                if (isExpected && isPicked) {
                  rowCls = "border-emerald-600/60 bg-emerald-500/10";
                  badgeLabel = isCensure ? "Intrus trouvé" : "Exacte";
                  badgeCls = "text-emerald-700 dark:text-emerald-300";
                } else if (isExpected && !isPicked) {
                  rowCls = "border-amber-600/60 bg-amber-500/10";
                  badgeLabel = isCensure ? "Intrus attendu" : "Attendue";
                  badgeCls = "text-amber-700 dark:text-amber-300";
                } else if (!isExpected && isPicked) {
                  rowCls = "border-rose-600/60 bg-rose-500/10";
                  badgeLabel = isCensure ? "Était vraie" : "À tort";
                  badgeCls = "text-rose-700 dark:text-rose-300";
                } else {
                  rowCls = "border-border/60 bg-card/70 opacity-75";
                  if (isCensure) {
                    badgeLabel = "Vraie";
                    badgeCls = "text-muted-foreground";
                  }
                }
              } else if (isPicked) {
                rowCls = isCensure
                  ? "border-rose-500/75 bg-rose-500/10 ring-1 ring-rose-500/25"
                  : "border-primary bg-primary/5 ring-1 ring-primary/25";
              }

              return (
                <div
                  key={opt.letter}
                  onMouseEnter={() => onHoverOptionRef(opt.letter)}
                  onMouseLeave={() => onHoverOptionRef(null)}
                  onContextMenu={(e) => {
                    if (validated) return;
                    e.preventDefault();
                    onToggleStrike(opt.letter);
                  }}
                  className={`flex items-stretch overflow-hidden rounded-xl border transition-colors duration-150 ${rowCls}`}
                >
                  <button
                    type="button"
                    role={multiSelect ? "checkbox" : "radio"}
                    aria-checked={isPicked}
                    disabled={validated}
                    onClick={(e) => {
                      e.stopPropagation();
                      setInlinePickHint(false);
                      onPickOption(opt.letter);
                    }}
                    className="flex min-h-[46px] flex-1 items-start gap-3 px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default"
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border font-mono-metric text-xs font-semibold transition-colors ${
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
                          : "border-border bg-secondary/60 text-foreground"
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
                      className={`flex-1 break-words text-sm leading-[1.55] text-foreground ${
                        isStruck && !validated
                          ? "text-muted-foreground line-through"
                          : isCensure && isPicked && !validated
                          ? "decoration-rose-500/60 line-through"
                          : ""
                      }`}
                    >
                      {cleanVisibleText(opt.text)}
                    </span>

                    {isCensure && isPicked && !validated && (
                      <span className="ml-1 shrink-0 self-center rounded border border-rose-500/40 bg-rose-500/10 px-1.5 py-0.5 font-mono-metric text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">
                        Faux
                      </span>
                    )}

                    {badgeLabel && (
                      <span className={`ml-1 shrink-0 self-center text-xs font-semibold ${badgeCls}`}>
                        {badgeLabel}
                      </span>
                    )}
                  </button>

                  {!validated && (
                    <button
                      type="button"
                      aria-label={
                        isStruck
                          ? `Retirer la rayure sur l'option ${opt.letter}`
                          : `Rayer l'option ${opt.letter} par élimination`
                      }
                      aria-pressed={isStruck}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleStrike(opt.letter);
                      }}
                      className="flex w-11 shrink-0 items-center justify-center border-l border-border/50 text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <Strikethrough className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {inlinePickHint && !validated && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
            Sélectionnez au moins une proposition (A à E) avant de valider.
          </p>
        )}

        {/* ACTION DE VALIDATION */}
        {examMode ? (
          pickedLetters.length > 0 && (
            <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>
                  Réponse enregistrée ({pickedLetters.join(", ")}) — correction à la fin de l'épreuve
                </span>
              </span>
            </div>
          )
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {!validated ? (
              <motion.button
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleValidateClick();
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isCensure ? "Censurer cette proposition" : "Valider ma réponse"}</span>
              </motion.button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setGroupScratch({});
                  onRetry();
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refaire cette question</span>
              </button>
            )}
          </div>
        )}

        {/* CORRECTION ÉDITORIALE (ZÉRO ID TECHNIQUE · ZÉRO BLOC RÉPÉTITIF) */}
        <AnimatePresence initial={false}>
          {validated && !examMode && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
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
                        : answer?.skippedOnFinish
                        ? `Non répondue — attendue : ${correctLetters.join(", ")}`
                        : `Réponse attendue : ${correctLetters.join(", ")}`}
                    </span>
                  </span>

                  {multiSelect && typeof answer?.discordanceScore === "number" && (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/50 px-2 py-0.5 font-mono-metric text-[11px] font-medium text-foreground tabular-nums">
                      Score EDN : {answer.discordanceScore} / 1 pt
                    </span>
                  )}

                  {q.r2cUnacceptable && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      <span>Point critique (0 pt si erreur)</span>
                    </span>
                  )}
                </div>

                {q.pivotClues && q.pivotClues.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={showPivots}
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowPivots((v) => !v);
                    }}
                    className="text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                  >
                    {showPivots ? "Masquer les mots-clés" : "Mots-clés pivots"}
                  </button>
                )}
              </div>

              <p className="max-w-[66ch] text-sm leading-[1.65] text-foreground">
                {cleanGlobalExplanation}
              </p>

              {/* Analyse item par item UNIQUEMENT sur Élection / Censure / QRM */}
              {hasPerItemRationales && (
                <div className="space-y-2 rounded-xl bg-secondary/35 p-4">
                  <p className="text-xs font-semibold text-foreground">
                    Analyse proposition par proposition
                  </p>
                  <ul className="space-y-1.5">
                    {q.options.map((opt) => {
                      const cleanRat = cleanVisibleText(opt.rationale);
                      if (cleanRat.length <= 4) return null;
                      const isExpected = correctLetters.includes(opt.letter);
                      return (
                        <li
                          key={opt.letter}
                          className="flex items-start gap-2 text-xs leading-relaxed text-foreground sm:text-[13px]"
                        >
                          <span
                            className={`shrink-0 font-mono-metric font-semibold ${
                              isExpected
                                ? isCensure
                                  ? "text-rose-700 dark:text-rose-300"
                                  : "text-emerald-700 dark:text-emerald-300"
                                : "text-muted-foreground"
                            }`}
                          >
                            {opt.letter}.
                          </span>
                          <span>{cleanRat}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Source du cours + accès direct synchronisé (sans "Unité 23") */}
              {(cleanQuote || (onOpenSourceAnchor && effectiveSourcePage)) && (
                <div className="space-y-2 rounded-xl bg-secondary/45 px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      <Quote className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      <span>
                        Source du cours
                        {readableSourceLabel && readableSourceLabel !== "Passage du cours"
                          ? ` — ${readableSourceLabel}`
                          : ""}
                      </span>
                    </div>
                    {onOpenSourceAnchor && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenSourceAnchor({
                            ...(q.sourceAnchor || {
                              unitIndex: effectiveSourcePage,
                              pageOrSlide: readableSourceLabel || undefined,
                            }),
                            exactQuote: cleanQuote,
                          });
                        }}
                        className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-[11.5px] font-medium text-foreground transition-[border-color,color,background-color,transform] duration-150 ease-out hover:border-primary/60 hover:text-primary active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {readableSourceLabel && readableSourceLabel !== "Passage du cours"
                            ? `Voir ${readableSourceLabel}`
                            : "Voir dans le cours"}
                        </span>
                      </button>
                    )}
                  </div>
                  {cleanQuote && (
                    <p className="italic leading-relaxed text-muted-foreground">« {cleanQuote} »</p>
                  )}
                </div>
              )}

              {/* Cause cognitive discrète */}
              {!answer?.isCorrect && (
                <div className="pt-1">
                  {!showCausePicker && !answer?.errorCause ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowCausePicker(true);
                      }}
                      className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    >
                      Noter la cause de mon erreur (optionnel)
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs text-muted-foreground">Cause :</span>
                      {SIMPLE_ERROR_CAUSES.map((c) => {
                        const selected = answer?.errorCause === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={(e) => {
                              e.stopPropagation();
                              onLogErrorCause(c.id);
                            }}
                            className={`min-h-[32px] rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              selected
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
      </motion.article>
    );
  }
);

QuestionCard.displayName = "QuestionCard";
