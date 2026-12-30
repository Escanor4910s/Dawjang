// src/components/flashcards/LessonPackLibrary.tsx
// Architecture : Pack Leçon (1 carte par leçon) -> Onglets d'Angles -> Tracks (Chapitres / Objectifs / Lentilles).
// Zéro bruit visuel, actions secondaires regroupées dans un menu trois points (...).

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  FileDown,
  MoreHorizontal,
  Play,
  Plus,
  ShieldAlert,
  Shuffle,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { computeScopeStats } from "@/lib/flashcards/sessionBuilder";
import type { FlashcardOriginMode, RemFlashcardV3 } from "@/lib/flashcards/types";
import type { QuickGenerateTargetContext } from "./QuickGenerateVolumeModal";

export type AngleBucket = "relevance" | "objectives" | "annales" | "qcm_error" | "manual";

export const ANGLE_META: Record<
  AngleBucket,
  { label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }
> = {
  relevance: { label: "Parcours Intégral", shortLabel: "Parcours", icon: Shuffle },
  objectives: { label: "Objectifs du cours", shortLabel: "Objectifs", icon: Target },
  annales: { label: "Pièges & Différentiels", shortLabel: "Pièges", icon: ShieldAlert },
  qcm_error: { label: "Erreurs QCM", shortLabel: "Erreurs QCM", icon: AlertCircle },
  manual: { label: "Cartes guidées", shortLabel: "Manuelles", icon: Edit3 },
};

const ANGLE_ORDER: AngleBucket[] = ["relevance", "objectives", "annales", "qcm_error", "manual"];

export function resolveAngleBucket(originMode: FlashcardOriginMode): AngleBucket {
  if (originMode === "objectives") return "objectives";
  if (originMode === "annales") return "annales";
  if (originMode === "qcm_error") return "qcm_error";
  if (originMode === "manual") return "manual";
  return "relevance";
}

export interface LastActiveTrackInfo {
  angle: AngleBucket;
  lessonTitle: string;
  courseId: string;
  subject: string;
  trackKey: string;
  targetTitle: string;
  failedCardIds: string[];
  updatedAt: number;
}

interface LessonPackData {
  lessonTitle: string;
  courseId: string;
  subject: string;
  allCards: RemFlashcardV3[];
  examDeadlineAt: number | null;
  byAngle: Record<
    AngleBucket,
    {
      cards: RemFlashcardV3[];
      tracks: Array<{
        trackKey: string;
        title: string;
        cards: RemFlashcardV3[];
        failedIds: string[];
      }>;
    }
  >;
  presentAngles: AngleBucket[];
}

interface LessonPackLibraryProps {
  cards: RemFlashcardV3[];
  searchQuery?: string;
  lastActiveTrack: LastActiveTrackInfo | null;
  onStartSessionForCards: (cardsToStudy: RemFlashcardV3[], meta: LastActiveTrackInfo) => void;
  onOpenQuickGenerate: (target: QuickGenerateTargetContext) => void;
  onCreateAngleForLesson: (courseId: string, lessonTitle: string, angle: AngleBucket) => void;
  onDeleteLesson: (lessonTitle: string) => void;
  onDeleteLessonAngle: (lessonTitle: string, angle: AngleBucket) => void;
  onDeleteCard: (card: RemFlashcardV3) => void;
  onSetExamDeadline: (lessonTitle: string, timestampMs: number | null) => void;
  onExportLessonPdf: (lessonTitle: string, lessonCards: RemFlashcardV3[]) => void;
}

