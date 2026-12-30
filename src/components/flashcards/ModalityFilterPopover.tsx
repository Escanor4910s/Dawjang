// src/components/flashcards/ModalityFilterPopover.tsx
// Popover discret de choix des 10 modalités (zéro sélecteur de difficulté : rigueur inhérente + FSRS-6).

import React from "react";
import { Check, SlidersHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type SelectableModality =
  | "classic_rem"
  | "cloze_type"
  | "versus_match"
  | "causal_chain"
  | "micro_case"
  | "token_builder"
  | "triage_binary"
  | "match_pairs"
  | "spot_the_error"
  | "clue_ladder";

export const ALL_SELECTABLE_MODALITIES: SelectableModality[] = [
  "match_pairs",
  "spot_the_error",
  "clue_ladder",
  "cloze_type",
  "versus_match",
  "causal_chain",
  "micro_case",
  "token_builder",
  "triage_binary",
  "classic_rem",
];

const MODALITY_ITEMS: Array<{ id: SelectableModality; label: string; desc: string }> = [
  {
    id: "match_pairs",
    label: "Connexion Éclair",
    desc: "Appariement rapide 4×4 (notions ↔ seuils / mécanismes)",
  },
  {
    id: "spot_the_error",
    label: "Chasse à l'Erreur",
    desc: "Démasquer l'unique segment piège dans une règle",
  },
  {
    id: "clue_ladder",
    label: "Déduction 3 Indices",
    desc: "Deviner la notion du plus subtil au plus évident",
  },
  {
    id: "cloze_type",
    label: "Trous progressifs",
    desc: "Saisie active qui s'intensifie avec FSRS-6",
  },
  { id: "versus_match", label: "Duel A vs B", desc: "Différentiels et oppositions fines" },
  {
    id: "causal_chain",
    label: "Chaîne causale",
    desc: "Maillon manquant d'un mécanisme ou protocole",
  },
  { id: "micro_case", label: "Micro-vignette", desc: "Situation d'application & décision" },
  { id: "token_builder", label: "Jetons", desc: "Assemblage d'étapes ou tri d'intrus" },
  { id: "triage_binary", label: "Décision rapide", desc: "Trancher une assertion critique" },
  { id: "classic_rem", label: "Recto / Verso Rem", desc: "Concepts, listes aérées & séquences" },
];

interface ModalityFilterPopoverProps {
  enabled: SelectableModality[];
  onChange: (next: SelectableModality[]) => void;
}

export const ModalityFilterPopover: React.FC<ModalityFilterPopoverProps> = ({
  enabled,
  onChange,
}) => {
  const toggle = (id: SelectableModality) => {
    if (enabled.includes(id)) {
      if (enabled.length <= 1) return; // Garde toujours au moins 1 format actif
      onChange(enabled.filter((m) => m !== id));
    } else {
      onChange([...enabled, id]);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span className="tabular-nums">
            Formats ({enabled.length}/{MODALITY_ITEMS.length})
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-h-[70vh] overflow-y-auto overscroll-contain rounded-2xl p-2 space-y-1">
        <p className="px-2 py-1 text-[11px] font-semibold text-muted-foreground">
          Modalités autorisées pour ce lot
        </p>
        {MODALITY_ITEMS.map((item) => {
          const active = enabled.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggle(item.id)}
              className={cn(
                "flex w-full items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "bg-primary/10 text-foreground"
                  : "text-muted-foreground hover:bg-secondary/60"
              )}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold leading-tight">{item.label}</p>
                <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">{item.desc}</p>
              </div>
              <span
                className={cn(
                  "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background"
                )}
              >
                {active && <Check className="h-3 w-3" aria-hidden="true" />}
              </span>
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
};
