// src/components/ObjectiveExamBatchUploader.tsx
import React, { useState, useRef, useEffect } from "react";
import {
  Upload,
  FileText,
  X,
  Sparkles,
  CheckCircle2,
  Loader2,
  FolderPlus,
  Trash2,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  COMPREHENSIVE_MEDICAL_SUBJECTS,
  detectSubjectFromCourse,
} from "@/lib/disciplineProfileEngine";
import { cleanUploadedFileTitle, estimateReadingMinutes } from "@/lib/studioLibraryHelpers";
import { cn } from "@/lib/utils";

export interface LibraryCourseMinimal {
  id: string;
  title: string;
  subject: string;
  wordCount: number;
  content: string;
}

export interface BatchExamSummaryModalProps {
  onGenerateComplete: (
    courseFile: File | null,
    examFiles: File[],
    options?: {
      libraryCourse?: LibraryCourseMinimal | null;
      customTitle?: string;
      customSubject?: string;
    }
  ) => Promise<void>;
  isGenerating: boolean;
  progressLabel?: string;
  defaultCourseFile?: File | null;
  initialLibraryCourse?: LibraryCourseMinimal | null;
  title?: string;
  onTitleChange?: (val: string) => void;
  subject?: string;
  onSubjectChange?: (val: string) => void;
  subjectFilters?: string[];
  libraryCourses?: LibraryCourseMinimal[];
}

