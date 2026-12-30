// src/components/ui/ExpandableSearch.tsx
// Loupe extensible « déroulement en tapis » (Emil Kowalski easing + Impeccable Operate mode).
// Par défaut : icône loupe sobre (zéro barre de recherche encombrante).
// Au clic : le champ se déroule de gauche à droite ou de droite à gauche selon `align`,
// auto-focus immédiat, Esc ou clic extérieur (si vide) referme proprement.

import React, { useEffect, useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ExpandableSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  /** Sens de déroulement du tapis : "left" (gauche -> droite) ou "right" (droite -> gauche) */
  align?: "left" | "right";
  /** Largeur ouverte sur desktop (classe Tailwind, ex. "w-56 sm:w-64") */
  expandedWidthClass?: string;
  className?: string;
}

export const ExpandableSearch: React.FC<ExpandableSearchProps> = ({
  value,
  onChange,
  placeholder = "Rechercher…",
  ariaLabel = "Rechercher",
  align = "right",
  expandedWidthClass = "w-[220px] sm:w-[270px]",
  className,
}) => {
  const [open, setOpen] = useState(Boolean(value));
  const inputId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isExpanded = open || value.length > 0;

  useEffect(() => {
    if (isExpanded) {
      const raf = requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isExpanded]);

  useEffect(() => {
    if (!isExpanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (value.length > 0) return;
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [isExpanded, value.length]);

  const handleClose = () => {
    onChange("");
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      handleClose();
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative inline-flex items-center",
        align === "right" ? "justify-end" : "justify-start",
        className
      )}
    >
      {!isExpanded ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={ariaLabel}
          title={ariaLabel}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border/80 bg-card text-muted-foreground transition-[color,background-color,border-color,transform] duration-150 ease-out hover:border-foreground/25 hover:bg-secondary/60 hover:text-foreground active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : (
        <div
          className={cn(
            "relative flex h-9 items-center overflow-hidden rounded-xl border border-foreground/20 bg-card shadow-sm",
            "animate-in fade-in-0 duration-200 ease-out",
            align === "right"
              ? "slide-in-from-right-3 origin-right"
              : "slide-in-from-left-3 origin-left",
            expandedWidthClass
          )}
        >
          <Search
            className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            id={inputId}
            name="searchQuery"
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label={ariaLabel}
            className="h-full w-full bg-transparent pl-8.5 pr-8 text-[13px] text-foreground placeholder:text-muted-foreground/75 focus:outline-none"
            style={{ paddingLeft: "2.15rem" }}
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fermer la recherche"
            className="absolute right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};

export default ExpandableSearch;
