import React, { useMemo, useRef, useState } from "react";
import type { CourseChapterBlock, CourseSourceItem, QuestionArchetype } from "@/types/quiz";
import type { ProfessorStyleProfile } from "@/lib/dawiaQcmEngine";
import {
  normalizeFolderKey,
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
  GraduationCap,
  Loader2,
  Pencil,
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
  availableFolders: string[];
  selectedFolderName: string;
  onSelectFolderName: (folderName: string) => void;
  onCreateFolder: (folderName: string) => void;
  isExtractingFile: boolean;
  extractionPct: number;
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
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

const VOLUME_PRESETS = [10, 20, 30, 45] as const;

export const StudioComposer: React.FC<StudioComposerProps> = ({
  libraryCourses,
  selectedCourse,
  selectedCourseChapters,
  availableFolders,
  selectedFolderName,
  onSelectFolderName,
  onCreateFolder,
  isExtractingFile,
  extractionPct,
  mode,
  onModeChange,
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const annaleInputRef = useRef<HTMLInputElement | null>(null);
  const sourceSectionRef = useRef<HTMLElement | null>(null);
  const lastRegularCountRef = useRef<number>(questionCount === 45 ? 10 : questionCount);

  const [isDragging, setIsDragging] = useState(false);
  const [sourcePanel, setSourcePanel] = useState<"upload" | "library">("upload");
  const [biblioSearch, setBiblioSearch] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [isEditingFolder, setIsEditingFolder] = useState(false);
  const [folderDraft, setFolderDraft] = useState("");
  const [showCustomize, setShowCustomize] = useState(false);
  const [customizeTab, setCustomizeTab] = useState<"formats" | "annale">("formats");
  const [inlineValidationError, setInlineValidationError] = useState<string | null>(null);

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
  const effectiveTargetCount = resolveEffectiveQuestionTarget(
    mode,
    questionCount,
    activeChapter
  );

  const handleClearWithInputReset = () => {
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
      setInlineValidationError(
        "Importez un polycopié ou sélectionnez une leçon ci-dessus avant de générer."
      );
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

  const customSummaryLabel = useMemo(() => {
    if (useAnnaleCalibration && annaleFiles.length > 0) {
      return `Annale (${annaleFiles.length})`;
    }
    if (selectedFormats.length > 0) {
      return `${selectedFormats.length} format${selectedFormats.length > 1 ? "s" : ""}`;
    }
    return "Automatique";
  }, [useAnnaleCalibration, annaleFiles.length, selectedFormats.length]);

  return (
    <div className="mx-auto max-w-[760px] space-y-8 pb-28" data-qcm-surface="true">
      {/* Ouverture éditoriale sobre */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif text-[28px] font-semibold leading-tight tracking-tight text-foreground">
            Créer une série de QCM
          </h1>
          <p className="text-sm text-muted-foreground max-w-[60ch]">
            Choisissez une leçon, sélectionnez votre niveau d'exigence et lancez votre passation.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenManualTab}
          className="text-xs font-medium text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Rédiger mes propres QCM
        </button>
      </div>

      {/* Bandeau calme Révisions dues FSRS-6 */}
      {dueFsrsCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground tabular-nums">
                {dueFsrsCount} question{dueFsrsCount > 1 ? "s" : ""} à revoir aujourd'hui
              </p>
              <p className="text-xs text-muted-foreground">
                Vos erreurs et questions non terminées, planifiées par répétition espacée.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onStartFsrsReview}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <span>Réviser maintenant</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* SECTION 1 — SUPPORT DE COURS (substitution stricte Upload <-> Bibliothèque <-> Cours sélectionné) */}
      <section
        ref={sourceSectionRef}
        aria-labelledby="qcm-step-source"
        className="space-y-4 border-t border-border pt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="qcm-step-source" className="text-base font-semibold text-foreground">
              Support de cours
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {selectedCourse
                ? "Support chargé et découpé automatiquement par parties (sans la conclusion)."
                : sourcePanel === "library"
                ? "Sélectionnez une leçon déjà enregistrée dans votre bibliothèque."
                : "Importez un polycopié (PDF, Word, PowerPoint, texte ou scan) ou passez à votre bibliothèque."}
            </p>
          </div>

          {!selectedCourse && !isExtractingFile && libraryCourses.length > 0 && (
            <div
              role="tablist"
              aria-label="Mode de choix du support"
              className="inline-flex rounded-lg border border-border bg-secondary/50 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={sourcePanel === "upload"}
                onClick={() => setSourcePanel("upload")}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  sourcePanel === "upload"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Importer</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sourcePanel === "library"}
                onClick={() => setSourcePanel("library")}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  sourcePanel === "library"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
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

        {/* Machine à états stricte : extracting | selected | library | upload (jamais 2 zones empilées !) */}
        {isExtractingFile ? (
          <div
            role="progressbar"
            aria-valuenow={extractionPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-busy="true"
            aria-live="polite"
            className="space-y-3 rounded-xl border border-border bg-card p-5"
          >
            <div className="flex items-center justify-between text-sm font-medium text-foreground">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                Lecture et découpage du cours en parties…
              </span>
              <span className="font-mono-metric text-xs text-muted-foreground tabular-nums">
                {extractionPct}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full w-full origin-left bg-primary transition-transform duration-300 motion-reduce:transition-none"
                style={{ transform: `scaleX(${Math.max(0.06, extractionPct / 100)})` }}
              />
            </div>
          </div>
        ) : selectedCourse ? (
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                {isRenaming ? (
                  <div className="flex items-center gap-2">
                    <label htmlFor="qcm-rename-course" className="sr-only">
                      Nouveau titre du cours
                    </label>
                    <input
                      id="qcm-rename-course"
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveRename();
                        if (e.key === "Escape") setIsRenaming(false);
                      }}
                      autoFocus
                      className="h-9 flex-1 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
                    />
                    <button
                      type="button"
                      onClick={handleSaveRename}
                      className="min-h-[36px] rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Valider
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRenaming(false)}
                      aria-label="Annuler le renommage"
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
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
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                  <span>{selectedCourse.subject || "Médecine"}</span>
                  <span>{selectedCourse.wordCount.toLocaleString("fr-FR")} mots</span>
                  {selectedCourseChapters.length > 1 && (
                    <span>{selectedCourseChapters.length} parties détectées</span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearWithInputReset}
              aria-label="Retirer ce cours et en choisir un autre"
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 self-start rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:self-center"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Changer</span>
            </button>
          </div>
        ) : sourcePanel === "library" ? (
          /* VUE BIBLIOTHÈQUE EXCLUSIVE — remplace totalement la zone de téléversement ! */
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="relative">
              <label htmlFor="qcm-library-search" className="sr-only">
                Rechercher dans votre bibliothèque de cours
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                id="qcm-library-search"
                type="text"
                value={biblioSearch}
                onChange={(e) => setBiblioSearch(e.target.value)}
                placeholder="Filtrer par titre de leçon ou spécialité…"
                autoFocus
                className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
              {biblioSearch && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => setBiblioSearch("")}
                  className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {filteredLibrary.length === 0 ? (
              <div className="space-y-2 py-8 text-center">
                <p className="text-sm text-muted-foreground">
                  Aucune leçon ne correspond à « {biblioSearch} ».
                </p>
                <button
                  type="button"
                  onClick={() => setBiblioSearch("")}
                  className="text-xs font-medium text-primary underline underline-offset-4"
                >
                  Effacer le filtre
                </button>
              </div>
            ) : (
              <div className="max-h-72 divide-y divide-border overflow-y-auto pr-1">
                {filteredLibrary.map((c) => {
                  const chapCount = c.chapters?.length || 1;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setInlineValidationError(null);
                        onSelectCourse(c.id);
                        setSourcePanel("upload");
                      }}
                      className="flex min-h-[52px] w-full items-center justify-between gap-3 px-2.5 py-2.5 text-left transition-colors hover:bg-secondary/50 focus-visible:bg-secondary/60 focus-visible:outline-none"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {c.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                          <span>{c.subject || "Médecine"}</span>
                          <span>{c.wordCount.toLocaleString("fr-FR")} mots</span>
                          {chapCount > 1 && <span>{chapCount} parties</span>}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-primary">
                        Sélectionner
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* VUE TÉLÉVERSEMENT EXCLUSIVE (disparaît dès qu'on clique Bibliothèque ou qu'on choisit un cours) */
          <div className="space-y-4">
            <label
              htmlFor="qcm-course-file-input"
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition-colors focus-within:ring-2 focus-within:ring-ring ${
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-border bg-card hover:border-foreground/40 hover:bg-secondary/30"
              }`}
            >
              <Upload className="mb-2.5 h-5 w-5 text-foreground" aria-hidden="true" />
              <span className="text-sm font-medium text-foreground">
                Glissez-déposez un cours ici ou cliquez pour importer
              </span>
              <span className="mt-1 text-xs text-muted-foreground">
                PDF, Word (.docx), PowerPoint (.pptx), image scannée ou texte
              </span>
            </label>

            {recentCourses.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">
                    Accès rapide aux leçons récentes
                  </p>
                  {libraryCourses.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setSourcePanel("library")}
                      className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Tout parcourir ({libraryCourses.length})
                    </button>
                  )}
                </div>
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                  {recentCourses.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setInlineValidationError(null);
                        onSelectCourse(c.id);
                      }}
                      className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-secondary/40 focus-visible:bg-secondary/50 focus-visible:outline-none"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{c.title}</p>
                        <div className="flex items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                          <span>{c.subject || "Médecine"}</span>
                          <span>{c.wordCount.toLocaleString("fr-FR")} mots</span>
                        </div>
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {inlineValidationError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{inlineValidationError}</span>
          </div>
        )}
      </section>

      {/* SECTION 1B — DOSSIER DE CLASSEMENT (UE / MATIÈRE) AVANT LE NIVEAU D'EXIGENCE */}
      <section aria-labelledby="qcm-step-folder" className="space-y-3.5 border-t border-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="qcm-step-folder" className="text-base font-semibold text-foreground">
              Dossier de classement (UE / Matière)
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Rangez automatiquement cette série dans un dossier existant de « Mes séries » ou créez-en un nouveau.
            </p>
          </div>

          {!isEditingFolder && (
            <div className="flex items-center gap-1.5">
              {selectedFolderName && (
                <button
                  type="button"
                  onClick={() => {
                    setFolderDraft(selectedFolderName);
                    setIsEditingFolder(true);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  <span>Modifier</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setFolderDraft("");
                  setIsEditingFolder(true);
                }}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Nouveau dossier</span>
              </button>
            </div>
          )}
        </div>

        {/* Éditeur / Créateur inline de dossier */}
        {isEditingFolder && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = folderDraft.trim();
              if (clean.length >= 2) {
                onCreateFolder(clean);
                onSelectFolderName(clean);
                setIsEditingFolder(false);
              }
            }}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-card p-3"
          >
            <Folder className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <input
              type="text"
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              placeholder="Ex. Hématologie, UE 4 Cardiologie, Semestre 2…"
              autoFocus
              aria-label="Nom du dossier de classement"
              className="h-9 min-w-[200px] flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
            <button
              type="submit"
              disabled={folderDraft.trim().length < 2}
              className="min-h-[36px] rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-45"
            >
              Enregistrer
            </button>
            <button
              type="button"
              onClick={() => setIsEditingFolder(false)}
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground"
              aria-label="Annuler"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        )}

        {/* Bibliothèque d'accès rapide aux dossiers existants */}
        <div
          role="radiogroup"
          aria-label="Choisir un dossier existant"
          className="flex flex-wrap items-center gap-2"
        >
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
                role="radio"
                aria-checked={active}
                onClick={() => onSelectFolderName(folder)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "border-primary bg-primary/10 text-primary font-semibold"
                    : "border-border bg-card text-foreground/80 hover:border-foreground/30 hover:text-foreground"
                }`}
              >
                <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{folder}</span>
                {active && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 2 — MODE, PARTIE DE LA LEÇON & VOLUME */}
      <section aria-labelledby="qcm-step-mode" className="space-y-5 border-t border-border pt-6">
        <div>
          <h2 id="qcm-step-mode" className="text-base font-semibold text-foreground">
            Niveau d'exigence et format de session
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Entraînement découpé par parties de leçon, ou évaluation complète façon concours.
          </p>
        </div>

        {/* Sélecteur 3 modes unifiés */}
        <div
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
          role="radiogroup"
          aria-label="Mode de révision"
        >
          <button
            type="button"
            role="radio"
            aria-checked={mode === "entrainement"}
            onClick={() => {
              if (mode === "faculte") {
                onQuestionCountChange(lastRegularCountRef.current || 10);
              }
              onModeChange("entrainement");
            }}
            className={`min-h-[88px] rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              mode === "entrainement"
                ? "border-primary bg-primary/5"
                : "border-border bg-card hover:bg-secondary/35"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground">Entraînement</span>
              {mode === "entrainement" && (
                <Check className="h-4 w-4 text-primary" aria-hidden="true" />
              )}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Partie par partie (sans conclusion), indices socratiques et correction immédiate.
            </p>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={mode === "concours"}
            onClick={() => {
              if (mode === "faculte") {
                onQuestionCountChange(lastRegularCountRef.current || 20);
              }
              onModeChange("concours");
            }}
            className={`min-h-[88px] rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              mode === "concours"
                ? "border-primary bg-primary/5"
                : "border-border bg-card hover:bg-secondary/35"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground">Niveau Concours</span>
              {mode === "concours" && (
                <Check className="h-4 w-4 text-primary" aria-hidden="true" />
              )}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Leçon complète, cas cliniques sélectifs, pièges d'internat et zéro indice.
            </p>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={mode === "faculte"}
            onClick={() => {
              if (mode !== "faculte") {
                lastRegularCountRef.current = questionCount;
              }
              onModeChange("faculte");
              onQuestionCountChange(45);
            }}
            className={`min-h-[88px] rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              mode === "faculte"
                ? "border-primary bg-primary/5"
                : "border-border bg-card hover:bg-secondary/35"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                Épreuve Faculté
              </span>
              {mode === "faculte" && (
                <Check className="h-4 w-4 text-primary" aria-hidden="true" />
              )}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Épreuve Faculté (45 QCM / 60 min) chronométrée avec bilan final sur 20.
            </p>
          </button>
        </div>

        {/* Sélecteur de partie (Entraînement uniquement, 100 % isolé par défaut) */}
        {mode === "entrainement" && selectedCourse && selectedCourseChapters.length > 1 && (
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
              <label htmlFor="qcm-chapter-select" className="text-xs font-semibold text-foreground">
                Partie de la leçon (isolée)
              </label>
              {activeChapter && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  Jusqu'à {activeChapter.maxQuestions} questions uniques sur cette partie
                </span>
              )}
            </div>
            <select
              id="qcm-chapter-select"
              value={activeChapterIdx}
              onChange={(e) => onChapterChange(Number(e.target.value))}
              className="h-11 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
            >
              {selectedCourseChapters.map((ch) => (
                <option key={ch.id} value={ch.index}>
                  Partie {ch.index + 1}/{selectedCourseChapters.length} · {sanitizeChapterTitleDisplay(ch.title)} ({ch.wordCount} mots)
                </option>
              ))}
            </select>

            {activeChapterIdx > 0 && (
              <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={includeCrossChapterReview}
                  onChange={(e) => onToggleCrossChapterReview(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-primary"
                />
                <span>Ajouter 1 à 2 rappels de la partie précédente (optionnel)</span>
              </label>
            )}
          </div>
        )}

        {/* Volume */}
        <div className="flex flex-col justify-between gap-3 pt-1 sm:flex-row sm:items-center">
          <div>
            <span className="block text-xs font-semibold text-foreground">
              Nombre de questions
            </span>
            {mode === "entrainement" && activeChapter && questionCount > effectiveTargetCount && (
              <span className="text-xs text-muted-foreground tabular-nums">
                Ajusté à {effectiveTargetCount} QCM pour cette partie afin d'éviter les doublons.
              </span>
            )}
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary/40 p-1">
            {VOLUME_PRESETS.map((preset) => {
              const active = (mode === "faculte" ? 45 : questionCount) === preset;
              const disabled = mode === "faculte" && preset !== 45;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={disabled}
                  title={
                    disabled
                      ? "L'Épreuve Faculté est calibrée à 45 QCM / 60 min."
                      : `${preset} questions`
                  }
                  aria-pressed={active}
                  onClick={() => {
                    lastRegularCountRef.current = preset;
                    onQuestionCountChange(preset);
                  }}
                  className={`min-h-[36px] min-w-[48px] rounded-md px-3 font-mono-metric text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </div>

        {/* Divulgation progressive : Formats d'examen ou Calibrage sur annale */}
        <div className="border-t border-border pt-4">
          <button
            type="button"
            aria-expanded={showCustomize}
            onClick={() => setShowCustomize((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Personnaliser ({customSummaryLabel})</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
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
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    customizeTab === "formats"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Formats d'examen
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={customizeTab === "annale"}
                  onClick={() => setCustomizeTab("annale")}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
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
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      {selectedFormats.length === 0
                        ? "Répartition équilibrée automatique (sélectionnez un ou plusieurs formats pour imposer votre choix)."
                        : `${selectedFormats.length} format(s) sélectionné(s) pour cette série.`}
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          onUseAnnaleCalibrationChange(false);
                          onSelectedFormatsChange(QCM_FORMAT_CATALOG.map((f) => f.id));
                        }}
                        className="text-xs font-medium text-foreground underline underline-offset-4"
                      >
                        Tout activer (7)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUseAnnaleCalibrationChange(false);
                          onSelectedFormatsChange([]);
                        }}
                        className="text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
                      >
                        Mode automatique
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {QCM_FORMAT_CATALOG.map((fmt) => {
                      const active = selectedFormats.includes(fmt.id);
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleFormat(fmt.id)}
                          className={`flex min-h-[54px] items-start justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            active
                              ? "border-primary bg-primary/5"
                              : "border-border bg-card hover:bg-secondary/35"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground">{fmt.name}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">{fmt.rule}</p>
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
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs font-medium text-foreground">
                        Structure des cas cliniques :
                      </span>
                      <button
                        type="button"
                        aria-pressed={clinicalCaseMode === "progressif"}
                        onClick={() => onClinicalCaseModeChange("progressif")}
                        className={`min-h-[34px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                          clinicalCaseMode === "progressif"
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Dossier progressif (4–5 étapes liées)
                      </button>
                      <button
                        type="button"
                        aria-pressed={clinicalCaseMode === "isole"}
                        onClick={() => onClinicalCaseModeChange("isole")}
                        className={`min-h-[34px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                          clinicalCaseMode === "isole"
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Cas cliniques isolés
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Importez 1 à 5 sujets d'annales du professeur : l'IA extrait ses formulations et pièges réels tout en gardant 100 % du contenu issu de votre leçon.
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
                      className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary/50 ${
                        isAnalyzingAnnales ? "pointer-events-none opacity-60" : ""
                      }`}
                    >
                      {isAnalyzingAnnales ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {isAnalyzingAnnales
                          ? "Analyse du style en cours…"
                          : "Importer 1 à 5 sujets d'annales"}
                      </span>
                    </label>

                    {annaleFiles.length > 0 && (
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                        <input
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
                        <span>Appliquer ce style à la génération</span>
                      </label>
                    )}
                  </div>

                  {annaleError && (
                    <div
                      role="alert"
                      className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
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
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {professorStyle && annaleFiles.length > 0 && (
                    <div className="rounded-lg bg-secondary/45 p-3 text-xs space-y-1">
                      <p className="font-semibold text-foreground">
                        Signature du professeur extraite
                      </p>
                      {professorStyle.summaryLabel && (
                        <p className="text-muted-foreground">{professorStyle.summaryLabel}</p>
                      )}
                      {professorStyle.fewShotStructuralExamples &&
                        professorStyle.fewShotStructuralExamples.length > 0 && (
                          <p className="text-muted-foreground">
                            {professorStyle.fewShotStructuralExamples.length} modèles d'items réels injectés comme guide de forme.
                          </p>
                        )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Erreur de génération inline + Action primaire unique (terracotta unifié) */}
      {lastGenerationError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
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

      <div className="flex items-center justify-end border-t border-border pt-6">
        <button
          type="button"
          disabled={isGenerating}
          aria-busy={isGenerating}
          onClick={handleTriggerGenerate}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Génération en cours…</span>
            </>
          ) : (
            <>
              <span>
                {mode === "faculte"
                  ? "Lancer l'Épreuve Faculté (45 QCM)"
                  : `Générer la série (${effectiveTargetCount} QCM)`}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
