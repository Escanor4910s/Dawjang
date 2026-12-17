// src/pages/SummaryView.tsx
import React, { lazy, Suspense, useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EditorView, type EditorSummaryItem } from "@/components/synthesis/EditorView";
import { notify } from "@/lib/notificationHub";
import { recordStudyAction } from "@/hooks/useGamification";
import { playDragonSound } from "@/lib/dragonAudio";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { cleanAndStructureMarkdown } from "@/utils/formatters";
import { sanitizeAndFormatForDawJang } from "@/lib/coPilotSummaryEngine";
import { DOCTRINE_LABELS, type Doctrine } from "@/config/doctrineConfig";
import { getLocalSummaries, saveLocalSummaries } from "@/lib/summaryStorage";
import { unTombstoneEntity } from "@/lib/syncEngine";

const PdfExportStudioModal = lazy(() =>
  import("@/components/pdf/PdfExportStudioModal").then((module) => ({
    default: module.PdfExportStudioModal,
  }))
);

const EXPLICIT_LATEST_ALIASES = new Set(["last", "latest", "new"]);
const REVIEWED_SUMMARIES_KEY = "dawjang_reviewed_summaries_v1";

function loadReviewedSummaryDates(): Record<string, string> {
  try {
    const raw = localStorage.getItem(REVIEWED_SUMMARIES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export default function SummaryView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const resolveSummaryLocally = useCallback((targetId: string): EditorSummaryItem | null => {
    if (!targetId) return null;
    const cleanId = decodeURIComponent(targetId).trim();
    const cleanIdLower = cleanId.toLowerCase();
    const isLatestAlias = EXPLICIT_LATEST_ALIASES.has(cleanIdLower);

    // 1. Chercher dans getLocalSummaries() standard (correspondance exacte d'abord)
    const allSummaries = getLocalSummaries();
    const localMatch = allSummaries.find(
      (s) =>
        s &&
        (String(s.id || "").trim() === cleanId ||
          (s.title && String(s.title).toLowerCase() === cleanIdLower))
    );
    if (localMatch) {
      unTombstoneEntity("summary", localMatch.id, localMatch.title);
      return {
        ...localMatch,
        htmlContent: sanitizeAndFormatForDawJang(localMatch.htmlContent),
      };
    }

    // 2. Recherche directe brute dans tous les registres localStorage
    const rawKeys = [
      "hippocampus_clean_summaries_v2",
      "hippocampus_clean_summaries",
      "hippocampus_local_summaries_v2",
      "hippocampus_clean_summaries_v4",
      "hippocampus_saved_summaries_v2",
      "dawjang_last_generated_summary",
    ];
    for (const k of rawKeys) {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        const match = list.find(
          (s: Record<string, unknown> | null) =>
            s &&
            (String(s.id || "").trim() === cleanId ||
              (s.title && String(s.title).toLowerCase() === cleanIdLower) ||
              isLatestAlias)
        );
        if (match && (match.htmlContent || match.content)) {
          const normalizedMatch: EditorSummaryItem = {
            id: String(match.id || cleanId),
            title: String(match.title || "Synthèse sans titre"),
            subject: String(match.subject || match.discipline || "Médecine"),
            updatedAt: String(match.updatedAt || "Aujourd'hui"),
            wordCount: Number(match.wordCount) || 100,
            doctrineLabel: String(
              match.doctrineLabel || DOCTRINE_LABELS.objectives_verbatim
            ),
            htmlContent: sanitizeAndFormatForDawJang(
              String(match.htmlContent || match.content || "")
            ),
          };
          unTombstoneEntity("summary", normalizedMatch.id, normalizedMatch.title);
          saveLocalSummaries([
            normalizedMatch,
            ...getLocalSummaries().filter((s) => s.id !== normalizedMatch.id),
          ]);
          return normalizedMatch;
        }
      } catch {
        // ignore
      }
    }

    // 3. Secours sessionStorage ciblé pour cet ID précis (ou alias explicite latest/last/new)
    try {
      const backupRaw =
        sessionStorage.getItem(`dawjang_active_summary_${cleanId}`) ||
        (isLatestAlias ? localStorage.getItem("dawjang_last_generated_summary") : null);
      if (backupRaw) {
        const backup = JSON.parse(backupRaw) as Record<string, unknown>;
        if (backup && (backup.htmlContent || backup.content)) {
          const normalizedBackup: EditorSummaryItem = {
            id: String(backup.id || cleanId),
            title: String(backup.title || "Synthèse sans titre"),
            subject: String(backup.subject || backup.discipline || "Médecine"),
            updatedAt: String(backup.updatedAt || "Aujourd'hui"),
            wordCount: Number(backup.wordCount) || 100,
            doctrineLabel: String(
              backup.doctrineLabel || DOCTRINE_LABELS.objectives_verbatim
            ),
            htmlContent: sanitizeAndFormatForDawJang(
              String(backup.htmlContent || backup.content || "")
            ),
          };
          unTombstoneEntity("summary", normalizedBackup.id, normalizedBackup.title);
          saveLocalSummaries([
            normalizedBackup,
            ...getLocalSummaries().filter((s) => s.id !== normalizedBackup.id),
          ]);
          return normalizedBackup;
        }
      }
    } catch {
      // ignore
    }

    // 4. Repli vers le plus récent UNIQUEMENT si l'URL demande explicitement latest/last/new
    if (isLatestAlias && allSummaries.length > 0) {
      return allSummaries[0];
    }

    return null;
  }, []);

  const [summary, setSummary] = useState<EditorSummaryItem | null>(() => {
    if (!id) return null;
    return resolveSummaryLocally(id);
  });
  const [loading, setLoading] = useState<boolean>(!summary);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [hasOpenedPdfStudio, setHasOpenedPdfStudio] = useState(false);
  const [reviewedDates, setReviewedDates] = useState<Record<string, string>>(
    loadReviewedSummaryDates
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const isReviewedToday = Boolean(summary && reviewedDates[summary.id] === todayIso);

  const handleMarkSummaryReviewed = () => {
    if (!summary || isReviewedToday) return;
    playDragonSound("click");
    const next = { ...reviewedDates, [summary.id]: todayIso };
    setReviewedDates(next);
    try {
      localStorage.setItem(REVIEWED_SUMMARIES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    recordStudyAction({
      type: "summary_reviewed",
      label: summary.title,
      subjectKey: summary.subject,
    });
  };

  const loadSummaryById = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    const cleanId = decodeURIComponent(id).trim();

    const localMatch = resolveSummaryLocally(cleanId);
    if (localMatch) {
      setSummary(localMatch);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId);
      let query = supabase.from("summaries").select("*");
      if (isUuid) {
        query = query.eq("id", cleanId);
      } else if (EXPLICIT_LATEST_ALIASES.has(cleanId.toLowerCase())) {
        query = query.order("created_at", { ascending: false }).limit(1);
      } else if (!cleanId.startsWith("sum-")) {
        query = query.ilike("title", `%${cleanId}%`);
      } else {
        setSummary(null);
        return;
      }
      const { data, error } = await query.maybeSingle();

      if (!error && data) {
        const row = data as Record<string, unknown>;
        const rawContent = String(row.content || "");
        const cleanedMarkdown = sanitizeAndFormatForDawJang(
          cleanAndStructureMarkdown(rawContent)
        );
        const plain = cleanedMarkdown.replace(/[#*`>|]/g, " ");
        const wc = Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);
        const meta = (row.metadata || {}) as Record<string, unknown>;

        const loadedItem: EditorSummaryItem = {
          id: String(row.id),
          title: String(row.title || "Synthèse sans titre"),
          subject: String(meta.subject || row.summary_type || "Médecine"),
          updatedAt: row.created_at
            ? new Date(String(row.created_at)).toLocaleDateString("fr-FR", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })
            : "Aujourd'hui",
          wordCount: wc,
          doctrineLabel: String(
            meta.doctrineLabel ||
              DOCTRINE_LABELS[meta.doctrine as Doctrine] ||
              DOCTRINE_LABELS.objectives_verbatim
          ),
          htmlContent: cleanedMarkdown,
        };

        unTombstoneEntity("summary", loadedItem.id, loadedItem.title);
        setSummary(loadedItem);
        const currentLocal = getLocalSummaries();
        saveLocalSummaries([
          loadedItem,
          ...currentLocal.filter((item) => item.id !== loadedItem.id),
        ]);
      } else {
        setSummary(null);
      }
    } catch {
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [id, resolveSummaryLocally]);

  useEffect(() => {
    void loadSummaryById();
  }, [loadSummaryById]);

  const handleSaveSummary = useCallback(
    async (
      updatedHtml: string,
      updatedTitle: string,
      options?: { silent?: boolean }
    ) => {
      if (!summary) return;
      const plain = updatedHtml.replace(/<[^>]*>/g, " ").replace(/[#*`>|]/g, " ");
      const wc = Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);

      const updatedItem: EditorSummaryItem = {
        ...summary,
        title: updatedTitle,
        htmlContent: updatedHtml,
        wordCount: wc,
        updatedAt: "À l'instant",
      };

      setSummary(updatedItem);

      const existing = getLocalSummaries();
      saveLocalSummaries(
        existing.some((s) => s.id === summary.id)
          ? existing.map((s) => (s.id === summary.id ? updatedItem : s))
          : [updatedItem, ...existing]
      );

      try {
        await untypedTable("summaries")
          .update({
            title: updatedTitle,
            content: updatedHtml,
          })
          .eq("id", summary.id);
      } catch {
        // Sauvegardé localement
      }

      if (!options?.silent) {
        notify.success(
          "Synthèse enregistrée",
          `« ${updatedTitle} » a été mise à jour.`,
          { category: "study" }
        );
      }
    },
    [summary]
  );

  const handleExportWord = async () => {
    if (!summary) return;
    try {
      const { exportSummaryToWord } = await import("@/utils/wordEngine");
      await exportSummaryToWord(summary.title, summary.htmlContent);
      notify.success(
        "Export Word (.docx) réussi",
        `Le fichier « ${summary.title}.docx » a été téléchargé.`,
        { category: "study" }
      );
    } catch {
      notify.error("Export Word impossible", "Réessayez dans un instant.");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[1160px] px-4 sm:px-6 lg:px-8 py-24 text-center space-y-3">
        <Loader2 className="h-6 w-6 text-primary animate-spin mx-auto" />
        <p className="text-sm text-muted-foreground">Ouverture de la synthèse…</p>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="mx-auto w-full max-w-[680px] px-4 sm:px-6 lg:px-8 py-20">
        <div className="rounded-2xl border border-border/80 bg-card p-8 sm:p-10 text-center space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-muted flex items-center justify-center mx-auto text-foreground">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-serif text-xl font-semibold text-foreground">
              Synthèse introuvable
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Cette synthèse n&apos;existe plus ou a été retirée de votre bibliothèque.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <Button
              variant="outline"
              onClick={() => navigate("/summaries")}
              className="rounded-xl text-xs gap-1.5 h-10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Retour aux résumés</span>
            </Button>
            <Button
              onClick={() => navigate("/summaries/new")}
              className="rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground text-xs h-10"
            >
              Nouvelle synthèse
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1160px] px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/90 px-4 py-2.5">
        <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground min-w-0">
          <CheckCircle2
            className={
              isReviewedToday
                ? "h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                : "h-4 w-4 text-primary shrink-0"
            }
          />
          <span className="truncate">
            {isReviewedToday
              ? "Relecture enregistrée aujourd'hui pour cette synthèse."
              : "Validez votre passe de lecture active pour ancrer cette synthèse."}
          </span>
        </div>

        <button
          type="button"
          disabled={isReviewedToday}
          onClick={handleMarkSummaryReviewed}
          className={
            isReviewedToday
              ? "inline-flex h-8 items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 text-[12px] font-semibold text-emerald-700 dark:text-emerald-400 cursor-default shrink-0"
              : "inline-flex h-8 items-center gap-1.5 rounded-xl border-b-[3px] border-black/25 bg-primary px-3.5 text-[12px] font-semibold text-primary-foreground transition-[opacity,transform] duration-100 hover:opacity-90 active:translate-y-[2px] active:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
          }
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{isReviewedToday ? "Relue aujourd'hui" : "Marquer comme relue (+15 XP)"}</span>
        </button>
      </div>

      <EditorView
        summary={summary}
        onBack={() => navigate("/summaries")}
        onSave={handleSaveSummary}
        onExportPDF={() => {
          setHasOpenedPdfStudio(true);
          setIsPdfModalOpen(true);
        }}
        onExportWord={handleExportWord}
        onRecalibrate={() => navigate("/summaries/new")}
      />

      {hasOpenedPdfStudio && (
        <Suspense
          fallback={
            <p role="status" className="text-xs text-muted-foreground text-center">
              Chargement du studio PDF…
            </p>
          }
        >
          <PdfExportStudioModal
            open={isPdfModalOpen}
            onOpenChange={setIsPdfModalOpen}
            mode="summary"
            title={summary.title}
            htmlOrMarkdownContent={summary.htmlContent}
            subject={summary.subject}
            architectureLabel={summary.doctrineLabel}
          />
        </Suspense>
      )}
    </div>
  );
}
