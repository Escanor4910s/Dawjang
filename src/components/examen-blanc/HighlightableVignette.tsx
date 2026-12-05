import React, { useMemo, useState } from "react";
import { Highlighter, Eraser } from "lucide-react";

interface HighlightableVignetteProps {
  vignette: string;
}

/**
 * Vignette clinique interactive façon AMBOSS / UWorld :
 * Permet à l'étudiant de surligner d'un clic les phrases/indices cliniques clés
 * (âge, terrain, seuils biologiques, signes cardinaux) pendant l'épreuve.
 */
export const HighlightableVignette: React.FC<HighlightableVignetteProps> = ({ vignette }) => {
  const [highlightedIndices, setHighlightedIndices] = useState<Set<number>>(() => new Set());
  const [toolActive, setToolActive] = useState(true);

  const segments = useMemo(() => {
    const clean = String(vignette || "").trim();
    if (!clean) return [];
    return clean.split(/(?<=[.!?;])\s+|\n+/).filter(Boolean);
  }, [vignette]);

  const toggleSegment = (idx: number) => {
    if (!toolActive) return;
    setHighlightedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  return (
    <div
      className="p-5 sm:p-6 rounded-2xl border-l-4 text-[14.5px] leading-relaxed space-y-2.5"
      style={{
        backgroundColor: "var(--eb-surface-alt)",
        borderLeftColor: "var(--eb-accent)",
        borderColor: "var(--eb-border)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="font-mono font-semibold uppercase text-[10.5px] tracking-[0.16em]"
          style={{ color: "var(--eb-accent)" }}
        >
          Énoncé du dossier progressif
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setToolActive((v) => !v)}
            className="px-2 py-0.5 rounded-full border text-[10.5px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
            style={
              toolActive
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
            title="Cliquez sur une phrase de la vignette pour la surligner"
          >
            <Highlighter className="w-3 h-3" />
            <span>{toolActive ? "Surligneur actif" : "Surligneur"}</span>
          </button>
          {highlightedIndices.size > 0 && (
            <button
              type="button"
              onClick={() => setHighlightedIndices(new Set())}
              className="px-2 py-0.5 rounded-full border text-[10.5px] font-medium flex items-center gap-1 cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--eb-surface)",
                borderColor: "var(--eb-border)",
                color: "var(--eb-muted)",
              }}
              title="Effacer les surlignages de cette vignette"
            >
              <Eraser className="w-3 h-3" />
              <span>Effacer</span>
            </button>
          )}
        </div>
      </div>

      <p style={{ color: "var(--eb-ink)" }}>
        {segments.map((seg, idx) => {
          const isHighlighted = highlightedIndices.has(idx);
          return (
            <React.Fragment key={idx}>
              <span
                onClick={() => toggleSegment(idx)}
                className={`rounded px-0.5 transition-colors ${
                  toolActive ? "cursor-pointer hover:bg-amber-300/25" : ""
                } ${isHighlighted ? "bg-amber-300/45 dark:bg-amber-400/30 font-medium" : ""}`}
              >
                {seg}
              </span>{" "}
            </React.Fragment>
          );
        })}
      </p>
    </div>
  );
};