export const ObjectiveExamBatchUploader: React.FC<BatchExamSummaryModalProps> = ({
  onGenerateComplete,
  isGenerating,
  progressLabel,
  defaultCourseFile = null,
  initialLibraryCourse = null,
  title = "",
  onTitleChange,
  subject = "Auto-détection selon le cours",
  onSubjectChange,
  subjectFilters = COMPREHENSIVE_MEDICAL_SUBJECTS,
  libraryCourses = [],
}) => {
  const [sourceMode, setSourceMode] = useState<"upload" | "library">(
    initialLibraryCourse && !defaultCourseFile ? "library" : "upload"
  );
  const [courseFile, setCourseFile] = useState<File | null>(defaultCourseFile);
  const [selectedLibCourse, setSelectedLibCourse] = useState<LibraryCourseMinimal | null>(
    initialLibraryCourse
  );
  const [libraryFilter, setLibraryFilter] = useState("");
  const [examFiles, setExamFiles] = useState<File[]>([]);
  const [isDraggingCourse, setIsDraggingCourse] = useState(false);
  const [isDraggingExams, setIsDraggingExams] = useState(false);
  const [isCustomSubjectMode, setIsCustomSubjectMode] = useState(false);

  const courseInputRef = useRef<HTMLInputElement>(null);
  const examsInputRef = useRef<HTMLInputElement>(null);

  // Synchronise si l'utilisateur bascule depuis Mode 1 avec un cours déjà choisi
  useEffect(() => {
    if (defaultCourseFile && !courseFile) {
      setCourseFile(defaultCourseFile);
      setSourceMode("upload");
    } else if (initialLibraryCourse && !selectedLibCourse && !courseFile) {
      setSelectedLibCourse(initialLibraryCourse);
      setSourceMode("library");
    }
  }, [defaultCourseFile, initialLibraryCourse, courseFile, selectedLibCourse]);

  const hasCourseReady = Boolean(courseFile) || Boolean(selectedLibCourse);

  const applyUploadedCourseFile = (f: File) => {
    setCourseFile(f);
    setSelectedLibCourse(null);
    const cleanedTitle = cleanUploadedFileTitle(f.name);
    onTitleChange?.(cleanedTitle);
    if (onSubjectChange) {
      const detected = detectSubjectFromCourse(cleanedTitle, "");
      setIsCustomSubjectMode(false);
      onSubjectChange(
        detected && detected !== "Médecine Clinique"
          ? detected
          : "Auto-détection selon le cours"
      );
    }
  };

  const handleCourseSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      applyUploadedCourseFile(file);
    }
  };

  const clearSelectedCourse = () => {
    setCourseFile(null);
    setSelectedLibCourse(null);
    if (courseInputRef.current) {
      courseInputRef.current.value = "";
    }
  };

  const handleBatchExamsSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const incomingFiles = Array.from(e.target.files);
      setExamFiles((prev) => {
        const existingNames = new Set(prev.map((f) => f.name));
        const uniqueNew = incomingFiles.filter((f) => !existingNames.has(f.name));
        return [...prev, ...uniqueNew];
      });
      e.target.value = "";
    }
  };

  const removeExamFile = (fileName: string) => {
    setExamFiles((prev) => prev.filter((f) => f.name !== fileName));
    if (examsInputRef.current) examsInputRef.current.value = "";
  };

  const clearAllExams = () => {
    setExamFiles([]);
    if (examsInputRef.current) examsInputRef.current.value = "";
  };

  const handleLaunchGeneration = () => {
    if (!hasCourseReady) return;
    onGenerateComplete(courseFile, examFiles, {
      libraryCourse: selectedLibCourse,
      customTitle: title,
      customSubject: subject,
    });
  };

  const filteredLibrary = libraryCourses.filter((c) => {
    const q = libraryFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      (c.subject || "").toLowerCase().includes(q)
    );
  });

  return (
    <section className="rounded-2xl border border-border/80 bg-card p-6 sm:p-7 space-y-6">
      {/* En-tête sobre */}
      <div className="space-y-1">
        <h2 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-foreground">
          Cours &amp; annales à croiser
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground">
          Associez votre polycopié et vos sujets d&apos;examens pour identifier les notions les plus évaluées, les pièges récurrents et la démarche clinique.
        </p>
      </div>

      {/* Intitulé & Matière */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="sm:col-span-2 space-y-1.5">
          <label
            htmlFor="mode2-summary-title"
            className="text-xs font-medium text-foreground block"
          >
            Intitulé de la synthèse
          </label>
          <Input
            id="mode2-summary-title"
            name="mode2SummaryTitle"
            value={title}
            onChange={(e) => onTitleChange?.(e.target.value)}
            placeholder="Ex : Hémoglobinopathies, drépanocytose et thalassémies"
            className="h-10 text-sm rounded-xl bg-background border-border"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="mode2-summary-subject"
              className="text-xs font-medium text-foreground"
            >
              Matière
            </label>
            {subject && subject !== "Auto-détection selon le cours" && (
              <button
                type="button"
                onClick={() => {
                  setIsCustomSubjectMode(false);
                  onSubjectChange?.("Auto-détection selon le cours");
                }}
                className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                Auto
              </button>
            )}
          </div>
          {isCustomSubjectMode ||
          (Boolean(subject) &&
            !subjectFilters.includes(subject) &&
            subject !== "Auto-détection selon le cours") ? (
            <div className="flex items-center gap-1.5">
              <Input
                id="mode2-summary-subject"
                name="mode2SummarySubject"
                value={subject === "Auto-détection selon le cours" ? "" : subject}
                onChange={(e) => onSubjectChange?.(e.target.value)}
                placeholder="Ex : Hématologie, Cardiologie…"
                className="h-10 text-sm rounded-xl bg-background"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsCustomSubjectMode(false);
                  onSubjectChange?.("Auto-détection selon le cours");
                }}
                className="h-10 rounded-xl text-xs shrink-0"
              >
                Liste
              </Button>
            </div>
          ) : (
            <select
              id="mode2-summary-subject"
              name="mode2SummarySubject"
              value={
                subjectFilters.includes(subject)
                  ? subject
                  : "Auto-détection selon le cours"
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val === "__CUSTOM__") {
                  setIsCustomSubjectMode(true);
                  onSubjectChange?.("");
                } else {
                  setIsCustomSubjectMode(false);
                  onSubjectChange?.(val);
                }
              }}
              className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:border-primary"
            >
              {subjectFilters
                .filter((s) => s !== "Tous")
                .map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              <option value="__CUSTOM__">+ Autre matière…</option>
            </select>
          )}
        </div>
      </div>

      {/* Double pôle Cours + Annales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Support de cours (la dropzone disparaît dès qu'un cours est sélectionné) */}
        <div className="rounded-2xl border border-border/80 bg-background/60 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Support de cours</h3>
                <p className="text-xs text-muted-foreground">
                  PDF, Word, PowerPoint ou cours enregistré
                </p>
              </div>

              {!hasCourseReady && libraryCourses.length > 0 && (
                <div className="inline-flex rounded-lg bg-muted p-0.5 border border-border/70">
                  <button
                    type="button"
                    onClick={() => setSourceMode("upload")}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                      sourceMode === "upload"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Fichier
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceMode("library")}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                      sourceMode === "library"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Mes cours ({libraryCourses.length})
                  </button>
                </div>
              )}
            </div>

            {hasCourseReady ? (
              /* Carte du cours sélectionné (substitution complète de la dropzone) */
              <div className="rounded-xl border border-primary/35 bg-card p-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {courseFile ? cleanUploadedFileTitle(courseFile.name) : selectedLibCourse?.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                      {courseFile
                        ? `${courseFile.name} · ${Math.max(1, Math.round(courseFile.size / 1024))} Ko`
                        : `${selectedLibCourse?.subject || "Cours"} · ${(
                            selectedLibCourse?.wordCount || 0
                          ).toLocaleString("fr-FR")} mots · ~${estimateReadingMinutes(
                            selectedLibCourse?.wordCount
                          )} min`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearSelectedCourse}
                  aria-label="Retirer ce cours"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : sourceMode === "upload" ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingCourse(true);
                }}
                onDragLeave={() => setIsDraggingCourse(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingCourse(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) applyUploadedCourseFile(f);
                }}
                onClick={() => courseInputRef.current?.click()}
                className={cn(
                  "group rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors space-y-2",
                  isDraggingCourse
                    ? "border-primary bg-primary/10"
                    : "border-border hover:border-primary/60 bg-card"
                )}
              >
                <input
                  id="mode2-course-file"
                  name="mode2CourseFile"
                  ref={courseInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.pptx,.ppt,.odt,.rtf"
                  className="hidden"
                  onChange={handleCourseSelect}
                />
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto transition-transform group-hover:scale-105">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="text-xs font-semibold text-foreground">
                  Cliquez ou glissez votre support de cours
                </div>
                <p className="text-[11px] text-muted-foreground">
                  PDF, Word (.docx/.doc), PowerPoint (.pptx) ou texte
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {libraryCourses.length > 4 && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={libraryFilter}
                      onChange={(e) => setLibraryFilter(e.target.value)}
                      placeholder="Filtrer vos cours…"
                      className="h-8 pl-8 text-xs rounded-lg bg-card"
                    />
                  </div>
                )}
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {filteredLibrary.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedLibCourse(c);
                        setCourseFile(null);
                        onTitleChange?.(c.title);
                        if (onSubjectChange) {
                          const hasExplicit =
                            Boolean(c.subject) &&
                            !/^(m[eé]decine|g[eé]n[eé]ral)/i.test(c.subject.trim());
                          const resolvedSubj = hasExplicit
                            ? c.subject
                            : detectSubjectFromCourse(c.title, c.subject || "");
                          setIsCustomSubjectMode(false);
                          onSubjectChange(
                            resolvedSubj && resolvedSubj !== "Médecine Clinique"
                              ? resolvedSubj
                              : "Auto-détection selon le cours"
                          );
                        }
                      }}
                      className="w-full text-left p-3 rounded-xl border border-border bg-card hover:border-primary/50 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-foreground truncate">{c.title}</p>
                      <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                        {c.subject} · {c.wordCount.toLocaleString("fr-FR")} mots
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Annales & Évaluations */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingExams(true);
          }}
          onDragLeave={() => setIsDraggingExams(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingExams(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              const incoming = Array.from(e.dataTransfer.files);
              setExamFiles((prev) => {
                const existingNames = new Set(prev.map((f) => f.name));
                return [...prev, ...incoming.filter((f) => !existingNames.has(f.name))];
              });
            }
          }}
          className="rounded-2xl border border-border/80 bg-background/60 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Annales &amp; sujets d&apos;examens
                </h3>
                <p className="text-xs text-muted-foreground">
                  Optionnel : ajoutez un ou plusieurs sujets à croiser
                </p>
              </div>
              {examFiles.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllExams}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Vider</span>
                </button>
              )}
            </div>

            <div
              onClick={() => examsInputRef.current?.click()}
              className={cn(
                "group rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors space-y-2",
                isDraggingExams
                  ? "border-primary bg-primary/10"
                  : "border-border hover:border-primary/60 bg-card"
              )}
            >
              <input
                id="mode2-exam-files"
                name="mode2ExamFiles"
                ref={examsInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt,.pptx,.odt,.rtf"
                multiple
                className="hidden"
                onChange={handleBatchExamsSelect}
              />
              <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto transition-transform group-hover:scale-105">
                <FolderPlus className="w-4 h-4" />
              </div>
              <div className="text-xs font-semibold text-foreground">
                Ajouter des annales (sélection multiple)
              </div>
              <p className="text-[11px] text-muted-foreground">
                PDF, Word (.docx/.doc) ou texte
              </p>
            </div>
          </div>

          {examFiles.length > 0 && (
            <div className="pt-3 border-t border-border/70 flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
              {examFiles.map((file) => (
                <span
                  key={file.name}
                  className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-card border border-border text-xs font-medium text-foreground"
                >
                  <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="truncate max-w-[165px]">{file.name}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeExamFile(file.name);
                    }}
                    aria-label={`Retirer ${file.name}`}
                    className="p-0.5 rounded text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bouton de lancement */}
      <div className="flex justify-end pt-1">
        <Button
          type="button"
          size="lg"
          disabled={!hasCourseReady || isGenerating}
          onClick={handleLaunchGeneration}
          className="w-full sm:w-auto rounded-xl h-11 px-6 font-semibold text-xs gap-2 bg-foreground text-background hover:bg-primary hover:text-primary-foreground active:scale-[0.98]"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{progressLabel || "Rédaction et analyse en cours…"}</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>
                Générer la synthèse &amp; l&apos;audit
                {examFiles.length > 0
                  ? ` (${examFiles.length} annale${examFiles.length > 1 ? "s" : ""})`
                  : ""}
              </span>
            </>
          )}
        </Button>
      </div>
    </section>
  );
};

export default ObjectiveExamBatchUploader;
