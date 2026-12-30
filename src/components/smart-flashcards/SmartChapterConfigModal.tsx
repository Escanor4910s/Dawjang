// src/components/smart-flashcards/SmartChapterConfigModal.tsx
// Configurateur natif d'une session Smart Flashcards sur un Grand Chapitre :
//   - Nombre exact (4 / 8 / 12 / 16)
//   - Formats Smart (8 modalités natives)
//   - Mode de session (Polymorphe vs FSRS-6), Essais par carte (1 / 2 / 3), Boucle de maîtrise
// Le Moteur de Renouveau Perpétuel tourne silencieusement en arrière-plan.

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Loader2, Play, X } from "lucide-react";
import type { SmartDeckSection } from "@/lib/smart-flashcards/courseOutline";
import {
  selectTargetUnitsForNextSession,
  type ChapterCoverageState,
} from "@/lib/smart-flashcards/chapterCoverageEngine";
import {
  ALL_SMART_MODALITIES,
  DEFAULT_SMART_CONFIG,
  MODALITY_METADATA,
  type SmartCard,
  type SmartCardProgress,
  type SmartFlashcardConfig,
  type SmartLearningEngineMode,
  type SmartQuestionModality,
} from "@/lib/smart-flashcards/types";

export interface SmartChapterGenerationPayload {
  count: 4 | 8 | 12;
  enabledModalities: SmartQuestionModality[];
  engineMode: SmartLearningEngineMode;
  maxMovesPerCard: 1 | 2 | 3;
  masteryLoop: boolean;
}

interface SmartChapterConfigModalProps {
  chapter: SmartDeckSection;
  coverage: ChapterCoverageState;
  chapterCards: SmartCard[];
  progressMap: Record<string, SmartCardProgress>;
  nextSessionNumber: number;
  currentConfig: SmartFlashcardConfig;
  isFreePlan: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (payload: SmartChapterGenerationPayload) => void;
}

const COUNT_CHOICES = [4, 8, 12] as const;

