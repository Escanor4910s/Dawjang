import React, { useMemo, useRef, useState } from "react";
import type { CourseChapterBlock, CourseSourceItem, QuestionArchetype } from "@/types/quiz";
import type { CourseTrackOverview, TraversalOrder } from "@/types/qcmTrack";
import type { ProfessorStyleProfile } from "@/lib/dawiaQcmEngine";
import {
  normalizeFolderKey,
  normalizeStudioMode,
  QCM_FORMAT_CATALOG,
  resolveEffectiveQuestionTarget,
  type StudioMode,
} from "@/lib/qcmConstructeurHelpers";
import { sanitizeChapterTitleDisplay } from "@/lib/qcmPedagogyEngine";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  FileText,
  Folder,
  FolderPlus,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";

interface StudioComposerProps {
  libraryCourses: CourseSourceItem[];
  selectedCourse: CourseSourceItem | null;
  selectedCourseChapters: CourseChapterBlock[];
  selectedCourseTrackOverview?: CourseTrackOverview | null;
  isSegmentingCourse?: boolean;
  onRecomputeSegments?: () => void;
  isRefiningSegments?: boolean;
  onRefineSegments?: () => void;
  availableFolders: string[];
  selectedFolderName: string;
  onSelectFolderName: (folderName: string) => void;
  onCreateFolder: (folderName: string) => void;
  isExtractingFile: boolean;
  extractionPct: number;
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
  traversalOrder?: TraversalOrder;
  onTraversalOrderChange?: (order: TraversalOrder) => void;
  activeChapterIdx: number;
  onChapterChange: (idx: number) => void;
  includeCrossChapterReview: boolean;
  onToggleCrossChapterReview: (val: boolean) => void;
  questionCount: number;
  onQuestionCountChange: (count: number) => void;
  selectedFormats: QuestionArchetype[];
  onSelectedFormatsChange: (formats: QuestionArchetype[]) => void;
  clinicalCaseMode: "isole" | "progressif";
  onClinicalCaseModeChange: (mode: "isole" | "progressif") => void;
  useAnnaleCalibration: boolean;
  onUseAnnaleCalibrationChange: (val: boolean) => void;
  annaleFiles: Array<{ id: string; name: string; excerpt: string }>;
  professorStyle: ProfessorStyleProfile | null;
  isAnalyzingAnnales: boolean;
  annaleError: string | null;
  isGenerating: boolean;
  lastGenerationError: string | null;
  dueFsrsCount: number;
  onSelectCourse: (courseId: string) => void;
  onClearCourse: () => void;
  onRenameCourse: (courseId: string, newTitle: string) => void;
  onFileUpload: (file: File) => void;
  onAnnaleFilesUpload: (files: FileList | File[]) => void;
  onRemoveAnnaleFile: (id: string) => void;
  onRetryAnnaleAnalysis: () => void;
  onLaunchGenerate: () => void;
  onStartFsrsReview: () => void;
  onOpenManualTab: () => void;
}

const TRAINING_VOLUMES = [5, 7, 10, 15, 20] as const;
const CONCOURS_VOLUMES = [10, 15, 20, 30] as const;

function formatRangeTag(ch: CourseChapterBlock): string | null {
  if (!ch.sourceRange) return null;
  const { kind, startUnit, endUnit } = ch.sourceRange;
  const label = kind === "slide" ? "Diapos" : kind === "page" ? "p." : "Sec.";
  return startUnit === endUnit
    ? `${kind === "slide" ? "Diapo" : label} ${startUnit}`
    : `${label} ${startUnit}–${endUnit}`;
}

