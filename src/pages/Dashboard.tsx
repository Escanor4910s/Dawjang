import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  FileText,
  GraduationCap,
  Layers,
  MessageSquare,
  MoreHorizontal,
  Palette,
  Plus,
  RotateCcw,
  Settings,
  Swords,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { recordStudyAction, useGamification } from "@/hooks/useGamification";
import { emitDragonEvent, resolveDragonStageNumber } from "@/lib/dragonEventBus";
import { fireConfettiGeyser } from "@/lib/confettiGeyser";
import { BadgeDisplayModal } from "@/components/gamification/BadgeDisplay";
import {
  getSavedStudentProfile,
  type StudentProfileSN,
} from "@/lib/studentProfile";
import { getActivePlanBadge, PlanTierIconBadge } from "@/components/UserAvatar";
import { SessionFocusCard } from "@/components/dashboard/SessionFocusCard";
import {
  MomentumCompanionCard,
  type ActivityCell,
} from "@/components/dashboard/MomentumCompanionCard";
import { useTheme } from "@/components/ThemeProvider";
import { STUDIO_THEMES, STUDIO_THEME_MAP } from "@/lib/studioThemes";
import {
  getDueFsrs6QcmCards,
  loadFsrs6QcmQueue,
  type QcmFsrs6Card,
} from "@/lib/qcmPedagogyEngine";
import { getLocalSummaries } from "@/lib/summaryStorage";
import { filterOutTombstoned } from "@/lib/syncEngine";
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
const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

type WorkTabId = "qcm" | "summaries" | "courses";
const WORK_TAB_ORDER: WorkTabId[] = ["qcm", "summaries", "courses"];

interface DailyGoalItem {
  id: string;
  label: string;
  done: boolean;
  route?: string;
}

const DEFAULT_DAILY_GOALS: DailyGoalItem[] = [
  {
    id: "goal-review",
    label: "Consolider mes notions à revoir du jour",
    done: false,
    route: "/qcm",
  },
  {
    id: "goal-training",
    label: "Compléter un chapitre de QCM",
    done: false,
    route: "/qcm",
  },
  {
    id: "goal-summary",
    label: "Relire une fiche de synthèse",
    done: false,
    route: "/summaries",
  },
];

const STUDIO_SHORTCUTS = [
  { label: "Cours", route: "/library", icon: BookOpen },
  { label: "Nouveau résumé", route: "/summaries/new", icon: FileText },
  { label: "Flashcards", route: "/flashcards", icon: Layers },
  { label: "Smart Flashcards", route: "/smart-flashcards", icon: Layers },
  { label: "Examens", route: "/examen-blanc", icon: GraduationCap },
  { label: "Agenda", route: "/planning", icon: CalendarDays },
  { label: "Progrès", route: "/stats", icon: TrendingUp },
  { label: "Ciblage", route: "/predictions", icon: Target },
  { label: "Duels", route: "/duels", icon: Swords },
  { label: "Communauté", route: "/community", icon: MessageSquare },
];

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DJ";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getTodayIsoKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

