// src/components/subscription/BillingCycleToggle.tsx
import React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface BillingCycleToggleProps {
  value: "monthly" | "semester";
  onChange: (value: "monthly" | "semester") => void;
  maxDiscountPercent: number;
  layoutId?: string;
  className?: string;
}

export function BillingCycleToggle({
  value,
  onChange,
  maxDiscountPercent,
  layoutId = "dawjangBillingCyclePill",
  className,
}: BillingCycleToggleProps) {
  const options = [
    { id: "monthly" as const, label: "Mensuel", sub: "30 j" },
    {
      id: "semester" as const,
      label: "Semestriel",
      sub: "180 j",
      badge: maxDiscountPercent > 0 ? `-${maxDiscountPercent}%` : undefined,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Durée de la formule"
      className={cn(
        "inline-flex items-center rounded-full border border-border bg-secondary/70 p-1",
        className
      )}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              active
                ? "text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
                className={cn(
                  "absolute inset-0 rounded-full shadow-sm",
                  opt.id === "semester" ? "bg-primary" : "bg-foreground"
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10",
                active && opt.id === "monthly" && "text-background"
              )}
            >
              {opt.label}
            </span>
            <span
              className={cn(
                "relative z-10 hidden sm:inline text-[11.5px] font-normal opacity-75",
                active && opt.id === "monthly" && "text-background"
              )}
            >
              · {opt.sub}
            </span>
            {opt.badge && (
              <span
                className={cn(
                  "relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums",
                  active
                    ? "bg-black/20 text-white"
                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                )}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
