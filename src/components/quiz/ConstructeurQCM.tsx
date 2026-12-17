import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type {
  CourseChapterBlock,
  CourseSourceItem,
  QuestionArchetype,
  QuizSeriesSession,
} from "@/types/quiz";
import type { EditorSummaryItem } from "@/components/synthesis/EditorView";
import { segmentCourseIntoChapters } from "@/lib/qcmPedagogyEngine";
import {
  extractProfessorStyleFromAnnalesDetailed,
  type ProfessorStyleProfile,
} from "@/lib/dawiaQcmEngine";
import {
  buildQuizDataForPdf,
  computeSeriesStats,
  detectSpecialtyLabel,
  extractCleanRootName,
  normalizeFolderKey,
  normalizeLessonKey,
  resolveSeriesFolderName,
  scrollAppToTop,
  type ConstructeurStage,
  type StudioMode,
} from "@/lib/qcmConstructeurHelpers";
import { getLocalSummaries } from "@/lib/summaryStorage";
import { useQcmSeriesStore } from "@/hooks/useQcmSeriesStore";
import { setExamSilentMode } from "@/lib/dragonEventBus";
import { useQcmGeneration } from "@/hooks/useQcmGeneration";
import { useFileReader } from "@/hooks/useFileReader";
import { supabase } from "@/integrations/supabase/client";
import { COURSES_STORAGE_KEY, getSavedCourses, type StoredCourse } from "@/pages/Library";
import { filterOutTombstoned } from "@/lib/syncEngine";
import { exportQuizToPDF } from "@/utils/pdfExport";
import { notify } from "@/lib/notificationHub";
import { StudioComposer } from "./constructeur/StudioComposer";
import {
  PassationWorkspace,
  type ContinueSeriesRequest,
} from "./constructeur/PassationWorkspace";
import { SeriesLibraryView } from "./constructeur/SeriesLibraryView";
import { ManualQcmEditor } from "./constructeur/ManualQcmEditor";
import {
  BookOpen,
  Library,
  PenTool,
  Play,
  Sparkles,
} from "lucide-react";

const REFERENCE_COURSES: CourseSourceItem[] = [
  {
    id: "anemies_2026_ucad",
    title: "Anémies : Diagnostic et prise en charge",
    cleanRootName: "Anémies : Diagnostic et prise en charge",
    sourceType: "library",
    wordCount: 1850,
    subject: "Hématologie",
    updatedAt: "Référence UCAD",
    content:
      "I. Définition et mécanismes physiopathologiques\nAnémies : Diagnostic et prise en charge (Prof. Saliou Diop, Service d'Hématologie UCAD). Seuils Hb : Homme < 13 g/dl, Femme < 12 g/dl, Femme enceinte et enfant < 11 g/dl, Nouveau-né < 14 g/dl. VGM = Ht x 10 / GR (80-90 fl), TCMH = Hb x 10 / GR (27-31 pg), CCMH = Hb x 100 / Ht (32-36 %).\n\nII. Diagnostic étiologique et hémogramme\nRéticulocytes < 80 000/mm3 = arégénérative (centrale) ; > 80 000/mm3 = régénérative (périphérique). RET-He < 28 pg = carence martiale ou fer indisponible. Ferritinémie basse dans la carence martiale pure, normale ou élevée dans l'inflammation.\n\nIII. Principes du traitement et surveillance\nSels ferreux 100-200 mg/j adulte et 10 mg/kg enfant pendant 2 à 3 mois puis demi-dose pour recharger les réserves. Le fer est contre-indiqué dans l'anémie inflammatoire pure.",
  },
  {
    id: "hemoglobinopathies_m1_ucad",
    title: "Hémoglobinopathies : Drépanocytose & Thalassémies (M1)",
    cleanRootName: "Hémoglobinopathies : Drépanocytose & Thalassémies",
    sourceType: "library",
    wordCount: 2640,
    subject: "Hématologie",
    updatedAt: "Référence UCAD",
    content:
      "I. Génétique et épidémiologie\nHémoglobinopathies (Prof. Saliou Diop, Master 1 Hématologie Clinique). Drépanocytose : mutation GAG -> GTG du codon 6 du gène bêta (Glu -> Val). Sénégal : 8-10 % de porteurs AS, 0,2-0,5 % de formes majeures.\n\nII. Diagnostic biologique\nÉlectrophorèse SS : HbS > 80 %, HbA2 2-3 %, HbF < 15 %.\n\nIII. Traitement de fond et prophylaxie\nHydroxyurée : dose initiale 15 mg/kg/j (-50 % si clairance < 60 ml/min), max 35 mg/kg/j, arrêt provisoire si PNN < 1 G/L ou Plaquettes < 100 G/L. Oracilline : 100 000 UI/kg/j si <= 10 kg, 50 000 UI/kg/j si > 10 kg jusqu'à 10 ans.",
  },
];

