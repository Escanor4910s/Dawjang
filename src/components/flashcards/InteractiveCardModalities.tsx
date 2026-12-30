// src/components/flashcards/InteractiveCardModalities.tsx
// 6 mécaniques interactives actives v4 / v5 :
//   1. ClozeTypePlayer    — Saisie à trous à largeur neutre, indice caché (H), effacement progressif FSRS-6
//   2. VersusMatchPlayer  — Duel différentiel A vs B (+ raccourcis clavier A/B/M)
//   3. TokenBuilderPlayer — Assemblage de séquence ou sélection d'éléments valides avec leurres
//   4. TriageBinaryPlayer — Verdict binaire rapide (+ raccourcis clavier A/B)
//   5. CausalChainPlayer  — Chaîne causale à maillon manquant (rappel libre FSRS-6 / A–D)
//   6. MicroCasePlayer    — Micro-vignette décisionnelle (rappel libre FSRS-6 / A–D)

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  HelpCircle,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { normalizeForKey } from "@/lib/flashcards/text";
import type { InherentRigorProfile } from "@/lib/flashcards/adaptiveRigor";
import type {
  CausalChainPayload,
  InteractiveCardPayload,
  MicroCasePayload,
  TokenBuilderPayload,
  TriageBinaryPayload,
  VersusMatchPayload,
} from "@/lib/flashcards/types";

export interface InteractiveOutcome {
  allCorrect: boolean;
  scoreRatio: number;
  suggestedRating?: 1 | 2 | 3 | 4;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function extractNumericTokens(raw: string): string[] {
  return (raw.match(/\d+(?:[.,]\d+)?/g) || []).map((n) => n.replace(",", "."));
}

/**
 * Comparaison tolérante aux accents/fautes de frappe mineures,
 * mais strictement exacte sur les nombres, seuils et dosages.
 */
export function isFuzzyMatch(
  userInput: string,
  expected: string,
  synonyms?: string[]
): boolean {
  const userNorm = normalizeForKey(userInput);
  if (!userNorm) return false;

  const candidates = [expected, ...(synonyms || [])].filter(Boolean);
  for (const cand of candidates) {
    const candNorm = normalizeForKey(cand);
    if (!candNorm) continue;
    if (userNorm === candNorm) return true;

    const candNums = extractNumericTokens(cand);
    if (candNums.length > 0) {
      const userNums = extractNumericTokens(userInput);
      if (
        candNums.length !== userNums.length ||
        candNums.some((n, i) => n !== userNums[i])
      ) {
        continue;
      }
    }

    const maxDist = candNorm.length >= 9 ? 2 : candNorm.length >= 5 ? 1 : 0;
    if (maxDist > 0 && levenshtein(userNorm, candNorm) <= maxDist) {
      return true;
    }
  }
  return false;
}

/** Mélange déterministe (évite les sauts d'ordre au re-render) */
function deterministicShuffle<T>(items: T[], seedText: string): T[] {
  const arr = [...items];
  let seed = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    seed ^= seedText.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(
    el &&
      (el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        el.tagName === "SELECT" ||
        el.isContentEditable)
  );
}

// ── 1. TEXTE À TROUS v5 : LARGEUR NEUTRE + INDICE CACHÉ (H) + EFFACEMENT FSRS-6 ──
export const ClozeTypePlayer: React.FC<{
  payload: NonNullable<InteractiveCardPayload["clozeType"]>;
  locked: boolean;
  rigor?: InherentRigorProfile | null;
  onComplete: (outcome: InteractiveOutcome) => void;
}> = ({ payload, locked, rigor, onComplete }) => {
  const [inputs, setInputs] = useState<Record<number, string>>({});
  const [checked, setChecked] = useState(false);
  const [revealedHints, setRevealedHints] = useState<Set<number>>(new Set());
  const firstInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setInputs({});
    setChecked(false);
    setRevealedHints(new Set());
    const timer = window.setTimeout(() => firstInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [payload]);

  const activeTier: 1 | 2 | 3 = rigor?.clozeTier ?? 1;
  const allowHint = rigor?.allowHint ?? true;

  const maxTierInCard = useMemo(
    () =>
      payload.blanks.reduce<1 | 2 | 3>(
        (max, b) => Math.max(max, b.revealLevel ?? 1) as 1 | 2 | 3,
        1
      ),
    [payload.blanks]
  );

  const activeBlanks = useMemo(() => {
    const filtered = payload.blanks.filter((b) => (b.revealLevel ?? 1) <= activeTier);
    return filtered.length > 0 ? filtered : payload.blanks.slice(0, 1);
  }, [payload.blanks, activeTier]);

  const activeIndexSet = useMemo(() => new Set(activeBlanks.map((b) => b.index)), [activeBlanks]);

  const segments = useMemo(
    () => payload.sentenceWithSlots.split(/(\{\{\d+\}\})/g),
    [payload.sentenceWithSlots]
  );

  const results = useMemo(() => {
    const map: Record<number, boolean> = {};
    for (const b of activeBlanks) {
      map[b.index] = isFuzzyMatch(inputs[b.index] || "", b.answer, b.acceptedSynonyms);
    }
    return map;
  }, [inputs, activeBlanks]);

  const isLocked = locked || checked;
  const hasAnyHint = allowHint && activeBlanks.some((b) => Boolean(b.hint));
  const revealNextHint = () => {
    const next = activeBlanks.find((b) => b.hint && !revealedHints.has(b.index));
    if (!next) return;
    setRevealedHints((prev) => new Set(prev).add(next.index));
  };

  useEffect(() => {
    if (isLocked || !hasAnyHint) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === "h") {
        e.preventDefault();
        revealNextHint();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLocked, hasAnyHint, revealedHints, activeBlanks]);

  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    setChecked(true);
    const correctCount = activeBlanks.filter((b) => results[b.index]).length;
    const total = Math.max(1, activeBlanks.length);
    onComplete({
      allCorrect: correctCount === activeBlanks.length,
      scoreRatio: correctCount / total,
    });
  };

