// src/components/gamification/BadgeDisplay.tsx
import React, { useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  Brain,
  Check,
  Flame,
  Lock,
  Pin,
  Scale,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trophy,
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
  type AcademicBadge,
  type BadgeCategory,
  type BadgeRarity,
  DAILY_ACTION_QUOTAS,
  DAILY_XP_CAP,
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
import { resolveUserPlanBadge } from "@/components/UserAvatar";
import { notify } from "@/lib/notificationHub";
import { cn } from "@/lib/utils";

// Exports conservés pour rétrocompatibilité stricte avec Settings.tsx, Dashboard.tsx, AppSidebar.tsx & GamificationWidget.tsx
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
    default:
      return <Award className={className} />;
  }
}

const RARITY_STYLES: Record<
  BadgeRarity,
  { label: string; plate: string; ring: string; tag: string }
> = {
  bronze: {
    label: "Bronze",
    plate: "bg-[#2C221C] text-[#D8A379] border-[#A87148]/50",
    ring: "border-[#A87148]/40 text-[#9B633A] dark:text-[#D8A379] bg-[#A87148]/10",
    tag: "text-[#9B633A] dark:text-[#D8A379] border-[#A87148]/30 bg-[#A87148]/[0.08]",
  },
  argent: {
    label: "Argent",
    plate: "bg-[#22252A] text-[#D8DEE9] border-[#94A3B8]/50",
    ring: "border-slate-400/45 text-slate-700 dark:text-slate-300 bg-slate-500/10",
    tag: "text-slate-700 dark:text-slate-300 border-slate-400/35 bg-slate-500/[0.08]",
  },
  or: {
    label: "Or",
    plate: "bg-[#262014] text-[#E5C16C] border-[#C89D3C]/60",
    ring: "border-amber-500/45 text-amber-700 dark:text-amber-300 bg-amber-500/10",
    tag: "text-amber-800 dark:text-amber-300 border-amber-500/35 bg-amber-500/10",
  },
  platine: {
    label: "Platine",
    plate: "bg-[#1A2326] text-[#9EE2EA] border-[#59B5C2]/55",
    ring: "border-cyan-500/40 text-cyan-800 dark:text-cyan-300 bg-cyan-500/10",
    tag: "text-cyan-800 dark:text-cyan-300 border-cyan-500/30 bg-cyan-500/10",
  },
  obsidienne: {
    label: "Obsidienne",
    plate: "bg-[#141312] text-[#F28C67] border-[#C96442]/70",
    ring: "border-[#C96442]/50 text-[#C96442] bg-[#C96442]/[0.12]",
    tag: "text-[#C96442] border-[#C96442]/35 bg-[#C96442]/10",
  },
};

/**
 * Sceau géométrique de distinction (design architectural, zéro clipart)
 */
export function MilitaryMedalEmblem({
  badge,
  size = "md",
  onClick,
}: {
  badge: Pick<AcademicBadge, "id" | "name" | "category" | "rarity" | "tier"> | QuestBadgeItem;
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
}) {
  const rarity: BadgeRarity = ("rarity" in badge && badge.rarity) || "bronze";
  const category = "category" in badge ? badge.category : (badge as QuestBadgeItem).iconKey;
  const label = "name" in badge ? badge.name : (badge as QuestBadgeItem).title;
  const tier = "tier" in badge ? badge.tier : 1;
  const style = RARITY_STYLES[rarity];

  const box =
    size === "sm"
      ? "h-8 w-8 rounded-[5px]"
      : size === "lg"
      ? "h-12 w-12 rounded-[7px]"
      : "h-10 w-10 rounded-[6px]";

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className={cn(
        "group relative inline-flex items-center justify-center border transition-all duration-150 select-none",
        box,
        style.plate,
        onClick && "cursor-pointer hover:-translate-y-0.5 hover:shadow-md active:scale-95"
      )}
    >
      {renderBadgeIcon(category, size === "sm" ? "h-3.5 w-3.5" : "h-[18px] w-[18px]")}
      <span className="absolute -bottom-1 -right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-[3px] bg-[#141312] border border-white/20 px-0.5 font-mono text-[8px] font-bold text-white/90">
        {tier}
      </span>
    </button>
  );
}

