import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Layers } from "lucide-react";

interface SmartFlashcardsBannerProps {
  totalDecksCount?: number;
}

export const SmartFlashcardsBanner: React.FC<SmartFlashcardsBannerProps> = ({
  totalDecksCount,
}) => {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => navigate("/smart-flashcards")}
      className="group w-full text-left rounded-2xl border border-border bg-card hover:border-foreground/25 px-5 py-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 my-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
          <Layers className="h-4.5 w-4.5" aria-hidden="true" />
        </div>
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground tracking-tight">
              Smart Flashcards
            </h3>
            {typeof totalDecksCount === "number" && totalDecksCount > 0 && (
              <span className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                {totalDecksCount}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Entraînement actif multi-modalités (QCM, Cloze, Classement, Correspondance) piloté par
            FSRS-6.
          </p>
        </div>
      </div>

      <span className="inline-flex items-center gap-1.5 self-start sm:self-center shrink-0 rounded-xl bg-foreground px-3.5 py-2 text-xs font-semibold text-background group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
        <span>Ouvrir</span>
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    </button>
  );
};

export default SmartFlashcardsBanner;
