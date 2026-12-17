// src/components/gamification/BadgeMedallion.tsx
// Médaillons héraldiques métalliques & émaillés à 6 raretés (Bronze -> Céleste) :
// - Dégradés métalliques multi-stops + biseau gravé + émail contrasté + reflet spéculaire diagonal
// - Micro-inclinaison 3D douce au pointeur (interactiveTilt) pour les vues Panthéon et Célébration
// - Reflet au survol filtré via @media (hover: hover) and (pointer: fine) (zéro blocage tactile)

import React, { useId } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import {
  Award,
  BookOpen,
  Brain,
  Compass,
  Crown,
  Flame,
  Lock,
  Shield,
  Swords,
  Target,
} from "lucide-react";
import type { BadgeRarity } from "@/hooks/useGamification";
import { cn } from "@/lib/utils";

const ROMAN_TIER = ["I", "II", "III", "IV", "V", "VI"] as const;

export interface MetallicRaritySpec {
  label: string;
  rimLight: string;
  rimMid: string;
  rimDark: string;
  enamelTop: string;
  enamelBottom: string;
  innerRing: string;
  glyphColor: string;
  auraRgba: string;
}

export const BADGE_METALLIC_RARITIES: Record<BadgeRarity, MetallicRaritySpec> = {
  bronze: {
    label: "Bronze",
    rimLight: "#F4CBA3",
    rimMid: "#C37742",
    rimDark: "#7C3F19",
    enamelTop: "#FFF7EC",
    enamelBottom: "#F5DFC5",
    innerRing: "#E7B484",
    glyphColor: "#8A4519",
    auraRgba: "rgba(195, 119, 66, 0.34)",
  },
  argent: {
    label: "Argent",
    rimLight: "#F8FAFC",
    rimMid: "#94A3B8",
    rimDark: "#475569",
    enamelTop: "#FFFFFF",
    enamelBottom: "#E2E8F0",
    innerRing: "#CBD5E1",
    glyphColor: "#334155",
    auraRgba: "rgba(148, 163, 184, 0.36)",
  },
  or: {
    label: "Or",
    rimLight: "#FFF3B0",
    rimMid: "#E0A11B",
    rimDark: "#8F5A05",
    enamelTop: "#FFFBEB",
    enamelBottom: "#FDE68A",
    innerRing: "#F5CB5C",
    glyphColor: "#854D0E",
    auraRgba: "rgba(224, 161, 27, 0.42)",
  },
  platine: {
    label: "Platine",
    rimLight: "#E0FAFF",
    rimMid: "#1496B0",
    rimDark: "#0A4E61",
    enamelTop: "#F0FDFF",
    enamelBottom: "#CFFAFE",
    innerRing: "#67E8F9",
    glyphColor: "#0E6275",
    auraRgba: "rgba(20, 150, 176, 0.42)",
  },
  obsidienne: {
    label: "Obsidienne",
    rimLight: "#FDBA9F",
    rimMid: "#C95230",
    rimDark: "#641F0D",
    enamelTop: "#FFF1EB",
    enamelBottom: "#FCD5C5",
    innerRing: "#F29C7F",
    glyphColor: "#8C2D13",
    auraRgba: "rgba(201, 82, 48, 0.45)",
  },
  celeste: {
    label: "Céleste",
    rimLight: "#FFF5BE",
    rimMid: "#1D7A58",
    rimDark: "#0C3B2A",
    enamelTop: "#F2FFF8",
    enamelBottom: "#D1FAE5",
    innerRing: "#E5A93B",
    glyphColor: "#14533E",
    auraRgba: "rgba(40, 190, 128, 0.48)",
  },
};

function renderCategoryGlyph(category: string, className: string) {
  switch (category) {
    case "memorisation":
      return <Brain className={className} aria-hidden="true" />;
    case "qcm":
      return <Target className={className} aria-hidden="true" />;
    case "precision":
      return <Shield className={className} aria-hidden="true" />;
    case "cadence":
      return <Flame className={className} aria-hidden="true" />;
    case "duels":
      return <Swords className={className} aria-hidden="true" />;
    case "synthese":
      return <BookOpen className={className} aria-hidden="true" />;
    case "polyvalence":
      return <Compass className={className} aria-hidden="true" />;
    case "pantheon":
      return <Crown className={className} aria-hidden="true" />;
    default:
      return <Award className={className} aria-hidden="true" />;
  }
}