export const StudioComposer: React.FC<StudioComposerProps> = ({
  libraryCourses,
  selectedCourse,
  selectedCourseChapters,
  selectedCourseTrackOverview,
  isSegmentingCourse,
  onRecomputeSegments,
  isRefiningSegments = false,
  onRefineSegments,
  availableFolders,
  selectedFolderName,
  onSelectFolderName,
  onCreateFolder,
  isExtractingFile,
  extractionPct,
  mode: rawMode,
  onModeChange,
  traversalOrder = "progressive",
  onTraversalOrderChange,
  activeChapterIdx,
  onChapterChange,
  includeCrossChapterReview,
  onToggleCrossChapterReview,
  questionCount,
  onQuestionCountChange,
  selectedFormats,
  onSelectedFormatsChange,
  clinicalCaseMode,
  onClinicalCaseModeChange,
  useAnnaleCalibration,
  onUseAnnaleCalibrationChange,
  annaleFiles,
  professorStyle,
  isAnalyzingAnnales,
  annaleError,
  isGenerating,
  lastGenerationError,
  dueFsrsCount,
  onSelectCourse,
  onClearCourse,
  onRenameCourse,
  onFileUpload,
  onAnnaleFilesUpload,
  onRemoveAnnaleFile,
  onRetryAnnaleAnalysis,
  onLaunchGenerate,
  onStartFsrsReview,
  onOpenManualTab,
}) => {
  void onOpenManualTab;
  void includeCrossChapterReview;
  void onToggleCrossChapterReview;

  const isBusySegmenting = Boolean(isSegmentingCourse ?? isRefiningSegments);
  const handleRecompute = onRecomputeSegments || onRefineSegments;
  const mode = normalizeStudioMode(rawMode);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const annaleInputRef = useRef<HTMLInputElement | null>(null);
  const sourceSectionRef = useRef<HTMLElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [sourcePanel, setSourcePanel] = useState<"upload" | "library">("upload");
  const [biblioSearch, setBiblioSearch] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [folderDraft, setFolderDraft] = useState("");
  const [showCustomize, setShowCustomize] = useState(false);
  const [customizeTab, setCustomizeTab] = useState<"formats" | "annale">("formats");
  const [inlineValidationError, setInlineValidationError] = useState<string | null>(null);

  const trackBySegmentId = useMemo(() => {
    const map = new Map<string, NonNullable<CourseTrackOverview["tracks"]>[number]>();
    for (const tr of selectedCourseTrackOverview?.tracks || []) {
      map.set(tr.segment_id, tr);
    }
    return map;
  }, [selectedCourseTrackOverview]);

  const filteredLibrary = useMemo(() => {
    const q = biblioSearch.trim().toLowerCase();
    if (!q) return libraryCourses;
    return libraryCourses.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.cleanRootName.toLowerCase().includes(q) ||
        (c.subject || "").toLowerCase().includes(q)
    );
  }, [libraryCourses, biblioSearch]);

  const recentCourses = useMemo(() => libraryCourses.slice(0, 4), [libraryCourses]);
  const activeChapter = selectedCourseChapters[activeChapterIdx] || null;
  const effectiveCount = resolveEffectiveQuestionTarget(mode, questionCount, activeChapter);
  const volumePresets = mode === "entrainement" ? TRAINING_VOLUMES : CONCOURS_VOLUMES;

  const handleClear = () => {
    if (fileInputRef.current) fileInputRef.current.value = "";
    setIsRenaming(false);
    setSourcePanel("upload");
    onClearCourse();
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setInlineValidationError(null);
      onFileUpload(file);
    }
  };

  const handleTriggerGenerate = () => {
    if (!selectedCourse) {
      setInlineValidationError("Importez ou sélectionnez un cours avant de démarrer.");
      sourceSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setInlineValidationError(null);
    onLaunchGenerate();
  };

  const toggleFormat = (id: QuestionArchetype) => {
    onUseAnnaleCalibrationChange(false);
    if (selectedFormats.includes(id)) {
      onSelectedFormatsChange(selectedFormats.filter((f) => f !== id));
    } else {
      onSelectedFormatsChange([...selectedFormats, id]);
    }
  };

  const handleSaveRename = () => {
    if (selectedCourse && renameDraft.trim()) {
      onRenameCourse(selectedCourse.id, renameDraft.trim());
    }
    setIsRenaming(false);
  };

  const customLabel = useMemo(() => {
    if (useAnnaleCalibration && annaleFiles.length > 0) return `Annale (${annaleFiles.length})`;
    if (selectedFormats.length > 0) return `${selectedFormats.length} formats`;
    return "Automatique";
  }, [useAnnaleCalibration, annaleFiles.length, selectedFormats.length]);

  const caseFormatLabel =
    selectedCourse?.domainProfile?.caseScenarioLabel || "Mises en situation";

  return (
    <div className="mx-auto max-w-[740px] space-y-7 pb-28" data-qcm-surface="true">
      {/* Ligne FSRS discrète uniquement s'il y a des cartes dues */}
      {dueFsrsCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4">
          <div className="flex items-center gap-2.5 text-xs">
            <RotateCcw className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span className="font-medium text-foreground tabular-nums">
              {dueFsrsCount} question{dueFsrsCount > 1 ? "s" : ""} planifiée
              {dueFsrsCount > 1 ? "s" : ""} en révision espacée aujourd&apos;hui
            </span>
          </div>
          <button
            type="button"
            onClick={onStartFsrsReview}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Réviser</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 1. SUPPORT DOCUMENTAIRE */}
      <section ref={sourceSectionRef} aria-label="Support de cours" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-[20px] font-semibold tracking-[-0.02em] text-foreground">
            Nouvelle session QCM
          </h1>

          {!selectedCourse && !isExtractingFile && libraryCourses.length > 0 && (
            <div
              role="tablist"
              aria-label="Source du support"
              className="inline-flex rounded-lg border border-border bg-secondary/40 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={sourcePanel === "upload"}
                onClick={() => setSourcePanel("upload")}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  sourcePanel === "upload"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                <span>Importer</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sourcePanel === "library"}
                onClick={() => setSourcePanel("library")}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  sourcePanel === "library"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                <span>Bibliothèque ({libraryCourses.length})</span>
              </button>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          id="qcm-course-file-input"
          type="file"
          accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.png,.jpg,.jpeg"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) {
              setInlineValidationError(null);
              onFileUpload(file);
            }
          }}
        />

        {isExtractingFile ? (
          <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs font-medium text-foreground">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
                Indexation des pages et structuration du cours…
              </span>
              <span className="font-mono-metric text-muted-foreground tabular-nums">
                {extractionPct}%
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full w-full origin-left bg-primary transition-transform duration-300"
                style={{ transform: `scaleX(${Math.max(0.06, extractionPct / 100)})` }}
              />
            </div>
          </div>
        ) : selectedCourse ? (
          <div className="rounded-xl border border-border/90 bg-card px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  {isRenaming ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        id="studio-composer-rename-course"
                        name="courseTitle"
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveRename();
                          if (e.key === "Escape") setIsRenaming(false);
                        }}
                        autoFocus
                        aria-label="Nouveau titre du cours"
                        className="h-8 flex-1 rounded-md border border-primary/50 bg-background px-2.5 text-sm text-foreground focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleSaveRename}
                        className="h-8 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground"
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsRenaming(false)}
                        aria-label="Annuler le renommage"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {selectedCourse.title}
                      </p>
                      <button
                        type="button"
                        aria-label="Renommer le cours"
                        onClick={() => {
                          setRenameDraft(selectedCourse.title);
                          setIsRenaming(true);
                        }}
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11.5px] text-muted-foreground tabular-nums">
                    <span>
                      {selectedCourse.domainProfile?.disciplineLabel ||
                        selectedCourse.subject ||
                        "Cours universitaire"}
                    </span>
                    <span>{selectedCourse.wordCount.toLocaleString("fr-FR")} mots</span>
                    {selectedCourseChapters.length > 1 && (
                      <span>{selectedCourseChapters.length} parties</span>
                    )}
                    {isBusySegmenting && (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        Découpage…
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowFolderPicker((v) => !v)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  title="Dossier de classement (UE / Matière)"
                  aria-label="Dossier de classement (UE / Matière)"
                >
                  <Folder className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="max-w-[120px] truncate">
                    {selectedFolderName || "Dossier"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>Changer</span>
                </button>
              </div>
            </div>

            {showFolderPicker && (
              <div className="mt-3 space-y-2.5 border-t border-border/80 pt-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Dossier de classement (UE / Matière)
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from(
                    new Map(
                      [selectedFolderName, ...availableFolders]
                        .map((f) => (f || "").trim())
                        .filter((f) => f.length >= 2)
                        .map((f) => [normalizeFolderKey(f), f])
                    ).values()
                  ).map((folder) => {
                    const active =
                      normalizeFolderKey(folder) === normalizeFolderKey(selectedFolderName);
                    return (
                      <button
                        key={folder}
                        type="button"
                        onClick={() => {
                          onSelectFolderName(folder);
                          setShowFolderPicker(false);
                        }}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span>{folder}</span>
                        {active && <Check className="h-3 w-3" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = folderDraft.trim();
                    if (clean.length >= 2) {
                      onCreateFolder(clean);
                      onSelectFolderName(clean);
                      setFolderDraft("");
                      setShowFolderPicker(false);
                    }
                  }}
                  className="flex items-center gap-2"
                >
                  <FolderPlus
                    className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    id="studio-composer-new-folder"
                    name="newFolder"
                    type="text"
                    value={folderDraft}
                    onChange={(e) => setFolderDraft(e.target.value)}
                    placeholder="Créer un dossier (UE / matière)…"
                    aria-label="Nom du nouveau dossier"
                    className="h-8 flex-1 rounded-md border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={folderDraft.trim().length < 2}
                    className="h-8 rounded-md bg-foreground px-3 text-xs font-medium text-background disabled:opacity-40"
                  >
                    Créer
                  </button>
                </form>
              </div>
            )}
          </div>
        ) : sourcePanel === "library" ? (
          <div className="space-y-2.5 rounded-xl border border-border bg-card p-3.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="studio-composer-biblio-search"
                name="biblioSearch"
                type="text"
                value={biblioSearch}
                onChange={(e) => setBiblioSearch(e.target.value)}
                placeholder="Rechercher un cours ou une discipline…"
                autoFocus
                aria-label="Rechercher un cours dans votre bibliothèque"
                className="h-9 w-full rounded-lg border border-border bg-background pl-8 pr-8 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
              {biblioSearch && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => setBiblioSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="max-h-64 divide-y divide-border/75 overflow-y-auto">
              {filteredLibrary.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Aucun cours trouvé pour « {biblioSearch} ».
                </p>
              ) : (
                filteredLibrary.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setInlineValidationError(null);
                      onSelectCourse(c.id);
                      setSourcePanel("upload");
                    }}
                    className="flex w-full items-center justify-between gap-3 px-2 py-2.5 text-left transition-colors hover:bg-secondary/40 focus-visible:bg-secondary/50 focus-visible:outline-none"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{c.title}</p>
                      <p className="text-[11.5px] text-muted-foreground tabular-nums">
                        {c.subject || "Cours universitaire"} ·{" "}
                        {c.wordCount.toLocaleString("fr-FR")} mots
                      </p>
                    </div>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label
              htmlFor="qcm-course-file-input"
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-9 text-center transition-colors ${
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card hover:border-foreground/35 hover:bg-secondary/25"
              }`}
            >
              <Upload className="mb-2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="text-sm font-medium text-foreground">
                Déposez un support de cours ou cliquez pour parcourir
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                PPTX, PDF, DOCX, texte ou scan
              </span>
            </label>

            {recentCourses.length > 0 && (
              <div className="divide-y divide-border/75 overflow-hidden rounded-xl border border-border bg-card">
                {recentCourses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setInlineValidationError(null);
                      onSelectCourse(c.id);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-secondary/35 focus-visible:bg-secondary/45 focus-visible:outline-none"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{c.title}</p>
                      <p className="text-[11.5px] text-muted-foreground tabular-nums">
                        {c.subject || "Cours universitaire"} ·{" "}
                        {c.wordCount.toLocaleString("fr-FR")} mots
                      </p>
                    </div>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {inlineValidationError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{inlineValidationError}</span>
          </div>
        )}
      </section>

      {/* 2. BASCULE 2 MODES STRICTS (ZÉRO NIVEAU CHOISISSABLE) */}
      <section aria-label="Mode de passation" className="space-y-4 border-t border-border/80 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="radiogroup"
            aria-label="Mode de révision"
            className="grid w-full grid-cols-2 rounded-xl border border-border bg-secondary/40 p-1 sm:inline-flex sm:w-auto"
          >
            <button
              type="button"
              role="radio"
              aria-checked={mode === "entrainement"}
              onClick={() => {
                onModeChange("entrainement");
                if (!TRAINING_VOLUMES.includes(questionCount as 5 | 7 | 10 | 15 | 20)) {
                  onQuestionCountChange(activeChapter?.recommendedInitialCount ?? 10);
                }
              }}
              className={`h-9 sm:h-8 rounded-lg px-3 sm:px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                mode === "entrainement"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className="sm:hidden">Par partie</span>
              <span className="hidden sm:inline">Entraînement par partie</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === "concours"}
              onClick={() => {
                onModeChange("concours");
                if (!CONCOURS_VOLUMES.includes(questionCount as 10 | 15 | 20 | 30)) {
                  onQuestionCountChange(20);
                }
              }}
              className={`h-9 sm:h-8 rounded-lg px-3 sm:px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                mode === "concours"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className="sm:hidden">Concours</span>
              <span className="hidden sm:inline">Concours (cours complet)</span>
            </button>
          </div>

          {mode === "entrainement" && onTraversalOrderChange && (
            <div
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-0.5 text-[11px]"
              role="radiogroup"
              aria-label="Ordre de parcours de la partie"
            >
              {(
                [
                  { id: "progressive", label: "Progressif" },
                  { id: "reverse", label: "Inversé" },
                  { id: "random", label: "Aléatoire" },
                ] as const
              ).map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  role="radio"
                  aria-checked={traversalOrder === ord.id}
                  onClick={() => onTraversalOrderChange(ord.id)}
                  className={`h-7 rounded-md px-2.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    traversalOrder === ord.id
                      ? "bg-secondary text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {ord.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Table tabulaire des parties thématiques + couverture réelle en direct */}
        {mode === "entrainement" && selectedCourse && selectedCourseChapters.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">
                Partie cible ({selectedCourseChapters.length})
              </span>
              {handleRecompute && (
                <button
                  type="button"
                  disabled={isBusySegmenting}
                  onClick={handleRecompute}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isBusySegmenting ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>Recalculer le découpage</span>
                </button>
              )}
            </div>

            <div
              role="radiogroup"
              aria-label="Choisir une partie du cours"
              className="max-h-72 divide-y divide-border/80 overflow-y-auto rounded-xl border border-border bg-card"
            >
              {selectedCourseChapters.map((ch) => {
                const isSelected = activeChapterIdx === ch.index;
                const rangeTag = formatRangeTag(ch);
                const tr = trackBySegmentId.get(ch.segmentId || ch.id) || null;
                const covPct = tr ? Math.round(Number(tr.active_coverage_pct || 0)) : 0;
                const cycleNum = tr?.active_cycle_number ?? 1;
                const completedCount = tr?.completed_cycles_count ?? 0;

                return (
                  <button
                    key={ch.segmentId || ch.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onChapterChange(ch.index)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-[background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                      isSelected
                        ? "bg-primary/5 shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.25)]"
                        : "hover:bg-secondary/35"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono-metric text-[11px] font-semibold tabular-nums transition-colors ${
                          isSelected
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {String(ch.index + 1).padStart(2, "0")}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-[13.5px] font-medium text-foreground">
                          {sanitizeChapterTitleDisplay(ch.title)}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2.5 text-[11px] text-muted-foreground tabular-nums">
                          {rangeTag && <span className="font-mono-metric">{rangeTag}</span>}
                          <span>{ch.wordCount.toLocaleString("fr-FR")} mots</span>
                          {tr ? (
                            <span className="font-mono-metric font-medium text-foreground/85">
                              C{cycleNum} · {covPct}%
                            </span>
                          ) : (
                            <span>Non entamée</span>
                          )}
                        </div>
                        {tr && (
                          <div
                            aria-hidden="true"
                            className="h-[2px] w-full max-w-[180px] overflow-hidden rounded-full bg-border/80"
                          >
                            <div
                              className={`h-full w-full origin-left transition-transform duration-300 ${
                                covPct >= 100
                                  ? "bg-emerald-600 dark:bg-emerald-400"
                                  : "bg-primary"
                              }`}
                              style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, covPct / 100))})` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {completedCount > 0 && (
                        <span className="inline-flex h-6 items-center gap-1 rounded-md border border-emerald-600/30 bg-emerald-500/10 px-2 font-mono-metric text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
                          />
                          <span>C{completedCount}</span>
                        </span>
                      )}
                      {isSelected && (
                        <Check className="h-4 w-4 text-primary" aria-hidden="true" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Volume */}
        <div className="flex flex-col justify-between gap-3 pt-1 sm:flex-row sm:items-center">
          <div>
            <span className="block text-xs font-semibold text-foreground">
              Volume de la session
            </span>
            <span className="text-[11.5px] text-muted-foreground">
              {mode === "entrainement"
                ? "Session 100 % inédite · prolongeable (+5 / +10) en cours de passation."
                : "Épreuve transversale sélective couvrant l'ensemble du support."}
            </span>
          </div>
          <div
            className="grid w-full gap-1 rounded-xl border border-border bg-secondary/40 p-1 sm:inline-flex sm:w-auto sm:items-center"
            style={{
              gridTemplateColumns: `repeat(${volumePresets.length}, minmax(0, 1fr))`,
            }}
          >
            {volumePresets.map((preset) => {
              const active = questionCount === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={active}
                  aria-label={`Générer exactement ${preset} QCM`}
                  onClick={() => onQuestionCountChange(preset)}
                  className={`min-h-[40px] sm:min-h-[34px] min-w-[44px] rounded-lg px-2.5 font-mono-metric text-xs font-semibold tabular-nums transition-[background-color,color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "bg-foreground text-background shadow-sm"
                      : "text-muted-foreground hover:bg-card/70 hover:text-foreground"
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        {/* Divulgation progressive : Formats & Calibrage Annale */}
        <div className="border-t border-border/80 pt-4">
          <button
            type="button"
            aria-expanded={showCustomize}
            onClick={() => setShowCustomize((v) => !v)}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Personnaliser ({customLabel})</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-150 ${
                showCustomize ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {showCustomize && (
            <div className="mt-4 space-y-4">
              <div
                className="inline-flex gap-1 rounded-lg border border-border bg-secondary/40 p-1"
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={customizeTab === "formats"}
                  onClick={() => setCustomizeTab("formats")}
                  className={`h-8 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    customizeTab === "formats"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Formats d&apos;examen
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={customizeTab === "annale"}
                  onClick={() => setCustomizeTab("annale")}
                  className={`h-8 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    customizeTab === "annale"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Calibrer sur une annale{annaleFiles.length > 0 ? ` (${annaleFiles.length})` : ""}
                </button>
              </div>

              {customizeTab === "formats" ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <p className="text-muted-foreground">
                      {selectedFormats.length === 0
                        ? "Répartition docimologique automatique (ou choisissez vos formats)."
                        : `${selectedFormats.length} format(s) imposé(s) pour cette session.`}
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          onUseAnnaleCalibrationChange(false);
                          onSelectedFormatsChange(QCM_FORMAT_CATALOG.map((f) => f.id));
                        }}
                        className="font-medium text-foreground underline underline-offset-4"
                      >
                        Tout activer (7)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUseAnnaleCalibrationChange(false);
                          onSelectedFormatsChange([]);
                        }}
                        className="font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
                      >
                        Mode automatique
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {QCM_FORMAT_CATALOG.map((fmt) => {
                      const active = selectedFormats.includes(fmt.id);
                      const label = fmt.id === "cas_clinique" ? caseFormatLabel : fmt.name;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleFormat(fmt.id)}
                          className={`flex min-h-[52px] items-start justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            active
                              ? "border-primary bg-primary/5"
                              : "border-border bg-card hover:bg-secondary/35"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground">{label}</p>
                            <p className="mt-0.5 text-[11.5px] text-muted-foreground">{fmt.rule}</p>
                          </div>
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border"
                            }`}
                          >
                            {active && <Check className="h-3 w-3" aria-hidden="true" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedFormats.includes("cas_clinique") && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                      <span className="font-medium text-foreground">{caseFormatLabel} :</span>
                      <button
                        type="button"
                        aria-pressed={clinicalCaseMode === "progressif"}
                        onClick={() => onClinicalCaseModeChange("progressif")}
                        className={`h-8 rounded-lg border px-3 font-medium transition-colors ${
                          clinicalCaseMode === "progressif"
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Dossier progressif (4–5 étapes)
                      </button>
                      <button
                        type="button"
                        aria-pressed={clinicalCaseMode === "isole"}
                        onClick={() => onClinicalCaseModeChange("isole")}
                        className={`h-8 rounded-lg border px-3 font-medium transition-colors ${
                          clinicalCaseMode === "isole"
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Cas isolés
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Importez 1 à 5 sujets d&apos;annales : le moteur reproduit la structure et la
                    subtilité du jury tout en s&apos;ancrant à 100 % sur votre cours.
                  </p>

                  <input
                    ref={annaleInputRef}
                    id="qcm-annale-upload"
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg"
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        onAnnaleFilesUpload(e.target.files);
                        e.target.value = "";
                      }
                    }}
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      htmlFor="qcm-annale-upload"
                      className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary/50 ${
                        isAnalyzingAnnales ? "pointer-events-none opacity-60" : ""
                      }`}
                    >
                      {isAnalyzingAnnales ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {isAnalyzingAnnales ? "Analyse du style…" : "Importer 1 à 5 annales"}
                      </span>
                    </label>

                    {annaleFiles.length > 0 && (
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                        <input
                          id="studio-composer-annale-calibration"
                          name="useAnnaleCalibration"
                          type="checkbox"
                          checked={useAnnaleCalibration}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            onUseAnnaleCalibrationChange(checked);
                            if (checked && selectedFormats.length > 0) {
                              onSelectedFormatsChange([]);
                            }
                          }}
                          className="h-4 w-4 rounded border-border accent-primary"
                        />
                        <span>Appliquer ce style</span>
                      </label>
                    )}
                  </div>

                  {annaleError && (
                    <div
                      role="alert"
                      className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
                    >
                      <span>{annaleError}</span>
                      <button
                        type="button"
                        onClick={onRetryAnnaleAnalysis}
                        className="shrink-0 font-semibold underline underline-offset-2"
                      >
                        Réessayer
                      </button>
                    </div>
                  )}

                  {annaleFiles.length > 0 && (
                    <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                      {annaleFiles.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <span className="truncate font-medium text-foreground">{f.name}</span>
                          <button
                            type="button"
                            aria-label={`Retirer l'annale ${f.name}`}
                            onClick={() => onRemoveAnnaleFile(f.id)}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {professorStyle && annaleFiles.length > 0 && (
                    <div className="space-y-1 rounded-lg bg-secondary/40 p-3 text-xs">
                      <p className="font-semibold text-foreground">
                        Signature du professeur extraite
                      </p>
                      {professorStyle.summaryLabel && (
                        <p className="text-muted-foreground">{professorStyle.summaryLabel}</p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {lastGenerationError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {lastGenerationError}
          </span>
          <button
            type="button"
            onClick={handleTriggerGenerate}
            className="text-xs font-semibold underline underline-offset-4"
          >
            Réessayer
          </button>
        </div>
      )}

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-20 -mx-4 flex flex-col gap-3 border-t border-border/80 bg-background/95 px-4 py-3 backdrop-blur-md sm:static sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:bg-transparent sm:px-0 sm:py-0 sm:pt-5 sm:backdrop-blur-none">
        <div className="min-w-0 text-xs text-muted-foreground">
          {selectedCourse ? (
            <p className="truncate tabular-nums">
              <span className="font-medium text-foreground">
                {mode === "concours"
                  ? "Concours · cours complet"
                  : activeChapter
                  ? `Partie ${String(activeChapter.index + 1).padStart(2, "0")} · ${sanitizeChapterTitleDisplay(activeChapter.title)}`
                  : selectedCourse.cleanRootName}
              </span>
              {mode === "entrainement" && (
                <span>
                  {" · "}
                  {traversalOrder === "reverse"
                    ? "Inversé"
                    : traversalOrder === "random"
                    ? "Aléatoire"
                    : "Progressif"}
                </span>
              )}
              {customLabel !== "Automatique" && <span> · {customLabel}</span>}
            </p>
          ) : (
            <p>Sélectionnez ou importez un support pour démarrer.</p>
          )}
        </div>

        <button
          type="button"
          disabled={isGenerating}
          aria-busy={isGenerating}
          onClick={handleTriggerGenerate}
          className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-[0_8px_20px_-8px_hsl(var(--primary)/0.55)] transition-[opacity,transform] duration-150 hover:opacity-95 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Génération en cours…</span>
            </>
          ) : (
            <>
              <span className="tabular-nums">Générer la série ({effectiveCount} QCM)</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
