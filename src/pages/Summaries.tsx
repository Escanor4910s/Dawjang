// src/pages/Summaries.tsx
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Plus,
  BookOpen,
  Trash2,
  Target,
  Loader2,
  LayoutGrid,
  List as ListIcon,
  Folder,
  FolderOpen,
  SlidersHorizontal,
  Download,
  FileDown,
  MoreHorizontal,
  Pencil,
  Check,
  X,
  ArrowLeft,
  ArrowUpDown,
  CheckSquare,
  FolderInput,
} from "lucide-react";
import { ExpandableSearch } from "@/components/ui/ExpandableSearch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { EditorSummaryItem } from "@/components/synthesis/EditorView";
import { notify } from "@/lib/notificationHub";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { permanentlyDeleteEntity, filterOutTombstoned } from "@/lib/syncEngine";
import { cleanAndStructureMarkdown } from "@/utils/formatters";
import { DOCTRINE_LABELS, type Doctrine } from "@/config/doctrineConfig";
import { getSavedCourses, type StoredCourse } from "@/pages/Library";
import {
  COMPREHENSIVE_MEDICAL_SUBJECTS,
  detectSubjectFromCourse,
} from "@/lib/disciplineProfileEngine";
import { getLocalSummaries, saveLocalSummaries } from "@/lib/summaryStorage";
import {
  buildCleanSummaryExcerpt,
  countSummaryObjectives,
  countSummaryTables,
  estimateReadingMinutes,
  groupItemsBySubject,
  isArgonSummary,
  normalizeEntityKey,
} from "@/lib/studioLibraryHelpers";
import { exportArgonSummaryToPDF } from "@/utils/argonPdfExport";
import { exportSummaryToPDF } from "@/utils/pdfEngine";
import { getSavedStudentProfile } from "@/lib/studentProfile";
import { cn } from "@/lib/utils";

export type SynthesisDoctrine =
  | "objectives_verbatim"
  | "drive_objective_strategy"
  | "harvard_method"
  | "arva"
  | "world_number_one";

type ViewMode = "folders" | "grid" | "list";
type SortMode = "recent" | "title" | "length";

const SummaryThreeDotsMenu: React.FC<{
  isExporting: boolean;
  onOpenSummary: () => void;
  onRename: () => void;
  onDownloadPdf: (e: React.MouseEvent) => void;
  onDownloadWord: (e: React.MouseEvent) => void;
  onLaunchQcm: (e: React.MouseEvent) => void;
  onRecalibrate: (e: React.MouseEvent) => void;
  onDelete: (e: React.MouseEvent) => void;
}> = ({
  isExporting,
  onOpenSummary,
  onRename,
  onDownloadPdf,
  onDownloadWord,
  onLaunchQcm,
  onRecalibrate,
  onDelete,
}) => (
  <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        onClick={(e) => e.stopPropagation()}
        aria-label="Options de la synthèse"
        className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0 cursor-pointer"
      >
        {isExporting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
        ) : (
          <MoreHorizontal className="h-4 w-4" />
        )}
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align="end"
      sideOffset={6}
      onClick={(e) => e.stopPropagation()}
      className="w-56 rounded-xl p-1"
    >
      <DropdownMenuItem
        onClick={onOpenSummary}
        className="rounded-lg text-xs font-medium cursor-pointer gap-2 py-2"
      >
        <BookOpen className="h-3.5 w-3.5 text-primary" />
        Lire &amp; annoter
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onRename}
        className="rounded-lg text-xs cursor-pointer gap-2 py-2"
      >
        <Pencil className="h-3.5 w-3.5" />
        Renommer / Matière
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={isExporting}
        onClick={onDownloadPdf}
        className="rounded-lg text-xs cursor-pointer gap-2 py-2"
      >
        <Download className="h-3.5 w-3.5" />
        Télécharger en PDF
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={isExporting}
        onClick={onDownloadWord}
        className="rounded-lg text-xs cursor-pointer gap-2 py-2"
      >
        <FileDown className="h-3.5 w-3.5" />
        Exporter en Word (.docx)
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={onLaunchQcm}
        className="rounded-lg text-xs cursor-pointer gap-2 py-2"
      >
        <CheckSquare className="h-3.5 w-3.5 text-primary" />
        Générer des QCM
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onRecalibrate}
        className="rounded-lg text-xs cursor-pointer gap-2 py-2"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        Recalibrer / Régénérer
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={onDelete}
        className="rounded-lg text-xs cursor-pointer gap-2 py-2 text-destructive focus:text-destructive focus:bg-destructive/10"
      >
        <Trash2 className="h-3.5 w-3.5" />
        Supprimer
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

