// src/components/gamification/GamificationWidget.tsx
// Widget de progression réel (zéro donnée codée en dur) :
// - Vraie matrice 28 jours issue de studyEngine.ts
// - Compteur 48 distinctions réelles ouvrant le vrai Panthéon
// - Barre d'XP GPU (scaleX) + compteurs fluides <NumberFlow> + lastXpGain en direct

import React, { useMemo, useEffect, useState } from "react";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Flame, ShieldCheck, Sparkles, User } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useGamification } from "@/hooks/useGamification";
import { BadgeDisplayModal } from "@/components/gamification/BadgeDisplay";
import { MOTION_SPRINGS } from "@/gamification/tokens";
import { STUDENT_AVATAR_STORAGE_KEY } from "@/lib/studentProfile";
import { cn } from "@/lib/utils";

const WEEKDAY_LETTERS = ["D", "L", "M", "M", "J", "V", "S"] as const;

function buildRollingWeekdayHeaders(today: Date = new Date()): string[] {
  const start = new Date(today);
  start.setDate(today.getDate() - 27);
  const startDow = start.getDay();
  return Array.from({ length: 7 }, (_, idx) => WEEKDAY_LETTERS[(startDow + idx) % 7]);
}

function readAvatarSafe(): string | null {
  try {
    return typeof localStorage !== "undefined"
      ? localStorage.getItem(STUDENT_AVATAR_STORAGE_KEY)
      : null;
  } catch {
    return null;
  }
}

