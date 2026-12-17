// src/components/mascot/DragonPageCompanionStrip.tsx
// Bandeau compagnon contextuel discret (1 ligne, 0 bruit) pour les pages d'organisation et d'analyse :
// Agenda (/planning), Radar Ciblage (/predictions), Progrès (/stats), Communauté (/community), Cours & Résumés.

import React from "react";
import { DawJangDragonMascot } from "@/components/mascot/DawJangDragonMascot";
import { playDragonSound } from "@/lib/dragonAudio";
import type { DragonMood, DragonProp } from "@/lib/dragonEventBus";
import { useGamification } from "@/hooks/useGamification";
import { cn } from "@/lib/utils";

export interface DragonPageCompanionStripProps {
  title: string;
  message: string;
  mood?: DragonMood;
  prop?: DragonProp;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const DragonPageCompanionStrip: React.FC<DragonPageCompanionStripProps> = ({
  title,
  message,
  mood = "proudCoach",
  prop = "none",
  actionLabel,
  onAction,
  className,
}) => {
  const { level } = useGamification();

  return (
    <aside
      aria-label={title}
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/90 px-4 py-3",
        className
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <DawJangDragonMascot
          level={level}
          mood={mood}
          prop={prop}
          size="sm"
          className="h-11 w-11 shrink-0"
          interactive
        />
        <div className="min-w-0">
          <p className="text-[13px] font-semibold leading-snug text-foreground truncate">
            {title}
          </p>
          <p className="text-[12px] leading-snug text-muted-foreground line-clamp-2">
            {message}
          </p>
        </div>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={() => {
            playDragonSound("click");
            onAction();
          }}
          className="shrink-0 self-start sm:self-center inline-flex h-9 items-center justify-center rounded-xl border-b-[3px] border-black/25 bg-primary px-3.5 text-[12px] font-semibold text-primary-foreground transition-[opacity,transform] duration-100 hover:opacity-90 active:translate-y-[2px] active:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {actionLabel}
        </button>
      )}
    </aside>
  );
};

export default DragonPageCompanionStrip;
