// src/pages/SummaryView.tsx
import React, { lazy, Suspense, useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EditorView, type EditorSummaryItem } from "@/components/synthesis/EditorView";
import { notify } from "@/lib/notificationHub";
import { recordStudyAction } from "@/hooks/useGamification";
import { playDragonSound } from "@/lib/dragonAudio";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { cleanAndStructureMarkdown } from "@/utils/formatters";
import { sanitizeAndFormatForDawJang } from "@/lib/coPilotSummaryEngine";
import { sanitizeSummaryMarkdown } from "@/lib/summaryScopeAndSanitizer";
import {
  isCompiledSummaryDocument,
  isRemV2UniversalMarkdown,
  type CompiledSummaryDocument,
} from "@/lib/summaryCompilerClient";
import { DOCTRINE_LABELS, type Doctrine } from "@/config/doctrineConfig";
import { getLocalSummaries, saveLocalSummaries } from "@/lib/summaryStorage";
import { unTombstoneEntity } from "@/lib/syncEngine";
import { CourseViewerWorkspace } from "@/components/viewer/CourseViewerWorkspace";
import {
  useOptionalCourseViewer,
  useSyncCourseSource,
} from "@/contexts/CourseViewerContext";
import type { MultiSlideHighlightPayload } from "@/lib/courseSlideHighlighter";
import { isCourseUuid } from "@/lib/pdf/courseSourceRef";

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

