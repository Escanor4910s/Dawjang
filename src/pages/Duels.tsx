// src/pages/Duels.tsx
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { untypedTable } from "@/lib/untypedDb";
import {
  Swords,
  Trophy,
  Zap,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Radio,
  Timer,
  BookOpen,
  Wifi,
  Crosshair,
  LogOut,
  Loader2,
  Bot,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { getSavedQuizDecks, type QuizDeck, type QuizQuestion as LegacyQuizQuestion } from "./Quiz";
import { useDuel, type DuelQuestion } from "@/hooks/useDuel";
import { useHideMobileBottomNav } from "@/contexts/MobileChromeContext";
import { MobileActionDock } from "@/components/mobile/MobileActionDock";
import { ShareVictoryCard } from "@/components/mobile/ShareVictoryCard";
import type { QuizSeriesSession } from "@/types/quiz";
import {
  getSavedStudentProfile,
  type StudentProfileSN,
  formatFullStudyLevel,
} from "@/lib/studentProfile";
import {
  getStoredUserStats,
  type UserStatsState,
  resolveUserPlanBadge,
  syncUserProfileWithBackend,
} from "@/components/UserAvatar";
import { recordStudyAction } from "@/hooks/useGamification";
import {
  DuelIntroClash,
  DuelLiveMomentumHud,
  emitDuelArenaVerdict,
} from "@/components/duel/DuelArenaChoreography";
import { DawJangDragonIcon } from "@/components/landing/HippocampusLogo";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface RealLeaderboardEntry {
  id: string;
  name: string;
  level: number;
  studyLevel: string;
  plan: string;
  avatarUrl?: string | null;
  elo: number;
  wins: number;
  isCurrentUser?: boolean;
}

interface ArenaCompetitorProfile {
  name: string;
  initials: string;
  avatarUrl?: string | null;
  lv: number;
  plan: string;
  studyLevel: string;
  elo: number;
}

const ELO_STORAGE_KEY = "hippocampus_real_duel_stats_v1";
const QCM_SERIES_STORAGE_KEY = "dawjang_qcm_series_v2";

function loadStudioSeriesAsDecks(): QuizDeck[] {
  try {
    const raw = localStorage.getItem(QCM_SERIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QuizSeriesSession[];
    if (!Array.isArray(parsed)) return [];

    const mapped: QuizDeck[] = [];
    for (const series of parsed) {
      if (!series || !Array.isArray(series.questions) || series.questions.length === 0) continue;
      const questions: LegacyQuizQuestion[] = [];
      for (const q of series.questions) {
        if (!q || !q.stem || !Array.isArray(q.options) || q.options.length < 2) continue;
        const correctSet = new Set<string>(
          Array.isArray(q.correctLetters) && q.correctLetters.length > 0
            ? q.correctLetters
            : q.correctLetter
            ? [q.correctLetter]
            : []
        );
        const options = q.options.map((opt, idx) => ({
          id: `${q.id}-${opt.letter || idx}`,
          label: opt.letter || String.fromCharCode(65 + idx),
          text: opt.text,
          isCorrect: correctSet.has(opt.letter),
        }));
        if (!options.some((o) => o.isCorrect)) continue;
        questions.push({
          id: q.id,
          question: q.stem,
          options,
          explanation: q.globalExplanation || "",
          subject: series.folderName || series.courseRootTitle || "Médecine",
        });
      }
      if (questions.length > 0) {
        mapped.push({
          id: `studio-${series.id}`,
          title: series.displayTitle || series.courseRootTitle || "Série QCM",
          subject: series.folderName || "Médecine",
          createdAt: series.createdAt || "Atelier QCM",
          questions,
        });
      }
    }
    return mapped;
  } catch {
    return [];
  }
}

function deckToDuelQuestions(deck: QuizDeck): DuelQuestion[] {
  return deck.questions
    .map((q) => {
      const opts = (q.options || []).map((o) => o.text).filter(Boolean);
      const right = (q.options || []).find((o) => o.isCorrect)?.text || opts[0] || "";
      return {
        question: q.question,
        options: opts,
        correct_answer: right,
        explanation: q.explanation || "",
      };
    })
    .filter((q) => q.question && q.options.length >= 2 && q.correct_answer);
}

function SidebarStylePlayerBadge({
  player,
  statusLabel,
  isReady = true,
  align = "left",
}: {
  player: ArenaCompetitorProfile;
  statusLabel?: string;
  isReady?: boolean;
  align?: "left" | "right";
}) {
  const planClass =
    player.plan === "PROF"
      ? "bg-amber-600 text-white"
      : player.plan === "PRO"
      ? "bg-primary text-primary-foreground"
      : "bg-secondary text-secondary-foreground border border-border";

  return (
    <div
      className={cn(
        "relative rounded-2xl border p-4 transition-colors duration-200 bg-card shadow-sm",
        isReady ? "border-primary/40" : "border-border",
        align === "right" && "sm:text-right"
      )}
    >
      <div
        className={cn(
          "flex items-center gap-3.5",
          align === "right" && "sm:flex-row-reverse"
        )}
      >
        <div className="relative h-12 w-12 shrink-0">
          {player.avatarUrl ? (
            <img
              src={player.avatarUrl}
              alt={player.name}
              className="h-12 w-12 rounded-2xl object-cover border border-border"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-foreground text-background font-bold text-sm">
              {player.initials}
            </div>
          )}

          <span className="absolute -top-1.5 -right-2 z-10 inline-flex items-center px-1.5 py-0.5 rounded-full bg-secondary border border-border font-mono text-[9px] font-bold text-foreground">
            LV.{player.lv}
          </span>

          <span
            className={cn(
              "absolute -bottom-1.5 -right-2 z-10 inline-flex items-center px-1.5 py-0.5 rounded-full font-mono text-[8px] font-bold uppercase tracking-wider ring-2 ring-card",
              planClass
            )}
          >
            {player.plan}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "flex items-center gap-2",
              align === "right" && "sm:justify-end"
            )}
          >
            <span className="text-sm font-semibold text-foreground truncate">
              {player.name}
            </span>
          </div>
          <p className="text-xs text-muted-foreground truncate">
            {player.studyLevel} ·{" "}
            <strong className="font-mono text-foreground tabular-nums">{player.elo} ELO</strong>
          </p>
          {statusLabel && (
            <span className="mt-1 inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {statusLabel}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Duels() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { createDuel, joinDuel, loading: duelRpcLoading } = useDuel();

  const [view, setView] = useState<"lobby" | "arena" | "result">("lobby");
  const [introClashOpen, setIntroClashOpen] = useState(false);
  useHideMobileBottomNav(view === "arena");

  const [availableDecks, setAvailableDecks] = useState<QuizDeck[]>(() => [
    ...loadStudioSeriesAsDecks(),
    ...getSavedQuizDecks(),
  ]);
  const [selectedDeckId, setSelectedDeckId] = useState<string>("");
  const [selectedTimePerQuestion, setSelectedTimePerQuestion] = useState<number>(() => {
    return getSavedStudentProfile().defaultDuelTimer || 30;
  });

  const [myProfile, setMyProfile] = useState<StudentProfileSN>(getSavedStudentProfile);
  const [myStats, setMyStats] = useState<UserStatsState>(getStoredUserStats);
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem("hippocampus_user_avatar_url");
    } catch {
      return null;
    }
  });
  const [myElo, setMyElo] = useState<number>(1325);
  const [myWins, setMyWins] = useState<number>(0);
  const [lastEloDelta, setLastEloDelta] = useState<number>(0);
  const [realPlayers, setRealPlayers] = useState<RealLeaderboardEntry[]>([]);

  // Modal de lancement (Duel en direct vs Chrono Solo)
  const [matchmakingModalOpen, setMatchmakingModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState<"choose_mode" | "join_code">("choose_mode");
  const [joinRoomInput, setJoinRoomInput] = useState("");
  const [connectedOpponent, setConnectedOpponent] =
    useState<ArenaCompetitorProfile | null>(null);

  // États du combat Solo Chrono
  const [activeDeck, setActiveDeck] = useState<QuizDeck | null>(null);
  const [round, setRound] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [myScore, setMyScore] = useState(0);
  const [oppScore, setOppScore] = useState(0);
  const [myCombo, setMyCombo] = useState(0);
  const [myHp, setMyHp] = useState(100);
  const [oppHp, setOppHp] = useState(100);
  const [pickedOptionId, setPickedOptionId] = useState<string | null>(null);

  const loadAllUserQuizzes = useCallback(async () => {
    const decks: QuizDeck[] = [...loadStudioSeriesAsDecks()];
    const pushUnique = (item: QuizDeck) => {
      if (
        item &&
        item.title &&
        Array.isArray(item.questions) &&
        item.questions.length > 0 &&
        !decks.some((d) => d.id === item.id || d.title === item.title)
      ) {
        decks.push(item);
      }
    };

    getSavedQuizDecks().forEach(pushUnique);

    const possibleKeys = [
      "hippocampus_saved_quizzes_v1",
      "saved_quizzes",
      "quizzes",
      "user_quizzes",
    ];
    possibleKeys.forEach((k) => {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((item: QuizDeck) => pushUnique(item));
        }
      } catch {
        // Ignore malformed cache
      }
    });

    try {
      const { data: sbQuizzes } = await untypedTable("quizzes").select("*").limit(50);
      if (sbQuizzes && Array.isArray(sbQuizzes) && sbQuizzes.length > 0) {
        sbQuizzes.forEach((row: Record<string, unknown>) => {
          const rawQ =
            typeof row.questions === "string"
              ? JSON.parse(row.questions)
              : row.questions;
          if (Array.isArray(rawQ) && rawQ.length > 0) {
            pushUnique({
              id: String(row.id),
              title: String(row.title || row.name || "QCM"),
              subject: String(row.subject || row.category || row.title || "QCM"),
              createdAt: "Banque QCM",
              questions: rawQ as LegacyQuizQuestion[],
            });
          }
        });
      }
    } catch {
      // Fallback sur les QCM locaux
    }

    setAvailableDecks(decks);
    if (decks.length > 0) {
      setSelectedDeckId((prev) =>
        prev && decks.some((d) => d.id === prev) ? prev : decks[0].id
      );
    }
  }, []);

  useEffect(() => {
    loadAllUserQuizzes();

    const syncProfileData = () => {
      const p = getSavedStudentProfile();
      const st = getStoredUserStats();
      setMyProfile(p);
      setMyStats(st);
      try {
        const photo = p.avatarUrl || localStorage.getItem("hippocampus_user_avatar_url");
        setMyAvatarUrl(photo);
      } catch {
        setMyAvatarUrl(p.avatarUrl || null);
      }
      if (p.defaultDuelTimer) {
        setSelectedTimePerQuestion(p.defaultDuelTimer);
      }
    };

    window.addEventListener("hippocampus-profile-updated", syncProfileData);
    window.addEventListener("hippocampus-stats-updated", syncProfileData);

    syncUserProfileWithBackend().then((res) => {
      if (res) {
        setMyProfile(res.profile);
        setMyStats(res.stats);
        if (res.profile.avatarUrl) setMyAvatarUrl(res.profile.avatarUrl);
      }
    });

    const userStats = getStoredUserStats();
    let storedDuel = { elo: 1200 + userStats.level * 25, wins: 0 };
    try {
      const raw = localStorage.getItem(ELO_STORAGE_KEY);
      if (raw) storedDuel = JSON.parse(raw);
    } catch {
      // keep default
    }
    setMyElo(storedDuel.elo);
    setMyWins(storedDuel.wins);

    const loadRealLeaderboard = async () => {
      const profile = getSavedStudentProfile();
      const planBadge = resolveUserPlanBadge(userStats);
      let avatarUrl: string | null = null;
      try {
        avatarUrl = localStorage.getItem("hippocampus_user_avatar_url");
      } catch {
        avatarUrl = null;
      }

      const currentUserEntry: RealLeaderboardEntry = {
        id: "current-user",
        name: profile.fullName,
        level: userStats.level,
        studyLevel: formatFullStudyLevel(profile.studyLevel),
        plan: planBadge.label,
        avatarUrl,
        elo: storedDuel.elo,
        wins: storedDuel.wins,
        isCurrentUser: true,
      };

      try {
        const { data } = await untypedTable("profiles")
          .select("id, full_name, username, level, xp, study_level, avatar_url, plan")
          .limit(20);

        if (data && Array.isArray(data) && data.length > 0) {
          const mapped: RealLeaderboardEntry[] = data
            .filter((row: Record<string, unknown>) => Boolean(row.full_name || row.username))
            .map((row: Record<string, unknown>) => {
              const rowBadge = resolveUserPlanBadge(null, String(row.plan || ""));
              return {
                id: String(row.id),
                name: String(row.full_name || row.username),
                level: Number(row.level || 1),
                studyLevel: formatFullStudyLevel(String(row.study_level || "")),
                plan: rowBadge.label,
                avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
                elo: 1150 + Number(row.xp || 150),
                wins: Math.floor(Number(row.xp || 0) / 200),
              };
            });

          const others = mapped.filter(
            (p) => (p.name || "").toLowerCase() !== (profile.fullName || "").toLowerCase()
          );
          setRealPlayers([currentUserEntry, ...others].sort((a, b) => b.elo - a.elo));
          return;
        }
      } catch {
        // Fallback utilisateur connecté
      }

      setRealPlayers([currentUserEntry]);
    };

    loadRealLeaderboard();

    return () => {
      window.removeEventListener("hippocampus-profile-updated", syncProfileData);
      window.removeEventListener("hippocampus-stats-updated", syncProfileData);
    };
  }, [loadAllUserQuizzes]);

  const selectedDeckObj = useMemo(
    () => availableDecks.find((d) => d.id === selectedDeckId) || availableDecks[0] || null,
    [availableDecks, selectedDeckId]
  );

  const planBadge = resolveUserPlanBadge(myStats);

  const myCompetitorProfile: ArenaCompetitorProfile = useMemo(
    () => ({
      name: myProfile.fullName,
      initials:
        myProfile.fullName
          .split(" ")
          .map((n) => n[0])
          .join("")
          .substring(0, 2)
          .toUpperCase() || "DJ",
      avatarUrl: myAvatarUrl,
      lv: myStats.level,
      plan: planBadge.label,
      studyLevel: formatFullStudyLevel(myProfile.studyLevel),
      elo: myElo,
    }),
    [myProfile, myAvatarUrl, myStats.level, planBadge.label, myElo]
  );

  const handleSelectOption = useCallback(
    (optId: string, isCorrect: boolean) => {
      if (pickedOptionId !== null) return;
      setPickedOptionId(optId);

      const speedBonus = Math.round((timeLeft / Math.max(1, selectedTimePerQuestion)) * 60);

      if (isCorrect) {
        const nextCombo = myCombo + 1;
        setMyCombo(nextCombo);
        const pts = 120 + speedBonus + (nextCombo > 1 ? nextCombo * 25 : 0);
        setMyScore((s) => s + pts);
        setOppHp((hp) => Math.max(0, hp - 34));
      } else {
        setMyCombo(0);
        setMyHp((hp) => Math.max(0, hp - 30));
      }

      const oppHit = Math.random() > 0.42;
      if (oppHit) {
        setOppScore((s) => s + 110 + Math.floor(Math.random() * 45));
        if (!isCorrect) setMyHp((hp) => Math.max(0, hp - 20));
      }
    },
    [pickedOptionId, timeLeft, selectedTimePerQuestion, myCombo]
  );

  // Chronomètre actif uniquement après fermeture de l'écran d'intro
  useEffect(() => {
    if (view !== "arena" || pickedOptionId !== null || introClashOpen) return;
    if (timeLeft <= 0) {
      handleSelectOption("TIMEOUT", false);
      return;
    }
    const timer = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [view, timeLeft, pickedOptionId, introClashOpen, handleSelectOption]);

  const handleProceedToModal = () => {
    if (!selectedDeckObj || selectedDeckObj.questions.length === 0) {
      toast({
        title: "Aucun QCM disponible",
        description: "Créez d'abord une série dans QCM pour lancer un duel.",
        variant: "destructive",
      });
      return;
    }
    setModalStep("choose_mode");
    setJoinRoomInput("");
    setMatchmakingModalOpen(true);
  };

  // Mode 1 : Créer un vrai salon multijoueur Supabase (/duel/:id)
  const handleCreateLiveDuel = async () => {
    if (!selectedDeckObj) return;
    const duelQuestions = deckToDuelQuestions(selectedDeckObj);
    if (duelQuestions.length === 0) {
      toast({
        title: "Format incompatible",
        description: "Cette série ne contient aucune question exploitable en duel.",
        variant: "destructive",
      });
      return;
    }
    const createdId = await createDuel(duelQuestions.length, duelQuestions, "qcm");
    if (createdId) {
      setMatchmakingModalOpen(false);
      navigate(`/duel/${createdId}`);
    }
  };

  // Mode 2 : Rejoindre un vrai salon multijoueur Supabase par code (/duel/:id)
  const handleJoinLiveDuel = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinRoomInput.trim().toUpperCase();
    if (!cleanCode) return;
    const joinedId = await joinDuel(cleanCode);
    if (joinedId) {
      setMatchmakingModalOpen(false);
      navigate(`/duel/${joinedId}`);
    }
  };

  // Mode 3 : Lancer un entraînement Chrono Solo (adversaire IA honnête)
  const handleLaunchSoloChrono = () => {
    if (!selectedDeckObj) return;
    setConnectedOpponent({
      name: "Chrono IA · Interne",
      initials: "IA",
      avatarUrl: null,
      lv: Math.max(1, myStats.level),
      plan: "IA",
      studyLevel: "Cadence chronométrée",
      elo: myElo,
    });
    setMatchmakingModalOpen(false);
    setActiveDeck(selectedDeckObj);
    setRound(0);
    setMyScore(0);
    setOppScore(0);
    setMyCombo(0);
    setMyHp(100);
    setOppHp(100);
    setPickedOptionId(null);
    setTimeLeft(selectedTimePerQuestion);
    setView("arena");
    setIntroClashOpen(true);
  };

  const handleNextRound = () => {
    if (!activeDeck) return;
    if (round + 1 < activeDeck.questions.length) {
      setRound((r) => r + 1);
      setPickedOptionId(null);
      setTimeLeft(selectedTimePerQuestion);
      return;
    }

    const won = myScore > oppScore;
    const tied = myScore === oppScore;
    const eloDelta = won ? 24 : tied ? 0 : -14;
    const nextElo = Math.max(1000, myElo + eloDelta);
    const nextWins = won ? myWins + 1 : myWins;

    setLastEloDelta(eloDelta);
    setMyElo(nextElo);
    setMyWins(nextWins);
    try {
      localStorage.setItem(
        ELO_STORAGE_KEY,
        JSON.stringify({ elo: nextElo, wins: nextWins })
      );
    } catch {
      // ignore quota error
    }

    const preStats = getStoredUserStats();
    const duelXpReward = won ? 95 : 35;
    emitDuelArenaVerdict({
      myScore,
      opponentScore: oppScore,
      opponentName: connectedOpponent?.name || "Chrono IA",
      level: preStats.level || 1,
      rankTitle: preStats.rankTitle || "Auditeur Libre",
      xpDelta: duelXpReward,
    });
    recordStudyAction({
      type: "duel_complete",
      won,
      label: activeDeck.title,
      subjectKey: activeDeck.subject,
      deferVerdictToPage: true,
    });

    setRealPlayers((prev) =>
      prev
        .map((p) => (p.isCurrentUser ? { ...p, elo: nextElo, wins: nextWins } : p))
        .sort((a, b) => b.elo - a.elo)
    );

    setView("result");
  };

  const handleExitArena = () => {
    setIntroClashOpen(false);
    setPickedOptionId(null);
    setView("lobby");
  };

  const currentQuestion = activeDeck?.questions[round];
  const wonResult = myScore > oppScore;
  const tiedResult = myScore === oppScore;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20">
      {/* En-tête sobre & télémétrie joueur */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
              <DawJangDragonIcon className="h-8 w-8 text-foreground" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground tracking-tight">
                Arène des duels
              </h1>
              <p className="text-sm text-muted-foreground max-w-xl leading-relaxed">
                Défiez un confrère en temps réel avec un code de salle, ou testez vos réflexes en Chrono Solo sur vos QCM.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2.5 rounded-xl border border-border bg-background/70 px-3 py-2">
              <div className="relative h-9 w-9 shrink-0">
                {myAvatarUrl ? (
                  <img
                    src={myAvatarUrl}
                    alt={myProfile.fullName}
                    className="h-9 w-9 rounded-lg object-cover border border-border"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-foreground text-background font-bold text-xs">
                    {myCompetitorProfile.initials}
                  </div>
                )}
                <span className="absolute -top-1.5 -right-2 rounded-full bg-secondary border border-border px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-foreground">
                  LV.{myStats.level}
                </span>
              </div>
              <div className="pr-1">
                <span className="text-xs font-semibold text-foreground block leading-tight">
                  {myProfile.fullName}
                </span>
                <span className="text-[11px] text-muted-foreground block">
                  {formatFullStudyLevel(myProfile.studyLevel)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2 text-center min-w-[88px]">
              <span className="font-mono text-[10px] font-semibold text-muted-foreground block">
                Cote ELO
              </span>
              <span className="font-mono text-xl font-bold text-primary tabular-nums">
                {myElo}
              </span>
            </div>

            <div className="rounded-xl border border-border bg-secondary/40 px-3.5 py-2 text-center min-w-[82px]">
              <span className="font-mono text-[10px] font-semibold text-muted-foreground block">
                Victoires
              </span>
              <span className="font-mono text-xl font-bold text-foreground tabular-nums">
                {myWins}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* VUE LOBBY */}
      {view === "lobby" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Configuration du match */}
          <div className="lg:col-span-7 space-y-5">
            <Card className="border-border shadow-sm overflow-hidden">
              <CardHeader className="border-b border-border/70 bg-secondary/20 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="font-display text-lg font-semibold">
                    Préparer un affrontement
                  </CardTitle>
                  <span className="font-mono text-xs text-primary font-semibold flex items-center gap-1">
                    <Zap className="h-3.5 w-3.5" /> +95 XP / victoire
                  </span>
                </div>
                <CardDescription>
                  Choisissez une série de votre banque QCM puis sélectionnez la cadence par question.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6 space-y-6">
                {availableDecks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-6 text-center space-y-3">
                    <BookOpen className="h-8 w-8 mx-auto text-muted-foreground" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground">
                        Aucune série QCM disponible
                      </p>
                      <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                        Générez ou rédigez au moins une série dans l'atelier QCM pour l'importer automatiquement dans l'arène.
                      </p>
                    </div>
                    <Button onClick={() => navigate("/qcm")} size="sm">
                      Ouvrir l'atelier QCM
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="duel-deck-select"
                          className="text-sm font-medium text-foreground flex items-center gap-2"
                        >
                          <BookOpen className="h-4 w-4 text-primary" />
                          Série QCM sélectionnée
                        </label>
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {availableDecks.length} série{availableDecks.length > 1 ? "s" : ""}
                        </span>
                      </div>

                      <select
                        id="duel-deck-select"
                        value={selectedDeckId}
                        onChange={(e) => setSelectedDeckId(e.target.value)}
                        className="w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                      >
                        {availableDecks.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title} ({d.subject} · {d.questions.length} QCM)
                          </option>
                        ))}
                      </select>

                      {selectedDeckObj && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/30 px-3.5 py-2.5 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <Badge variant="secondary" className="text-[11px] shrink-0">
                              {selectedDeckObj.subject}
                            </Badge>
                            <span className="font-medium text-foreground truncate max-w-[260px]">
                              {selectedDeckObj.title}
                            </span>
                          </div>
                          <span className="font-mono text-primary font-semibold tabular-nums">
                            {selectedDeckObj.questions.length} manches
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <span className="text-sm font-medium text-foreground flex items-center gap-2">
                        <Timer className="h-4 w-4 text-primary" />
                        Cadence par question
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {[
                          { sec: 15, mode: "Blitz", sub: "Réflexes purs" },
                          { sec: 30, mode: "Standard", sub: "Rythme examen" },
                          { sec: 45, mode: "Tactique", sub: "Cas cliniques" },
                          { sec: 60, mode: "Analytique", sub: "Lecture longue" },
                        ].map((t) => {
                          const active = selectedTimePerQuestion === t.sec;
                          return (
                            <button
                              key={t.sec}
                              type="button"
                              onClick={() => setSelectedTimePerQuestion(t.sec)}
                              className={cn(
                                "rounded-xl border p-3 text-left transition-colors duration-150",
                                active
                                  ? "border-primary bg-primary/10"
                                  : "border-border bg-background/60 hover:border-foreground/30"
                              )}
                            >
                              <span className="font-mono text-[11px] font-semibold text-primary block">
                                {t.mode}
                              </span>
                              <span className="font-mono text-lg font-bold text-foreground block mt-0.5 tabular-nums">
                                {t.sec}s
                              </span>
                              <span className="text-[11px] text-muted-foreground block mt-0.5">
                                {t.sub}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-muted-foreground font-mono tabular-nums">
                        <strong className="text-foreground">
                          {selectedDeckObj?.questions.length || 0} QCM
                        </strong>{" "}
                        ·{" "}
                        <strong className="text-primary">
                          {selectedTimePerQuestion}s / question
                        </strong>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleLaunchSoloChrono}
                          className="h-10 px-4 text-sm font-medium"
                        >
                          <Bot className="h-4 w-4 mr-1.5" />
                          Chrono Solo
                        </Button>
                        <Button
                          type="button"
                          onClick={handleProceedToModal}
                          className="h-10 px-5 text-sm font-semibold"
                        >
                          <span>Duel en direct</span>
                          <ArrowRight className="h-4 w-4 ml-1.5" />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Classement réel */}
          <Card className="lg:col-span-5 overflow-hidden border-border shadow-sm">
            <CardHeader className="border-b border-border/70 bg-secondary/20 pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="font-display text-base font-semibold flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-primary" />
                  Classement de la promotion
                </CardTitle>
                <Badge variant="secondary" className="font-mono text-[11px] tabular-nums">
                  {realPlayers.length} joueur{realPlayers.length > 1 ? "s" : ""}
                </Badge>
              </div>
              <CardDescription>
                Basé sur les profils et scores enregistrés sur la plateforme.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-3 space-y-2">
              {realPlayers.map((player, index) => (
                <div
                  key={player.id}
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition-colors",
                    player.isCurrentUser
                      ? "border-primary/40 bg-primary/5 font-semibold"
                      : "border-border/70 bg-background/50"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 font-mono text-xs font-bold text-primary tabular-nums">
                      #{index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-foreground truncate">{player.name}</span>
                        {player.isCurrentUser && (
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            Vous
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground block truncate">
                        LV.{player.level} · {player.studyLevel} · {player.wins} victoire
                        {player.wins > 1 ? "s" : ""}
                      </span>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums shrink-0 pl-2">
                    <span className="text-primary font-bold text-sm">{player.elo} ELO</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL MULTIJOUEUR RÉEL (SUPABASE) */}
      <Dialog open={matchmakingModalOpen} onOpenChange={setMatchmakingModalOpen}>
        <DialogContent className="sm:max-w-[600px] p-0 overflow-hidden border-border">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-border bg-secondary/20">
            <DialogTitle className="font-display text-xl font-semibold text-foreground">
              {modalStep === "choose_mode"
                ? "Duel en direct par code"
                : "Rejoindre un salon existant"}
            </DialogTitle>
            <DialogDescription>
              {modalStep === "choose_mode"
                ? "Créez une salle synchronisée en temps réel ou saisissez le code d'un camarade."
                : "Entrez le code à 6 caractères transmis par l'hôte de la partie."}
            </DialogDescription>
          </DialogHeader>

          <div className="p-6 space-y-5 bg-card">
            {modalStep === "choose_mode" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  disabled={duelRpcLoading}
                  onClick={handleCreateLiveDuel}
                  className="group rounded-2xl border border-border hover:border-primary bg-background/60 hover:bg-primary/5 p-5 text-left flex flex-col justify-between gap-4 transition-colors disabled:opacity-60"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    {duelRpcLoading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Radio className="h-5 w-5" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-foreground">
                      Créer un salon en direct
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Génère un code d'invitation unique sur votre série « {selectedDeckObj?.title} ».
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    Créer la salle <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalStep("join_code")}
                  className="group rounded-2xl border border-border hover:border-primary bg-background/60 hover:bg-primary/5 p-5 text-left flex flex-col justify-between gap-4 transition-colors"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-secondary text-foreground group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Crosshair className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-foreground">
                      Rejoindre avec un code
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Saisissez le code partagé par votre confrère pour entrer dans son arène.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground group-hover:text-primary">
                    Saisir un code <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleJoinLiveDuel} className="space-y-4">
                <div className="rounded-xl border border-border bg-secondary/25 p-4 space-y-3">
                  <label
                    htmlFor="join-duel-code"
                    className="text-xs font-semibold text-foreground block"
                  >
                    Code de la salle
                  </label>
                  <div className="flex gap-2.5">
                    <Input
                      id="join-duel-code"
                      value={joinRoomInput}
                      onChange={(e) => setJoinRoomInput(e.target.value.toUpperCase())}
                      placeholder="Ex: K7M4P2"
                      className="h-11 font-mono text-base font-bold uppercase tracking-widest text-center"
                      required
                    />
                    <Button
                      type="submit"
                      disabled={duelRpcLoading || !joinRoomInput.trim()}
                      className="h-11 px-5 shrink-0"
                    >
                      {duelRpcLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Wifi className="h-4 w-4" />
                      )}
                      <span className="ml-1.5">Rejoindre</span>
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border/70">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setModalStep("choose_mode")}
                  >
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Retour
                  </Button>
                  <SidebarStylePlayerBadge
                    player={myCompetitorProfile}
                    statusLabel="Prêt"
                    isReady={true}
                  />
                </div>
              </form>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ARÈNE CHRONO SOLO */}
      <DuelIntroClash
        open={introClashOpen && view === "arena"}
        myName={myCompetitorProfile.name}
        opponentName={connectedOpponent?.name || "Chrono IA"}
        level={myCompetitorProfile.lv}
        onFinish={() => setIntroClashOpen(false)}
      />

      {view === "arena" && activeDeck && currentQuestion && (
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="flex items-center justify-between">
            <Badge variant="secondary" className="font-mono text-xs">
              Chrono Solo · Manche {round + 1} / {activeDeck.questions.length}
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleExitArena}
              className="text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-4 w-4 mr-1.5" />
              Quitter l'arène
            </Button>
          </div>

          <DuelLiveMomentumHud
            myScore={myScore}
            opponentScore={oppScore}
            comboCount={myCombo}
            timeLeft={timeLeft}
            level={myCompetitorProfile.lv}
            opponentName={connectedOpponent?.name || "Chrono IA"}
          />

          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground truncate">
                    {myCompetitorProfile.name}
                  </span>
                  <span className="font-mono font-bold text-primary tabular-nums">
                    {myScore} pts
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-300"
                    style={{ width: `${myHp}%` }}
                  />
                </div>
              </div>

              <div className="text-center">
                <div
                  className={cn(
                    "mx-auto inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1 font-mono text-base font-bold tabular-nums",
                    timeLeft <= 5
                      ? "border-destructive bg-destructive/10 text-destructive"
                      : "border-primary/35 bg-primary/10 text-primary"
                  )}
                >
                  <Clock className="h-4 w-4" />
                  <span>{timeLeft}s</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-foreground tabular-nums">
                    {oppScore} pts
                  </span>
                  <span className="font-semibold text-foreground truncate">
                    {connectedOpponent?.name || "Chrono IA"}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                  <div
                    className="h-full bg-primary transition-[width] duration-300 ml-auto"
                    style={{ width: `${oppHp}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <Card className="border-border shadow-sm">
            <CardHeader className="border-b border-border/70">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="secondary">{activeDeck.title}</Badge>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {selectedTimePerQuestion}s / question
                </span>
              </div>
              <CardTitle className="font-display text-lg sm:text-xl font-semibold mt-2 leading-snug">
                {currentQuestion.question}
              </CardTitle>
            </CardHeader>

            <CardContent className="pt-5 space-y-2.5">
              {currentQuestion.options.map((opt) => {
                const chosen = pickedOptionId === opt.id;
                const showRight = pickedOptionId !== null && opt.isCorrect;
                const showWrong = chosen && !opt.isCorrect;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={pickedOptionId !== null}
                    onClick={() => handleSelectOption(opt.id, opt.isCorrect)}
                    className={cn(
                      "w-full text-left flex items-center justify-between rounded-xl border p-4 transition-colors duration-150 disabled:cursor-default",
                      pickedOptionId === null
                        ? "border-border bg-card hover:border-primary hover:bg-primary/5"
                        : showRight
                        ? "border-emerald-500 bg-emerald-500/10"
                        : showWrong
                        ? "border-destructive bg-destructive/10"
                        : "border-border/50 opacity-60"
                    )}
                  >
                    <div className="flex items-center gap-3.5 pr-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-background font-mono text-xs font-bold">
                        {opt.label}
                      </span>
                      <span className="text-sm font-medium text-foreground leading-relaxed">
                        {opt.text}
                      </span>
                    </div>
                    {showRight && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    )}
                    {showWrong && (
                      <XCircle className="h-4 w-4 text-destructive shrink-0" />
                    )}
                  </button>
                );
              })}

              {pickedOptionId && currentQuestion.explanation && (
                <div className="mt-4 rounded-xl bg-secondary/40 border border-border p-4 text-sm text-foreground leading-relaxed">
                  <strong className="text-primary block mb-1 text-xs font-semibold">
                    Correction
                  </strong>
                  {currentQuestion.explanation}
                </div>
              )}

              <div className="hidden md:flex pt-4 justify-end">
                <Button onClick={handleNextRound} disabled={!pickedOptionId}>
                  <span>
                    {round + 1 < activeDeck.questions.length
                      ? "Manche suivante"
                      : "Afficher le verdict"}
                  </span>
                  <ArrowRight className="h-4 w-4 ml-1.5" />
                </Button>
              </div>
            </CardContent>
          </Card>

          <MobileActionDock>
            <Button
              type="button"
              onClick={handleNextRound}
              disabled={!pickedOptionId}
              className="h-10 w-full rounded-xl font-semibold"
            >
              <span>
                {round + 1 < activeDeck.questions.length
                  ? "Manche suivante"
                  : "Afficher le verdict"}
              </span>
              <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </MobileActionDock>
        </div>
      )}

      {/* VERDICT FINAL */}
      {view === "result" && (
        <Card className="max-w-xl mx-auto text-center py-6 border-border shadow-sm">
          <CardHeader>
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Trophy className="h-7 w-7" />
            </div>
            <CardTitle className="font-display text-2xl font-semibold">
              {wonResult
                ? "Victoire en arène"
                : tiedResult
                ? "Égalité parfaite"
                : "Duel terminé"}
            </CardTitle>
            <CardDescription className="tabular-nums">
              {myCompetitorProfile.name} ({myScore} pts) —{" "}
              {connectedOpponent?.name || "Chrono IA"} ({oppScore} pts)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="inline-flex flex-wrap items-center justify-center gap-2.5 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 font-mono text-sm font-semibold text-primary tabular-nums">
              <span>
                Cote : {myElo} ELO ({lastEloDelta > 0 ? `+${lastEloDelta}` : lastEloDelta})
              </span>
              <span>·</span>
              <span>{wonResult ? "+95 XP" : "+35 XP"}</span>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="outline" onClick={handleLaunchSoloChrono}>
                <RotateCcw className="h-4 w-4 mr-1.5" />
                Revanche immédiate
              </Button>
              <Button onClick={() => setView("lobby")}>Retour à l'arène</Button>
            </div>
            <ShareVictoryCard
              title={activeDeck?.title || "Duel DawJang"}
              accuracyPct={
                activeDeck?.questions.length
                  ? Math.round((myScore / (activeDeck.questions.length * 100)) * 100)
                  : wonResult
                  ? 100
                  : 50
              }
              subject={activeDeck?.subject}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