export const ConstructeurQCM: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { readFile } = useFileReader();

  // Navigation des 4 espaces de travail
  const [activeStage, setActiveStage] = useState<ConstructeurStage>("studio");

  // Bibliothèque de cours + fiches de synthèse liées
  const [libraryCourses, setLibraryCourses] = useState<CourseSourceItem[]>([]);
  const [summaries, setSummaries] = useState<EditorSummaryItem[]>(() => getLocalSummaries());
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [isExtractingFile, setIsExtractingFile] = useState(false);
  const [extractionPct, setExtractionPct] = useState(0);
  const skipChapterResetRef = useRef(false);

  // Paramètres du compositeur Studio
  const [mode, setMode] = useState<StudioMode>("entrainement");
  const [selectedFolderName, setSelectedFolderName] = useState<string>("");
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [includeCrossChapterReview, setIncludeCrossChapterReview] = useState(false);
  const [questionCount, setQuestionCount] = useState(10);
  const [selectedFormats, setSelectedFormats] = useState<QuestionArchetype[]>([]);
  const [clinicalCaseMode, setClinicalCaseMode] = useState<"isole" | "progressif">("progressif");

  // Calibrage Annales
  const [useAnnaleCalibration, setUseAnnaleCalibration] = useState(false);
  const [annaleFiles, setAnnaleFiles] = useState<
    Array<{ id: string; name: string; excerpt: string }>
  >([]);
  const [professorStyle, setProfessorStyle] = useState<ProfessorStyleProfile | null>(null);
  const [isAnalyzingAnnales, setIsAnalyzingAnnales] = useState(false);
  const [annaleError, setAnnaleError] = useState<string | null>(null);

  // État d'export PDF
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);

  // Store unifié des séries + FSRS-6 + minuteur persistant
  const store = useQcmSeriesStore();
  const {
    seriesList,
    seriesListRef,
    setSeriesList,
    activeSeries,
    activeSeriesId,
    examMode,
    setExamMode,
    setExamEndAt,
    examSecondsLeft,
    setExamSecondsLeft,
    focusedQuestionIndex,
    setFocusedQuestionIndex,
    struckOptions,
    revealedHints,
    passationLayout,
    setPassationLayout,
    showDebrief,
    setShowDebrief,
    resetNonce,
    customFolders,
    addCustomFolder,
    moveSeriesToFolder,
    renameFolder,
    deleteFolderWithUndo,
    deleteMultipleSeriesWithUndo,
    dueFsrsCards,
    persistSeriesToCloud,
    openSeriesInPassation,
    resetSeriesAnswers,
    deleteSeriesWithUndo,
    pickOption,
    toggleStrikeOption,
    revealHint,
    validateQuestion,
    retryQuestion,
    logErrorCause,
    finishActiveSeries,
    startFsrsReviewSession,
    startMissedOnlyReview,
  } = store;

  const switchStage = useCallback((nextStage: ConstructeurStage) => {
    setActiveStage(nextStage);
    scrollAppToTop("auto");
  }, []);

  const openAndSwitchToPassation = useCallback(
    (series: QuizSeriesSession, asExamMode: boolean) => {
      openSeriesInPassation(series, asExamMode);
      setActiveStage("reading");
      scrollAppToTop("auto");
    },
    [openSeriesInPassation]
  );

  const generation = useQcmGeneration({
    seriesListRef,
    setSeriesList,
    persistSeriesToCloud,
    openSeriesInPassation: openAndSwitchToPassation,
  });

  // Chargement initial des cours & fiches de synthèse (localStorage + références UCAD + Supabase)
  useEffect(() => {
    let cancelled = false;
    async function loadCoursesAndSummaries() {
      const seenIds = new Set<string>();
      const seenTitles = new Set<string>();
      const list: CourseSourceItem[] = [];

      const addCourse = (item: CourseSourceItem) => {
        const normTitle = (item.cleanRootName || item.title).toLowerCase().trim();
        if (seenIds.has(item.id) || seenTitles.has(normTitle)) return;
        seenIds.add(item.id);
        seenTitles.add(normTitle);
        list.push({
          ...item,
          chapters: item.chapters || segmentCourseIntoChapters(item.title, item.content),
        });
      };

      try {
        const saved = getSavedCourses();
        if (Array.isArray(saved)) {
          for (const c of saved) {
            if (c?.title && c?.content) {
              addCourse({
                id: c.id,
                title: c.title,
                cleanRootName: extractCleanRootName(c.title),
                content: c.content,
                sourceType: "library",
                wordCount: c.wordCount || c.content.split(/\s+/).filter(Boolean).length,
                subject: c.subject || detectSpecialtyLabel(c.title, c.content),
                updatedAt: c.updatedAt || "Enregistré",
                code: c.code,
              });
            }
          }
        }
      } catch {
        // ignore storage errors
      }

      REFERENCE_COURSES.forEach(addCourse);

      try {
        const { data } = await supabase
          .from("courses")
          .select("id, title, content, created_at")
          .order("created_at", { ascending: false })
          .limit(40);
        if (!cancelled && Array.isArray(data)) {
          for (const row of data) {
            if (row?.title && row?.content) {
              addCourse({
                id: String(row.id),
                title: String(row.title),
                cleanRootName: extractCleanRootName(String(row.title)),
                content: String(row.content),
                sourceType: "library",
                wordCount: String(row.content).split(/\s+/).filter(Boolean).length,
                subject: detectSpecialtyLabel(String(row.title), String(row.content)),
                updatedAt: row.created_at
                  ? new Date(row.created_at).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "short",
                    })
                  : "Récemment",
              });
            }
          }
        }
      } catch {
        // mode hors-ligne
      }

      if (!cancelled) {
        setLibraryCourses(filterOutTombstoned("course", list));
      }

      // Synchronisation des fiches de synthèse (pour l'affichage des fiches par partie dans Mes séries)
      try {
        const localSumms = getLocalSummaries();
        const { data: sumRows, error: sumErr } = await supabase
          .from("summaries")
          .select("id, title, content, summary_type, metadata, created_at")
          .order("created_at", { ascending: false })
          .limit(50);

        if (!cancelled && !sumErr && Array.isArray(sumRows)) {
          const byId = new Map<string, EditorSummaryItem>();
          for (const row of sumRows) {
            const rawContent = String(row.content || "");
            const meta = (row.metadata || {}) as Record<string, string>;
            const wc = Math.max(1, rawContent.trim().split(/\s+/).filter(Boolean).length);
            byId.set(String(row.id), {
              id: String(row.id),
              title: String(row.title || "Synthèse sans titre"),
              subject: meta.subject || String(row.summary_type || "Médecine"),
              updatedAt: row.created_at
                ? new Date(row.created_at).toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "short",
                  })
                : "Récemment",
              wordCount: wc,
              doctrineLabel: meta.doctrineLabel || "Fiche de synthèse",
              htmlContent: rawContent,
            });
          }
          for (const loc of localSumms) {
            if (!byId.has(loc.id)) byId.set(loc.id, loc);
          }
          setSummaries(filterOutTombstoned("summary", Array.from(byId.values())));
        }
      } catch {
        // hors-ligne : localStorage déjà chargé
      }
    }

    void loadCoursesAndSummaries();
    return () => {
      cancelled = true;
    };
  }, []);

  // Ouverture directe d'une série, d'un onglet ou d'une session FSRS depuis le Tableau de bord
  const handledLocationStateRef = useRef<string | null>(null);
  useEffect(() => {
    const navState = location.state as
      | { openSeriesId?: string; startFsrs?: boolean; initialStage?: ConstructeurStage }
      | null;
    if (!navState) return;
    const stateKey = JSON.stringify(navState);
    if (handledLocationStateRef.current === stateKey) return;

    if (navState.startFsrs) {
      handledLocationStateRef.current = stateKey;
      const started = startFsrsReviewSession();
      if (started) {
        setActiveStage("reading");
        scrollAppToTop("auto");
      } else {
        setActiveStage("studio");
      }
      navigate(location.pathname, { replace: true, state: null });
      return;
    }

    if (navState.openSeriesId) {
      const target = seriesListRef.current.find((s) => s.id === navState.openSeriesId);
      if (target) {
        handledLocationStateRef.current = stateKey;
        openAndSwitchToPassation(target, false);
        navigate(location.pathname, { replace: true, state: null });
        return;
      }
    }

    if (navState.initialStage) {
      handledLocationStateRef.current = stateKey;
      setActiveStage(navState.initialStage);
      scrollAppToTop("auto");
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [
    location.pathname,
    location.state,
    navigate,
    openAndSwitchToPassation,
    seriesList,
    seriesListRef,
    startFsrsReviewSession,
  ]);

  const selectedCourse = useMemo(
    () => (selectedCourseId ? libraryCourses.find((c) => c.id === selectedCourseId) || null : null),
    [libraryCourses, selectedCourseId]
  );

  // Bibliothèque unifiée de dossiers existants (Mes séries + dossiers personnalisés + matières connues)
  const availableFolders = useMemo(() => {
    const map = new Map<string, string>();
    const add = (raw?: string | null) => {
      const clean = (raw || "").trim();
      if (clean.length < 2) return;
      const key = normalizeFolderKey(clean);
      if (!map.has(key)) map.set(key, clean);
    };
    customFolders.forEach(add);
    seriesList.forEach((s) => {
      const matched = libraryCourses.find((c) => c.id === s.trainingSourceCourseId);
      add(resolveSeriesFolderName(s, matched?.subject));
    });
    libraryCourses.forEach((c) => add(c.subject));
    return Array.from(map.values());
  }, [customFolders, seriesList, libraryCourses]);

  const selectedCourseChapters: CourseChapterBlock[] = useMemo(() => {
    if (!selectedCourse) return [];
    if (selectedCourse.chapters && selectedCourse.chapters.length > 0) {
      return selectedCourse.chapters;
    }
    return segmentCourseIntoChapters(selectedCourse.title, selectedCourse.content);
  }, [selectedCourse]);

  useEffect(() => {
    if (skipChapterResetRef.current) {
      skipChapterResetRef.current = false;
      return;
    }
    setActiveChapterIdx(0);
    if (selectedCourse) {
      setSelectedFolderName(
        selectedCourse.subject || detectSpecialtyLabel(selectedCourse.title, selectedCourse.content)
      );
    }
  }, [selectedCourseId, selectedCourse]);

  const activeSeriesCourse = useMemo(() => {
    if (!activeSeries) return selectedCourse;
    if (activeSeries.trainingSourceCourseId) {
      const byId = libraryCourses.find((c) => c.id === activeSeries.trainingSourceCourseId);
      if (byId) return byId;
    }
    const targetName = activeSeries.courseRootTitle.toLowerCase().trim();
    const targetLessonKey = normalizeLessonKey(activeSeries.courseRootTitle);
    return (
      libraryCourses.find(
        (c) =>
          c.cleanRootName.toLowerCase().trim() === targetName ||
          c.title.toLowerCase().trim() === targetName ||
          (targetLessonKey.length > 0 &&
            (normalizeLessonKey(c.cleanRootName) === targetLessonKey ||
              normalizeLessonKey(c.title) === targetLessonKey))
      ) || selectedCourse
    );
  }, [activeSeries, libraryCourses, selectedCourse]);

  const activeSeriesChapters = useMemo(() => {
    if (!activeSeriesCourse) return [];
    if (activeSeriesCourse.chapters && activeSeriesCourse.chapters.length > 0) {
      return activeSeriesCourse.chapters;
    }
    return segmentCourseIntoChapters(activeSeriesCourse.title, activeSeriesCourse.content);
  }, [activeSeriesCourse]);

  const completedChapterIndicesForActiveCourse = useMemo(() => {
    if (!activeSeriesCourse) return [];
    const targetKey = normalizeLessonKey(
      activeSeriesCourse.cleanRootName || activeSeriesCourse.title
    );
    const done = new Set<number>();
    for (const s of seriesList) {
      if (s.isCompetitionLevel || s.isFacultyExamPreset || s.isFsrsReviewSession) continue;
      if (typeof s.trainingChapterIndex !== "number") continue;
      const matchesCourse =
        s.trainingSourceCourseId === activeSeriesCourse.id ||
        (targetKey.length > 0 && normalizeLessonKey(s.courseRootTitle) === targetKey);
      if (!matchesCourse) continue;
      const st = computeSeriesStats(s);
      if (st.total > 0 && st.answered >= st.total) {
        done.add(s.trainingChapterIndex);
      }
    }
    return Array.from(done);
  }, [activeSeriesCourse, seriesList]);

  // Import de fichier cours
  const handleFileUpload = useCallback(
    async (file: File) => {
      setIsExtractingFile(true);
      setExtractionPct(20);
      const progressTimer = window.setInterval(() => {
        setExtractionPct((p) => (p < 88 ? p + 9 : p));
      }, 260);

      try {
        const readRes = await readFile(file, { mode: "courses" });
        window.clearInterval(progressTimer);

        if (!readRes.success || !readRes.content || readRes.content.trim().length < 30) {
          setIsExtractingFile(false);
          setExtractionPct(0);
          notify.error(readRes.error || `Impossible de lire le fichier ${file.name}.`);
          return;
        }

        setExtractionPct(100);
        const text = readRes.content.trim();
        const autoCleanName = extractCleanRootName(file.name);
        const detectedSubject = detectSpecialtyLabel(file.name, text);
        const chapters = segmentCourseIntoChapters(autoCleanName, text);
        const localId = `upload_${Date.now()}`;

        const newCourse: CourseSourceItem = {
          id: localId,
          title: autoCleanName,
          cleanRootName: autoCleanName,
          content: text,
          sourceType: "upload",
          wordCount: Math.max(1, text.split(/\s+/).filter(Boolean).length),
          subject: detectedSubject,
          updatedAt: "Aujourd'hui",
          chapters,
        };

        setLibraryCourses((prev) => [newCourse, ...prev]);
        setSelectedCourseId(newCourse.id);
        setIsExtractingFile(false);
        setExtractionPct(0);
        notify.success(`Cours téléversé et prêt : ${newCourse.title}`);

        try {
          const existing = getSavedCourses();
          const stored: StoredCourse = {
            id: newCourse.id,
            code: detectedSubject.slice(0, 4).toUpperCase(),
            title: newCourse.title,
            content: newCourse.content,
            subject: detectedSubject,
            wordCount: newCourse.wordCount,
            updatedAt: new Date().toISOString(),
            fileName: file.name,
          };
          const merged = [stored, ...existing.filter((c) => c.id !== stored.id)].slice(0, 60);
          localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore localStorage quota
        }

        try {
          const { data: authData } = await supabase.auth.getUser();
          if (authData?.user) {
            const { data: inserted } = await supabase
              .from("courses")
              .insert({
                user_id: authData.user.id,
                title: newCourse.title,
                content: newCourse.content.slice(0, 250000),
              })
              .select("id")
              .single();
            if (inserted?.id) {
              const remoteId = String(inserted.id);
              skipChapterResetRef.current = true;
              setLibraryCourses((prev) =>
                prev.map((c) => (c.id === localId ? { ...c, id: remoteId } : c))
              );
              setSelectedCourseId((curr) => (curr === localId ? remoteId : curr));
            }
          }
        } catch {
          // mode hors-ligne
        }
      } catch {
        window.clearInterval(progressTimer);
        setIsExtractingFile(false);
        setExtractionPct(0);
        notify.error(`Impossible de lire le fichier ${file.name}.`);
      }
    },
    [readFile]
  );

  const handleRenameCourse = useCallback(async (courseId: string, newTitle: string) => {
    const clean = newTitle.trim();
    if (clean.length < 2) return;
    const cleanRoot = extractCleanRootName(clean);
    setLibraryCourses((prev) =>
      prev.map((c) => (c.id === courseId ? { ...c, title: clean, cleanRootName: cleanRoot } : c))
    );

    try {
      const existing = getSavedCourses();
      const updated = existing.map((c) => (c.id === courseId ? { ...c, title: clean } : c));
      localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }

    try {
      const { data: authData } = await supabase.auth.getUser();
      if (authData?.user && !courseId.startsWith("upload_")) {
        await supabase
          .from("courses")
          .update({ title: clean })
          .eq("id", courseId)
          .eq("user_id", authData.user.id);
      }
    } catch {
      // ignore offline
    }
    notify.success(`Cours renommé : ${clean}`);
  }, []);

  // Analyse d'annales
  const runAnnalesStyleExtraction = useCallback(
    async (files: Array<{ id: string; name: string; excerpt: string }>) => {
      if (files.length === 0) {
        setProfessorStyle(null);
        setAnnaleError(null);
        return;
      }
      setIsAnalyzingAnnales(true);
      setAnnaleError(null);
      const combined = files.map((f) => `--- ${f.name} ---\n${f.excerpt}`).join("\n\n");
      const res = await extractProfessorStyleFromAnnalesDetailed(combined);
      setIsAnalyzingAnnales(false);
      if (res.profile) {
        setProfessorStyle(res.profile);
        setAnnaleError(null);
        notify.success("Signature de l'annale calibrée.");
      } else {
        setProfessorStyle(null);
        setAnnaleError(
          res.error || "L'analyse stylistique a échoué. Les extraits bruts resteront utilisés."
        );
      }
    },
    []
  );

  const handleAnnaleFilesUpload = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const added: Array<{ id: string; name: string; excerpt: string }> = [];
      for (const file of files.slice(0, 4)) {
        const res = await readFile(file, { mode: "courses" });
        if (res.success && res.content && res.content.trim().length >= 40) {
          added.push({
            id: `annale_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            excerpt: res.content.trim().slice(0, 12000),
          });
        } else {
          notify.error(res.error || `Impossible d'extraire le texte de ${file.name}.`);
        }
      }
      if (added.length === 0) return;

      const nextFiles = [...annaleFiles, ...added].slice(0, 5);
      setAnnaleFiles(nextFiles);
      setUseAnnaleCalibration(true);
      await runAnnalesStyleExtraction(nextFiles);
    },
    [annaleFiles, readFile, runAnnalesStyleExtraction]
  );

  const handleRemoveAnnaleFile = useCallback(
    (id: string) => {
      const next = annaleFiles.filter((f) => f.id !== id);
      setAnnaleFiles(next);
      if (next.length === 0) {
        setProfessorStyle(null);
        setAnnaleError(null);
        setUseAnnaleCalibration(false);
      } else {
        void runAnnalesStyleExtraction(next);
      }
    },
    [annaleFiles, runAnnalesStyleExtraction]
  );

  // Lancement de génération depuis Studio
  const handleLaunchGenerate = useCallback(() => {
    if (!selectedCourse) return;
    const effectiveFolder =
      selectedFolderName.trim() ||
      selectedCourse.subject ||
      detectSpecialtyLabel(selectedCourse.title, selectedCourse.content);
    addCustomFolder(effectiveFolder);
    void generation.generateSeries({
      course: selectedCourse,
      mode,
      questionCount: mode === "faculte" ? 45 : questionCount,
      chapterIndex: activeChapterIdx,
      folderName: effectiveFolder,
      selectedFormats,
      clinicalCaseMode,
      useAnnaleCalibration,
      annaleFiles,
      professorStyle,
      includeCrossChapterReview,
      kind: "new",
    });
  }, [
    selectedCourse,
    selectedFolderName,
    addCustomFolder,
    generation,
    mode,
    questionCount,
    activeChapterIdx,
    selectedFormats,
    clinicalCaseMode,
    useAnnaleCalibration,
    annaleFiles,
    professorStyle,
    includeCrossChapterReview,
  ]);

  // Génération directe d'une partie précise depuis Mes séries -> Entraînement par leçon
  const handleGenerateLessonChapter = useCallback(
    (course: CourseSourceItem, chapterIndex: number, folderName?: string) => {
      skipChapterResetRef.current = true;
      setSelectedCourseId(course.id);
      setActiveChapterIdx(chapterIndex);
      void generation.generateSeries({
        course,
        mode: "entrainement",
        questionCount: 10,
        chapterIndex,
        folderName: folderName || course.subject,
        selectedFormats,
        clinicalCaseMode,
        useAnnaleCalibration,
        annaleFiles,
        professorStyle,
        includeCrossChapterReview: false,
        kind: "chapter",
      });
    },
    [
      generation,
      selectedFormats,
      clinicalCaseMode,
      useAnnaleCalibration,
      annaleFiles,
      professorStyle,
    ]
  );

  // Bouton "+ Questions sur cette partie"
  const handleAppendQuestions = useCallback(
    (customCount = 10) => {
      if (!activeSeries) return;
      if (!activeSeriesCourse) {
        notify.error("Le cours d'origine de cette série est introuvable dans votre bibliothèque.");
        return;
      }
      void generation.appendQuestionsToSeries({
        series: activeSeries,
        sourceCourse: activeSeriesCourse,
        count: customCount,
        selectedFormats,
        clinicalCaseMode,
        useAnnaleCalibration,
        annaleFiles,
        professorStyle,
      });
    },
    [
      activeSeries,
      activeSeriesCourse,
      generation,
      selectedFormats,
      clinicalCaseMode,
      useAnnaleCalibration,
      annaleFiles,
      professorStyle,
    ]
  );

  // Mini-modal « Poursuivre la série » depuis le bilan final -> lance LiveGenerationOrb
  const handleContinueSeries = useCallback(
    (req: ContinueSeriesRequest) => {
      if (!activeSeries || !activeSeriesCourse) {
        notify.error("Le cours d'origine est introuvable pour poursuivre cette série.");
        return;
      }
      if (req.mode === "append") {
        setShowDebrief(false);
        void generation.appendQuestionsToSeries({
          series: activeSeries,
          sourceCourse: activeSeriesCourse,
          count: req.questionCount,
          selectedFormats,
          clinicalCaseMode,
          useAnnaleCalibration,
          annaleFiles,
          professorStyle,
        });
        return;
      }

      const indices = req.chapterIndices.length > 0 ? req.chapterIndices : [0];
      setActiveChapterIdx(indices[0]);
      void generation.generateSeries({
        course: activeSeriesCourse,
        mode: "entrainement",
        questionCount: req.questionCount,
        chapterIndex: indices[0],
        chapterIndices: indices,
        folderName: activeSeries.folderName || activeSeriesCourse.subject,
        selectedFormats,
        clinicalCaseMode,
        useAnnaleCalibration,
        annaleFiles,
        professorStyle,
        includeCrossChapterReview: false,
        kind: "chapter",
      });
    },
    [
      activeSeries,
      activeSeriesCourse,
      setShowDebrief,
      generation,
      selectedFormats,
      clinicalCaseMode,
      useAnnaleCalibration,
      annaleFiles,
      professorStyle,
    ]
  );

  // Bouton "Passer à la partie suivante"
  const handleAdvanceNextChapter = useCallback(
    (nextChapterIdx: number) => {
      if (!activeSeriesCourse) {
        notify.error("Le cours d'origine est introuvable pour générer la partie suivante.");
        return;
      }
      // Si cette partie existe déjà en cours / non terminée pour la même leçon, l'ouvrir instantanément (0 crédit)
      const targetKey = normalizeLessonKey(
        activeSeriesCourse.cleanRootName || activeSeriesCourse.title
      );
      const existingNext = seriesListRef.current.find((s) => {
        if (s.isCompetitionLevel || s.isFacultyExamPreset || s.isFsrsReviewSession) return false;
        if (s.trainingChapterIndex !== nextChapterIdx) return false;
        const matchesCourse =
          s.trainingSourceCourseId === activeSeriesCourse.id ||
          (targetKey.length > 0 && normalizeLessonKey(s.courseRootTitle) === targetKey);
        if (!matchesCourse) return false;
        const answeredCount = s.questions.filter((q) => s.userAnswers?.[q.id]?.validated).length;
        return answeredCount < s.questions.length;
      });
      if (existingNext) {
        setActiveChapterIdx(nextChapterIdx);
        openAndSwitchToPassation(existingNext, false);
        notify.info(`Ouverture de la partie ${nextChapterIdx + 1} déjà prête.`);
        return;
      }

      setActiveChapterIdx(nextChapterIdx);
      void generation.generateSeries({
        course: activeSeriesCourse,
        mode: "entrainement",
        questionCount: 10,
        chapterIndex: nextChapterIdx,
        folderName: activeSeries?.folderName || activeSeriesCourse.subject,
        selectedFormats,
        clinicalCaseMode,
        useAnnaleCalibration,
        annaleFiles,
        professorStyle,
        includeCrossChapterReview: false,
        kind: "chapter",
      });
    },
    [
      activeSeries?.folderName,
      activeSeriesCourse,
      generation,
      openAndSwitchToPassation,
      seriesListRef,
      selectedFormats,
      clinicalCaseMode,
      useAnnaleCalibration,
      annaleFiles,
      professorStyle,
    ]
  );

  // Bascule Examen / Entraînement en Passation
  // Active le silence clinique uniquement en mode Examen actif sur l'onglet Passation
  useEffect(() => {
    const activeSilent = Boolean(examMode && activeStage === "reading" && !showDebrief);
    setExamSilentMode(activeSilent ? true : null);
    return () => {
      setExamSilentMode(null);
    };
  }, [examMode, activeStage, showDebrief]);

  const handleToggleExamMode = useCallback(
    (nextExam: boolean) => {
      if (nextExam && activeSeries) {
        // Si toutes les questions étaient déjà validées, remettre à zéro pour que l'épreuve reste immédiatement cliquable !
        const allValidated =
          activeSeries.questions.length > 0 &&
          activeSeries.questions.every((q) => activeSeries.userAnswers?.[q.id]?.validated);
        if (allValidated) {
          resetSeriesAnswers(activeSeries.id);
        }
        setExamMode(true);
        const limitSec =
          activeSeries.examTimeLimitSec && activeSeries.examTimeLimitSec > 0
            ? activeSeries.examTimeLimitSec
            : Math.max(600, activeSeries.questions.length * 90);
        setExamEndAt(Date.now() + limitSec * 1000);
        setExamSecondsLeft(limitSec);
        notify.info(
          allValidated
            ? "Mode Examen activé : réponses réinitialisées pour un passage chronométré."
            : "Mode Examen activé : correction masquée jusqu'à la fin."
        );
      } else {
        setExamMode(false);
        setExamEndAt(null);
        setExamSecondsLeft(null);
      }
    },
    [activeSeries, resetSeriesAnswers, setExamMode, setExamEndAt, setExamSecondsLeft]
  );

  const handleExportPdf = useCallback(async (series: QuizSeriesSession) => {
    setExportingPdfId(series.id);
    try {
      const pdfData = buildQuizDataForPdf(series);
      await exportQuizToPDF(pdfData);
    } finally {
      setExportingPdfId(null);
    }
  }, []);

  const handleSaveManualSeries = useCallback(
    (newSeries: QuizSeriesSession) => {
      setSeriesList((prev) => [newSeries, ...prev]);
      void persistSeriesToCloud(newSeries);
      openAndSwitchToPassation(newSeries, false);
      notify.success(`Série enregistrée (${newSeries.questions.length} QCM).`);
    },
    [setSeriesList, persistSeriesToCloud, openAndSwitchToPassation]
  );

  const handleStartFsrs = useCallback(() => {
    const created = startFsrsReviewSession();
    if (created) {
      switchStage("reading");
    }
  }, [startFsrsReviewSession, switchStage]);

  const handleReviewMissed = useCallback(() => {
    if (!activeSeries) return;
    const created = startMissedOnlyReview(activeSeries);
    if (created) {
      switchStage("reading");
    } else {
      notify.info("Toutes les questions de cette série sont déjà maîtrisées.");
    }
  }, [activeSeries, startMissedOnlyReview, switchStage]);

  // La progression en temps réel (generation.generationProgress) est désormais suivie
  // globalement via LiveGenerationOrb sur l'ensemble de l'application et hors-onglet.
  void generation.generationProgress;

  return (
    <div className="min-h-screen bg-transparent text-foreground">
      {/* En-tête sobre : 4 onglets centrés et espacés dans la zone de contenu (sidebar dépliée ou compressée) */}
      <header className="sticky top-[53px] z-30 w-full border-b border-border/80 bg-background/95 backdrop-blur-sm md:top-0">
        <div className="mx-auto flex h-14 w-full max-w-[1040px] items-center justify-center px-3 sm:px-6">
          <nav
            aria-label="Sections du Constructeur QCM"
            className="flex w-full max-w-[680px] items-center justify-start min-[420px]:justify-center gap-1.5 overflow-x-auto no-scrollbar sm:grid sm:grid-cols-4 sm:gap-3"
          >
            {(
              [
                { id: "studio", label: "Créer", icon: Sparkles, badge: null },
                {
                  id: "library",
                  label: "Mes séries",
                  icon: Library,
                  badge: seriesList.length > 0 ? seriesList.length : null,
                },
                {
                  id: "reading",
                  label: "Passation",
                  icon: Play,
                  badge: activeSeries ? activeSeries.questions.length : null,
                },
                { id: "manual", label: "Rédiger", icon: PenTool, badge: null },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeStage === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchStage(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 sm:px-4 text-sm font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isActive
                      ? "bg-card text-foreground shadow-2xs ring-1 ring-border/90"
                      : "text-muted-foreground hover:bg-secondary/65 hover:text-foreground"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? "text-primary" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                  {tab.badge !== null && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono-metric text-[11px] leading-none tabular-nums ${
                        isActive
                          ? "bg-primary/15 text-primary"
                          : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Corps principal (conteneur div au sein de la zone principale de Layout.tsx ; largeur élargie en Passation pour le widget flèche décalé) */}
      <div
        className={
          activeStage === "reading"
            ? "mx-auto max-w-[1220px] px-4 pt-5 sm:px-6 sm:pt-6"
            : "mx-auto max-w-[1040px] px-4 pt-6 sm:px-6 sm:pt-8"
        }
      >
        {activeStage === "studio" && (
          <StudioComposer
            libraryCourses={libraryCourses}
            selectedCourse={selectedCourse}
            selectedCourseChapters={selectedCourseChapters}
            availableFolders={availableFolders}
            selectedFolderName={selectedFolderName}
            onSelectFolderName={setSelectedFolderName}
            onCreateFolder={(name) => {
              addCustomFolder(name);
            }}
            isExtractingFile={isExtractingFile}
            extractionPct={extractionPct}
            mode={mode}
            onModeChange={setMode}
            activeChapterIdx={activeChapterIdx}
            onChapterChange={setActiveChapterIdx}
            includeCrossChapterReview={includeCrossChapterReview}
            onToggleCrossChapterReview={setIncludeCrossChapterReview}
            questionCount={questionCount}
            onQuestionCountChange={setQuestionCount}
            selectedFormats={selectedFormats}
            onSelectedFormatsChange={setSelectedFormats}
            clinicalCaseMode={clinicalCaseMode}
            onClinicalCaseModeChange={setClinicalCaseMode}
            useAnnaleCalibration={useAnnaleCalibration}
            onUseAnnaleCalibrationChange={setUseAnnaleCalibration}
            annaleFiles={annaleFiles}
            professorStyle={professorStyle}
            isAnalyzingAnnales={isAnalyzingAnnales}
            annaleError={annaleError}
            isGenerating={generation.isGenerating}
            lastGenerationError={generation.lastGenerationError}
            dueFsrsCount={dueFsrsCards.length}
            onSelectCourse={(id) => {
              setSelectedCourseId(id);
              generation.setLastGenerationError(null);
            }}
            onClearCourse={() => {
              setSelectedCourseId("");
              generation.setLastGenerationError(null);
            }}
            onRenameCourse={(id, title) => {
              void handleRenameCourse(id, title);
            }}
            onFileUpload={(file) => {
              void handleFileUpload(file);
            }}
            onAnnaleFilesUpload={(files) => {
              void handleAnnaleFilesUpload(files);
            }}
            onRemoveAnnaleFile={handleRemoveAnnaleFile}
            onRetryAnnaleAnalysis={() => {
              void runAnnalesStyleExtraction(annaleFiles);
            }}
            onLaunchGenerate={handleLaunchGenerate}
            onStartFsrsReview={handleStartFsrs}
            onOpenManualTab={() => switchStage("manual")}
          />
        )}

        {activeStage === "library" && (
          <SeriesLibraryView
            seriesList={seriesList}
            libraryCourses={libraryCourses}
            summaries={summaries}
            customFolders={customFolders}
            activeSeriesId={activeSeriesId}
            exportingPdfId={exportingPdfId}
            isGenerating={generation.isGenerating}
            onOpenSeries={openAndSwitchToPassation}
            onResetSeries={(id) => {
              const freshReset = resetSeriesAnswers(id);
              if (freshReset) openAndSwitchToPassation(freshReset, false);
              notify.info("Série remise à zéro : réponses effacées et propositions mélangées.");
            }}
            onExportPdf={(series) => {
              void handleExportPdf(series);
            }}
            onDeleteSeries={deleteSeriesWithUndo}
            onDeleteMultipleSeries={deleteMultipleSeriesWithUndo}
            onCreateFolder={(name) => {
              addCustomFolder(name);
              notify.success(`Dossier « ${name} » créé.`);
            }}
            onRenameFolder={renameFolder}
            onDeleteFolder={deleteFolderWithUndo}
            onMoveSeriesToFolder={(ids, folderName) => {
              moveSeriesToFolder(ids, folderName);
              notify.success(`Série déplacée vers « ${folderName} ».`);
            }}
            onGenerateLessonChapter={handleGenerateLessonChapter}
            onOpenSummary={(summaryId) => navigate(`/summary/${summaryId}`)}
            onCreateSummary={(courseId) =>
              navigate(
                courseId
                  ? `/summaries/new?courseId=${encodeURIComponent(courseId)}`
                  : "/summaries/new"
              )
            }
            onCreateNew={(preferredFolder) => {
              if (preferredFolder) setSelectedFolderName(preferredFolder);
              switchStage("studio");
            }}
          />
        )}

        {activeStage === "reading" &&
          (activeSeries ? (
            <PassationWorkspace
              series={activeSeries}
              sourceCourse={activeSeriesCourse}
              sourceChapters={activeSeriesChapters}
              completedChapterIndices={completedChapterIndicesForActiveCourse}
              resetNonce={resetNonce}
              examMode={examMode}
              examSecondsLeft={examSecondsLeft}
              focusedQuestionIndex={focusedQuestionIndex}
              passationLayout={passationLayout}
              showDebrief={showDebrief}
              struckOptions={struckOptions}
              revealedHints={revealedHints}
              isGenerating={generation.isGenerating}
              isExportingPdf={exportingPdfId === activeSeries.id}
              onFocusIndexChange={setFocusedQuestionIndex}
              onLayoutChange={setPassationLayout}
              onToggleExamMode={handleToggleExamMode}
              onPickOption={pickOption}
              onToggleStrike={toggleStrikeOption}
              onRevealHint={revealHint}
              onValidateQuestion={validateQuestion}
              onRetryQuestion={retryQuestion}
              onLogErrorCause={logErrorCause}
              onFinishSeries={finishActiveSeries}
              onExitDebrief={() => setShowDebrief(false)}
              onAppendQuestions={handleAppendQuestions}
              onContinueSeries={handleContinueSeries}
              onAdvanceNextChapter={handleAdvanceNextChapter}
              onReviewMissed={handleReviewMissed}
              onResetSeries={() => {
                resetSeriesAnswers(activeSeries.id);
                notify.info("Série remise à zéro : réponses effacées et propositions mélangées.");
              }}
              onExportPdf={() => {
                void handleExportPdf(activeSeries);
              }}
              onGoToStudio={() => switchStage("studio")}
            />
          ) : (
            <div className="mx-auto max-w-[640px] py-16 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="font-serif text-[22px] font-semibold text-foreground">
                Aucune série active
              </h2>
              <p className="mx-auto mt-2 max-w-[400px] text-sm text-muted-foreground">
                Générez une nouvelle série depuis « Créer » ou reprenez une leçon dans « Mes séries ».
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => switchStage("studio")}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Créer une série</span>
                </button>
                {seriesList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => switchStage("library")}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:border-primary"
                  >
                    <Library className="h-4 w-4" aria-hidden="true" />
                    <span>Mes séries ({seriesList.length})</span>
                  </button>
                )}
              </div>
            </div>
          ))}

        {activeStage === "manual" && (
          <ManualQcmEditor
            selectedCourse={selectedCourse}
            onSaveSeries={handleSaveManualSeries}
          />
        )}
      </div>
    </div>
  );
};

export default ConstructeurQCM;

export {
  ConstructeurQCM as QuizWorkspace,
  ConstructeurQCM as QuizBuilder,
  ConstructeurQCM as QuizConstructor,
};