export const LessonPackLibrary: React.FC<LessonPackLibraryProps> = React.memo(
  ({
    cards,
    searchQuery = "",
    lastActiveTrack,
    onStartSessionForCards,
    onOpenQuickGenerate,
    onCreateAngleForLesson,
    onDeleteLesson,
    onDeleteLessonAngle,
    onDeleteCard,
    onSetExamDeadline,
    onExportLessonPdf,
  }) => {
    const [openedLessonTitle, setOpenedLessonTitle] = useState<string | null>(null);
    const [activeAngle, setActiveAngle] = useState<AngleBucket>("relevance");
    const [expandedTrackKeys, setExpandedTrackKeys] = useState<Set<string>>(new Set());

    // Regroupe TOUTES les cartes en 1 Pack unique par leçon -> sous-indexé par Angle -> Tracks
    const lessonPacks = useMemo<LessonPackData[]>(() => {
      const map = new Map<
        string,
        {
          lessonTitle: string;
          courseId: string;
          subject: string;
          allCards: RemFlashcardV3[];
          examDeadlineAt: number | null;
          angleTrackMaps: Record<
            AngleBucket,
            Map<string, { trackKey: string; title: string; cards: RemFlashcardV3[]; failedIds: string[] }>
          >;
          angleCards: Record<AngleBucket, RemFlashcardV3[]>;
        }
      >();

      for (const card of cards) {
        if (card.deletedAt) continue;
        let pack = map.get(card.lessonTitle);
        if (!pack) {
          pack = {
            lessonTitle: card.lessonTitle,
            courseId: card.courseId,
            subject: card.subject,
            allCards: [],
            examDeadlineAt: card.fsrs.examDeadlineAt ?? null,
            angleTrackMaps: {
              relevance: new Map(),
              objectives: new Map(),
              annales: new Map(),
              qcm_error: new Map(),
              manual: new Map(),
            },
            angleCards: {
              relevance: [],
              objectives: [],
              annales: [],
              qcm_error: [],
              manual: [],
            },
          };
          map.set(card.lessonTitle, pack);
        }

        pack.allCards.push(card);
        if (!pack.examDeadlineAt && card.fsrs.examDeadlineAt) {
          pack.examDeadlineAt = card.fsrs.examDeadlineAt;
        }

        const bucket = resolveAngleBucket(card.originMode);
        pack.angleCards[bucket].push(card);

        const trackKey = card.anchor.trackKey || card.anchor.sectionId || "general";
        const trackTitle = card.anchor.sectionTitle || card.anchor.remPath[0] || "Général";
        const tMap = pack.angleTrackMaps[bucket];
        let tr = tMap.get(trackKey);
        if (!tr) {
          tr = { trackKey, title: trackTitle, cards: [], failedIds: [] };
          tMap.set(trackKey, tr);
        }
        tr.cards.push(card);
        if (card.fsrs.lapses > 0 || card.fsrs.phase === "relearning") {
          tr.failedIds.push(card.id);
        }
      }

      const out: LessonPackData[] = [];
      for (const p of map.values()) {
        const byAngle = {} as LessonPackData["byAngle"];
        const presentAngles: AngleBucket[] = [];

        for (const a of ANGLE_ORDER) {
          const list = p.angleCards[a];
          if (list.length > 0) presentAngles.push(a);
          byAngle[a] = {
            cards: list,
            tracks: Array.from(p.angleTrackMaps[a].values()).sort((x, y) =>
              x.trackKey.localeCompare(y.trackKey, undefined, { numeric: true })
            ),
          };
        }

        out.push({
          lessonTitle: p.lessonTitle,
          courseId: p.courseId,
          subject: p.subject,
          allCards: p.allCards,
          examDeadlineAt: p.examDeadlineAt,
          byAngle,
          presentAngles,
        });
      }

      return out.sort((a, b) => a.lessonTitle.localeCompare(b.lessonTitle, "fr"));
    }, [cards]);

    const filteredPacks = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return lessonPacks;
      return lessonPacks.filter(
        (p) =>
          p.lessonTitle.toLowerCase().includes(q) ||
          p.subject.toLowerCase().includes(q) ||
          p.allCards.some(
            (c) =>
              c.content.front.toLowerCase().includes(q) ||
              c.content.backSummary.toLowerCase().includes(q)
          )
      );
    }, [lessonPacks, searchQuery]);

    const openedPack = useMemo(
      () => lessonPacks.find((p) => p.lessonTitle === openedLessonTitle) || null,
      [lessonPacks, openedLessonTitle]
    );

    const openLessonPack = (pack: LessonPackData) => {
      setOpenedLessonTitle(pack.lessonTitle);
      setExpandedTrackKeys(new Set());
      if (
        lastActiveTrack &&
        lastActiveTrack.lessonTitle === pack.lessonTitle &&
        pack.presentAngles.includes(lastActiveTrack.angle)
      ) {
        setActiveAngle(lastActiveTrack.angle);
      } else {
        setActiveAngle(pack.presentAngles[0] || "relevance");
      }
    };

    const toggleTrackExpand = (key: string) => {
      setExpandedTrackKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    };

    const canQuickGenerate = (a: AngleBucket): a is "relevance" | "objectives" | "annales" =>
      a === "relevance" || a === "objectives" || a === "annales";

    const resumeCards = useMemo(() => {
      if (!lastActiveTrack) return [];
      return cards.filter(
        (c) =>
          !c.deletedAt &&
          c.lessonTitle === lastActiveTrack.lessonTitle &&
          resolveAngleBucket(c.originMode) === lastActiveTrack.angle &&
          (c.anchor.trackKey === lastActiveTrack.trackKey ||
            c.anchor.sectionId === lastActiveTrack.trackKey)
      );
    }, [cards, lastActiveTrack]);

    // ─────────────────────────────────────────────────────────────────────────
    // NIVEAU 2 & 3 : VUE INTÉRIEURE D'UNE LEÇON (ANGLES -> TRACKS)
    // ─────────────────────────────────────────────────────────────────────────
    if (openedPack) {
      const packStats = computeScopeStats(openedPack.allCards);
      const angleData = openedPack.byAngle[activeAngle];
      const angleStats = computeScopeStats(angleData.cards);
      const deadlineVal = openedPack.examDeadlineAt
        ? new Date(openedPack.examDeadlineAt).toISOString().slice(0, 10)
        : "";

      return (
        <div className="space-y-5">
          {/* En-tête de la leçon sobre */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setOpenedLessonTitle(null)}
                aria-label="Revenir aux leçons"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-background text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <h2 className="truncate font-display text-base font-semibold text-foreground">
                  {openedPack.lessonTitle}
                </h2>
                <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {openedPack.subject} · {packStats.total} cartes · {packStats.due} dues ·{" "}
                  {packStats.mastered} maîtrisées
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  onStartSessionForCards(openedPack.allCards, {
                    angle: activeAngle,
                    lessonTitle: openedPack.lessonTitle,
                    courseId: openedPack.courseId,
                    subject: openedPack.subject,
                    trackKey: "all",
                    targetTitle: "Toute la leçon",
                    failedCardIds: [],
                    updatedAt: Date.now(),
                  })
                }
                className="h-8 rounded-xl px-3 text-xs gap-1.5"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>Réviser la leçon</span>
              </Button>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Options de la leçon"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border/80 bg-background text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 rounded-xl p-1.5">
                  <div className="px-2 py-1.5 space-y-1">
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <CalendarClock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Date d&apos;examen (FSRS-6)
                    </span>
                    <input
                      id="lesson-pack-exam-deadline"
                      name="examDeadline"
                      aria-label="Date d'échéance d'examen"
                      type="date"
                      value={deadlineVal}
                      onChange={(e) =>
                        onSetExamDeadline(
                          openedPack.lessonTitle,
                          e.target.value ? new Date(`${e.target.value}T08:00:00`).getTime() : null
                        )
                      }
                      className="h-8 w-full rounded-lg border border-border bg-background px-2 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => onExportLessonPdf(openedPack.lessonTitle, openedPack.allCards)}
                    className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                  >
                    <FileDown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Exporter la leçon en PDF
                  </DropdownMenuItem>
                  {angleData.cards.length > 0 && (
                    <DropdownMenuItem
                      onClick={() => onDeleteLessonAngle(openedPack.lessonTitle, activeAngle)}
                      className="rounded-lg text-xs cursor-pointer gap-2 py-2 text-destructive focus:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Supprimer l&apos;angle « {ANGLE_META[activeAngle].shortLabel} »
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={() => {
                      onDeleteLesson(openedPack.lessonTitle);
                      setOpenedLessonTitle(null);
                    }}
                    className="rounded-lg text-xs cursor-pointer gap-2 py-2 text-destructive focus:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Supprimer toute la leçon
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Barre d'onglets des Angles Pédagogiques de CETTE leçon */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {ANGLE_ORDER.map((bucket) => {
              const count = openedPack.byAngle[bucket].cards.length;
              if (bucket === "manual" && count === 0) return null;
              const Icon = ANGLE_META[bucket].icon;
              const active = activeAngle === bucket;
              return (
                <button
                  key={bucket}
                  type="button"
                  onClick={() => setActiveAngle(bucket)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : count > 0
                      ? "border-border/80 bg-card text-foreground hover:border-foreground/30"
                      : "border-dashed border-border/70 bg-background/40 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{ANGLE_META[bucket].label}</span>
                  <span className="font-mono text-[10.5px] opacity-80 tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Contenu de l'angle actif : Tracks */}
          {angleData.cards.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center space-y-3">
              <p className="text-xs text-muted-foreground">
                Vous n&apos;avez pas encore généré de flashcards sous l&apos;angle{" "}
                <strong className="text-foreground">{ANGLE_META[activeAngle].label}</strong> pour
                cette leçon.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  onCreateAngleForLesson(openedPack.courseId, openedPack.lessonTitle, activeAngle)
                }
                className="rounded-xl text-xs gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Créer cet angle maintenant</span>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {angleData.tracks.length} track{angleData.tracks.length > 1 ? "s" : ""} ·{" "}
                  {angleStats.total} cartes · {angleStats.due} à réviser
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onStartSessionForCards(angleData.cards, {
                      angle: activeAngle,
                      lessonTitle: openedPack.lessonTitle,
                      courseId: openedPack.courseId,
                      subject: openedPack.subject,
                      trackKey: `angle:${activeAngle}`,
                      targetTitle: ANGLE_META[activeAngle].label,
                      failedCardIds: angleData.tracks.flatMap((t) => t.failedIds),
                      updatedAt: Date.now(),
                    })
                  }
                  className="h-7 rounded-lg px-2.5 text-[11.5px] gap-1.5"
                >
                  <Play className="h-3 w-3 text-primary" aria-hidden="true" />
                  <span>Tout réviser ({ANGLE_META[activeAngle].shortLabel})</span>
                </Button>
              </div>

              <div className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/80 bg-card">
                {angleData.tracks.map((tr) => {
                  const fullKey = `${activeAngle}::${tr.trackKey}`;
                  const isOpen = expandedTrackKeys.has(fullKey);
                  const trStats = computeScopeStats(tr.cards);
                  const masteryPct =
                    trStats.total > 0 ? Math.round((trStats.mastered / trStats.total) * 100) : 0;
                  const isCurrent =
                    lastActiveTrack?.lessonTitle === openedPack.lessonTitle &&
                    lastActiveTrack?.angle === activeAngle &&
                    lastActiveTrack?.trackKey === tr.trackKey;

                  return (
                    <div key={fullKey} className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => toggleTrackExpand(fullKey)}
                          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {isOpen ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                          ) : (
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[13px] font-semibold text-foreground">
                                {tr.title}
                              </span>
                              {isCurrent && (
                                <span
                                  title="Session la plus récente"
                                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                                />
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
                                {trStats.total} cartes · {trStats.due} dues
                                {tr.failedIds.length > 0 ? ` · ${tr.failedIds.length} à revoir` : ""}
                              </span>
                              <div className="hidden sm:block h-1 w-20 overflow-hidden rounded-full bg-secondary">
                                <div
                                  className="h-full w-full origin-left bg-emerald-500 transition-transform duration-200 ease-out"
                                  style={{ transform: `scaleX(${masteryPct / 100})` }}
                                />
                              </div>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {canQuickGenerate(activeAngle) && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenQuickGenerate({
                                  courseId: openedPack.courseId,
                                  lessonTitle: openedPack.lessonTitle,
                                  subject: openedPack.subject,
                                  angle: activeAngle,
                                  trackKey: tr.trackKey,
                                  targetTitle: tr.title,
                                  failedCardIds: tr.failedIds,
                                })
                              }
                              title="Générer de nouvelles flashcards inédites sur ce track"
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-border/80 bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <Plus className="h-3 w-3 text-primary" aria-hidden="true" />
                              <span>Nouvelles</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              onStartSessionForCards(tr.cards, {
                                angle: activeAngle,
                                lessonTitle: openedPack.lessonTitle,
                                courseId: openedPack.courseId,
                                subject: openedPack.subject,
                                trackKey: tr.trackKey,
                                targetTitle: tr.title,
                                failedCardIds: tr.failedIds,
                                updatedAt: Date.now(),
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-lg bg-foreground px-2.5 text-[11px] font-medium text-background transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Play className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Étudier</span>
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="mt-2.5 ml-6 divide-y divide-border/50 rounded-xl border border-border/60 bg-background/60">
                          {tr.cards.map((card) => (
                            <div
                              key={card.id}
                              className="flex items-start justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <p className="truncate font-medium text-foreground">
                                  {card.content.front}
                                </p>
                                <p className="line-clamp-1 text-[11px] text-muted-foreground">
                                  {card.content.backSummary}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteCard(card)}
                                aria-label="Supprimer cette carte"
                                title="Supprimer cette carte"
                                className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // NIVEAU 1 : LIBRAIRIE DES PACKS LEÇONS (1 CARTE UNIQUE PAR LEÇON)
    // ─────────────────────────────────────────────────────────────────────────
    const quickGenAngle =
      lastActiveTrack && canQuickGenerate(lastActiveTrack.angle) ? lastActiveTrack.angle : null;

    return (
      <div className="space-y-5">
        {lastActiveTrack && resumeCards.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-primary">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>Reprendre · {ANGLE_META[lastActiveTrack.angle].shortLabel}</span>
              </div>
              <p className="truncate text-sm font-semibold text-foreground">
                {lastActiveTrack.lessonTitle}
                <span className="font-normal text-muted-foreground">
                  {" "}
                  › {lastActiveTrack.targetTitle}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {quickGenAngle && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onOpenQuickGenerate({
                      courseId: lastActiveTrack.courseId,
                      lessonTitle: lastActiveTrack.lessonTitle,
                      subject: lastActiveTrack.subject,
                      angle: quickGenAngle,
                      trackKey: lastActiveTrack.trackKey,
                      targetTitle: lastActiveTrack.targetTitle,
                      failedCardIds: lastActiveTrack.failedCardIds,
                    })
                  }
                  className="h-8 rounded-xl px-2.5 text-xs gap-1"
                >
                  <Plus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Inédites</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => onStartSessionForCards(resumeCards, lastActiveTrack)}
                className="h-8 rounded-xl px-3 text-xs gap-1.5"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>Continuer</span>
              </Button>
            </div>
          </div>
        )}

        {filteredPacks.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-xs text-muted-foreground">
              {searchQuery
                ? `Aucune leçon ne correspond à « ${searchQuery} ».`
                : "Aucune leçon de flashcards enregistrée pour l'instant."}
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredPacks.map((pack) => {
              const stats = computeScopeStats(pack.allCards);
              const masteryPct =
                stats.total > 0 ? Math.round((stats.mastered / stats.total) * 100) : 0;

              return (
                <article
                  key={pack.lessonTitle}
                  onClick={() => openLessonPack(pack)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openLessonPack(pack);
                    }
                  }}
                  className="group flex cursor-pointer flex-col justify-between gap-4 rounded-2xl border border-border/80 bg-card p-4 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="truncate text-[11px] font-medium text-muted-foreground">
                        {pack.subject}
                      </span>
                      {stats.due > 0 && (
                        <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-primary">
                          {stats.due} dues
                        </span>
                      )}
                    </div>

                    <h3 className="line-clamp-2 font-display text-[15px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
                      {pack.lessonTitle}
                    </h3>

                    <div className="flex flex-wrap gap-1">
                      {pack.presentAngles.map((a) => (
                        <span
                          key={a}
                          className="rounded-md bg-secondary/75 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground"
                        >
                          {ANGLE_META[a].shortLabel} · {pack.byAngle[a].cards.length}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-border/50 pt-3">
                    <div className="flex items-center justify-between font-mono text-[10.5px] text-muted-foreground tabular-nums">
                      <span>{stats.total} cartes</span>
                      <span>{masteryPct}% maîtrisé</span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full w-full origin-left bg-emerald-500 transition-transform duration-200 ease-out"
                        style={{ transform: `scaleX(${masteryPct / 100})` }}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }
);
LessonPackLibrary.displayName = "LessonPackLibrary";