function loadDailyGoals(): DailyGoalItem[] {
  try {
    const raw = localStorage.getItem(`${DAILY_GOALS_PREFIX}${getTodayIsoKey()}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as DailyGoalItem[];
    }
  } catch {
    // fallback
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

function computeSeriesProgress(series: QuizSeriesSession) {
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
  const completionPct = total > 0 ? Math.round((answered / total) * 100) : 0;
  return { answered, correct, total, scorePct, completionPct };
}

export function parseTimestampToDayKey(value?: string | number | null): string | null {
  if (value === null || value === undefined || value === "") return null;
  const formatLocal = (d: Date): string | null => {
    if (Number.isNaN(d.getTime())) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  };

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    return formatLocal(new Date(value));
  }

  const trimmed = String(value).trim();
  if (!trimmed) return null;

  if (/^(aujourd['’]hui|[àa]\s+l['’]instant|r[ée]cent)/i.test(trimmed)) {
    return formatLocal(new Date());
  }
  if (/^hier\b/i.test(trimmed)) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return formatLocal(yesterday);
  }
  // Format français DD/MM/YYYY (avec éventuel "à HH:mm") — évite le piège US MM/DD/YYYY
  const frMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\b|$)/);
  if (frMatch) {
    const day = Number(frMatch[1]);
    const month = Number(frMatch[2]);
    const year = Number(frMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  if (/^\d{10,13}$/.test(trimmed)) {
    const ms = trimmed.length === 10 ? Number(trimmed) * 1000 : Number(trimmed);
    return ms > 0 ? formatLocal(new Date(ms)) : null;
  }
  return formatLocal(new Date(trimmed));
}

function build28DayActivity(
  seriesList: QuizSeriesSession[],
  fsrsCards: QcmFsrs6Card[],
  summaries: EditorSummaryItem[],
  streakDays: number,
  dailyActivityLog?: Record<string, number>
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
  for (const card of fsrsCards) bump(parseTimestampToDayKey(card.lastReviewAt), 2);
  for (const sum of summaries) bump(parseTimestampToDayKey(sum.updatedAt), 3);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const letters = ["D", "L", "M", "M", "J", "V", "S"];
  const cells: ActivityCell[] = [];

  for (let offset = 27; offset >= 0; offset--) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    const isoDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
      date.getDate()
    ).padStart(2, "0")}`;

    const logged =
      dailyActivityLog && typeof dailyActivityLog[isoDate] === "number"
        ? Math.max(0, dailyActivityLog[isoDate])
        : 0;
    let actions = Math.max(countsByDay.get(isoDate) || 0, logged);
    if (actions === 0 && streakDays > 0 && offset < Math.min(streakDays, 28)) actions = 1;
    const level: 0 | 1 | 2 | 3 = actions === 0 ? 0 : actions <= 3 ? 1 : actions <= 12 ? 2 : 3;

    cells.push({
      isoDate,
      dayLetter: letters[date.getDay()],
      shortDate: date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }),
      actions,
      level,
      isToday: offset === 0,
    });
  }
  return cells;
}

/** Palette des 7 thèmes partagée entre barre desktop et popover mobile (contraste sombre vérifié) */
const ThemeSwatchRow: React.FC<{ size?: "sm" | "md" }> = ({ size = "sm" }) => {
  const { studioTheme, setStudioTheme, resolvedMode } = useTheme();
  const reduced = Boolean(useReducedMotion());
  const isMd = size === "md";

  return (
    <>
      {STUDIO_THEMES.map((item) => {
        const active = studioTheme === item.id;
        const dotColor =
          resolvedMode === "dark" ? item.previewDark[3] : item.previewLight[3];
        return (
          <motion.button
            key={item.id}
            whileHover={reduced ? undefined : { scale: 1.15 }}
            whileTap={reduced ? undefined : { scale: 0.92 }}
            type="button"
            onClick={() => setStudioTheme(item.id)}
            title={item.name}
            aria-label={`Thème ${item.name}`}
            aria-pressed={active}
            className={cn(
              "flex items-center justify-center rounded-full border border-black/15 dark:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isMd ? "h-6 w-6" : "h-[18px] w-[18px]",
              active && "ring-2 ring-foreground ring-offset-2 ring-offset-card"
            )}
            style={{ backgroundColor: dotColor }}
          >
            {active && (
              <Check
                aria-hidden="true"
                className={cn(
                  "stroke-[3]",
                  isMd ? "h-3 w-3" : "h-2.5 w-2.5",
                  resolvedMode === "dark" ? "text-zinc-950" : "text-white"
                )}
              />
            )}
          </motion.button>
        );
      })}
    </>
  );
};

