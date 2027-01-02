// src/components/gamification/DragonNestSheet.tsx
// « Nid du dragon » : fiche de personnage façon MMORPG. Une scène (dragon sur son nid runique, plaque de
// niveau, barre d'XP), un arbre d'évolution qui ne s'arrête jamais (stades 1 à 5 puis Ascensions
// illimitées) et des emplacements d'équipement qui se débloquent avec le niveau.

import React, { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Crown, Flame, Gem, Infinity as InfinityIcon, Lock, Scroll, Sun } from "lucide-react";
import {
  DRAGON_EVOLUTION_STAGES,
  DawJangDragonMascot,
  getDragonStageForLevel,
  type MascotMood,
} from "@/components/mascot/DawJangDragonMascot";
import {
  ASCENSION_START_LEVEL,
  ASCENSION_STEP_LEVELS,
  resolveDragonAscension,
  type DragonStageNumber,
} from "@/gamification/tokens";
import { useDragonCustomization } from "@/gamification/mascot/dragonCustomizationStore";
import { cn } from "@/lib/utils";

interface NestStageProps {
  level: number;
  rankTitle: string;
  totalXp: number;
  xpInCurrentLevel: number;
  xpRequiredForNextLevel: number;
  levelProgressPercent: number;
  streakDays: number;
  selectedStage: DragonStageNumber;
  mood: MascotMood;
  quip: string | null;
  onQuip: (text: string) => void;
  onRuntimeChange: (mode: "rive" | "vector") => void;
  headerRight?: React.ReactNode;
}

function fmt(n: number): string {
  return Math.max(0, Math.round(n || 0)).toLocaleString("fr-FR");
}