/**
 * Emblème géométrique unifié utilisé par AppSidebar.tsx et Dashboard.tsx
 */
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
    const box =
      size === "sm"
        ? "h-8 w-8 rounded-[5px]"
        : size === "lg"
        ? "h-12 w-12 rounded-[7px]"
        : "h-10 w-10 rounded-[6px]";
    return (
      <span
        title={`${badge.name} (verrouillée)`}
        className={cn(
          "inline-flex shrink-0 items-center justify-center border border-border bg-secondary/70 text-muted-foreground select-none",
          box
        )}
      >
        <Lock className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </span>
    );
  }
  return <MilitaryMedalEmblem badge={badge} size={size} onClick={onClick} />;
}

type ModalTab = "all" | "unlocked" | BadgeCategory | "bareme";

export function PrestigeRewardsModal({
  open,
  onOpenChange,
  profile,
  avatarUrl,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: StudentProfileSN;
  avatarUrl: string | null;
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

  const [activeTab, setActiveTab] = useState<ModalTab>("all");

  const planBadge = resolveUserPlanBadge(stats);
  const pinnedBadges = useMemo(
    () => unlockedBadges.filter((b) => b.pinnedOnCard),
    [unlockedBadges]
  );

  const initials =
    profile.fullName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase() || "DJ";

  const filteredBadges = useMemo(() => {
    if (activeTab === "bareme") return [];
    if (activeTab === "all") return badges;
    if (activeTab === "unlocked") return unlockedBadges;
    return badges.filter((b) => b.category === activeTab);
  }, [badges, unlockedBadges, activeTab]);

  const dailyPct = Math.min(100, Math.round((dailyBudget.xpEarnedToday / dailyCap) * 100));

  const handleTogglePin = (badge: AcademicBadge) => {
    if (!badge.unlocked) return;
    const res = togglePinnedBadge(badge.id);
    if (!res.ok && res.reason) {
      notify.warning("Ruban complet (5 max)", res.reason);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[760px] max-h-[88vh] p-0 overflow-hidden rounded-[10px] border border-[#18181B]/[0.18] dark:border-white/[0.14] bg-[#FAF8F5] dark:bg-[#141312] gap-0">
        {/* EN-TÊTE SOBRE */}
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-border/80 bg-[#FFFFFF] dark:bg-[#1A1917]">
          <div className="flex items-center justify-between gap-4 pr-6">
            <div>
              <DialogTitle className="font-serif text-[22px] font-normal tracking-tight text-foreground">
                Distinctions Académiques & Progression
              </DialogTitle>
              <DialogDescription className="text-[12.5px] text-muted-foreground mt-0.5">
                Chaque XP et chaque distinction reflètent uniquement vos révisions, QCM, examens blancs et synthèses validés.
              </DialogDescription>
            </div>
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-border bg-secondary/70 px-2.5 py-1 font-mono text-[11px] font-semibold text-foreground">
                <Trophy className="h-3.5 w-3.5 text-[#C96442]" />
                {unlockedBadges.length} / {badges.length}
              </span>
            </div>
          </div>
        </DialogHeader>

        <div className="overflow-y-auto px-6 py-5 space-y-5 max-h-[calc(88vh-92px)]">
          {/* 1. CARTE ACADÉMIQUE ARCHITECTURALE (mat, filets fins, zéro blob flou) */}
          <div className="rounded-[8px] border border-[#2B2926] bg-[#161513] text-[#F5F2EC] p-5 shadow-[0_14px_34px_-14px_rgba(0,0,0,0.45)]">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={profile.fullName}
                    className="h-12 w-12 rounded-[6px] object-cover border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[6px] border border-white/15 bg-[#23211E] font-mono text-sm font-bold text-[#F5F2EC]">
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-white/60">
                    <DawJangDragonIcon className="h-3.5 w-3.5 text-[#C96442]" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em]">
                      CARTE ACADÉMIQUE DAWJANG
                    </span>
                  </div>
                  <h3 className="text-[17px] font-semibold tracking-tight text-white truncate mt-0.5">
                    {profile.fullName}
                  </h3>
                  <p className="text-[11.5px] text-white/60 truncate">
                    {formatFullStudyLevel(profile.studyLevel)} · {rankTitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#C96442]/50 bg-[#C96442]/[0.18] px-2.5 py-1 font-mono text-[12px] font-bold text-[#F5A384]">
                  LV.{level}
                </span>
                <span className="inline-flex items-center rounded-[5px] border border-white/15 bg-white/[0.06] px-2 py-1 font-mono text-[10.5px] font-semibold text-white/85">
                  {planBadge.label}
                </span>
              </div>
            </div>

            {/* DOUBLE JAUGE : PROGRESSION NIVEAU + BUDGET QUOTIDIEN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 pt-4 border-t border-white/[0.08]">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-white/60">Palier LV.{level + 1}</span>
                  <span className="text-white/90 tabular-nums">
                    {xpInCurrentLevel.toLocaleString("fr-FR")} / {xpRequiredForNextLevel.toLocaleString("fr-FR")} XP ({levelProgressPercent}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-[2px] bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#C96442] transition-all duration-500"
                    style={{ width: `${levelProgressPercent}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-white/60">Budget XP du jour</span>
                  <span className="text-white/90 tabular-nums">
                    {dailyBudget.xpEarnedToday} / {dailyCap} XP · {streakDays}j de série
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-[2px] bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${dailyPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* RUBAN DES 5 DISTINCTIONS ÉPINGLÉES */}
            <div className="mt-4 pt-3.5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-white/50 mr-1">
                  Épinglées ({pinnedBadges.length}/5)
                </span>
                {pinnedBadges.length === 0 ? (
                  <span className="text-[11.5px] text-white/45 italic">
                    Débloquez une distinction pour l’épingler ici
                  </span>
                ) : (
                  pinnedBadges.map((b) => (
                    <MilitaryMedalEmblem
                      key={b.id}
                      badge={b}
                      size="sm"
                      onClick={() => handleTogglePin(b)}
                    />
                  ))
                )}
              </div>
              <span className="font-mono text-[10.5px] text-white/50 tabular-nums">
                TOTAL : {totalXp.toLocaleString("fr-FR")} XP
              </span>
            </div>
          </div>

          {/* 2. BARRE D'ONGLETS PAR PILIER + BARÈME TRANSPARENT */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all" as const, label: `Tout (${badges.length})` },
              { id: "unlocked" as const, label: `Débloquées (${unlockedBadges.length})` },
              { id: "memorisation" as const, label: "Flashcards" },
              { id: "qcm" as const, label: "QCM" },
              { id: "precision" as const, label: "Examens Blancs" },
              { id: "cadence" as const, label: "Assiduité" },
              { id: "duels" as const, label: "Arène" },
              { id: "synthese" as const, label: "Synthèses" },
              { id: "bareme" as const, label: "Barème & Quotas" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "shrink-0 rounded-[5px] border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer",
                  activeTab === tab.id
                    ? "border-[#18181B] bg-[#18181B] text-[#FAF8F5] dark:border-[#FAF8F5] dark:bg-[#FAF8F5] dark:text-[#18181B]"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* 3. CONTENU : BARÈME & QUOTAS OU GRILLE DES DISTINCTIONS */}
          {activeTab === "bareme" ? (
            <div className="space-y-3">
              <div className="rounded-[6px] border border-border bg-card p-3.5 flex items-start gap-3">
                <Scale className="h-4 w-4 text-[#C96442] shrink-0 mt-0.5" />
                <div className="text-[12px] text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">Économie méritocratique anti-abus :</strong> aucun XP n’est accordé lors d’une suppression, d’une navigation ou d’un clic vide. Chaque activité dispose d’un quota quotidien dans le plafond global de <strong className="text-foreground">{dailyCap} XP/jour</strong>.
                </div>
              </div>

              <div className="rounded-[6px] border border-border bg-card divide-y divide-border/70 overflow-hidden">
                {(Object.keys(DAILY_ACTION_QUOTAS) as StudyActionType[]).map((key) => {
                  const cfg = DAILY_ACTION_QUOTAS[key];
                  const used = dailyBudget.counts[key] || 0;
                  const reached = used >= cfg.maxPerDay;
                  return (
                    <div key={key} className="flex items-center justify-between gap-4 px-4 py-2.5 text-[12.5px]">
                      <div className="min-w-0">
                        <span className="font-medium text-foreground block truncate">{cfg.label}</span>
                        <span className="font-mono text-[11px] text-[#C96442]">{cfg.rewardSummary}</span>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                          reached
                            ? "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "border-border bg-secondary/60 text-foreground"
                        )}
                      >
                        {used} / {cfg.maxPerDay} aujourd'hui
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredBadges.length === 0 ? (
                <div className="sm:col-span-2 rounded-[6px] border border-dashed border-border bg-card/50 py-10 px-6 text-center space-y-1">
                  <Sparkles className="h-5 w-5 text-muted-foreground mx-auto mb-1" />
                  <p className="text-[13.5px] font-medium text-foreground">
                    Aucune distinction débloquée dans cette catégorie pour le moment
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    Terminez une session de Flashcards, un QCM ou un Examen Blanc pour débloquer votre premier sceau.
                  </p>
                </div>
              ) : (
                filteredBadges.map((badge) => {
                  const rStyle = RARITY_STYLES[badge.rarity];
                  return (
                    <div
                      key={badge.id}
                      className={cn(
                        "rounded-[6px] border p-3.5 flex flex-col justify-between gap-3 transition-colors",
                        badge.unlocked
                          ? "border-[#18181B]/[0.18] dark:border-white/15 bg-card"
                          : "border-border/75 bg-card/55"
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] border",
                              badge.unlocked
                                ? rStyle.ring
                                : "border-border bg-secondary/60 text-muted-foreground"
                            )}
                          >
                            {badge.unlocked ? (
                              renderBadgeIcon(badge.category, "h-4 w-4")
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[13px] font-semibold text-foreground leading-snug">
                                {badge.name}
                              </span>
                              <span
                                className={cn(
                                  "rounded-[4px] border px-1.5 py-[0.5px] font-mono text-[9px] font-semibold uppercase",
                                  rStyle.tag
                                )}
                              >
                                {rStyle.label}
                              </span>
                            </div>
                            <p className="text-[11.5px] text-muted-foreground leading-snug mt-0.5">
                              {badge.description}
                            </p>
                          </div>
                        </div>

                        <span className="font-mono text-[10.5px] font-semibold text-[#C96442] shrink-0">
                          +{badge.xpBonus} XP
                        </span>
                      </div>

                      {/* Barre de progression réelle + action Épingler */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono">
                          <span className="text-muted-foreground truncate">
                            {badge.requirementText}
                          </span>
                          {badge.unlocked ? (
                            <button
                              type="button"
                              onClick={() => handleTogglePin(badge)}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors cursor-pointer shrink-0",
                                badge.pinnedOnCard
                                  ? "border-[#C96442]/40 bg-[#C96442]/[0.12] text-[#C96442]"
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
                            <span className="text-muted-foreground tabular-nums shrink-0">
                              {badge.progress}%
                            </span>
                          )}
                        </div>

                        <div className="h-1.5 w-full rounded-[2px] bg-secondary overflow-hidden">
                          <div
                            className={cn(
                              "h-full transition-all duration-300",
                              badge.unlocked ? "bg-[#C96442]" : "bg-foreground/45"
                            )}
                            style={{ width: `${badge.progress}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Wrapper rétrocompatible pour AppSidebar.tsx & Dashboard.tsx :
 * ouvre exactement la même PrestigeRewardsModal unifiée et méritocratique.
 */
export function BadgeDisplayModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
  badges?: AcademicBadge[];
  totalXp?: number;
  level?: number;
  rankTitle?: string;
}) {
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
    />
  );
}

export function BadgeDisplay() {
  const { unlockedBadges, totalBadgesCount } = useGamification();
  return (
    <div className="flex items-center gap-2">
      <Trophy className="h-4 w-4 text-[#C96442]" />
      <span className="font-mono text-[12px] font-semibold text-foreground">
        {unlockedBadges.length} / {totalBadgesCount} distinctions
      </span>
    </div>
  );
}

export default BadgeDisplay;
