// src/components/gamification/BadgeDisplay.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  Award,
  BookOpen,
  Brain,
  Check,
  Compass,
  CreditCard,
  Crown,
  Download,
  Flame,
  Loader2,
  Lock,
  Pin,
  Play,
  Scale,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DawJangDragonIcon } from "@/components/landing/HippocampusLogo";
import {
  DawJangDragonMascot,
  DRAGON_EVOLUTION_STAGES,
  getDragonStageForLevel,
  type MascotMood,
} from "@/components/mascot/DawJangDragonMascot";
import {
  DRAGON_SOUND_CHANGED_EVENT,
  isDragonSoundEnabled,
  playDragonSound,
  setDragonSoundEnabled,
} from "@/lib/dragonAudio";
import {
  cancelScheduledDragonDemo,
  scheduleDragonDemo,
  triggerDragonDemo,
} from "@/lib/dragonEventBus";
import {
  type AcademicBadge,
  type BadgeCategory,
  type BadgeRarity,
  DAILY_ACTION_QUOTAS,
  type StudyActionType,
  buildAcademicBadges,
  getStoredUserStats,
  togglePinnedBadge,
  useGamification,
} from "@/hooks/useGamification";
import {
  STUDENT_AVATAR_STORAGE_KEY,
  formatFullStudyLevel,
  getSavedStudentProfile,
  type StudentProfileSN,
} from "@/lib/studentProfile";
import { PlanTierIconBadge, resolveUserPlanBadge } from "@/components/UserAvatar";
import { BadgeMedallion } from "@/components/gamification/BadgeMedallion";
import { notify } from "@/lib/notificationHub";
import { cn } from "@/lib/utils";

// Exports conservés pour rétrocompatibilité stricte avec Settings.tsx, Dashboard.tsx, AppSidebar.tsx
export const BADGES_STORAGE_KEY = "dawjang_gamification_v3_merit";

export interface QuestBadgeItem {
  id: string;
  title: string;
  questDescription: string;
  xpRequired: number;
  iconKey: string;
  rarity: BadgeRarity;
  category: BadgeCategory;
  unlocked: boolean;
  pinnedOnCard?: boolean;
  progress: number;
  requirementText: string;
}

export function getStoredQuestBadges(): QuestBadgeItem[] {
  const s = getStoredUserStats();
  return buildAcademicBadges(
    s.metrics,
    s.xp,
    s.unlockedBadgeDates,
    s.pinnedBadgeIds
  ).map((b) => ({
    id: b.id,
    title: b.name,
    questDescription: b.description,
    xpRequired: b.xpBonus,
    iconKey: b.category,
    rarity: b.rarity,
    category: b.category,
    unlocked: b.unlocked,
    pinnedOnCard: b.pinnedOnCard,
    progress: b.progress,
    requirementText: b.requirementText,
  }));
}

export function renderBadgeIcon(iconKey: string, className = "h-4 w-4") {
  switch (iconKey) {
    case "memorisation":
      return <Brain className={className} />;
    case "qcm":
      return <Target className={className} />;
    case "precision":
      return <Shield className={className} />;
    case "cadence":
      return <Flame className={className} />;
    case "duels":
      return <Swords className={className} />;
    case "synthese":
      return <BookOpen className={className} />;
    case "polyvalence":
      return <Compass className={className} />;
    case "pantheon":
      return <Crown className={className} />;
    default:
      return <Award className={className} />;
  }
}

interface RarityVisualSpec {
  label: string;
  tierRank: string;
  fill: string;
  stroke: string;
  innerStroke: string;
  iconColor: string;
  pillClass: string;
  cardBorderUnlocked: string;
  progressColor: string;
}

const RARITY_SPECS: Record<BadgeRarity, RarityVisualSpec> = {
  bronze: {
    label: "Bronze",
    tierRank: "Palier I",
    fill: "#FDF3E7",
    stroke: "#B86E3C",
    innerStroke: "#E4B28B",
    iconColor: "#9A5224",
    pillClass:
      "border-[#C88454]/45 bg-[#FDF3E7] text-[#8E4A1E] dark:bg-[#3A2416] dark:text-[#F0B88E]",
    cardBorderUnlocked: "border-[#C88454]/45",
    progressColor: "bg-[#B86E3C]",
  },
  argent: {
    label: "Argent",
    tierRank: "Palier II",
    fill: "#F1F5F9",
    stroke: "#5E7188",
    innerStroke: "#B9C6D6",
    iconColor: "#3D4F65",
    pillClass:
      "border-slate-400/50 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    cardBorderUnlocked: "border-slate-400/55",
    progressColor: "bg-slate-600 dark:bg-slate-300",
  },
  or: {
    label: "Or",
    tierRank: "Palier III",
    fill: "#FEF8E1",
    stroke: "#C88C1A",
    innerStroke: "#F2CC68",
    iconColor: "#9A6708",
    pillClass:
      "border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
    cardBorderUnlocked: "border-amber-500/50",
    progressColor: "bg-amber-500",
  },
  platine: {
    label: "Platine",
    tierRank: "Palier IV",
    fill: "#E9F9FC",
    stroke: "#0E859C",
    innerStroke: "#7ED3E3",
    iconColor: "#0B6678",
    pillClass:
      "border-cyan-500/45 bg-cyan-50 text-cyan-900 dark:bg-cyan-950/60 dark:text-cyan-300",
    cardBorderUnlocked: "border-cyan-500/45",
    progressColor: "bg-cyan-600 dark:bg-cyan-400",
  },
  obsidienne: {
    label: "Obsidienne",
    tierRank: "Palier V",
    fill: "#FDEEE8",
    stroke: "#C95230",
    innerStroke: "#F0A289",
    iconColor: "#9E371A",
    pillClass:
      "border-[#C95230]/50 bg-[#FDEEE8] text-[#9E371A] dark:bg-[#3A1C14] dark:text-[#F6A68D]",
    cardBorderUnlocked: "border-[#C95230]/55",
    progressColor: "bg-[#C95230]",
  },
  celeste: {
    label: "Céleste",
    tierRank: "Palier VI",
    fill: "#E8FAF1",
    stroke: "#14533E",
    innerStroke: "#E5A93B",
    iconColor: "#14533E",
    pillClass:
      "border-[#14533E]/45 bg-[#E8FAF1] text-[#14533E] dark:border-emerald-400/45 dark:bg-emerald-950/60 dark:text-emerald-300",
    cardBorderUnlocked: "border-[#E5A93B]/65",
    progressColor: "bg-[#14533E] dark:bg-emerald-400",
  },
};