  let firstSlotAssigned = false;

  return (
    <form onSubmit={handleValidate} className="space-y-4" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          Complétez {activeBlanks.length > 1 ? `les ${activeBlanks.length} termes` : "le terme manquant"}
        </p>
        {maxTierInCard > 1 && (
          <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
            Palier {Math.min(activeTier, maxTierInCard)}/{maxTierInCard}
          </span>
        )}
      </div>

      <div className="rounded-2xl border border-border/80 bg-secondary/20 p-5 text-[17px] sm:text-[19px] leading-[1.95] text-foreground font-medium">
        {segments.map((seg, idx) => {
          const match = seg.match(/^\{\{(\d+)\}\}$/);
          if (!match) return <React.Fragment key={idx}>{seg}</React.Fragment>;

          const slotIndex = Number(match[1]);
          const blank = payload.blanks.find((b) => b.index === slotIndex);
          if (!blank) return null;

          if (!activeIndexSet.has(slotIndex)) {
            return (
              <span key={idx} className="font-semibold text-foreground/95">
                {blank.answer}
              </span>
            );
          }

          const isFirst = !firstSlotAssigned;
          firstSlotAssigned = true;
          const val = inputs[slotIndex] || "";
          const ok = results[slotIndex];
          const showHint = allowHint && revealedHints.has(slotIndex) && Boolean(blank.hint);

          return (
            <span key={idx} className="inline-flex flex-wrap items-center gap-1.5 mx-1 align-baseline">
              <input
                id={`flashcard-cloze-slot-${slotIndex}`}
                name={`clozeSlot-${slotIndex}`}
                ref={isFirst ? firstInputRef : undefined}
                type="text"
                value={val}
                disabled={isLocked}
                autoComplete="off"
                spellCheck={false}
                aria-label={`Champ à compléter ${slotIndex}`}
                placeholder={showHint ? blank.hint : ""}
                onChange={(e) =>
                  setInputs((prev) => ({ ...prev, [slotIndex]: e.target.value }))
                }
                className={cn(
                  "inline-block w-[138px] sm:w-[164px] rounded-lg border bg-background px-2.5 py-0.5 text-center font-semibold text-[0.9em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  !isLocked
                    ? "border-primary/70 text-foreground focus:border-primary"
                    : ok
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "border-destructive bg-destructive/10 text-destructive line-through"
                )}
              />
              {isLocked && !ok && (
                <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-[0.82em] font-semibold text-emerald-700 dark:text-emerald-300">
                  {blank.answer}
                </span>
              )}
            </span>
          );
        })}
      </div>

      {!isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {hasAnyHint && (
              <button
                type="button"
                onClick={revealNextHint}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Indice (H)</span>
              </button>
            )}
          </div>

          <Button type="submit" size="sm" className="h-9 rounded-xl px-4 text-xs font-semibold gap-1.5">
            <span>Vérifier</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}
    </form>
  );
};

