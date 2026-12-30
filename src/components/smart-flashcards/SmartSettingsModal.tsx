import React, { useEffect, useState } from "react";
import { X, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  MODALITY_METADATA,
  type SmartFlashcardConfig,
  type SmartQuestionModality,
} from "@/lib/smart-flashcards/types";

interface SmartSettingsModalProps {
  isOpen: boolean;
  config: SmartFlashcardConfig;
  inArena: boolean;
  isFreePlan?: boolean;
  onClose: () => void;
  onApply: (next: SmartFlashcardConfig, restartArena: boolean) => void;
}

export const SmartSettingsModal: React.FC<SmartSettingsModalProps> = ({
  isOpen,
  config,
  inArena,
  isFreePlan = false,
  onClose,
  onApply,
}) => {
  const [draft, setDraft] = useState<SmartFlashcardConfig>(config);

  useEffect(() => {
    if (isOpen) setDraft(config);
  }, [isOpen, config]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleModality = (mod: SmartQuestionModality) => {
    setDraft((prev) => {
      const exists = prev.enabledModalities.includes(mod);
      if (exists && prev.enabledModalities.length <= 1) return prev;
      return {
        ...prev,
        enabledModalities: exists
          ? prev.enabledModalities.filter((m) => m !== mod)
          : [...prev.enabledModalities, mod],
      };
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-mobile-sheet="true"
      aria-label="Paramètres Smart Flashcards"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[24px] rounded-b-none sm:rounded-2xl border border-border bg-card shadow-lg pb-[env(safe-area-inset-bottom,0px)] sm:pb-0"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">Paramètres de session</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les paramètres"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Moteur & Tri */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="smart-settings-engine" className="text-xs font-medium text-muted-foreground">Moteur</label>
              <select
                id="smart-settings-engine"
                name="engineMode"
                value={draft.engineMode}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    engineMode: e.target.value as SmartFlashcardConfig["engineMode"],
                  }))
                }
                className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs text-foreground"
              >
                <option value="fluid">Cycle fluide adaptatif</option>
                <option value="spaced_repetition">Répétition espacée FSRS-6</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="smart-settings-sort" className="text-xs font-medium text-muted-foreground">Ordre des cartes</label>
              <select
                id="smart-settings-sort"
                name="sortBy"
                value={draft.sortBy}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    sortBy: e.target.value as SmartFlashcardConfig["sortBy"],
                  }))
                }
                className="h-9 w-full rounded-xl border border-border bg-background px-3 text-xs text-foreground"
              >
                <option value="chronological_course">Progression du cours</option>
                <option value="due_first">Échéance FSRS-6 prioritaire</option>
                <option value="weakest_first">Points fragiles d&apos;abord</option>
                <option value="random">Aléatoire</option>
              </select>
            </div>
          </div>

          {/* Cartes par cycle & Essais */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Cartes par cycle</p>
              <div className="grid grid-cols-3 gap-1.5">
                {([4, 8, 12] as const).map((n) => {
                  const lockedByPlan = isFreePlan && n > 8;
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={lockedByPlan}
                      aria-pressed={draft.cardsPerCycle === n}
                      onClick={() => setDraft((d) => ({ ...d, cardsPerCycle: n }))}
                      title={
                        lockedByPlan ? "Disponible à partir du plan Taoïste" : `${n} cartes`
                      }
                      className={cn(
                        "h-11 rounded-xl border text-xs font-mono font-semibold tabular-nums transition-colors disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        draft.cardsPerCycle === n
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Essais / carte</p>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 3] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={draft.maxMovesPerCard === m}
                    onClick={() => setDraft((p) => ({ ...p, maxMovesPerCard: m }))}
                    className={cn(
                      "h-11 rounded-xl border font-mono text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      draft.maxMovesPerCard === m
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {inArena && (
            <p className="text-[11px] text-muted-foreground">
              Les modifications s&apos;appliquent en direct au reste de la session sans perdre
              votre progression.
            </p>
          )}

          {/* Options cognitives */}
          <div className="space-y-2">
            {(
              [
                {
                  key: "masteryLoop" as const,
                  label: "Boucle de maîtrise (Mastery Loop)",
                  desc: "Réinjecte les cartes ratées en fin de session sous un autre format.",
                },
                {
                  key: "fuzzyTolerance" as const,
                  label: "Tolérance orthographique intelligente",
                  desc: "Accepte accents, articles et 1 faute de frappe mineure (chiffres stricts).",
                },
                {
                  key: "difficultyEscalation" as const,
                  label: "Escalade progressive de difficulté",
                  desc: "Fait évoluer l'angle des questions au fil des cycles réussis.",
                },
                {
                  key: "swapQuestionAnswer" as const,
                  label: "Inverser Recto / Verso",
                  desc: "Affiche la réponse en premier en mode Lire & Comprendre.",
                },
                {
                  key: "soundEffects" as const,
                  label: "Retours sonores discrets",
                  desc: "Signaux acoustiques doux lors de la validation.",
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="switch"
                aria-checked={draft[opt.key]}
                onClick={() => setDraft((p) => ({ ...p, [opt.key]: !p[opt.key] }))}
                className="flex w-full items-start justify-between gap-3 rounded-xl border border-border bg-background px-3.5 py-2.5 text-left hover:border-foreground/25 transition-colors"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-foreground">{opt.label}</div>
                  <div className="text-[11px] text-muted-foreground">{opt.desc}</div>
                </div>
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                    draft[opt.key]
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card"
                  )}
                >
                  {draft[opt.key] && <Check className="h-3 w-3" aria-hidden="true" />}
                </span>
              </button>
            ))}
          </div>

          {/* Choix des 8 modalités */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">
              Modalités actives ({draft.enabledModalities.length}/8)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MODALITY_METADATA.map((mod) => {
                const active = draft.enabledModalities.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => toggleModality(mod.id)}
                    className={cn(
                      "min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors",
                      active
                        ? "border-primary/50 bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-medium">
                      <span>{mod.label}</span>
                      {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-9 rounded-xl text-xs"
          >
            Annuler
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onApply(draft, inArena);
              onClose();
            }}
            className="h-9 rounded-xl px-4 text-xs font-semibold"
          >
            Appliquer
          </Button>
        </div>
      </div>
    </div>
  );
};