function buildMemberSerial(fullName: string, level: number): string {
  let hash = 2026;
  for (let i = 0; i < fullName.length; i++) {
    hash = (hash * 31 + fullName.charCodeAt(i)) % 9999;
  }
  return `DJ-${String(level).padStart(2, "0")}-${String(hash).padStart(4, "0")}`;
}

/**
 * INSIGNE HÉRALDIQUE MÉTALLIQUE & ÉMAILLÉ DISTINCT PAR RARETÉ (I -> VI) ET PAR PILIER MÉDICAL
 * Délègue au composant dédié BadgeMedallion (dégradés métalliques, biseau gravé, reflet spéculaire).
 */
function DistinctionHeraldicEmblem({
  rarity,
  category,
  tier,
  unlocked,
  size = "md",
}: {
  rarity: BadgeRarity;
  category: string;
  tier: number;
  unlocked: boolean;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <BadgeMedallion
      rarity={rarity}
      category={category}
      tier={tier}
      unlocked={unlocked}
      size={size}
      interactiveTilt={size === "lg"}
      sheen={unlocked}
    />
  );
}

/**
 * Sceau cliquable utilisé sur la Carte Académique (5 emplacements épinglables)
 */
export function MilitaryMedalEmblem({
  badge,
  size = "md",
  onClick,
}: {
  badge:
    | Pick<AcademicBadge, "id" | "name" | "category" | "rarity" | "tier">
    | QuestBadgeItem;
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
}) {
  const rarity: BadgeRarity = ("rarity" in badge && badge.rarity) || "bronze";
  const category =
    "category" in badge ? badge.category : (badge as QuestBadgeItem).iconKey;
  const label = "name" in badge ? badge.name : (badge as QuestBadgeItem).title;
  const tier = "tier" in badge ? badge.tier : 1;

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={cn(
        "group relative inline-flex items-center justify-center rounded-xl transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        onClick && "cursor-pointer hover:-translate-y-0.5 active:scale-95"
      )}
    >
      <DistinctionHeraldicEmblem
        rarity={rarity}
        category={category}
        tier={tier}
        unlocked={true}
        size={size}
      />
    </button>
  );
}

export function AcademicBadgeCrest({
  badge,
  size = "md",
  onClick,
}: {
  badge: AcademicBadge;
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
}) {
  if (!badge.unlocked) {
    return (
      <span title={`${badge.name} (verrouillée)`} className="inline-flex">
        <DistinctionHeraldicEmblem
          rarity={badge.rarity}
          category={badge.category}
          tier={badge.tier}
          unlocked={false}
          size={size}
        />
      </span>
    );
  }
  return <MilitaryMedalEmblem badge={badge} size={size} onClick={onClick} />;
}

/**
 * CARTE ACADÉMIQUE DAWJANG HOLOGRAPHIQUE 3D
 */
interface SovereignMemberCardProps {
  profile: StudentProfileSN;
  avatarUrl: string | null;
  level: number;
  rankTitle: string;
  totalXp: number;
  xpInCurrentLevel: number;
  xpRequiredForNextLevel: number;
  levelProgressPercent: number;
  streakDays: number;
  dailyXpEarned: number;
  dailyCap: number;
  planTier: "STD" | "PRO" | "MAJOR";
  planLabel: string;
  pinnedBadges: AcademicBadge[];
  onTogglePin: (badge: AcademicBadge) => void;
}