export const DragonNestStage: React.FC<NestStageProps> = ({
  level,
  rankTitle,
  totalXp,
  xpInCurrentLevel,
  xpRequiredForNextLevel,
  levelProgressPercent,
  streakDays,
  selectedStage,
  mood,
  quip,
  onQuip,
  onRuntimeChange,
  headerRight,
}) => {
  const reduced = Boolean(useReducedMotion());
  const pedestalGradId = useId();
  const current = getDragonStageForLevel(level);
  const shown = DRAGON_EVOLUTION_STAGES[selectedStage - 1];
  const ascension = resolveDragonAscension(level);
  const isCurrent = selectedStage === current.stage;
  const unlocked = level >= shown.minLevel;
  const pct = Math.max(0, Math.min(100, Math.round(levelProgressPercent || 0)));
  const nextMilestone =
    current.nextLevel ??
    ASCENSION_START_LEVEL + ASCENSION_STEP_LEVELS * Math.max(1, ascension);

  return (
    <div
      className="relative flex flex-col overflow-hidden rounded-2xl border border-white/10 text-white"
      style={{
        background: `radial-gradient(120% 80% at 50% 0%, ${shown.accentHex}40 0%, transparent 58%), linear-gradient(180deg, #16231d 0%, #0a120e 100%)`,
      }}
    >
      {/* Plaque de niveau */}
      <div className="relative z-10 flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-amber-400 px-2 py-0.5 font-mono text-[11px] font-extrabold tracking-wide text-amber-950 tabular-nums">
              NIV. {level}
            </span>
            {ascension > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/50 bg-amber-300/10 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-200 tabular-nums">
                <InfinityIcon className="h-3 w-3" aria-hidden="true" />
                Ascension {ascension}
              </span>
            )}
          </div>
          <p className="mt-1.5 truncate font-serif text-[21px] leading-tight">{shown.name}</p>
          <p className="truncate text-[12px] text-white/60">{rankTitle}</p>
        </div>
        {headerRight}
      </div>

      {/* Scène : nid runique + dragon */}
      <div className="relative mx-auto mt-1 h-[268px] w-full max-w-[360px]">
        {!reduced && (
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.55, 0.9, 0.55], scale: [0.94, 1.04, 0.94] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute left-1/2 top-[44%] h-[250px] w-[250px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl"
            style={{ background: `radial-gradient(circle, ${shown.accentHex}70 0%, transparent 68%)` }}
          />
        )}

        {/* Socle en verre dépoli sombre + anneau lumineux fin (remplace les 3 ellipses marron) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 360 120"
          className="pointer-events-none absolute bottom-0 left-0 h-[120px] w-full"
        >
          <defs>
            <radialGradient id={pedestalGradId} cx="50%" cy="45%" r="55%">
              <stop offset="0%" stopColor={shown.accentHex} stopOpacity="0.22" />
              <stop offset="68%" stopColor="#14231C" stopOpacity="0.78" />
              <stop offset="100%" stopColor="#08100C" stopOpacity="0.92" />
            </radialGradient>
          </defs>
          <ellipse
            cx="180"
            cy="82"
            rx="144"
            ry="26"
            fill={`url(#${pedestalGradId})`}
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="1.2"
          />
          <motion.ellipse
            cx="180"
            cy="80"
            rx="118"
            ry="19"
            fill="none"
            stroke={shown.accentHex}
            strokeWidth="2"
            strokeDasharray="4 10"
            strokeLinecap="round"
            style={{ transformOrigin: "180px 80px" }}
            animate={reduced ? undefined : { strokeDashoffset: [0, -112] }}
            transition={{ duration: 9, repeat: Infinity, ease: "linear" }}
            opacity={unlocked ? 0.9 : 0.3}
          />
        </svg>

        <div className="absolute bottom-[34px] left-1/2 h-[220px] w-[220px] -translate-x-1/2">
          <DawJangDragonMascot
            {...(isCurrent ? { level } : { stageOverride: selectedStage })}
            mood={mood}
            size="xl"
            className="h-full w-full"
            interactive
            locked={!unlocked}
            onQuip={onQuip}
            onRuntimeChange={onRuntimeChange}
          />
        </div>
      </div>

      {/* Barre d'XP + tuiles de statut */}
      <div className="relative z-10 space-y-3 px-4 pb-4">
        <div>
          <div className="mb-1 flex items-baseline justify-between font-mono text-[11px] tabular-nums text-white/70">
            <span>
              XP {fmt(xpInCurrentLevel)} / {fmt(xpRequiredForNextLevel)}
            </span>
            <span>{pct}%</span>
          </div>
          <div className="relative h-3 overflow-hidden rounded-full bg-black/50 ring-1 ring-white/10">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: Math.max(0.03, pct / 100) }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              className="relative h-full w-full origin-left rounded-full overflow-hidden"
              style={{ background: "linear-gradient(90deg,#28BE80 0%,#F5BD41 100%)" }}
            >
              {!reduced && (
                <motion.span
                  aria-hidden="true"
                  animate={{ x: ["-120%", "320%"] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut", repeatDelay: 1.2 }}
                  className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                />
              )}
            </motion.div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { label: "XP total", value: fmt(totalXp) },
            { label: "Série", value: `${streakDays} j`, icon: true },
            { label: ascension > 0 ? "Prochain rang" : "Prochain stade", value: `Niv. ${nextMilestone}` },
          ].map((t) => (
            <div key={t.label} className="rounded-xl border border-white/10 bg-white/[0.04] px-2 py-2">
              <p className="inline-flex items-center justify-center gap-1 font-mono text-[14px] font-bold tabular-nums">
                {t.icon && <Flame className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />}
                {t.value}
              </p>
              <p className="text-[10.5px] uppercase tracking-wide text-white/50">{t.label}</p>
            </div>
          ))}
        </div>

        <p aria-live="polite" className="min-h-[1.2rem] text-center text-[12px] leading-snug text-white/65">
          {quip || shown.tagline}
        </p>
      </div>
    </div>
  );
};

interface EvolutionPathProps {
  level: number;
  selectedStage: DragonStageNumber;
  onSelectStage: (stage: DragonStageNumber) => void;
}

const SLOTS = [
  { id: "gem", label: "Gemme de poitrail", minLevel: 3, Icon: Gem },
  { id: "scarf", label: "Écharpe académique", minLevel: 7, Icon: Scroll },
  { id: "crown", label: "Couronne dorée", minLevel: 12, Icon: Crown },
  { id: "halo", label: "Auréole céleste", minLevel: 18, Icon: Sun },
] as const;

