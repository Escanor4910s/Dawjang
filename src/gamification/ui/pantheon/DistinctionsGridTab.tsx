// src/gamification/ui/pantheon/DistinctionsGridTab.tsx
// Grille des 48 distinctions groupées par pilier, pilotée par RARITY_TOKENS (source unique).

import React, { useMemo, useState } from "react";
import { Check, Pin, Sparkles } from "lucide-react";
import { BadgeMedallion } from "@/components/gamification/BadgeMedallion";
import { RARITY_TOKENS, type BadgeRarity } from "@/gamification/tokens";
import { renderBadgeIcon } from "@/gamification/ui/pantheon/BadgeEmblemControls";
import type { AcademicBadge, BadgeCategory } from "@/hooks/useGamification";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "unlocked" | "locked";

const PILLAR_FILTERS: Array<{ id: "all" | BadgeCategory; label: string }> = [
  { id: "all", label: "Tous les piliers" },
  { id: "qcm", label: "QCM" },
  { id: "memorisation", label: "Fiches" },
  { id: "precision", label: "Examens" },
  { id: "cadence", label: "Assiduité" },
  { id: "synthese", label: "Résumés" },
  { id: "polyvalence", label: "Cours" },
  { id: "duels", label: "Duels" },
  { id: "pantheon", label: "Prestige" },
];

const RARITY_ORDER: BadgeRarity[] = [
  "bronze",
  "argent",
  "or",
  "platine",
  "obsidienne",
  "celeste",
];

export interface DistinctionsGridTabProps {
  badges: AcademicBadge[];
  unlockedCount: number;
  onTogglePin: (badge: AcademicBadge) => void;
}

