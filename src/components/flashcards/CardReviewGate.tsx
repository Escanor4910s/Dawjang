// src/components/flashcards/CardReviewGate.tsx
// Sas de validation post-génération : contrôle qualité, sélection fine et édition rapide
// avant l'écriture dans la banque IndexedDB + Supabase.

import React, { useState, useMemo } from "react";
import {
  Check,
  Edit3,
  ShieldCheck,
  X,
  Play,
  AlertTriangle,
  Save,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { RemFlashcardV3 } from "@/lib/flashcards/types";
import { KIND_LABELS, RemBreadcrumb } from "./CardRenderers";

export interface ReviewGateMeta {
  sourceLabel: string;
  rejectedCount?: number;
  quotaRemainingDay?: number;
}

interface CardReviewGateProps {
  cards: RemFlashcardV3[];
  meta?: ReviewGateMeta;
  onConfirm: (selectedCards: RemFlashcardV3[], startStudyImmediately: boolean) => Promise<void> | void;
  onCancel: () => void;
}

export const CardReviewGate: React.FC<CardReviewGateProps> = ({
  cards: initialCards,
  meta,
  onConfirm,
  onCancel,
}) => {
  const [draftCards, setDraftCards] = useState<RemFlashcardV3[]>(initialCards);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(initialCards.map((c) => c.id))
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFront, setEditFront] = useState("");
  const [editBack, setEditBack] = useState("");
  const [editTrap, setEditTrap] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedCards = useMemo(
    () => draftCards.filter((c) => selectedIds.has(c.id)),
    [draftCards, selectedIds]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === draftCards.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(draftCards.map((c) => c.id)));
    }
  };

  const startEdit = (card: RemFlashcardV3) => {
    setEditingId(card.id);
    setEditFront(card.content.front);
    setEditBack(card.content.backSummary);
    setEditTrap(card.content.examTrap || "");
  };

  const commitEdit = () => {
    if (!editingId || !editFront.trim() || !editBack.trim()) return;
    setDraftCards((prev) =>
      prev.map((c) =>
        c.id === editingId
          ? {
              ...c,
              content: {
                ...c.content,
                front: editFront.trim(),
                backSummary: editBack.trim(),
                examTrap: editTrap.trim() || undefined,
              },
            }
          : c
      )
    );
    setEditingId(null);
  };

  const handleConfirm = async (startStudy: boolean) => {
    if (selectedCards.length === 0 || saving) return;
    setSaving(true);
    try {
      await onConfirm(selectedCards, startStudy);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mx-auto max-w-4xl space-y-5 pb-16">
      {/* En-tête du Sas de validation */}
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card p-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sas de validation</span>
            </span>
            {meta?.sourceLabel && (
              <span className="rounded-lg bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
                {meta.sourceLabel}
              </span>
            )}
          </div>
          <h2 className="font-display text-lg font-semibold text-foreground">
            {draftCards.length} carte{draftCards.length > 1 ? "s" : ""} prête
            {draftCards.length > 1 ? "s" : ""} à rejoindre votre banque
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {selectedCards.length} sélectionnée{selectedCards.length > 1 ? "s" : ""}
            </span>
            {typeof meta?.rejectedCount === "number" && meta.rejectedCount > 0 && (
              <span className="tabular-nums">
                {meta.rejectedCount} écartée{meta.rejectedCount > 1 ? "s" : ""} par le contrôle
                qualité
              </span>
            )}
            {typeof meta?.quotaRemainingDay === "number" && (
              <span className="tabular-nums">
                Reste aujourd&apos;hui : {meta.quotaRemainingDay} unités
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={toggleAll}
            className="h-9 rounded-xl text-xs"
          >
            {selectedIds.size === draftCards.length ? "Tout désélectionner" : "Tout sélectionner"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            className="h-9 rounded-xl text-xs gap-1.5"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Annuler</span>
          </Button>
        </div>
      </header>

      {/* Liste des cartes candidates */}
      <div className="space-y-3">
        {draftCards.map((card) => {
          const isSelected = selectedIds.has(card.id);
          const isEditing = editingId === card.id;

          return (
            <article
              key={card.id}
              className={cn(
                "rounded-2xl border bg-card p-4 sm:p-5 transition-colors",
                isSelected ? "border-border/80" : "border-border/40 opacity-55"
              )}
            >
              {isEditing ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label htmlFor={`review-gate-front-${card.id}`} className="text-xs font-medium text-muted-foreground">Recto</label>
                    <Textarea
                      id={`review-gate-front-${card.id}`}
                      name="cardFront"
                      value={editFront}
                      onChange={(e) => setEditFront(e.target.value)}
                      rows={2}
                      className="rounded-xl text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`review-gate-back-${card.id}`} className="text-xs font-medium text-muted-foreground">Verso</label>
                    <Textarea
                      id={`review-gate-back-${card.id}`}
                      name="cardBack"
                      value={editBack}
                      onChange={(e) => setEditBack(e.target.value)}
                      rows={2}
                      className="rounded-xl text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`review-gate-trap-${card.id}`} className="text-xs font-medium text-muted-foreground">
                      Piège d&apos;examen (optionnel)
                    </label>
                    <Input
                      id={`review-gate-trap-${card.id}`}
                      name="cardExamTrap"
                      value={editTrap}
                      onChange={(e) => setEditTrap(e.target.value)}
                      className="rounded-xl text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingId(null)}
                      className="rounded-xl text-xs"
                    >
                      Annuler
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={commitEdit}
                      className="rounded-xl text-xs gap-1.5"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Valider</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    aria-label={isSelected ? "Désélectionner la carte" : "Sélectionner la carte"}
                    onClick={() => toggleSelect(card.id)}
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background"
                    )}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <RemBreadcrumb path={card.anchor.remPath} />
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground/80">
                          {KIND_LABELS[card.kind]}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => startEdit(card)}
                          aria-label="Modifier cette carte avant ajout"
                          className="h-7 w-7 rounded-lg"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    <p className="text-sm font-semibold text-foreground leading-snug">
                      {card.content.front}
                    </p>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {card.content.backSummary}
                    </p>

                    {card.content.interactive?.clozeType && (
                      <p className="rounded-lg bg-secondary/45 px-2.5 py-1.5 text-[11.5px] text-foreground/85">
                        <span className="font-medium text-muted-foreground">Trous à saisir : </span>
                        {card.content.interactive.clozeType.blanks
                          .map((b) => b.answer)
                          .join(" · ")}
                      </p>
                    )}

                    {card.content.interactive?.versusMatch && (
                      <p className="rounded-lg bg-secondary/45 px-2.5 py-1.5 text-[11.5px] text-foreground/85">
                        <span className="font-medium text-muted-foreground">Duel : </span>
                        {card.content.interactive.versusMatch.leftLabel} vs{" "}
                        {card.content.interactive.versusMatch.rightLabel} (
                        {card.content.interactive.versusMatch.traits.length} critères)
                      </p>
                    )}

                    {card.content.interactive?.tokenBuilder && (
                      <p className="rounded-lg bg-secondary/45 px-2.5 py-1.5 text-[11.5px] text-foreground/85">
                        <span className="font-medium text-muted-foreground">Jetons : </span>
                        {card.content.interactive.tokenBuilder.correctTokens.join(" · ")}
                        {card.content.interactive.tokenBuilder.distractorTokens.length > 0 &&
                          ` (+${card.content.interactive.tokenBuilder.distractorTokens.length} intrus)`}
                      </p>
                    )}

                    {card.content.interactive?.triageBinary && (
                      <p className="rounded-lg bg-secondary/45 px-2.5 py-1.5 text-[11.5px] text-foreground/85">
                        <span className="font-medium text-muted-foreground">Verdict : </span>
                        {card.content.interactive.triageBinary.isPositive
                          ? card.content.interactive.triageBinary.positiveLabel
                          : card.content.interactive.triageBinary.negativeLabel}
                      </p>
                    )}

                    {card.content.backItems.length > 0 && (
                      <ul className="space-y-1.5 pl-3 text-xs text-muted-foreground">
                        {card.content.backItems.map((it, idx) => (
                          <li key={it.id} className="leading-snug space-y-1">
                            <div>
                              <span className="mr-1.5 font-mono text-[11px] text-primary">
                                {card.kind === "multi_list" ? `${idx + 1}.` : "—"}
                              </span>
                              <span>{it.text}</span>
                            </div>
                            {it.subItems && it.subItems.length > 0 && (
                              <ul className="space-y-0.5 pl-5 text-[11.5px] text-muted-foreground/90">
                                {it.subItems.map((sub, sIdx) => (
                                  <li key={`${it.id}-sub-${sIdx}`}>• {sub}</li>
                                ))}
                              </ul>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {card.content.examTrap && (
                      <p className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11.5px] text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{card.content.examTrap}</span>
                      </p>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Barre d'action finale */}
      <footer className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/95 p-4 shadow-md backdrop-blur-sm">
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {selectedCards.length} carte{selectedCards.length > 1 ? "s" : ""} retenue
          {selectedCards.length > 1 ? "s" : ""}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={selectedCards.length === 0 || saving}
            onClick={() => void handleConfirm(false)}
            className="h-9 rounded-xl text-xs font-semibold"
          >
            Ajouter à ma banque
          </Button>
          <Button
            type="button"
            disabled={selectedCards.length === 0 || saving}
            onClick={() => void handleConfirm(true)}
            className="h-9 rounded-xl text-xs font-semibold gap-1.5"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ajouter et réviser</span>
          </Button>
        </div>
      </footer>
    </section>
  );
};
