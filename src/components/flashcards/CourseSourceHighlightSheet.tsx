// src/components/flashcards/CourseSourceHighlightSheet.tsx
// Panneau fallback "Voir dans le cours" (Desktop : tiroir latéral droit / Mobile : bottom sheet 64dvh -> 92dvh).
// Utilisé uniquement quand aucun PDF canonique converti n'existe pour le cours :
// charge le texte intégral, localise le passage exact, le surligne et défile automatiquement jusqu'au bloc.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Loader2, LocateFixed, Maximize2, Minimize2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { loadFullLibraryCourseContent } from "@/lib/flashcards/libraryAdapter";
import { parseCourseDocument, type CourseDocumentPage } from "@/lib/courseDocumentFormatter";
import { contentWords, normalizeForKey } from "@/lib/flashcards/text";
import type { RemFlashcardV3 } from "@/lib/flashcards/types";

interface CourseSourceHighlightSheetProps {
  open: boolean;
  card: RemFlashcardV3 | null;
  onClose: () => void;
}

interface MatchLocation {
  pageIdx: number;
  blockIdx: number;
  itemIdx?: number;
  score: number;
}

/** Trouve le bloc (paragraphe / puce / encadré) du cours correspondant le mieux à la flashcard */
function findBestMatchInPages(
  pages: CourseDocumentPage[],
  sourceQuote: string,
  fallbackText: string
): MatchLocation | null {
  const quoteNorm = normalizeForKey(sourceQuote || "");
  const probeText = quoteNorm.length >= 16 ? sourceQuote : `${sourceQuote} ${fallbackText}`;
  const probeTokens = Array.from(new Set(contentWords(probeText)));
  if (probeTokens.length === 0 && quoteNorm.length < 8) return null;

  const anchorSlice = quoteNorm.slice(0, 44);
  let best: MatchLocation | null = null;

  const scoreCandidate = (rawText: string): number => {
    const norm = normalizeForKey(rawText);
    if (!norm) return 0;
    if (anchorSlice.length >= 16 && norm.includes(anchorSlice)) return 2.0;
    const candTokens = new Set(contentWords(rawText));
    if (candTokens.size === 0 || probeTokens.length === 0) return 0;
    let hits = 0;
    for (const tok of probeTokens) {
      if (candTokens.has(tok)) hits++;
    }
    return hits / Math.max(1, Math.min(probeTokens.length, 12));
  };

  pages.forEach((page, pageIdx) => {
    page.blocks.forEach((block, blockIdx) => {
      if (block.kind === "list" && block.items) {
        block.items.forEach((item, itemIdx) => {
          const s = scoreCandidate(item);
          if (s >= 0.35 && (!best || s > best.score)) {
            best = { pageIdx, blockIdx, itemIdx, score: s };
          }
        });
      } else if (block.text) {
        const s = scoreCandidate(block.text);
        if (s >= 0.35 && (!best || s > best.score)) {
          best = { pageIdx, blockIdx, score: s };
        }
      }
    });
  });

  return best;
}

/** Surligne la phrase ou les termes clés correspondants dans le bloc ciblé */
function renderHighlightedBlock(text: string, sourceQuote: string): React.ReactNode {
  const cleanQuote = (sourceQuote || "").trim();
  if (cleanQuote.length >= 16) {
    const idx = text.toLowerCase().indexOf(cleanQuote.slice(0, 32).toLowerCase());
    if (idx >= 0) {
      const end = Math.min(text.length, idx + cleanQuote.length);
      return (
        <>
          {text.slice(0, idx)}
          <mark className="rounded bg-primary/20 px-1 py-0.5 font-medium text-foreground">
            {text.slice(idx, end)}
          </mark>
          {text.slice(end)}
        </>
      );
    }
  }
  return <mark className="rounded bg-primary/15 px-1 py-0.5 text-foreground">{text}</mark>;
}

