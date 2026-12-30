import React, { useMemo } from "react";
import { AlertTriangle, Target, Zap, CheckCircle2 } from "lucide-react";
import {
  EB_FORMAT_SHORT_LABELS,
  isItemCorrect,
  type EBFormat,
  type ExamSession,
} from "@/lib/examenBlancEngine";

interface DebriefAnalyticsProps {
  session: ExamSession;
  answers: Record<string, string[]>;
  generating: boolean;
  onLaunchRemediation?: (weakLessonIds: string[]) => void;
}

export const DebriefAnalytics: React.FC<DebriefAnalyticsProps> = ({
  session,
  answers,
  generating,
  onLaunchRemediation,
}) => {
  const analytics = useMemo(() => {
    const allItems = session.blocks.flatMap((b) => b.items);
    const byLesson = new Map<
      string,
      { lessonId: string; title: string; total: number; correct: number; wrong: number }
    >();
    const byFormat = new Map<
      EBFormat,
      { format: EBFormat; total: number; correct: number; wrong: number }
    >();

    for (const item of allItems) {
      const chosen = answers[item.id] || [];
      const ok = chosen.length > 0 && chosen[0] !== "" && isItemCorrect(item, chosen);
      const lid = item.lessonId || item.lessonTitle || "general";
      const lTitle = item.lessonTitle || "Chapitre général";
      const lEntry = byLesson.get(lid) || { lessonId: lid, title: lTitle, total: 0, correct: 0, wrong: 0 };
      lEntry.total += 1;
      if (ok) lEntry.correct += 1;
      else lEntry.wrong += 1;
      byLesson.set(lid, lEntry);

      const fEntry = byFormat.get(item.format) || { format: item.format, total: 0, correct: 0, wrong: 0 };
      fEntry.total += 1;
      if (ok) fEntry.correct += 1;
      else fEntry.wrong += 1;
      byFormat.set(item.format, fEntry);
    }

    const lessonRows = [...byLesson.values()]
      .map((r) => ({ ...r, pct: Math.round((r.correct / Math.max(1, r.total)) * 100) }))
      .sort((a, b) => a.pct - b.pct || b.wrong - a.wrong);

    const formatRows = [...byFormat.values()]
      .map((r) => ({ ...r, pct: Math.round((r.correct / Math.max(1, r.total)) * 100) }))
      .sort((a, b) => a.pct - b.pct);

    const weakLessons = lessonRows.filter((r) => r.pct < 75 && r.wrong > 0);
    return { lessonRows, formatRows, weakLessons };
  }, [session, answers]);

  if (analytics.lessonRows.length === 0) return null;

  return (
    <div
      className="rounded-3xl border p-5 sm:p-6 space-y-5 shadow-xs"
      style={{
        backgroundColor: "var(--eb-surface)",
        borderColor: "var(--eb-border)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "var(--eb-accent-soft)",
              color: "var(--eb-accent)",
            }}
          >
            <Target className="w-4 h-4" />
          </div>
          <div>
            <h3 className="eb-display text-base sm:text-lg">
              Points de vigilance & débriefing docimologique
            </h3>
            <p className="text-xs" style={{ color: "var(--eb-muted)" }}>
              Performance ventilée par chapitre et par format d&apos;épreuve
            </p>
          </div>
        </div>

        {onLaunchRemediation && analytics.weakLessons.length > 0 && (
          <button
            type="button"
            disabled={generating}
            onClick={() =>
              onLaunchRemediation(analytics.weakLessons.slice(0, 2).map((l) => l.lessonId))
            }
            className="eb-accent-btn px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
          >
            <Zap className="w-3.5 h-3.5" />
            Micro-session remédiation (5 QCM)
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Par chapitre */}
        <div
          className="p-4 rounded-2xl border space-y-2.5"
          style={{
            backgroundColor: "var(--eb-surface-alt)",
            borderColor: "var(--eb-border)",
          }}
        >
          <div
            className="font-mono text-[10.5px] uppercase tracking-wider font-semibold"
            style={{ color: "var(--eb-muted)" }}
          >
            Maîtrise par chapitre
          </div>
          <div className="space-y-2">
            {analytics.lessonRows.map((row) => (
              <div key={row.lessonId} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium truncate flex items-center gap-1.5">
                    {row.pct < 60 ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    ) : row.pct >= 80 ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : null}
                    <span className="truncate">{row.title}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[11px] font-semibold shrink-0">
                    {row.correct}/{row.total} ({row.pct}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-500/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width,background-color] ${
                      row.pct >= 80
                        ? "bg-emerald-500"
                        : row.pct >= 55
                        ? "bg-amber-500"
                        : "bg-rose-500"
                    }`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Par format / type de piège */}
        <div
          className="p-4 rounded-2xl border space-y-2.5"
          style={{
            backgroundColor: "var(--eb-surface-alt)",
            borderColor: "var(--eb-border)",
          }}
        >
          <div
            className="font-mono text-[10.5px] uppercase tracking-wider font-semibold"
            style={{ color: "var(--eb-muted)" }}
          >
            Précision par format & piège
          </div>
          <div className="space-y-2">
            {analytics.formatRows.map((row) => (
              <div key={row.format} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium">
                    {EB_FORMAT_SHORT_LABELS[row.format] || row.format}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] font-semibold">
                    {row.correct}/{row.total} ({row.pct}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-500/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width,background-color] ${
                      row.pct >= 80
                        ? "bg-emerald-500"
                        : row.pct >= 55
                        ? "bg-amber-500"
                        : "bg-rose-500"
                    }`}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
