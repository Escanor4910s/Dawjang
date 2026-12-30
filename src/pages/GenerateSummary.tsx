// src/pages/GenerateSummary.tsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  FileUp,
  FolderOpen,
  Loader2,
  Plus,
  Search,
  Target,
  Trash2,
  Wand2,
  ShieldCheck,
  Eye,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFileReader } from "@/hooks/useFileReader";
import { cn } from "@/lib/utils";
import { cleanUploadedFileTitle, estimateReadingMinutes } from "@/lib/studioLibraryHelpers";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { cleanMedicalSourceText } from "@/lib/summaryDocConverter";
import {
  filterOutTombstoned,
  callGeminiAcademicEngine,
  unTombstoneEntity,
} from "@/lib/syncEngine";
import { DOCTRINE_LABELS } from "@/config/doctrineConfig";
import { extractObjectivesFromCourseText } from "@/lib/summaryEngine";
import { getSavedCourses, type StoredCourse } from "@/pages/Library";
import { recordStudyAction } from "@/hooks/useGamification";
import { notify } from "@/lib/notificationHub";
import {
  createCooperativePauseGate,
  generationTracker,
} from "@/contexts/GenerationTrackerContext";
import { repairMedicalFormulasInText } from "@/lib/remnoteStructuredEngine";
import type { EditorSummaryItem } from "@/components/synthesis/EditorView";
import { ObjectiveExamBatchUploader } from "@/components/ObjectiveExamBatchUploader";
import {
  SUBJECT_FILTERS,
  detectSubjectFromCourse,
} from "@/lib/disciplineProfileEngine";
import { getLocalSummaries, saveLocalSummaries } from "@/lib/summaryStorage";
import { compileSummaryStrict } from "@/lib/summaryCompilerClient";
import { ensureCloudCourseAndConvert } from "@/lib/pdf/courseUploadPipeline";
import { isCourseUuid, normalizeCourseTitleKey } from "@/lib/pdf/courseSourceRef";

export type PureSynthesisMode =
  | "objectives_verbatim"
  | "drive_objective_strategy";
type SourceTabMode = "upload" | "library" | "paste";

/**
 * Extrait le texte brut de la diapositive « OBJECTIFS » du professeur pour affichage et vérification verbatim
 */
function extractRawObjectivesSlideSnippet(text: string): string | null {
  if (!text) return null;
  if (/---\s*Diapositive\s*\d+\s*---/i.test(text)) {
    const slides = text.split(/(?=---\s*Diapositive\s*\d+\s*---)/i);
    for (let i = 0; i < Math.min(slides.length, 12); i++) {
      const s = slides[i];
      const headerZone = s.split(/\r?\n/).slice(0, 5).join(" ");
      if (/\bobjectifs?\b/i.test(headerZone) || /capable\s+de\b/i.test(headerZone)) {
        let combined = s.trim();
        if (i + 1 < slides.length && /\bobjectifs?\b/i.test(slides[i + 1].split(/\r?\n/).slice(0, 3).join(" "))) {
          combined += "\n\n" + slides[i + 1].trim();
        }
        return combined;
      }
    }
  }
  const match = text.match(
    /(?:^|\n)\s*(objectifs?\s*(?:pédagogiques?|du\s*cours|de\s*la\s*leçon|spécifiques?)?\s*[:\n][\s\S]{20,1200}?)(?=(?:\n\s*(?:PLAN|SOMMAIRE|CHAPITRE|INTRODUCTION|I\s*[.\-)\s]+)\b|$))/i
  );
  return match ? match[1].trim() : null;
}