export const CourseSourceHighlightSheet: React.FC<CourseSourceHighlightSheetProps> = ({
  open,
  card,
  onClose,
}) => {
  const [courseText, setCourseText] = useState<string>("");
  const [loadedCourseId, setLoadedCourseId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const highlightRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open || !card) return;
    if (loadedCourseId === card.courseId && courseText.length > 0) return;

    let cancelled = false;
    setLoading(true);
    loadFullLibraryCourseContent(card.courseId)
      .then((content) => {
        if (!cancelled) {
          setCourseText(content || "");
          setLoadedCourseId(card.courseId);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, card, loadedCourseId, courseText.length]);

  const parsedDoc = useMemo(() => parseCourseDocument(courseText), [courseText]);

  const matchLoc = useMemo(() => {
    if (!card || parsedDoc.pages.length === 0) return null;
    return findBestMatchInPages(
      parsedDoc.pages,
      card.anchor.sourceQuote || "",
      card.content.backSummary || ""
    );
  }, [card, parsedDoc.pages]);

  const scrollToHighlight = () => {
    highlightRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  useEffect(() => {
    if (!open || loading || !matchLoc) return;
    const raf = requestAnimationFrame(() => {
      highlightRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => cancelAnimationFrame(raf);
  }, [open, loading, matchLoc, card?.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  if (!open || !card) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Fermer le panneau cours"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] lg:hidden"
      />
      <aside
        role="dialog"
        aria-modal="true"
        data-mobile-sheet="true"
        aria-label="Extrait surligné dans le cours original"
        className={cn(
          "fixed z-50 flex flex-col border-border bg-card/95 backdrop-blur-xl shadow-2xl transition-transform duration-200 ease-out",
          "inset-x-0 bottom-0 rounded-t-[24px] border-t pb-[env(safe-area-inset-bottom,0px)] lg:pb-0",
          mobileExpanded ? "h-[92dvh]" : "h-[64dvh]",
          "lg:inset-y-0 lg:left-auto lg:right-0 lg:h-dvh lg:w-[460px] lg:rounded-none lg:border-t-0 lg:border-l"
        )}
      >
      {/* En-tête sobre */}
      <div className="flex items-center justify-between gap-2 border-b border-border/80 px-4 py-3 shrink-0">
        <div className="flex min-w-0 items-center gap-2">
          <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-foreground">{card.lessonTitle}</p>
            <p className="truncate font-mono text-[10.5px] text-muted-foreground">
              {card.anchor.sectionTitle}
              {matchLoc ? ` · ${parsedDoc.pages[matchLoc.pageIdx]?.label || ""}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {matchLoc && (
            <button
              type="button"
              onClick={scrollToHighlight}
              aria-label="Recentrer sur le passage surligné"
              title="Recentrer sur le passage surligné"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            aria-label={mobileExpanded ? "Réduire" : "Agrandir"}
            title={mobileExpanded ? "Réduire" : "Agrandir"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
          >
            {mobileExpanded ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau cours"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Extrait exact épinglé en tête */}
      {card.anchor.sourceQuote && (
        <div className="border-b border-primary/20 bg-primary/5 px-4 py-2.5 text-xs shrink-0 space-y-0.5">
          <span className="text-[11px] font-semibold text-primary block">Passage ciblé</span>
          <p className="italic leading-relaxed text-foreground/90">
            « {card.anchor.sourceQuote} »
          </p>
        </div>
      )}

      {/* Corps du cours structuré avec surlignage automatique */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 space-y-5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            <span>Ouverture du support original…</span>
          </div>
        ) : parsedDoc.pages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            Le texte intégral de ce cours n&apos;est pas enregistré localement. L&apos;extrait
            source ci-dessus reste disponible.
          </div>
        ) : (
          parsedDoc.pages.map((page, pIdx) => (
            <section
              key={page.index}
              className="space-y-2.5 rounded-xl border border-border/60 bg-background/60 p-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-1.5">
                <span className="font-mono text-[10.5px] font-semibold text-primary">
                  {page.label}
                </span>
                {page.title && (
                  <span className="truncate text-[11px] font-medium text-muted-foreground">
                    {page.title}
                  </span>
                )}
              </div>

              {page.title && (
                <h4 className="font-display text-sm font-semibold text-foreground">{page.title}</h4>
              )}

              <div className="space-y-2.5 text-[13px] leading-[1.68] text-foreground/85">
                {page.blocks.map((block, bIdx) => {
                  const isBlockMatch =
                    matchLoc &&
                    matchLoc.pageIdx === pIdx &&
                    matchLoc.blockIdx === bIdx &&
                    matchLoc.itemIdx === undefined;

                  if (block.kind === "heading" && block.text) {
                    return (
                      <h5 key={bIdx} className="pt-1 font-semibold text-foreground">
                        {block.text}
                      </h5>
                    );
                  }
                  if (block.kind === "subheading" && block.text) {
                    return (
                      <h6 key={bIdx} className="font-medium text-foreground/95">
                        {block.text}
                      </h6>
                    );
                  }
                  if (block.kind === "list" && block.items) {
                    return (
                      <ul key={bIdx} className="list-disc space-y-1.5 pl-4 marker:text-primary/70">
                        {block.items.map((item, iIdx) => {
                          const isItemMatch =
                            matchLoc &&
                            matchLoc.pageIdx === pIdx &&
                            matchLoc.blockIdx === bIdx &&
                            matchLoc.itemIdx === iIdx;
                          return (
                            <li
                              key={iIdx}
                              ref={isItemMatch ? (el) => { highlightRef.current = el; } : undefined}
                              className={cn(
                                "rounded-lg px-2 py-1 transition-colors",
                                isItemMatch && "ring-1 ring-primary/30 bg-primary/10"
                              )}
                            >
                              {isItemMatch
                                ? renderHighlightedBlock(item, card.anchor.sourceQuote)
                                : item}
                            </li>
                          );
                        })}
                      </ul>
                    );
                  }

                  if (!block.text) return null;
                  return (
                    <div
                      key={bIdx}
                      ref={isBlockMatch ? (el) => { highlightRef.current = el; } : undefined}
                      className={cn(
                        "rounded-lg transition-colors",
                        isBlockMatch && "ring-1 ring-primary/30 bg-primary/10 px-2.5 py-2"
                      )}
                    >
                      <p>
                        {isBlockMatch
                          ? renderHighlightedBlock(block.text, card.anchor.sourceQuote)
                          : block.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
      </aside>
    </>
  );
};
