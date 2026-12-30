import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Layers,
  CheckSquare,
  Play,
  ArrowRight,
  Calendar,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useSpacedRepetition } from "@/hooks/useSpacedRepetition";
import { loadFsrs6QcmQueue } from "@/lib/qcmPedagogyEngine";
import { recordStudyAction } from "@/hooks/useGamification";
import { playDragonSound } from "@/lib/dragonAudio";

const BLOCK_DONE_STORAGE_KEY = "dawjang_planning_block_done_day_v1";

function getLocalTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

interface UnifiedScheduledItem {
  id: string;
  kind: "flashcard" | "qcm";
  title: string;
  courseName: string;
  dueTimestamp: number;
  intervalDays: number;
  reps: number;
  route: string;
  routeState?: Record<string, unknown>;
}

export default function Planning() {
  const navigate = useNavigate();
  const { allScheduledCards, loading } = useSpacedRepetition();

  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [blockDoneToday, setBlockDoneToday] = useState<boolean>(() => {
    try {
      return localStorage.getItem(BLOCK_DONE_STORAGE_KEY) === getLocalTodayKey();
    } catch {
      return false;
    }
  });

  // Agrège les 2 sources unifiées FSRS-6 : Flashcards (IndexedDB + Supabase) et QCM
  const allItems = useMemo<UnifiedScheduledItem[]>(() => {
    const items: UnifiedScheduledItem[] = [];
    const seenIds = new Set<string>();

    for (const c of allScheduledCards) {
      const ts = new Date(c.next_review).getTime();
      if (!Number.isFinite(ts)) continue;
      seenIds.add(`fc:${c.id}`);
      items.push({
        id: `fc:${c.id}`,
        kind: "flashcard",
        title: c.question,
        courseName: c.courseName || "Flashcards",
        dueTimestamp: ts,
        intervalDays: Math.max(0, Math.round(c.interval || 0)),
        reps: c.repetitions || 0,
        route: "/flashcards",
      });
    }

    try {
      const qcmQueue = loadFsrs6QcmQueue();
      for (const qc of qcmQueue) {
        const key = `qcm:${qc.fingerprint}`;
        if (seenIds.has(key)) continue;
        seenIds.add(key);
        items.push({
          id: key,
          kind: "qcm",
          title: qc.stem || qc.questionSnapshot?.stem || "Question QCM à consolider",
          courseName: qc.courseTitle || "QCM",
          dueTimestamp: Number(qc.dueAt) || Date.now(),
          intervalDays: Math.max(0, Math.round(qc.stability || 0)),
          reps: qc.reps || 0,
          route: "/qcm",
          routeState: { startFsrs: true },
        });
      }
    } catch {
      // ignore storage errors
    }

    return items.sort((a, b) => a.dueTimestamp - b.dueTimestamp);
  }, [allScheduledCards]);

  // Projection 7 jours avec répartition réelle par jour (Jour 0 inclut le retard <= fin de journée)
  const sevenDayBuckets = useMemo(() => {
    const buckets: Array<{
      dateKey: string;
      label: string;
      dayNum: number;
      items: UnifiedScheduledItem[];
    }> = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const dayStart = new Date(d);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(d);
      dayEnd.setHours(23, 59, 59, 999);

      const startMs = dayStart.getTime();
      const endMs = dayEnd.getTime();

      const dayItems = allItems.filter((it) =>
        i === 0 ? it.dueTimestamp <= endMs : it.dueTimestamp >= startMs && it.dueTimestamp <= endMs
      );

      const label =
        i === 0
          ? "Aujourd'hui"
          : i === 1
          ? "Demain"
          : d.toLocaleDateString("fr-FR", { weekday: "short" });

      buckets.push({
        dateKey: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
          d.getDate()
        ).padStart(2, "0")}`,
        label,
        dayNum: d.getDate(),
        items: dayItems,
      });
    }
    return buckets;
  }, [allItems]);

  const todayBucket = sevenDayBuckets[0];
  const activeBucket = sevenDayBuckets[selectedDayIndex] || todayBucket;
  const dueTodayCount = todayBucket?.items.length || 0;
  const dueTodayQcmCount = todayBucket?.items.filter((i) => i.kind === "qcm").length || 0;
  const dueTodayFcCount = dueTodayCount - dueTodayQcmCount;

  const handleLaunchNextDue = () => {
    playDragonSound("click");
    const firstItem = todayBucket?.items[0];
    if (!firstItem) {
      navigate("/qcm");
      return;
    }
    recordStudyAction({
      type: "study_block_scheduled",
      label: `Session de révision (${dueTodayCount} éléments dus)`,
    });
    navigate(firstItem.route, firstItem.routeState ? { state: firstItem.routeState } : undefined);
  };

  const handleMarkBlockCompleted = () => {
    if (blockDoneToday || dueTodayCount === 0) return;
    playDragonSound("click");
    setBlockDoneToday(true);
    try {
      localStorage.setItem(BLOCK_DONE_STORAGE_KEY, getLocalTodayKey());
    } catch {
      // ignore storage quota
    }
    recordStudyAction({
      type: "study_block_completed",
      label: "Créneau de révision validé",
    });
  };

  const maxDayLoad = Math.max(1, ...sevenDayBuckets.map((b) => b.items.length));

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-20">
      {/* En-tête sobre orienté action */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-foreground">
            Agenda de révision
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground tabular-nums">
            {dueTodayCount === 0
              ? "Aucune carte ni question en retard aujourd'hui."
              : `${dueTodayCount} élément${dueTodayCount > 1 ? "s" : ""} à réviser aujourd'hui (${dueTodayFcCount} flashcard${dueTodayFcCount > 1 ? "s" : ""}, ${dueTodayQcmCount} QCM) · ${allItems.length} suivis en FSRS`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {dueTodayCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant={blockDoneToday ? "secondary" : "outline"}
              disabled={blockDoneToday}
              onClick={handleMarkBlockCompleted}
              className="h-9 rounded-xl text-xs gap-1.5"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{blockDoneToday ? "Créneau validé" : "Valider le créneau"}</span>
            </Button>
          )}
          <Button
            type="button"
            onClick={handleLaunchNextDue}
            className="h-9 rounded-xl px-4 text-xs font-semibold gap-1.5"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{dueTodayCount > 0 ? "Lancer les révisions" : "Créer un QCM"}</span>
          </Button>
        </div>
      </header>

      {/* Charge sur 7 jours (boutons accessibles + barre proportionnelle) */}
      <section className="rounded-2xl border border-border/80 bg-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Charge sur 7 jours</h2>
          </div>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {allItems.length} suivi{allItems.length > 1 ? "s" : ""}
          </span>
        </div>

        {loading && allItems.length === 0 ? (
          <div className="flex gap-2 overflow-x-auto pb-1 snap-x scrollbar-none md:grid md:grid-cols-7 md:gap-2.5">
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="h-24 min-w-[84px] shrink-0 snap-start md:min-w-0 rounded-xl border border-border/60 bg-secondary/40 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="flex gap-2 overflow-x-auto pb-1 snap-x scrollbar-none md:grid md:grid-cols-7 md:gap-2.5">
            {sevenDayBuckets.map((day, idx) => {
              const isSelected = selectedDayIndex === idx;
              const loadPct = day.items.length > 0 ? Math.max(14, Math.round((day.items.length / maxDayLoad) * 100)) : 0;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedDayIndex(idx)}
                  aria-pressed={isSelected}
                  className={cn(
                    "min-w-[84px] shrink-0 snap-start md:min-w-0 p-3 rounded-xl border text-left transition-[border-color,background-color] duration-150 space-y-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isSelected
                      ? "border-primary bg-primary/10"
                      : "border-border/70 bg-background hover:border-foreground/25"
                  )}
                >
                  <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                    <span className="capitalize truncate">{day.label}</span>
                    <span className="font-mono tabular-nums">{day.dayNum}</span>
                  </div>
                  <div className="font-mono text-xl font-semibold text-foreground tabular-nums">
                    {day.items.length}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                    {loadPct > 0 && (
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${loadPct}%` }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Programme détaillé du jour sélectionné */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground capitalize">
            {activeBucket?.label} — {activeBucket?.items.length || 0} élément
            {(activeBucket?.items.length || 0) > 1 ? "s" : ""}
          </h2>
          {selectedDayIndex !== 0 && (
            <button
              type="button"
              onClick={() => setSelectedDayIndex(0)}
              className="text-xs font-medium text-primary hover:underline underline-offset-4"
            >
              Revenir à aujourd&apos;hui
            </button>
          )}
        </div>

        {!activeBucket || activeBucket.items.length === 0 ? (
          <div className="rounded-2xl border border-border/80 bg-card p-10 text-center space-y-3">
            <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400 mx-auto" />
            <p className="text-sm font-semibold text-foreground">
              {selectedDayIndex === 0
                ? "Journée libre — aucune révision en retard"
                : `Aucune échéance programmée pour ${activeBucket?.label}`}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Vos futures erreurs de QCM et vos flashcards FSRS apparaîtront automatiquement ici à leur date optimale de rappel.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button size="sm" variant="outline" onClick={() => navigate("/qcm")} className="rounded-xl text-xs">
                Ouvrir QCM
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate("/flashcards")} className="rounded-xl text-xs">
                Ouvrir Flashcards
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-border/70 rounded-2xl border border-border/80 bg-card overflow-hidden">
            {activeBucket.items.slice(0, 15).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  navigate(item.route, item.routeState ? { state: item.routeState } : undefined)
                }
                className="group w-full px-4 sm:px-5 py-3.5 text-left hover:bg-secondary/40 transition-colors flex items-center justify-between gap-4 focus-visible:outline-none focus-visible:bg-secondary/50"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={cn(
                      "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                      item.kind === "qcm"
                        ? "bg-primary/10 text-primary"
                        : "bg-secondary text-foreground"
                    )}
                  >
                    {item.kind === "qcm" ? (
                      <CheckSquare className="h-4 w-4" />
                    ) : (
                      <Layers className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="font-medium text-primary">
                        {item.kind === "qcm" ? "QCM FSRS-6" : "Flashcard"}
                      </span>
                      <span className="truncate">· {item.courseName}</span>
                    </div>
                    <p className="mt-0.5 text-sm font-medium text-foreground truncate group-hover:text-primary transition-colors">
                      {item.title}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="hidden sm:block text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                    <div>{item.reps} rép.</div>
                    <div>{item.intervalDays > 0 ? `Stabilité ${item.intervalDays}j` : "Nouvelle"}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
