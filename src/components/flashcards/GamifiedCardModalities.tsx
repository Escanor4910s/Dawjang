// src/components/flashcards/GamifiedCardModalities.tsx
// 3 formats ludiques haute rétention (Anti-AI Slop, Tailwind v3.4.17 strict) :
//   1. MatchPairsPlayer   : Connexion Éclair 4×4 (appariement tactile & rapide)
//   2. SpotTheErrorPlayer : Chasse à l'Erreur (cliquer l'unique segment piège)
//   3. ClueLadderPlayer   : Déduction en 3 Indices (« Qui suis-je ? » progressif)

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lightbulb,
  Link2,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { playDragonSound } from "@/lib/dragonAudio";
import type { InherentRigorProfile } from "@/lib/flashcards/adaptiveRigor";
import type {
  ClueLadderPayload,
  MatchPairsPayload,
  SpotTheErrorPayload,
} from "@/lib/flashcards/types";
import { isFuzzyMatch, type InteractiveOutcome } from "./InteractiveCardModalities";

function normKey(raw: string): string {
  return (raw || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w/%.,+-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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

// ============================================================================
// 1. CONNEXION ÉCLAIR (match_pairs) — Appariement rapide 4×4
// ============================================================================
export const MatchPairsPlayer: React.FC<{
  payload: MatchPairsPayload;
  locked: boolean;
  onComplete: (outcome: InteractiveOutcome) => void;
}> = ({ payload, locked, onComplete }) => {
  const leftItems = useMemo(
    () => payload.pairs.map((p) => ({ id: p.id, text: p.left })),
    [payload.pairs]
  );

  // Ordre mélangé déterministe sur la colonne droite (jamais aligné 1-à-1 avec la gauche)
  const rightItems = useMemo(() => {
    const base = payload.pairs.map((p) => ({ id: p.id, text: p.right }));
    const sorted = [...base].sort((a, b) =>
      normKey(a.text)
        .split("")
        .reverse()
        .join("")
        .localeCompare(normKey(b.text).split("").reverse().join(""))
    );
    if (sorted.length > 1 && sorted.every((item, idx) => item.id === base[idx].id)) {
      const [first, ...rest] = sorted;
      return [...rest, first];
    }
    return sorted;
  }, [payload.pairs]);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [wrongFlash, setWrongFlash] = useState<{ left: string; right: string } | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setSelectedLeft(null);
    setMatchedIds(new Set());
    setWrongFlash(null);
    setMistakes(0);
    setDone(false);
  }, [payload]);

  const isLocked = locked || done;

  const handleRightClick = (rightId: string) => {
    if (isLocked || matchedIds.has(rightId) || !selectedLeft) return;

    if (selectedLeft === rightId) {
      const nextMatched = new Set(matchedIds).add(rightId);
      setMatchedIds(nextMatched);
      setSelectedLeft(null);
      playDragonSound("tap");

      if (nextMatched.size === payload.pairs.length) {
        setDone(true);
        const scoreRatio = Math.max(0.35, 1 - mistakes / Math.max(2, payload.pairs.length));
        onComplete({
          allCorrect: mistakes === 0,
          scoreRatio,
          suggestedRating: mistakes === 0 ? 4 : mistakes === 1 ? 3 : 2,
        });
      }
    } else {
      const errPair = { left: selectedLeft, right: rightId };
      setWrongFlash(errPair);
      setMistakes((m) => m + 1);
      setSelectedLeft(null);
      playDragonSound("skeptical");
      window.setTimeout(() => setWrongFlash(null), 420);
    }
  };

  return (
    <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary tabular-nums">
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Connexion Éclair · {isLocked ? payload.pairs.length : matchedIds.size}/
            {payload.pairs.length}
          </span>
        </span>
        {mistakes > 0 && (
          <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
            {mistakes} essai{mistakes > 1 ? "s" : ""} manqué{mistakes > 1 ? "s" : ""}
          </span>
        )}
      </div>

      {payload.instruction && (
        <p className="text-sm font-medium text-foreground/90">{payload.instruction}</p>
      )}

      {isLocked && !done ? (
        <ul className="space-y-2">
          {payload.pairs.map((pair) => (
            <li
              key={pair.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-[13px] text-foreground"
            >
              <span className="font-semibold">{pair.left}</span>
              <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                → {pair.right}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Colonne gauche */}
          <div className="space-y-2">
            {leftItems.map((item) => {
              const isMatched = matchedIds.has(item.id);
              const isSelected = selectedLeft === item.id;
              const isWrong = wrongFlash?.left === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isMatched || isLocked}
                  onClick={() => setSelectedLeft(isSelected ? null : item.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[13px] font-medium leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isMatched
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : isWrong
                      ? "border-destructive bg-destructive/15 text-destructive"
                      : isSelected
                      ? "border-primary bg-primary/15 text-foreground ring-1 ring-primary/40"
                      : "border-border/80 bg-background hover:border-foreground/30 text-foreground"
                  )}
                >
                  <span>{item.text}</span>
                  {isMatched && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {/* Colonne droite */}
          <div className="space-y-2">
            {rightItems.map((item) => {
              const isMatched = matchedIds.has(item.id);
              const isWrong = wrongFlash?.right === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isMatched || isLocked}
                  onClick={() => handleRightClick(item.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[13px] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isMatched
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium"
                      : isWrong
                      ? "border-destructive bg-destructive/15 text-destructive"
                      : selectedLeft
                      ? "border-primary/40 bg-card hover:border-primary hover:bg-primary/10 text-foreground"
                      : "border-border/80 bg-secondary/20 text-foreground/85"
                  )}
                >
                  <span>{item.text}</span>
                  {isMatched && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!isLocked && (
        <p className="text-[11px] text-muted-foreground">
          {selectedLeft
            ? "Cliquez la correspondance exacte dans la colonne de droite."
            : "Sélectionnez un élément à gauche puis son binôme à droite."}
        </p>
      )}
    </div>
  );
};

// ============================================================================
// 2. CHASSE À L'ERREUR (spot_the_error) — Démasquer l'unique segment piège
// ============================================================================
export const SpotTheErrorPlayer: React.FC<{
  payload: SpotTheErrorPayload;
  locked: boolean;
  onComplete: (outcome: InteractiveOutcome) => void;
}> = ({ payload, locked, onComplete }) => {
  const [pickedId, setPickedId] = useState<string | null>(null);

  useEffect(() => {
    setPickedId(null);
  }, [payload]);

  const isLocked = locked || pickedId !== null;

  const choose = (segId: string) => {
    if (isLocked) return;
    setPickedId(segId);
    const seg = payload.segments.find((s) => s.id === segId);
    const ok = Boolean(seg?.isError);
    onComplete({
      allCorrect: ok,
      scoreRatio: ok ? 1 : 0,
      suggestedRating: ok ? 3 : 1,
    });
  };

  // Raccourcis clavier 1..4 avant résolution (FSRS-6 1..4 ne s'active qu'après isFlipped)
  useEffect(() => {
    if (isLocked) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const idx = ["1", "2", "3", "4"].indexOf(e.key);
      if (idx >= 0 && payload.segments[idx]) {
        e.preventDefault();
        choose(payload.segments[idx].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLocked, payload.segments]);

  return (
    <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Chasse à l&apos;Erreur · Cliquez l&apos;unique segment faux</span>
        </span>
        {payload.contextLabel && (
          <p className="text-xs font-medium text-muted-foreground">{payload.contextLabel}</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2">
        {payload.segments.map((seg, idx) => {
          const isPicked = pickedId === seg.id;
          const isActualError = seg.isError;
          return (
            <button
              key={seg.id}
              type="button"
              disabled={isLocked}
              onClick={() => choose(seg.id)}
              className={cn(
                "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-left text-[14px] leading-relaxed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                !isLocked
                  ? "border-border/80 bg-background hover:border-primary/50 hover:bg-primary/5 text-foreground"
                  : isActualError
                  ? "border-emerald-500/50 bg-emerald-500/15 text-foreground"
                  : isPicked
                  ? "border-destructive/50 bg-destructive/10 text-destructive"
                  : "border-border/50 bg-muted/20 text-muted-foreground opacity-65"
              )}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-[10.5px] font-bold text-primary tabular-nums">
                  {idx + 1}
                </span>
                <div className="space-y-1">
                  <span className={cn(isLocked && isActualError && "line-through opacity-75")}>
                    {seg.text}
                  </span>
                  {isLocked && isActualError && (
                    <span className="block font-semibold text-emerald-700 dark:text-emerald-300">
                      → {payload.correction}
                    </span>
                  )}
                </div>
              </div>
              {isLocked && isActualError && (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5"
                  aria-hidden="true"
                />
              )}
              {isLocked && isPicked && !isActualError && (
                <XCircle className="h-4 w-4 shrink-0 text-destructive mt-0.5" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {isLocked && payload.explanation && (
        <div className="rounded-xl bg-secondary/30 ring-1 ring-border/70 px-4 py-3 text-[13px] leading-relaxed text-foreground">
          {payload.explanation}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. DÉDUCTION EN 3 INDICES (clue_ladder) — « Qui suis-je ? » progressif
// ============================================================================
export const ClueLadderPlayer: React.FC<{
  payload: ClueLadderPayload;
  locked: boolean;
  rigor?: InherentRigorProfile | null;
  onComplete: (outcome: InteractiveOutcome) => void;
}> = ({ payload, locked, rigor, onComplete }) => {
  const hasMultipleChoices = (payload.distractors || []).length >= 1;
  const [unlockedClues, setUnlockedClues] = useState<number>(1);
  const [showChoices, setShowChoices] = useState<boolean>(
    !rigor?.freeRecallFirst && hasMultipleChoices
  );
  const [typed, setTyped] = useState("");
  const [pickedChoice, setPickedChoice] = useState<string | null>(null);
  const [resolved, setResolved] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  useEffect(() => {
    setUnlockedClues(1);
    setShowChoices(!rigor?.freeRecallFirst && hasMultipleChoices);
    setTyped("");
    setPickedChoice(null);
    setResolved(false);
    setIsCorrect(false);
  }, [payload, rigor?.freeRecallFirst, hasMultipleChoices]);

  const isLocked = locked || resolved;
  const visibleClueCount = isLocked ? 3 : unlockedClues;

  const choices = useMemo(() => {
    const raw = Array.from(new Set([payload.answer, ...(payload.distractors || []).slice(0, 3)]));
    return raw
      .map((text) => ({ text, k: normKey(text).split("").reverse().join("") }))
      .sort((a, b) => a.k.localeCompare(b.k))
      .map((item, idx) => ({
        label: (["A", "B", "C", "D"] as const)[idx] || "D",
        text: item.text,
      }));
  }, [payload.answer, payload.distractors]);

  const finish = (ok: boolean) => {
    const clueStep = unlockedClues;
    setResolved(true);
    setIsCorrect(ok);
    setUnlockedClues(3);
    const suggestedRating: 1 | 2 | 3 | 4 = !ok
      ? 1
      : clueStep === 1
      ? 4
      : clueStep === 2
      ? 3
      : 2;
    const scoreRatio = !ok ? 0 : clueStep === 1 ? 1 : clueStep === 2 ? 0.85 : 0.6;
    onComplete({
      allCorrect: ok && clueStep <= 2,
      scoreRatio,
      suggestedRating,
    });
  };

  const handleSubmitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked || !typed.trim()) return;
    finish(isFuzzyMatch(typed, payload.answer, payload.acceptedSynonyms));
  };

  const handlePickChoice = (text: string) => {
    if (isLocked) return;
    setPickedChoice(text);
    finish(text === payload.answer);
  };

  useEffect(() => {
    if (isLocked || !showChoices) return;
    const onKey = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const idx = ["a", "b", "c", "d"].indexOf(e.key.toLowerCase());
      if (idx >= 0 && choices[idx]) {
        e.preventDefault();
        handlePickChoice(choices[idx].text);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isLocked, showChoices, choices]);

  return (
    <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary tabular-nums">
          <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Déduction · Indice {visibleClueCount}/3</span>
        </span>
        {!isLocked && unlockedClues < 3 && (
          <button
            type="button"
            onClick={() => setUnlockedClues((c) => Math.min(3, c + 1))}
            className="rounded-lg border border-border bg-background px-2.5 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Débloquer l&apos;indice {unlockedClues + 1}/3
          </button>
        )}
      </div>

      {/* Escalier d'indices */}
      <div className="space-y-2">
        {payload.clues.slice(0, visibleClueCount).map((clue, idx) => (
          <div
            key={idx}
            className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-secondary/25 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-foreground"
          >
            <span className="mt-0.5 inline-flex h-5 min-w-[22px] shrink-0 items-center justify-center rounded-md bg-primary/15 font-mono text-[10.5px] font-bold text-primary tabular-nums">
              #{idx + 1}
            </span>
            <span>{clue}</span>
          </div>
        ))}
      </div>

      {/* Réponse par saisie libre ou 4 choix intra-cours */}
      {!isLocked && !showChoices ? (
        <form onSubmit={handleSubmitTyped} className="space-y-2">
          <div className="flex items-center gap-2">
            <input
              id="flashcard-gamified-answer"
              name="gamifiedAnswer"
              aria-label="Votre réponse"
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Quelle est la notion ou réponse exacte ?"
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
          {choices.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowChoices(true)}
              className="inline-flex items-center gap-1.5 rounded text-[11.5px] text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Voir les 4 propositions (A–D)</span>
            </button>
          )}
        </form>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {choices.map((opt) => {
            const isTruth = isLocked && opt.text === payload.answer;
            const isWrong = isLocked && pickedChoice === opt.text && !isTruth;
            return (
              <button
                key={opt.label}
                type="button"
                disabled={isLocked}
                onClick={() => handlePickChoice(opt.text)}
                className={cn(
                  "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[13px] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  !isLocked
                    ? "border-border/80 bg-background hover:border-primary/50 hover:bg-primary/5 text-foreground"
                    : isTruth
                    ? "border-emerald-500/50 bg-emerald-500/15 text-foreground font-semibold"
                    : isWrong
                    ? "border-destructive/50 bg-destructive/10 text-destructive"
                    : "border-border/50 bg-muted/20 text-muted-foreground opacity-55"
                )}
              >
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-secondary font-mono text-[10.5px] font-bold text-primary">
                  {opt.label}
                </span>
                <span>{opt.text}</span>
              </button>
            );
          })}
        </div>
      )}

      {isLocked && (
        <div className="rounded-xl bg-primary/5 ring-1 ring-primary/25 px-4 py-3 text-[13px] leading-relaxed text-foreground">
          <span className="text-[11px] font-semibold text-primary block mb-0.5">
            {resolved && isCorrect ? "Exact" : `Réponse : ${payload.answer}`}
          </span>
          {payload.takeaway}
        </div>
      )}
    </div>
  );
};
