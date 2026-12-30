import React from "react";
import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";

interface XPBarProps {
  xp?: number;
  level?: number;
  nextLevelXp?: number;
  compact?: boolean;
  className?: string;
}

export function XPBar({
  xp = 0,
  level = 1,
  nextLevelXp = 300,
  compact = false,
  className,
}: XPBarProps) {
  const ratio = Math.max(0, Math.min(1, xp / Math.max(1, nextLevelXp)));

  if (compact) {
    return (
      <div className={cn("flex items-center gap-2", className)}>
        <div className="flex items-center gap-1 font-mono text-xs font-medium text-primary">
          <Zap className="h-3 w-3" aria-hidden="true" />
          <span>Niv. {level}</span>
        </div>
        <div className="h-1.5 min-w-[60px] max-w-[80px] flex-1 overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-300"
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("group space-y-1.5", className)}>
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-medium text-muted-foreground transition-colors duration-200 group-hover:text-foreground">
          Niveau d'ancrage {level}
        </span>
        <span className="font-mono text-[11.5px] tabular-nums text-muted-foreground transition-colors duration-200 group-hover:text-primary">
          {xp} / {nextLevelXp} XP
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-500 ease-out"
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
    </div>
  );
}

export default XPBar;
