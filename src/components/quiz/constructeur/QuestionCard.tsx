import React, { useState } from "react";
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
  Check,
  ChevronDown,
  Lightbulb,
  Lock,
  Quote,
  RotateCcw,
  Stethoscope,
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
  onFocusCard: () => void;
  onJumpToPreviousStep?: () => void;
  onPickOption: (letter: OptionLetter) => void;
  onToggleStrike: (letter: OptionLetter) => void;
  onHoverOptionRef: (letter: OptionLetter | null) => void;
  onRevealHint: () => void;
  onValidate: () => void;
  onRetry: () => void;
  onLogErrorCause: (cause: CognitiveErrorCause) => void;
}

const SIMPLE_ERROR_CAUSES: Array<{ id: CognitiveErrorCause; label: string }> = [
  { id: "notion_inconnue", label: "Notion à revoir" },
  { id: "enonce_mal_lu", label: "Énoncé mal lu" },
  { id: "hesitation_2", label: "Hésitation entre 2" },
];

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
    onFocusCard,
    onJumpToPreviousStep,
    onPickOption,
    onToggleStrike,
    onHoverOptionRef,
    onRevealHint,
    onValidate,
    onRetry,
    onLogErrorCause,
  }) => {
    const [showPivots, setShowPivots] = useState(false);
    const [showVignetteRecap, setShowVignetteRecap] = useState(false);
    const [showCausePicker, setShowCausePicker] = useState(false);
    const [inlinePickHint, setInlinePickHint] = useState(false);

    const validated = Boolean(answer?.validated);
    const pickedLetters = getEffectivePickedLetters(answer);
    const correctLetters = getEffectiveCorrectLetters(q);
    const multiSelect = isMultiSelectArchetype(q);
    const isCensure = q.archetype === "censure";
    const canShowHint =
      !examMode && !isCompetitionLevel && !validated && Boolean(q.clinicalHint);
    const hasPerItemRationales = q.options.some(
      (o) => o.rationale && o.rationale.trim().length > 4
    );

    const handleValidateClick = () => {
      if (pickedLetters.length === 0) {
        setInlinePickHint(true);
        return;
      }
      setInlinePickHint(false);
      onValidate();
    };

    if (isLocked && q.clinicalCase) {
      return (
        <article
          id={`card-${q.id}`}
          data-qcm-card="true"
          className="scroll-mt-20 space-y-3 rounded-xl border border-dashed border-border bg-card p-7 text-center"
        >
          <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            {q.clinicalCase.stepLabel || `Étape ${q.clinicalCase.stepIndex}`} verrouillée
          </p>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
            Validez l'étape {q.clinicalCase.stepIndex - 1} du dossier clinique « {q.clinicalCase.caseTitle} » pour révéler la suite.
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
      <article
        id={`card-${q.id}`}
        data-qcm-card="true"
        onClick={onFocusCard}
        onFocusCapture={onFocusCard}
        className="scroll-mt-20 space-y-5 rounded-xl border border-border bg-card p-5 sm:p-6"
      >
        {/* En-tête sobre de la carte question */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono-metric text-xs font-semibold text-foreground tabular-nums">
              Q{questionIndex + 1}/{totalQuestions}
            </span>
            <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-foreground">
              {getArchetypeLabel(q.archetype)}
            </span>
            {multiSelect && !validated && (
              <span className="text-xs text-muted-foreground">Plusieurs réponses possibles</span>
            )}
            {isCensure && !validated && (
              <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                Cochez l'unique affirmation fausse
              </span>
            )}
          </div>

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
                  : "border-border text-foreground hover:bg-secondary/60"
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hintRevealed ? "Masquer l'indice" : "Indice (I)"}</span>
            </button>
          )}
        </div>

        {/* Dossier clinique (puits teinté sans double bordure imbriquée) */}
        {q.clinicalCase && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Stethoscope className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>{q.clinicalCase.caseTitle}</span>
                </span>
                <span className="font-normal text-muted-foreground">
                  {q.clinicalCase.stepLabel}
                </span>
              </div>
              {q.clinicalCase.stepIndex > 1 && initialVignette && (
                <button
                  type="button"
                  aria-expanded={showVignetteRecap}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowVignetteRecap((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>
                    {showVignetteRecap
                      ? "Masquer la vignette initiale"
                      : "Revoir la vignette initiale"}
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
              <div className="rounded-lg bg-secondary/45 p-4 text-sm leading-relaxed text-foreground">
                {initialVignette}
              </div>
            )}

            {q.clinicalCase.progressiveReveal && (
              <div className="space-y-1 rounded-lg bg-primary/5 p-4">
                <p className="text-xs font-semibold text-primary">
                  Évolution et données complémentaires
                </p>
                <p className="text-sm leading-relaxed text-foreground">
                  {q.clinicalCase.progressiveReveal}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Énoncé principal (mesure 68ch, lisible et aérée) */}
        <h3 className="max-w-[68ch] text-base font-semibold leading-[1.6] text-foreground sm:text-[17px]">
          {renderStemWithPivots(q.stem, q.pivotClues, validated && showPivots)}
        </h3>

        {/* RENDU NATIF 1 : JUMELAGE CAUSAL (phrase clinique continue, acronymes préservés) */}
        {q.jumelageData && (
          <div className="rounded-lg bg-secondary/45 p-4">
            <p className="text-sm leading-[1.65] text-foreground sm:text-[15px]">
              <span>{q.jumelageData.statementOne.trim().replace(/[.!?]+$/, "")} </span>
              <strong className="px-1 font-bold text-primary">
                {q.jumelageData.connector || "PARCE QUE"}
              </strong>
              <span> {formatJumelageSecondClause(q.jumelageData.statementTwo)}</span>
            </p>
          </div>
        )}

        {/* RENDU NATIF 2 : GROUPAGE UCAD */}
        {q.groupageStatements && q.groupageStatements.length > 0 && (
          <div className="space-y-2.5 rounded-lg bg-secondary/45 p-4">
            {q.groupageStatements.map((stmt, sIdx) => (
              <div key={sIdx} className="flex items-start justify-between gap-3 text-sm leading-relaxed">
                <p className="text-foreground">
                  <span className="mr-2 font-mono-metric font-semibold tabular-nums">
                    {stmt.num || sIdx + 1}.
                  </span>
                  {stmt.text}
                </p>
                {validated && !examMode && typeof stmt.isTrue === "boolean" && (
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${
                      stmt.isTrue
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {stmt.isTrue ? "Vraie" : "Fausse"}
                  </span>
                )}
              </div>
            ))}
            <p className="border-t border-border pt-2 text-xs text-muted-foreground">
              Barème UCAD : A = 1, 2, 3 — B = 1, 3 — C = 2, 4 — D = 4 seule — E = Autre choix
            </p>
          </div>
        )}

        {/* RENDU NATIF 3 : ASSOCIATION 2 COLONNES RESPONSIVE */}
        {q.matchingColumns &&
          q.matchingColumns.leftItems.length > 0 &&
          q.matchingColumns.rightItems.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-border">
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border">
                <div className="min-w-0 space-y-2 bg-secondary/35 p-3.5">
                  <p className="text-xs font-semibold text-foreground">
                    {q.matchingColumns.leftColumnTitle}
                  </p>
                  <ul className="space-y-1.5">
                    {q.matchingColumns.leftItems.map((it) => (
                      <li
                        key={it.id}
                        className="flex items-start gap-2 break-words text-sm text-foreground"
                      >
                        <span className="shrink-0 font-mono-metric font-semibold tabular-nums">
                          {it.id}.
                        </span>
                        <span className="min-w-0">{it.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="min-w-0 space-y-2 bg-card p-3.5">
                  <p className="text-xs font-semibold text-foreground">
                    {q.matchingColumns.rightColumnTitle}
                  </p>
                  <ul className="space-y-1.5">
                    {q.matchingColumns.rightItems.map((it) => (
                      <li
                        key={it.id}
                        className="flex items-start gap-2 break-words text-sm text-foreground"
                      >
                        <span className="shrink-0 font-mono-metric font-semibold">{it.id}.</span>
                        <span className="min-w-0">{it.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

        {/* Indice socratique */}
        {hintRevealed && q.clinicalHint && !validated && (
          <div className="flex items-start gap-2.5 rounded-lg bg-amber-500/10 p-3.5 text-xs text-foreground sm:text-sm">
            <Lightbulb
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
            <p className="leading-relaxed">{q.clinicalHint}</p>
          </div>
        )}

        {/* PROPOSITIONS A–E (46px+ tactile, rayure tactile + clic droit, focus instantané) */}
        <div
          className="space-y-2"
          role={multiSelect ? "group" : "radiogroup"}
          aria-label="Propositions de réponse"
        >
          {q.options.map((opt) => {
            const isPicked = pickedLetters.includes(opt.letter);
            const isExpected = correctLetters.includes(opt.letter);
            const isStruck = Boolean(struckMap?.[opt.letter]);

            let rowCls = "border-border bg-card hover:bg-secondary/45";
            let badgeLabel: string | null = null;
            let badgeCls = "";

            if (validated && !examMode) {
              if (isExpected && isPicked) {
                rowCls = "border-emerald-600/60 bg-emerald-500/10";
                badgeLabel = isCensure ? "Fausse (trouvée)" : "Exacte";
                badgeCls = "text-emerald-700 dark:text-emerald-300";
              } else if (isExpected && !isPicked) {
                rowCls = "border-amber-600/60 bg-amber-500/10";
                badgeLabel = isCensure ? "Fausse (attendue)" : "Attendue";
                badgeCls = "text-amber-700 dark:text-amber-300";
              } else if (!isExpected && isPicked) {
                rowCls = "border-rose-600/60 bg-rose-500/10";
                badgeLabel = isCensure ? "Était vraie" : "À tort";
                badgeCls = "text-rose-700 dark:text-rose-300";
              } else {
                rowCls = "border-border bg-card";
                if (isCensure) {
                  badgeLabel = "Vraie";
                  badgeCls = "text-muted-foreground";
                }
              }
            } else if (isPicked) {
              rowCls = "border-primary bg-primary/5";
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
                className={`flex items-stretch rounded-xl border transition-colors duration-150 ${rowCls}`}
              >
                <button
                  type="button"
                  disabled={validated}
                  aria-pressed={isPicked}
                  onClick={(e) => {
                    e.stopPropagation();
                    setInlinePickHint(false);
                    onPickOption(opt.letter);
                  }}
                  className="flex min-h-[46px] flex-1 items-start gap-3 rounded-l-xl px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default"
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono-metric text-xs font-semibold ${
                      validated && !examMode
                        ? isExpected
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : isPicked
                          ? "border-rose-600 bg-rose-600 text-white"
                          : "border-border bg-secondary text-foreground"
                        : isPicked
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-secondary/60 text-foreground"
                    }`}
                  >
                    {opt.letter}
                  </span>

                  <span
                    className={`flex-1 break-words text-sm leading-[1.55] text-foreground ${
                      isStruck && !validated ? "text-muted-foreground line-through" : ""
                    }`}
                  >
                    {opt.text}
                  </span>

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
                    className="flex w-11 shrink-0 items-center justify-center rounded-r-xl border-l border-border/60 text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <Strikethrough className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {inlinePickHint && !validated && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
            Sélectionnez au moins une proposition (A à E) avant de valider.
          </p>
        )}

        {/* Action de la carte (Valider terracotta unifié / Refaire sobre / Indicateur Mode Examen) */}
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
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleValidateClick();
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Valider ma réponse</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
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

        {/* CORRECTION APPLATIE (filet supérieur + puits teinté — fini les 3 cartes imbriquées !) */}
        {validated && !examMode && (
          <div className="space-y-4 border-t border-border pt-5">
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
                  <span className="font-mono-metric text-xs text-muted-foreground tabular-nums">
                    Score EDN : {answer.discordanceScore} / 1 pt
                  </span>
                )}

                {q.r2cUnacceptable && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    <span>Point critique R2C (0 pt si erreur)</span>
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
                  className="text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPivots ? "Masquer les mots-clés" : "Mots-clés pivots"}
                </button>
              )}
            </div>

            <p className="max-w-[68ch] text-sm leading-relaxed text-foreground">
              {q.globalExplanation}
            </p>

            {/* Justifications proposition par proposition */}
            {hasPerItemRationales && (
              <div className="space-y-2 rounded-lg bg-secondary/40 p-4">
                <p className="text-xs font-semibold text-foreground">
                  Analyse proposition par proposition
                </p>
                <ul className="space-y-1.5">
                  {q.options.map((opt) => {
                    if (!opt.rationale || opt.rationale.trim().length <= 4) return null;
                    const isExpected = correctLetters.includes(opt.letter);
                    return (
                      <li
                        key={opt.letter}
                        className="flex items-start gap-2 text-xs leading-relaxed text-foreground sm:text-sm"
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
                        <span>{opt.rationale}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Citation verbatim du cours (blockquote éditorial sans bordure en boîte) */}
            {q.sourceAnchor?.exactQuote && (
              <blockquote className="flex items-start gap-2.5 border-l-2 border-primary/50 pl-3.5 text-xs">
                <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-foreground">
                    Source du cours
                    {q.sourceAnchor.pageOrSlide ? ` (${q.sourceAnchor.pageOrSlide})` : ""}
                  </p>
                  <p className="italic text-muted-foreground">« {q.sourceAnchor.exactQuote} »</p>
                </div>
              </blockquote>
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
          </div>
        )}
      </article>
    );
  }
);

QuestionCard.displayName = "QuestionCard";
