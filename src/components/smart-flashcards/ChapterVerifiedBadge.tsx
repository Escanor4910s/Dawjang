// src/components/smart-flashcards/ChapterVerifiedBadge.tsx
// Pastille unique de couverture vérifiée à 100 % (C3 simplifié) :
// la maîtrise FSRS reste portée par le pourcentage de préparation.
// Sobre, haute netteté SVG, zéro halo ni animation superflue.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Check, X } from "lucide-react";
import type { UnitCoverageAuditItem } from "@/lib/smart-flashcards/chapterCoverageEngine";

interface ChapterVerifiedBadgeProps {
  coveredCount: number;
  totalUnits: number;
  auditItems: UnitCoverageAuditItem[];
  readinessPct?: number;
  onOpenCourseAtUnit?: (pageNumber: number | null) => void;
  className?: string;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
}

export const ChapterVerifiedBadge: React.FC<ChapterVerifiedBadgeProps> = ({
  coveredCount,
  totalUnits,
  auditItems,
  readinessPct,
  onOpenCourseAtUnit,
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords>({
    top: 0,
    left: 12,
    width: 320,
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const computePopoverCoords = useCallback((): PopoverCoords => {
    const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1024;
    const viewportHeight = typeof window !== "undefined" ? window.innerHeight : 768;
    const margin = 12;
    const width = Math.min(320, Math.max(240, viewportWidth - margin * 2));
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) {
      return { top: margin, left: margin, width };
    }
    const clampedLeft = Math.max(
      margin,
      Math.min(rect.left, viewportWidth - width - margin)
    );
    const maxTop = Math.max(margin, viewportHeight - 300);
    const clampedTop = Math.max(margin, Math.min(rect.bottom + 8, maxTop));
    return { top: clampedTop, left: clampedLeft, width };
  }, []);

  const closePopover = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        closePopover(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closePopover(true);
      }
    };
    const onViewportChange = () => {
      setCoords(computePopoverCoords());
    };

    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onViewportChange);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [open, closePopover, computePopoverCoords]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!open) {
      setCoords(computePopoverCoords());
      setOpen(true);
    } else {
      closePopover(false);
    }
  };

  const ariaLabel = `Chapitre entièrement couvert (${coveredCount}/${totalUnits} blocs${
    readinessPct !== undefined ? `, préparation ${readinessPct}%` : ""
  }) — cliquer pour voir le détail`;

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center shrink-0 ${className}`}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={ariaLabel}
        className="inline-flex items-center justify-center w-6 h-6 rounded-full text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors shrink-0"
      >
        <svg
          viewBox="0 0 20 20"
          fill="none"
          className="w-4 h-4"
          aria-hidden="true"
        >
          <path
            d="M10 1.4l2.05 1.52 2.55-.15 1.02 2.34 2.24 1.21-.33 2.53 1.37 2.15-1.37 2.15.33 2.53-2.24 1.21-1.02 2.34-2.55-.15L10 18.6l-2.05-1.52-2.55.15-1.02-2.34-2.24-1.21.33-2.53L1.1 10l1.37-2.15-.33-2.53 2.24-1.21 1.02-2.34 2.55.15L10 1.4z"
            fill="currentColor"
          />
          <path
            d="M6.8 10.2l2.1 2.1 4.4-4.6"
            className="stroke-white dark:stroke-emerald-950"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Détail de couverture du chapitre"
          onClick={(e) => e.stopPropagation()}
          style={{
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            width: `${coords.width}px`,
          }}
          className="fixed z-50 rounded-xl bg-card border border-border shadow-lg p-3.5 space-y-3 animate-in fade-in duration-150"
        >
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-border/80">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-semibold text-foreground">
                Couverture complète vérifiée
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {coveredCount}/{totalUnits} bloc{totalUnits > 1 ? "s" : ""} couvert
                {totalUnits > 1 ? "s" : ""}
                {readinessPct !== undefined ? ` · Préparation ${readinessPct}%` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => closePopover(true)}
              aria-label="Fermer"
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <ul className="max-h-56 overflow-y-auto overscroll-contain space-y-1.5 pr-0.5">
            {auditItems.map((item) => (
              <li
                key={item.unit.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-background/70 border border-border/60 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Check
                    className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span
                    className="text-foreground/90 truncate"
                    title={item.unit.label}
                  >
                    {item.unit.label}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.sessionNumbers.length > 0 && (
                    <span className="text-[10px] font-mono text-primary tabular-nums">
                      {item.sessionNumbers.map((n) => `#${n}`).join(", ")}
                    </span>
                  )}
                  <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                    {item.cardCount}c
                  </span>
                  {item.readinessPct !== undefined && (
                    <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                      {item.readinessPct}%
                    </span>
                  )}
                  {onOpenCourseAtUnit && (
                    <button
                      type="button"
                      onClick={() => {
                        closePopover(false);
                        onOpenCourseAtUnit(item.unit.pageNumber);
                      }}
                      aria-label={`Ouvrir ${item.unit.label} dans le cours`}
                      title="Ouvrir ce passage dans le cours"
                      className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <BookOpen className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <p className="text-[11px] text-muted-foreground pt-1 border-t border-border/70">
            Tous les blocs du chapitre possèdent des cartes actives. Les prochaines sessions
            approfondissent automatiquement les zones les plus fragiles.
          </p>
        </div>
      )}
    </div>
  );
};