// ── 2. DUEL DIFFÉRENTIEL A vs B (versus_match) ──────────────────────────────
export const VersusMatchPlayer: React.FC<{
  payload: VersusMatchPayload;
  locked: boolean;
  onComplete: (outcome: InteractiveOutcome) => void;
}> = ({ payload, locked, onComplete }) => {
  const [answers, setAnswers] = useState<Record<string, "left" | "right" | "both">>({});
  const [stepIdx, setStepIdx] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    setAnswers({});
    setStepIdx(0);
    setFinished(false);
  }, [payload]);

  const traits = payload.traits || [];
  const isDone = locked || finished;
  const activeTrait = traits[stepIdx];

  const chooseSide = (side: "left" | "right" | "both") => {
    if (isDone || !activeTrait) return;
    const nextAnswers = { ...answers, [activeTrait.id]: side };
    setAnswers(nextAnswers);

    if (stepIdx + 1 < traits.length) {
      setStepIdx((i) => i + 1);
    } else {
      setFinished(true);
      const correctCount = traits.filter((t) => nextAnswers[t.id] === t.correctSide).length;
      onComplete({
        allCorrect: correctCount === traits.length,
        scoreRatio: correctCount / Math.max(1, traits.length),
      });
    }
  };

  useEffect(() => {
    if (isDone || !activeTrait) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "a") {
        e.preventDefault();
        chooseSide("left");
      } else if (k === "b") {
        e.preventDefault();
        chooseSide("right");
      } else if (k === "m" && payload.allowBoth) {
        e.preventDefault();
        chooseSide("both");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const sideLabel = (side: "left" | "right" | "both") =>
    side === "left"
      ? payload.leftLabel
      : side === "right"
      ? payload.rightLabel
      : "Les deux";

  if (!isDone && activeTrait) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Attribuez chaque critère au bon élément</span>
          <span className="font-mono tabular-nums">
            Critère {stepIdx + 1} / {traits.length}
          </span>
        </div>

        <div className="rounded-xl border border-border/80 bg-secondary/30 px-4 py-4 text-center">
          <p className="text-[15px] font-medium leading-relaxed text-foreground">
            {activeTrait.text}
          </p>
        </div>

        <div
          className={cn(
            "grid gap-2.5",
            payload.allowBoth ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"
          )}
        >
          <button
            type="button"
            onClick={() => chooseSide("left")}
            className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-background px-4 py-3 text-left text-sm font-semibold text-foreground transition-colors hover:border-primary hover:bg-primary/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="truncate">{payload.leftLabel}</span>
            <kbd className="shrink-0 rounded bg-secondary px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              A
            </kbd>
          </button>

          {payload.allowBoth && (
            <button
              type="button"
              onClick={() => chooseSide("both")}
              className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-background px-4 py-3 text-left text-sm font-medium text-foreground transition-colors hover:border-primary hover:bg-primary/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>Les deux</span>
              <kbd className="shrink-0 rounded bg-secondary px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                M
              </kbd>
            </button>
          )}

          <button
            type="button"
            onClick={() => chooseSide("right")}
            className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-background px-4 py-3 text-left text-sm font-semibold text-foreground transition-colors hover:border-primary hover:bg-primary/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="truncate">{payload.rightLabel}</span>
            <kbd className="shrink-0 rounded bg-secondary px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              B
            </kbd>
          </button>
        </div>
      </div>
    );
  }

  // Récapitulatif comparatif après résolution
  return (
    <ul className="space-y-2">
      {traits.map((trait) => {
        const chosen = answers[trait.id];
        const ok = chosen === trait.correctSide;
        return (
          <li
            key={trait.id}
            className={cn(
              "rounded-xl border px-3.5 py-2.5 text-sm space-y-1",
              chosen
                ? ok
                  ? "border-emerald-500/45 bg-emerald-500/8"
                  : "border-destructive/45 bg-destructive/8"
                : "border-border/70 bg-secondary/30"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="text-foreground leading-snug">{trait.text}</span>
              <span className="inline-flex items-center gap-1.5 shrink-0 text-xs font-semibold">
                {chosen &&
                  (ok ? (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="h-3.5 w-3.5 text-destructive"
                      aria-hidden="true"
                    />
                  ))}
                <span className="rounded-md bg-background/80 px-2 py-0.5 text-foreground">
                  {sideLabel(trait.correctSide)}
                </span>
              </span>
            </div>
            {trait.why && (
              <p className="text-xs text-muted-foreground leading-relaxed">{trait.why}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
};

// ── 3. CONSTRUCTION PAR JETONS (token_builder) ──────────────────────────────
export const TokenBuilderPlayer: React.FC<{
  payload: TokenBuilderPayload;
  locked: boolean;
  onComplete: (outcome: InteractiveOutcome) => void;
}> = ({ payload, locked, onComplete }) => {
  const pool = useMemo(() => {
    const items = [
      ...(payload.correctTokens || []).map((text, i) => ({
        id: `c-${i}`,
        text,
        isCorrect: true,
      })),
      ...(payload.distractorTokens || []).map((text, i) => ({
        id: `d-${i}`,
        text,
        isCorrect: false,
      })),
    ];
    return deterministicShuffle(items, `${payload.instruction}|${items.map((x) => x.text).join("|")}`);
  }, [payload]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setSelectedIds([]);
    setSubmitted(false);
  }, [payload]);

  const isLocked = locked || submitted;
  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool]);
  const selectedTokens = selectedIds.map((id) => byId.get(id)!).filter(Boolean);
  const availableTokens = pool.filter((p) => !selectedIds.includes(p.id));

  const addToken = (id: string) => {
    if (isLocked || selectedIds.includes(id)) return;
    setSelectedIds((prev) => [...prev, id]);
  };

  const removeToken = (id: string) => {
    if (isLocked) return;
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  };

  const evaluate = () => {
    const expected = payload.correctTokens || [];
    const chosenTexts = selectedTokens.map((t) => t.text);
    let hits = 0;
    if (payload.mode === "ordered") {
      expected.forEach((exp, idx) => {
        if (chosenTexts[idx] === exp) hits += 1;
      });
      const allCorrect = hits === expected.length && chosenTexts.length === expected.length;
      return {
        allCorrect,
        scoreRatio: Math.max(0, hits / Math.max(1, expected.length)),
      };
    }

    const expectedSet = new Set(expected);
    const correctPicked = chosenTexts.filter((t) => expectedSet.has(t)).length;
    const wrongPicked = chosenTexts.filter((t) => !expectedSet.has(t)).length;
    const allCorrect = correctPicked === expected.length && wrongPicked === 0;
    const ratio = Math.max(
      0,
      (correctPicked - wrongPicked * 0.5) / Math.max(1, expected.length)
    );
    return { allCorrect, scoreRatio: ratio };
  };

  const handleValidate = () => {
    if (isLocked || selectedIds.length === 0) return;
    setSubmitted(true);
    onComplete(evaluate());
  };

  return (
    <div className="space-y-4">
      <p className="text-xs font-medium text-muted-foreground">
        {payload.instruction ||
          (payload.mode === "ordered"
            ? "Ordonnez les jetons exacts (attention aux intrus)"
            : "Sélectionnez uniquement les éléments exacts (éliminez les intrus)")}
      </p>

      {/* Zone d'assemblage */}
      <div className="min-h-[3.5rem] rounded-xl border border-dashed border-border bg-secondary/25 p-3">
        {selectedTokens.length === 0 ? (
          <p className="py-1 text-xs text-muted-foreground">
            Cliquez sur les jetons ci-dessous pour construire votre réponse…
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {selectedTokens.map((tok, idx) => {
              const isPosCorrect =
                payload.mode === "ordered"
                  ? payload.correctTokens[idx] === tok.text
                  : tok.isCorrect;

              return (
                <button
                  key={tok.id}
                  type="button"
                  disabled={isLocked}
                  onClick={() => removeToken(tok.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    !isLocked &&
                      "border-primary/50 bg-primary/10 text-foreground hover:bg-primary/15",
                    isLocked &&
                      isPosCorrect &&
                      "border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
                    isLocked &&
                      !isPosCorrect &&
                      "border-destructive/60 bg-destructive/10 text-destructive"
                  )}
                >
                  {payload.mode === "ordered" && (
                    <span className="font-mono text-[10.5px] opacity-75 tabular-nums">
                      {idx + 1}.
                    </span>
                  )}
                  <span>{tok.text}</span>
                  {!isLocked && <X className="h-3 w-3 opacity-60" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Réserve de jetons */}
      {!isLocked && (
        <div className="flex flex-wrap gap-2">
          {availableTokens.map((tok) => (
            <button
              key={tok.id}
              type="button"
              onClick={() => addToken(tok.id)}
              className="rounded-lg border border-border/80 bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {tok.text}
            </button>
          ))}
        </div>
      )}

      {/* Réponse attendue si verrouillé */}
      {isLocked && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/8 px-3.5 py-2.5 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {payload.mode === "ordered" ? "Séquence exacte attendue" : "Éléments exacts attendus"}
            </span>
          </div>
          <ol className="space-y-1 pl-4 text-foreground">
            {payload.correctTokens.map((t, idx) => (
              <li key={`${t}-${idx}`} className={payload.mode === "ordered" ? "list-decimal" : "list-disc"}>
                {t}
              </li>
            ))}
          </ol>
        </div>
      )}

      {!isLocked && (
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={selectedIds.length === 0}
            onClick={() => setSelectedIds([])}
            className="h-8 rounded-lg text-xs gap-1.5 text-muted-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Réinitialiser</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={selectedIds.length === 0}
            onClick={handleValidate}
            className="h-9 rounded-xl px-4 text-xs font-semibold gap-1.5"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Valider l&apos;assemblage</span>
          </Button>
        </div>
      )}
    </div>
  );
};

// ── 4. TRIAGE RAPIDE BINAIRE (triage_binary) ────────────────────────────────
export const TriageBinaryPlayer: React.FC<{
  payload: TriageBinaryPayload;
  locked: boolean;
  onComplete: (outcome: InteractiveOutcome) => void;
}> = ({ payload, locked, onComplete }) => {
  const [choice, setChoice] = useState<boolean | null>(null);

  useEffect(() => {
    setChoice(null);
  }, [payload]);

  const isLocked = locked || choice !== null;

  const choose = (val: boolean) => {
    if (isLocked) return;
    setChoice(val);
    const ok = val === payload.isPositive;
    onComplete({ allCorrect: ok, scoreRatio: ok ? 1 : 0 });
  };

  useEffect(() => {
    if (isLocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "a") {
        e.preventDefault();
        choose(true);
      } else if (k === "b") {
        e.preventDefault();
        choose(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const renderBtnTone = (isPosBtn: boolean) => {
    if (!isLocked) {
      return "border-border/80 bg-background text-foreground hover:border-primary hover:bg-primary/8";
    }
    const isExpected = payload.isPositive === isPosBtn;
    const wasPicked = choice === isPosBtn;
    if (isExpected) {
      return "border-emerald-500/70 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200";
    }
    if (wasPicked && !isExpected) {
      return "border-destructive/70 bg-destructive/10 text-destructive";
    }
    return "border-border/50 bg-secondary/20 text-muted-foreground opacity-65";
  };

  return (
    <div className="space-y-4">
      {payload.statement && (
        <div className="rounded-xl border border-border/75 bg-secondary/25 px-4 py-3.5 text-[15px] leading-relaxed text-foreground">
          {payload.statement}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={isLocked}
          onClick={() => choose(true)}
          className={cn(
            "flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            renderBtnTone(true)
          )}
        >
          <span>{payload.positiveLabel || "Vrai"}</span>
          {!isLocked ? (
            <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              A
            </kbd>
          ) : payload.isPositive ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : choice === true ? (
            <XCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          ) : null}
        </button>

        <button
          type="button"
          disabled={isLocked}
          onClick={() => choose(false)}
          className={cn(
            "flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            renderBtnTone(false)
          )}
        >
          <span>{payload.negativeLabel || "Faux"}</span>
          {!isLocked ? (
            <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
              B
            </kbd>
          ) : !payload.isPositive ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : choice === false ? (
            <XCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          ) : null}
        </button>
      </div>

      {isLocked && payload.justification && (
        <p className="rounded-xl border border-border/70 bg-secondary/30 px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
          {payload.justification}
        </p>
      )}
    </div>
  );
};

// ── 5. CHAÎNE CAUSALE (causal_chain) : MAILLON MANQUANT (LOGIQUE / MÉCANISME) ──
export const CausalChainPlayer: React.FC<{
  frontTitle: string;
  payload: CausalChainPayload;
  locked: boolean;
  rigor?: InherentRigorProfile | null;
  onComplete: (outcome: InteractiveOutcome) => void;
}> = ({ frontTitle, payload, locked, rigor, onComplete }) => {
  const hiddenStep = useMemo(
    () =>
      payload.steps.find((s) => s.isHidden) || payload.steps[Math.min(1, payload.steps.length - 1)],
    [payload.steps]
  );

  const [useFreeRecall, setUseFreeRecall] = useState(Boolean(rigor?.freeRecallFirst));
  const [typed, setTyped] = useState("");
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  useEffect(() => {
    setUseFreeRecall(Boolean(rigor?.freeRecallFirst));
    setTyped("");
    setPickedOption(null);
    setChecked(false);
    setIsCorrect(false);
  }, [payload, rigor?.freeRecallFirst]);

  const isLocked = locked || checked;

  const choices = useMemo(() => {
    const raw = [hiddenStep.label, ...(payload.distractors || []).slice(0, 3)];
    const unique = Array.from(new Set(raw));
    return unique
      .map((text) => ({ text, sortKey: normalizeForKey(text).split("").reverse().join("") }))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map((x, idx) => ({
        label: (["A", "B", "C", "D"] as const)[idx] || "D",
        text: x.text,
      }));
  }, [hiddenStep.label, payload.distractors]);

  const validateTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked || !typed.trim()) return;
    const ok = isFuzzyMatch(typed, hiddenStep.label, payload.acceptedSynonyms);
    setChecked(true);
    setIsCorrect(ok);
    onComplete({ allCorrect: ok, scoreRatio: ok ? 1 : 0 });
  };

  const pickChoice = (text: string) => {
    if (isLocked) return;
    const ok = text === hiddenStep.label;
    setPickedOption(text);
    setChecked(true);
    setIsCorrect(ok);
    onComplete({ allCorrect: ok, scoreRatio: ok ? 1 : 0 });
  };

  useEffect(() => {
    if (isLocked || useFreeRecall) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const idx = ["a", "b", "c", "d"].indexOf(e.key.toLowerCase());
      if (idx >= 0 && choices[idx]) {
        e.preventDefault();
        pickChoice(choices[idx].text);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLocked, useFreeRecall, choices]);

  return (
    <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
      <p className="text-xs font-medium text-muted-foreground">
        Complétez le maillon manquant de la chaîne
        {frontTitle ? ` · ${frontTitle}` : ""}
      </p>

      <div className="flex flex-col sm:flex-row sm:items-stretch gap-2">
        {payload.steps.map((step, idx) => {
          const isTarget = step.id === hiddenStep.id;
          return (
            <React.Fragment key={step.id}>
              {idx > 0 && (
                <div className="flex items-center justify-center shrink-0 text-muted-foreground/60">
                  <ArrowDown className="h-3.5 w-3.5 sm:hidden" aria-hidden="true" />
                  <ArrowRight className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
                </div>
              )}
              <div
                className={cn(
                  "flex-1 rounded-xl border px-3 py-2.5 text-xs leading-relaxed flex flex-col justify-center",
                  isTarget
                    ? isLocked
                      ? isCorrect
                        ? "border-emerald-500/60 bg-emerald-500/15 text-foreground font-semibold"
                        : "border-primary bg-primary/10 text-foreground font-semibold"
                      : "border-dashed border-primary bg-primary/5 text-primary font-semibold text-center"
                    : "border-border/80 bg-secondary/25 text-foreground/90"
                )}
              >
                <span className="font-mono text-[10px] text-muted-foreground mb-0.5 tabular-nums">
                  Étape {idx + 1}
                </span>
                <span>{isTarget && !isLocked ? "Maillon manquant ?" : step.label}</span>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {!isLocked && useFreeRecall ? (
        <form onSubmit={validateTyped} className="space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              id="flashcard-chain-answer"
              name="chainAnswer"
              aria-label="Formulez le maillon manquant"
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Formulez le maillon manquant…"
              autoFocus
              className="h-10 flex-1 rounded-xl border border-border bg-background px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="submit" size="sm" disabled={!typed.trim()} className="h-10 rounded-xl px-4">
              Vérifier
            </Button>
          </div>
          {choices.length >= 2 && (
            <button
              type="button"
              onClick={() => setUseFreeRecall(false)}
              className="rounded text-[11.5px] text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Afficher les propositions du cours
            </button>
          )}
        </form>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {choices.map((opt) => {
            const isTruth = isLocked && opt.text === hiddenStep.label;
            const isWrongPick = isLocked && pickedOption === opt.text && !isTruth;
            return (
              <button
                key={opt.label}
                type="button"
                disabled={isLocked}
                onClick={() => pickChoice(opt.text)}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[13px] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  !isLocked
                    ? "border-border/80 bg-background hover:border-primary/50 hover:bg-primary/5 text-foreground"
                    : isTruth
                    ? "border-emerald-500 bg-emerald-500/15 text-foreground font-medium"
                    : isWrongPick
                    ? "border-destructive bg-destructive/10 text-destructive"
                    : "border-border/50 bg-muted/20 text-muted-foreground opacity-55"
                )}
              >
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-[10.5px] font-bold text-primary">
                  {opt.label}
                </span>
                <span className="flex-1">{opt.text}</span>
              </button>
            );
          })}
        </div>
      )}

      {isLocked && payload.mechanismNote && (
        <div className="rounded-xl border border-border/80 bg-secondary/25 px-4 py-3 text-[13px] leading-relaxed text-foreground">
          <span className="text-[11px] font-semibold text-primary block mb-1">Lien causal</span>
          {payload.mechanismNote}
        </div>
      )}
    </div>
  );
};

// ── 6. MICRO-VIGNETTE DÉCISIONNELLE (micro_case) : APPLICATION CONCRÈTE ─────
export const MicroCasePlayer: React.FC<{
  payload: MicroCasePayload;
  locked: boolean;
  rigor?: InherentRigorProfile | null;
  onComplete: (outcome: InteractiveOutcome) => void;
}> = ({ payload, locked, rigor, onComplete }) => {
  const [showOptions, setShowOptions] = useState(!rigor?.freeRecallFirst);
  const [typed, setTyped] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setShowOptions(!rigor?.freeRecallFirst);
    setTyped("");
    setPickedId(null);
    setChecked(false);
  }, [payload, rigor?.freeRecallFirst]);

  const isLocked = locked || checked;

  const correctOption = useMemo(
    () => payload.options.find((o) => o.isCorrect) || payload.options[0],
    [payload.options]
  );

  const handleSelectOption = (optionId: string) => {
    if (isLocked) return;
    setPickedId(optionId);
    setChecked(true);
    const chosen = payload.options.find((o) => o.id === optionId);
    const ok = Boolean(chosen?.isCorrect);
    onComplete({ allCorrect: ok, scoreRatio: ok ? 1 : 0 });
  };

  const handleSubmitFreeRecall = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked || !typed.trim()) return;
    const ok = isFuzzyMatch(
      typed,
      payload.shortAnswer || correctOption?.text || "",
      payload.acceptedSynonyms
    );
    setShowOptions(true);
    setChecked(true);
    onComplete({ allCorrect: ok, scoreRatio: ok ? 1 : 0 });
  };

  useEffect(() => {
    if (isLocked || !showOptions) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const idx = ["a", "b", "c", "d"].indexOf(e.key.toLowerCase());
      if (idx >= 0 && payload.options[idx]) {
        e.preventDefault();
        handleSelectOption(payload.options[idx].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLocked, showOptions, payload.options]);

  return (
    <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
      <div className="rounded-2xl border border-border/80 bg-secondary/25 px-4 py-3.5 text-[14.5px] leading-relaxed text-foreground">
        {payload.vignette}
      </div>

      <h3 className="font-display text-base sm:text-lg font-semibold leading-snug text-foreground">
        {payload.prompt}
      </h3>

      {!showOptions && !isLocked ? (
        <form onSubmit={handleSubmitFreeRecall} className="space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              id="flashcard-decision-answer"
              name="decisionAnswer"
              aria-label="Votre décision ou réponse directe"
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Votre décision ou réponse directe…"
              autoFocus
              className="h-10 flex-1 rounded-xl border border-border bg-background px-3.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!typed.trim()}
              className="h-10 rounded-xl px-4 gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Valider</span>
            </Button>
          </div>
          <button
            type="button"
            onClick={() => setShowOptions(true)}
            className="inline-flex items-center gap-1.5 rounded text-[11.5px] text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Voir les 4 propositions (A–D)</span>
          </button>
        </form>
      ) : (
        <div className="space-y-2">
          {payload.options.map((opt) => {
            const isPicked = pickedId === opt.id;
            const showTruth = isLocked && opt.isCorrect;
            const showError = isLocked && isPicked && !opt.isCorrect;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={isLocked}
                onClick={() => handleSelectOption(opt.id)}
                className={cn(
                  "flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[13.5px] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  !isLocked
                    ? "border-border/80 bg-background hover:border-primary/50 hover:bg-primary/5 text-foreground"
                    : showTruth
                    ? "border-emerald-500 bg-emerald-500/15 text-foreground font-medium"
                    : showError
                    ? "border-destructive bg-destructive/10 text-destructive"
                    : "border-border/50 bg-muted/20 text-muted-foreground opacity-55"
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={cn(
                      "mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[10.5px] font-bold",
                      showTruth
                        ? "bg-emerald-600 text-white"
                        : showError
                        ? "bg-destructive text-white"
                        : "bg-secondary text-primary"
                    )}
                  >
                    {opt.label}
                  </span>
                  <span>{opt.text}</span>
                </div>
                {showTruth && (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                {showError && (
                  <XCircle className="h-4 w-4 shrink-0 text-destructive mt-0.5" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {isLocked && payload.rationale && (
        <div className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-[13px] leading-relaxed text-foreground">
          <span className="text-[11px] font-semibold text-primary block mb-1">
            Raisonnement attendu
          </span>
          {payload.rationale}
        </div>
      )}
    </div>
  );
};
