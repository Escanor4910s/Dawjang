import React from "react";
import { Sun, Moon, BookOpenText, Type } from "lucide-react";

export type EbThemeId = "lumiere" | "obsidienne" | "sepia";

interface ThemeToolbarProps {
  theme: EbThemeId;
  onThemeChange: (next: EbThemeId) => void;
  atkinsonEnabled: boolean;
  onToggleAtkinson: () => void;
  showFontToggle?: boolean;
}

const THEMES: Array<{ id: EbThemeId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "lumiere", label: "Lumière", icon: Sun },
  { id: "obsidienne", label: "Obsidienne", icon: Moon },
  { id: "sepia", label: "Sépia", icon: BookOpenText },
];

export const ThemeToolbar: React.FC<ThemeToolbarProps> = ({
  theme,
  onThemeChange,
  atkinsonEnabled,
  onToggleAtkinson,
  showFontToggle = false,
}) => {
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <div
        role="radiogroup"
        aria-label="Thème de l'Examen Blanc"
        className="flex items-center p-0.5 rounded-full border text-[11px] font-medium"
        style={{
          backgroundColor: "var(--eb-surface-alt)",
          borderColor: "var(--eb-border)",
        }}
      >
        {THEMES.map((t) => {
          const Icon = t.icon;
          const active = theme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onThemeChange(t.id)}
              title={`Thème ${t.label}`}
              className="px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              style={
                active
                  ? {
                      backgroundColor: "var(--eb-surface)",
                      color: "var(--eb-ink)",
                      boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
                    }
                  : {
                      color: "var(--eb-muted)",
                    }
              }
            >
              <Icon className="w-3 h-3" />
              <span className="hidden md:inline">{t.label}</span>
            </button>
          );
        })}
      </div>

      {showFontToggle && (
        <button
          type="button"
          onClick={onToggleAtkinson}
          aria-pressed={atkinsonEnabled}
          title="Basculer la police haute lisibilité Atkinson Hyperlegible Next"
          className="px-2.5 py-1.5 rounded-full border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          style={
            atkinsonEnabled
              ? {
                  backgroundColor: "var(--eb-accent-soft)",
                  borderColor: "var(--eb-accent)",
                  color: "var(--eb-accent)",
                }
              : {
                  backgroundColor: "var(--eb-surface)",
                  borderColor: "var(--eb-border)",
                  color: "var(--eb-muted)",
                }
          }
        >
          <Type className="w-3 h-3" />
          <span className="hidden sm:inline">Atkinson</span>
        </button>
      )}
    </div>
  );
};
