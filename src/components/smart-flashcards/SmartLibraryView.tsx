import React, { useMemo, useState } from "react";
import { Play, Trash2, Plus, X, Clock, ListTree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExpandableSearch } from "@/components/ui/ExpandableSearch";
import type { SmartDeck } from "@/lib/smart-flashcards/types";

interface SmartLibraryViewProps {
  decks: SmartDeck[];
  isLoading: boolean;
  dueCountByDeckId: Record<string, number>;
  onOpenDeckDetail: (deck: SmartDeck) => void;
  onStartDeck: (deck: SmartDeck, spacedMode?: boolean) => void;
  onDeleteDeck: (deckId: string) => Promise<void>;
  onGoToBuilder: () => void;
}

export const SmartLibraryView: React.FC<SmartLibraryViewProps> = ({
  decks,
  isLoading,
  dueCountByDeckId,
  onOpenDeckDetail,
  onStartDeck,
  onDeleteDeck,
  onGoToBuilder,
}) => {
  const [query, setQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredDecks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return decks;
    return decks.filter(
      (d) =>
        d.title.toLowerCase().includes(q) || d.subjectTag.toLowerCase().includes(q)
    );
  }, [decks, query]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[1, 2].map((n) => (
          <div
            key={n}
            className="h-36 rounded-2xl border border-border bg-secondary/40 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (decks.length === 0) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            Aucun paquet Smart Flashcards enregistré
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            Importez un cours ou convertissez l&apos;un de vos résumés Rem en session interactive
            pilotée par FSRS-6.
          </p>
        </div>
        <Button
          type="button"
          onClick={onGoToBuilder}
          className="h-10 rounded-xl px-5 text-xs font-semibold gap-1.5"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Créer mon premier paquet</span>
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {filteredDecks.length} paquet{filteredDecks.length > 1 ? "s" : ""}
        </span>
        <ExpandableSearch
          value={query}
          onChange={setQuery}
          placeholder="Filtrer vos paquets…"
          ariaLabel="Rechercher un paquet Smart Flashcards"
        />
      </div>

      {filteredDecks.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
          Aucun paquet ne correspond à votre recherche.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDecks.map((deck) => {
            const dueCount = dueCountByDeckId[deck.id] ?? 0;
            const totalSections = deck.sections?.length ?? 0;
            const generatedSections =
              totalSections > 0
                ? deck.sections.filter(
                    (s) => s.status !== "locked" || deck.cards.some((c) => c.sectionId === s.id)
                  ).length
                : 0;
            return (
              <article
                key={deck.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 hover:border-foreground/25 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenDeckDetail(deck)}
                      className="min-w-0 flex-1 text-left space-y-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <h3 className="text-sm sm:text-base font-semibold text-foreground hover:text-primary transition-colors leading-snug line-clamp-2">
                        {deck.title}
                      </h3>
                      <span className="inline-block rounded-md bg-secondary px-2 py-0.5 font-mono text-[10.5px] font-medium text-muted-foreground">
                        {deck.subjectTag}
                      </span>
                    </button>

                    {confirmDeleteId === deck.id ? (
                      <div className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2 py-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteDeck(deck.id);
                            setConfirmDeleteId(null);
                          }}
                          className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline"
                        >
                          Supprimer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          aria-label="Annuler la suppression"
                          className="text-muted-foreground"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(deck.id)}
                        aria-label={`Supprimer ${deck.title}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-destructive transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-muted-foreground tabular-nums">
                    <span>{deck.cards.length} cartes</span>
                    {totalSections > 0 && (
                      <span>
                        {generatedSections}/{totalSections} sections
                      </span>
                    )}
                    <span>Maîtrise {deck.averageMastery}%</span>
                    {dueCount > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-primary">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>{dueCount} dues</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-border/60">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onOpenDeckDetail(deck)}
                    className="h-9 flex-1 rounded-xl text-xs font-semibold gap-1.5"
                  >
                    <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ouvrir le paquet</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onStartDeck(deck, false)}
                    className="h-9 rounded-xl text-xs font-medium gap-1"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Réviser</span>
                  </Button>
                  {dueCount > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onStartDeck(deck, true)}
                      className="h-9 rounded-xl text-xs font-medium"
                    >
                      FSRS ({dueCount})
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