export default function Summaries() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const prefersReducedMotion = useReducedMotion();

  const [summaries, setSummaries] = useState<EditorSummaryItem[]>(getLocalSummaries);
  const [isLoadingSummaries, setIsLoadingSummaries] = useState(true);
  const [libraryCoursesCount, setLibraryCoursesCount] = useState<number>(
    () => getSavedCourses().length
  );

  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [selectedSubject, setSelectedSubject] = useState("Tous");
  const [openedFolder, setOpenedFolder] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSummaryIds, setSelectedSummaryIds] = useState<string[]>([]);
  const [exportingId, setExportingId] = useState<string | null>(null);

  // Modale d'édition rapide (titre + matière)
  const [editingSummary, setEditingSummary] = useState<EditorSummaryItem | null>(null);
  const [editTitleDraft, setEditTitleDraft] = useState("");
  const [editSubjectDraft, setEditSubjectDraft] = useState("");

  // Modale de gestion de dossier matière / classement groupé
  const [folderModalState, setFolderModalState] = useState<
    | { kind: "rename"; oldName: string; draft: string }
    | { kind: "move_bulk"; ids: string[]; draft: string }
    | { kind: "delete_folder"; folderName: string; count: number }
    | null
  >(null);

  // Redirection propre si ?new=1 ou ?courseId=...
  useEffect(() => {
    const courseIdParam = searchParams.get("courseId");
    const isNewParam = searchParams.get("new");
    if (courseIdParam) {
      navigate(`/summaries/new?courseId=${encodeURIComponent(courseIdParam)}`, {
        replace: true,
      });
    } else if (isNewParam === "1") {
      navigate("/summaries/new", { replace: true });
    }
  }, [searchParams, navigate]);

  const fetchSummariesFromDb = useCallback(async () => {
    setIsLoadingSummaries(true);
    const localItems = getLocalSummaries();
    setLibraryCoursesCount(getSavedCourses().length);

    try {
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData?.user?.id;
      if (!userId) {
        setSummaries(localItems);
        return;
      }

      const { data, error } = await supabase
        .from("summaries")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (!error && data) {
        const localById = new Map(localItems.map((item) => [item.id, item]));
        const remoteItems: EditorSummaryItem[] = (data as Array<Record<string, unknown>>).map(
          (row) => {
            const rawContent = String(row.content || "");
            const cleanedMarkdown = cleanAndStructureMarkdown(rawContent);
            const plain = cleanedMarkdown.replace(/[#*`>|=]/g, " ");
            const wc = Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);
            const meta = (row.metadata || {}) as Record<string, unknown>;
            const localOverride = localById.get(String(row.id));

            return {
              id: String(row.id),
              title: String(row.title || localOverride?.title || "Synthèse sans titre"),
              subject: String(
                meta.subject ||
                  localOverride?.subject ||
                  (row.summary_type && !String(row.summary_type).includes("_")
                    ? row.summary_type
                    : "") ||
                  detectSubjectFromCourse(String(row.title || ""), cleanedMarkdown) ||
                  "Médecine"
              ),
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
          }
        );

        const byId = new Map<string, EditorSummaryItem>();
        remoteItems.forEach((item) => byId.set(item.id, item));
        localItems.forEach((item) => {
          if (!byId.has(item.id)) {
            byId.set(item.id, item);
          }
        });

        const merged = filterOutTombstoned("summary", Array.from(byId.values()));
        setSummaries(merged);
        saveLocalSummaries(merged);
      } else {
        setSummaries(localItems);
      }
    } catch {
      setSummaries(localItems);
    } finally {
      setIsLoadingSummaries(false);
    }
  }, []);

  useEffect(() => {
    void fetchSummariesFromDb();
    const syncLocal = () => {
      setSummaries(getLocalSummaries());
      setLibraryCoursesCount(getSavedCourses().length);
    };
    window.addEventListener("dawjang_summaries_updated", syncLocal);
    window.addEventListener("dawjang_courses_updated", syncLocal);
    return () => {
      window.removeEventListener("dawjang_summaries_updated", syncLocal);
      window.removeEventListener("dawjang_courses_updated", syncLocal);
    };
  }, [fetchSummariesFromDb]);

  // Regroupement dynamique uniquement sur les matières réelles des synthèses
  const subjectGroups = useMemo(
    () => groupItemsBySubject(summaries, "Médecine"),
    [summaries]
  );

  const availableSubjects = useMemo(
    () => ["Tous", ...subjectGroups.map((g) => g.name)],
    [subjectGroups]
  );

  useEffect(() => {
    if (selectedSubject !== "Tous" && !availableSubjects.includes(selectedSubject)) {
      setSelectedSubject("Tous");
    }
    if (openedFolder && !subjectGroups.some((g) => g.name === openedFolder)) {
      setOpenedFolder(null);
    }
  }, [availableSubjects, selectedSubject, openedFolder, subjectGroups]);

  const handleDeleteSummaries = async (ids: string[], customMessage?: string) => {
    if (ids.length === 0) return;
    const toDelete = new Set(ids);
    const targets = summaries.filter((s) => toDelete.has(s.id));

    for (const target of targets) {
      await permanentlyDeleteEntity("summary", target.id, target.title);
    }

    setSummaries((prev) => {
      const updated = filterOutTombstoned(
        "summary",
        prev.filter((s) => !toDelete.has(s.id))
      );
      saveLocalSummaries(updated);
      return updated;
    });
    setSelectedSummaryIds((prev) => prev.filter((item) => !toDelete.has(item)));

    notify.warning(
      ids.length === 1 ? "Synthèse supprimée" : `${ids.length} synthèses supprimées`,
      customMessage ||
        (targets.length === 1
          ? `« ${targets[0].title} » a été retirée de vos résumés.`
          : "La sélection a été retirée.")
    );
  };

  const handleSaveSummaryMeta = async (
    summaryId: string,
    nextTitle: string,
    nextSubject: string
  ) => {
    const cleanTitle = nextTitle.trim();
    const cleanSubject = nextSubject.trim() || "Médecine";
    if (!cleanTitle) return;

    const existingTarget = summaries.find((s) => s.id === summaryId);
    const updated = summaries.map((s) =>
      s.id === summaryId
        ? { ...s, title: cleanTitle, subject: cleanSubject, updatedAt: "Aujourd'hui" }
        : s
    );
    setSummaries(updated);
    saveLocalSummaries(updated);

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(summaryId);
    if (isUuid) {
      try {
        const { data: currentRow } = await untypedTable("summaries")
          .select("metadata")
          .eq("id", summaryId)
          .maybeSingle();
        const prevMeta =
          currentRow && typeof currentRow === "object" && "metadata" in currentRow
            ? ((currentRow as { metadata?: Record<string, unknown> }).metadata || {})
            : {};
        await untypedTable("summaries")
          .update({
            title: cleanTitle,
            metadata: {
              ...prevMeta,
              subject: cleanSubject,
              ...(existingTarget?.doctrineLabel
                ? { doctrineLabel: existingTarget.doctrineLabel }
                : {}),
            },
          })
          .eq("id", summaryId);
      } catch {
        // Sauvegarde locale effectuée
      }
    }

    notify.success("Synthèse mise à jour", `« ${cleanTitle} » (${cleanSubject}).`, {
      category: "study",
    });
  };

  const handleMoveOrRenameSubject = async (
    targetIds: string[],
    newSubjectName: string,
    successTitle: string
  ) => {
    const cleanSubj = newSubjectName.trim();
    if (!cleanSubj || targetIds.length === 0) return;
    const idSet = new Set(targetIds);

    const updated = summaries.map((s) =>
      idSet.has(s.id) ? { ...s, subject: cleanSubj } : s
    );
    setSummaries(updated);
    saveLocalSummaries(updated);

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const uuidIds = targetIds.filter((id) => uuidRegex.test(id));
    if (uuidIds.length > 0) {
      try {
        const { data: rows } = await untypedTable("summaries")
          .select("id, metadata")
          .in("id", uuidIds);
        const metaById = new Map<string, Record<string, unknown>>();
        if (Array.isArray(rows)) {
          for (const r of rows as Array<{ id: string; metadata?: Record<string, unknown> }>) {
            metaById.set(String(r.id), r.metadata || {});
          }
        }
        await Promise.all(
          uuidIds.map((uid) =>
            untypedTable("summaries")
              .update({
                metadata: {
                  ...(metaById.get(uid) || {}),
                  subject: cleanSubj,
                },
              })
              .eq("id", uid)
          )
        );
      } catch {
        // Sauvegarde locale effectuée
      }
    }

    if (
      openedFolder &&
      folderModalState?.kind === "rename" &&
      openedFolder === folderModalState.oldName
    ) {
      setOpenedFolder(cleanSubj);
    }
    setSelectedSummaryIds([]);
    setFolderModalState(null);
    notify.success(
      successTitle,
      `${targetIds.length} synthèse${targetIds.length > 1 ? "s" : ""} classée${
        targetIds.length > 1 ? "s" : ""
      } dans « ${cleanSubj} ».`,
      { category: "study" }
    );
  };

  const handleDirectPdfDownload = async (item: EditorSummaryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (exportingId) return;
    setExportingId(item.id);
    try {
      const isAudit = isArgonSummary(item);
      const resolvedSubject =
        (item.subject || "").trim() ||
        detectSubjectFromCourse(item.title, item.htmlContent || "");
      const profile = getSavedStudentProfile();
      const facultyName =
        profile.university?.split("—")[0]?.trim() ||
        profile.faculty?.trim() ||
        "Faculté de Médecine";
      const authorName =
        profile.fullName?.trim() ||
        [profile.studyLevel, resolvedSubject].filter(Boolean).join(" · ") ||
        "Étudiant en Médecine";

      if (isAudit || item.remDocument) {
        exportArgonSummaryToPDF({
          title: item.title,
          content: item.htmlContent,
          remDocument: item.remDocument,
          summaryType:
            item.remDocument?.mode === "objectives_verbatim"
              ? "objectives_only"
              : isAudit
              ? "objectives_audit"
              : "objectives_only",
          subject: resolvedSubject,
          facultyName,
          authorName,
        });
      } else {
        await exportSummaryToPDF(item.title, item.htmlContent, {
          subject: resolvedSubject,
          type: "Synthèse de cours",
          architectureLabel: item.doctrineLabel || "Fidèle aux Objectifs",
          authorName,
          facultyName,
        });
      }

      notify.success(
        "PDF téléchargé",
        `« ${item.title} » (${resolvedSubject}) a été exporté.`,
        { category: "study" }
      );
    } catch {
      notify.error(
        "Export PDF impossible",
        "Une erreur est survenue lors de la préparation du fichier PDF."
      );
    } finally {
      setExportingId(null);
    }
  };

  const handleDirectWordDownload = async (item: EditorSummaryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (exportingId) return;
    setExportingId(item.id);
    try {
      const { exportSummaryToWord } = await import("@/utils/wordEngine");
      await exportSummaryToWord(item.title, item.htmlContent);
      notify.success("Export Word (.docx) réussi", `« ${item.title}.docx » téléchargé.`, {
        category: "study",
      });
    } catch {
      notify.error("Export Word impossible", "Réessayez dans un instant.");
    } finally {
      setExportingId(null);
    }
  };

  const buildShortcutPayload = (item: EditorSummaryItem): StoredCourse => {
    const savedCourses = getSavedCourses();
    const matchingCourse = savedCourses.find(
      (c) => normalizeEntityKey(c.title) === normalizeEntityKey(item.title)
    );
    return (
      matchingCourse || {
        id: item.id,
        code: (item.subject || "COURS").slice(0, 8).toUpperCase(),
        title: item.title,
        subject:
          (item.subject || "").trim() ||
          detectSubjectFromCourse(item.title, item.htmlContent || ""),
        updatedAt: item.updatedAt,
        wordCount: item.wordCount,
        content: item.htmlContent,
      }
    );
  };

  const handleLaunchQcmFromSummary = (item: EditorSummaryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const payload = buildShortcutPayload(item);
    try {
      localStorage.setItem("hippocampus_active_course_shortcut", JSON.stringify(payload));
    } catch {
      // ignore
    }
    navigate(`/qcm?courseId=${encodeURIComponent(payload.id)}`);
  };

  const handleRecalibrateSummary = (item: EditorSummaryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const payload = buildShortcutPayload(item);
    try {
      localStorage.setItem("hippocampus_active_course_shortcut", JSON.stringify(payload));
    } catch {
      // ignore
    }
    navigate("/summaries/new");
  };

  const toggleSelectSummary = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedSummaryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const activeSubjectFilter = openedFolder || selectedSubject;

  const filteredSummaries = useMemo(() => {
    const q = (searchQuery || "").trim().toLowerCase();
    const list = summaries.filter((s) => {
      const matchSubject =
        activeSubjectFilter === "Tous" ||
        normalizeEntityKey(s.subject) === normalizeEntityKey(activeSubjectFilter);
      const matchQuery =
        !q ||
        (s.title || "").toLowerCase().includes(q) ||
        (s.subject || "").toLowerCase().includes(q) ||
        (s.doctrineLabel || "").toLowerCase().includes(q) ||
        buildCleanSummaryExcerpt(s.htmlContent, 240).toLowerCase().includes(q);
      return matchSubject && matchQuery;
    });

    if (sortMode === "title") {
      return [...list].sort((a, b) => a.title.localeCompare(b.title, "fr"));
    }
    if (sortMode === "length") {
      return [...list].sort((a, b) => (b.wordCount || 0) - (a.wordCount || 0));
    }
    return list;
  }, [summaries, activeSubjectFilter, searchQuery, sortMode]);

  const filteredFolders = useMemo(() => {
    const q = (searchQuery || "").trim().toLowerCase();
    if (!q) return subjectGroups;
    return subjectGroups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.items.some((s) => (s.title || "").toLowerCase().includes(q))
    );
  }, [subjectGroups, searchQuery]);

  const showingFoldersGrid = viewMode === "folders" && !openedFolder;
  const effectiveItemView: "grid" | "list" = viewMode === "list" ? "list" : "grid";

  return (
    <div className="min-h-full w-full">
      {/* Conteneur optiquement centré quel que soit l'état de la sidebar */}
      <div className="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-28 space-y-6">
        {/* BARRE DE CONTRÔLE SOBRE (ZÉRO H1 REDONDANT, LOUPE EXTENSIBLE, CTA ÉPURÉ) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border/70">
            <div className="flex items-center gap-3 min-w-0">
              {openedFolder ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setOpenedFolder(null)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border/80 bg-card px-3 text-xs font-medium text-foreground hover:bg-muted/60 transition-colors cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Matières</span>
                  </button>
                  <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-foreground truncate">
                    {openedFolder}
                  </h1>
                  <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                    {filteredSummaries.length}
                  </span>
                </div>
              ) : (
                <div
                  role="tablist"
                  aria-label="Mode d'affichage des résumés"
                  className="inline-flex items-center rounded-xl border border-border/80 bg-muted/60 p-1"
                >
                  {[
                    { id: "folders" as const, label: "Matières", icon: Folder },
                    { id: "grid" as const, label: "Grille", icon: LayoutGrid },
                    { id: "list" as const, label: "Liste", icon: ListIcon },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = viewMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setViewMode(tab.id);
                          if (tab.id !== "folders") setOpenedFolder(null);
                        }}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                          active
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <ExpandableSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Rechercher une synthèse, une notion…"
                ariaLabel="Rechercher une synthèse"
                align="right"
              />

              {/* Tri */}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Trier les synthèses"
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-border/80 bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:border-border transition-colors cursor-pointer"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">
                      {sortMode === "recent"
                        ? "Récents"
                        : sortMode === "title"
                        ? "Titre A–Z"
                        : "Longueur"}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44 rounded-xl p-1">
                  {[
                    { id: "recent" as const, label: "Plus récentes" },
                    { id: "title" as const, label: "Ordre alphabétique" },
                    { id: "length" as const, label: "Plus détaillées" },
                  ].map((opt) => (
                    <DropdownMenuItem
                      key={opt.id}
                      onClick={() => setSortMode(opt.id)}
                      className="rounded-lg text-xs cursor-pointer flex items-center justify-between py-2"
                    >
                      <span>{opt.label}</span>
                      {sortMode === opt.id && <Check className="h-3.5 w-3.5 text-primary" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                type="button"
                onClick={() => navigate("/summaries/new")}
                className="h-9 gap-1.5 rounded-xl bg-primary text-primary-foreground hover:opacity-90 px-3.5 text-xs font-semibold transition-opacity active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Nouvelle synthèse</span>
              </Button>
            </div>
          </div>

          {/* Ruban des disciplines réelles uniquement (zéro pilule vide à 0) */}
          {!showingFoldersGrid && !openedFolder && availableSubjects.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {availableSubjects.map((subj) => {
                const active = selectedSubject === subj;
                const count =
                  subj === "Tous"
                    ? summaries.length
                    : subjectGroups.find((g) => g.name === subj)?.items.length || 0;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSelectedSubject(subj)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer",
                      active
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                    )}
                  >
                    <span>{subj}</span>
                    <span
                      className={cn(
                        "font-mono text-[10.5px] tabular-nums",
                        active ? "text-background/75" : "text-muted-foreground/75"
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* CONTENU PRINCIPAL */}
        {isLoadingSummaries && summaries.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <Loader2 className="h-6 w-6 text-primary animate-spin mx-auto" />
            <p className="text-sm text-muted-foreground">Chargement de vos synthèses…</p>
          </div>
        ) : summaries.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-card/60 px-6 py-16 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-foreground">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
                Aucune synthèse enregistrée
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Importez un polycopié ou sélectionnez l&apos;un de vos cours pour générer une fiche structurée par objectifs ou croisée avec vos annales.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {libraryCoursesCount > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/summaries/new?source=library")}
                  className="h-10 rounded-xl text-xs font-medium gap-2"
                >
                  <FolderOpen className="h-4 w-4 text-primary" />
                  <span>Choisir un cours ({libraryCoursesCount})</span>
                </Button>
              )}
              <Button
                type="button"
                onClick={() => navigate("/summaries/new")}
                className="h-10 rounded-xl text-xs font-semibold gap-2 bg-foreground text-background hover:bg-primary hover:text-primary-foreground"
              >
                <Plus className="h-4 w-4" />
                <span>Créer ma première synthèse</span>
              </Button>
            </div>
          </div>
        ) : showingFoldersGrid ? (
          filteredFolders.length === 0 ? (
            <div className="rounded-2xl border border-border/80 bg-card px-6 py-14 text-center space-y-3">
              <p className="text-sm font-semibold text-foreground">
                Aucune matière ne correspond à « {searchQuery} »
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSearchQuery("")}
                className="rounded-xl text-xs"
              >
                Effacer la recherche
              </Button>
            </div>
          ) : (
          /* VUE DOSSIERS ÉDITORIAUX PAR MATIÈRE / UE (identité cahier de synthèse distincte) */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFolders.map((folder) => {
              const totalObjectives = folder.items.reduce(
                (acc, s) => acc + countSummaryObjectives(s.htmlContent),
                0
              );

              return (
                <div
                  key={folder.key}
                  onClick={() => setOpenedFolder(folder.name)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setOpenedFolder(folder.name);
                    }
                  }}
                  className="group relative overflow-hidden rounded-2xl border border-border/80 bg-card pl-6 pr-5 py-5 flex flex-col justify-between gap-4 cursor-pointer transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1.5 bg-primary/25 transition-colors group-hover:bg-primary"
                  />
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-display text-[17px] font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors truncate">
                          {folder.name}
                        </h2>
                        <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                          {folder.items.length} fiche{folder.items.length > 1 ? "s" : ""} ·{" "}
                          {totalObjectives} objectif{totalObjectives > 1 ? "s" : ""}
                        </p>
                      </div>

                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Options pour ${folder.name}`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          onClick={(e) => e.stopPropagation()}
                          className="w-52 rounded-xl p-1"
                        >
                          <DropdownMenuItem
                            onClick={() =>
                              setFolderModalState({
                                kind: "rename",
                                oldName: folder.name,
                                draft: folder.name,
                              })
                            }
                            className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Renommer la matière
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() =>
                              setFolderModalState({
                                kind: "delete_folder",
                                folderName: folder.name,
                                count: folder.items.length,
                              })
                            }
                            className="rounded-lg text-xs cursor-pointer gap-2 py-2 text-destructive focus:text-destructive focus:bg-destructive/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Supprimer le dossier ({folder.items.length})
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {/* Aperçu des 2 dernières fiches du classeur */}
                    <ul className="space-y-1.5 text-xs text-muted-foreground">
                      {folder.items.slice(0, 2).map((s) => (
                        <li key={s.id} className="truncate">
                          · {s.title}
                        </li>
                      ))}
                      {folder.items.length > 2 && (
                        <li className="text-[11px] text-muted-foreground/75 tabular-nums">
                          + {folder.items.length - 2} autre{folder.items.length - 2 > 1 ? "s" : ""}
                        </li>
                      )}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                    <span>~{folder.readingMinutes} min de lecture</span>
                    <span className="text-primary font-medium">Ouvrir</span>
                  </div>
                </div>
              );
            })}
          </div>
          )
        ) : filteredSummaries.length === 0 ? (
          <div className="rounded-2xl border border-border/80 bg-card px-6 py-14 text-center space-y-3">
            <p className="text-sm font-semibold text-foreground">
              Aucune synthèse ne correspond à « {searchQuery || activeSubjectFilter} »
            </p>
            <p className="text-xs text-muted-foreground">
              Essayez un autre mot-clé ou réinitialisez vos filtres.
            </p>
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedSubject("Tous");
                  setOpenedFolder(null);
                }}
                className="rounded-xl text-xs"
              >
                Réinitialiser les filtres
              </Button>
            </div>
          </div>
        ) : effectiveItemView === "grid" ? (
          /* VUE GRILLE ÉDITORIALE CALME */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSummaries.map((item) => {
              const isSelected = selectedSummaryIds.includes(item.id);
              const previewText = buildCleanSummaryExcerpt(item.htmlContent, 155);
              const sectionsCount = countSummaryObjectives(item.htmlContent);
              const tablesCount = countSummaryTables(item.htmlContent);
              const argon = isArgonSummary(item);
              const readingMinutes = estimateReadingMinutes(item.wordCount);

              return (
                <article
                  key={item.id}
                  onClick={() => navigate(`/summary/${item.id}`)}
                  className={cn(
                    "group relative rounded-2xl border bg-card p-4 sm:p-5 flex flex-col justify-between gap-4 cursor-pointer transition-[border-color,box-shadow,background-color] duration-200",
                    isSelected
                      ? "border-primary ring-2 ring-primary/20 bg-primary/[0.03]"
                      : "border-border/80 hover:border-primary/45 hover:shadow-md"
                  )}
                >
                  <div className="space-y-3">
                    {/* Ligne supérieure : sélection discrète + matière + badge Argon si pertinent + menu ••• */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => toggleSelectSummary(item.id, e)}
                          aria-label={
                            isSelected
                              ? `Désélectionner ${item.title}`
                              : `Sélectionner ${item.title}`
                          }
                          className={cn(
                            "h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-opacity cursor-pointer",
                            isSelected
                              ? "bg-primary border-primary text-primary-foreground opacity-100"
                              : "border-border bg-background opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                            selectedSummaryIds.length > 0 && "opacity-100"
                          )}
                        >
                          {isSelected && <Check className="h-3 w-3" />}
                        </button>
                        <span className="text-xs font-medium text-muted-foreground truncate">
                          {item.subject}
                        </span>
                        {argon && (
                          <span className="px-1.5 py-0.5 rounded-md bg-primary/10 text-primary text-[10.5px] font-medium shrink-0">
                            Annales
                          </span>
                        )}
                      </div>

                      <SummaryThreeDotsMenu
                        isExporting={exportingId === item.id}
                        onOpenSummary={() => navigate(`/summary/${item.id}`)}
                        onRename={() => {
                          setEditingSummary(item);
                          setEditTitleDraft(item.title);
                          setEditSubjectDraft(item.subject);
                        }}
                        onDownloadPdf={(e) => void handleDirectPdfDownload(item, e)}
                        onDownloadWord={(e) => void handleDirectWordDownload(item, e)}
                        onLaunchQcm={(e) => handleLaunchQcmFromSummary(item, e)}
                        onRecalibrate={(e) => handleRecalibrateSummary(item, e)}
                        onDelete={(e) => {
                          e.stopPropagation();
                          void handleDeleteSummaries([item.id]);
                        }}
                      />
                    </div>

                    {/* Titre éditorial + extrait propre */}
                    <div className="space-y-1.5">
                      <h3 className="font-display text-[16px] font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-2">
                        {item.title}
                      </h3>
                      {previewText && (
                        <p className="hidden sm:block text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                          {previewText}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Pied sobre */}
                  <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                    <span className="truncate">
                      {sectionsCount} objectif{sectionsCount > 1 ? "s" : ""}
                      {tablesCount > 0
                        ? ` · ${tablesCount} tableau${tablesCount > 1 ? "x" : ""}`
                        : ""}
                      {` · ~${readingMinutes} min`}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground/80">
                      {item.updatedAt}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* VUE LISTE DENSE */
          <div className="rounded-2xl border border-border/80 bg-card divide-y divide-border/70 overflow-hidden">
            {filteredSummaries.map((item) => {
              const isSelected = selectedSummaryIds.includes(item.id);
              const sectionsCount = countSummaryObjectives(item.htmlContent);
              const readingMinutes = estimateReadingMinutes(item.wordCount);
              const argon = isArgonSummary(item);

              return (
                <div
                  key={item.id}
                  onClick={() => navigate(`/summary/${item.id}`)}
                  className={cn(
                    "group flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 cursor-pointer transition-colors",
                    isSelected ? "bg-primary/[0.04]" : "hover:bg-muted/40"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={(e) => toggleSelectSummary(item.id, e)}
                      aria-label={
                        isSelected
                          ? `Désélectionner ${item.title}`
                          : `Sélectionner ${item.title}`
                      }
                      className={cn(
                        "h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-opacity cursor-pointer",
                        isSelected
                          ? "bg-primary border-primary text-primary-foreground opacity-100"
                          : "border-border bg-background opacity-40 group-hover:opacity-100"
                      )}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                          {item.title}
                        </h3>
                        {argon && (
                          <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10.5px] font-medium shrink-0">
                            Annales
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate tabular-nums mt-0.5">
                        {item.subject} · {sectionsCount} objectif{sectionsCount > 1 ? "s" : ""} ·{" "}
                        {item.wordCount.toLocaleString("fr-FR")} mots · ~{readingMinutes} min ·{" "}
                        {item.updatedAt}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={exportingId === item.id}
                      onClick={(e) => void handleDirectPdfDownload(item, e)}
                      className="hidden md:inline-flex h-8 rounded-lg text-xs text-muted-foreground hover:text-foreground gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </Button>

                    <SummaryThreeDotsMenu
                      isExporting={exportingId === item.id}
                      onOpenSummary={() => navigate(`/summary/${item.id}`)}
                      onRename={() => {
                        setEditingSummary(item);
                        setEditTitleDraft(item.title);
                        setEditSubjectDraft(item.subject);
                      }}
                      onDownloadPdf={(e) => void handleDirectPdfDownload(item, e)}
                      onDownloadWord={(e) => void handleDirectWordDownload(item, e)}
                      onLaunchQcm={(e) => handleLaunchQcmFromSummary(item, e)}
                      onRecalibrate={(e) => handleRecalibrateSummary(item, e)}
                      onDelete={(e) => {
                        e.stopPropagation();
                        void handleDeleteSummaries([item.id]);
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* BARRE FLOTTANTE DE SÉLECTION MULTIPLE */}
      <AnimatePresence>
        {selectedSummaryIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-1/2 -translate-x-1/2 z-40 flex flex-wrap w-[calc(100vw-1.5rem)] sm:w-auto sm:flex-nowrap items-center justify-between sm:justify-center gap-1.5 sm:gap-2 rounded-2xl border border-border bg-card/95 backdrop-blur-md px-3 sm:px-4 py-2.5 shadow-xl"
          >
            <span className="text-xs font-semibold text-foreground tabular-nums pr-1">
              {selectedSummaryIds.length}
              <span className="hidden sm:inline">
                {" "}sélectionnée{selectedSummaryIds.length > 1 ? "s" : ""}
              </span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setSelectedSummaryIds(
                  selectedSummaryIds.length === filteredSummaries.length
                    ? []
                    : filteredSummaries.map((s) => s.id)
                )
              }
              className="h-8 rounded-lg text-xs"
            >
              {selectedSummaryIds.length === filteredSummaries.length ? "Aucune" : "Tout"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setFolderModalState({
                  kind: "move_bulk",
                  ids: selectedSummaryIds,
                  draft: "",
                })
              }
              className="h-8 gap-1.5 rounded-lg text-xs"
            >
              <FolderInput className="h-3.5 w-3.5" />
              <span>Classer</span>
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => void handleDeleteSummaries(selectedSummaryIds)}
              className="h-8 gap-1.5 rounded-lg text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Supprimer</span>
            </Button>
            <button
              type="button"
              onClick={() => setSelectedSummaryIds([])}
              aria-label="Fermer la sélection"
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODALE : RENOMMER / CHANGER LA MATIÈRE */}
      <Dialog
        open={Boolean(editingSummary)}
        onOpenChange={(open) => {
          if (!open) setEditingSummary(null);
        }}
      >
        <DialogContent className="sm:max-w-[440px] rounded-2xl border border-border bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-semibold tracking-tight">
              Modifier la synthèse
            </DialogTitle>
            <DialogDescription className="text-xs">
              Mettez à jour l&apos;intitulé ou classez cette fiche dans une autre matière.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-2">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-summary-title"
                className="text-xs font-medium text-foreground"
              >
                Titre
              </label>
              <Input
                id="edit-summary-title"
                name="editSummaryTitle"
                value={editTitleDraft}
                onChange={(e) => setEditTitleDraft(e.target.value)}
                className="h-10 text-sm rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="edit-summary-subject"
                className="text-xs font-medium text-foreground"
              >
                Matière / UE
              </label>
              <Input
                id="edit-summary-subject"
                name="editSummarySubject"
                value={editSubjectDraft}
                onChange={(e) => setEditSubjectDraft(e.target.value)}
                list="dawjang-summaries-subjects-datalist"
                className="h-10 text-sm rounded-xl"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditingSummary(null)}>
              Annuler
            </Button>
            <Button
              disabled={!editTitleDraft.trim()}
              onClick={async () => {
                if (!editingSummary) return;
                await handleSaveSummaryMeta(
                  editingSummary.id,
                  editTitleDraft,
                  editSubjectDraft
                );
                setEditingSummary(null);
              }}
            >
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODALE : RENOMMER / CLASSER / SUPPRIMER UN DOSSIER MATIÈRE */}
      <Dialog
        open={Boolean(folderModalState)}
        onOpenChange={(open) => {
          if (!open) setFolderModalState(null);
        }}
      >
        <DialogContent className="sm:max-w-[420px] rounded-2xl border border-border bg-card">
          {folderModalState?.kind === "delete_folder" ? (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-lg font-semibold tracking-tight">
                  Supprimer le dossier « {folderModalState.folderName} » ?
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Les {folderModalState.count} synthèse{folderModalState.count > 1 ? "s" : ""} de cette matière seront définitivement retirées.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="pt-2">
                <Button variant="ghost" onClick={() => setFolderModalState(null)}>
                  Annuler
                </Button>
                <Button
                  variant="destructive"
                  onClick={async () => {
                    const targetIds = summaries
                      .filter(
                        (s) =>
                          normalizeEntityKey(s.subject) ===
                          normalizeEntityKey(folderModalState.folderName)
                      )
                      .map((s) => s.id);
                    const fname = folderModalState.folderName;
                    setFolderModalState(null);
                    await handleDeleteSummaries(
                      targetIds,
                      `Le dossier « ${fname} » a été supprimé.`
                    );
                  }}
                >
                  Supprimer ({folderModalState.count})
                </Button>
              </DialogFooter>
            </>
          ) : folderModalState ? (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-lg font-semibold tracking-tight">
                  {folderModalState.kind === "rename"
                    ? "Renommer la matière"
                    : `Classer ${folderModalState.ids.length} synthèse${
                        folderModalState.ids.length > 1 ? "s" : ""
                      }`}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {folderModalState.kind === "rename"
                    ? `Toutes les synthèses de « ${folderModalState.oldName} » seront déplacées sous ce nom.`
                    : "Choisissez une matière existante ou saisissez un nouveau dossier."}
                </DialogDescription>
              </DialogHeader>
              <div className="py-2">
                <Input
                  id="summary-folder-name"
                  name="summaryFolderName"
                  aria-label="Nom de la matière ou du dossier"
                  value={folderModalState.draft}
                  onChange={(e) =>
                    setFolderModalState({ ...folderModalState, draft: e.target.value })
                  }
                  list="dawjang-summaries-subjects-datalist"
                  placeholder="Ex : Hématologie, Cardiologie…"
                  className="h-10 text-sm rounded-xl"
                />
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setFolderModalState(null)}>
                  Annuler
                </Button>
                <Button
                  disabled={!folderModalState.draft.trim()}
                  onClick={async () => {
                    if (folderModalState.kind === "rename") {
                      const ids = summaries
                        .filter(
                          (s) =>
                            normalizeEntityKey(s.subject) ===
                            normalizeEntityKey(folderModalState.oldName)
                        )
                        .map((s) => s.id);
                      await handleMoveOrRenameSubject(
                        ids,
                        folderModalState.draft,
                        "Matière renommée"
                      );
                    } else {
                      await handleMoveOrRenameSubject(
                        folderModalState.ids,
                        folderModalState.draft,
                        "Synthèses classées"
                      );
                    }
                  }}
                >
                  Confirmer
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <datalist id="dawjang-summaries-subjects-datalist">
        {Array.from(
          new Set([
            ...subjectGroups.map((g) => g.name),
            ...COMPREHENSIVE_MEDICAL_SUBJECTS.filter(
              (s) => s !== "Tous" && !s.startsWith("Auto-")
            ),
          ])
        ).map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