export default function GenerateSummary() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { readFile } = useFileReader();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hydratedFromUrlRef = useRef<string | null>(null);

  // Mode de synthèse (2 modes purs)
  const [selectedMode, setSelectedMode] = useState<PureSynthesisMode>("objectives_verbatim");

  // Onglet de source & état 3 phases (idle / extracting / selected)
  const [sourceTab, setSourceTab] = useState<SourceTabMode>("upload");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isExtractingFile, setIsExtractingFile] = useState(false);
  const [extractProgressPct, setExtractProgressPct] = useState(0);

  // Bibliothèque de cours synchronisée
  const [libraryCourses, setLibraryCourses] = useState<StoredCourse[]>(getSavedCourses);
  const [librarySearchQuery, setLibrarySearchQuery] = useState("");
  const [selectedLibraryCourseId, setSelectedLibraryCourseId] = useState<string | null>(null);

  // Données du cours
  const [newTitle, setNewTitle] = useState("");
  const [newSubject, setNewSubject] = useState("Auto-détection selon le cours");
  const [isCustomSubjectMode, setIsCustomSubjectMode] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedCourseFile, setUploadedCourseFile] = useState<File | null>(null);
  const [uploadedRawText, setUploadedRawText] = useState("");
  const generationLockRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Objectifs du cours (Mode 1 : Fidèle aux objectifs du cours)
  const [objectivesList, setObjectivesList] = useState<string[]>([]);
  const [rawObjectivesSlideSnippet, setRawObjectivesSlideSnippet] = useState<string | null>(null);
  const [showRawSlidePreview, setShowRawSlidePreview] = useState(false);
  const [newObjectiveDraft, setNewObjectiveDraft] = useState("");
  const [hadExplicitObjectivesInCourse, setHadExplicitObjectivesInCourse] = useState<boolean | null>(
    null
  );
  const [isProposingObjectives, setIsProposingObjectives] = useState(false);

  // Progression de génération détaillée
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string>("");
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [totalStepsCount, setTotalStepsCount] = useState<number>(1);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => setElapsedSeconds((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [isGenerating]);

  // Synchronisation avec la Bibliothèque (Local + Supabase, priorité aux PDF convertis `ready`)
  const fetchLibraryCourses = useCallback(async () => {
    const localList = getSavedCourses();
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (authData?.user) {
        const { data } = await untypedTable("courses")
          .select(
            "id, title, content, file_name, created_at, viewer_pdf_path, conversion_status, original_file_path"
          )
          .eq("user_id", authData.user.id)
          .order("created_at", { ascending: false })
          .limit(80);

        if (Array.isArray(data) && data.length > 0) {
          const rows = (
            data as Array<{
              id: string;
              title?: string | null;
              content?: string | null;
              created_at?: string | null;
              viewer_pdf_path?: string | null;
              conversion_status?: string | null;
              original_file_path?: string | null;
            }>
          ).slice();
          const rankRow = (r: (typeof rows)[number]) => {
            if (r.conversion_status === "ready" && r.viewer_pdf_path) return 3;
            if (r.original_file_path) return 2;
            return 1;
          };
          rows.sort((a, b) => rankRow(b) - rankRow(a));

          const mergedMap = new Map<string, StoredCourse>();
          const seenTitles = new Set<string>();
          rows.forEach((row) => {
            if (!row.content || row.content.trim().length < 20) return;
            const titleKey = normalizeCourseTitleKey(row.title);
            if (titleKey && seenTitles.has(titleKey)) return;
            if (titleKey) seenTitles.add(titleKey);
            const detected = detectSubjectFromCourse(row.title || "", row.content);
            const subj =
              detected && detected !== "Médecine Clinique" ? detected : "Médecine";
            mergedMap.set(row.id, {
              id: row.id,
              code: subj.substring(0, 8).toUpperCase(),
              title: row.title || "Cours sans titre",
              subject: subj,
              updatedAt: row.created_at
                ? new Date(row.created_at).toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : "Récent",
              wordCount: row.content.trim().split(/\s+/).filter(Boolean).length,
              content: row.content,
            });
          });
          localList.forEach((c) => {
            const titleKey = normalizeCourseTitleKey(c.title);
            if (!mergedMap.has(c.id) && (!titleKey || !seenTitles.has(titleKey))) {
              mergedMap.set(c.id, c);
              if (titleKey) seenTitles.add(titleKey);
            }
          });
          setLibraryCourses(filterOutTombstoned("course", Array.from(mergedMap.values())));
          return;
        }
      }
    } catch {
      // ignore
    }
    setLibraryCourses(localList);
  }, []);

  useEffect(() => {
    fetchLibraryCourses();
  }, [fetchLibraryCourses]);

  // Analyse locale instantanée des objectifs dès qu'un texte de cours change (ZÉRO appel IA caché à l'upload)
  const scanCourseForObjectives = useCallback((rawText: string) => {
    if (!rawText || rawText.trim().length < 30) {
      setHadExplicitObjectivesInCourse(null);
      setRawObjectivesSlideSnippet(null);
      return;
    }
    const snippet = extractRawObjectivesSlideSnippet(rawText);
    setRawObjectivesSlideSnippet(snippet);

    const detected = extractObjectivesFromCourseText(rawText);
    if (detected.length > 0) {
      setObjectivesList(detected);
      setHadExplicitObjectivesInCourse(true);
    } else {
      setObjectivesList([]);
      setHadExplicitObjectivesInCourse(false);
    }
  }, []);

  // Prise en charge de ?source=library ou ?courseId=... ou raccourci localStorage (1 seule hydratation par clé URL)
  useEffect(() => {
    const sourceParam = searchParams.get("source");
    const courseIdParam = searchParams.get("courseId");
    const modeParam = searchParams.get("mode");
    const urlHydrationKey = `${sourceParam || ""}|${courseIdParam || ""}|${modeParam || ""}`;

    if (modeParam === "drive_objective_strategy" || modeParam === "objectives_verbatim") {
      setSelectedMode(modeParam);
    }
    if (sourceParam === "library") {
      setSourceTab("library");
    }

    if (hydratedFromUrlRef.current === urlHydrationKey) {
      return;
    }

    try {
      const rawShortcut = localStorage.getItem("hippocampus_active_course_shortcut");
      if (rawShortcut) {
        const shortcutCourse = JSON.parse(rawShortcut) as StoredCourse;
        if (shortcutCourse && shortcutCourse.content) {
          hydratedFromUrlRef.current = urlHydrationKey;
          const cleaned = repairMedicalFormulasInText(
            cleanMedicalSourceText(shortcutCourse.content)
          );
          const explicitSubj =
            shortcutCourse.subject &&
            !/^(auto|m[eé]decine|discipline|g[eé]n[eé]ral)/i.test(
              shortcutCourse.subject.trim()
            )
              ? shortcutCourse.subject.trim()
              : "Auto-détection selon le cours";
          setNewTitle(shortcutCourse.title || "Synthèse de cours");
          setIsCustomSubjectMode(false);
          setNewSubject(explicitSubj);
          setUploadedRawText(cleaned);
          setUploadedFileName(shortcutCourse.title);
          setSelectedLibraryCourseId(shortcutCourse.id);
          setSourceTab("library");
          scanCourseForObjectives(cleaned);
          localStorage.removeItem("hippocampus_active_course_shortcut");
          return;
        }
      }
    } catch {
      // ignore
    }

    if (courseIdParam && libraryCourses.length > 0) {
      const found = libraryCourses.find((c) => c.id === courseIdParam);
      if (found) {
        hydratedFromUrlRef.current = urlHydrationKey;
        const cleaned = repairMedicalFormulasInText(cleanMedicalSourceText(found.content));
        const explicitSubj =
          found.subject &&
          !/^(auto|m[eé]decine|discipline|g[eé]n[eé]ral)/i.test(found.subject.trim())
            ? found.subject.trim()
            : "Auto-détection selon le cours";
        setNewTitle(found.title);
        setIsCustomSubjectMode(false);
        setNewSubject(explicitSubj);
        setUploadedRawText(cleaned);
        setUploadedFileName(found.title);
        setSelectedLibraryCourseId(found.id);
        setSourceTab("library");
        scanCourseForObjectives(cleaned);
      }
    } else if (!courseIdParam) {
      hydratedFromUrlRef.current = urlHydrationKey;
    }
  }, [searchParams, libraryCourses, scanCourseForObjectives]);

  const sourceWordCount = useMemo(() => {
    if (!uploadedRawText.trim()) return 0;
    return uploadedRawText.trim().split(/\s+/).filter(Boolean).length;
  }, [uploadedRawText]);

  const selectedLibraryCourseObj = useMemo(
    () => libraryCourses.find((c) => c.id === selectedLibraryCourseId) || null,
    [libraryCourses, selectedLibraryCourseId]
  );

  const hasSelectedSource = Boolean(
    uploadedFileName && (uploadedRawText.trim().length > 0 || uploadedCourseFile)
  );

  const handleClearSelectedCourse = () => {
    setUploadedCourseFile(null);
    setSelectedLibraryCourseId(null);
    setUploadedFileName(null);
    setUploadedRawText("");
    setNewTitle("");
    setNewSubject("Auto-détection selon le cours");
    setIsCustomSubjectMode(false);
    setObjectivesList([]);
    setRawObjectivesSlideSnippet(null);
    setHadExplicitObjectivesInCourse(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const filteredLibraryCourses = useMemo(() => {
    const q = (librarySearchQuery || "").trim().toLowerCase();
    if (!q) return libraryCourses;
    return libraryCourses.filter(
      (c) =>
        (c.title || "").toLowerCase().includes(q) ||
        (c.subject || "").toLowerCase().includes(q) ||
        (c.content || "").toLowerCase().includes(q)
    );
  }, [libraryCourses, librarySearchQuery]);

  // Lecture d'un fichier uploadé avec état d'extraction et substitution complète de la dropzone
  const processSelectedFile = async (file: File) => {
    const cleanedTitle = cleanUploadedFileTitle(file.name);
    setIsExtractingFile(true);
    setExtractProgressPct(12);
    setUploadedCourseFile(file);
    setSelectedLibraryCourseId(null);
    setUploadedFileName(file.name);
    setNewTitle(cleanedTitle);
    setObjectivesList([]);
    setRawObjectivesSlideSnippet(null);
    setHadExplicitObjectivesInCourse(null);

    try {
      const result = await readFile(file, {
        mode: "courses",
        onProgress: (p) => {
          if (typeof p.pct === "number") {
            setExtractProgressPct(Math.max(15, Math.min(96, p.pct)));
          }
        },
      });
      if (result.success && result.content) {
        const cleaned = repairMedicalFormulasInText(cleanMedicalSourceText(result.content));
        setUploadedRawText(cleaned);

        const detectedSubject = detectSubjectFromCourse(cleanedTitle, cleaned);
        setIsCustomSubjectMode(false);
        setNewSubject(
          detectedSubject && detectedSubject !== "Médecine Clinique"
            ? detectedSubject
            : "Auto-détection selon le cours"
        );

        scanCourseForObjectives(cleaned);
        const detected = extractObjectivesFromCourseText(cleaned);
        const wc = cleaned.split(/\s+/).filter(Boolean).length;

        notify.success(
          `Cours prêt : ${cleanedTitle}`,
          `${wc.toLocaleString("fr-FR")} mots${
            detected.length > 0 ? ` · ${detected.length} objectifs détectés` : ""
          }.`,
          { category: "study" }
        );
      } else {
        handleClearSelectedCourse();
        notify.error(
          "Lecture impossible",
          result.error || "Impossible d'extraire le texte de ce document."
        );
      }
    } finally {
      setIsExtractingFile(false);
      setExtractProgressPct(0);
    }
  };

  const handleSelectLibraryCourse = (course: StoredCourse) => {
    setSelectedLibraryCourseId(course.id);
    setUploadedCourseFile(null);
    setNewTitle(course.title);
    const cleaned = repairMedicalFormulasInText(cleanMedicalSourceText(course.content));
    const explicitSubj =
      course.subject &&
      !/^(auto|m[eé]decine|discipline|g[eé]n[eé]ral)/i.test(course.subject.trim())
        ? course.subject.trim()
        : "Auto-détection selon le cours";
    setIsCustomSubjectMode(false);
    setNewSubject(explicitSubj);
    setUploadedRawText(cleaned);
    setUploadedFileName(course.title);
    scanCourseForObjectives(cleaned);

    notify.success(
      `Cours prêt : ${course.title}`,
      `${course.subject || "Auto-détection"} · ${course.wordCount.toLocaleString("fr-FR")} mots.`,
      { category: "study" }
    );
  };

  // Extraction ou Proposition automatique des objectifs du cours par l'IA
  const handleProposeObjectivesWithAI = async () => {
    if (!uploadedRawText || uploadedRawText.trim().length < 30) {
      notify.error(
        "Aucun cours chargé",
        "Importez un fichier, choisissez un cours ou collez votre texte."
      );
      return;
    }

    setIsProposingObjectives(true);
    try {
      const snippet = extractRawObjectivesSlideSnippet(uploadedRawText);
      const systemPrompt = snippet
        ? `Tu es un Professeur Agrégé de Faculté de Médecine.
Une diapositive « OBJECTIFS » a été détectée dans le cours.
Lis cette diapositive et extrais MOT POUR MOT, dans l'ordre exact, TOUS les objectifs pédagogiques qui y figurent (sans en oublier ni en fusionner aucun).
Réponds UNIQUEMENT par un tableau JSON de chaînes de caractères :
["Objectif 1...", "Objectif 2...", ...]`
        : `Tu es un Professeur Agrégé de Faculté de Médecine.
Analyse l'intégralité du cours fourni (du début à la toute fin) et formule entre 5 et 7 objectifs pédagogiques officiels qui couvrent 100 % des sections du cours dans l'ordre chronologique.
Réponds UNIQUEMENT par un tableau JSON de chaînes de caractères :
["Objectif 1...", "Objectif 2...", ...]`;

      const userPrompt = snippet
        ? `Diapositive Objectifs du cours « ${newTitle || "Cours médical"} » :\n${snippet}\n\nDébut du cours :\n${uploadedRawText.slice(0, 6000)}\n\nRetourne uniquement le tableau JSON contenant tous les objectifs exacts.`
        : `Titre du cours : ${newTitle || "Cours médical"}\nTexte du cours :\n${uploadedRawText.slice(0, 26000)}\n\nRetourne uniquement le tableau JSON des objectifs pédagogiques couvrant tout le cours.`;

      const raw = await callGeminiAcademicEngine(systemPrompt, userPrompt, 0.1);

      let proposed: string[] = [];
      if (raw) {
        try {
          const cleanedJson = raw.replace(/```json|```/gi, "").trim();
          const firstB = cleanedJson.indexOf("[");
          const lastB = cleanedJson.lastIndexOf("]");
          const targetJson =
            firstB !== -1 && lastB > firstB
              ? cleanedJson.slice(firstB, lastB + 1)
              : cleanedJson;
          const parsed = JSON.parse(targetJson);
          if (Array.isArray(parsed)) {
            proposed = parsed
              .map((item) =>
                String(item)
                  .replace(/^(?:Objectif\s*\d+\s*[:.\-)]|\d+\s*[.\-):]|[•\-*])\s*/i, "")
                  .trim()
              )
              .filter((s) => s.length > 5);
          }
        } catch {
          proposed = raw
            .split("\n")
            .map((l) => l.replace(/^[-•*\d.)\s"]+|[",]+$/g, "").trim())
            .filter((l) => l.length > 8);
        }
      }

      if (proposed.length === 0) {
        notify.warning(
          "Aucun objectif explicite détecté",
          "Ajoutez vos objectifs manuellement ou laissez la liste vide : le compilateur extraira automatiquement le plan du cours."
        );
        return;
      }

      setObjectivesList(proposed);
      notify.success(
        `${proposed.length} objectifs extraits`,
        "Chaque objectif sera compilé rigoureusement par le moteur universel.",
        { category: "study" }
      );
    } finally {
      setIsProposingObjectives(false);
    }
  };

  const handleAddObjective = () => {
    const trimmed = newObjectiveDraft.trim();
    if (!trimmed) return;
    setObjectivesList((prev) => [...prev, trimmed]);
    setNewObjectiveDraft("");
  };

  const handleUpdateObjective = (index: number, value: string) => {
    setObjectivesList((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const handleRemoveObjective = (index: number) => {
    setObjectivesList((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Générateur dédié appelé directement depuis ObjectiveExamBatchUploader (Mode 2 : Cours + Annales)
  // Branchement souverain unique sur `compileSummaryStrict` (rem-v2-universal) — Fail Loudly, zéro fallback silencieux.
  const handleGenerateFromBatchUploader = async (
    courseFile: File | null,
    examFiles: File[],
    options?: {
      libraryCourse?: { id: string; title: string; subject: string; wordCount: number; content: string } | null;
      customTitle?: string;
      customSubject?: string;
    }
  ) => {
    const libCourse = options?.libraryCourse || null;
    if (courseFile) {
      setUploadedCourseFile(courseFile);
      setSelectedLibraryCourseId(null);
      setUploadedFileName(courseFile.name);
    } else if (libCourse) {
      setUploadedCourseFile(null);
      setSelectedLibraryCourseId(libCourse.id);
      setUploadedFileName(libCourse.title);
    }

    const rawSubjectHint = (options?.customSubject ?? newSubject ?? "").trim();
    const isExplicitChoice =
      Boolean(rawSubjectHint) &&
      !/^(auto|m[eé]decine|discipline|g[eé]n[eé]ral)/i.test(rawSubjectHint);

    const requestedTitle =
      (options?.customTitle || "").trim() ||
      (courseFile ? cleanUploadedFileTitle(courseFile.name) : "") ||
      libCourse?.title ||
      newTitle.trim() ||
      "Synthèse Universitaire";
    setNewTitle(requestedTitle);

    if (generationLockRef.current) {
      notify.info("Une génération est déjà en cours.");
      return;
    }
    generationLockRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const pauseGate = createCooperativePauseGate(controller.signal);

    setIsGenerating(true);
    setCurrentStepIndex(1);
    setTotalStepsCount(3);
    setProgressLabel("Lecture intégrale du support de cours…");
    const argonJobId = `summary-argon-${Date.now()}`;
    generationTracker.startJob({
      id: argonJobId,
      kind: "summary",
      title: requestedTitle,
      stepLabel: "Lecture intégrale du support de cours…",
      pct: 10,
      targetRoute: "/summaries",
      onPause: examFiles.length > 0 ? pauseGate.pause : undefined,
      onResume: examFiles.length > 0 ? pauseGate.resume : undefined,
      onCancel: () => {
        pauseGate.resume();
        controller.abort();
      },
      onRetry: () => {
        void handleGenerateFromBatchUploader(courseFile, examFiles, options);
      },
    });

    try {
      let courseText = "";
      const isPdfUpload = Boolean(
        courseFile &&
          (courseFile.type === "application/pdf" ||
            courseFile.name.toLowerCase().endsWith(".pdf"))
      );

      if (courseFile) {
        const courseRes = await readFile(courseFile);
        if (courseRes.success && courseRes.content) {
          courseText = repairMedicalFormulasInText(
            cleanMedicalSourceText(courseRes.content)
          );
        } else if (!isPdfUpload) {
          throw new Error(
            courseRes.error || "Impossible de lire le fichier de cours."
          );
        }
      } else if (libCourse?.content) {
        courseText = repairMedicalFormulasInText(
          cleanMedicalSourceText(libCourse.content)
        );
      } else if (uploadedRawText.trim()) {
        courseText = repairMedicalFormulasInText(
          cleanMedicalSourceText(uploadedRawText)
        );
      } else {
        throw new Error(
          "Veuillez sélectionner un fichier de cours ou un cours de votre bibliothèque."
        );
      }

      if (courseText) {
        setUploadedRawText(courseText);
      }

      const extractedFromCurrentCourse = courseText
        ? extractObjectivesFromCourseText(courseText)
        : [];
      setObjectivesList(extractedFromCurrentCourse);
      setHadExplicitObjectivesInCourse(
        extractedFromCurrentCourse.length > 0 ? true : false
      );
      setRawObjectivesSlideSnippet(
        courseText ? extractRawObjectivesSlideSnippet(courseText) : null
      );

      const parsedExams: Array<{ fileName: string; content: string }> = [];
      for (let i = 0; i < examFiles.length; i++) {
        await pauseGate.waitIfPaused();
        if (controller.signal.aborted) break;
        const ef = examFiles[i];
        const ocrLabel = `Lecture de l'annale (${i + 1}/${examFiles.length}) : ${ef.name}…`;
        setProgressLabel(ocrLabel);
        generationTracker.updateJob(argonJobId, {
          pct: Math.min(
            28,
            12 + Math.round(((i + 1) / Math.max(1, examFiles.length)) * 16)
          ),
          stepLabel: ocrLabel,
        });
        const res = await readFile(ef);
        if (res.success && res.content) {
          parsedExams.push({
            fileName: ef.name,
            content: res.content,
          });
        }
      }

      if (controller.signal.aborted) {
        generationTracker.dismissJob(argonJobId);
        return;
      }

      const compiled = await compileSummaryStrict({
        mode: "drive_objective_strategy",
        courseTitle: requestedTitle,
        forcedDiscipline: isExplicitChoice ? rawSubjectHint : undefined,
        courseId: libCourse?.id,
        courseFile,
        courseText: courseText || undefined,
        predefinedObjectives:
          extractedFromCurrentCourse.length > 0
            ? extractedFromCurrentCourse
            : undefined,
        examFiles: parsedExams,
        signal: controller.signal,
        onProgress: (step, total, label) => {
          if (controller.signal.aborted) return;
          setCurrentStepIndex(step);
          setTotalStepsCount(total);
          setProgressLabel(label);
          generationTracker.updateJob(argonJobId, {
            pct: Math.min(95, Math.round(28 + (step / Math.max(1, total)) * 66)),
            stepLabel: label,
          });
        },
      });

      if (controller.signal.aborted) {
        generationTracker.dismissJob(argonJobId);
        return;
      }

      const finalTitle = compiled.document.courseTitle || requestedTitle;
      const finalSubject = isExplicitChoice
        ? rawSubjectHint
        : compiled.document.discipline;
      const finalMarkdown = compiled.markdown;
      const plain = finalMarkdown
        .replace(/^@SYNTHESE_META_.*$/gm, " ")
        .replace(/[#*`>|]/g, " ");
      const wc = Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);
      const doctrineLabel = DOCTRINE_LABELS.drive_objective_strategy;

      setIsCustomSubjectMode(false);
      setNewSubject(finalSubject);

      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      let resolvedSummaryCourseId: string | undefined = isCourseUuid(libCourse?.id)
        ? libCourse.id
        : undefined;
      if (!resolvedSummaryCourseId && courseFile) {
        const archivedId = await ensureCloudCourseAndConvert({
          title: finalTitle,
          content: courseText || finalMarkdown,
          file: courseFile,
        });
        if (archivedId) resolvedSummaryCourseId = archivedId;
      }
      let insertedRow: { id?: string } | null = null;

      if (userId) {
        try {
          const { data: dbRow } = await untypedTable("summaries")
            .insert({
              user_id: userId,
              title: finalTitle,
              content: finalMarkdown,
              summary_type: "drive_objective_strategy",
              ...(resolvedSummaryCourseId ? { course_id: resolvedSummaryCourseId } : {}),
              metadata: {
                schemaVersion: "rem-v3-dual",
                archetype: compiled.document.archetype,
                subject: finalSubject,
                doctrine: "drive_objective_strategy",
                doctrineLabel,
                ...(resolvedSummaryCourseId ? { courseId: resolvedSummaryCourseId } : {}),
                remDocument: compiled.document,
                auditedExamsCount: parsedExams.length,
                auditedExamNames: parsedExams.map((e) => e.fileName),
                generatedAt: new Date().toISOString(),
              },
            })
            .select()
            .single();
          insertedRow = dbRow;
        } catch {
          // Sauvegarde locale garantie
        }
      }

      const createdItem: EditorSummaryItem = {
        id: insertedRow?.id || `sum-${Date.now()}`,
        title: finalTitle,
        subject: finalSubject,
        updatedAt: "Aujourd'hui",
        wordCount: wc,
        doctrineLabel,
        htmlContent: finalMarkdown,
        courseId: resolvedSummaryCourseId ?? libCourse?.id,
        remDocument: compiled.document,
      };

      unTombstoneEntity("summary", createdItem.id, createdItem.title);

      try {
        sessionStorage.setItem(
          `dawjang_active_summary_${createdItem.id}`,
          JSON.stringify(createdItem)
        );
        localStorage.setItem(
          "dawjang_last_generated_summary",
          JSON.stringify(createdItem)
        );
      } catch {
        // ignore
      }

      const existing = getLocalSummaries();
      const updated = [
        createdItem,
        ...existing.filter((s) => s.id !== createdItem.id),
      ];
      saveLocalSummaries(updated);

      recordStudyAction({
        type: "summary_created",
        label: `Synthèse « ${finalTitle} »`,
      });

      generationTracker.completeJob(argonJobId, {
        title: finalTitle,
        stepLabel: `Synthèse prête (${wc.toLocaleString("fr-FR")} mots)`,
        targetRoute: `/summary/${createdItem.id}`,
      });

      notify.aiReady(
        "Synthèse & audit prêts",
        `« ${finalTitle} » (${wc.toLocaleString("fr-FR")} mots · ${compiled.document.objectives.length} objectif${compiled.document.objectives.length > 1 ? "s" : ""}) est enregistré.`,
        { label: "Ouvrir", to: `/summary/${createdItem.id}` }
      );

      if (
        typeof window !== "undefined" &&
        /\/(summaries\/new|generate-summary)/i.test(window.location.pathname)
      ) {
        navigate(`/summary/${createdItem.id}`);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        generationTracker.dismissJob(argonJobId);
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : "Impossible de compiler la synthèse (aucun faux résumé n'a été sauvegardé).";
      generationTracker.failJob(argonJobId, msg);
      notify.error("Compilation impossible", msg);
    } finally {
      generationLockRef.current = false;
      abortControllerRef.current = null;
      setIsGenerating(false);
      setProgressLabel("");
    }
  };

  // Lancement souverain unique (Mode 1 : Fidèle aux objectifs) via `compileSummaryStrict` (rem-v2-universal)
  // Politique absolue : Fail Loudly, zéro cascade legacy, zéro fallback déterministe.
  const handleGenerateSummary = async () => {
    if (generationLockRef.current) {
      notify.info("Une génération est déjà en cours.");
      return;
    }

    const rawCourse = cleanMedicalSourceText(uploadedRawText.trim());
    const activeCourseFile = sourceTab === "upload" ? uploadedCourseFile : null;
    const activeCourseId =
      sourceTab === "library" && selectedLibraryCourseId
        ? selectedLibraryCourseId
        : undefined;

    if (!activeCourseFile && !activeCourseId && rawCourse.length < 40) {
      notify.error(
        "Support de cours manquant",
        "Importez un fichier (PDF, DOCX, PPTX), sélectionnez un cours enregistré ou collez votre texte."
      );
      return;
    }

    generationLockRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const requestedTitle = newTitle.trim() || "Synthèse Universitaire";
    const trimmedHint = newSubject.trim();
    const isExplicitHint =
      Boolean(trimmedHint) &&
      !/^(auto|m[eé]decine|discipline|g[eé]n[eé]ral)/i.test(trimmedHint);

    const initialSummaryLabel =
      "Compilation Rem universelle par objectifs (contrôle qualité anti-hallucination)…";

    setIsGenerating(true);
    setCurrentStepIndex(1);
    setTotalStepsCount(3);
    setProgressLabel(initialSummaryLabel);

    const summaryJobId = `summary-${Date.now()}`;
    generationTracker.startJob({
      id: summaryJobId,
      kind: "summary",
      title: requestedTitle,
      stepLabel: initialSummaryLabel,
      pct: 12,
      targetRoute: "/summaries",
      onCancel: () => {
        controller.abort();
      },
      onRetry: () => {
        void handleGenerateSummary();
      },
    });

    const reportSummaryProgress = (step: number, total: number, label: string) => {
      if (controller.signal.aborted) return;
      setCurrentStepIndex(step);
      setTotalStepsCount(total);
      setProgressLabel(label);
      generationTracker.updateJob(summaryJobId, {
        pct: Math.min(
          95,
          Math.max(12, Math.round(((step - 0.15) / Math.max(1, total)) * 92))
        ),
        stepLabel: label,
      });
    };

    try {
      const compiled = await compileSummaryStrict({
        mode: selectedMode,
        courseTitle: newTitle.trim() || undefined,
        forcedDiscipline: isExplicitHint ? trimmedHint : undefined,
        courseId: activeCourseId,
        courseFile: activeCourseFile,
        courseText: rawCourse.length > 0 ? rawCourse : undefined,
        predefinedObjectives:
          objectivesList.length > 0 ? objectivesList : undefined,
        signal: controller.signal,
        onProgress: reportSummaryProgress,
      });

      if (controller.signal.aborted) {
        generationTracker.dismissJob(summaryJobId);
        return;
      }

      const finalTitle = compiled.document.courseTitle || requestedTitle;
      const finalSubject = isExplicitHint
        ? trimmedHint
        : compiled.document.discipline;
      const finalMarkdown = compiled.markdown;
      const plain = finalMarkdown
        .replace(/^@SYNTHESE_META_.*$/gm, " ")
        .replace(/[#*`>|]/g, " ");
      const wc = Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);
      const doctrineLabel =
        selectedMode === "objectives_verbatim"
          ? DOCTRINE_LABELS.objectives_verbatim
          : DOCTRINE_LABELS.drive_objective_strategy;

      if (!isExplicitHint && finalSubject !== newSubject) {
        setNewSubject(finalSubject);
      }

      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      let resolvedSummaryCourseId: string | undefined = isCourseUuid(activeCourseId)
        ? activeCourseId
        : undefined;
      if (!resolvedSummaryCourseId && activeCourseFile) {
        const archivedId = await ensureCloudCourseAndConvert({
          title: finalTitle,
          content: rawCourse || finalMarkdown,
          file: activeCourseFile,
        });
        if (archivedId) resolvedSummaryCourseId = archivedId;
      }
      let insertedRow: { id?: string } | null = null;

      if (userId) {
        try {
          const { data: dbRow } = await untypedTable("summaries")
            .insert({
              user_id: userId,
              title: finalTitle,
              content: finalMarkdown,
              summary_type: selectedMode,
              ...(resolvedSummaryCourseId ? { course_id: resolvedSummaryCourseId } : {}),
              metadata: {
                schemaVersion: "rem-v3-dual",
                archetype: compiled.document.archetype,
                subject: finalSubject,
                doctrine: selectedMode,
                doctrineLabel,
                ...(resolvedSummaryCourseId ? { courseId: resolvedSummaryCourseId } : {}),
                objectives: compiled.document.objectives.map(
                  (o) => o.verbatimTitle
                ),
                remDocument: compiled.document,
                generatedAt: new Date().toISOString(),
              },
            })
            .select()
            .single();
          insertedRow = dbRow;
        } catch {
          // Sauvegarde locale garantie
        }
      }

      const createdItem: EditorSummaryItem = {
        id: insertedRow?.id || `sum-${Date.now()}`,
        title: finalTitle,
        subject: finalSubject,
        updatedAt: "Aujourd'hui",
        wordCount: wc,
        doctrineLabel,
        htmlContent: finalMarkdown,
        courseId: resolvedSummaryCourseId ?? activeCourseId,
        remDocument: compiled.document,
      };

      unTombstoneEntity("summary", createdItem.id, createdItem.title);

      try {
        sessionStorage.setItem(
          `dawjang_active_summary_${createdItem.id}`,
          JSON.stringify(createdItem)
        );
        localStorage.setItem(
          "dawjang_last_generated_summary",
          JSON.stringify(createdItem)
        );
      } catch {
        // ignore
      }

      const existing = getLocalSummaries();
      const updated = [
        createdItem,
        ...existing.filter((s) => s.id !== createdItem.id),
      ];
      saveLocalSummaries(updated);

      recordStudyAction({
        type: "summary_created",
        label: `Synthèse « ${finalTitle} »`,
      });

      const objCount = compiled.document.objectives.length;
      const part2Skipped = compiled.meta.part2Status === "skipped_upstream_error";
      notify.aiReady(
        "Synthèse prête",
        part2Skipped
          ? `« ${finalTitle} » (${objCount} objectif${
              objCount > 1 ? "s" : ""
            }) enregistrée. La partie « Au-delà des diapositives » a été ignorée suite à une saturation passagère.`
          : `« ${finalTitle} » (${wc.toLocaleString("fr-FR")} mots · ${objCount} objectif${
              objCount > 1 ? "s" : ""
            }) est enregistrée.`,
        { label: "Ouvrir la synthèse", to: `/summary/${createdItem.id}` }
      );

      generationTracker.completeJob(summaryJobId, {
        title: finalTitle,
        stepLabel: `Synthèse prête (${wc.toLocaleString("fr-FR")} mots)`,
        targetRoute: `/summary/${createdItem.id}`,
      });

      if (
        typeof window !== "undefined" &&
        /\/(summaries\/new|generate-summary)/i.test(window.location.pathname)
      ) {
        navigate(`/summary/${createdItem.id}`);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        generationTracker.dismissJob(summaryJobId);
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : "Impossible de compiler la synthèse (aucun faux résumé n'a été sauvegardé).";
      generationTracker.failJob(summaryJobId, msg);
      notify.error("Compilation impossible", msg);
    } finally {
      generationLockRef.current = false;
      abortControllerRef.current = null;
      setIsGenerating(false);
      setProgressLabel("");
    }
  };

  const progressPercentage = useMemo(() => {
    if (!isGenerating || totalStepsCount <= 0) return 0;
    return Math.min(98, Math.round(((currentStepIndex - 0.25) / totalStepsCount) * 100));
  }, [isGenerating, currentStepIndex, totalStepsCount]);

  return (
    <div className="min-h-full w-full">
      <div className="mx-auto w-full max-w-[920px] px-4 sm:px-6 lg:px-8 py-7 sm:py-9 pb-24 space-y-6">
        {/* EN-TÊTE SOBRE */}
        <header className="space-y-4 pb-6 border-b border-border/70">
          <button
            type="button"
            onClick={() => navigate("/summaries")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retour aux résumés</span>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-foreground leading-tight">
                Nouvelle synthèse
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {selectedMode === "objectives_verbatim"
                  ? "Extrait la diapositive d'objectifs du cours et rédige chaque point avec rigueur."
                  : "Croise votre polycopié avec vos annales pour dégager fréquence de sortie, pièges et démarche clinique."}
              </p>
            </div>

            {/* SÉLECTEUR SEGMENTÉ ÉPURÉ (2 MODES PURS, ZÉRO CARTE MASSIVE) */}
            <div
              role="tablist"
              aria-label="Approche de synthèse"
              className="grid w-full grid-cols-2 items-center rounded-xl border border-border/80 bg-muted/60 p-1 sm:inline-flex sm:w-auto"
            >
              {[
                {
                  id: "objectives_verbatim" as PureSynthesisMode,
                  title: "Fidèle aux objectifs",
                  icon: Target,
                },
                {
                  id: "drive_objective_strategy" as PureSynthesisMode,
                  title: "Audit d'annales",
                  icon: ShieldCheck,
                },
              ].map((modeTab) => {
                const MIcon = modeTab.icon;
                const active = selectedMode === modeTab.id;
                return (
                  <button
                    key={modeTab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedMode(modeTab.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap",
                      active
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <MIcon
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        active ? "text-primary" : "text-muted-foreground"
                      )}
                    />
                    <span>{modeTab.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* MODE 2 : COURS + ANNALES */}
        {selectedMode === "drive_objective_strategy" ? (
          <ObjectiveExamBatchUploader
            defaultCourseFile={uploadedCourseFile}
            initialLibraryCourse={selectedLibraryCourseObj}
            isGenerating={isGenerating}
            progressLabel={progressLabel}
            onGenerateComplete={handleGenerateFromBatchUploader}
            title={newTitle}
            onTitleChange={setNewTitle}
            subject={newSubject}
            onSubjectChange={setNewSubject}
            subjectFilters={SUBJECT_FILTERS}
            libraryCourses={libraryCourses}
          />
        ) : (
          <>
            {/* MODE 1 : SOURCE DU COURS (MACHINE À ÉTATS 3 PHASES) */}
            <section className="rounded-2xl border border-border/80 bg-card p-6 sm:p-7 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-semibold tracking-tight text-foreground">
                    Support de cours
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Importez un document, choisissez un cours enregistré ou collez un extrait.
                  </p>
                </div>

                {!hasSelectedSource && !isExtractingFile && (
                  <div className="inline-flex items-center rounded-xl bg-muted/70 p-1 border border-border/70 self-start sm:self-auto">
                    {[
                      { id: "upload" as const, label: "Fichier", icon: FileUp },
                      {
                        id: "library" as const,
                        label: `Mes cours (${libraryCourses.length})`,
                        icon: FolderOpen,
                      },
                      { id: "paste" as const, label: "Texte", icon: ClipboardPaste },
                    ].map((tab) => {
                      const Icon = tab.icon;
                      const active = sourceTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSourceTab(tab.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                            active
                              ? "bg-card text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Phase 2 : Extraction en cours */}
              {isExtractingFile ? (
                <div className="rounded-xl border border-border bg-background/70 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 font-medium text-foreground">
                      <Loader2 className="h-4 w-4 text-primary animate-spin" />
                      <span>Extraction du document « {uploadedFileName} »…</span>
                    </div>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {extractProgressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-300"
                      style={{ width: `${Math.max(10, extractProgressPct)}%` }}
                    />
                  </div>
                </div>
              ) : hasSelectedSource && sourceTab !== "paste" ? (
                /* Phase 3 : Cours prêt (substitution complète de la dropzone) */
                <div className="rounded-xl border border-primary/35 bg-primary/[0.03] p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {newTitle || uploadedFileName}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                        {sourceWordCount.toLocaleString("fr-FR")} mots · ~
                        {estimateReadingMinutes(sourceWordCount)} min
                        {objectivesList.length > 0
                          ? ` · ${objectivesList.length} objectif${
                              objectivesList.length > 1 ? "s" : ""
                            }`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClearSelectedCourse}
                    className="h-8 gap-1.5 rounded-lg text-xs shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Changer</span>
                  </Button>
                </div>
              ) : (
                /* Phase 1 : Sélection de source */
                <>
                  {sourceTab === "upload" && (
                    <label
                      htmlFor="summary-source-file"
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(true);
                      }}
                      onDragLeave={() => setIsDraggingFile(false)}
                      onDrop={async (e) => {
                        e.preventDefault();
                        setIsDraggingFile(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) await processSelectedFile(file);
                      }}
                      className={cn(
                        "group cursor-pointer flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors",
                        isDraggingFile
                          ? "border-primary bg-primary/[0.06]"
                          : "border-border bg-background/50 hover:border-primary/60"
                      )}
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary mb-2.5 transition-transform group-hover:scale-105">
                        <FileUp className="h-5 w-5" />
                      </div>
                      <span className="text-sm font-semibold text-foreground">
                        Glissez un polycopié ici ou cliquez pour parcourir
                      </span>
                      <span className="text-xs text-muted-foreground mt-1">
                        PDF, DOCX, PPTX, PPT, TXT · Détection automatique des objectifs
                      </span>
                      <input
                        id="summary-source-file"
                        name="summarySourceFile"
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.docx,.doc,.pptx,.ppt,.txt,.md"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) await processSelectedFile(f);
                        }}
                        className="hidden"
                      />
                    </label>
                  )}

                  {sourceTab === "library" && (
                    <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                          <Input
                            value={librarySearchQuery}
                            onChange={(e) => setLibrarySearchQuery(e.target.value)}
                            placeholder="Rechercher parmi vos cours…"
                            className="pl-9 h-9 text-xs bg-card rounded-xl"
                          />
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                          {filteredLibraryCourses.length} cours
                        </span>
                      </div>

                      {filteredLibraryCourses.length === 0 ? (
                        <div className="py-6 text-center text-xs text-muted-foreground">
                          Aucun cours disponible. Importez un fichier dans l&apos;onglet « Fichier ».
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                          {filteredLibraryCourses.map((course) => (
                            <button
                              key={course.id}
                              type="button"
                              onClick={() => handleSelectLibraryCourse(course)}
                              className="text-left p-3.5 rounded-xl border border-border bg-card hover:border-primary/50 transition-colors cursor-pointer"
                            >
                              <p className="text-xs font-semibold text-foreground truncate">
                                {course.title}
                              </p>
                              <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                                {course.subject} · {course.wordCount.toLocaleString("fr-FR")} mots
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {sourceTab === "paste" && (
                    <textarea
                      id="summary-paste-text"
                      name="summaryPasteText"
                      aria-label="Texte du cours à synthétiser"
                      rows={6}
                      value={uploadedRawText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setUploadedRawText(val);
                        setUploadedFileName(val.trim() ? "Texte collé" : null);
                        scanCourseForObjectives(val);
                      }}
                      placeholder="Collez ici votre cours, polycopié ou prise de notes…"
                      className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary leading-relaxed"
                    />
                  )}
                </>
              )}

              {/* Intitulé & Matière */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <div className="sm:col-span-2 space-y-1.5">
                  <label
                    htmlFor="summary-title-input"
                    className="text-xs font-medium text-foreground block"
                  >
                    Intitulé de la synthèse
                  </label>
                  <Input
                    id="summary-title-input"
                    name="summaryTitle"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ex : Anémies, diagnostic et prise en charge"
                    className="h-10 text-sm rounded-xl bg-background"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="summary-subject-field"
                      className="text-xs font-medium text-foreground"
                    >
                      Matière
                    </label>
                    {newSubject !== "Auto-détection selon le cours" && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomSubjectMode(false);
                          const reDetected =
                            uploadedRawText.trim() || newTitle.trim()
                              ? detectSubjectFromCourse(newTitle, uploadedRawText)
                              : "";
                          setNewSubject(
                            reDetected && reDetected !== "Médecine Clinique"
                              ? reDetected
                              : "Auto-détection selon le cours"
                          );
                        }}
                        className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                  {isCustomSubjectMode ||
                  (Boolean(newSubject) &&
                    !SUBJECT_FILTERS.includes(newSubject) &&
                    newSubject !== "Auto-détection selon le cours") ? (
                    <div className="flex items-center gap-1.5">
                      <Input
                        id="summary-subject-field"
                        name="summarySubject"
                        value={newSubject === "Auto-détection selon le cours" ? "" : newSubject}
                        onChange={(e) => setNewSubject(e.target.value)}
                        placeholder="Ex : Traumatologie, Hématologie…"
                        className="h-10 text-sm rounded-xl bg-background"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setIsCustomSubjectMode(false);
                          setNewSubject("Auto-détection selon le cours");
                        }}
                        className="h-10 rounded-xl text-xs"
                      >
                        Liste
                      </Button>
                    </div>
                  ) : (
                    <select
                      id="summary-subject-field"
                      name="summarySubject"
                      value={
                        SUBJECT_FILTERS.includes(newSubject)
                          ? newSubject
                          : "Auto-détection selon le cours"
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__CUSTOM__") {
                          setIsCustomSubjectMode(true);
                          setNewSubject("");
                        } else {
                          setIsCustomSubjectMode(false);
                          setNewSubject(val);
                        }
                      }}
                      className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:border-primary"
                    >
                      {SUBJECT_FILTERS.filter((s) => s !== "Tous").map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Autre matière…</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Objectifs pédagogiques */}
              <div className="rounded-xl border border-border/80 bg-background/50 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Target className="h-4 w-4 text-primary shrink-0" />
                      <h3 className="text-sm font-semibold text-foreground">
                        Objectifs pédagogiques
                        {objectivesList.length > 0 ? ` (${objectivesList.length})` : ""}
                      </h3>
                      {hadExplicitObjectivesInCourse === true && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium">
                          Détectés dans le cours
                        </span>
                      )}
                      {hadExplicitObjectivesInCourse === false && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[11px] font-medium">
                          Aucun bloc explicite
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Ajustez la liste si besoin : chaque objectif est rédigé intégralement dans l&apos;ordre.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {rawObjectivesSlideSnippet && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setShowRawSlidePreview((v) => !v)}
                        className="h-8 gap-1.5 rounded-lg text-xs"
                      >
                        <Eye className="h-3.5 w-3.5 text-primary" />
                        <span>{showRawSlidePreview ? "Masquer l'extrait" : "Voir la diapo"}</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleProposeObjectivesWithAI}
                      disabled={isProposingObjectives || !uploadedRawText.trim()}
                      className="h-8 gap-1.5 rounded-lg text-xs"
                    >
                      {isProposingObjectives ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5 text-primary" />
                      )}
                      <span>
                        {objectivesList.length > 0 ? "Re-détecter par l'IA" : "Extraire par l'IA"}
                      </span>
                    </Button>
                  </div>
                </div>

                {showRawSlidePreview && rawObjectivesSlideSnippet && (
                  <pre className="rounded-xl border border-border bg-card p-3.5 text-xs font-mono whitespace-pre-wrap text-muted-foreground leading-relaxed max-h-44 overflow-y-auto">
                    {rawObjectivesSlideSnippet}
                  </pre>
                )}

                {objectivesList.length > 0 && (
                  <div className="space-y-1.5">
                    {objectivesList.map((obj, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2.5 bg-card border border-border/80 rounded-xl px-3 py-2"
                      >
                        <span className="font-mono text-[11px] font-semibold text-primary tabular-nums w-6 text-center shrink-0">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <input
                          id={`summary-objective-${idx}`}
                          name={`summaryObjective-${idx}`}
                          aria-label={`Objectif pédagogique ${idx + 1}`}
                          type="text"
                          value={obj}
                          onChange={(e) => handleUpdateObjective(idx, e.target.value)}
                          className="flex-1 bg-transparent text-xs sm:text-[13px] text-foreground focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveObjective(idx)}
                          aria-label={`Retirer l'objectif ${idx + 1}`}
                          className="p-1 text-muted-foreground hover:text-destructive rounded-md transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Input
                    value={newObjectiveDraft}
                    onChange={(e) => setNewObjectiveDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddObjective();
                      }
                    }}
                    placeholder="Ajouter un objectif pédagogique…"
                    className="h-9 text-xs bg-card rounded-xl"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddObjective}
                    className="h-9 gap-1.5 rounded-xl text-xs shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Ajouter</span>
                  </Button>
                </div>
              </div>

              {/* Barre de lancement */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border/70">
                <p className="text-xs text-muted-foreground">
                  {objectivesList.length > 0
                    ? `${objectivesList.length} objectif${objectivesList.length > 1 ? "s" : ""} configuré${
                        objectivesList.length > 1 ? "s" : ""
                      } · Ouverture automatique dans le lecteur à la fin.`
                    : "Les objectifs essentiels de la matière seront générés automatiquement si la liste reste vide."}
                </p>

                <div className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => navigate("/summaries")}
                    disabled={isGenerating}
                    className="h-11 sm:h-10 rounded-xl text-xs"
                  >
                    Annuler
                  </Button>
                  <Button
                    type="button"
                    onClick={handleGenerateSummary}
                    disabled={
                      isGenerating ||
                      (!uploadedRawText.trim() &&
                        !uploadedCourseFile &&
                        !selectedLibraryCourseId)
                    }
                    className="flex-1 sm:flex-none w-full sm:w-auto h-11 sm:h-10 gap-2 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground px-5 text-xs font-semibold active:scale-[0.98]"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>
                          Étape {currentStepIndex}/{totalStepsCount} ({elapsedSeconds}s)
                        </span>
                      </>
                    ) : (
                      <span>Générer la synthèse</span>
                    )}
                  </Button>
                </div>
              </div>
            </section>
          </>
        )}

        {/* STATUT DISCRET EN LIGNE (LA JAUGE FLOTTANTE GLOBALE PREND LE RELAIS SUR TOUT LE STUDIO) */}
        {isGenerating && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-card px-4 py-3 text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Loader2 className="h-4 w-4 text-primary animate-spin shrink-0" />
              <span className="truncate font-medium text-foreground">
                {progressLabel || "Rédaction en cours…"}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="font-mono font-semibold text-primary tabular-nums">
                {progressPercentage}% · {elapsedSeconds}s
              </span>
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="font-medium text-muted-foreground hover:text-destructive transition-colors"
              >
                Annuler
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
