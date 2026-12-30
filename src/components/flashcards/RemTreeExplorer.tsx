// src/components/flashcards/RemTreeExplorer.tsx
// Explorateur hiérarchique Rem (Leçon › Section › Cartes) + Date d'examen (Exam Deadline)
// + Gestionnaire des Nœuds personnalisés.

import React, { useState, useMemo } from "react";
import {
  ChevronDown,
  ChevronRight,
  Calendar,
  Play,
  Trash2,
  GitBranch,
  Plus,
  Download,
  X,
  Flame,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { computeScopeStats, type StudySessionMode } from "@/lib/flashcards/sessionBuilder";
import type { RemFlashcardV3 } from "@/lib/flashcards/types";
import { KIND_LABELS } from "./CardRenderers";

interface RemTreeExplorerProps {
  cards: RemFlashcardV3[];
  customNodes: string[];
  onAddNode: (name: string) => void;
  onDeleteNode: (name: string) => Promise<void> | void;
  onDeleteLesson: (lessonTitle: string) => Promise<void> | void;
  onDeleteCard: (card: RemFlashcardV3) => Promise<void> | void;
  onSetExamDeadline: (lessonTitle: string, timestamp: number | null) => Promise<void> | void;
  onStartScopeSession: (scopeCards: RemFlashcardV3[], scopeKey: string, mode: StudySessionMode) => void;
  onExportScopePdf: (scopeCards: RemFlashcardV3[], title: string) => void;
}

interface LessonGroup {
  lessonTitle: string;
  subject: string;
  cards: RemFlashcardV3[];
  examDeadlineAt: number | null;
  sections: Array<{ sectionTitle: string; cards: RemFlashcardV3[] }>;
}

function toDateInputValue(ts: number | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const RemTreeExplorer: React.FC<RemTreeExplorerProps> = ({
  cards,
  customNodes,
  onAddNode,
  onDeleteNode,
  onDeleteLesson,
  onDeleteCard,
  onSetExamDeadline,
  onStartScopeSession,
  onExportScopePdf,
}) => {
  const [subView, setSubView] = useState<"lessons" | "nodes">("lessons");
  const [expandedLessons, setExpandedLessons] = useState<Set<string>>(new Set());
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [deadlinePickerLesson, setDeadlinePickerLesson] = useState<string | null>(null);
  const [confirmDeleteLesson, setConfirmDeleteLesson] = useState<string | null>(null);
  const [confirmDeleteNode, setConfirmDeleteNode] = useState<string | null>(null);
  const [newNodeInput, setNewNodeInput] = useState("");

  const lessonGroups = useMemo<LessonGroup[]>(() => {
    const map = new Map<string, RemFlashcardV3[]>();
    for (const c of cards) {
      const list = map.get(c.lessonTitle) || [];
      list.push(c);
      map.set(c.lessonTitle, list);
    }

    return Array.from(map.entries())
      .map(([lessonTitle, list]) => {
        const secMap = new Map<string, RemFlashcardV3[]>();
        let examDeadlineAt: number | null = null;
        for (const c of list) {
          const secTitle = c.anchor.sectionTitle || lessonTitle;
          const sList = secMap.get(secTitle) || [];
          sList.push(c);
          secMap.set(secTitle, sList);
          if (!examDeadlineAt && c.fsrs.examDeadlineAt) {
            examDeadlineAt = c.fsrs.examDeadlineAt;
          }
        }
        return {
          lessonTitle,
          subject: list[0]?.subject || "Général",
          cards: list,
          examDeadlineAt,
          sections: Array.from(secMap.entries()).map(([sectionTitle, sCards]) => ({
            sectionTitle,
            cards: sCards,
          })),
        };
      })
      .sort((a, b) => b.cards.length - a.cards.length);
  }, [cards]);

  const nodeGroups = useMemo(() => {
    const names = new Set<string>(customNodes);
    for (const c of cards) names.add(c.nodeName);
    return Array.from(names).map((nodeName) => ({
      nodeName,
      cards: cards.filter((c) => c.nodeName.trim().toLowerCase() === nodeName.trim().toLowerCase()),
    }));
  }, [cards, customNodes]);

  const toggleLesson = (title: string) => {
    setExpandedLessons((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleCreateNode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newNodeInput.trim();
    if (!clean) return;
    onAddNode(clean);
    setNewNodeInput("");
  };

  return (
    <div className="space-y-5">
      {/* Commutateur Arbre par Leçon / Nœuds personnalisés */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Organisation de l'arbre Rem"
          className="inline-flex items-center rounded-xl border border-border bg-secondary/60 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === "lessons"}
            onClick={() => setSubView("lessons")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              subView === "lessons"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Arbre par leçon ({lessonGroups.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === "nodes"}
            onClick={() => setSubView("nodes")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              subView === "nodes"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Nœuds ({nodeGroups.length})
          </button>
        </div>

        {subView === "nodes" && (
          <form onSubmit={handleCreateNode} className="flex items-center gap-2">
            <Input
              value={newNodeInput}
              onChange={(e) => setNewNodeInput(e.target.value)}
              placeholder="Nouveau nœud (ex. UE 3)…"
              className="h-9 w-48 rounded-xl text-xs"
            />
            <Button type="submit" size="sm" className="h-9 rounded-xl text-xs gap-1">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Créer</span>
            </Button>
          </form>
        )}
      </div>

      {subView === "lessons" ? (
        lessonGroups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-foreground">
              Aucune leçon dans votre arbre Rem
            </p>
            <p className="text-xs text-muted-foreground">
              Ouvrez l&apos;onglet Créer pour compiler une synthèse ou générer vos premières cartes.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {lessonGroups.map((group) => {
              const stats = computeScopeStats(group.cards);
              const isOpen = expandedLessons.has(group.lessonTitle);
              const daysLeft = group.examDeadlineAt
                ? Math.ceil((group.examDeadlineAt - Date.now()) / 86_400_000)
                : null;

              return (
                <article
                  key={group.lessonTitle}
                  className="overflow-hidden rounded-2xl border border-border/80 bg-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-4">
                    <button
                      type="button"
                      onClick={() => toggleLesson(group.lessonTitle)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-sm sm:text-[15px] font-semibold text-foreground truncate">
                            {group.lessonTitle}
                          </h3>
                          <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {group.subject}
                          </span>
                          {daysLeft !== null && daysLeft >= 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                              <Calendar className="h-3 w-3" aria-hidden="true" />
                              <span>J-{daysLeft}</span>
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted-foreground tabular-nums">
                          <span>{stats.total} cartes</span>
                          <span>{group.sections.length} section{group.sections.length > 1 ? "s" : ""}</span>
                          {stats.due > 0 && (
                            <span className="font-semibold text-primary">{stats.due} dues</span>
                          )}
                          <span>{stats.mastered} maîtrisées</span>
                        </div>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setDeadlinePickerLesson((prev) =>
                            prev === group.lessonTitle ? null : group.lessonTitle
                          )
                        }
                        aria-label="Définir une date d'examen (Exam Deadline)"
                        title="Date d'examen (Exam Deadline)"
                        className="h-8 w-8 rounded-lg"
                      >
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onExportScopePdf(group.cards, group.lessonTitle)}
                        aria-label="Exporter cette leçon en PDF"
                        title="Exporter en PDF"
                        className="h-8 w-8 rounded-lg"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          onStartScopeSession(
                            group.cards,
                            `lesson:${group.lessonTitle}`,
                            "exam_cram"
                          )
                        }
                        title="Mode Pré-Examen (haute criticité)"
                        className="h-8 rounded-xl px-2.5 text-xs gap-1"
                      >
                        <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        <span className="hidden sm:inline">Pré-examen</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          onStartScopeSession(group.cards, `lesson:${group.lessonTitle}`, "srs")
                        }
                        className="h-8 rounded-xl px-3 text-xs font-semibold gap-1.5"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Réviser</span>
                      </Button>
                      {confirmDeleteLesson === group.lessonTitle ? (
                        <div className="flex items-center gap-1 rounded-lg border border-destructive/40 bg-destructive/10 px-2 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteLesson(group.lessonTitle);
                              setConfirmDeleteLesson(null);
                            }}
                            className="text-[11px] font-semibold text-destructive hover:underline"
                          >
                            Confirmer
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLesson(null)}
                            aria-label="Annuler"
                            className="text-muted-foreground"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setConfirmDeleteLesson(group.lessonTitle)}
                          aria-label="Supprimer cette leçon"
                          className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Sélecteur Exam Deadline */}
                  {deadlinePickerLesson === group.lessonTitle && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-secondary/35 px-5 py-3 text-xs">
                      <span className="text-muted-foreground">
                        Date d&apos;examen (plafonne automatiquement les intervalles FSRS-6) :
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          id={`rem-tree-deadline-${group.lessonTitle}`}
                          name="examDeadline"
                          aria-label={`Date d'examen pour ${group.lessonTitle}`}
                          type="date"
                          defaultValue={toDateInputValue(group.examDeadlineAt)}
                          onChange={(e) => {
                            const val = e.target.value;
                            const ts = val ? new Date(`${val}T08:00:00`).getTime() : null;
                            void onSetExamDeadline(group.lessonTitle, ts);
                            setDeadlinePickerLesson(null);
                          }}
                          className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground"
                        />
                        {group.examDeadlineAt && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              void onSetExamDeadline(group.lessonTitle, null);
                              setDeadlinePickerLesson(null);
                            }}
                            className="h-8 rounded-lg text-xs"
                          >
                            Retirer
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Sections et Cartes */}
                  {isOpen && (
                    <div className="divide-y divide-border/60 border-t border-border/60 bg-background/40">
                      {group.sections.map((sec) => {
                        const secKey = `${group.lessonTitle}::${sec.sectionTitle}`;
                        const secOpen = expandedSections.has(secKey);
                        return (
                          <div key={secKey}>
                            <div className="flex items-center justify-between gap-2 px-5 py-2.5">
                              <button
                                type="button"
                                onClick={() => toggleSection(secKey)}
                                className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-medium text-foreground"
                              >
                                {secOpen ? (
                                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                )}
                                <span className="truncate">{sec.sectionTitle}</span>
                                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                  ({sec.cards.length})
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onStartScopeSession(sec.cards, `sec:${secKey}`, "srs")
                                }
                                className="text-[11px] font-semibold text-primary hover:underline underline-offset-4"
                              >
                                Réviser la section
                              </button>
                            </div>

                            {secOpen && (
                              <ul className="space-y-1.5 px-6 pb-3 pt-1">
                                {sec.cards.map((c) => (
                                  <li
                                    key={c.id}
                                    className="flex items-start justify-between gap-3 rounded-xl border border-border/60 bg-card px-3.5 py-2.5 text-xs"
                                  >
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <div className="flex items-center gap-2">
                                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                          {KIND_LABELS[c.kind]}
                                        </span>
                                        <span className="font-medium text-foreground truncate">
                                          {c.content.front}
                                        </span>
                                      </div>
                                      <p className="text-muted-foreground line-clamp-1">
                                        {c.content.backSummary}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => void onDeleteCard(c)}
                                      aria-label="Supprimer cette carte"
                                      className="mt-0.5 text-muted-foreground hover:text-destructive"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : (
        /* Vue Nœuds personnalisés */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {nodeGroups.map((ng) => {
            const st = computeScopeStats(ng.cards);
            return (
              <article
                key={ng.nodeName}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border/80 bg-card p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <GitBranch className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <h3 className="font-display text-sm font-semibold text-foreground truncate">
                        {ng.nodeName}
                      </h3>
                    </div>
                    {confirmDeleteNode === ng.nodeName ? (
                      <div className="flex items-center gap-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteNode(ng.nodeName);
                            setConfirmDeleteNode(null);
                          }}
                          className="font-semibold text-destructive hover:underline"
                        >
                          Suppr.
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteNode(null)}
                          aria-label="Annuler"
                        >
                          <X className="h-3 w-3 text-muted-foreground" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteNode(ng.nodeName)}
                        aria-label={`Supprimer le nœud ${ng.nodeName}`}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground tabular-nums">
                    <span>{st.total} cartes</span>
                    {st.due > 0 && <span className="text-primary font-semibold">{st.due} dues</span>}
                    <span>{st.mastered} maîtrisées</span>
                  </div>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={ng.cards.length > 0 ? "default" : "outline"}
                  disabled={ng.cards.length === 0}
                  onClick={() => onStartScopeSession(ng.cards, `node:${ng.nodeName}`, "srs")}
                  className="h-8 w-full rounded-xl text-xs font-semibold gap-1.5"
                >
                  <Play className="h-3 w-3" aria-hidden="true" />
                  <span>{ng.cards.length > 0 ? "Réviser ce nœud" : "Vide"}</span>
                </Button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
