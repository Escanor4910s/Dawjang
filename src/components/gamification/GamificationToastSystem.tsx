// src/components/gamification/GamificationToastSystem.tsx
// Surface Tier 1 / Tier 2 unifiée (Sonner v2 + NumberFlow + contraste garanti clair/sombre).
// Remplace CelebrationOverlay.tsx et les Modes 1/2A/2B de DragonAnnouncerStage.tsx sans collision header.

import React from "react";
import { Toaster, toast } from "sonner";
import NumberFlow from "@number-flow/react";
import {
  Award,
  CheckCircle2,
  Flame,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { DawJangDragonMascot } from "@/components/mascot/DawJangDragonMascot";
import type { DragonAnnouncementEvent } from "@/lib/dragonEventBus";
import { cn } from "@/lib/utils";

export const GAMIFICATION_TOASTER_ID = "dawjang-gamification";

/** À monter une seule fois à la racine (via GamificationRootStage dans Layout.tsx). */
export const GamificationToaster: React.FC = () => (
  <Toaster
    id={GAMIFICATION_TOASTER_ID}
    position="bottom-center"
    visibleToasts={2}
    gap={10}
    offset={20}
    expand={false}
    toastOptions={{
      unstyled: true,
      className: "w-[min(92vw,440px)] pointer-events-auto",
    }}
  />
);

export function showGamificationVerdictToast(
  evt: DragonAnnouncementEvent
): string | number {
  const isError = evt.kind === "encourage";
  const isCombo = evt.kind === "combo";
  const isTier2 = evt.tier === 2;
  const duration = isError ? 3600 : isTier2 ? 5000 : isCombo ? 2400 : 2800;

  return toast.custom(
    (toastId) => (
      <div
        data-dragon-announcer="true"
        className={cn(
          "group relative flex items-center gap-3 overflow-hidden rounded-2xl border px-3.5 py-3 shadow-[0_20px_48px_-16px_rgba(0,0,0,0.28)] backdrop-blur-xl transition-transform duration-150",
          isError
            ? "border-rose-500/40 bg-card/95 text-foreground"
            : isCombo
            ? "border-amber-400/55 bg-[#121916]/95 text-white"
            : isTier2
            ? "border-emerald-500/45 bg-card/95 text-foreground"
            : "border-emerald-500/35 bg-card/95 text-foreground"
        )}
      >
        {/* Médaillon Mascotte contenu proprement dans son écrin */}
        <div
          className={cn(
            "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border",
            isError
              ? "border-rose-500/25 bg-rose-500/10"
              : isCombo
              ? "border-amber-400/30 bg-amber-400/15"
              : "border-emerald-500/25 bg-emerald-500/10"
          )}
        >
          <DawJangDragonMascot
            stageOverride={evt.stage}
            mood={evt.mood}
            prop={evt.prop}
            size="sm"
            className="h-10 w-10"
            burstNonce={Math.max(2, evt.timestamp)}
          />
        </div>

        {/* Contenu hiérarchisé */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 truncate text-[13px] font-semibold tracking-tight">
              {isError ? (
                <ShieldAlert
                  className="h-3.5 w-3.5 shrink-0 text-rose-500"
                  aria-hidden="true"
                />
              ) : isCombo ? (
                <Flame
                  className="h-3.5 w-3.5 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
              ) : evt.kind === "badge" ? (
                <Award
                  className="h-3.5 w-3.5 shrink-0 text-amber-500"
                  aria-hidden="true"
                />
              ) : isTier2 ? (
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{evt.title}</span>
            </span>

            {Boolean(evt.xpDelta && evt.xpDelta > 0) && (
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums",
                  isError
                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                    : isCombo
                    ? "bg-amber-400 text-amber-950"
                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                )}
              >
                +<NumberFlow value={evt.xpDelta ?? 0} /> XP
              </span>
            )}
          </div>

          <p
            className={cn(
              "mt-0.5 line-clamp-2 text-[12px] leading-snug",
              isCombo ? "text-white/80" : "text-muted-foreground"
            )}
          >
            {evt.quip}
          </p>

          {/* Barre de progression GPU (scaleX) pour les jalons Tier 2 */}
          {isTier2 && typeof evt.levelProgressPercent === "number" && (
            <div className="mt-2 flex items-center gap-2.5">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-transform duration-700 ease-out"
                  style={{
                    transform: `scaleX(${Math.max(
                      0.03,
                      Math.min(1, evt.levelProgressPercent / 100)
                    )})`,
                  }}
                />
              </div>
              <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-semibold tabular-nums text-muted-foreground">
                <span>LV.{evt.level}</span>
                <span>{evt.levelProgressPercent}%</span>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => toast.dismiss(toastId)}
          aria-label="Fermer la notification"
          className={cn(
            "shrink-0 rounded-lg p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isCombo
              ? "text-white/65 hover:bg-white/10 hover:text-white"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          )}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    ),
    {
      toasterId: GAMIFICATION_TOASTER_ID,
      id: isCombo ? "dawjang-combo-live" : evt.id,
      duration,
    }
  );
}