export function GamificationWidget() {
  const {
    stats,
    progress,
    lastXpGain,
    unlockedBadges,
    totalBadgesCount,
    activityMatrix28d,
    activePercent28d,
    xpRemainingToLevelUp,
  } = useGamification();

  const [avatarUrl, setAvatarUrl] = useState<string | null>(readAvatarSafe);
  const [pantheonOpen, setPantheonOpen] = useState(false);
  const weekdayHeaders = useMemo(() => buildRollingWeekdayHeaders(), []);

  useEffect(() => {
    let mounted = true;
    const syncAvatar = () => {
      if (mounted) setAvatarUrl(readAvatarSafe());
    };

    supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      const metaPhoto =
        data?.user?.user_metadata?.avatar_url ||
        data?.user?.user_metadata?.picture ||
        null;
      if (metaPhoto && !readAvatarSafe()) {
        setAvatarUrl(metaPhoto);
        try {
          localStorage.setItem(STUDENT_AVATAR_STORAGE_KEY, metaPhoto);
        } catch {
          // Ignore quota
        }
      }
    });

    window.addEventListener("hippocampus-profile-updated", syncAvatar);
    return () => {
      mounted = false;
      window.removeEventListener("hippocampus-profile-updated", syncAvatar);
    };
  }, []);

  return (
    <>
      <div className="group space-y-5 rounded-2xl border border-border/85 bg-card p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] transition-colors duration-200 hover:border-foreground/25">
        {/* Dernier gain XP en direct */}
        <AnimatePresence>
          {lastXpGain && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={MOTION_SPRINGS.snappy}
              className="flex items-center justify-between gap-2 rounded-xl border border-primary/35 bg-primary/10 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="truncate text-[12px] font-medium text-foreground">
                  {lastXpGain.reason}
                </span>
              </div>
              <span className="shrink-0 font-mono text-[11.5px] font-bold text-primary tabular-nums">
                +<NumberFlow locales="fr-FR" value={lastXpGain.amount} /> XP
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 1. En-tête : Avatar + Grade dynamique + Série */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="relative h-12 w-12 shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Avatar utilisateur"
                  className="h-12 w-12 rounded-2xl border border-border object-cover shadow-sm"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/35 bg-primary/10 text-primary shadow-sm">
                  <User className="h-5 w-5" aria-hidden="true" />
                </div>
              )}
              <span className="absolute -right-2 -top-1.5 rounded-full border border-border bg-secondary px-1.5 py-[1px] font-mono text-[9px] font-bold text-foreground shadow-sm tabular-nums">
                LV.{stats.level}
              </span>
              {stats.isPremium && (
                <span className="absolute -bottom-1.5 -right-2 rounded-full bg-primary px-1.5 py-[1px] font-mono text-[8px] font-bold uppercase text-primary-foreground ring-2 ring-card">
                  PRO
                </span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11.5px] font-bold text-primary tabular-nums">
                  LV.{stats.level}
                </span>
                <h3 className="truncate text-[14px] font-semibold text-foreground transition-colors group-hover:text-primary">
                  {stats.rankTitle}
                </h3>
              </div>
              <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                Prochain palier dans{" "}
                <strong className="font-mono text-foreground tabular-nums">
                  <NumberFlow locales="fr-FR" value={xpRemainingToLevelUp} /> XP
                </strong>
              </p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-border/70 bg-secondary/80 px-2.5 py-1 font-mono text-[11.5px] font-semibold text-foreground tabular-nums">
            <Flame className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {stats.streak} j
          </span>
        </div>

        {/* 2. Barre d'XP temps réel (transform scaleX GPU) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between font-mono text-[11.5px]">
            <span className="text-muted-foreground">
              Expérience LV.{stats.level}
            </span>
            <span className="font-semibold text-foreground tabular-nums">
              <NumberFlow locales="fr-FR" value={stats.xp} /> /{" "}
              {stats.nextLevelXp.toLocaleString("fr-FR")} XP ({progress}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-500 ease-out"
              style={{
                transform: `scaleX(${Math.max(0.02, Math.min(1, progress / 100))})`,
              }}
            />
          </div>
          <div className="flex items-center justify-between pt-0.5 font-mono text-[10.5px] text-muted-foreground">
            <span>XP totaux cumulés</span>
            <span className="font-semibold text-foreground tabular-nums">
              <NumberFlow locales="fr-FR" value={stats.totalXp} /> XP
            </span>
          </div>
        </div>

        {/* 3. Vraie matrice de régularité sur 28 jours glissants */}
        <div className="space-y-2.5 rounded-xl border border-border/75 bg-background/50 p-3.5">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="font-semibold text-foreground">
              Régularité réelle (28 j)
            </span>
            <span className="font-mono text-[11px] font-semibold text-primary tabular-nums">
              {activePercent28d}% actif
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center font-mono text-[10px] text-muted-foreground">
            {weekdayHeaders.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>

          <div
            className="space-y-1.5"
            aria-label={`Activité quotidienne des 28 derniers jours : ${activePercent28d} % de jours actifs`}
          >
            {activityMatrix28d.map((week, wIdx) => (
              <div key={wIdx} className="grid grid-cols-7 gap-1.5">
                {week.map((intensity, dIdx) => (
                  <div
                    key={dIdx}
                    className={cn(
                      "h-5 w-full rounded-[5px] transition-transform duration-150 hover:scale-105",
                      intensity === 0
                        ? "border border-border/50 bg-secondary"
                        : intensity === 1
                        ? "bg-primary/25"
                        : intensity === 2
                        ? "bg-primary/50"
                        : intensity === 3
                        ? "bg-primary/75"
                        : "bg-primary shadow-[0_1px_4px_rgba(40,190,128,0.28)]"
                    )}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* 4. Accès direct au Panthéon complet (48 distinctions réelles) */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
            <ShieldCheck
              className="h-3.5 w-3.5 text-primary"
              aria-hidden="true"
            />
            <span className="tabular-nums">
              {unlockedBadges.length} / {totalBadgesCount} distinctions
            </span>
          </div>

          <button
            type="button"
            onClick={() => setPantheonOpen(true)}
            className="inline-flex items-center gap-1 rounded text-[12px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Panthéon et Badges</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <BadgeDisplayModal
        isOpen={pantheonOpen}
        onClose={() => setPantheonOpen(false)}
        initialSection="distinctions"
      />
    </>
  );
}

export default GamificationWidget;
