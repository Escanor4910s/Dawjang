// src/components/gamification/BadgeDisplay.tsx
// Façade propre du Panthéon DawJang (~210 lignes, remplace l'ancien monolithe de 1 606 lignes).
// Préserve 100 % des exports historiques pour Settings.tsx, Dashboard.tsx et AppSidebar.tsx.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { CreditCard, Flame, Scale, Trophy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DawJangDragonIcon } from "@/components/landing/HippocampusLogo";
import { resolveUserPlanBadge } from "@/components/UserAvatar";
import {
  AcademicBadgeCrest,
  MilitaryMedalEmblem,
  renderBadgeIcon,
  type QuestBadgeItem,
} from "@/gamification/ui/pantheon/BadgeEmblemControls";
import { SovereignMemberCard } from "@/gamification/ui/pantheon/SovereignMemberCard";
import { DragonStudioTab } from "@/gamification/ui/pantheon/DragonStudioTab";
import { DistinctionsGridTab } from "@/gamification/ui/pantheon/DistinctionsGridTab";
import { XpBaremeTab } from "@/gamification/ui/pantheon/XpBaremeTab";
import {
  buildAcademicBadges,
  getStoredUserStats,
  togglePinnedBadge,
  useGamification,
  type AcademicBadge,
} from "@/hooks/useGamification";
import {
  STUDENT_AVATAR_STORAGE_KEY,
  getSavedStudentProfile,
  type StudentProfileSN,
} from "@/lib/studentProfile";
import { notify } from "@/lib/notificationHub";
import { cn } from "@/lib/utils";

export const BADGES_STORAGE_KEY = "dawjang_gamification_v3_merit";
export { AcademicBadgeCrest, MilitaryMedalEmblem, renderBadgeIcon };
export type { QuestBadgeItem };
export type PrimaryModalSection = "dragon" | "carte" | "distinctions" | "bareme";

const TAB_ORDER: readonly PrimaryModalSection[] = [
  "dragon",
  "carte",
  "distinctions",
  "bareme",
];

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
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const tabRefs = useRef<
    Partial<Record<PrimaryModalSection, HTMLButtonElement | null>>
  >({});

  useEffect(() => {
    const opening = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (opening) setSection(initialSection);
  }, [open, initialSection]);

  useEffect(() => {
    if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
  }, [section]);

  const planBadge = resolveUserPlanBadge(stats);
  const pinnedBadges = useMemo(
    () => unlockedBadges.filter((b) => b.pinnedOnCard),
    [unlockedBadges]
  );

  const handleTogglePin = (badge: AcademicBadge) => {
    if (!badge.unlocked) return;
    const res = togglePinnedBadge(badge.id);
    if (!res.ok && res.reason) {
      notify.warning("Ruban complet (5 max)", res.reason);
    }
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    currentId: PrimaryModalSection
  ) => {
    const idx = TAB_ORDER.indexOf(currentId);
    if (idx === -1) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TAB_ORDER.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TAB_ORDER.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const nextId = TAB_ORDER[nextIdx];
      setSection(nextId);
      tabRefs.current[nextId]?.focus();
    }
  };

  const ignoreAnnouncerOutside = (e: {
    target: EventTarget | null;
    preventDefault: () => void;
  }) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('[data-dragon-announcer="true"]')) {
      e.preventDefault();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-dialog-custom="true"
        onPointerDownOutside={ignoreAnnouncerOutside}
        onInteractOutside={ignoreAnnouncerOutside}
        className="flex max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-[min(95vw,940px)] flex-col gap-0 overflow-hidden rounded-[22px] border border-border/90 bg-background p-0 sm:max-h-[88vh] sm:w-[calc(100vw-3rem)] sm:max-w-[940px] sm:rounded-[26px] sm:p-0"
      >
        <DialogHeader className="shrink-0 space-y-0 border-b border-border/80 bg-card px-5 pb-0 pt-4 sm:px-6 sm:pt-5">
          <div className="flex items-center justify-between gap-3 pb-3.5 pr-11 sm:pr-12">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-secondary/60 text-foreground">
                <DawJangDragonIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="truncate font-serif text-[20px] font-normal leading-tight tracking-tight text-foreground sm:text-[22px]">
                  Panthéon DawJang
                </DialogTitle>
                <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
                  <span className="font-medium text-foreground/90">
                    {rankTitle}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums">
                    Niveau {level}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums">
                    {unlockedBadges.length}/{badges.length} distinctions
                  </span>
                </DialogDescription>
              </div>
            </div>

            <span className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-border bg-secondary/55 px-3 py-1.5 font-mono text-[11.5px] font-semibold text-foreground tabular-nums sm:inline-flex">
              <Trophy className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {totalXp.toLocaleString("fr-FR")} XP
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Sections du Panthéon"
            className="-mb-px flex items-center gap-1 overflow-x-auto scrollbar-none"
          >
            {(
              [
                { id: "dragon" as const, label: "Mon Dragon", icon: Flame },
                {
                  id: "carte" as const,
                  label: "Carte Académique",
                  icon: CreditCard,
                },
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
                    tabRefs.current[tab.id] = el;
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
                    "relative inline-flex shrink-0 items-center gap-1.5 rounded-t-lg px-3 py-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    active
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      active && "text-primary"
                    )}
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

        <div
          ref={bodyScrollRef}
          id={`pantheon-panel-${section}`}
          role="tabpanel"
          aria-labelledby={`pantheon-tab-${section}`}
          className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 py-5 pb-8 sm:px-6"
        >
          {section === "dragon" && (
            <DragonStudioTab
              level={level}
              rankTitle={rankTitle}
              totalXp={totalXp}
              xpInCurrentLevel={xpInCurrentLevel}
              xpRequiredForNextLevel={xpRequiredForNextLevel}
              levelProgressPercent={levelProgressPercent}
              streakDays={streakDays}
              onCloseModal={() => onOpenChange(false)}
            />
          )}

          {section === "carte" && (
            <div className="mx-auto max-w-[680px]">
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

          {section === "distinctions" && (
            <DistinctionsGridTab
              badges={badges}
              unlockedCount={unlockedBadges.length}
              onTogglePin={handleTogglePin}
            />
          )}

          {section === "bareme" && (
            <XpBaremeTab dailyBudget={dailyBudget} dailyCap={dailyCap} />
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
  let storedAvatar: string | null = null;
  try {
    storedAvatar =
      typeof localStorage !== "undefined"
        ? localStorage.getItem(STUDENT_AVATAR_STORAGE_KEY)
        : null;
  } catch {
    storedAvatar = null;
  }
  const avatarUrl = profile.avatarUrl || storedAvatar;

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
      <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
      <span className="font-mono text-[12px] font-semibold text-foreground tabular-nums">
        {unlockedBadges.length} / {totalBadgesCount} distinctions
      </span>
    </div>
  );
}

export default BadgeDisplay;