export const DistinctionsGridTab: React.FC<DistinctionsGridTabProps> = ({
  badges,
  unlockedCount,
  onTogglePin,
}) => {
  const [pillarFilter, setPillarFilter] = useState<"all" | BadgeCategory>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const pillarStats = useMemo(() => {
    const map = new Map<BadgeCategory, { total: number; unlocked: number }>();
    for (const b of badges) {
      const entry = map.get(b.category) || { total: 0, unlocked: 0 };
      entry.total += 1;
      if (b.unlocked) entry.unlocked += 1;
      map.set(b.category, entry);
    }
    return map;
  }, [badges]);

  const groupedBadges = useMemo(() => {
    const map = new Map<BadgeCategory, { label: string; items: AcademicBadge[] }>();
    for (const b of badges) {
      if (pillarFilter !== "all" && b.category !== pillarFilter) continue;
      if (statusFilter === "unlocked" && !b.unlocked) continue;
      if (statusFilter === "locked" && b.unlocked) continue;
      const group = map.get(b.category);
      if (group) group.items.push(b);
      else map.set(b.category, { label: b.categoryLabel, items: [b] });
    }
    return Array.from(map.entries());
  }, [badges, pillarFilter, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Légende 6 métaux + filtre statut */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {RARITY_ORDER.map((r) => (
            <span
              key={r}
              className={cn(
                "rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold",
                RARITY_TOKENS[r].pillClass
              )}
            >
              {RARITY_TOKENS[r].label}
            </span>
          ))}
        </div>

        <div className="inline-flex flex-wrap rounded-lg border border-border bg-secondary/50 p-0.5 text-[11.5px]">
          {(
            [
              { id: "all" as const, label: "Toutes" },
              {
                id: "unlocked" as const,
                label: `Débloquées (${unlockedCount})`,
              },
              {
                id: "locked" as const,
                label: `À venir (${badges.length - unlockedCount})`,
              },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              aria-pressed={statusFilter === st.id}
              onClick={() => setStatusFilter(st.id)}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                statusFilter === st.id
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sélecteur de pilier */}
      <div className="flex flex-wrap items-center gap-1.5">
        {PILLAR_FILTERS.map((pf) => {
          const active = pillarFilter === pf.id;
          const pStat = pf.id !== "all" ? pillarStats.get(pf.id) : null;
          return (
            <button
              key={pf.id}
              type="button"
              aria-pressed={active}
              onClick={() => setPillarFilter(pf.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {pf.id !== "all" && renderBadgeIcon(pf.id, "h-3 w-3")}
              <span>{pf.label}</span>
              {pStat && (
                <span
                  className={cn(
                    "font-mono text-[10px] tabular-nums",
                    active ? "text-background/75" : "text-muted-foreground"
                  )}
                >
                  {pStat.unlocked}/{pStat.total}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Groupes de badges */}
      {groupedBadges.length === 0 ? (
        <div className="space-y-1.5 rounded-2xl border border-dashed border-border bg-card/70 px-6 py-12 text-center">
          <Sparkles
            className="mx-auto mb-1 h-5 w-5 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-foreground">
            Aucune distinction dans ce filtre
          </p>
          <p className="text-xs text-muted-foreground">
            Complète une série QCM, un examen blanc ou tes fiches pour
            débloquer ton prochain insigne.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedBadges.map(([category, group]) => {
            const pStat = pillarStats.get(category);
            return (
              <section key={category} className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-border/75 pb-2">
                  <div className="flex items-center gap-2 text-foreground">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-primary">
                      {renderBadgeIcon(category, "h-3.5 w-3.5")}
                    </span>
                    <h4 className="text-sm font-semibold">{group.label}</h4>
                  </div>
                  {pStat && (
                    <span className="font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
                      {pStat.unlocked} / {pStat.total} obtenues
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {group.items.map((badge) => {
                    const token = RARITY_TOKENS[badge.rarity];
                    return (
                      <div
                        key={badge.id}
                        className={cn(
                          "group flex flex-col justify-between gap-3.5 rounded-2xl border p-4 transition-transform duration-150 hover:-translate-y-[1px]",
                          badge.unlocked
                            ? "border-border bg-card shadow-sm"
                            : "border-border/80 bg-card/65 hover:border-border"
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-3.5">
                          <BadgeMedallion
                            rarity={badge.rarity}
                            category={badge.category}
                            tier={badge.tier}
                            unlocked={badge.unlocked}
                            size="md"
                            sheen={badge.unlocked}
                          />
                          <div className="min-w-0">
                            <span className="text-[13.5px] font-semibold leading-snug text-foreground">
                              {badge.name}
                            </span>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "rounded-md border px-1.5 py-[1px] font-mono text-[9.5px] font-semibold",
                                  token.pillClass
                                )}
                              >
                                {token.label}
                              </span>
                              <span className="font-mono text-[10.5px] font-semibold text-primary tabular-nums">
                                +{badge.xpBonus} XP
                              </span>
                            </div>
                            <p className="mt-1.5 text-[12px] leading-snug text-muted-foreground">
                              {badge.description}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5 border-t border-border/60 pt-2">
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                            <span className="truncate text-muted-foreground tabular-nums">
                              {badge.requirementText}
                            </span>
                            {badge.unlocked ? (
                              <button
                                type="button"
                                aria-pressed={Boolean(badge.pinnedOnCard)}
                                onClick={() => onTogglePin(badge)}
                                className={cn(
                                  "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                  badge.pinnedOnCard
                                    ? "border-primary/40 bg-primary/10 text-primary"
                                    : "border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                                )}
                              >
                                {badge.pinnedOnCard ? (
                                  <>
                                    <Check
                                      className="h-2.5 w-2.5"
                                      aria-hidden="true"
                                    />
                                    Épinglée
                                  </>
                                ) : (
                                  <>
                                    <Pin
                                      className="h-2.5 w-2.5"
                                      aria-hidden="true"
                                    />
                                    Épingler
                                  </>
                                )}
                              </button>
                            ) : (
                              <span className="shrink-0 font-semibold text-foreground/75 tabular-nums">
                                {badge.progress}%
                              </span>
                            )}
                          </div>

                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                            <div
                              className={cn(
                                "h-full w-full origin-left rounded-full transition-transform duration-300",
                                badge.unlocked
                                  ? token.progressClass
                                  : "bg-foreground/30"
                              )}
                              style={{
                                transform: `scaleX(${Math.max(
                                  0.02,
                                  badge.progress / 100
                                )})`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DistinctionsGridTab;