export const SmartChapterConfigModal: React.FC<SmartChapterConfigModalProps> = ({
  chapter,
  coverage,
  chapterCards,
  progressMap,
  nextSessionNumber,
  currentConfig,
  isFreePlan,
  isSubmitting,
  onClose,
  onConfirm,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const initialCount: 4 | 8 | 12 =
    currentConfig.cardsPerCycle === 4 || currentConfig.cardsPerCycle === 12
      ? isFreePlan && currentConfig.cardsPerCycle > 8
        ? 8
        : currentConfig.cardsPerCycle
      : 8;

  const [count, setCount] = useState<4 | 8 | 12>(initialCount);
  const [enabledModalities, setEnabledModalities] = useState<SmartQuestionModality[]>(
    currentConfig.enabledModalities.length > 0
      ? currentConfig.enabledModalities
      : DEFAULT_SMART_CONFIG.enabledModalities
  );
  const [engineMode, setEngineMode] = useState<SmartLearningEngineMode>(
    currentConfig.engineMode
  );
  const [maxMovesPerCard, setMaxMovesPerCard] = useState<1 | 2 | 3>(
    currentConfig.maxMovesPerCard
  );
  const [masteryLoop, setMasteryLoop] = useState<boolean>(currentConfig.masteryLoop);

  // Projection dynamique en temps réel selon le nombre choisi (4 / 8 / 12 / 16)
  const coverageProjection = useMemo(
    () =>
      selectTargetUnitsForNextSession({
        coverage,
        chapterCards,
        progressMap,
        requestedCount: count,
      }),
    [coverage, chapterCards, progressMap, count]
  );

  const targetUnitIdSet = useMemo(
    () => new Set(coverageProjection.targetUnits.map((u) => u.id)),
    [coverageProjection.targetUnits]
  );

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialogEl = dialogRef.current;
    const focusSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    if (dialogEl) {
      const firstFocusable = dialogEl.querySelector<HTMLElement>(focusSelector);
      (firstFocusable ?? dialogEl).focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !dialogRef.current) return;
    const focusables = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const toggleModality = (id: SmartQuestionModality) => {
    setEnabledModalities((prev) => {
      const exists = prev.includes(id);
      if (exists && prev.length <= 1) return prev; // Au moins 1 format actif
      return exists ? prev.filter((m) => m !== id) : [...prev, id];
    });
  };

  const allSelected = enabledModalities.length === ALL_SMART_MODALITIES.length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto overscroll-contain rounded-2xl bg-card border border-border p-5 sm:p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95 duration-150 focus:outline-none"
      >
        {/* En-tête */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
          <div className="min-w-0 space-y-0.5">
            <h3
              id={titleId}
              className="text-base font-semibold text-foreground leading-snug"
            >
              {chapter.title}
            </h3>
            <p className="text-[11px] font-mono text-primary tabular-nums">
              Session #{nextSessionNumber} ·{" "}
              {coverage.totalUnits === 0
                ? "Inédite"
                : coverageProjection.mode === "coverage_sweep"
                ? "Nouveaux blocs"
                : "Approfondissement"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:p-1.5 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Micro-barre de projection de couverture (réagit au clic sur 4 / 8 / 12 / 16) */}
        {coverage.totalUnits > 0 && (
          <div className="rounded-xl bg-background border border-border/80 px-3.5 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="text-muted-foreground truncate">
                {coverageProjection.mode === "coverage_sweep" ? (
                  <>
                    Cible{" "}
                    <strong className="font-medium text-foreground">
                      {coverageProjection.targetUnits.length} bloc
                      {coverageProjection.targetUnits.length > 1 ? "s" : ""} non couvert
                      {coverageProjection.targetUnits.length > 1 ? "s" : ""}
                    </strong>
                    {coverageProjection.willCompleteChapter
                      ? " · Complète le chapitre"
                      : ""}
                  </>
                ) : (
                  <>
                    Chapitre couvert à 100 % ·{" "}
                    <strong className="font-medium text-foreground">
                      {coverageProjection.targetUnits.length} bloc
                      {coverageProjection.targetUnits.length > 1 ? "s" : ""} fragile
                      {coverageProjection.targetUnits.length > 1 ? "s" : ""}
                    </strong>
                  </>
                )}
              </span>

              <span className="font-mono text-[11px] text-foreground shrink-0">
                {coverage.coveragePct}% → {coverageProjection.projectedCoveragePct}%
              </span>
            </div>

            {coverage.totalUnits <= 16 ? (
              <div
                role="img"
                aria-label={`Couverture actuelle ${coverage.coveragePct} %, projetée ${coverageProjection.projectedCoveragePct} % (${coverage.coveredCount}/${coverage.totalUnits} blocs)`}
                className="grid gap-1"
                style={{
                  gridTemplateColumns: `repeat(${coverage.totalUnits}, minmax(0, 1fr))`,
                }}
              >
                {coverage.units.map((u) => {
                  const alreadyCovered = (coverage.cardCountByUnitId[u.id] || 0) > 0;
                  const targetedNow = targetUnitIdSet.has(u.id);

                  return (
                    <span
                      key={u.id}
                      title={`${u.label} · ${
                        alreadyCovered
                          ? targetedNow
                            ? "Approfondi dans cette session"
                            : "Déjà couvert"
                          : targetedNow
                          ? "Couvert par cette session"
                          : "Reste à couvrir"
                      }`}
                      className={`h-1.5 rounded-full transition-colors duration-150 ${
                        alreadyCovered && !targetedNow
                          ? coverage.isFullyCovered
                            ? "bg-emerald-500"
                            : "bg-foreground/65"
                          : targetedNow
                          ? "bg-primary"
                          : "bg-secondary"
                      }`}
                    />
                  );
                })}
              </div>
            ) : (
              <div
                role="img"
                aria-label={`Couverture actuelle ${coverage.coveragePct} %, projetée ${coverageProjection.projectedCoveragePct} %`}
                className="relative h-1.5 w-full rounded-full bg-secondary overflow-hidden"
              >
                <div
                  className="absolute inset-y-0 left-0 bg-primary/50 transition-[width] duration-150"
                  style={{ width: `${coverageProjection.projectedCoveragePct}%` }}
                />
                <div
                  className={`absolute inset-y-0 left-0 transition-[width] duration-150 ${
                    coverage.isFullyCovered ? "bg-emerald-500" : "bg-foreground/75"
                  }`}
                  style={{ width: `${coverage.coveragePct}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* 1. Nombre de Smart Flashcards : 4 / 8 / 12 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Nombre de Smart Flashcards
            </span>
            {isFreePlan && (
              <span className="text-[11px] text-muted-foreground">
                Essai gratuit : max 8
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {COUNT_CHOICES.map((n) => {
              const disabled = isFreePlan && n > 8;
              const active = count === n;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={active}
                  disabled={disabled || isSubmitting}
                  onClick={() => setCount(n)}
                  className={`h-11 rounded-xl border text-sm font-mono font-semibold tabular-nums transition-colors disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-foreground hover:border-foreground/30"
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Formats de Smart Flashcards (les 8 modalités propres aux Smart Flashcards) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              Formats de la session ({enabledModalities.length}/8)
            </span>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() =>
                setEnabledModalities(
                  allSelected
                    ? DEFAULT_SMART_CONFIG.enabledModalities
                    : [...ALL_SMART_MODALITIES]
                )
              }
              className="rounded text-[11px] font-medium text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {allSelected ? "4 par défaut" : "Tout sélectionner"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {MODALITY_METADATA.map((mod) => {
              const active = enabledModalities.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  aria-pressed={active}
                  disabled={isSubmitting}
                  onClick={() => toggleModality(mod.id)}
                  className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:border-foreground/25"
                  }`}
                >
                  <span className="text-xs font-medium truncate">{mod.label}</span>
                  {active && (
                    <Check className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Moteur & Essais par carte */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Mode de session
            </span>
            <div className="grid grid-cols-2 gap-1.5 h-11">
              {[
                { id: "fluid" as const, label: "Polymorphe" },
                { id: "spaced_repetition" as const, label: "FSRS-6" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={engineMode === m.id}
                  disabled={isSubmitting}
                  onClick={() => setEngineMode(m.id)}
                  className={`rounded-xl border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    engineMode === m.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Essais par carte
            </span>
            <div className="grid grid-cols-3 gap-1.5 h-11">
              {([1, 2, 3] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={maxMovesPerCard === m}
                  disabled={isSubmitting}
                  onClick={() => setMaxMovesPerCard(m)}
                  className={`rounded-xl border text-xs font-mono font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    maxMovesPerCard === m
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Boucle de maîtrise */}
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-background border border-border">
          <div className="min-w-0">
            <p className="text-xs font-medium text-foreground">Boucle de maîtrise</p>
            <p className="text-[11px] text-muted-foreground">
              Réinjecte les cartes ratées en fin de session sous un autre format.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={masteryLoop}
            aria-label="Activer la boucle de maîtrise"
            disabled={isSubmitting}
            onClick={() => setMasteryLoop((v) => !v)}
            className={`w-10 h-5 rounded-full p-0.5 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              masteryLoop ? "bg-primary" : "bg-secondary"
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-background shadow-sm transition-transform ${
                masteryLoop ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-border text-xs font-medium text-foreground hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isSubmitting ? "Fermer" : "Annuler"}
          </button>
          <button
            type="button"
            disabled={isSubmitting || enabledModalities.length === 0}
            onClick={() =>
              onConfirm({
                count,
                enabledModalities,
                engineMode,
                maxMovesPerCard,
                masteryLoop,
              })
            }
            className="inline-flex min-h-[44px] items-center gap-1.5 px-5 py-2 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground text-xs font-semibold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Lancement…</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span className="tabular-nums">Générer {count} cartes</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