const StudioQuickMenu: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const navigate = useNavigate();
  const { studioTheme } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={compact ? "Thèmes et ateliers rapides" : "Tous les ateliers et thèmes du studio"}
          className={cn(
            "inline-flex items-center rounded-full border border-border/85 bg-card/90 font-medium text-foreground transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            compact ? "h-8 px-2.5 text-[11.5px] gap-1.5" : "h-9 px-3 text-[12.5px] gap-2"
          )}
        >
          {compact ? (
            <>
              <Palette className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <MoreHorizontal className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </>
          ) : (
            <>
              <span>Ateliers</span>
              <MoreHorizontal className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[min(92vw,340px)] rounded-2xl border border-border/90 bg-card/95 p-3 shadow-xl backdrop-blur-xl z-[70]"
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p className="px-1 text-[11px] font-medium text-muted-foreground">
              Raccourcis complets
            </p>
            <div className="grid grid-cols-2 gap-1">
              {STUDIO_SHORTCUTS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate(item.route);
                    }}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-foreground/90 transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {compact && (
            <div className="border-t border-border/75 pt-2.5 space-y-2">
              <div className="flex items-center justify-between px-1 text-[11px]">
                <span className="text-muted-foreground">Thème</span>
                <span className="font-medium">{STUDIO_THEME_MAP[studioTheme].name}</span>
              </div>
              <div className="flex items-center justify-between gap-1.5 px-1">
                <ThemeSwatchRow size="md" />
              </div>
            </div>
          )}

          <div className="border-t border-border/75 pt-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate("/settings?section=appearance");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Paramètres & Apparence</span>
            </button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const reduced = Boolean(useReducedMotion());
  const {
    level,
    totalXp,
    rankTitle,
    xpInCurrentLevel,
    xpRequiredForNextLevel,
    levelProgressPercent,
    streakDays,
    badges,
    unlockedBadges,
    stats: gamificationStats,
  } = useGamification();

  const [profile, setProfile] = useState<StudentProfileSN>(getSavedStudentProfile);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => {
    const saved = getSavedStudentProfile();
    return saved.avatarUrl || null;
  });
  const [planBadge, setPlanBadge] = useState(getActivePlanBadge);

  const [qcmSeries, setQcmSeries] = useState<QuizSeriesSession[]>(loadStoredQcmSeries);
  const [fsrsCards, setFsrsCards] = useState<QcmFsrs6Card[]>(() => loadFsrs6QcmQueue());
  const [summaries, setSummaries] = useState<EditorSummaryItem[]>(() => getLocalSummaries());
  const [courses, setCourses] = useState<StoredCourse[]>(() => getSavedCourses());
  const [dailyGoals, setDailyGoals] = useState<DailyGoalItem[]>(loadDailyGoals);

  const remoteSummariesRef = useRef<EditorSummaryItem[]>([]);
  const remoteCoursesRef = useRef<StoredCourse[]>([]);
  const workTabRefs = useRef<Record<WorkTabId, HTMLButtonElement | null>>({
    qcm: null,
    summaries: null,
    courses: null,
  });

  const [workTab, setWorkTab] = useState<WorkTabId>("qcm");
  const [addingGoal, setAddingGoal] = useState(false);
  const [newGoalText, setNewGoalText] = useState("");
  const [goalsMenuOpen, setGoalsMenuOpen] = useState(false);
  const [isBadgeModalOpen, setIsBadgeModalOpen] = useState(false);
  const [badgeModalSection, setBadgeModalSection] = useState<"dragon" | "distinctions">("dragon");

  const dueReviewCount = useMemo(() => getDueFsrs6QcmCards(fsrsCards).length, [fsrsCards]);
  const completedGoalsCount = useMemo(
    () => dailyGoals.filter((g) => g.done).length,
    [dailyGoals]
  );

  useEffect(() => {
    try {
      localStorage.setItem(`${DAILY_GOALS_PREFIX}${getTodayIsoKey()}`, JSON.stringify(dailyGoals));
    } catch {
      // ignore
    }
  }, [dailyGoals]);

  useEffect(() => {
    let cancelled = false;
    const mergeById = <T extends { id: string }>(
      localItems: T[],
      remoteItems: T[]
    ): T[] => {
      const byId = new Map(localItems.map((item) => [item.id, item]));
      for (const item of remoteItems) {
        if (!byId.has(item.id)) byId.set(item.id, item);
      }
      return Array.from(byId.values());
    };

    const syncLocal = () => {
      const nextProf = getSavedStudentProfile();
      setProfile(nextProf);
      setAvatarUrl(nextProf.avatarUrl || null);
      setPlanBadge(getActivePlanBadge());
      setQcmSeries(loadStoredQcmSeries());
      setFsrsCards(loadFsrs6QcmQueue());
      setSummaries(
        mergeById(
          getLocalSummaries(),
          filterOutTombstoned("summary", remoteSummariesRef.current)
        )
      );
      setCourses(
        mergeById(
          getSavedCourses(),
          filterOutTombstoned("course", remoteCoursesRef.current)
        )
      );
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

        if (sumRows?.length) {
          const mappedSummaries: EditorSummaryItem[] = sumRows.map((row) => ({
            id: row.id,
            title: row.title || "Synthèse de cours",
            subject: "Médecine",
            updatedAt: row.created_at || "Récent",
            wordCount: row.content ? row.content.split(/\s+/).length : 120,
            doctrineLabel: "Objectifs",
            htmlContent: row.content || "",
          }));
          remoteSummariesRef.current = filterOutTombstoned("summary", mappedSummaries);
          setSummaries(mergeById(getLocalSummaries(), remoteSummariesRef.current));
        }

        if (courseRows?.length) {
          const mappedCourses: StoredCourse[] = courseRows.map((row) => {
            const text = row.content || "";
            return {
              id: row.id,
              code: row.id.slice(0, 6).toUpperCase(),
              title: row.title || "Cours importé",
              subject: "Médecine",
              updatedAt: row.created_at || "Récent",
              wordCount: text ? text.split(/\s+/).length : 0,
              content: text,
              fileName: row.file_name || undefined,
            };
          });
          remoteCoursesRef.current = filterOutTombstoned("course", mappedCourses);
          setCourses(mergeById(getSavedCourses(), remoteCoursesRef.current));
        }
      } catch {
        // Offline fallback
      }
    };

    void hydrateRemote();
    window.addEventListener("hippocampus-profile-updated", syncLocal);
    window.addEventListener("hippocampus-stats-updated", syncLocal);
    window.addEventListener("dawjang_summaries_updated", syncLocal);
    window.addEventListener("dawjang_courses_updated", syncLocal);
    window.addEventListener("storage", syncLocal);
    return () => {
      cancelled = true;
      window.removeEventListener("hippocampus-profile-updated", syncLocal);
      window.removeEventListener("hippocampus-stats-updated", syncLocal);
      window.removeEventListener("dawjang_summaries_updated", syncLocal);
      window.removeEventListener("dawjang_courses_updated", syncLocal);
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

  const latestSeries = qcmSeries[0];
  const latestSeriesProgress = useMemo(
    () => (latestSeries ? computeSeriesProgress(latestSeries) : null),
    [latestSeries]
  );

  const dailyActivityLog = gamificationStats?.metrics?.dailyActivityLog;
  const activity28d = useMemo(
    () => build28DayActivity(qcmSeries, fsrsCards, summaries, streakDays, dailyActivityLog),
    [qcmSeries, fsrsCards, summaries, streakDays, dailyActivityLog]
  );
  const activeDaysCount = useMemo(
    () => activity28d.filter((c) => c.actions > 0).length,
    [activity28d]
  );

  const handleWorkTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, current: WorkTabId) => {
    const idx = WORK_TAB_ORDER.indexOf(current);
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % WORK_TAB_ORDER.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + WORK_TAB_ORDER.length) % WORK_TAB_ORDER.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = WORK_TAB_ORDER.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const nextId = WORK_TAB_ORDER[nextIdx];
      setWorkTab(nextId);
      workTabRefs.current[nextId]?.focus();
    }
  };

  const handleToggleGoal = (id: string) => {
    const targetGoal = dailyGoals.find((g) => g.id === id);
    const becomingDone = targetGoal ? !targetGoal.done : false;
    const nextGoals = dailyGoals.map((g) => (g.id === id ? { ...g, done: !g.done } : g));
    setDailyGoals(nextGoals);

    if (becomingDone && targetGoal) {
      recordStudyAction({ type: "daily_goal_completed", label: targetGoal.label });
      if (nextGoals.length >= 2 && nextGoals.every((g) => g.done)) {
        fireConfettiGeyser("combo");
        recordStudyAction({
          type: "daily_protocol_clear",
          label: "Objectifs du jour 100 % complétés",
        });
      }
    }
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newGoalText.trim();
    if (!cleaned) return;
    setDailyGoals((prev) => [...prev, { id: `goal-${Date.now()}`, label: cleaned, done: false }]);
    setNewGoalText("");
    setAddingGoal(false);
  };

  const handleClickActivityCell = (cell: ActivityCell) => {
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
          ? "Journée calme. Deux séries aujourd'hui et on relance la dynamique !"
          : cell.actions >= 5
          ? "Excellente séance ce jour-là ! C'est ce rythme qui paie."
          : "Journée active enregistrée. La régularité fait la différence.",
      xpDelta: 0,
      soundCue: cell.actions === 0 ? "skeptical" : "proud",
    });
  };

  const handleStartReview = () => navigate("/qcm", { state: { startFsrs: true } });

  const goalsPct =
    dailyGoals.length > 0 ? completedGoalsCount / dailyGoals.length : 0;

  const recentWorkContent = (
    <>
      {workTab === "qcm" &&
        (qcmSeries.length === 0 ? (
          <div className="px-6 py-11 text-center space-y-3">
            <p className="text-[14px] font-medium text-foreground">
              Aucune série QCM pour l’instant
            </p>
            <p className="mx-auto max-w-sm text-[12.5px] text-muted-foreground">
              Importez un cours pour lancer votre premier entraînement.
            </p>
            <button
              type="button"
              onClick={() => navigate("/qcm")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-foreground px-4 text-[12.5px] font-medium text-background hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Créer une série</span>
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-border/65">
            {qcmSeries.slice(0, 5).map((series) => {
              const stats = computeSeriesProgress(series);
              return (
                <li key={series.id}>
                  <button
                    type="button"
                    onClick={() =>
                      navigate("/qcm", { state: { openSeriesId: series.id } })
                    }
                    className="group flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-secondary/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-[13.5px] font-medium text-foreground truncate group-hover:text-primary transition-colors">
                          {series.displayTitle || series.courseRootTitle || "Série QCM"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 text-[11.5px] text-muted-foreground">
                        <span
                          className={cn(
                            "font-medium",
                            series.isCompetitionLevel
                              ? "text-primary"
                              : "text-foreground/75"
                          )}
                        >
                          {series.isFsrsReviewSession
                            ? "Révision ciblée"
                            : series.isCompetitionLevel
                            ? "Concours"
                            : "Entraînement"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <div className="hidden sm:block h-1 w-16 overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{
                              width: `${Math.max(5, stats.completionPct)}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono tabular-nums">
                          {stats.answered}/{stats.total}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatCourseDate(series.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {stats.scorePct !== null && (
                        <span className="rounded-lg bg-secondary/80 px-2 py-0.5 font-mono text-[11.5px] font-semibold text-foreground tabular-nums">
                          {stats.scorePct}%
                        </span>
                      )}
                      <ArrowUpRight
                        className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        ))}

      {workTab === "summaries" &&
        (summaries.length === 0 ? (
          <div className="px-6 py-11 text-center space-y-3">
            <p className="text-[14px] font-medium text-foreground">
              Aucune synthèse enregistrée
            </p>
            <button
              type="button"
              onClick={() => navigate("/summaries/new")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-foreground px-4 text-[12.5px] font-medium text-background hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nouvelle synthèse</span>
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-border/65">
            {summaries.slice(0, 5).map((sum) => (
              <li key={sum.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/summary/${sum.id}`)}
                  className="group flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-secondary/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-[13.5px] font-medium text-foreground truncate group-hover:text-primary transition-colors">
                      {sum.title || "Synthèse de cours"}
                    </p>
                    <p className="text-[11.5px] text-muted-foreground truncate">
                      {sum.subject || "Médecine"} · {formatCourseDate(sum.updatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {(sum.wordCount ?? 0).toLocaleString("fr-FR")} mots
                    </span>
                    <ArrowUpRight
                      className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ))}

      {workTab === "courses" &&
        (courses.length === 0 ? (
          <div className="px-6 py-11 text-center space-y-3">
            <p className="text-[14px] font-medium text-foreground">
              Votre bibliothèque est vide
            </p>
            <button
              type="button"
              onClick={() => navigate("/library")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-foreground px-4 text-[12.5px] font-medium text-background hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Importer un cours</span>
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-border/65">
            {courses.slice(0, 5).map((course) => (
              <li key={course.id}>
                <button
                  type="button"
                  onClick={() => navigate("/library")}
                  className="group flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-secondary/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-[13.5px] font-medium text-foreground truncate group-hover:text-primary transition-colors">
                      {course.title || "Cours importé"}
                    </p>
                    <p className="text-[11.5px] text-muted-foreground truncate">
                      {course.subject || "Médecine"} · {formatCourseDate(course.updatedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {(course.wordCount ?? 0).toLocaleString("fr-FR")} mots
                    </span>
                    <ArrowUpRight
                      className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ))}
    </>
  );

  const addGoalFormContent = (
    <div className="flex items-center gap-2 px-4 py-2.5">
      <input
        id="dashboard-new-goal-input"
        name="newDailyGoal"
        type="text"
        value={newGoalText}
        onChange={(e) => setNewGoalText(e.target.value)}
        placeholder="Ajouter un objectif..."
        aria-label="Nouvel objectif du jour"
        autoFocus
        className="min-w-0 flex-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <button
        type="submit"
        className="h-8 rounded-lg bg-foreground px-3 text-[12px] font-medium text-background hover:opacity-90 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Ajouter
      </button>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-background text-foreground pb-6 md:pb-14 selection:bg-primary/15 selection:text-primary">
      <div className="mx-auto w-full max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-5">
        {/* BARRE SUPÉRIEURE VALIDÉE : PROFIL + 7 PASTILLES THÈMES + ATELIERS */}
        <motion.div
          role="region"
          aria-label="Profil et thèmes du studio"
          initial={reduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduced ? { duration: 0 } : { duration: 0.28, ease: EASE_OUT_EXPO }}
          className="flex items-center justify-between gap-3"
        >
          {/* Desktop : Pilule profil + plan */}
          <button
            type="button"
            onClick={() => navigate("/settings")}
            aria-label="Modifier votre profil"
            className="hidden md:flex group items-center gap-2.5 rounded-full border border-border/80 bg-card/90 py-1 pl-1 pr-3.5 transition-colors hover:border-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="relative flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-secondary text-[11px] font-semibold">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile.fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{getInitials(profile.fullName)}</span>
              )}
              <PlanTierIconBadge
                tier={planBadge.tier}
                size="xs"
                className="absolute -bottom-0.5 -right-0.5 ring-1 ring-card"
              />
            </span>
            <span className="text-[12.5px] font-medium text-foreground truncate max-w-[180px]">
              {profile.fullName}
            </span>
            <span className="font-mono text-[10.5px] text-muted-foreground">
              {planBadge.planName}
            </span>
          </button>

          {/* Mobile : Plan discret à gauche + menu thèmes/ateliers à droite */}
          <span className="md:hidden font-mono text-[11px] font-medium text-muted-foreground">
            {planBadge.planName}
          </span>

          <div className="flex items-center gap-2.5">
            <div
              aria-label="Changer la palette du Studio"
              className="hidden sm:flex items-center gap-1.5 rounded-full border border-border/80 bg-card/90 px-2.5 py-1.5"
            >
              <ThemeSwatchRow size="sm" />
            </div>

            <div className="hidden sm:block">
              <StudioQuickMenu />
            </div>
            <div className="sm:hidden">
              <StudioQuickMenu compact />
            </div>
          </div>
        </motion.div>

        {/* BENTO LIGNE 1 (8 / 4) : SÉANCE DU JOUR + RYTHME & COMPAGNON */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduced ? { duration: 0 } : { duration: 0.38, delay: 0.04, ease: EASE_OUT_EXPO }
          }
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
        >
          <div className="lg:col-span-8 min-w-0">
            <SessionFocusCard
              dueReviewCount={dueReviewCount}
              qcmSeriesCount={qcmSeries.length}
              averageQcmScore={averageQcmScore}
              summariesCount={summaries.length}
              coursesCount={courses.length}
              latestSeries={latestSeries}
              latestSeriesProgress={latestSeriesProgress}
              onStartReview={handleStartReview}
            />
          </div>

          <div className="lg:col-span-4 min-w-0">
            <MomentumCompanionCard
              activity28d={activity28d}
              activeDaysCount={activeDaysCount}
              dueReviewCount={dueReviewCount}
              streakDays={streakDays}
              level={level}
              totalXp={totalXp}
              rankTitle={rankTitle}
              xpInCurrentLevel={xpInCurrentLevel}
              xpRequiredForNextLevel={xpRequiredForNextLevel}
              levelProgressPercent={levelProgressPercent}
              unlockedBadgesCount={unlockedBadges.length}
              totalBadgesCount={badges.length}
              onClickActivityCell={handleClickActivityCell}
              onOpenBadges={(sec) => {
                setBadgeModalSection(sec || "dragon");
                setIsBadgeModalOpen(true);
              }}
            />
          </div>
        </motion.div>

        {/* BENTO LIGNE 2 (7 / 5) : TRAVAUX RÉCENTS + OBJECTIFS DU JOUR */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reduced ? { duration: 0 } : { duration: 0.4, delay: 0.1, ease: EASE_OUT_EXPO }
          }
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
        >
          {/* GAUCHE (7 COLS) : TRAVAUX RÉCENTS */}
          <section
            aria-label="Travaux récents"
            className="lg:col-span-7 rounded-[22px] border border-border/80 bg-card overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)] min-w-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/75 px-5 py-3.5">
              <div className="flex items-center gap-3">
                <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-foreground">
                  Travaux récents
                </h2>

                <div
                  role="tablist"
                  aria-label="Filtrer par type"
                  className="inline-flex items-center rounded-xl border border-border/80 bg-secondary/50 p-0.5"
                >
                  {(
                    [
                      { id: "qcm", label: "QCM", count: qcmSeries.length },
                      { id: "summaries", label: "Synthèses", count: summaries.length },
                      { id: "courses", label: "Cours", count: courses.length },
                    ] as const
                  ).map((tab) => {
                    const active = workTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        id={`dashboard-work-tab-${tab.id}`}
                        ref={(el) => {
                          workTabRefs.current[tab.id] = el;
                        }}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        aria-controls={`dashboard-work-panel-${tab.id}`}
                        tabIndex={active ? 0 : -1}
                        onClick={() => setWorkTab(tab.id)}
                        onKeyDown={(e) => handleWorkTabKeyDown(e, tab.id)}
                        className={cn(
                          "relative inline-flex items-center gap-1.5 rounded-[9px] px-2.5 py-1 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          active
                            ? "text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="recent-work-pill"
                            transition={
                              reduced
                                ? { duration: 0 }
                                : { type: "spring", stiffness: 420, damping: 32 }
                            }
                            className="absolute inset-0 rounded-[9px] bg-card shadow-2xs ring-1 ring-border/70"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                        <span className="relative z-10 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  navigate(
                    workTab === "qcm"
                      ? "/qcm"
                      : workTab === "summaries"
                      ? "/summaries"
                      : "/library",
                    workTab === "qcm" ? { state: { initialStage: "library" } } : undefined
                  )
                }
                className="hidden sm:inline-flex items-center gap-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Tout voir</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {reduced ? (
              <div
                key={workTab}
                id={`dashboard-work-panel-${workTab}`}
                role="tabpanel"
                aria-labelledby={`dashboard-work-tab-${workTab}`}
              >
                {recentWorkContent}
              </div>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={workTab}
                  id={`dashboard-work-panel-${workTab}`}
                  role="tabpanel"
                  aria-labelledby={`dashboard-work-tab-${workTab}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.15 }}
                >
                  {recentWorkContent}
                </motion.div>
              </AnimatePresence>
            )}
          </section>

          {/* DROITE (5 COLS) : OBJECTIFS DU JOUR */}
          <section
            aria-label="Objectifs du jour"
            className="lg:col-span-5 rounded-[22px] border border-border/80 bg-card overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)] min-w-0"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border/75 px-5 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {/* Mini anneau SVG d'avancement quotidien */}
                <svg viewBox="0 0 24 24" className="h-5 w-5 -rotate-90 shrink-0" aria-hidden="true">
                  <circle
                    cx="12"
                    cy="12"
                    r="9"
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.14"
                    strokeWidth="2.5"
                  />
                  <motion.circle
                    cx="12"
                    cy="12"
                    r="9"
                    fill="none"
                    stroke="hsl(var(--primary))"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={56.55}
                    initial={{ strokeDashoffset: 56.55 * (1 - goalsPct) }}
                    animate={{ strokeDashoffset: 56.55 * (1 - goalsPct) }}
                    transition={
                      reduced ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 28 }
                    }
                  />
                </svg>

                <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-foreground truncate">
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
                  aria-label="Ajouter un objectif"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>

                <Popover open={goalsMenuOpen} onOpenChange={setGoalsMenuOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="Options des objectifs"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" sideOffset={6} className="w-52 rounded-xl p-1.5 z-[60]">
                    <button
                      type="button"
                      onClick={() => {
                        setDailyGoals((prev) => prev.filter((g) => !g.done));
                        setGoalsMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      <span>Réinitialiser</span>
                    </button>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {reduced ? (
              addingGoal ? (
                <form
                  onSubmit={handleAddGoal}
                  className="overflow-hidden border-b border-border/75 bg-secondary/30"
                >
                  {addGoalFormContent}
                </form>
              ) : null
            ) : (
              <AnimatePresence initial={false}>
                {addingGoal && (
                  <motion.form
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    onSubmit={handleAddGoal}
                    className="overflow-hidden border-b border-border/75 bg-secondary/30"
                  >
                    {addGoalFormContent}
                  </motion.form>
                )}
              </AnimatePresence>
            )}

            {dailyGoals.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-3">
                <p className="text-[13px] font-medium text-foreground">
                  Tous vos objectifs sont terminés.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingGoal(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-[12px] font-medium text-background hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ajouter un objectif</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDailyGoals(DEFAULT_DAILY_GOALS)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[12px] font-medium text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Réinitialiser</span>
                  </button>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-border/60">
                {dailyGoals.map((goal) => (
                  <li
                    key={goal.id}
                    className="group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-secondary/30"
                  >
                    <motion.button
                      whileTap={reduced ? undefined : { scale: 0.86 }}
                      type="button"
                      role="checkbox"
                      aria-checked={goal.done}
                      aria-label={goal.label}
                      onClick={() => handleToggleGoal(goal.id)}
                      className={cn(
                        "flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        goal.done
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card hover:border-foreground/45"
                      )}
                    >
                      <svg
                        viewBox="0 0 14 14"
                        aria-hidden="true"
                        className="h-2.5 w-2.5 fill-none stroke-current stroke-[2.6]"
                      >
                        <motion.path
                          d="M2.5 7.5L5.5 10.5L11.5 3.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={false}
                          animate={{
                            pathLength: goal.done ? 1 : 0,
                            opacity: goal.done ? 1 : 0,
                          }}
                          transition={{ duration: reduced ? 0 : 0.2 }}
                        />
                      </svg>
                    </motion.button>

                    <button
                      type="button"
                      onClick={() =>
                        goal.route ? navigate(goal.route) : handleToggleGoal(goal.id)
                      }
                      className={cn(
                        "min-w-0 flex-1 text-left text-[13.5px] leading-snug transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        goal.done
                          ? "line-through text-muted-foreground"
                          : "text-foreground group-hover:text-primary"
                      )}
                    >
                      {goal.label}
                    </button>

                    {!goal.route ? (
                      <button
                        type="button"
                        onClick={() =>
                          setDailyGoals((prev) => prev.filter((g) => g.id !== goal.id))
                        }
                        aria-label="Supprimer cet objectif"
                        className="[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 p-1 text-muted-foreground hover:text-destructive transition-opacity rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition-opacity"
                        aria-hidden="true"
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </motion.div>
      </div>

      <BadgeDisplayModal
        isOpen={isBadgeModalOpen}
        onClose={() => setIsBadgeModalOpen(false)}
        initialSection={badgeModalSection}
      />
    </div>
  );
};

export default Dashboard;
