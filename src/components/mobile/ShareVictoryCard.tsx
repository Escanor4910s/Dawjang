import React, { useContext, useState } from "react";
import { UNSAFE_NavigationContext } from "react-router-dom";
import { Check, Share2, Swords } from "lucide-react";
import { DawJangDragonIcon } from "@/components/landing/HippocampusLogo";
import { triggerHaptic } from "@/lib/mobileMotion";
import { cn } from "@/lib/utils";

export interface ShareVictoryCardProps {
  title: string;
  scoreOutOf20?: number;
  accuracyPct: number;
  subject?: string;
  streakDays?: number;
  className?: string;
}

export const ShareVictoryCard: React.FC<ShareVictoryCardProps> = ({
  title,
  scoreOutOf20,
  accuracyPct,
  subject,
  streakDays,
  className,
}) => {
  const navContext = useContext(UNSAFE_NavigationContext);
  const [shared, setShared] = useState(false);

  const goToDuels = () => {
    triggerHaptic("light");
    if (navContext?.navigator) {
      navContext.navigator.push("/duels");
    } else if (typeof window !== "undefined") {
      window.location.assign("/duels");
    }
  };

  const scoreLabel =
    typeof scoreOutOf20 === "number" ? `${scoreOutOf20}/20` : `${accuracyPct}%`;

  const shareMessage = [
    `DawJang — ${scoreLabel} sur « ${title} »${subject ? ` (${subject})` : ""}.`,
    streakDays && streakDays > 1 ? `Série active : ${streakDays} jours.` : "",
    `Qui fait mieux en Duel ? ${typeof window !== "undefined" ? window.location.origin : "https://obsmed.space"}`,
  ]
    .filter(Boolean)
    .join(" ");

  const handleShare = async () => {
    triggerHaptic("success");
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `DawJang — ${scoreLabel}`,
          text: shareMessage,
          url: window.location.origin,
        });
        setShared(true);
        setTimeout(() => setShared(false), 2000);
        return;
      } catch {
        // fallback WhatsApp
      }
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  };

  return (
    <div
      data-share-victory-card="true"
      className={cn(
        "rounded-2xl border border-border/80 bg-card p-4 space-y-3 text-left",
        className
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background">
            <DawJangDragonIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-foreground">
              {title}
            </p>
            {subject && (
              <p className="truncate text-[11.5px] text-muted-foreground">
                {subject}
              </p>
            )}
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 font-mono text-xs font-bold text-primary tabular-nums">
          {scoreLabel}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void handleShare()}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-foreground px-3 text-xs font-semibold text-background active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {shared ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          ) : (
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{shared ? "Partagé" : "Partager promo"}</span>
        </button>

        <button
          type="button"
          onClick={goToDuels}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3 text-xs font-semibold text-primary active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Swords className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Défier en Duel</span>
        </button>
      </div>
    </div>
  );
};