const SovereignMemberCard: React.FC<SovereignMemberCardProps> = ({
  profile,
  avatarUrl,
  level,
  rankTitle,
  totalXp,
  xpInCurrentLevel,
  xpRequiredForNextLevel,
  levelProgressPercent,
  streakDays,
  dailyXpEarned,
  dailyCap,
  planTier,
  planLabel,
  pinnedBadges,
  onTogglePin,
}) => {
  const reducedMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState(false);

  const stageInfo = getDragonStageForLevel(level);
  const serial = buildMemberSerial(profile.fullName, level);
  const dailyPct = Math.min(100, Math.round((dailyXpEarned / Math.max(1, dailyCap)) * 100));

  const initials =
    profile.fullName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase() || "DJ";

  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rotX = useSpring(useTransform(py, [0, 1], [6, -6]), {
    stiffness: 220,
    damping: 22,
  });
  const rotY = useSpring(useTransform(px, [0, 1], [-7, 7]), {
    stiffness: 220,
    damping: 22,
  });
  const sheenX = useSpring(useTransform(px, [0, 1], [15, 85]), {
    stiffness: 180,
    damping: 24,
  });
  const sheenY = useSpring(useTransform(py, [0, 1], [15, 85]), {
    stiffness: 180,
    damping: 24,
  });
  const foilGlow = useMotionTemplate`radial-gradient(420px circle at ${sheenX}% ${sheenY}%, rgba(235, 198, 114, 0.22), rgba(43, 182, 125, 0.10) 42%, transparent 72%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    px.set((e.clientX - rect.left) / rect.width);
    py.set((e.clientY - rect.top) / rect.height);
  };

  const handlePointerLeave = () => {
    px.set(0.5);
    py.set(0.5);
  };

  const handleDownloadCard = async () => {
    if (!cardRef.current || exporting) return;
    setExporting(true);
    px.set(0.5);
    py.set(0.5);
    try {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(cardRef.current, {
        scale: 2.5,
        backgroundColor: null,
        useCORS: true,
        logging: false,
      });
      const link = document.createElement("a");
      link.download = `carte-academique-dawjang-${serial.toLowerCase()}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      notify.success("Carte Académique enregistrée en PNG HD.");
    } catch {
      notify.error("Export indisponible sur ce navigateur.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-2.5" style={{ perspective: 1100 }}>
      <motion.div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={
          reducedMotion
            ? undefined
            : { rotateX: rotX, rotateY: rotY, transformStyle: "preserve-3d" }
        }
        className="relative overflow-hidden rounded-[20px] border border-[#E2B45A]/35 bg-gradient-to-br from-[#0F241C] via-[#153126] to-[#1C1713] p-5 sm:p-6 text-[#FAF8F5] shadow-[0_24px_56px_-18px_rgba(6,18,13,0.68)]"
      >
        {/* Guilloché géométrique discret */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 320"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
        >
          <defs>
            <pattern id="dj-guilloche" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M0 14 Q7 4 14 14 T28 14" fill="none" stroke="#E2B45A" strokeWidth="0.7" />
              <path d="M0 28 Q7 18 14 28 T28 28" fill="none" stroke="#6CC29B" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect width="600" height="320" fill="url(#dj-guilloche)" />
        </svg>

        {/* Filigrane monumental du Dragon DawJang gravé */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -bottom-14 h-[290px] w-[290px] opacity-[0.13] text-[#E5C16C]"
        >
          <DawJangDragonIcon className="h-full w-full" />
        </div>

        {!reducedMotion && (
          <motion.div
            aria-hidden="true"
            style={{ background: foilGlow }}
            className="pointer-events-none absolute inset-0"
          />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[6px] rounded-[15px] border border-[#E2B45A]/15"
        />

        <div className="relative z-10 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={profile.fullName}
                    className="h-14 w-14 rounded-2xl object-cover border border-[#E2B45A]/45 shadow-md"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E2B45A]/45 bg-white/10 font-serif text-lg font-semibold text-[#FAF8F5]">
                    {initials}
                  </div>
                )}
                <PlanTierIconBadge
                  tier={planTier}
                  size="xs"
                  className="absolute -bottom-1 -right-1 ring-2 ring-[#0F241C]"
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[#E5C16C]">
                  <DawJangDragonIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-mono text-[10px] font-semibold tracking-[0.14em] uppercase">
                    DawJang · Carte Académique
                  </span>
                </div>
                <h3 className="font-serif text-[22px] font-normal leading-tight text-white truncate mt-0.5">
                  {profile.fullName}
                </h3>
                <p className="text-[12px] text-[#C9D8D0] truncate">
                  {formatFullStudyLevel(profile.studyLevel)} · {rankTitle}
                </p>
              </div>
            </div>

            {/* Médaillon lumineux du Dragon Rive + Grade */}
            <div className="flex items-center gap-3 self-start sm:self-center shrink-0 rounded-2xl border border-white/15 bg-black/25 px-3 py-2 backdrop-blur-sm">
              <DawJangDragonMascot
                level={level}
                mood={streakDays >= 3 ? "streak" : "idle"}
                size="sm"
                interactive
              />
              <div className="text-left leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[13px] font-bold text-[#F5D380] tabular-nums">
                    LV.{level}
                  </span>
                  <span className="rounded-md border border-white/15 bg-white/10 px-1.5 py-[1px] font-mono text-[9.5px] font-semibold text-white/90">
                    {planLabel}
                  </span>
                </div>
                <span className="block text-[11px] font-medium text-white/90 mt-0.5">
                  {stageInfo.name}
                </span>
                <span className="block font-mono text-[9.5px] text-white/55 tabular-nums">
                  N° {serial}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/10">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-white/70">
                  {level < 30 ? `Palier LV.${level + 1}` : "Grade maximal"}
                </span>
                <span className="text-white/95 tabular-nums">
                  {xpInCurrentLevel.toLocaleString("fr-FR")} /{" "}
                  {xpRequiredForNextLevel.toLocaleString("fr-FR")} XP ({levelProgressPercent}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#E36B42] to-[#F5BD41] transition-transform duration-500"
                  style={{
                    transform: `scaleX(${Math.max(0.03, levelProgressPercent / 100)})`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-white/70">Budget XP du jour</span>
                <span className="text-white/95 tabular-nums">
                  {dailyXpEarned} / {dailyCap} XP · {streakDays} j
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#2BB67D] to-[#7CE0B6] transition-transform duration-500"
                  style={{
                    transform: `scaleX(${Math.max(0.03, dailyPct / 100)})`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="pt-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[10px] uppercase tracking-wider text-white/60 mr-1">
                Sceaux ({pinnedBadges.length}/5)
              </span>
              {pinnedBadges.length === 0 ? (
                <span className="text-[11.5px] text-white/55">
                  Épinglez jusqu'à 5 distinctions depuis l'onglet Distinctions
                </span>
              ) : (
                pinnedBadges.map((b) => (
                  <MilitaryMedalEmblem
                    key={b.id}
                    badge={b}
                    size="sm"
                    onClick={() => onTogglePin(b)}
                  />
                ))
              )}
            </div>

            <span className="font-mono text-[11px] font-semibold text-[#F5D380] tabular-nums">
              {totalXp.toLocaleString("fr-FR")} XP
            </span>
          </div>
        </div>
      </motion.div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11.5px] text-muted-foreground">
        <span>Inclinaison interactive · Filigrane Dragon DawJang</span>
        <button
          type="button"
          onClick={handleDownloadCard}
          disabled={exporting}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-[11.5px] font-medium text-foreground transition-colors hover:border-foreground/30 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {exporting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Exporter ma carte (PNG)</span>
        </button>
      </div>
    </div>
  );
};

export type PrimaryModalSection = "dragon" | "carte" | "distinctions" | "bareme";
type StatusFilter = "all" | "unlocked" | "locked";

const PANTHEON_TAB_ORDER: readonly PrimaryModalSection[] = [
  "dragon",
  "carte",
  "distinctions",
  "bareme",
];

const DRAGON_MOOD_CONTROLS: ReadonlyArray<{
  id: MascotMood;
  label: string;
}> = [
  { id: "idle", label: "Veille" },
  { id: "greeting", label: "Accueil" },
  { id: "focus", label: "Focus" },
  { id: "forging", label: "Forge IA" },
  { id: "celebrate", label: "Célébrer" },
  { id: "wrongWince", label: "Piège" },
  { id: "skeptical", label: "Sceptique" },
  { id: "streakFire", label: "Flamme" },
  { id: "proudCoach", label: "Coach fier" },
  { id: "resting", label: "Repos" },
  { id: "levelUp", label: "Ascension" },
];

const PILLAR_FILTERS: Array<{ id: "all" | BadgeCategory; label: string }> = [
  { id: "all", label: "Tous les piliers" },
  { id: "qcm", label: "QCM" },
  { id: "memorisation", label: "Fiches" },
  { id: "precision", label: "Examens" },
  { id: "cadence", label: "Assiduité" },
  { id: "synthese", label: "Résumés" },
  { id: "polyvalence", label: "Cours" },
  { id: "duels", label: "Duels" },
  { id: "pantheon", label: "Prestige" },
];

export function PrestigeRewardsModal({
  open,
  onOpenChange,
  profile,
  avatarUrl,
  initialSection = "distinctions",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: StudentProfileSN;
  avatarUrl: string | null;
  initialSection?: PrimaryModalSection;
}) {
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
    dailyBudget,
    dailyCap,
    stats,
  } = useGamification();

  const [section, setSection] = useState<PrimaryModalSection>(initialSection);
  const [pillarFilter, setPillarFilter] = useState<"all" | BadgeCategory>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedDragonStage, setSelectedDragonStage] = useState<1 | 2 | 3 | 4 | 5>(
    () => getDragonStageForLevel(level).stage
  );
  const [previewMood, setPreviewMood] = useState<MascotMood>("idle");
  const [previewRuntime, setPreviewRuntime] = useState<"rive" | "vector">("vector");
  const [dragonSoundOn, setDragonSoundOn] = useState<boolean>(isDragonSoundEnabled);
  const [dragonTapQuip, setDragonTapQuip] = useState<string | null>(null);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const quipClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabButtonRefs = useRef<Partial<Record<PrimaryModalSection, HTMLButtonElement | null>>>({});

  // Réinitialise l'état uniquement sur la transition fermé -> ouvert (jamais si level change en arrière-plan)
  useEffect(() => {
    const opening = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (opening) {
      cancelScheduledDragonDemo();
      setSection(initialSection);
      setSelectedDragonStage(getDragonStageForLevel(level).stage);
      setPreviewMood("idle");
      setDragonTapQuip(null);
      setDragonSoundOn(isDragonSoundEnabled());
    }
  }, [open, level, initialSection]);

  useEffect(() => {
    return () => {
      if (quipClearRef.current) clearTimeout(quipClearRef.current);
    };
  }, []);

  // Remet la position de défilement en haut à chaque changement d'onglet
  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [section]);

  useEffect(() => {
    const syncSound = () => setDragonSoundOn(isDragonSoundEnabled());
    window.addEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);
    return () => window.removeEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);
  }, []);

  const handleDragonCaptionQuip = (text: string) => {
    setDragonTapQuip(text);
    if (quipClearRef.current) clearTimeout(quipClearRef.current);
    quipClearRef.current = setTimeout(() => {
      setDragonTapQuip(null);
    }, 3200);
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    currentId: PrimaryModalSection
  ) => {
    const idx = PANTHEON_TAB_ORDER.indexOf(currentId);
    if (idx === -1) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % PANTHEON_TAB_ORDER.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + PANTHEON_TAB_ORDER.length) % PANTHEON_TAB_ORDER.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = PANTHEON_TAB_ORDER.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const nextId = PANTHEON_TAB_ORDER[nextIdx];
      setSection(nextId);
      tabButtonRefs.current[nextId]?.focus();
    }
  };

  const ignoreAnnouncerOutsideEvent = (e: {
    target: EventTarget | null;
    preventDefault: () => void;
  }) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('[data-dragon-announcer="true"]')) {
      e.preventDefault();
    }
  };

  const planBadge = resolveUserPlanBadge(stats);
  const pinnedBadges = useMemo(
    () => unlockedBadges.filter((b) => b.pinnedOnCard),
    [unlockedBadges]
  );

  const pillarStats = useMemo(() => {
    const map = new Map<BadgeCategory, { total: number; unlocked: number }>();
    for (const b of badges) {
      const entry = map.get(b.category) || { total: 0, unlocked: 0 };
      entry.total += 1;
      if (b.unlocked) entry.unlocked += 1;
      map.set(b.category, entry);
    }
    return map;
  }, [badges]);

  const filteredBadges = useMemo(() => {
    return badges.filter((b) => {
      if (pillarFilter !== "all" && b.category !== pillarFilter) return false;
      if (statusFilter === "unlocked" && !b.unlocked) return false;
      if (statusFilter === "locked" && b.unlocked) return false;
      return true;
    });
  }, [badges, pillarFilter, statusFilter]);

  // Groupement par pilier quand "Tous les piliers" est actif pour une lecture claire et ordonnée
  const groupedBadges = useMemo(() => {
    const map = new Map<BadgeCategory, { label: string; items: AcademicBadge[] }>();
    for (const b of filteredBadges) {
      const existing = map.get(b.category);
      if (existing) {
        existing.items.push(b);
      } else {
        map.set(b.category, { label: b.categoryLabel, items: [b] });
      }
    }
    return Array.from(map.entries());
  }, [filteredBadges]);

  const handleTogglePin = (badge: AcademicBadge) => {
    if (!badge.unlocked) return;
    const res = togglePinnedBadge(badge.id);
    if (!res.ok && res.reason) {
      notify.warning("Ruban complet (5 max)", res.reason);
    }
  };

  const previewStage = DRAGON_EVOLUTION_STAGES[selectedDragonStage - 1];
  const currentStage = getDragonStageForLevel(level);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-dialog-custom="true"
        onPointerDownOutside={ignoreAnnouncerOutsideEvent}
        onInteractOutside={ignoreAnnouncerOutsideEvent}
        className="flex flex-col w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-3rem)] max-w-[min(95vw,940px)] sm:max-w-[940px] max-h-[90dvh] sm:max-h-[88vh] p-0 sm:p-0 gap-0 overflow-hidden rounded-[22px] sm:rounded-[26px] border border-border/90 bg-background"
      >
        {/* EN-TÊTE FIXE BORD À BORD + 4 ONGLETS DÉDIÉS (ZÉRO CLIPPING) */}
        <DialogHeader className="shrink-0 space-y-0 px-5 sm:px-6 pt-4 sm:pt-5 pb-0 pr-5 sm:pr-6 border-b border-border/80 bg-card">
          <div className="flex items-center justify-between gap-3 pb-3.5 pr-11 sm:pr-12">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-secondary/60 text-foreground">
                <DawJangDragonIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="font-serif text-[20px] sm:text-[22px] font-normal leading-tight tracking-tight text-foreground truncate">
                  Panthéon DawJang
                </DialogTitle>
                <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
                  <span className="font-medium text-foreground/90">{rankTitle}</span>
                  <span className="font-mono text-[11px] tabular-nums">Niveau {level}</span>
                  <span className="font-mono text-[11px] tabular-nums">
                    {unlockedBadges.length}/{badges.length} distinctions
                  </span>
                </DialogDescription>
              </div>
            </div>

            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary/55 px-3 py-1.5 font-mono text-[11.5px] font-semibold text-foreground tabular-nums shrink-0">
              <Trophy className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {totalXp.toLocaleString("fr-FR")} XP
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Sections du Panthéon"
            className="flex items-center gap-1 overflow-x-auto scrollbar-none -mb-px"
          >
            {(
              [
                { id: "dragon" as const, label: "Mon Dragon", icon: Flame },
                { id: "carte" as const, label: "Carte Académique", icon: CreditCard },
                {
                  id: "distinctions" as const,
                  label: `Distinctions (${unlockedBadges.length}/${badges.length})`,
                  icon: Trophy,
                },
                { id: "bareme" as const, label: "Barème XP", icon: Scale },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabButtonRefs.current[tab.id] = el;
                  }}
                  id={`pantheon-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`pantheon-panel-${tab.id}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setSection(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, tab.id)}
                  className={cn(
                    "relative inline-flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset rounded-t-lg",
                    active
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon
                    className={cn("h-3.5 w-3.5 shrink-0", active && "text-primary")}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-primary"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </DialogHeader>

        {/* CORPS FLEXIBLE UNIQUE DÉFILABLE (flex-auto min-h-0 = ZÉRO DÉBORDEMENT) */}
        <div
          ref={bodyScrollRef}
          id={`pantheon-panel-${section}`}
          role="tabpanel"
          aria-labelledby={`pantheon-tab-${section}`}
          className="flex-auto min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 pb-8"
        >
          {/* =================================================================
              ONGLET 1 : MON DRAGON — ATELIER INTERACTIF RIVE 2 COLONNES
             ================================================================= */}
          {section === "dragon" && (
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)] gap-6 items-start">
              {/* Colonne gauche : Scène vivante Rive WebGL2 (1 seule instance GPU dédiée) */}
              <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-card p-5 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 min-w-0">
                    <span className="rounded-md border border-border bg-secondary/70 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-foreground tabular-nums">
                      Stade {previewStage.stage}/5
                    </span>
                    <span className="text-[11.5px] text-muted-foreground truncate">
                      {previewRuntime === "rive" ? "Moteur Rive 60 fps" : "Vecteur interactif"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !dragonSoundOn;
                      setDragonSoundOn(next);
                      setDragonSoundEnabled(next);
                      if (next) playDragonSound("tap", { force: true });
                    }}
                    aria-pressed={dragonSoundOn}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {dragonSoundOn ? (
                      <Volume2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    )}
                    <span>{dragonSoundOn ? "Son actif" : "Muet"}</span>
                  </button>
                </div>

                {/* Grand sujet Dragon centré avec halo radial subtil */}
                <div className="relative mx-auto flex h-[212px] w-[212px] items-center justify-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-4 rounded-full opacity-25 blur-2xl"
                    style={{
                      background: `radial-gradient(circle, ${previewStage.accentHex} 0%, transparent 72%)`,
                    }}
                  />
                  <DawJangDragonMascot
                    stageOverride={previewStage.stage}
                    mood={previewMood}
                    size="xl"
                    className="h-[204px] w-[204px]"
                    interactive
                    onQuip={handleDragonCaptionQuip}
                    onRuntimeChange={setPreviewRuntime}
                  />
                </div>

                {/* Légende claire + statut de déblocage + réplique au clic (zéro bulle coupée) */}
                <div className="space-y-2.5 border-t border-border/70 pt-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-serif text-[20px] font-normal leading-tight text-foreground">
                        {previewStage.name}
                      </h3>
                      <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                        {previewStage.tagline}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-lg border px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums",
                        level >= previewStage.minLevel
                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-border bg-secondary/60 text-muted-foreground"
                      )}
                    >
                      {level >= previewStage.minLevel
                        ? "Débloqué"
                        : `Niveau ${previewStage.minLevel}`}
                    </span>
                  </div>

                  <p
                    aria-live="polite"
                    className={cn(
                      "min-h-[1.25rem] text-[12px] leading-snug transition-colors",
                      dragonTapQuip ? "font-medium text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {dragonTapQuip ||
                      "Survolez le cadre pour attirer son regard ou cliquez sur lui pour le faire réagir."}
                  </p>
                </div>
              </div>

              {/* Colonne droite : Contrôles directs (0 cartes imbriquées, hiérarchie nette) */}
              <div className="space-y-5">
                {/* 1. Les 5 stades d'évolution */}
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-[13px] font-semibold text-foreground">
                      Évolution en 5 stades
                    </h4>
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      Actuel : stade {currentStage.stage}/5
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {DRAGON_EVOLUTION_STAGES.map((st) => {
                      const isUnlocked = level >= st.minLevel;
                      const isSelected = selectedDragonStage === st.stage;
                      return (
                        <button
                          key={st.stage}
                          type="button"
                          onClick={() => setSelectedDragonStage(st.stage)}
                          aria-pressed={isSelected}
                          className={cn(
                            "flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "border-primary bg-primary/10 text-foreground"
                              : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold tabular-nums",
                              isSelected
                                ? "bg-primary text-primary-foreground"
                                : isUnlocked
                                ? "bg-secondary text-foreground"
                                : "bg-secondary/60 text-muted-foreground"
                            )}
                          >
                            {isUnlocked ? (
                              st.stage
                            ) : (
                              <Lock className="h-3 w-3" aria-hidden="true" />
                            )}
                          </span>
                          <span className="w-full truncate text-[11px] font-semibold leading-tight text-foreground">
                            {st.shortName}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                            NV.{st.minLevel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Les 7 expressions Rive en direct */}
                <div className="space-y-2.5 border-t border-border/70 pt-4">
                  <h4 className="text-[13px] font-semibold text-foreground">
                    Expressions en direct
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {DRAGON_MOOD_CONTROLS.map((m) => {
                      const active = previewMood === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPreviewMood(m.id)}
                          aria-pressed={active}
                          className={cn(
                            "h-8 rounded-lg border px-3 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            active
                              ? "border-foreground bg-foreground text-background"
                              : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                          )}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Simulateur de l'annonceur temps réel (3 niveaux) */}
                <div className="space-y-2.5 border-t border-border/70 pt-4">
                  <div>
                    <h4 className="text-[13px] font-semibold text-foreground">
                      Tester les annonces temps réel
                    </h4>
                    <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                      Silencieux automatiquement pendant un Examen Blanc jusqu'à la remise de copie.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          triggerDragonDemo(1, previewStage.stage, level, rankTitle, {
                            progressPercent: levelProgressPercent,
                            streakDays,
                            demoVariant: "wrong",
                          })
                        }
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <span className="block text-[12px] font-semibold text-foreground">
                            Piège QCM
                          </span>
                          <span className="block text-[10.5px] text-muted-foreground">
                            Verdict corail
                          </span>
                        </div>
                        <Play className="h-3.5 w-3.5 shrink-0 text-rose-500" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          triggerDragonDemo(1, previewStage.stage, level, rankTitle, {
                            progressPercent: levelProgressPercent,
                            streakDays,
                            demoVariant: "combo",
                          })
                        }
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <span className="block text-[12px] font-semibold text-foreground">
                            Combo ×5
                          </span>
                          <span className="block text-[10.5px] text-muted-foreground">
                            Sortie anti-toast
                          </span>
                        </div>
                        <Play className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          triggerDragonDemo(2, previewStage.stage, level, rankTitle, {
                            progressPercent: levelProgressPercent,
                            streakDays,
                          })
                        }
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <span className="block text-[12px] font-semibold text-foreground">
                            Fin de série
                          </span>
                          <span className="block text-[10.5px] text-muted-foreground">
                            Fanfare + bulle
                          </span>
                        </div>
                        <Play className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          playDragonSound("click");
                          onOpenChange(false);
                          scheduleDragonDemo(
                            80,
                            3,
                            previewStage.stage,
                            Math.max(level, previewStage.minLevel),
                            rankTitle,
                            {
                              progressPercent: levelProgressPercent,
                              streakDays,
                              demoVariant: "duelVictory",
                            }
                          );
                        }}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <span className="block text-[12px] font-semibold text-foreground">
                            Victoire Duel
                          </span>
                          <span className="block text-[10.5px] text-muted-foreground">
                            Arène + geyser
                          </span>
                        </div>
                        <Swords className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playDragonSound("click");
                          onOpenChange(false);
                          scheduleDragonDemo(
                            80,
                            3,
                            previewStage.stage,
                            Math.max(level, previewStage.minLevel),
                            rankTitle,
                            {
                              progressPercent: levelProgressPercent,
                              streakDays,
                              demoVariant: "examMajor",
                            }
                          );
                        }}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <span className="block text-[12px] font-semibold text-foreground">
                            Verdict Examen
                          </span>
                          <span className="block text-[10.5px] text-muted-foreground">
                            Tampon Major /20
                          </span>
                        </div>
                        <Trophy className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playDragonSound("click");
                          onOpenChange(false);
                          scheduleDragonDemo(
                            80,
                            3,
                            previewStage.stage,
                            Math.max(level, previewStage.minLevel),
                            rankTitle,
                            {
                              progressPercent: levelProgressPercent,
                              streakDays,
                              demoVariant: "badgeUnlock",
                            }
                          );
                        }}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left transition-colors hover:bg-secondary/70 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <span className="block text-[12px] font-semibold text-foreground">
                            Déblocage Badge
                          </span>
                          <span className="block text-[10.5px] text-muted-foreground">
                            Médaillon Or 3D
                          </span>
                        </div>
                        <Award className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playDragonSound("click");
                        onOpenChange(false);
                        scheduleDragonDemo(
                          80,
                          3,
                          previewStage.stage,
                          Math.max(level, previewStage.minLevel),
                          rankTitle,
                          {
                            progressPercent: levelProgressPercent,
                            streakDays,
                            demoVariant: "evolution",
                          }
                        );
                      }}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border-b-[3px] border-black/25 bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-sm transition-[opacity,transform] duration-100 hover:opacity-90 active:translate-y-[2px] active:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Lancer la scène d'évolution sans modale + geyser</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              ONGLET 2 : CARTE ACADÉMIQUE HOLOGRAPHIQUE 3D (DÉDIÉ, ZÉRO ENCOMBREMENT)
             ================================================================= */}
          {section === "carte" && (
            <div className="mx-auto max-w-[680px] space-y-4">
              <SovereignMemberCard
                profile={profile}
                avatarUrl={avatarUrl}
                level={level}
                rankTitle={rankTitle}
                totalXp={totalXp}
                xpInCurrentLevel={xpInCurrentLevel}
                xpRequiredForNextLevel={xpRequiredForNextLevel}
                levelProgressPercent={levelProgressPercent}
                streakDays={streakDays}
                dailyXpEarned={dailyBudget.xpEarnedToday}
                dailyCap={dailyCap}
                planTier={planBadge.tier}
                planLabel={planBadge.label}
                pinnedBadges={pinnedBadges}
                onTogglePin={handleTogglePin}
              />
            </div>
          )}

          {/* =================================================================
              ONGLET 3 : DISTINCTIONS (LISIBLE, GROUPÉE PAR PILIER, MÉDAILLES HÉRALDIQUES)
             ================================================================= */}
          {section === "distinctions" && (
            <div className="space-y-5">
              {/* Légende claire des 6 métaux + Filtre statut */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {(
                    ["bronze", "argent", "or", "platine", "obsidienne", "celeste"] as BadgeRarity[]
                  ).map((r) => (
                    <span
                      key={r}
                      className={cn(
                        "rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold",
                        RARITY_SPECS[r].pillClass
                      )}
                    >
                      {RARITY_SPECS[r].label}
                    </span>
                  ))}
                </div>

                <div className="inline-flex flex-wrap rounded-lg border border-border bg-secondary/50 p-0.5 text-[11.5px]">
                  {(
                    [
                      { id: "all" as const, label: "Toutes" },
                      { id: "unlocked" as const, label: `Débloquées (${unlockedBadges.length})` },
                      {
                        id: "locked" as const,
                        label: `À venir (${badges.length - unlockedBadges.length})`,
                      },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={statusFilter === st.id}
                      onClick={() => setStatusFilter(st.id)}
                      className={cn(
                        "rounded-md px-2.5 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        statusFilter === st.id
                          ? "bg-card text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sélecteur rapide de pilier */}
              <div className="flex flex-wrap items-center gap-1.5">
                {PILLAR_FILTERS.map((pf) => {
                  const active = pillarFilter === pf.id;
                  const pStat = pf.id !== "all" ? pillarStats.get(pf.id) : null;
                  return (
                    <button
                      key={pf.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPillarFilter(pf.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {pf.id !== "all" && renderBadgeIcon(pf.id, "h-3 w-3")}
                      <span>{pf.label}</span>
                      {pStat && (
                        <span
                          className={cn(
                            "font-mono text-[10px] tabular-nums",
                            active ? "text-background/75" : "text-muted-foreground"
                          )}
                        >
                          {pStat.unlocked}/{pStat.total}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Groupes de distinctions par pilier */}
              {groupedBadges.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card/70 py-12 px-6 text-center space-y-1.5">
                  <Sparkles className="h-5 w-5 text-muted-foreground mx-auto mb-1" />
                  <p className="text-sm font-semibold text-foreground">
                    Aucune distinction dans ce filtre
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Complétez une série QCM, un examen blanc ou vos fiches pour débloquer votre prochain insigne.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {groupedBadges.map(([category, group]) => {
                    const pStat = pillarStats.get(category);
                    return (
                      <section key={category} className="space-y-3">
                        <div className="flex items-center justify-between gap-2 border-b border-border/75 pb-2">
                          <div className="flex items-center gap-2 text-foreground">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-primary">
                              {renderBadgeIcon(category, "h-3.5 w-3.5")}
                            </span>
                            <h4 className="text-sm font-semibold">{group.label}</h4>
                          </div>
                          {pStat && (
                            <span className="font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
                              {pStat.unlocked} / {pStat.total} obtenues
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {group.items.map((badge) => {
                            const spec = RARITY_SPECS[badge.rarity];
                            return (
                              <div
                                key={badge.id}
                                className={cn(
                                  "group rounded-2xl border p-4 flex flex-col justify-between gap-3.5 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-[1px]",
                                  badge.unlocked
                                    ? cn("bg-card shadow-2xs", spec.cardBorderUnlocked)
                                    : "border-border/80 bg-card/65 hover:border-border"
                                )}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-3.5 min-w-0">
                                    <DistinctionHeraldicEmblem
                                      rarity={badge.rarity}
                                      category={badge.category}
                                      tier={badge.tier}
                                      unlocked={badge.unlocked}
                                      size="md"
                                    />

                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-[13.5px] font-semibold text-foreground leading-snug">
                                          {badge.name}
                                        </span>
                                      </div>
                                      <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                        <span
                                          className={cn(
                                            "rounded-md border px-1.5 py-[1px] font-mono text-[9.5px] font-semibold",
                                            spec.pillClass
                                          )}
                                        >
                                          {spec.label}
                                        </span>
                                        <span className="font-mono text-[10.5px] font-semibold text-primary tabular-nums">
                                          +{badge.xpBonus} XP
                                        </span>
                                      </div>
                                      <p className="text-[12px] text-muted-foreground leading-snug mt-1.5">
                                        {badge.description}
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                <div className="space-y-1.5 pt-2 border-t border-border/60">
                                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                                    <span className="text-muted-foreground truncate tabular-nums">
                                      {badge.requirementText}
                                    </span>
                                    {badge.unlocked ? (
                                      <button
                                        type="button"
                                        aria-pressed={Boolean(badge.pinnedOnCard)}
                                        onClick={() => handleTogglePin(badge)}
                                        className={cn(
                                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                          badge.pinnedOnCard
                                            ? "border-primary/40 bg-primary/10 text-primary"
                                            : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                                        )}
                                      >
                                        {badge.pinnedOnCard ? (
                                          <>
                                            <Check className="h-2.5 w-2.5" /> Épinglée
                                          </>
                                        ) : (
                                          <>
                                            <Pin className="h-2.5 w-2.5" /> Épingler
                                          </>
                                        )}
                                      </button>
                                    ) : (
                                      <span className="font-semibold text-foreground/75 tabular-nums shrink-0">
                                        {badge.progress}%
                                      </span>
                                    )}
                                  </div>

                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                                    <div
                                      className={cn(
                                        "h-full w-full origin-left rounded-full transition-transform duration-300",
                                        badge.unlocked ? spec.progressColor : "bg-foreground/30"
                                      )}
                                      style={{
                                        transform: `scaleX(${Math.max(0.02, badge.progress / 100)})`,
                                      }}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              ONGLET 4 : BARÈME XP & QUOTAS MÉRITOCRATIQUES
             ================================================================= */}
          {section === "bareme" && (
            <div className="mx-auto max-w-[740px] space-y-4">
              <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-foreground">
                    <Scale className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                    <span className="text-[13.5px] font-semibold">
                      Budget XP journalier méritocratique
                    </span>
                  </div>
                  <span className="font-mono text-[12px] font-semibold text-foreground tabular-nums">
                    {dailyBudget.xpEarnedToday} / {dailyCap} XP aujourd'hui
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-300"
                    style={{
                      transform: `scaleX(${Math.max(
                        0.02,
                        Math.min(1, dailyBudget.xpEarnedToday / Math.max(1, dailyCap))
                      )})`,
                    }}
                  />
                </div>

                <p className="text-[12px] text-muted-foreground leading-relaxed">
                  Chaque XP provient exclusivement d'un effort réel validé, plafonné à{" "}
                  <strong className="font-medium text-foreground">{dailyCap} XP par jour</strong>{" "}
                  pour récompenser la régularité plutôt que le bachotage.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card divide-y divide-border/70 overflow-hidden">
                {(Object.keys(DAILY_ACTION_QUOTAS) as StudyActionType[]).map((key) => {
                  const cfg = DAILY_ACTION_QUOTAS[key];
                  const used = dailyBudget.counts[key] || 0;
                  const reached = used >= cfg.maxPerDay;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-4 px-4 py-3 text-[12.5px]"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-foreground block truncate">
                          {cfg.label}
                        </span>
                        <span className="font-mono text-[11px] text-primary">
                          {cfg.rewardSummary}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                          reached
                            ? "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "border-border bg-secondary/60 text-foreground"
                        )}
                      >
                        {used} / {cfg.maxPerDay}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function BadgeDisplayModal({
  isOpen,
  onClose,
  initialSection = "distinctions",
}: {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: PrimaryModalSection;
  badges?: AcademicBadge[];
  totalXp?: number;
  level?: number;
  rankTitle?: string;
}) {
  if (!isOpen) return null;

  const profile = getSavedStudentProfile();
  const avatarUrl =
    profile.avatarUrl ||
    (typeof localStorage !== "undefined"
      ? localStorage.getItem(STUDENT_AVATAR_STORAGE_KEY)
      : null);

  return (
    <PrestigeRewardsModal
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      profile={profile}
      avatarUrl={avatarUrl}
      initialSection={initialSection}
    />
  );
}

export function BadgeDisplay() {
  const { unlockedBadges, totalBadgesCount } = useGamification();
  return (
    <div className="flex items-center gap-2">
      <Trophy className="h-4 w-4 text-primary" />
      <span className="font-mono text-[12px] font-semibold text-foreground tabular-nums">
        {unlockedBadges.length} / {totalBadgesCount} distinctions
      </span>
    </div>
  );
}

export default BadgeDisplay;
