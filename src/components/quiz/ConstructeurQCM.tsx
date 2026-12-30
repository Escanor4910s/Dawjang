import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type {
  CourseChapterBlock,
  CourseSourceItem,
  QcmModeV2,
  QuestionArchetype,
  QuizSeriesSession,
} from "@/types/quiz";
import type { TraversalOrder } from "@/types/qcmTrack";
import type { EditorSummaryItem } from "@/components/synthesis/EditorView";
import {
  parseCourseContentIntoUnits,
  segmentCourseIntoChapters,
} from "@/lib/qcmPedagogyEngine";
import {
  extractProfessorStyleFromAnnalesDetailed,
  getCourseManifestV2,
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
} from "@/lib/qcmConstructeurHelpers";
import { getLocalSummaries } from "@/lib/summaryStorage";
import { useQcmSeriesStore } from "@/hooks/useQcmSeriesStore";
import { useQcmTrackStore } from "@/hooks/useQcmTrackStore";
import { setExamSilentMode } from "@/lib/dragonEventBus";
import { useQcmGeneration } from "@/hooks/useQcmGeneration";
import { useFileReader } from "@/hooks/useFileReader";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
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
import { CourseViewerWorkspace } from "@/components/viewer/CourseViewerWorkspace";
import { useMobileChrome } from "@/contexts/MobileChromeContext";
import { cn } from "@/lib/utils";
import { archiveOriginalAndConvertCourse } from "@/lib/pdf/courseUploadPipeline";
import { isCourseUuid, normalizeCourseTitleKey } from "@/lib/pdf/courseSourceRef";
import {
  BookOpen,
  Library,
  PenTool,
  Play,
  Plus,
  PlusCircle,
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
  const { isHeaderHidden } = useMobileChrome();

  // Navigation des 4 espaces de travail
  const [activeStage, setActiveStage] = useState<ConstructeurStage>("studio");

  // Bibliothèque de cours + fiches de synthèse liées
  const [libraryCourses, setLibraryCourses] = useState<CourseSourceItem[]>([]);
  const [summaries, setSummaries] = useState<EditorSummaryItem[]>(() => getLocalSummaries());
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [isExtractingFile, setIsExtractingFile] = useState(false);
  const [extractionPct, setExtractionPct] = useState(0);
  const [isRefiningSegments, setIsRefiningSegments] = useState(false);
  const [courseViewerOpen, setCourseViewerOpen] = useState(false);
  const skipChapterResetRef = useRef(false);
  const createdObjectUrlsRef = useRef<string[]>([]);

  // Paramètres du compositeur Studio (2 modes v2 : entrainement | concours)
  const [mode, setMode] = useState<QcmModeV2>("entrainement");
  const [traversalOrder, setTraversalOrder] = useState<TraversalOrder>("progressive");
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
    debriefSeries,
    dismissDebrief,
    reopenDebriefForCorrection,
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

  const workspaceSeries = useMemo(
    () => activeSeries || (showDebrief ? debriefSeries : null),
    [activeSeries, showDebrief, debriefSeries]
  );

  const passationRemainingBadge = useMemo(() => {
    if (!activeSeries || showDebrief) return null;
    const remaining = activeSeries.questions.filter(
      (q) => !activeSeries.userAnswers?.[q.id]?.validated
    ).length;
    return remaining > 0 ? remaining : null;
  }, [activeSeries, showDebrief]);

  const switchStage = useCallback(
    (nextStage: ConstructeurStage) => {
      if (nextStage !== "reading" && showDebrief) {
        dismissDebrief();
      }
      setActiveStage(nextStage);
      scrollAppToTop("auto");
    },
    [dismissDebrief, showDebrief]
  );

  const openAndSwitchToPassation = useCallback(
    (series: QuizSeriesSession, asExamMode: boolean) => {
      openSeriesInPassation(series, asExamMode);
      setActiveStage("reading");
      scrollAppToTop("auto");
    },
    [openSeriesInPassation]
  );

  const generationDeps = useMemo(
    () => ({
      seriesListRef,
      setSeriesList,
      persistSeriesToCloud,
      openSeriesInPassation: openAndSwitchToPassation,
      onCourseSegmentsHydrated: (
        courseId: string,
        result: {
          courseHash: string;
          domain: CourseSourceItem["domainProfile"];
          units: CourseSourceItem["documentUnits"];
          chapters: CourseChapterBlock[];
        }
      ) => {
        setLibraryCourses((prev) =>
          prev.map((c) =>
            c.id === courseId
              ? {
                  ...c,
                  courseHash: result.courseHash,
                  domainProfile: result.domain,
                  documentUnits: result.units,
                  chapters: result.chapters,
                  segmentsHydrated: true,
                }
              : c
          )
        );
      },
    }),
    [seriesListRef, setSeriesList, persistSeriesToCloud, openAndSwitchToPassation]
  );

  const generation = useQcmGeneration(generationDeps);

  const manifestHashesRef = useRef<
    Array<{ courseId?: string | null; courseTitle: string; courseHash: string }>
  >([]);

  const attachManifestCourseHashes = useCallback(
    (
      courses: CourseSourceItem[],
      entries: Array<{ courseId?: string | null; courseTitle: string; courseHash: string }>
    ): CourseSourceItem[] => {
      if (entries.length === 0) return courses;
      return courses.map((c) => {
        if (c.courseHash) return c;
        const byId = entries.find((e) => e.courseId && e.courseId === c.id);
        const normTitle = normalizeLessonKey(c.cleanRootName || c.title);
        const byTitle = entries.find(
          (e) => normTitle && normalizeLessonKey(e.courseTitle) === normTitle
        );
        const match = byId || byTitle;
        return match ? { ...c, courseHash: match.courseHash } : c;
      });
    },
    []
  );

  const handleManifestCourseHashesHydrated = useCallback(
    (entries: Array<{ courseId?: string | null; courseTitle: string; courseHash: string }>) => {
      if (entries.length === 0) return;
      manifestHashesRef.current = entries;
      setLibraryCourses((prev) => attachManifestCourseHashes(prev, entries));
    },
    [attachManifestCourseHashes]
  );

  const trackStore = useQcmTrackStore({
    seriesListRef,
    setSeriesList,
    openSeriesInPassation: openAndSwitchToPassation,
    onCourseSegmentsHydrated: generationDeps.onCourseSegmentsHydrated,
    onManifestCourseHashesHydrated: handleManifestCourseHashesHydrated,
  });
  const isAnyGenerating = generation.isGenerating || trackStore.isTrackBusy;

  // Chargement initial des cours & fiches de synthèse (localStorage + références UCAD + Supabase)
  useEffect(() => {
    let cancelled = false;
    async function loadCoursesAndSummaries() {
      const seenIds = new Set<string>();
      const seenTitles = new Set<string>();
      const list: CourseSourceItem[] = [];

      const addCourse = (item: CourseSourceItem) => {
        const normTitle = normalizeCourseTitleKey(item.cleanRootName || item.title);
        if (seenIds.has(item.id) || (normTitle && seenTitles.has(normTitle))) return;
        seenIds.add(item.id);
        if (normTitle) seenTitles.add(normTitle);
        list.push({
          ...item,
          documentUnits: item.documentUnits || parseCourseContentIntoUnits(item.content),
          chapters: item.chapters || segmentCourseIntoChapters(item.title, item.content),
        });
      };

      // 1. PRIORITÉ CLOUD SUPABASE : les lignes avec PDF converti (`conversion_status = 'ready'`)
      //    passent toujours avant les anciens doublons et avant les brouillons `localStorage` (`upload_...`).
      try {
        const { data } = await untypedTable("courses")
          .select(
            "id, title, content, created_at, viewer_pdf_path, conversion_status, original_file_path"
          )
          .order("created_at", { ascending: false })
          .limit(80);
        if (!cancelled && Array.isArray(data)) {
          const rows = (data as Array<{
            id?: unknown;
            title?: unknown;
            content?: unknown;
            created_at?: string | null;
            viewer_pdf_path?: string | null;
            conversion_status?: string | null;
            original_file_path?: string | null;
          }>).slice();

          const rankRow = (r: (typeof rows)[number]) => {
            if (r.conversion_status === "ready" && r.viewer_pdf_path) return 3;
            if (r.original_file_path) return 2;
            return 1;
          };

          rows.sort((a, b) => rankRow(b) - rankRow(a));

          for (const row of rows) {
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

      // 2. Repli localStorage uniquement pour les cours absents du cloud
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

      if (!cancelled) {
        setLibraryCourses(
          attachManifestCourseHashes(filterOutTombstoned("course", list), manifestHashesRef.current)
        );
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
    if (!workspaceSeries) return selectedCourse;

    const targetNormKey = normalizeCourseTitleKey(workspaceSeries.courseRootTitle);
    const targetLessonKey = normalizeLessonKey(workspaceSeries.courseRootTitle);
    const matchesByTitle = (c: CourseSourceItem) =>
      (targetNormKey.length > 0 &&
        (normalizeCourseTitleKey(c.cleanRootName) === targetNormKey ||
          normalizeCourseTitleKey(c.title) === targetNormKey)) ||
      (targetLessonKey.length > 0 &&
        (normalizeLessonKey(c.cleanRootName) === targetLessonKey ||
          normalizeLessonKey(c.title) === targetLessonKey));

    if (workspaceSeries.trainingSourceCourseId) {
      const byId = libraryCourses.find((c) => c.id === workspaceSeries.trainingSourceCourseId);
      if (byId) {
        if (isCourseUuid(byId.id)) return byId;
        // Si l'ancienne série référençait un ID local (`upload_...`), promouvoir vers la version cloud UUID
        const upgraded = libraryCourses.find((c) => isCourseUuid(c.id) && matchesByTitle(c));
        return upgraded || byId;
      }
    }

    return (
      libraryCourses.find((c) => isCourseUuid(c.id) && matchesByTitle(c)) ||
      libraryCourses.find(matchesByTitle) ||
      selectedCourse
    );
  }, [workspaceSeries, libraryCourses, selectedCourse]);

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

  // Nettoyage des URLs Blob PDF en fin de cycle de vie
  useEffect(() => {
    const urlsRef = createdObjectUrlsRef;
    return () => {
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = [];
    };
  }, []);

  // Hydratation gratuite (0 quota) du manifeste IA v2 existant lors de la sélection d'un cours
  const manifestCheckedIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!selectedCourse || selectedCourse.segmentsHydrated) return;
    if (manifestCheckedIdsRef.current.has(selectedCourse.id)) return;
    manifestCheckedIdsRef.current.add(selectedCourse.id);

    let cancelled = false;
    void (async () => {
      const manifest = await getCourseManifestV2({
        courseHash: selectedCourse.courseHash,
        courseId: selectedCourse.id,
      });
      if (cancelled || !manifest?.found || !manifest.segments?.length) return;
      const hydratedChapters: CourseChapterBlock[] = manifest.segments.map((seg, i) => ({
        id: seg.segmentId || `seg_${i + 1}`,
        segmentId: seg.segmentId,
        index: seg.index ?? i,
        title: seg.title,
        thematicSummary: seg.thematicSummary,
        content: seg.content,
        contentHash: seg.contentHash,
        wordCount: seg.wordCount,
        factDensity: Math.max(8, Math.round(seg.wordCount / 35)),
        maxQuestions: 200,
        sourceRange: seg.sourceRange,
        recommendedInitialCount: seg.recommendedInitialCount,
        atoms: seg.atoms,
      }));
      skipChapterResetRef.current = true;
      setLibraryCourses((prev) =>
        prev.map((c) =>
          c.id === selectedCourse.id
            ? {
                ...c,
                courseHash: manifest.courseHash || c.courseHash,
                domainProfile: manifest.domain || c.domainProfile,
                documentUnits:
                  manifest.units && manifest.units.length > 0 ? manifest.units : c.documentUnits,
                chapters: hydratedChapters,
                segmentsHydrated: true,
              }
            : c
        )
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedCourse]);

  // Chargement gratuit (0 crédit) de l'aperçu Track v3 dès que le cours sélectionné possède un courseHash
  useEffect(() => {
    if (selectedCourse?.courseHash) {
      void trackStore.loadTrackOverview(selectedCourse.courseHash);
    }
  }, [selectedCourse?.courseHash, trackStore.loadTrackOverview]);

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
        const documentUnits = parseCourseContentIntoUnits(text);
        const localId = `upload_${Date.now()}`;
        const isPdfFile =
          file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        const sourceFileUrl = isPdfFile ? URL.createObjectURL(file) : undefined;
        if (sourceFileUrl) {
          createdObjectUrlsRef.current.push(sourceFileUrl);
        }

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
          documentUnits,
          sourceFileUrl,
          sourceFileMime: isPdfFile ? "application/pdf" : file.type || undefined,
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
              // Met aussi à jour localStorage avec le vrai UUID Supabase (évite qu'un ID local masque le PDF après rechargement)
              try {
                const existing = getSavedCourses();
                const updated = existing.map((c) =>
                  c.id === localId ? { ...c, id: remoteId } : c
                );
                localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(updated));
              } catch {
                // ignore storage quota
              }
              void archiveOriginalAndConvertCourse({
                userId: authData.user.id,
                courseId: remoteId,
                file,
              });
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

  // Affinage explicite du découpage sémantique IA v2 dans Studio
  const handleRefineSegments = useCallback(async () => {
    if (!selectedCourse || isRefiningSegments) return;
    setIsRefiningSegments(true);
    try {
      const res = await generation.prepareCourseSegments(selectedCourse, true);
      if (res?.chapters?.length) {
        setActiveChapterIdx(0);
        notify.success(
          `Découpage IA prêt : ${res.chapters.length} partie${res.chapters.length > 1 ? "s" : ""} équilibrée${res.chapters.length > 1 ? "s" : ""}.`
        );
      } else {
        notify.info("Découpage structurel local conservé pour ce support.");
      }
    } catch {
      notify.error("Impossible d'affiner le découpage IA pour le moment.");
    } finally {
      setIsRefiningSegments(false);
    }
  }, [selectedCourse, isRefiningSegments, generation]);

  // Lancement de génération depuis Studio
  const handleLaunchGenerate = useCallback(() => {
    if (!selectedCourse) return;
    const effectiveFolder =
      selectedFolderName.trim() ||
      selectedCourse.subject ||
      detectSpecialtyLabel(selectedCourse.title, selectedCourse.content);
    addCustomFolder(effectiveFolder);
    if (mode === "entrainement") {
      void trackStore.launchTrackSession({
        course: selectedCourse,
        chapterIndex: activeChapterIdx,
        questionCount,
        traversalOrder,
        folderName: effectiveFolder,
        selectedFormats,
        professorStyle: useAnnaleCalibration ? professorStyle : null,
      });
      return;
    }
    void generation.generateSeries({
      course: selectedCourse,
      mode,
      questionCount,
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
    trackStore,
    generation,
    mode,
    traversalOrder,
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
      if (!workspaceSeries) return;
      if (!activeSeriesCourse) {
        notify.error("Le cours d'origine de cette série est introuvable dans votre bibliothèque.");
        return;
      }
      if (workspaceSeries.trackSessionId && workspaceSeries.segmentId) {
        void trackStore.appendToTrackSession({
          series: workspaceSeries,
          course: activeSeriesCourse,
          count: customCount,
          selectedFormats,
          professorStyle: useAnnaleCalibration ? professorStyle : null,
          triggerKey: `append:${workspaceSeries.id}:${customCount}`,
        });
        return;
      }
      void generation.appendQuestionsToSeries({
        series: workspaceSeries,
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
      workspaceSeries,
      activeSeriesCourse,
      trackStore,
      generation,
      selectedFormats,
      clinicalCaseMode,
      useAnnaleCalibration,
      annaleFiles,
      professorStyle,
    ]
  );

  // Clôture synchronisée : FSRS-6 local + score /20 et réserve d'erreurs opt-in Track v3
  const handleFinishSeriesWithTrack = useCallback(() => {
    const finished = finishActiveSeries();
    if (finished?.trackSessionId && finished.userAnswers) {
      void trackStore.completeTrackSession(finished, finished.userAnswers);
    }
  }, [finishActiveSeries, trackStore]);

  // Mini-modal « Poursuivre la série » depuis le bilan final -> lance LiveGenerationOrb
  const handleContinueSeries = useCallback(
    (req: ContinueSeriesRequest) => {
      if (!workspaceSeries || !activeSeriesCourse) {
        notify.error("Le cours d'origine est introuvable pour poursuivre cette série.");
        return;
      }
      if (req.mode === "append") {
        reopenDebriefForCorrection();
        if (workspaceSeries.trackSessionId && workspaceSeries.segmentId) {
          void trackStore.appendToTrackSession({
            series: workspaceSeries,
            course: activeSeriesCourse,
            count: req.questionCount,
            selectedFormats,
            professorStyle: useAnnaleCalibration ? professorStyle : null,
            triggerKey: `append:${workspaceSeries.id}:${req.questionCount}`,
          });
          return;
        }
        void generation.appendQuestionsToSeries({
          series: workspaceSeries,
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
      if (workspaceSeries.trackSessionId && indices.length === 1) {
        void trackStore.launchTrackSession({
          course: activeSeriesCourse,
          chapterIndex: indices[0],
          questionCount: req.questionCount,
          traversalOrder: workspaceSeries.traversalOrder || "progressive",
          folderName: workspaceSeries.folderName || activeSeriesCourse.subject,
          selectedFormats,
          professorStyle: useAnnaleCalibration ? professorStyle : null,
          triggerKey: `next-part:${workspaceSeries.id}`,
        });
        return;
      }
      dismissDebrief();
      void generation.generateSeries({
        course: activeSeriesCourse,
        mode: "entrainement",
        questionCount: req.questionCount,
        chapterIndex: indices[0],
        chapterIndices: indices,
        folderName: workspaceSeries.folderName || activeSeriesCourse.subject,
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
      workspaceSeries,
      activeSeriesCourse,
      reopenDebriefForCorrection,
      dismissDebrief,
      trackStore,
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
      if (workspaceSeries?.trackSessionId) {
        void trackStore.launchTrackSession({
          course: activeSeriesCourse,
          chapterIndex: nextChapterIdx,
          questionCount: 10,
          traversalOrder: workspaceSeries.traversalOrder || "progressive",
          folderName: workspaceSeries.folderName || activeSeriesCourse.subject,
          selectedFormats,
          professorStyle: useAnnaleCalibration ? professorStyle : null,
          triggerKey: `next-part:${workspaceSeries.id}`,
        });
        return;
      }
      void generation.generateSeries({
        course: activeSeriesCourse,
        mode: "entrainement",
        questionCount: 10,
        chapterIndex: nextChapterIdx,
        folderName: workspaceSeries?.folderName || activeSeriesCourse.subject,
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
      workspaceSeries,
      activeSeriesCourse,
      trackStore,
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
    if (!workspaceSeries) return;
    const created = startMissedOnlyReview(workspaceSeries);
    if (created) {
      switchStage("reading");
    } else {
      notify.info("Toutes les questions de cette série sont déjà maîtrisées.");
    }
  }, [workspaceSeries, startMissedOnlyReview, switchStage]);

  // La progression en temps réel (generation.generationProgress) est désormais suivie
  // globalement via LiveGenerationOrb sur l'ensemble de l'application et hors-onglet.
  void generation.generationProgress;

  return (
    <CourseViewerWorkspace>
    <div className="min-h-screen bg-transparent text-foreground">
      {/* En-tête sobre : ancré statiquement tout en haut sur mobile (défile avec la page sans jamais masquer la passation), sticky sur desktop */}
      <header
        data-qcm-stage-header="true"
        className={cn(
          "relative w-full border-b border-border/80 bg-background md:sticky md:top-0 md:z-30 md:bg-background/95 md:backdrop-blur-md",
          isHeaderHidden && "pt-[env(safe-area-inset-top,0px)] md:pt-0",
          examMode && activeStage === "reading" && !showDebrief && "hidden md:block"
        )}
      >
        <div className="mx-auto flex h-11 sm:h-14 w-full max-w-[1040px] items-center justify-center px-2 sm:px-6">
          <nav
            aria-label="Sections du Constructeur QCM"
            className="grid w-full max-w-[680px] grid-cols-4 sm:grid-cols-4 gap-0.5 sm:gap-3"
          >
            {(
              [
                { id: "studio", label: "Créer", icon: PlusCircle, badge: null },
                {
                  id: "library",
                  label: "Mes séries",
                  mobileLabel: "Séries",
                  icon: Library,
                  badge: seriesList.length > 0 ? seriesList.length : null,
                },
                {
                  id: "reading",
                  label: "Passation",
                  icon: Play,
                  badge: passationRemainingBadge,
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
                  className={cn(
                    "relative inline-flex h-11 sm:h-9 items-center justify-center gap-1 sm:gap-2 rounded-none sm:rounded-xl px-1 sm:px-4 text-[12px] sm:text-sm font-medium whitespace-nowrap transition-[color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground sm:hover:bg-secondary/65"
                  )}
                >
                  {isActive && (
                    <>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-primary sm:hidden"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 hidden rounded-xl bg-card shadow-sm ring-1 ring-border/90 sm:block"
                      />
                    </>
                  )}
                  <Icon
                    className={cn(
                      "relative z-10 hidden sm:block h-4 w-4 shrink-0",
                      isActive ? "text-primary" : ""
                    )}
                    aria-hidden="true"
                  />
                  <span className="relative z-10">
                    {"mobileLabel" in tab ? (
                      <>
                        <span className="sm:hidden">{tab.mobileLabel}</span>
                        <span className="hidden sm:inline">{tab.label}</span>
                      </>
                    ) : (
                      tab.label
                    )}
                  </span>
                  {tab.badge !== null && (
                    <span
                      className={cn(
                        "relative z-10 hidden min-[375px]:inline-flex items-center justify-center rounded-full px-1.5 py-0.5 font-mono-metric text-[10px] leading-none tabular-nums",
                        isActive
                          ? "bg-primary/15 text-primary"
                          : "bg-secondary text-muted-foreground"
                      )}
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

      {/* Corps principal (conteneur div au sein de la zone principale de Layout.tsx ; largeur adaptée au split-pane synchronisé en Passation) */}
      <div
        className={
          activeStage === "reading"
            ? courseViewerOpen
              ? "mx-auto max-w-[1360px] px-4 pt-3 sm:px-6 sm:pt-6"
              : "mx-auto max-w-[1220px] px-4 pt-3 sm:px-6 sm:pt-6"
            : "mx-auto max-w-[1040px] px-4 pt-6 sm:px-6 sm:pt-8"
        }
      >
        {activeStage === "studio" && (
          <StudioComposer
            libraryCourses={libraryCourses}
            selectedCourse={selectedCourse}
            selectedCourseChapters={selectedCourseChapters}
            selectedCourseTrackOverview={
              selectedCourse?.courseHash
                ? trackStore.overviewsByHash[selectedCourse.courseHash] || null
                : null
            }
            availableFolders={availableFolders}
            selectedFolderName={selectedFolderName}
            onSelectFolderName={setSelectedFolderName}
            onCreateFolder={(name) => {
              addCustomFolder(name);
            }}
            isExtractingFile={isExtractingFile}
            extractionPct={extractionPct}
            isSegmentingCourse={isRefiningSegments}
            onRecomputeSegments={() => {
              void handleRefineSegments();
            }}
            isRefiningSegments={isRefiningSegments}
            onRefineSegments={() => {
              void handleRefineSegments();
            }}
            mode={mode}
            onModeChange={setMode}
            traversalOrder={traversalOrder}
            onTraversalOrderChange={setTraversalOrder}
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
            isGenerating={isAnyGenerating}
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
            isGenerating={isAnyGenerating}
            isTriggerSpinning={trackStore.isTriggerSpinning}
            isTriggerDisabled={(key, allowSecondOrb) =>
              generation.isGenerating || trackStore.isTriggerDisabled(key, allowSecondOrb)
            }
            trackOverviewsByHash={trackStore.overviewsByHash}
            onLoadCourseTrackOverview={trackStore.loadTrackOverview}
            onGenerateTrackSession={(req) => {
              skipChapterResetRef.current = true;
              setSelectedCourseId(req.course.id);
              setActiveChapterIdx(req.chapterIndex);
              void trackStore.launchTrackSession({
                course: req.course,
                chapterIndex: req.chapterIndex,
                questionCount: req.questionCount,
                traversalOrder: req.traversalOrder,
                folderName: req.folderName,
                selectedFormats,
                professorStyle: useAnnaleCalibration ? professorStyle : null,
                injectMissedCount: req.injectMissedCount,
                missedOnlyMode: req.missedOnlyMode,
                triggerKey: req.triggerKey,
              });
            }}
            onStartNextCoverageCycle={(req) => {
              void trackStore.startNextCoverageCycle({
                course: req.course,
                chapterIndex: req.chapterIndex,
                traversalOrder: req.traversalOrder,
                launchFirstSessionCount: req.questionCount,
                folderName: req.folderName,
                triggerKey: req.triggerKey,
              });
            }}
            onOpenTrackSession={(req) => {
              void trackStore.openHistoricalSession(req);
            }}
            onRenameTrackSession={(sessionId, courseHash, nextTitle) =>
              trackStore.renameHistoricalSession(sessionId, courseHash, nextTitle)
            }
            onDeleteTrackSession={(sessionId, courseHash) =>
              trackStore.deleteHistoricalSession(sessionId, courseHash)
            }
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
          (workspaceSeries ? (
            <PassationWorkspace
              series={workspaceSeries}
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
              isGenerating={isAnyGenerating}
              isTriggerSpinning={trackStore.isTriggerSpinning}
              isTriggerDisabled={(key, allowSecondOrb) =>
                generation.isGenerating || trackStore.isTriggerDisabled(key, allowSecondOrb)
              }
              isExportingPdf={exportingPdfId === workspaceSeries.id}
              onFocusIndexChange={setFocusedQuestionIndex}
              onLayoutChange={setPassationLayout}
              onToggleExamMode={handleToggleExamMode}
              onPickOption={pickOption}
              onToggleStrike={toggleStrikeOption}
              onRevealHint={revealHint}
              onValidateQuestion={validateQuestion}
              onRetryQuestion={retryQuestion}
              onLogErrorCause={logErrorCause}
              onFinishSeries={handleFinishSeriesWithTrack}
              onStartNextCoverageCycle={
                activeSeriesCourse && typeof workspaceSeries.trainingChapterIndex === "number"
                  ? (order, count) => {
                      void trackStore.startNextCoverageCycle({
                        course: activeSeriesCourse,
                        chapterIndex: workspaceSeries.trainingChapterIndex!,
                        traversalOrder: order,
                        launchFirstSessionCount: count,
                        folderName: workspaceSeries.folderName || activeSeriesCourse.subject,
                        triggerKey: `part:${workspaceSeries.segmentId || workspaceSeries.id}`,
                      });
                    }
                  : undefined
              }
              onLaunchOptInMissedSession={
                activeSeriesCourse && typeof workspaceSeries.trainingChapterIndex === "number"
                  ? (missedOnly, injectCount) => {
                      void trackStore.launchTrackSession({
                        course: activeSeriesCourse,
                        chapterIndex: workspaceSeries.trainingChapterIndex!,
                        questionCount: missedOnly ? Math.min(15, injectCount) : 10,
                        traversalOrder: workspaceSeries.traversalOrder || "progressive",
                        folderName: workspaceSeries.folderName || activeSeriesCourse.subject,
                        missedOnlyMode: missedOnly,
                        injectMissedCount: missedOnly ? 0 : injectCount,
                        triggerKey: `part:${workspaceSeries.segmentId || workspaceSeries.id}`,
                      });
                    }
                  : undefined
              }
              onExitDebrief={reopenDebriefForCorrection}
              onRedirectToLibrary={() => {
                dismissDebrief();
                switchStage("library");
              }}
              onAppendQuestions={handleAppendQuestions}
              onContinueSeries={handleContinueSeries}
              onAdvanceNextChapter={handleAdvanceNextChapter}
              onReviewMissed={handleReviewMissed}
              onResetSeries={() => {
                resetSeriesAnswers(workspaceSeries.id);
                notify.info("Série remise à zéro : réponses effacées et propositions mélangées.");
              }}
              onExportPdf={() => {
                void handleExportPdf(workspaceSeries);
              }}
              onGoToStudio={() => {
                dismissDebrief();
                switchStage("studio");
              }}
              onCourseViewerOpenChange={setCourseViewerOpen}
            />
          ) : (
            <div className="mx-auto max-w-[640px] py-16 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="font-display text-[22px] font-semibold tracking-tight text-foreground">
                Aucune passation en cours
              </h2>
              <p className="mx-auto mt-2 max-w-[400px] text-sm text-muted-foreground">
                Générez une nouvelle série depuis « Créer » ou ouvrez une leçon dans « Mes séries ».
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => switchStage("studio")}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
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
    </CourseViewerWorkspace>
  );
};

export default ConstructeurQCM;

export {
  ConstructeurQCM as QuizWorkspace,
  ConstructeurQCM as QuizBuilder,
  ConstructeurQCM as QuizConstructor,
};
