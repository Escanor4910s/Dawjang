import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  GraduationCap,
  Layers,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { recordStudyAction, useGamification } from "@/hooks/useGamification";
import { emitDragonEvent, resolveDragonStageNumber } from "@/lib/dragonEventBus";
import { playDragonSound } from "@/lib/dragonAudio";
import { fireConfettiGeyser } from "@/lib/confettiGeyser";
import { BadgeDisplayModal } from "@/components/gamification/BadgeDisplay";
import {
  getSavedStudentProfile,
  type StudentProfileSN,
} from "@/lib/studentProfile";
import { getActivePlanBadge } from "@/components/UserAvatar";
import { DashboardHeroBanner } from "@/components/dashboard/DashboardHeroBanner";
import {
  getDueFsrs6QcmCards,
  loadFsrs6QcmQueue,
  type QcmFsrs6Card,
} from "@/lib/qcmPedagogyEngine";
import { getLocalSummaries } from "@/lib/summaryStorage";
import {
  formatCourseDate,
  getSavedCourses,
  type StoredCourse,
} from "@/pages/Library";
import type { EditorSummaryItem } from "@/components/synthesis/EditorView";
import type { QuizSeriesSession } from "@/types/quiz";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const STORAGE_SERIES_KEY = "dawjang_qcm_series_v2";
const DAILY_GOALS_PREFIX = "dawjang_daily_goals_v2_";

interface DailyGoalItem {
  id: string;
  label: string;
  done: boolean;
  route?: string;
}

interface ActivityCell {
  isoDate: string;
  dayLetter: string;
  shortDate: string;
  actions: number;
  level: 0 | 1 | 2 | 3;
  isToday: boolean;
}

const DEFAULT_DAILY_GOALS: DailyGoalItem[] = [
  {
    id: "goal-fsrs",
    label: "Consolider mes révisions FSRS-6 du jour",
    done: false,
    route: "/qcm",
  },
  {
    id: "goal-training",
    label: "Compléter un chapitre de QCM en entraînement",
    done: false,
    route: "/qcm",
  },
  {
    id: "goal-summary",
    label: "Relire une fiche d'objectifs ou de synthèse",
    done: false,
    route: "/summaries",
  },
];

function getTodayIsoKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function loadDailyGoals(): DailyGoalItem[] {
  const key = `${DAILY_GOALS_PREFIX}${getTodayIsoKey()}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as DailyGoalItem[];
    }
  } catch {
    // fallback to defaults
  }
  return DEFAULT_DAILY_GOALS;
}

function loadStoredQcmSeries(): QuizSeriesSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_SERIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as QuizSeriesSession[]).filter(
      (s) => s && typeof s.id === "string" && Array.isArray(s.questions)
    );
  } catch {
    return [];
  }
}

function computeSeriesProgress(series: QuizSeriesSession): {
  answered: number;
  correct: number;
  total: number;
  scorePct: number | null;
} {
  const total = series.questions.length;
  const answers = series.userAnswers || {};
  let answered = 0;
  let correct = 0;
  for (const q of series.questions) {
    const st = answers[q.id];
    if (st?.validated) {
      answered += 1;
      if (st.isCorrect) correct += 1;
    }
  }
  const scorePct = answered > 0 ? Math.round((correct / answered) * 100) : null;
  return { answered, correct, total, scorePct };
}

function parseTimestampToDayKey(value?: string | number | null): string | null {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function build28DayActivity(
  seriesList: QuizSeriesSession[],
  fsrsCards: QcmFsrs6Card[],
  summaries: EditorSummaryItem[],
  streakDays: number
): ActivityCell[] {
  const countsByDay = new Map<string, number>();

  const bump = (dayKey: string | null, amount: number) => {
    if (!dayKey) return;
    countsByDay.set(dayKey, (countsByDay.get(dayKey) || 0) + amount);
  };

  for (const s of seriesList) {
    const key = parseTimestampToDayKey(s.createdAt);
    const validatedCount = Object.values(s.userAnswers || {}).filter((a) => a.validated).length;
    bump(key, Math.max(1, validatedCount));
  }

  for (const card of fsrsCards) {
    bump(parseTimestampToDayKey(card.lastReviewAt), 2);
  }

  for (const sum of summaries) {
    bump(parseTimestampToDayKey(sum.updatedAt), 3);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const letters = ["D", "L", "M", "M", "J", "V", "S"];
  const cells: ActivityCell[] = [];

  for (let offset = 27; offset >= 0; offset--) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    const isoDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(date.getDate()).padStart(2, "0")}`;

    let actions = countsByDay.get(isoDate) || 0;
    // Reflect active streak truthfully when streakDays > 0 and local timestamps were cleared
    if (actions === 0 && streakDays > 0 && offset < Math.min(streakDays, 28)) {
      actions = 1;
    }

    const level: 0 | 1 | 2 | 3 =
      actions === 0 ? 0 : actions <= 3 ? 1 : actions <= 12 ? 2 : 3;

    cells.push({
      isoDate,
      dayLetter: letters[date.getDay()],
      shortDate: date.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
      }),
      actions,
      level,
      isToday: offset === 0,
    });
  }

  return cells;
}

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const {
    level,
    rankTitle,
    totalXp,
    xpInCurrentLevel,
    xpRequiredForNextLevel,
    levelProgressPercent,
    streakDays,
    badges,
    unlockedBadges,
  } = useGamification();

  const [profile, setProfile] = useState<StudentProfileSN>(getSavedStudentProfile);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => {
    const saved = getSavedStudentProfile();
    return saved.avatarUrl || localStorage.getItem("hippocampus_user_avatar_url") || null;
  });
  const [planBadge, setPlanBadge] = useState(getActivePlanBadge);

  const [qcmSeries, setQcmSeries] = useState<QuizSeriesSession[]>(loadStoredQcmSeries);
  const [fsrsCards, setFsrsCards] = useState<QcmFsrs6Card[]>(() => loadFsrs6QcmQueue());
  const [summaries, setSummaries] = useState<EditorSummaryItem[]>(() => getLocalSummaries());
  const [courses, setCourses] = useState<StoredCourse[]>(() => getSavedCourses());

  const [activeTab, setActiveTab] = useState<"qcm" | "summaries" | "courses">("qcm");
  const [hoveredCell, setHoveredCell] = useState<ActivityCell | null>(null);
  const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(false);
  const [badgeModalSection, setBadgeModalSection] = useState<"dragon" | "distinctions">("distinctions");

  const openBadgeModal = (targetSection: "dragon" | "distinctions" = "distinctions") => {
    setBadgeModalSection(targetSection);
    setIsBadgeModalOpen(true);
  };

  // Daily goals persisted per calendar day
  const [dailyGoals, setDailyGoals] = useState<DailyGoalItem[]>(loadDailyGoals);
  const [addingGoal, setAddingGoal] = useState(false);
  const [newGoalText, setNewGoalText] = useState("");
  const [goalsMenuOpen, setGoalsMenuOpen] = useState(false);

  const dueFsrsCards = useMemo(() => getDueFsrs6QcmCards(fsrsCards), [fsrsCards]);
  const dueFsrsCount = dueFsrsCards.length;

  useEffect(() => {
    try {
      localStorage.setItem(
        `${DAILY_GOALS_PREFIX}${getTodayIsoKey()}`,
        JSON.stringify(dailyGoals)
      );
    } catch {
      // ignore storage errors
    }
  }, [dailyGoals]);

  // Synchronize live local stores + cloud snapshots (summaries & courses)
  useEffect(() => {
    let cancelled = false;

    const syncLocal = () => {
      const nextProf = getSavedStudentProfile();
      setProfile(nextProf);
      setAvatarUrl(
        nextProf.avatarUrl || localStorage.getItem("hippocampus_user_avatar_url") || null
      );
      setPlanBadge(getActivePlanBadge());
      setQcmSeries(loadStoredQcmSeries());
      setFsrsCards(loadFsrs6QcmQueue());
      setSummaries(getLocalSummaries());
      setCourses(getSavedCourses());
    };

    syncLocal();

    const hydrateRemote = async () => {
      try {
        const [{ data: sumRows }, { data: courseRows }] = await Promise.all([
          supabase
            .from("summaries")
            .select("id, title, content, created_at")
            .order("created_at", { ascending: false })
            .limit(8),
          supabase
            .from("courses")
            .select("id, title, content, created_at, file_name")
            .order("created_at", { ascending: false })
            .limit(8),
        ]);

        if (cancelled) return;

        if (sumRows && sumRows.length > 0) {
          setSummaries((prev) => {
            const byId = new Map(prev.map((item) => [item.id, item]));
            for (const row of sumRows) {
              if (!byId.has(row.id)) {
                byId.set(row.id, {
                  id: row.id,
                  title: row.title || "Synthèse de cours",
                  subject: "Médecine",
                  updatedAt: row.created_at || "Récent",
                  wordCount: row.content ? row.content.split(/\s+/).length : 120,
                  doctrineLabel: "Objectifs",
                  htmlContent: row.content || "",
                });
              }
            }
            return Array.from(byId.values()).slice(0, 12);
          });
        }

        if (courseRows && courseRows.length > 0) {
          setCourses((prev) => {
            const byId = new Map(prev.map((item) => [item.id, item]));
            for (const row of courseRows) {
              if (!byId.has(row.id)) {
                const text = row.content || "";
                byId.set(row.id, {
                  id: row.id,
                  code: row.id.slice(0, 6).toUpperCase(),
                  title: row.title || "Cours importé",
                  subject: "Médecine",
                  updatedAt: row.created_at || "Récent",
                  wordCount: text ? text.split(/\s+/).length : 0,
                  content: text,
                  fileName: row.file_name || undefined,
                });
              }
            }
            return Array.from(byId.values()).slice(0, 12);
          });
        }
      } catch {
        // Offline or guest mode gracefully uses local snapshots
      }
    };

    void hydrateRemote();

    window.addEventListener("hippocampus-profile-updated", syncLocal);
    window.addEventListener("hippocampus-stats-updated", syncLocal);
    window.addEventListener("storage", syncLocal);
    return () => {
      cancelled = true;
      window.removeEventListener("hippocampus-profile-updated", syncLocal);
      window.removeEventListener("hippocampus-stats-updated", syncLocal);
      window.removeEventListener("storage", syncLocal);
    };
  }, []);

  const averageQcmScore = useMemo(() => {
    const scores = qcmSeries
      .map((s) => computeSeriesProgress(s).scorePct)
      .filter((v): v is number => v !== null);
    if (scores.length === 0) return null;
    return Math.round(scores.reduce((acc, v) => acc + v, 0) / scores.length);
  }, [qcmSeries]);

  const activity28d = useMemo(
    () => build28DayActivity(qcmSeries, fsrsCards, summaries, streakDays),
    [qcmSeries, fsrsCards, summaries, streakDays]
  );

  const activeDaysCount = useMemo(
    () => activity28d.filter((c) => c.actions > 0).length,
    [activity28d]
  );

  const completedGoalsCount = useMemo(
    () => dailyGoals.filter((g) => g.done).length,
    [dailyGoals]
  );

  const handleToggleGoal = (id: string) => {
    const targetGoal = dailyGoals.find((g) => g.id === id);
    const becomingDone = targetGoal ? !targetGoal.done : false;
    const nextGoals = dailyGoals.map((g) =>
      g.id === id ? { ...g, done: !g.done } : g
    );
    setDailyGoals(nextGoals);

    if (becomingDone && targetGoal) {
      playDragonSound("click");
      recordStudyAction({
        type: "daily_goal_completed",
        label: targetGoal.label,
      });
      if (nextGoals.length >= 2 && nextGoals.every((g) => g.done)) {
        fireConfettiGeyser("combo");
        recordStudyAction({
          type: "daily_protocol_clear",
          label: "Protocole du jour 100 % bouclé",
        });
      }
    }
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newGoalText.trim();
    if (!cleaned) return;
    setDailyGoals((prev) => [
      ...prev,
      { id: `goal-${Date.now()}`, label: cleaned, done: false },
    ]);
    setNewGoalText("");
    setAddingGoal(false);
  };

  const handleDeleteGoal = (id: string) => {
    setDailyGoals((prev) => prev.filter((g) => g.id !== id));
  };

  const handleStartFsrs = () => {
    navigate("/qcm", { state: { startFsrs: true } });
  };

  const threePillars = [
    {
      title: "QCM",
      detail: "Entraînement chapitré et niveau concours",
      meta: `${qcmSeries.length} série${qcmSeries.length > 1 ? "s" : ""}`,
      route: "/qcm",
      icon: CheckCircle2,
    },
    {
      title: "Fiches",
      detail: "Rappel actif et répétition espacée",
      meta: "8 formats",
      route: "/smart-flashcards",
      icon: Layers,
    },
    {
      title: "Examens",
      detail: "Épreuve faculté chronométrée 45 QCM",
      meta: "60 min",
      route: "/examen-blanc",
      icon: GraduationCap,
    },
  ];

  return (
    <div className="min-h-screen w-full bg-background text-foreground pb-14 selection:bg-primary/15 selection:text-primary">
      <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 space-y-6">
        {/* 1. BESPOKE PERSONALIZED ANIMATED BANNER + ••• STUDIO OVERFLOW HUB */}
        <DashboardHeroBanner
          fullName={profile.fullName}
          avatarUrl={avatarUrl}
          studyLevel={profile.studyLevel}
          university={profile.university}
          planTier={planBadge.tier}
          planName={planBadge.planName}
          dueFsrsCount={dueFsrsCount}
          level={level}
          rankTitle={rankTitle}
          xpInCurrentLevel={xpInCurrentLevel}
          xpRequiredForNextLevel={xpRequiredForNextLevel}
          levelProgressPercent={levelProgressPercent}
          streakDays={streakDays}
          unlockedBadgesCount={unlockedBadges.length}
          totalBadgesCount={badges.length}
          onOpenBadges={(sec) => openBadgeModal(sec || "distinctions")}
          onStartFsrs={handleStartFsrs}
        />

        {/* 2. QUIET HAIRLINE METRIC LEDGER (ZERO BOX CLUTTER) */}
        <section
          aria-label="Synthèse d'activité"
          className="grid grid-cols-2 lg:grid-cols-4 overflow-hidden rounded-2xl border border-border/80 bg-card/90"
        >
          <button
            type="button"
            onClick={dueFsrsCount > 0 ? handleStartFsrs : () => navigate("/qcm")}
            className="group flex flex-col justify-between gap-1 border-b border-r border-border/75 lg:border-b-0 px-4 py-3.5 sm:px-5 sm:py-4 text-left transition-colors hover:bg-secondary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-muted-foreground">
                Révisions FSRS-6
              </span>
              <span
                className={cn(
                  "h-2 w-2 rounded-full shrink-0",
                  dueFsrsCount > 0 ? "bg-primary" : "bg-emerald-600 dark:bg-emerald-400"
                )}
                aria-hidden="true"
              />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[22px] font-semibold tracking-tight text-foreground tabular-nums">
                {dueFsrsCount}
              </span>
              <span className="text-[11.5px] text-muted-foreground truncate">
                {dueFsrsCount > 0 ? "à reprendre" : "à jour"}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate("/qcm", { state: { initialStage: "library" } })}
            className="group flex flex-col justify-between gap-1 border-b lg:border-b-0 lg:border-r border-border/75 px-4 py-3.5 sm:px-5 sm:py-4 text-left transition-colors hover:bg-secondary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="text-[12px] font-medium text-muted-foreground">
              Séries QCM
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[22px] font-semibold tracking-tight text-foreground tabular-nums">
                {qcmSeries.length}
              </span>
              <span className="text-[11.5px] text-muted-foreground truncate tabular-nums">
                {averageQcmScore !== null ? `moy. ${averageQcmScore}%` : "prêtes"}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate("/summaries")}
            className="group flex flex-col justify-between gap-1 border-r border-border/75 px-4 py-3.5 sm:px-5 sm:py-4 text-left transition-colors hover:bg-secondary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="text-[12px] font-medium text-muted-foreground">
              Résumés
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[22px] font-semibold tracking-tight text-foreground tabular-nums">
                {summaries.length}
              </span>
              <span className="text-[11.5px] text-muted-foreground truncate">
                {courses.length} cours
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openBadgeModal("distinctions")}
            className="group flex flex-col justify-between gap-1 px-4 py-3.5 sm:px-5 sm:py-4 text-left transition-colors hover:bg-secondary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="text-[12px] font-medium text-muted-foreground">
              Cadence d'étude
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[22px] font-semibold tracking-tight text-foreground tabular-nums">
                {streakDays} j
              </span>
              <span className="text-[11.5px] text-muted-foreground truncate tabular-nums">
                LV.{level}
              </span>
            </div>
          </button>
        </section>

        {/* 3. CORE ASYMMETRIC WORKSPACE (8 COLS STUDY LEDGER / 4 COLS FOCUS RAIL) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (8 COLS) */}
          <div className="lg:col-span-8 space-y-6 min-w-0">
            {/* A. Unified Resume Study Ledger */}
            <section
              aria-label="Reprendre l'étude"
              className="rounded-2xl border border-border/80 bg-card/95 overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/75 px-5 py-4">
                <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">
                  Reprendre l'étude
                </h2>

                <div className="flex items-center gap-3">
                  <div
                    role="tablist"
                    aria-label="Filtrer les contenus récents"
                    className="inline-flex items-center rounded-xl border border-border/80 bg-secondary/50 p-0.5"
                  >
                    {(
                      [
                        { id: "qcm", label: "QCM", count: qcmSeries.length },
                        { id: "summaries", label: "Résumés", count: summaries.length },
                        { id: "courses", label: "Cours", count: courses.length },
                      ] as const
                    ).map((tab) => {
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          role="tab"
                          type="button"
                          aria-selected={active}
                          onClick={() => setActiveTab(tab.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                            active
                              ? "bg-card text-foreground shadow-2xs ring-1 ring-border/70"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <span>{tab.label}</span>
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        activeTab === "qcm"
                          ? "/qcm"
                          : activeTab === "summaries"
                          ? "/summaries"
                          : "/library",
                        activeTab === "qcm"
                          ? { state: { initialStage: "library" } }
                          : undefined
                      )
                    }
                    className="hidden sm:inline-flex items-center gap-1 text-[12.5px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <span>Tout voir</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* TAB 1: REAL QCM SERIES */}
              {activeTab === "qcm" && (
                <div>
                  {qcmSeries.length === 0 ? (
                    <div className="px-6 py-11 text-center space-y-3">
                      <p className="text-[14px] font-medium text-foreground">
                        Aucune série QCM enregistrée pour le moment
                      </p>
                      <p className="mx-auto max-w-md text-[13px] text-muted-foreground">
                        Importez un polycopié pour lancer un entraînement chapitre par chapitre ou une épreuve niveau concours.
                      </p>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => navigate("/qcm")}
                          className="inline-flex h-9 items-center gap-2 rounded-xl bg-foreground px-4 text-[13px] font-medium text-background transition-opacity hover:opacity-90"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Créer ma première série</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <ul className="divide-y divide-border/65">
                      {qcmSeries.slice(0, 5).map((series) => {
                        const stats = computeSeriesProgress(series);
                        const chapterMeta =
                          typeof series.trainingChapterIndex === "number" &&
                          typeof series.trainingTotalChapters === "number"
                            ? `Partie ${series.trainingChapterIndex + 1}/${series.trainingTotalChapters}`
                            : null;

                        return (
                          <li key={series.id}>
                            <button
                              type="button"
                              onClick={() =>
                                navigate("/qcm", {
                                  state: { openSeriesId: series.id },
                                })
                              }
                              className="group flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground flex-wrap">
                                  <span
                                    className={cn(
                                      "font-medium",
                                      series.isCompetitionLevel
                                        ? "text-primary"
                                        : "text-foreground/80"
                                    )}
                                  >
                                    {series.isFsrsReviewSession
                                      ? "Révision FSRS-6"
                                      : series.isCompetitionLevel
                                      ? "Niveau concours"
                                      : "Entraînement"}
                                  </span>
                                  {chapterMeta && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">{chapterMeta}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {stats.answered}/{stats.total} QCM
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{formatCourseDate(series.createdAt)}</span>
                                </div>
                                <p className="text-[14px] font-medium text-foreground truncate group-hover:text-primary transition-colors">
                                  {series.displayTitle || series.courseRootTitle}
                                </p>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                {stats.scorePct !== null && (
                                  <span className="font-mono text-[12.5px] font-semibold text-foreground tabular-nums">
                                    {stats.scorePct}%
                                  </span>
                                )}
                                <ArrowUpRight
                                  className="h-4 w-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                                  aria-hidden="true"
                                />
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {/* TAB 2: REAL SUMMARIES */}
              {activeTab === "summaries" && (
                <div>
                  {summaries.length === 0 ? (
                    <div className="px-6 py-11 text-center space-y-3">
                      <p className="text-[14px] font-medium text-foreground">
                        Aucune fiche de synthèse disponible
                      </p>
                      <p className="mx-auto max-w-md text-[13px] text-muted-foreground">
                        Transformez un polycopié complet en synthèse structurée objectif par objectif avec tableaux préservés.
                      </p>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => navigate("/summaries/new")}
                          className="inline-flex h-9 items-center gap-2 rounded-xl bg-foreground px-4 text-[13px] font-medium text-background transition-opacity hover:opacity-90"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Nouvelle synthèse</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <ul className="divide-y divide-border/65">
                      {summaries.slice(0, 5).map((sum) => (
                        <li key={sum.id}>
                          <button
                            type="button"
                            onClick={() => navigate(`/summary/${sum.id}`)}
                            className="group flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground flex-wrap">
                                <span className="font-medium text-foreground/75">
                                  {sum.subject || "Médecine"}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {sum.wordCount.toLocaleString("fr-FR")} mots
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{formatCourseDate(sum.updatedAt)}</span>
                              </div>
                              <p className="text-[14px] font-medium text-foreground truncate group-hover:text-primary transition-colors">
                                {sum.title}
                              </p>
                            </div>
                            <ArrowUpRight
                              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                              aria-hidden="true"
                            />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* TAB 3: REAL LIBRARY COURSES */}
              {activeTab === "courses" && (
                <div>
                  {courses.length === 0 ? (
                    <div className="px-6 py-11 text-center space-y-3">
                      <p className="text-[14px] font-medium text-foreground">
                        Votre bibliothèque de cours est vide
                      </p>
                      <p className="mx-auto max-w-md text-[13px] text-muted-foreground">
                        Déposez vos PDF ou DOCX une seule fois pour alimenter le Constructeur QCM, les Fiches et les Examens blancs.
                      </p>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => navigate("/library")}
                          className="inline-flex h-9 items-center gap-2 rounded-xl bg-foreground px-4 text-[13px] font-medium text-background transition-opacity hover:opacity-90"
                        >
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Importer un cours</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <ul className="divide-y divide-border/65">
                      {courses.slice(0, 5).map((course) => (
                        <li key={course.id}>
                          <button
                            type="button"
                            onClick={() => navigate("/library")}
                            className="group flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 text-[11.5px] text-muted-foreground flex-wrap">
                                <span className="font-medium text-foreground/75">
                                  {course.subject || "Médecine"}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {course.wordCount.toLocaleString("fr-FR")} mots
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{formatCourseDate(course.updatedAt)}</span>
                              </div>
                              <p className="text-[14px] font-medium text-foreground truncate group-hover:text-primary transition-colors">
                                {course.title}
                              </p>
                            </div>
                            <ArrowUpRight
                              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                              aria-hidden="true"
                            />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>

            {/* B. Quiet 3-Pillar Studio Strip (Core DawJang Pillars only; secondary tools stay in ••• and Sidebar) */}
            <section aria-label="Piliers du studio" className="space-y-3">
              <h2 className="px-0.5 text-[14px] font-semibold tracking-[-0.01em] text-foreground">
                Ateliers principaux
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {threePillars.map((pillar) => {
                  const Icon = pillar.icon;
                  return (
                    <button
                      key={pillar.route}
                      type="button"
                      onClick={() => navigate(pillar.route)}
                      className="group flex flex-col justify-between gap-4 rounded-2xl border border-border/80 bg-card/90 p-4 text-left transition-colors duration-150 hover:border-primary/40 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/80 bg-secondary/60 text-foreground transition-colors group-hover:border-primary/35 group-hover:text-primary">
                          <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                          {pillar.meta}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14px] font-semibold text-foreground">
                            {pillar.title}
                          </span>
                          <ArrowUpRight
                            className="h-3.5 w-3.5 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="text-[12.5px] leading-snug text-muted-foreground">
                          {pillar.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN (4 COLS): CALM FOCUS RAIL */}
          <aside className="lg:col-span-4 space-y-6 min-w-0">
            {/* A. Persisted Daily Objectives with Progressive-Disclosure ••• Menu */}
            <section
              aria-label="Objectifs du jour"
              className="rounded-2xl border border-border/80 bg-card/95 overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border/75 px-4 py-3.5">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[14px] font-semibold text-foreground truncate">
                    Objectifs du jour
                  </h2>
                  <span className="font-mono text-[11.5px] text-muted-foreground tabular-nums">
                    {completedGoalsCount}/{dailyGoals.length}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAddingGoal((v) => !v)}
                    aria-label="Ajouter un objectif du jour"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <Popover open={goalsMenuOpen} onOpenChange={setGoalsMenuOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label="Options des objectifs"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      sideOffset={6}
                      className="w-52 rounded-xl border border-border/90 bg-card p-1.5 shadow-lg z-[60]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setDailyGoals((prev) => prev.filter((g) => !g.done));
                          setGoalsMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-foreground hover:bg-secondary"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>Masquer les terminés</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDailyGoals(DEFAULT_DAILY_GOALS);
                          setGoalsMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-foreground hover:bg-secondary"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>Réinitialiser le protocole</span>
                      </button>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              {/* Hairline daily completion bar (GPU scaleX) */}
              {dailyGoals.length > 0 && (
                <div className="h-[2px] w-full bg-secondary/70 overflow-hidden">
                  <div
                    className="h-full w-full origin-left bg-primary transition-transform duration-300"
                    style={{
                      transform: `scaleX(${completedGoalsCount / dailyGoals.length})`,
                    }}
                  />
                </div>
              )}

              {addingGoal && (
                <form
                  onSubmit={handleAddGoal}
                  className="flex items-center gap-2 border-b border-border/75 bg-secondary/35 px-4 py-2.5"
                >
                  <input
                    type="text"
                    value={newGoalText}
                    onChange={(e) => setNewGoalText(e.target.value)}
                    placeholder="Ex. Réviser les anémies hémolytiques"
                    autoFocus
                    className="min-w-0 flex-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:border-foreground/40 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-8 rounded-lg bg-foreground px-3 text-[12px] font-medium text-background hover:opacity-90 shrink-0"
                  >
                    Ajouter
                  </button>
                </form>
              )}

              {dailyGoals.length === 0 ? (
                <div className="px-4 py-6 text-center text-[12.5px] text-muted-foreground">
                  Tous vos objectifs sont cochés. Ajoutez-en un nouveau avec +.
                </div>
              ) : (
                <ul className="divide-y divide-border/60">
                  {dailyGoals.map((goal) => (
                    <li
                      key={goal.id}
                      className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-secondary/35"
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={goal.done}
                        aria-label={goal.label}
                        onClick={() => handleToggleGoal(goal.id)}
                        className={cn(
                          "mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border transition-colors",
                          goal.done
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card hover:border-foreground/40"
                        )}
                      >
                        {goal.done && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          goal.route ? navigate(goal.route) : handleToggleGoal(goal.id)
                        }
                        className={cn(
                          "min-w-0 flex-1 text-left text-[13px] leading-snug transition-colors",
                          goal.done
                            ? "line-through text-muted-foreground"
                            : "text-foreground group-hover:text-primary"
                        )}
                      >
                        {goal.label}
                      </button>

                      {!goal.route && (
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(goal.id)}
                          aria-label="Supprimer cet objectif"
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-muted-foreground hover:text-destructive transition-opacity"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* B. Honest 28-Day Activity Ledger */}
            <section
              aria-label="Régularité sur 28 jours"
              className="rounded-2xl border border-border/80 bg-card/95 p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-semibold text-foreground">
                    Régularité · 28 jours
                  </h2>
                  <p className="text-[12px] text-muted-foreground mt-0.5 tabular-nums">
                    {hoveredCell
                      ? `${hoveredCell.shortDate} · ${hoveredCell.actions} action${
                          hoveredCell.actions > 1 ? "s" : ""
                        }`
                      : `${activeDaysCount} jour${activeDaysCount > 1 ? "s" : ""} actif${
                          activeDaysCount > 1 ? "s" : ""
                        } ce mois`}
                  </p>
                </div>
                <span className="font-mono text-[11.5px] font-medium text-muted-foreground tabular-nums">
                  {Math.round((activeDaysCount / 28) * 100)}%
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center">
                {activity28d.slice(0, 7).map((cell) => (
                  <span
                    key={`wd-${cell.isoDate}`}
                    className="font-mono text-[10px] font-medium text-muted-foreground/80"
                  >
                    {cell.dayLetter}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {activity28d.map((cell) => {
                  const tone = {
                    0: "bg-secondary/75 border-border/60",
                    1: "bg-primary/25 border-primary/30",
                    2: "bg-primary/55 border-primary/60",
                    3: "bg-primary border-primary",
                  }[cell.level];

                  return (
                    <button
                      key={cell.isoDate}
                      type="button"
                      onClick={() => {
                        playDragonSound("click");
                        const stage = resolveDragonStageNumber(level);
                        emitDragonEvent({
                          tier: 1,
                          kind: cell.actions === 0 ? "encourage" : "xp",
                          mood: cell.actions === 0 ? "skeptical" : "proudCoach",
                          prop: "checklist",
                          presentationMode: "verdict",
                          isSpeaking: true,
                          triggerType: cell.actions === 0 ? "wrong" : "react",
                          stage,
                          level,
                          rankTitle,
                          title: `${cell.shortDate} · ${cell.actions} action${cell.actions > 1 ? "s" : ""}`,
                          quip:
                            cell.actions === 0
                              ? "Journée blanche sur le radar. Deux séries aujourd'hui et on efface l'ardoise !"
                              : cell.actions >= 5
                              ? "Grosse garde ce jour-là ! C'est exactement ce rythme qui fait la différence."
                              : "Journée active enregistrée. La régularité construit l'endurance clinique.",
                          xpDelta: 0,
                          soundCue: cell.actions === 0 ? "skeptical" : "proud",
                        });
                      }}
                      onMouseEnter={() => setHoveredCell(cell)}
                      onMouseLeave={() => setHoveredCell(null)}
                      onFocus={() => setHoveredCell(cell)}
                      onBlur={() => setHoveredCell(null)}
                      aria-label={`${cell.shortDate} : ${cell.actions} action${
                        cell.actions > 1 ? "s" : ""
                      }`}
                      className={cn(
                        "h-7 rounded-md border transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        tone,
                        cell.isToday &&
                          "ring-1.5 ring-offset-1 ring-foreground ring-offset-card"
                      )}
                    />
                  );
                })}
              </div>
            </section>
          </aside>
        </div>
      </div>

      {/* Panthéon des 100 Distinctions accessible depuis la bande de cadence ou le menu ••• */}
      <BadgeDisplayModal
        isOpen={isBadgeModalOpen}
        onClose={() => setIsBadgeModalOpen(false)}
        initialSection={badgeModalSection}
      />
    </div>
  );
};

export default Dashboard;
