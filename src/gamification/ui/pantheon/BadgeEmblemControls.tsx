// src/gamification/ui/pantheon/BadgeEmblemControls.tsx
// Icônes métier et médaillons héraldiques partagés entre la Carte Académique et la grille des Distinctions.

import React from "react";
import {
  Award,
  BookOpen,
  Brain,
  Compass,
  Crown,
  Flame,
  Shield,
  Swords,
  Target,
} from "lucide-react";
import { BadgeMedallion } from "@/components/gamification/BadgeMedallion";
import type {
  AcademicBadge,
  BadgeCategory,
  BadgeRarity,
} from "@/hooks/useGamification";
import { cn } from "@/lib/utils";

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

export function renderBadgeIcon(iconKey: string, className = "h-4 w-4") {
  switch (iconKey) {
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
  const rarity: BadgeRarity = badge.rarity || "bronze";
  const category = badge.category || ("iconKey" in badge ? badge.iconKey : "qcm");
  const label = "name" in badge ? badge.name : badge.title;
  const tier = "tier" in badge ? badge.tier : 1;

  const content = (
    <BadgeMedallion
      rarity={rarity}
      category={category}
      tier={tier}
      unlocked
      size={size}
      interactiveTilt={size === "lg"}
      sheen
    />
  );

  if (!onClick) {
    return (
      <span
        title={label}
        aria-label={label}
        className="group relative inline-flex items-center justify-center rounded-xl"
      >
        {content}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "group relative inline-flex cursor-pointer items-center justify-center rounded-xl transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      )}
    >
      {content}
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
        <BadgeMedallion
          rarity={badge.rarity}
          category={badge.category}
          tier={badge.tier}
          unlocked={false}
          size={size}
          sheen={false}
        />
      </span>
    );
  }
  return <MilitaryMedalEmblem badge={badge} size={size} onClick={onClick} />;
}