export const EvolutionPath: React.FC<EvolutionPathProps> = ({ level, selectedStage, onSelectStage }) => {
  const current = getDragonStageForLevel(level);
  const ascension = resolveDragonAscension(level);
  const { activeEquippedSlots, toggleSlot } = useDragonCustomization(level);
  const nodes = DRAGON_EVOLUTION_STAGES.length + 1; // + nœud Ascension
  // progression du fil entre nœuds : stades franchis + fraction vers le suivant
  const nextLevel = current.nextLevel;
  const frac = nextLevel ? Math.min(1, (level - current.minLevel) / Math.max(1, nextLevel - current.minLevel)) : 1;
  const fill = ((current.stage - 1 + frac) / (nodes - 1)) * 100;

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-[13px] font-semibold text-foreground">Arbre d'évolution</h4>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {ascension > 0 ? `Ascension ${ascension}` : `Stade ${current.stage}/5`}
          </span>
        </div>

        <div className="relative px-3 pt-1">
          <div aria-hidden="true" className="absolute left-[7%] right-[7%] top-[26px] h-[3px] overflow-hidden rounded-full bg-border">
            <div
              className="h-full w-full origin-left rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-transform duration-700"
              style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, fill / 100))})` }}
            />
          </div>
          <div className="relative grid grid-cols-6 gap-1">
            {DRAGON_EVOLUTION_STAGES.map((st) => {
              const isUnlocked = level >= st.minLevel;
              const isSelected = selectedStage === st.stage;
              return (
                <button
                  key={st.stage}
                  type="button"
                  onClick={() => onSelectStage(st.stage)}
                  aria-pressed={isSelected}
                  aria-label={`${st.name}, niveau ${st.minLevel}${isUnlocked ? ", débloqué" : ", verrouillé"}`}
                  className="group flex flex-col items-center gap-1 rounded-lg px-0.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    className={cn(
                      "relative flex h-[50px] w-[50px] items-center justify-center rounded-full border-2 bg-card transition-[transform,border-color,box-shadow] duration-200 group-hover:scale-105",
                      isSelected ? "border-primary shadow-[0_0_0_4px_hsl(var(--primary)/0.15)]" : "border-border",
                      isUnlocked ? "" : "opacity-60"
                    )}
                  >
                    <DawJangDragonMascot stageOverride={st.stage} size="xs" className="h-9 w-9" locked={!isUnlocked} />
                    {!isUnlocked && (
                      <Lock
                        className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-background p-0.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  <span className="w-full truncate text-center text-[10.5px] font-semibold text-foreground">{st.shortName}</span>
                  <span className="font-mono text-[9.5px] tabular-nums text-muted-foreground">NV.{st.minLevel}</span>
                </button>
              );
            })}

            {/* Nœud sans fin */}
            <div
              className="flex flex-col items-center gap-1 px-0.5 py-1"
              title={`Une Ascension tous les ${ASCENSION_STEP_LEVELS} niveaux après le niveau ${ASCENSION_START_LEVEL}, sans limite`}
            >
              <span
                className={cn(
                  "flex h-[50px] w-[50px] items-center justify-center rounded-full border-2 border-dashed",
                  ascension > 0 ? "border-amber-400 bg-amber-400/10 text-amber-500" : "border-border text-muted-foreground"
                )}
              >
                <InfinityIcon className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="w-full truncate text-center text-[10.5px] font-semibold text-foreground">Ascension</span>
              <span className="font-mono text-[9.5px] tabular-nums text-muted-foreground">+{ASCENSION_STEP_LEVELS} NV.</span>
            </div>
          </div>
        </div>
        <p className="text-[11.5px] leading-snug text-muted-foreground">
          Après le niveau {ASCENSION_START_LEVEL}, ton dragon continue d'évoluer : chaque Ascension ajoute une gemme qui
          tourne autour de lui. Il n'y a pas de dernier stade.
        </p>
      </div>

      <div className="space-y-2.5 border-t border-border/70 pt-4">
        <h4 className="text-[13px] font-semibold text-foreground">Équipement 3D</h4>
        <div className="grid grid-cols-2 gap-2">
          {SLOTS.map(({ id, label, minLevel, Icon }) => {
            const unlocked = level >= minLevel;
            const equipped = unlocked && activeEquippedSlots.includes(id);
            return (
              <button
                key={id}
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && toggleSlot(id)}
                aria-pressed={equipped}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  equipped
                    ? "border-amber-400/60 bg-amber-400/[0.08]"
                    : unlocked
                    ? "border-border bg-card hover:bg-secondary/50"
                    : "cursor-not-allowed border-dashed border-border bg-secondary/30"
                )}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                    equipped ? "bg-amber-400 text-amber-950" : "bg-secondary text-muted-foreground"
                  )}
                >
                  {unlocked ? <Icon className="h-[18px] w-[18px]" aria-hidden="true" /> : <Lock className="h-4 w-4" aria-hidden="true" />}
                </span>
                <span className="min-w-0">
                  <span className={cn("block truncate text-[12px] font-semibold", unlocked ? "text-foreground" : "text-muted-foreground")}>
                    {label}
                  </span>
                  <span className="block font-mono text-[10px] tabular-nums text-muted-foreground">
                    {unlocked ? (equipped ? "Porté · Retirer" : "Retiré · Équiper") : `Niveau ${minLevel}`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