export interface BadgeMedallionProps {
  rarity: BadgeRarity;
  category: string;
  tier: number;
  unlocked: boolean;
  size?: "sm" | "md" | "lg" | "xl";
  interactiveTilt?: boolean;
  sheen?: boolean;
  className?: string;
}

const SIZE_DIMS: Record<NonNullable<BadgeMedallionProps["size"]>, { box: string; icon: string; pill: string }> = {
  sm: { box: "h-9 w-9", icon: "h-3.5 w-3.5", pill: "h-4 min-w-[16px] text-[8px]" },
  md: { box: "h-12 w-12", icon: "h-[18px] w-[18px]", pill: "h-[18px] min-w-[18px] text-[8.5px]" },
  lg: { box: "h-16 w-16", icon: "h-6 w-6", pill: "h-5 min-w-[20px] text-[9.5px]" },
  xl: { box: "h-28 w-28", icon: "h-10 w-10", pill: "h-7 min-w-[28px] text-[12px]" },
};

export const BadgeMedallion: React.FC<BadgeMedallionProps> = ({
  rarity,
  category,
  tier,
  unlocked,
  size = "md",
  interactiveTilt = false,
  sheen = true,
  className,
}) => {
  const uid = useId().replace(/:/g, "");
  const reducedMotion = Boolean(useReducedMotion());
  const spec = BADGE_METALLIC_RARITIES[rarity] || BADGE_METALLIC_RARITIES.bronze;
  const dims = SIZE_DIMS[size];
  const roman = ROMAN_TIER[Math.max(0, Math.min(5, (tier || 1) - 1))];

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-14, 14]), {
    stiffness: 180,
    damping: 18,
  });
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [14, -14]), {
    stiffness: 180,
    damping: 18,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveTilt || reducedMotion || e.pointerType !== "mouse") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mx.set((e.clientX - rect.left) / rect.width - 0.5);
    my.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    mx.set(0);
    my.set(0);
  };

  const rimGradId = `bm-rim-${uid}`;
  const enamelGradId = `bm-enamel-${uid}`;
  const highlightGradId = `bm-hi-${uid}`;
  const clipId = `bm-clip-${uid}`;

  const rimStroke = unlocked ? `url(#${rimGradId})` : "hsl(var(--border))";
  const enamelFill = unlocked ? `url(#${enamelGradId})` : "hsl(var(--secondary))";
  const innerStroke = unlocked ? spec.innerRing : "hsl(var(--border))";
  const glyphColor = unlocked ? spec.glyphColor : "hsl(var(--muted-foreground))";

  const renderBaseShape = (mode: "outer" | "clip") => {
    const common =
      mode === "clip"
        ? {}
        : {
            fill: enamelFill,
            stroke: rimStroke,
            strokeWidth: rarity === "celeste" ? 2.8 : 3.2,
            strokeLinejoin: "round" as const,
          };

    switch (rarity) {
      case "bronze":
        return <circle cx="32" cy="32" r="27" {...common} />;
      case "argent":
        return <polygon points="21,5 43,5 59,21 59,43 43,59 21,59 5,43 5,21" {...common} />;
      case "or":
        return (
          <path d="M32 5 L55 12.5 V31 C55 45.5 43.5 54.5 32 60 C20.5 54.5 9 45.5 9 31 V12.5 Z" {...common} />
        );
      case "platine":
        return <polygon points="32,4 58,22 50,55 32,60 14,55 6,22" {...common} />;
      case "obsidienne":
        return (
          <path d="M32 11 L55 16.5 V34 C55 47 44 55 32 60 C20 55 9 47 9 34 V16.5 Z" {...common} />
        );
      case "celeste":
        return (
          <polygon
            points="32,3 39,14 53,11 50,25 61,32 50,39 53,53 39,50 32,61 25,50 11,53 14,39 3,32 14,25 11,11 25,14"
            {...common}
          />
        );
    }
  };

  return (
    <motion.div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        interactiveTilt && !reducedMotion
          ? { rotateX, rotateY, transformPerspective: 700 }
          : undefined
      }
      className={cn(
        "group/medallion relative inline-flex shrink-0 items-center justify-center select-none transition-transform duration-200 ease-out",
        unlocked && "group-hover:scale-[1.07]",
        dims.box,
        className
      )}
    >
      {/* Halo métallique discret pour les médaillons débloqués de grande taille */}
      {unlocked && (size === "lg" || size === "xl") && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-2 rounded-full blur-md opacity-70"
          style={{ background: `radial-gradient(circle, ${spec.auraRgba} 0%, transparent 72%)` }}
        />
      )}

      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="absolute inset-0 h-full w-full overflow-visible drop-shadow-[0_6px_12px_rgba(12,18,16,0.16)]"
      >
        <defs>
          <linearGradient id={rimGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={spec.rimLight} />
            <stop offset="48%" stopColor={spec.rimMid} />
            <stop offset="100%" stopColor={spec.rimDark} />
          </linearGradient>
          <linearGradient id={enamelGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={spec.enamelTop} />
            <stop offset="100%" stopColor={spec.enamelBottom} />
          </linearGradient>
          <linearGradient id={highlightGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.58" />
            <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>{renderBaseShape("clip")}</clipPath>
        </defs>

        {/* Couronne gravée dédiée à Obsidienne */}
        {rarity === "obsidienne" && (
          <path
            d="M21 12 L25 4.5 L32 9.5 L39 4.5 L43 12 Z"
            fill={unlocked ? "#F5BD41" : "#D6D1C8"}
            stroke={rimStroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        )}

        {/* Silhouette métallique principale */}
        {renderBaseShape("outer")}

        {/* Biseau gravé interne */}
        {rarity === "bronze" && (
          <circle cx="32" cy="32" r="21.5" fill="none" stroke={innerStroke} strokeWidth="1.5" />
        )}
        {rarity === "argent" && (
          <polygon
            points="23,11 41,11 53,23 53,41 41,53 23,53 11,41 11,23"
            fill="none"
            stroke={innerStroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        )}
        {rarity === "or" && (
          <path
            d="M32 10.5 L49.5 16.5 V31 C49.5 42 40.5 49.5 32 54 C23.5 49.5 14.5 42 14.5 31 V16.5 Z"
            fill="none"
            stroke={innerStroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        )}
        {rarity === "platine" && (
          <polygon
            points="32,10 52,24.5 45.5,51 32,55 18.5,51 12,24.5"
            fill="none"
            stroke={innerStroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        )}
        {rarity === "obsidienne" && (
          <path
            d="M32 16.5 L50 20.8 V34 C50 44 41 50.5 32 54.5 C23 50.5 14 44 14 34 V20.8 Z"
            fill="none"
            stroke={innerStroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        )}
        {rarity === "celeste" && (
          <circle
            cx="32"
            cy="32"
            r="19"
            fill={unlocked ? "#FFFFFF" : "hsl(var(--card))"}
            stroke={innerStroke}
            strokeWidth="2.3"
          />
        )}

        {/* Reflet bombé supérieur façon émail bijoutier */}
        {unlocked && (
          <g clipPath={`url(#${clipId})`}>
            <ellipse cx="26" cy="14" rx="28" ry="15" fill={`url(#${highlightGradId})`} />
            {sheen && (
              <rect
                x="-36"
                y="-12"
                width="20"
                height="96"
                fill="#FFFFFF"
                opacity="0.46"
                className="badge-medallion-sheen"
              />
            )}
          </g>
        )}
      </svg>

      {/* Icône métier centrale gravée */}
      <span
        className="relative z-10 flex items-center justify-center"
        style={{ color: glyphColor }}
      >
        {renderCategoryGlyph(category, dims.icon)}
      </span>

      {/* Sceau de palier romain (I -> VI) ou cadenas discret */}
      <span
        className={cn(
          "absolute -bottom-1 -right-1 z-20 flex items-center justify-center rounded-full border px-1 font-mono font-bold leading-none shadow-sm",
          dims.pill,
          unlocked
            ? "border-white bg-[#18181B] text-white dark:border-[#191816]"
            : "border-border bg-card text-muted-foreground"
        )}
      >
        {unlocked ? roman : <Lock className="h-2.5 w-2.5" aria-hidden="true" />}
      </span>
    </motion.div>
  );
};

export default BadgeMedallion;
