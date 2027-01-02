// src/gamification/ui/pantheon/SovereignMemberCard.tsx
// Carte Académique holographique 3D avec Ascension infinie, DragonDotLottie et export PNG HD.

import React, { useId, useRef, useState } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { Download, Infinity as InfinityIcon, Loader2 } from "lucide-react";
import { DawJangDragonIcon } from "@/components/landing/HippocampusLogo";
import { getDragonStageForLevel } from "@/components/mascot/DawJangDragonMascot";
import { PlanTierIconBadge } from "@/components/UserAvatar";
import { DragonVectorMascot } from "@/gamification/mascot/DragonVectorMascot";
import {
  resolveDragonAscension,
  resolveDragonStage,
} from "@/gamification/tokens";
import { MilitaryMedalEmblem } from "@/gamification/ui/pantheon/BadgeEmblemControls";
import type { AcademicBadge } from "@/hooks/useGamification";
import {
  formatFullStudyLevel,
  type StudentProfileSN,
} from "@/lib/studentProfile";
import { notify } from "@/lib/notificationHub";

function buildMemberSerial(fullName: string, level: number): string {
  let hash = 2026;
  for (let i = 0; i < fullName.length; i++) {
    hash = (hash * 31 + fullName.charCodeAt(i)) % 9999;
  }
  return `DJ-${String(level).padStart(2, "0")}-${String(hash).padStart(4, "0")}`;
}

export interface SovereignMemberCardProps {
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

export const SovereignMemberCard: React.FC<SovereignMemberCardProps> = ({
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
  const reducedMotion = Boolean(useReducedMotion());
  const guillocheId = useId();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState(false);

  const stageInfo = getDragonStageForLevel(level);
  const stageNum = resolveDragonStage(level);
  const ascension = resolveDragonAscension(level);
  const serial = buildMemberSerial(profile.fullName, level);
  const dailyPct = Math.min(
    100,
    Math.round((dailyXpEarned / Math.max(1, dailyCap)) * 100)
  );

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
    if (reducedMotion || e.pointerType !== "mouse") return;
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
      await new Promise((resolve) =>
        requestAnimationFrame(() => resolve(undefined))
      );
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
        className="relative overflow-hidden rounded-[20px] border border-[#E2B45A]/35 bg-gradient-to-br from-[#0F241C] via-[#153126] to-[#1C1713] p-5 text-[#FAF8F5] shadow-[0_24px_56px_-18px_rgba(6,18,13,0.68)] sm:p-6"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 600 320"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
        >
          <defs>
            <pattern
              id={guillocheId}
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M0 14 Q7 4 14 14 T28 14"
                fill="none"
                stroke="#E2B45A"
                strokeWidth="0.7"
              />
              <path
                d="M0 28 Q7 18 14 28 T28 28"
                fill="none"
                stroke="#6CC29B"
                strokeWidth="0.5"
              />
            </pattern>
          </defs>
          <rect width="600" height="320" fill={`url(#${guillocheId})`} />
        </svg>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-14 -right-10 h-[290px] w-[290px] text-[#E5C16C] opacity-[0.13]"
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
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="relative shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={profile.fullName}
                    className="h-14 w-14 rounded-2xl border border-[#E2B45A]/45 object-cover shadow-md"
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
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]">
                    Carte Académique DawJang
                  </span>
                </div>
                <h3 className="mt-0.5 truncate font-serif text-[22px] font-normal leading-tight text-white">
                  {profile.fullName}
                </h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-[#C9D8D0]">
                  <span className="truncate">
                    {formatFullStudyLevel(profile.studyLevel)}
                  </span>
                  <span className="text-white/75 truncate">{rankTitle}</span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3 self-start rounded-2xl border border-white/15 bg-black/25 px-3 py-2 backdrop-blur-sm sm:self-center">
              <div className="h-12 w-12 shrink-0">
                <DragonVectorMascot
                  stage={stageNum}
                  ascension={ascension}
                  mood={streakDays >= 3 ? "streak" : "idle"}
                  detail="badge"
                />
              </div>
              <div className="text-left leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[13px] font-bold text-[#F5D380] tabular-nums">
                    LV.{level}
                  </span>
                  <span className="rounded-md border border-white/15 bg-white/10 px-1.5 py-[1px] font-mono text-[9.5px] font-semibold text-white/90">
                    {planLabel}
                  </span>
                </div>
                <span className="mt-0.5 block text-[11px] font-medium text-white/90">
                  {stageInfo.name}
                </span>
                <div className="flex items-center gap-1.5 font-mono text-[9.5px] text-white/60 tabular-nums">
                  {ascension > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <InfinityIcon
                        className="h-2.5 w-2.5"
                        aria-hidden="true"
                      />
                      Ascension {ascension}
                    </span>
                  )}
                  <span>N° {serial}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-white/70">
                  {ascension > 0
                    ? `Ascension ${ascension + 1}`
                    : `Palier LV.${level + 1}`}
                </span>
                <span className="text-white/95 tabular-nums">
                  {xpInCurrentLevel.toLocaleString("fr-FR")} /{" "}
                  {xpRequiredForNextLevel.toLocaleString("fr-FR")} XP (
                  {levelProgressPercent}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#E36B42] to-[#F5BD41] transition-transform duration-500"
                  style={{
                    transform: `scaleX(${Math.max(
                      0.03,
                      levelProgressPercent / 100
                    )})`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-white/70">Budget XP du jour</span>
                <div className="flex items-center gap-2 text-white/95 tabular-nums">
                  <span>
                    {dailyXpEarned} / {dailyCap} XP
                  </span>
                  <span className="text-amber-300">{streakDays} j</span>
                </div>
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-white/60">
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
        <span>Inclinaison interactive et filigrane Dragon DawJang</span>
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

export default SovereignMemberCard;
