// src/pages/Summaries.tsx
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Plus,
  Search,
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
  ChevronDown,
  ShieldCheck,
  FolderInput,
} from "lucide-react";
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

  const totalReadingMinutes = useMemo(
    () =>
      summaries.reduce(
        (sum, s) => sum + estimateReadingMinutes(s.wordCount),
        0
      ),
    [summaries]
  );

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

    const updated = summaries.map((s) =>
      s.id === summaryId
        ? { ...s, title: cleanTitle, subject: cleanSubject, updatedAt: "Aujourd'hui" }
        : s
    );
    setSummaries(updated);
    saveLocalSummaries(updated);

    try {
      await untypedTable("summaries")
        .update({ title: cleanTitle })
        .eq("id", summaryId);
    } catch {
      // Sauvegarde locale effectuée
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

      if (isAudit) {
        exportArgonSummaryToPDF({
          title: item.title,
          content: item.htmlContent,
          summaryType: "objectives_audit",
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
    navigate(`/quiz?courseId=${encodeURIComponent(payload.id)}`);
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

  const showingFoldersGrid = viewMode === "folders" && !openedFolder && !searchQuery.trim();
  const effectiveItemView: "grid" | "list" = viewMode === "list" ? "list" : "grid";

  return (
    <div className="min-h-full w-full">
      {/* Conteneur optiquement centré quel que soit l'état de la sidebar */}
      <div className="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8 py-7 sm:py-9 pb-28 space-y-7">
        {/* EN-TÊTE SOBRE ET AUTORITAIRE */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-border/70">
          <div className="space-y-1.5 min-w-0">
            {openedFolder ? (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setOpenedFolder(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Toutes les matières</span>
                </button>
                <h1 className="font-serif text-2xl sm:text-[30px] font-semibold tracking-tight text-foreground leading-tight truncate">
                  {openedFolder}
                </h1>
              </div>
            ) : (
              <h1 className="font-serif text-2xl sm:text-[30px] font-semibold tracking-tight text-foreground leading-tight">
                Résumés
              </h1>
            )}
            <p className="text-sm text-muted-foreground tabular-nums">
              {openedFolder
                ? `${filteredSummaries.length} synthèse${filteredSummaries.length > 1 ? "s" : ""} dans cette matière`
                : `${summaries.length} synthèse${summaries.length > 1 ? "s" : ""} · ${
                    subjectGroups.length
                  } matière${subjectGroups.length > 1 ? "s" : ""} · ~${totalReadingMinutes} min de lecture`}
            </p>
          </div>

          {/* CTA unique + choix de mode discret */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              onClick={() => navigate("/summaries/new?mode=objectives_verbatim")}
              className="h-10 gap-2 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground px-4 text-xs font-semibold transition-colors active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Nouvelle synthèse</span>
            </Button>

            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Choisir le mode de création"
                  className="h-10 w-10 rounded-xl border-border/80 bg-card text-muted-foreground hover:text-foreground"
                >
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-xl p-1">
                <DropdownMenuItem
                  onClick={() => navigate("/summaries/new?mode=objectives_verbatim")}
                  className="rounded-lg text-xs cursor-pointer gap-2.5 py-2.5"
                >
                  <Target className="h-4 w-4 text-primary shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">Fidèle aux objectifs</div>
                    <div className="text-[11px] text-muted-foreground">
                      Objectif par objectif depuis le cours
                    </div>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => navigate("/summaries/new?mode=drive_objective_strategy")}
                  className="rounded-lg text-xs cursor-pointer gap-2.5 py-2.5"
                >
                  <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">Audit d&apos;annales (Argon)</div>
                    <div className="text-[11px] text-muted-foreground">
                      Cours croisé avec vos sujets d&apos;examens
                    </div>
                  </div>
                </DropdownMenuItem>
                {libraryCoursesCount > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => navigate("/summaries/new?source=library")}
                      className="rounded-lg text-xs cursor-pointer gap-2.5 py-2"
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span>Depuis mes cours ({libraryCoursesCount})</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* BARRE DE CONTRÔLE : RECHERCHE, TRI, VUE & MATIÈRES RÉELLES */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher une synthèse, une notion, une matière…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 pl-10 pr-8 text-sm rounded-xl border-border/80 bg-card focus-visible:ring-primary/25"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Effacer la recherche"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              {/* Tri */}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-border/80 bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:border-border transition-colors cursor-pointer"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {sortMode === "recent"
                        ? "Récents"
                        : sortMode === "title"
                        ? "Titre A–Z"
                        : "Temps de lecture"}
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

              {/* Sélecteur de vue : Matières / Grille / Liste */}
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
                          ? "bg-card text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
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
              <h2 className="font-serif text-xl font-semibold text-foreground">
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
          /* VUE DOSSIERS PAR MATIÈRE / UE */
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
                  className="group rounded-2xl border border-border/80 bg-card p-5 flex flex-col justify-between gap-4 cursor-pointer transition-[border-color,box-shadow,transform] duration-200 hover:border-primary/45 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted/80 text-foreground group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                        <FolderOpen className="h-5 w-5" />
                      </div>

                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Options pour ${folder.name}`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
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

                    <div>
                      <h2 className="font-serif text-lg font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                        {folder.name}
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                        {folder.items.length} synthèse{folder.items.length > 1 ? "s" : ""} · ~{folder.readingMinutes} min de lecture
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                    <span>{totalObjectives} objectifs traités</span>
                    <span className="text-primary font-medium">Ouvrir</span>
                  </div>
                </div>
              );
            })}
          </div>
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
                    "group relative rounded-2xl border bg-card p-5 flex flex-col justify-between gap-4 cursor-pointer transition-[border-color,box-shadow,background-color] duration-200",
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
                      <h3 className="font-serif text-[17px] font-semibold text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-2">
                        {item.title}
                      </h3>
                      {previewText && (
                        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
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
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-2xl border border-border bg-card/95 backdrop-blur-md px-4 py-2.5 shadow-xl"
          >
            <span className="text-xs font-semibold text-foreground tabular-nums pr-1">
              {selectedSummaryIds.length} sélectionnée{selectedSummaryIds.length > 1 ? "s" : ""}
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
            <DialogTitle className="font-serif text-lg font-semibold">
              Modifier la synthèse
            </DialogTitle>
            <DialogDescription className="text-xs">
              Mettez à jour l&apos;intitulé ou classez cette fiche dans une autre matière.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Titre</label>
              <Input
                value={editTitleDraft}
                onChange={(e) => setEditTitleDraft(e.target.value)}
                className="h-10 text-sm rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Matière / UE</label>
              <Input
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
                <DialogTitle className="font-serif text-lg font-semibold">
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
                <DialogTitle className="font-serif text-lg font-semibold">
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
