import React, { useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ScanLine,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import type { AnnaleProgramGap, CorpusAnalysis, ExamAnalysisItem } from "@/lib/examenBlancEngine";

export type AnnaleProgramGapItem = AnnaleProgramGap;

interface CorpusHealthDrawerProps {
  analysis: CorpusAnalysis;
  programGaps?: AnnaleProgramGap[];
  onRerunOpticalOcr?: (examTitle: string) => void;
}

const getExamStatusBadge = (exam: ExamAnalysisItem) => {
  if (exam.ignoredReason === "OTHER_SUBJECT") {
    return { label: "Autre matière", tone: "muted" as const };
  }
  if (exam.ignoredReason === "DUPLICATE_EXAM") {
    return { label: "Doublon fusionné", tone: "amber" as const };
  }
  if (exam.questionCount === 0 || exam.usableInDesign === false) {
    return { label: "Scan à relancer", tone: "danger" as const };
  }
  if (exam.structureComplete === false) {
    return { label: "Partiel exploitable", tone: "amber" as const };
  }
  return { label: "Exploitable", tone: "ok" as const };
};

export const CorpusHealthDrawer: React.FC<CorpusHealthDrawerProps> = ({
  analysis,
  programGaps = [],
  onRerunOpticalOcr,
}) => {
  const [open, setOpen] = useState(false);

  const usableCount = analysis.exams.filter(
    (e) => !e.ignoredReason && e.questionCount > 0 && e.usableInDesign !== false
  ).length;
  const otherSubjectCount = analysis.exams.filter((e) => e.ignoredReason === "OTHER_SUBJECT").length;
  const duplicateCount = analysis.exams.filter((e) => e.ignoredReason === "DUPLICATE_EXAM").length;
  const needsAttentionCount = analysis.exams.filter(
    (e) => !e.ignoredReason && (e.questionCount === 0 || e.usableInDesign === false)
  ).length;

  const fp = analysis.style?.cognitiveFingerprint;
  const hasNotes = analysis.warnings.length > 0 || needsAttentionCount > 0 || otherSubjectCount > 0;

  return (
    <div
      className="rounded-2xl border overflow-hidden transition-colors"
      style={{
        backgroundColor: "var(--eb-surface)",
        borderColor: "var(--eb-border)",
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer"
        style={{ backgroundColor: "var(--eb-surface-alt)" }}
      >
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          {needsAttentionCount > 0 ? (
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
          ) : (
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
          )}
          <span className="text-xs font-semibold">Santé du corpus</span>
          <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-medium">
            {usableCount}/{analysis.exams.length} exploitable(s)
          </span>
          {otherSubjectCount > 0 && (
            <span
              className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded-full border"
              style={{ borderColor: "var(--eb-border)", color: "var(--eb-muted)" }}
            >
              {otherSubjectCount} hors-matière écartée(s)
            </span>
          )}
          {duplicateCount > 0 && (
            <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300">
              {duplicateCount} doublon(s) fusionné(s)
            </span>
          )}
          {needsAttentionCount > 0 && (
            <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded-full bg-rose-500/12 text-rose-700 dark:text-rose-300 font-medium">
              {needsAttentionCount} fichier(s) à rescanner
            </span>
          )}
          {programGaps.length > 0 && (
            <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-medium">
              {programGaps.length} thème(s) d&apos;annales non sélectionné(s)
            </span>
          )}
        </div>

        <span
          className="text-[11px] font-mono flex items-center gap-1 shrink-0"
          style={{ color: "var(--eb-muted)" }}
        >
          {open ? "Masquer le diagnostic" : `Inspecter (${analysis.warnings.length} note${analysis.warnings.length > 1 ? "s" : ""})`}
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </span>
      </button>

      {/* Empreinte cognitive Bloom L1-L4 compacte */}
      {fp && analysis.totalAnalyzedQcm > 0 && (
        <div
          className="px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{ borderColor: "var(--eb-border)" }}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--eb-accent)" }} />
            <span className="font-medium">Empreinte cognitive :</span>
            <span className="font-mono tabular-nums" style={{ color: "var(--eb-muted)" }}>
              L1 Rappel {fp.bloomDistribution.L1_recall}% · L2 Compréhension {fp.bloomDistribution.L2_comprehension}% · L3 Application {fp.bloomDistribution.L3_application}% · L4 Synthèse {fp.bloomDistribution.L4_synthesis}%
            </span>
          </div>
          {fp.trapMechanisms.length > 0 && (
            <span
              className="text-[10.5px] px-2 py-0.5 rounded-full font-medium truncate max-w-[340px]"
              style={{
                backgroundColor: "var(--eb-accent-soft)",
                color: "var(--eb-accent)",
              }}
              title={fp.trapMechanisms.join(" · ")}
            >
              Piège dominant : {fp.trapMechanisms[0]}
            </span>
          )}
        </div>
      )}

      {/* Alerte Couverture du Programme Annales */}
      {programGaps.length > 0 && (
        <div
          className="px-4 py-2.5 border-t bg-amber-500/[0.06] dark:bg-amber-500/[0.08] space-y-1.5 text-[11px]"
          style={{ borderColor: "var(--eb-border)" }}
        >
          <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Couverture du programme d&apos;annales — thèmes récurrents absents de votre sélection :</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {programGaps.slice(0, 6).map((gap) => (
              <span
                key={gap.theme}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-600/25 bg-white/80 dark:bg-[#151513]/80 text-amber-950 dark:text-amber-200 font-mono text-[10.5px]"
                title={`${gap.questionCount} QCM sur ${gap.annaleCount} annale(s) (${gap.sharePct} %)`}
              >
                <span>{gap.theme}</span>
                <span className="opacity-75">
                  ({gap.sharePct}% · {gap.annaleCount} ann.)
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {open && (
        <div
          className="p-4 border-t space-y-3.5 text-xs"
          style={{ borderColor: "var(--eb-border)" }}
        >
          {analysis.exams.length > 0 && (
            <div className="space-y-1.5">
              <div
                className="font-mono text-[10px] uppercase tracking-wider font-semibold"
                style={{ color: "var(--eb-muted)" }}
              >
                Statut par fichier ({analysis.exams.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {analysis.exams.map((exam) => {
                  const status = getExamStatusBadge(exam);
                  const canRerun =
                    onRerunOpticalOcr &&
                    !exam.ignoredReason &&
                    (exam.questionCount === 0 || exam.structureComplete === false);
                  return (
                    <div
                      key={exam.examId}
                      className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2"
                      style={{
                        borderColor: "var(--eb-border)",
                        backgroundColor: "var(--eb-surface-alt)",
                      }}
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate text-[11.5px]">{exam.title}</div>
                        <div
                          className="font-mono tabular-nums text-[10px]"
                          style={{ color: "var(--eb-muted)" }}
                        >
                          {exam.ignoredReason
                            ? status.label
                            : `${exam.questionCount} QCM · ${exam.caseCount} dossier(s)`}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-medium ${
                            status.tone === "ok"
                              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                              : status.tone === "amber"
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : status.tone === "danger"
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : "bg-slate-500/12 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {status.label}
                        </span>
                        {canRerun && (
                          <button
                            type="button"
                            onClick={() => onRerunOpticalOcr(exam.title)}
                            className="p-1.5 rounded-lg border hover:opacity-85 cursor-pointer transition-opacity"
                            style={{
                              borderColor: "var(--eb-accent)",
                              color: "var(--eb-accent)",
                              backgroundColor: "var(--eb-surface)",
                            }}
                            title="Relancer OCR haute précision (Mistral OCR) sur ce fichier"
                          >
                            <ScanLine className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {hasNotes && analysis.warnings.length > 0 && (
            <div className="space-y-1.5">
              <div
                className="font-mono text-[10px] uppercase tracking-wider font-semibold"
                style={{ color: "var(--eb-muted)" }}
              >
                Journal d&apos;audit ({analysis.warnings.length})
              </div>
              <ul
                className="space-y-1 text-[11px] rounded-xl p-3 border list-disc list-inside max-h-48 overflow-y-auto"
                style={{
                  borderColor: "var(--eb-border)",
                  backgroundColor: "var(--eb-surface-alt)",
                  color: "var(--eb-muted)",
                }}
              >
                {analysis.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {!hasNotes && (
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Toutes les annales ont été extraites sans anomalie structurelle.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