function cleanLoadedSummaryText(raw: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  // Bypass intégral des anciens sanitizers pour les synthèses compilées en rem-v2-universal
  if (isRemV2UniversalMarkdown(trimmed)) return trimmed;
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) return trimmed;
  const metaLines = trimmed
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("@SYNTHESE_META_"));
  const body = sanitizeSummaryMarkdown(
    sanitizeAndFormatForDawJang(cleanAndStructureMarkdown(trimmed))
  );
  return metaLines.length > 0 && !body.includes("@SYNTHESE_META_")
    ? `${metaLines.join("\n")}\n\n${body}`.trim()
    : body;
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
        htmlContent: cleanLoadedSummaryText(localMatch.htmlContent),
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
            htmlContent: cleanLoadedSummaryText(
              String(match.htmlContent || match.content || "")
            ),
            courseId: typeof match.courseId === "string" ? match.courseId : undefined,
            remDocument: isCompiledSummaryDocument(match.remDocument)
              ? match.remDocument
              : undefined,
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
            htmlContent: cleanLoadedSummaryText(
              String(backup.htmlContent || backup.content || "")
            ),
            courseId: typeof backup.courseId === "string" ? backup.courseId : undefined,
            remDocument: isCompiledSummaryDocument(backup.remDocument)
              ? backup.remDocument
              : undefined,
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
  const pdfViewer = useOptionalCourseViewer();
  const linkedCourseId = isCourseUuid(summary?.courseId) ? summary.courseId : null;
  const summaryCourseDocId = linkedCourseId ?? summary?.courseId ?? "";
  const canOpenCourseViewer = Boolean(pdfViewer && summary);

  useSyncCourseSource(
    canOpenCourseViewer && summary
      ? {
          documentId: summaryCourseDocId,
          page: summary.remDocument?.objectives?.[0]?.mappedRefs?.[0] ?? 1,
          title: summary.title,
        }
      : null
  );

  const handleOpenSummaryCourseSource = useCallback(
    (ref?: { page?: number; quote?: string }) => {
      if (!pdfViewer || !summary) return;
      if (!ref && pdfViewer.isOpen) {
        pdfViewer.closeViewer();
        return;
      }
      void pdfViewer.openCourseAt({
        documentId: summaryCourseDocId,
        page: ref?.page ?? summary.remDocument?.objectives?.[0]?.mappedRefs?.[0] ?? 1,
        quote: ref?.quote,
        title: summary.title,
      });
    },
    [summaryCourseDocId, pdfViewer, summary]
  );

  const handleOpenSummaryCourseAnchors = useCallback(
    (payload: MultiSlideHighlightPayload) => {
      if (!pdfViewer || !summary) return;
      const primaryQuote =
        payload.anchors.find((a) => a.page === payload.primaryPage)?.quote ??
        payload.fallbackKeywords[0];
      void pdfViewer.openCourseAt({
        documentId: summaryCourseDocId,
        page: payload.primaryPage,
        quote: primaryQuote,
        title: summary.title,
        multiSlideHighlight: payload,
      });
    },
    [summaryCourseDocId, pdfViewer, summary]
  );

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
        const cleanedMarkdown = cleanLoadedSummaryText(rawContent);
        const plain = cleanedMarkdown.replace(/[#*`>|]/g, " ");
        const wc = Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);
        const meta = (row.metadata || {}) as Record<string, unknown>;

        const rawSummaryType = String(row.summary_type || "").trim();
        const safeSubjectFromType =
          rawSummaryType && !rawSummaryType.includes("_") ? rawSummaryType : "Médecine";

        // Hydrate systématiquement remDocument si valide — y compris après surlignage/édition WYSIWYG
        // (les modifications utilisateur vivent désormais nativement dans meta.remDocument).
        const hydratedRemDoc = isCompiledSummaryDocument(meta.remDocument)
          ? meta.remDocument
          : undefined;

        const loadedItem: EditorSummaryItem = {
          id: String(row.id),
          title: String(row.title || "Synthèse sans titre"),
          subject: String(meta.subject || safeSubjectFromType),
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
          courseId:
            typeof row.course_id === "string"
              ? row.course_id
              : typeof meta.courseId === "string"
              ? meta.courseId
              : undefined,
          remDocument: hydratedRemDoc,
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
      options?: { silent?: boolean; remDocument?: CompiledSummaryDocument }
    ) => {
      if (!summary) return;
      const plain = updatedHtml.replace(/<[^>]*>/g, " ").replace(/[#*`>|]/g, " ");
      const wc = Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);

      const contentChanged = updatedHtml !== summary.htmlContent;
      const nextRemDocument =
        options?.remDocument !== undefined
          ? options.remDocument
          : contentChanged
          ? undefined
          : summary.remDocument;

      const updatedItem: EditorSummaryItem = {
        ...summary,
        title: updatedTitle,
        htmlContent: updatedHtml,
        wordCount: wc,
        updatedAt: "À l'instant",
        remDocument: nextRemDocument,
      };

      setSummary(updatedItem);

      const existing = getLocalSummaries();
      saveLocalSummaries(
        existing.some((s) => s.id === summary.id)
          ? existing.map((s) => (s.id === summary.id ? updatedItem : s))
          : [updatedItem, ...existing]
      );

      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(summary.id);
      if (isUuid) {
        try {
          let prevMeta: Record<string, unknown> = {};
          if (nextRemDocument || (contentChanged && summary.remDocument)) {
            const { data: currentRow } = await untypedTable("summaries")
              .select("metadata")
              .eq("id", summary.id)
              .maybeSingle();
            if (
              currentRow &&
              typeof currentRow === "object" &&
              "metadata" in currentRow &&
              currentRow.metadata &&
              typeof currentRow.metadata === "object"
            ) {
              prevMeta = currentRow.metadata as Record<string, unknown>;
            }
          }

          const updatePayload: Record<string, unknown> = {
            title: updatedTitle,
            content: updatedHtml,
          };
          if (nextRemDocument) {
            updatePayload.metadata = {
              ...prevMeta,
              subject: summary.subject,
              doctrineLabel: summary.doctrineLabel,
              schemaVersion: nextRemDocument.schemaVersion,
              remDocument: nextRemDocument,
              manualEdited: true,
              updatedAt: new Date().toISOString(),
            };
          } else if (contentChanged && summary.remDocument) {
            updatePayload.metadata = {
              ...prevMeta,
              subject: summary.subject,
              doctrineLabel: summary.doctrineLabel,
              schemaVersion: summary.remDocument.schemaVersion,
              manualEdited: true,
              updatedAt: new Date().toISOString(),
            };
          }
          await untypedTable("summaries")
            .update(updatePayload)
            .eq("id", summary.id);
        } catch {
          // Sauvegardé localement
        }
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
            <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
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
    <CourseViewerWorkspace>
    <div className="mx-auto w-full max-w-[1160px] px-2 sm:px-6 lg:px-8 py-3 sm:py-7 pb-24">
      <EditorView
        summary={summary}
        onBack={() => navigate("/summaries")}
        onSave={handleSaveSummary}
        isReviewedToday={isReviewedToday}
        onMarkReviewed={handleMarkSummaryReviewed}
        onOpenCourseSource={canOpenCourseViewer ? handleOpenSummaryCourseSource : undefined}
        onOpenSourceAnchors={canOpenCourseViewer ? handleOpenSummaryCourseAnchors : undefined}
        isCourseViewerOpen={Boolean(canOpenCourseViewer && pdfViewer?.isOpen)}
        dockedLeft={Boolean(canOpenCourseViewer && pdfViewer?.isOpen)}
        onExportPDF={() => {
          setHasOpenedPdfStudio(true);
          setIsPdfModalOpen(true);
        }}
        onExportWord={handleExportWord}
        onRecalibrate={() => {
          try {
            localStorage.setItem(
              "hippocampus_active_course_shortcut",
              JSON.stringify({
                id: summary.id,
                code: (summary.subject || "COURS").slice(0, 8).toUpperCase(),
                title: summary.title,
                subject: summary.subject || "Médecine",
                updatedAt: summary.updatedAt,
                wordCount: summary.wordCount,
                content: summary.htmlContent,
              })
            );
          } catch {
            // ignore
          }
          navigate(`/summaries/new?courseId=${encodeURIComponent(summary.id)}`);
        }}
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
            remDocument={summary.remDocument}
            subject={summary.subject}
            architectureLabel={summary.doctrineLabel}
          />
        </Suspense>
      )}
    </div>
    </CourseViewerWorkspace>
  );
}
