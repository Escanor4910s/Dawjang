// src/pages/ExamenBlanc.tsx
// ============================================================================
// EXAMEN BLANC — Atelier de Composition · Archives & Copies · Salle d'Épreuve
// Direction artistique 2026 (Plus Jakarta Sans · JetBrains Mono · Atkinson Hyperlegible Next)
// ============================================================================
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { get as idbGet, set as idbSet } from "idb-keyval";
import { motion, AnimatePresence } from "framer-motion";
import {
  Upload,
  Download,
  Trash2,
  Clock,
  Play,
  Pause,
  ArrowUpDown,
  Plus,
  BookOpen,
  ChevronRight,
  ChevronDown,
  Loader2,
  Library as LibraryIcon,
  RotateCcw,
  Square,
  Fingerprint,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Eye,
  SlidersHorizontal,
  Layers,
  Award,
  ArrowRight,
  Check,
  X,
  HelpCircle,
  Compass,
  Flag,
  Keyboard,
} from "lucide-react";
import { ThemeToolbar, type EbThemeId } from "@/components/examen-blanc/ThemeToolbar";
import { CorpusHealthDrawer } from "@/components/examen-blanc/CorpusHealthDrawer";
import { HighlightableVignette } from "@/components/examen-blanc/HighlightableVignette";
import { DebriefAnalytics } from "@/components/examen-blanc/DebriefAnalytics";
import { useToast } from "@/hooks/use-toast";
import { notify } from "@/lib/notificationHub";
import { recordStudyAction } from "@/hooks/useGamification";
import { useFileReader } from "@/hooks/useFileReader";
import { exportQuizToPDF } from "@/utils/pdfExport";
import type { QuizData } from "@/utils/QuizPDF";
import { getSavedCourses, type StoredCourse } from "@/pages/Library";
import { getSavedStudentProfile } from "@/lib/studentProfile";
import {
  EB_FORMAT_LABELS,
  EB_FORMAT_SHORT_LABELS,
  buildLesson,
  buildExamDesign,
  cleanLessonTitle,
  computeAnnaleProgramGaps,
  computeCorpusAnalysis,
  computeScore,
  estimateExamDurationMin,
  flagDuplicateLessons,
  formatSessionDate,
  generateExamBlanc,
  getInfiniteMemoryStats,
  getObservedLessonFrequency,
  loadInfiniteMemoryLedger,
  resetInfiniteMemoryLedger,
  isCachedAnnaleCrossContaminated,
  isItemCorrect,
  loadSessions,
  loadSessionsAsync,
  normalizeText,
  runDeepAnalysis,
  saveSessions,
  saveSessionsAsync,
  sessionToPdfQuestions,
  sizeLabelOf,
  rescueFileReadLocally,
  type AnalysisProgress,
  type CorpusAnalysis,
  type EBAnnale,
  type EBFormat,
  type EBItem,
  type EBLesson,
  type ExamSession,
} from "@/lib/examenBlancEngine";
import { detectSubjectsInExamText } from "@/lib/disciplineProfileEngine";

const STUDIO_KEY = "dawjang_eb_studio_v4_pure_universal";
const DURATION_CHOICES = [30, 45, 60, 90, 120, 180];
const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface SubjectWorkspaceSnapshot {
  ue: string;
  subject: string;
  durationMin: number;
  lessons: EBLesson[];
  analysis: CorpusAnalysis | null;
  analysisSignature: string;
  selectedLessonIds: string[];
  customQuota: number | null;
  step1Validated?: boolean;
  step2Validated?: boolean;
  analysisValidated?: boolean;
  updatedAt: number;
}

interface PersistedStudioState {
  ue?: string;
  subject?: string;
  durationMin?: number;
  selectedLessonIds?: string[];
  lessons?: EBLesson[];
  annales?: EBAnnale[];
  analysis?: CorpusAnalysis | null;
  analysisSignature?: string;
  customQuota?: number | null;
  subjectWorkspaces?: Record<string, SubjectWorkspaceSnapshot>;
  ueAnnalesByUe?: Record<string, EBAnnale[]>;
}

const normalizeWsPart = (val: string): string =>
  String(val || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");

const buildSubjectWorkspaceKey = (ue: string, subject: string): string =>
  `${normalizeWsPart(ue) || "_ue"}::${normalizeWsPart(subject) || "_subject"}`;

const buildUePoolKey = (ue: string): string => normalizeWsPart(ue) || "_ue";

const formatClock = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const detectYearFromName = (name: string) => (/\b(20[012]\d)\b/.exec(name) || [])[1] || "";

const sanitizeSizeBadge = (label: string) =>
  String(label || "")
    .replace(/Vision IA/gi, "Lecture optique")
    .replace(/OCR IA/gi, "Lecture optique");

export const ExamenBlanc: React.FC = () => {
  const { toast } = useToast();
  const { readFile, readingProgress } = useFileReader();

  const [activeView, setActiveView] = useState<"studio" | "library" | "exam">("studio");
  const [ueInput, setUeInput] = useState("");
  const [subjectInput, setSubjectInput] = useState("");
  const [durationMin, setDurationMin] = useState(60);

  const [lessons, setLessons] = useState<EBLesson[]>([]);
  const [annales, setAnnales] = useState<EBAnnale[]>([]);
  const [analysis, setAnalysis] = useState<CorpusAnalysis | null>(null);
  const [analysisSignature, setAnalysisSignature] = useState("");
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);
  const [probSortOrder, setProbSortOrder] = useState<"desc" | "asc">("desc");
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [expandedExamId, setExpandedExamId] = useState<string | null>(null);
  const [showDnaModal, setShowDnaModal] = useState(false);

  const [customQuota, setCustomQuota] = useState<number | null>(null);
  const [forceOpticalScan, setForceOpticalScan] = useState(false);
  const [dragTarget, setDragTarget] = useState<"courses" | "annales" | null>(null);
  const [sidebarBoundaryLeft, setSidebarBoundaryLeft] = useState(0);

  // Partitionnement multi-matières par couple (UE, Matière) et annales partagées par UE
  const [subjectWorkspaces, setSubjectWorkspaces] = useState<Record<string, SubjectWorkspaceSnapshot>>({});
  const [ueAnnalesByUe, setUeAnnalesByUe] = useState<Record<string, EBAnnale[]>>({});
  const activeWorkspaceKeyRef = useRef<string>("");
  const activeUeKeyRef = useRef<string>("");
  const activeOwnerSubjectRef = useRef<{ ue: string; subject: string }>({ ue: "", subject: "" });

  const [isReading, setIsReading] = useState(false);
  const [batchFileProgress, setBatchFileProgress] = useState<{
    current: number;
    total: number;
    name: string;
  } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState<AnalysisProgress | null>(null);
  const cancelRef = useRef(false);

  const [sessions, setSessions] = useState<ExamSession[]>(() => loadSessions());
  const [infiniteStats, setInfiniteStats] = useState(() => getInfiniteMemoryStats());
  const sessionsHydratedRef = useRef(false);
  const studioHydratedRef = useRef(false);
  const studentProfile = useMemo(() => getSavedStudentProfile(), []);
  const [activeSession, setActiveSession] = useState<ExamSession | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [correctionMode, setCorrectionMode] = useState(false);
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [timerRemainingSec, setTimerRemainingSec] = useState(60 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerDetached, setTimerDetached] = useState(false);

  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);

  // Thème 2026 (Studio Lumière / Obsidienne / Sépia Calme) + Police Atkinson Hyperlegible + UX AMBOSS/UWorld
  const [ebTheme, setEbTheme] = useState<EbThemeId>(() => {
    try {
      const saved = localStorage.getItem("dawjang_eb_theme_v1");
      if (saved === "lumiere" || saved === "obsidienne" || saved === "sepia") return saved;
    } catch {
      // ignore
    }
    return "lumiere";
  });
  const [atkinsonEnabled, setAtkinsonEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem("dawjang_eb_atkinson_v1") === "1";
    } catch {
      return false;
    }
  });
  const [eliminatedOptions, setEliminatedOptions] = useState<Record<string, string[]>>({});
  const [flaggedItemIds, setFlaggedItemIds] = useState<Set<string>>(() => new Set());
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);

  const handleEbThemeChange = useCallback((next: EbThemeId) => {
    setEbTheme(next);
    try {
      localStorage.setItem("dawjang_eb_theme_v1", next);
    } catch {
      // ignore
    }
  }, []);

  const handleToggleAtkinson = useCallback(() => {
    setAtkinsonEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("dawjang_eb_atkinson_v1", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleOptionElimination = useCallback((itemId: string, letter: string) => {
    setEliminatedOptions((prev) => {
      const curr = prev[itemId] || [];
      const next = curr.includes(letter) ? curr.filter((l) => l !== letter) : [...curr, letter];
      return { ...prev, [itemId]: next };
    });
  }, []);

  const toggleFlagItem = useCallback((itemId: string) => {
    setFlaggedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }, []);
  const [libraryCourses, setLibraryCourses] = useState<StoredCourse[]>([]);
  const [libraryPicked, setLibraryPicked] = useState<string[]>([]);

  const pageRootRef = useRef<HTMLDivElement>(null);
  const originStationRef = useRef<HTMLDivElement>(null);
  const coursesInputRef = useRef<HTMLInputElement>(null);
  const annalesInputRef = useRef<HTMLInputElement>(null);

  // Calcule en temps réel la ligne de séparation entre la Sidebar et la page (<main>)
  useEffect(() => {
    const getAnchorEl = () =>
      (pageRootRef.current?.closest("main") as HTMLElement | null) || pageRootRef.current;

    const updateSidebarBoundary = () => {
      const anchorEl = getAnchorEl();
      if (!anchorEl) return;
      const rect = anchorEl.getBoundingClientRect();
      setSidebarBoundaryLeft(Math.max(0, Math.floor(rect.left)));
    };

    updateSidebarBoundary();
    const anchorEl = getAnchorEl();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateSidebarBoundary) : null;
    if (ro) {
      if (anchorEl) ro.observe(anchorEl);
      if (pageRootRef.current && pageRootRef.current !== anchorEl) ro.observe(pageRootRef.current);
      if (document.body) ro.observe(document.body);
    }
    window.addEventListener("resize", updateSidebarBoundary, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateSidebarBoundary);
    };
  }, [activeView, leftDrawerOpen]);

  // ------------------------------------------------------------------ persistance IndexedDB
  useEffect(() => {
    (async () => {
      try {
        const [idbState, idbSessions] = await Promise.all([
          idbGet<PersistedStudioState>(STUDIO_KEY),
          loadSessionsAsync(),
        ]);
        if (idbSessions.length > 0) {
          setSessions(idbSessions);
        }
        const loadedLedger = await loadInfiniteMemoryLedger();
        setInfiniteStats(getInfiniteMemoryStats(loadedLedger));
        const rawFallback = localStorage.getItem(STUDIO_KEY);
        const s: PersistedStudioState | null =
          idbState || (rawFallback ? (JSON.parse(rawFallback) as PersistedStudioState) : null);
        if (!s) return;

        const loadedUe = s.ue || "";
        const loadedSubject = s.subject || "";
        setUeInput(loadedUe);
        setSubjectInput(loadedSubject);
        setDurationMin(s.durationMin || 60);
        const loadedLessons = Array.isArray(s.lessons) ? s.lessons : [];
        setLessons(loadedLessons);
        const cleanLoadedAnnales = Array.isArray(s.annales)
          ? s.annales
              .filter((a) => !isCachedAnnaleCrossContaminated(a?.title || "", a?.rawText || ""))
              .map((a) => ({ ...a, sizeLabel: sanitizeSizeBadge(a.sizeLabel) }))
          : [];
        setAnnales(cleanLoadedAnnales);
        setAnalysis(s.analysis || null);
        setAnalysisSignature(s.analysisSignature || "");
        setSelectedLessonIds(Array.isArray(s.selectedLessonIds) ? s.selectedLessonIds : []);
        if (typeof s.customQuota === "number") setCustomQuota(s.customQuota);

        if (s.subjectWorkspaces && typeof s.subjectWorkspaces === "object") {
          setSubjectWorkspaces(s.subjectWorkspaces);
        }
        if (s.ueAnnalesByUe && typeof s.ueAnnalesByUe === "object") {
          const cleanedPools: Record<string, EBAnnale[]> = {};
          for (const [k, list] of Object.entries(s.ueAnnalesByUe)) {
            if (Array.isArray(list)) {
              cleanedPools[k] = list
                .filter((a) => !isCachedAnnaleCrossContaminated(a?.title || "", a?.rawText || ""))
                .map((a) => ({ ...a, sizeLabel: sanitizeSizeBadge(a.sizeLabel) }));
            }
          }
          setUeAnnalesByUe(cleanedPools);
        }
        if (loadedSubject.trim()) {
          activeWorkspaceKeyRef.current = buildSubjectWorkspaceKey(loadedUe, loadedSubject);
          activeUeKeyRef.current = buildUePoolKey(loadedUe);
          activeOwnerSubjectRef.current = { ue: loadedUe, subject: loadedSubject };
        }
      } catch (err) {
        console.warn("[ExamenBlanc] Erreur chargement IndexedDB:", err);
      } finally {
        sessionsHydratedRef.current = true;
        studioHydratedRef.current = true;
      }
    })();
  }, []);

  useEffect(() => {
    if (!studioHydratedRef.current) return;
    const t = setTimeout(async () => {
      const currentKey =
        activeWorkspaceKeyRef.current &&
        activeWorkspaceKeyRef.current === buildSubjectWorkspaceKey(ueInput, subjectInput)
          ? activeWorkspaceKeyRef.current
          : "";
      const currentUeKey = activeUeKeyRef.current || buildUePoolKey(ueInput);
      const nextWorkspaces: Record<string, SubjectWorkspaceSnapshot> = { ...subjectWorkspaces };
      if (currentKey && subjectInput.trim()) {
        nextWorkspaces[currentKey] = {
          ue: ueInput.trim(),
          subject: subjectInput.trim(),
          durationMin,
          lessons,
          analysis,
          analysisSignature,
          selectedLessonIds,
          customQuota,
          step1Validated: true,
          step2Validated: lessons.length > 0,
          analysisValidated: true,
          updatedAt: Date.now(),
        };
      }
      const nextUeAnnales: Record<string, EBAnnale[]> = { ...ueAnnalesByUe };
      if (annales.length > 0 || nextUeAnnales[currentUeKey]) {
        nextUeAnnales[currentUeKey] = annales;
      }

      const full: PersistedStudioState = {
        ue: ueInput,
        subject: subjectInput,
        durationMin,
        selectedLessonIds,
        lessons,
        annales,
        analysis,
        analysisSignature,
        customQuota,
        subjectWorkspaces: nextWorkspaces,
        ueAnnalesByUe: nextUeAnnales,
      };
      try {
        await idbSet(STUDIO_KEY, full);
      } catch (err) {
        console.warn("[ExamenBlanc] Erreur sauvegarde IndexedDB:", err);
      }
      try {
        localStorage.setItem(
          STUDIO_KEY + "_meta",
          JSON.stringify({
            ue: ueInput,
            subject: subjectInput,
            durationMin,
            lessonCount: lessons.length,
            annaleCount: annales.length,
            selectedCount: selectedLessonIds.length,
            customQuota,
          })
        );
      } catch {
        /* ignore localStorage quota */
      }
    }, 500);
    return () => clearTimeout(t);
  }, [
    ueInput,
    subjectInput,
    durationMin,
    lessons,
    annales,
    analysis,
    analysisSignature,
    selectedLessonIds,
    customQuota,
    subjectWorkspaces,
    ueAnnalesByUe,
  ]);

  useEffect(() => {
    if (!sessionsHydratedRef.current) return;
    void saveSessionsAsync(sessions);
    saveSessions(sessions);
  }, [sessions]);

  // ------------------------------------------------------------------ dérivés & calibrage instantané
  const activeLessons = useMemo(() => flagDuplicateLessons(lessons), [lessons]);
  const usableLessons = useMemo(
    () => activeLessons.filter((l) => !l.duplicateOf),
    [activeLessons]
  );

  const currentSignature = useMemo(
    () =>
      JSON.stringify([
        ueInput.trim().toLowerCase(),
        subjectInput.trim().toLowerCase(),
        lessons.map((l) => `${l.id}:${l.wordCount}`),
        annales.map((a) => `${a.id}:${a.wordCount}`),
      ]),
    [ueInput, subjectInput, lessons, annales]
  );

  const workspacePendingSwitch =
    Boolean(activeWorkspaceKeyRef.current) &&
    Boolean(subjectInput.trim()) &&
    lessons.length > 0 &&
    activeWorkspaceKeyRef.current !== buildSubjectWorkspaceKey(ueInput, subjectInput);

  // Calibrage local instantané (< 15 ms, 0 jeton) dès que des cours et une matière sont présents
  useEffect(() => {
    if (!studioHydratedRef.current) return;
    if (analyzing || generating || workspacePendingSwitch) return;
    const trimmedSubject = subjectInput.trim();
    if (!trimmedSubject || usableLessons.length === 0) return;
    if (analysis && analysisSignature === currentSignature) return;

    const timer = setTimeout(() => {
      const localResult = computeCorpusAnalysis(trimmedSubject, activeLessons, annales);
      setAnalysis(localResult);
      setAnalysisSignature(currentSignature);

      const targetQuota = Math.max(
        1,
        Math.min(
          customQuota !== null && customQuota > 0 ? customQuota : localResult.quota || 1,
          usableLessons.length
        )
      );

      setSelectedLessonIds((prev) => {
        const validPrev = prev.filter((id) => usableLessons.some((l) => l.id === id));
        if (validPrev.length > 0) return validPrev.slice(0, targetQuota);
        return [...localResult.lessonStats]
          .sort(
            (a, b) =>
              (getObservedLessonFrequency(b) ?? -1) - (getObservedLessonFrequency(a) ?? -1) ||
              b.totalQcm - a.totalQcm
          )
          .slice(0, targetQuota)
          .map((st) => st.lessonId);
      });
    }, 120);

    return () => clearTimeout(timer);
  }, [
    subjectInput,
    usableLessons,
    activeLessons,
    annales,
    currentSignature,
    analysis,
    analysisSignature,
    customQuota,
    analyzing,
    generating,
    workspacePendingSwitch,
  ]);

  const analysisStale = !!analysis && analysisSignature !== currentSignature;

  const quota = useMemo(() => {
    const usableCount = Math.max(1, usableLessons.length);
    if (customQuota !== null && customQuota > 0) return Math.min(customQuota, usableCount);
    if (!analysis) return Math.min(4, usableCount);
    return Math.max(1, Math.min(analysis.quota || 1, usableCount));
  }, [analysis, customQuota, usableLessons.length]);

  const quotaReached = usableLessons.length > 0 && quota > 0 && selectedLessonIds.length >= quota;

  const planPreview = useMemo(() => {
    if (!analysis || analysisStale || !selectedLessonIds.length) return { design: null, error: "" };
    try {
      return { design: buildExamDesign(analysis, selectedLessonIds), error: "" };
    } catch (error) {
      return {
        design: null,
        error: error instanceof Error ? error.message : "Plan d’épreuve inexploitable.",
      };
    }
  }, [analysis, analysisStale, selectedLessonIds]);

  const programGaps = useMemo(() => {
    const selectedLessons = usableLessons.filter((l) => selectedLessonIds.includes(l.id));
    if (!selectedLessons.length) return [];
    if (analysis && !analysisStale && analysis.exams.length > 0) {
      return computeAnnaleProgramGaps(analysis.exams, selectedLessons);
    }
    if (annales.length > 0) {
      return computeAnnaleProgramGaps(annales, selectedLessons);
    }
    return [];
  }, [analysis, analysisStale, annales, usableLessons, selectedLessonIds]);

  const selectMostFrequentLessons = useCallback(() => {
    if (!analysis || quota <= 0) return;
    const topIds = [...analysis.lessonStats]
      .sort(
        (a, b) =>
          (getObservedLessonFrequency(b) ?? -1) - (getObservedLessonFrequency(a) ?? -1) ||
          b.totalQcm - a.totalQcm
      )
      .slice(0, quota)
      .map((st) => st.lessonId);
    setSelectedLessonIds(topIds);
    toast({
      title: `${topIds.length} chapitre(s) retenu(s)`,
      description:
        "Sélection établie selon la fréquence relevée dans les annales disponibles.",
    });
  }, [analysis, quota, toast]);

  const rankedLessons = useMemo(() => {
    if (!analysis) return [];
    const list = analysis.lessonStats.map((stat) => ({
      ...stat,
      percent: getObservedLessonFrequency(stat),
    }));
    return probSortOrder === "desc" ? list : [...list].reverse();
  }, [analysis, probSortOrder]);

  const examStats = useMemo(() => {
    if (!activeSession) return { found: 0, wrong: 0, total: 0, answered: 0, remaining: 0, pct: 0 };
    const s = computeScore(activeSession.blocks, answers);
    return { ...s, pct: s.total ? Math.round((s.answered / s.total) * 100) : 0 };
  }, [activeSession, answers]);

  const revealed = correctionMode || !!activeSession?.finished;

  const persistTimerForActive = useCallback(
    (sec: number) => {
      if (!activeSession || activeSession.finished) return;
      setActiveSession((curr) => (curr ? { ...curr, timerRemainingSec: sec } : curr));
      setSessions((prev) =>
        prev.map((x) => (x.id === activeSession.id ? { ...x, timerRemainingSec: sec } : x))
      );
    },
    [activeSession]
  );

  // ------------------------------------------------------------------ minuteur
  useEffect(() => {
    if (activeView !== "exam" || !timerRunning) return;
    const id = setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          persistTimerForActive(0);
          toast({
            title: "Temps réglementaire écoulé",
            description: "Le chronomètre est arrivé à terme. Vous pouvez clôturer votre copie.",
          });
          return 0;
        }
        const next = prev - 1;
        if (next % 5 === 0) persistTimerForActive(next);
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [activeView, timerRunning, toast, persistTimerForActive]);

  useEffect(() => {
    if (activeView !== "exam") {
      setTimerDetached(false);
      return;
    }
    const onScroll = () => {
      if (!originStationRef.current) return;
      const rect = originStationRef.current.getBoundingClientRect();
      setTimerDetached(rect.bottom < 72);
    };
    onScroll();
    const mainScrollEl = originStationRef.current?.closest("main");
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    mainScrollEl?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      mainScrollEl?.removeEventListener("scroll", onScroll);
    };
  }, [activeView, activeSession]);

  // ------------------------------------------------------------------ imports haute vitesse
  const ingestFiles = async (files: FileList | File[] | null, target: "courses" | "annales") => {
    const fileArray = files ? Array.from(files) : [];
    if (fileArray.length === 0) return;

    if (target === "courses" && workspacePendingSwitch) {
      switchOrInitSubjectWorkspace(ueInput, subjectInput);
    }

    setIsReading(true);
    let ok = 0;
    const failed: Array<{ name: string; reason: string }> = [];
    const newLessons: EBLesson[] = [];
    const newAnnales: EBAnnale[] = [];

    // Parallélisme x4 avec voie rapide vectorielle par défaut (instantané sur les PDF natifs)
    const FILE_CONCURRENCY = 4;

    for (let fIdx = 0; fIdx < fileArray.length; fIdx += FILE_CONCURRENCY) {
      const slice = fileArray.slice(fIdx, fIdx + FILE_CONCURRENCY);
      setBatchFileProgress({
        current: Math.min(fileArray.length, fIdx + slice.length),
        total: fileArray.length,
        name: slice.map((f) => f.name).join(" · "),
      });

      await Promise.all(
        slice.map(async (file, offset) => {
          try {
            let res: {
              success: boolean;
              content: string;
              usedVision?: boolean;
              usedLocalOcr?: boolean;
              error?: string;
            };
            let threwException = false;
            try {
              res = await readFile(file, {
                mode: target,
                forceFullExtraction: forceOpticalScan,
                stripHandwrittenCorrections: target === "annales",
              });
            } catch (readErr: unknown) {
              threwException = true;
              res = {
                success: false,
                content: "",
                error: readErr instanceof Error ? readErr.message : "Erreur de lecture",
              };
            }

            if (threwException && (!res.success || !res.content || res.content.trim().length < 20)) {
              const rescued = await rescueFileReadLocally(file, target);
              if (rescued.success && rescued.content.trim().length >= 20) {
                res = {
                  success: true,
                  content: rescued.content,
                  usedVision: rescued.usedVision,
                };
              }
            }

            if (!res.success || !res.content || res.content.trim().length < 20) {
              failed.push({
                name: file.name,
                reason: res.error || "Document illisible",
              });
              return;
            }

            const id = `${target === "courses" ? "c" : "a"}-${Date.now()}-${
              fIdx + offset
            }-${Math.random().toString(36).slice(2, 7)}`;

            if (target === "courses") {
              newLessons.push(buildLesson(id, file.name, res.content, file.size, subjectInput));
            } else {
              newAnnales.push({
                id,
                title: file.name,
                rawText: res.content,
                year: detectYearFromName(file.name),
                wordCount: res.content.split(/\s+/).filter(Boolean).length,
                sizeLabel: `${sizeLabelOf(file.size)}${
                  res.usedVision
                    ? " · Lecture optique"
                    : res.usedLocalOcr
                    ? " · OCR local"
                    : " · Vectoriel"
                }`,
              });
            }
            ok++;
          } catch (err: unknown) {
            failed.push({
              name: file.name,
              reason: err instanceof Error ? err.message : "Erreur d'extraction",
            });
          }
        })
      );
    }

    if (subjectInput.trim() && !activeWorkspaceKeyRef.current) {
      activeWorkspaceKeyRef.current = buildSubjectWorkspaceKey(ueInput, subjectInput);
      activeUeKeyRef.current = buildUePoolKey(ueInput);
      activeOwnerSubjectRef.current = { ue: ueInput.trim(), subject: subjectInput.trim() };
    }

    if (newLessons.length > 0) {
      setLessons((prev) => flagDuplicateLessons([...prev, ...newLessons]));
      if (!subjectInput.trim() && newLessons.length === 1) {
        // Garde le champ libre pour l'étudiant tout en indexant immédiatement le cours
      }
    }
    if (newAnnales.length > 0) {
      setAnnales((prev) => {
        const seen = new Set(
          prev.map((a) => `${normalizeText(a.title)}__${a.wordCount}__${(a.rawText || "").slice(0, 60)}`)
        );
        const uniqueIncoming = newAnnales.filter((a) => {
          const sig = `${normalizeText(a.title)}__${a.wordCount}__${(a.rawText || "").slice(0, 60)}`;
          if (seen.has(sig)) return false;
          seen.add(sig);
          return true;
        });
        return uniqueIncoming.length ? [...prev, ...uniqueIncoming] : prev;
      });
    }

    if (coursesInputRef.current) coursesInputRef.current.value = "";
    if (annalesInputRef.current) annalesInputRef.current.value = "";
    setIsReading(false);
    setBatchFileProgress(null);

    if (ok > 0) {
      toast({
        title: `${ok} document${ok > 1 ? "s" : ""} indexé${ok > 1 ? "s" : ""}`,
        description:
          target === "courses"
            ? "Référentiel de cours indexé et prêt pour le calibrage."
            : "Annales transcrites et intégrées à la matrice docimologique.",
      });
    }
    if (failed.length > 0) {
      toast({
        title: "Document(s) non exploitable(s)",
        description: failed.map((f) => `${f.name} (${f.reason})`).join(", "),
        variant: "destructive",
      });
    }
  };

  const openLibraryPicker = () => {
    try {
      const saved = getSavedCourses();
      setLibraryCourses(
        Array.isArray(saved) ? saved.filter((c) => Boolean(c?.title && c?.content)) : []
      );
    } catch {
      setLibraryCourses([]);
    }
    setLibraryPicked([]);
    setLibraryPickerOpen(true);
  };

  const importFromLibrary = () => {
    const picked = libraryCourses.filter((c) => libraryPicked.includes(c.id));
    const built = picked.map((c) =>
      buildLesson(`lib-${c.id}`, c.title, c.content, c.content.length, subjectInput)
    );
    setLessons((prev) =>
      flagDuplicateLessons([...prev.filter((p) => !built.some((b) => b.id === p.id)), ...built])
    );
    if (!subjectInput.trim() && picked[0]?.subject) {
      const autoSubj = picked[0].subject.trim();
      setSubjectInput(autoSubj);
      activeWorkspaceKeyRef.current = buildSubjectWorkspaceKey(ueInput, autoSubj);
      activeUeKeyRef.current = buildUePoolKey(ueInput);
      activeOwnerSubjectRef.current = { ue: ueInput.trim(), subject: autoSubj };
    }
    setLibraryPickerOpen(false);
    if (built.length > 0) {
      toast({ title: `${built.length} chapitre(s) importé(s) depuis votre bibliothèque` });
    }
  };

  // Partitionnement strict par (UE, Matière)
  const switchOrInitSubjectWorkspace = useCallback(
    (nextUeRaw: string, nextSubjectRaw: string) => {
      const nextUe = nextUeRaw.trim();
      const nextSubject = nextSubjectRaw.trim();
      if (!nextSubject) return;

      const targetKey = buildSubjectWorkspaceKey(nextUe, nextSubject);
      const targetUeKey = buildUePoolKey(nextUe);
      const outgoingKey = activeWorkspaceKeyRef.current;
      const outgoingUeKey = activeUeKeyRef.current || buildUePoolKey(activeOwnerSubjectRef.current.ue);
      const outgoingOwner = activeOwnerSubjectRef.current;

      const updatedWorkspaces: Record<string, SubjectWorkspaceSnapshot> = { ...subjectWorkspaces };
      if (
        outgoingKey &&
        outgoingOwner.subject.trim() &&
        outgoingKey !== targetKey &&
        (lessons.length > 0 || analysis)
      ) {
        updatedWorkspaces[outgoingKey] = {
          ue: outgoingOwner.ue.trim(),
          subject: outgoingOwner.subject.trim(),
          durationMin,
          lessons,
          analysis,
          analysisSignature,
          selectedLessonIds,
          customQuota,
          step1Validated: true,
          step2Validated: lessons.length > 0,
          analysisValidated: true,
          updatedAt: Date.now(),
        };
      }

      const updatedUeAnnales: Record<string, EBAnnale[]> = { ...ueAnnalesByUe };
      if (annales.length > 0 || updatedUeAnnales[outgoingUeKey]) {
        updatedUeAnnales[outgoingUeKey] = annales;
      }

      setSubjectWorkspaces(updatedWorkspaces);
      setUeAnnalesByUe(updatedUeAnnales);

      if (outgoingKey !== targetKey) {
        const savedTarget = updatedWorkspaces[targetKey];
        if (savedTarget) {
          setLessons(savedTarget.lessons || []);
          setAnalysis(savedTarget.analysis || null);
          setAnalysisSignature(savedTarget.analysisSignature || "");
          setSelectedLessonIds(savedTarget.selectedLessonIds || []);
          setCustomQuota(savedTarget.customQuota ?? null);
          if (savedTarget.durationMin) setDurationMin(savedTarget.durationMin);
        } else if (outgoingKey) {
          setLessons([]);
          setAnalysis(null);
          setAnalysisSignature("");
          setSelectedLessonIds([]);
          setCustomQuota(null);
        }

        if (targetUeKey !== outgoingUeKey) {
          setAnnales(updatedUeAnnales[targetUeKey] || []);
        }
        setExpandedLessonId(null);
        setExpandedExamId(null);
      }

      setUeInput(nextUe);
      setSubjectInput(nextSubject);
      activeWorkspaceKeyRef.current = targetKey;
      activeUeKeyRef.current = targetUeKey;
      activeOwnerSubjectRef.current = { ue: nextUe, subject: nextSubject };
    },
    [
      subjectWorkspaces,
      ueAnnalesByUe,
      lessons,
      annales,
      analysis,
      analysisSignature,
      selectedLessonIds,
      customQuota,
      durationMin,
    ]
  );

  // Détection automatique des disciplines sœurs dans l'UE
  // Détection coûteuse (scan du texte des annales) mémorisée : ne dépend plus de la saisie clavier
  const annaleDetectedSubjects = useMemo(() => {
    const found: string[] = [];
    annales.forEach((a) => detectSubjectsInExamText(a.rawText).forEach((s) => found.push(s)));
    return found;
  }, [annales]);

  const detectedUeSubjects = useMemo(() => {
    const map = new Map<string, string>();
    const addLabel = (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      const norm = normalizeWsPart(clean);
      if (!map.has(norm)) map.set(norm, clean);
    };
    const currentUeNorm = buildUePoolKey(ueInput);
    Object.values(subjectWorkspaces).forEach((ws) => {
      if (buildUePoolKey(ws.ue) === currentUeNorm) {
        addLabel(ws.subject);
      }
    });
    annaleDetectedSubjects.forEach((subj) => addLabel(subj));
    if (subjectInput.trim()) addLabel(subjectInput);
    return Array.from(map.values());
  }, [annaleDetectedSubjects, subjectWorkspaces, ueInput, subjectInput]);

  // ------------------------------------------------------------------ affinement docimologique approfondi
  const handleAnalyze = async () => {
    if (!subjectInput.trim()) {
      toast({
        title: "Discipline requise",
        description: "Précisez l'intitulé exact de la matière évaluée.",
        variant: "destructive",
      });
      return;
    }
    if (workspacePendingSwitch) {
      switchOrInitSubjectWorkspace(ueInput, subjectInput);
    }
    if (usableLessons.length === 0) {
      toast({
        title: "Référentiel vide",
        description: "Importez au moins un cours de la discipline.",
        variant: "destructive",
      });
      return;
    }

    cancelRef.current = false;
    setAnalyzing(true);
    setAnalysisProgress({
      phase: "lecture",
      message: "Consolidation docimologique et corrélation thématique…",
      current: 0,
      total: annales.length + 2,
    });
    try {
      const result = await runDeepAnalysis({
        subjectName: subjectInput.trim(),
        lessons: activeLessons,
        annales,
        useAI: true,
        onProgress: setAnalysisProgress,
        isCancelled: () => cancelRef.current,
      });
      if (cancelRef.current) {
        toast({ title: "Calibrage interrompu" });
      } else {
        setAnalysis(result);
        setAnalysisSignature(currentSignature);
        if (result.durationMin) setDurationMin(result.durationMin);

        const nextQuota = Math.max(
          1,
          Math.min(
            customQuota !== null && customQuota > 0 ? customQuota : result.quota || 1,
            usableLessons.length
          )
        );
        const topIds = [...result.lessonStats]
          .sort(
            (a, b) =>
              (getObservedLessonFrequency(b) ?? -1) - (getObservedLessonFrequency(a) ?? -1) ||
              b.totalQcm - a.totalQcm
          )
          .slice(0, nextQuota)
          .map((st) => st.lessonId);
        setSelectedLessonIds((prev) =>
          prev.length > 0
            ? prev.filter((id) => usableLessons.some((l) => l.id === id)).slice(0, nextQuota)
            : topIds
        );

        toast({
          title: "Calibrage docimologique consolidé",
          description: `${result.exams.filter((e) => e.questionCount > 0).length} épreuve(s) retenue(s) · ${
            result.totalAnalyzedQcm
          } QCM mesurés · ${nextQuota} chapitre(s) programmé(s).`,
        });
      }
    } catch (err: unknown) {
      console.error(err);
      toast({
        title: "Incident de calibrage",
        description: err instanceof Error ? err.message : "Impossible de finaliser l'analyse.",
        variant: "destructive",
      });
    } finally {
      setAnalyzing(false);
      setAnalysisProgress(null);
    }
  };

  const toggleLesson = (id: string) => {
    setSelectedLessonIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (quota > 0 && prev.length >= quota) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  // ------------------------------------------------------------------ composition du sujet
  const handleGenerate = async (overrideLessonIds?: string[], remediationMode = false) => {
    if (generating) return;
    if (!subjectInput.trim()) {
      toast({
        title: "Discipline requise",
        description: "Indiquez la matière évaluée en tête d'atelier.",
        variant: "destructive",
      });
      return;
    }

    let effectiveAnalysis = analysis;
    if (!effectiveAnalysis || analysisStale) {
      effectiveAnalysis = computeCorpusAnalysis(subjectInput.trim(), activeLessons, annales);
      setAnalysis(effectiveAnalysis);
      setAnalysisSignature(currentSignature);
    }

    const targetIds = overrideLessonIds && overrideLessonIds.length > 0 ? overrideLessonIds : selectedLessonIds;
    const selected = activeLessons.filter((l) => targetIds.includes(l.id));
    if (selected.length === 0) {
      toast({
        title: "Aucun chapitre sélectionné",
        description: "Cochez au moins un chapitre du référentiel avant de composer l'épreuve.",
        variant: "destructive",
      });
      return;
    }

    const generationAnalysis: CorpusAnalysis = remediationMode
      ? {
          ...effectiveAnalysis,
          maxQcm: 5,
          avgQcmPerExam: 5,
          plannedExamTotalQcm: 5,
          exams: [],
        }
      : effectiveAnalysis;

    cancelRef.current = false;
    setGenerating(true);
    setGenProgress({
      phase: "redaction",
      message: remediationMode
        ? "Préparation de la micro-session de remédiation ciblée (5 QCM)…"
        : "Ouverture du cahier d'épreuve et calibrage des formats…",
      current: 0,
      total: selected.length + 1,
    });
    try {
      const priorLedger = await loadInfiniteMemoryLedger();
      const priorCount = Math.max(
        sessions.filter((s) => s.subjectName === subjectInput.trim()).length,
        priorLedger.globalGenerationCounter || 0
      );
      const { blocks, warnings, styleReport } = await generateExamBlanc({
        ueName: ueInput.trim(),
        subjectName: subjectInput.trim(),
        selected,
        analysis: generationAnalysis,
        sessionSeed: priorCount + 1,
        onProgress: setGenProgress,
        isCancelled: () => cancelRef.current,
      });
      const updatedLedger = await loadInfiniteMemoryLedger();
      setInfiniteStats(getInfiniteMemoryStats(updatedLedger));
      if (cancelRef.current) {
        toast({ title: "Composition interrompue" });
        return;
      }
      if (blocks.length === 0) {
        toast({
          title: "Composition interrompue",
          description: "Aucune question n'a pu être retenue sur cette sélection.",
          variant: "destructive",
        });
        return;
      }
      const session: ExamSession = {
        id: `eb-${Date.now()}`,
        title: `Sujet n°${priorCount + 1} — ${subjectInput.trim()}`,
        subtitle: selected.map((l) => l.cleanTitle).join(" · "),
        subjectName: subjectInput.trim(),
        ueName: ueInput.trim(),
        createdAt: new Date().toISOString(),
        durationMin,
        lessonTitles: selected.map((l) => l.cleanTitle),
        blocks,
        styleReport,
        answers: {},
        finished: false,
      };
      setSessions((prev) => [session, ...prev]);
      openSession(session);
      const totalGeneratedQcm = blocks.reduce((s, b) => s + b.items.length, 0);
      notify.success(
        `Cahier d'épreuve prêt — ${subjectInput.trim()}`,
        warnings.length
          ? `${totalGeneratedQcm} QCM vérifiés (${warnings.slice(0, 2).join(" · ")}).`
          : `${totalGeneratedQcm} QCM vérifiés sur référentiel sont prêts en salle d'épreuve.`,
        {
          category: "study",
          persistToDb: true,
          notifyIfHidden: true,
          action: { label: "Ouvrir la copie", to: "/examen-blanc" },
        }
      );
    } catch (err: unknown) {
      console.error(err);
      toast({
        title: "Échec de composition",
        description: err instanceof Error ? err.message : "La composition du sujet n'a pas abouti.",
        variant: "destructive",
      });
    } finally {
      setGenerating(false);
      setGenProgress(null);
    }
  };

  const openSession = useCallback((s: ExamSession) => {
    setActiveSession(s);
    setAnswers(s.answers || {});
    setCorrectionMode(false);
    setTimerRemainingSec(
      typeof s.timerRemainingSec === "number" ? s.timerRemainingSec : s.durationMin * 60
    );
    setTimerRunning(!s.finished);
    setActiveView("exam");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // ------------------------------------------------------------------ épreuve
  const updateActiveAnswers = useCallback(
    (updater: (prev: Record<string, string[]>) => Record<string, string[]>) => {
      if (activeSession?.finished) return;
      setAnswers((prev) => {
        const next = updater(prev);
        if (activeSession) {
          setActiveSession((curr) => (curr ? { ...curr, answers: next } : curr));
          setSessions((sPrev) =>
            sPrev.map((x) => (x.id === activeSession.id ? { ...x, answers: next } : x))
          );
        }
        return next;
      });
    },
    [activeSession]
  );

  const setAnswer = (item: EBItem, letter: string) => {
    updateActiveAnswers((prev) => {
      const cur = prev[item.id] || [];
      if (item.format === "COMPLEMENT_MULTIPLE") {
        const next = cur.includes(letter) ? cur.filter((l) => l !== letter) : [...cur, letter];
        return { ...prev, [item.id]: next.sort() };
      }
      return { ...prev, [item.id]: [letter] };
    });
  };

  const finishAndSave = () => {
    if (!activeSession) return;
    const s = computeScore(activeSession.blocks, answers);
    const updated: ExamSession = {
      ...activeSession,
      answers,
      timerRemainingSec,
      finished: true,
      score: { found: s.found, wrong: s.wrong, total: s.total },
    };
    setSessions((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    setActiveSession(updated);
    setTimerRunning(false);
    setCorrectionMode(true);
    const pct = Math.round((s.found / Math.max(1, s.total)) * 100);
    recordStudyAction({
      type: "examen_blanc_complete",
      scorePercent: pct,
      questionCount: s.total,
      subjectKey: activeSession.subjectName || subjectInput,
      notifyMilestone: true,
    });
    toast({
      title: "Copie clôturée & corrigée",
      description: `Résultat : ${s.found}/${s.total} (${pct} %).`,
    });
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSession?.id === id) setActiveSession(null);
    toast({ title: "Copie retirée des archives" });
  };

  const exportSessionPdf = async (s: ExamSession, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      const pdfQuestions = sessionToPdfQuestions(s);
      const caseCount = pdfQuestions.filter((q) => q.isClinicalCase).length;
      const data: QuizData = {
        title: `${s.title}`,
        subject: s.subjectName,
        difficultyLabel: "Épreuve calibrée sur annales — corrigé commenté sur référentiel",
        formatLabel: "Examen blanc officiel",
        durationMin: estimateExamDurationMin(pdfQuestions.length, caseCount),
        includeAnswerGrid: true,
        includeAnswerKey: true,
        questions: pdfQuestions,
      };
      await exportQuizToPDF(data, { includeAnswerKey: true, includeAnswerGrid: true });
    } catch (err) {
      console.error(err);
      toast({
        title: "Erreur d'impression PDF",
        description: "Impossible de générer le cahier PDF.",
        variant: "destructive",
      });
    }
  };

  const removeLesson = (id: string) => {
    setLessons((prev) => prev.filter((l) => l.id !== id));
    setSelectedLessonIds((prev) => prev.filter((x) => x !== id));
  };

  const resetStudio = () => {
    const oldKey = activeWorkspaceKeyRef.current;
    if (oldKey) {
      setSubjectWorkspaces((prev) => {
        const copy = { ...prev };
        delete copy[oldKey];
        return copy;
      });
    }
    activeWorkspaceKeyRef.current = "";
    activeUeKeyRef.current = "";
    activeOwnerSubjectRef.current = { ue: "", subject: "" };
    setLessons([]);
    setAnnales([]);
    setAnalysis(null);
    setAnalysisSignature("");
    setSelectedLessonIds([]);
    setCustomQuota(null);
    toast({ title: "Atelier réinitialisé" });
  };

  const progressPct = (p: AnalysisProgress | null) =>
    p && p.total > 0 ? Math.min(100, Math.round((p.current / p.total) * 100)) : 10;

  const canComposeExam =
    Boolean(subjectInput.trim()) &&
    usableLessons.length > 0 &&
    selectedLessonIds.length > 0 &&
    !planPreview.error &&
    !generating &&
    !analyzing;

  const setAnswerRef = useRef(setAnswer);
  setAnswerRef.current = setAnswer;

  // Raccourcis clavier Salle d'Épreuve façon AMBOSS / UWorld (A-E, ←/→, M pour marquer)
  useEffect(() => {
    if (activeView !== "exam" || !activeSession) return;
    const allItems = activeSession.blocks.flatMap((b) => b.items);
    if (allItems.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const currentIdx = Math.max(
        0,
        allItems.findIndex((it) => it.id === focusedItemId)
      );
      const currentItem = allItems[currentIdx];
      if (!currentItem) return;

      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const nextIdx =
          e.key === "ArrowRight"
            ? Math.min(allItems.length - 1, currentIdx + 1)
            : Math.max(0, currentIdx - 1);
        const nextItem = allItems[nextIdx];
        if (nextItem) {
          setFocusedItemId(nextItem.id);
          document.getElementById(`q-${nextItem.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }

      const upper = e.key.toUpperCase();
      if (upper === "M") {
        e.preventDefault();
        toggleFlagItem(currentItem.id);
        return;
      }

      if (!activeSession.finished && currentItem.format !== "QNS" && /^[A-J]$/.test(upper)) {
        const hasOpt = currentItem.options.some((o) => o.letter === upper);
        if (hasOpt) {
          e.preventDefault();
          setFocusedItemId(currentItem.id);
          setAnswerRef.current(currentItem, upper);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeView, activeSession, focusedItemId, toggleFlagItem]);

  // ------------------------------------------------------------------ rendu d'une question officielle
  const renderItem = (item: EBItem, inClinicalCase = false) => {
    const chosen = answers[item.id] || [];
    const isMulti = item.format === "COMPLEMENT_MULTIPLE";
    const ok = isItemCorrect(item, chosen);
    const isFlagged = flaggedItemIds.has(item.id);
    const isFocused = focusedItemId === item.id;
    const itemEliminated = eliminatedOptions[item.id] || [];
    const cleanLead = item.lead?.trim() || "";
    const baseFormatLabel =
      item.format === "CAS_CLINIQUE"
        ? item.statements && item.statements.length >= 4
          ? "Groupage"
          : "Dossier clinique"
        : EB_FORMAT_SHORT_LABELS[item.format] || EB_FORMAT_LABELS[item.format];
    const formatBadgeLabel =
      inClinicalCase && baseFormatLabel !== "Dossier clinique"
        ? `Dossier · ${baseFormatLabel}`
        : item.format === "CAS_CLINIQUE" && item.statements && item.statements.length >= 4
        ? "Dossier · Groupage"
        : baseFormatLabel;

    return (
      <div
        key={item.id}
        id={`q-${item.id}`}
        onClick={() => setFocusedItemId(item.id)}
        className={`group rounded-2xl border p-5 sm:p-6 space-y-4 shadow-xs transition-colors scroll-mt-28 ${
          isFocused
            ? "ring-2 ring-[var(--eb-accent)]/35 border-[var(--eb-accent)]/50"
            : "border-[#141413]/[0.08] dark:border-white/[0.08] hover:border-[#141413]/20 dark:hover:border-white/20"
        } bg-white dark:bg-[#151513]`}
      >
        {cleanLead && (
          <div className="px-4 py-3 rounded-xl bg-[#FAF9F5] dark:bg-[#1D1D1A] border-l-[3px] border-[#C96442] text-sm text-[#2A2C32] dark:text-[#E5E3DC] leading-relaxed">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] font-semibold text-[#C96442] block mb-0.5">
              Évolution / Données complémentaires
            </span>
            <span className="italic">{cleanLead}</span>
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#141413] dark:bg-[#F5F4EF] text-[#FAF9F5] dark:text-[#141413] font-mono tabular-nums text-xs font-semibold shrink-0 mt-0.5">
              {String(item.number).padStart(2, "0")}
            </span>
            <div className="space-y-1 min-w-0 flex-1">
              <p className="font-semibold text-[15.5px] text-[#141413] dark:text-[#F5F4EF] leading-snug">
                {item.stem}
              </p>
              {item.lessonTitle && (
                <p className="text-[11px] font-mono text-[#6E6D68] dark:text-[#9C9A92] truncate">
                  Référentiel : {item.lessonTitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleFlagItem(item.id);
              }}
              title="Marquer cette question à revoir (raccourci M)"
              className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                isFlagged
                  ? "bg-amber-500/15 border-amber-500/50 text-amber-600 dark:text-amber-400"
                  : "border-[#141413]/10 dark:border-white/10 text-[#6E6D68] hover:text-amber-600"
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
            </button>
            <span className="px-2.5 py-1 rounded-md bg-[#F4F1EA] dark:bg-[#20201D] border border-[#141413]/10 dark:border-white/10 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#141413] dark:text-[#E5E3DC]">
              {formatBadgeLabel}
            </span>
          </div>
        </div>

        {/* FORMAT ASSOCIATION */}
        {item.format === "ASSOCIATION" && item.associationColumns && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#1B1B18] border border-[#141413]/10 dark:border-white/10 text-xs">
            <div className="space-y-2">
              <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#C96442] pb-1.5 border-b border-[#141413]/10 dark:border-white/10">
                {item.associationColumns.leftTitle || "Éléments numérotés"}
              </div>
              {item.associationColumns.leftItems.map((li) => (
                <div key={li.id} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-white dark:bg-[#252521] border border-[#141413]/15 dark:border-white/15 font-mono tabular-nums font-semibold text-[11px] shrink-0">
                    {li.id}
                  </span>
                  <span className="text-[#141413] dark:text-[#E5E3DC] pt-0.5">{li.text}</span>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6D68] dark:text-[#A8A69E] pb-1.5 border-b border-[#141413]/10 dark:border-white/10">
                {item.associationColumns.rightTitle || "Propositions lettrées"}
              </div>
              {item.associationColumns.rightItems.map((ri) => (
                <div key={ri.id} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-[#141413] dark:bg-[#F5F4EF] text-white dark:text-[#141413] font-mono font-semibold text-[11px] shrink-0">
                    {ri.id}
                  </span>
                  <span className="text-[#141413] dark:text-[#E5E3DC] pt-0.5">{ri.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ASSERTIONS NUMÉROTÉES POUR GROUPAGE OU JUMELAGE */}
        {item.statements && item.statements.length > 0 && (
          <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#1B1B18] border border-[#141413]/10 dark:border-white/10 space-y-2 text-sm">
            {(item.format === "GROUPAGE" || item.groupageCodeHint) && item.format !== "JUMELAGE" && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-1 border-b border-[#141413]/10 dark:border-white/10 text-[11px] font-mono text-[#6E6D68] dark:text-[#A8A69E]">
                <span>Assertions (1 à {item.statements.length})</span>
                <span className="font-semibold text-[#141413] dark:text-[#F5F4EF]">
                  {item.groupageCodeHint}
                </span>
              </div>
            )}
            {item.format === "JUMELAGE" ? (
              <div className="space-y-2">
                <div className="p-3 rounded-lg bg-white dark:bg-[#151513] border border-[#141413]/[0.07] dark:border-white/[0.07]">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#6E6D68] dark:text-[#9C9A92] block mb-0.5">
                    Première proposition
                  </span>
                  <p className="text-[#141413] dark:text-[#F5F4EF] font-medium">
                    {item.statements[0]}
                  </p>
                </div>
                <div className="text-center py-0.5">
                  <span className="px-3 py-0.5 rounded-full bg-[#C96442]/12 text-[#C96442] font-mono font-semibold text-[10px] tracking-[0.18em] uppercase">
                    PARCE QUE
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-white dark:bg-[#151513] border border-[#141413]/[0.07] dark:border-white/[0.07]">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#6E6D68] dark:text-[#9C9A92] block mb-0.5">
                    Seconde proposition
                  </span>
                  <p className="text-[#141413] dark:text-[#F5F4EF] font-medium">
                    {item.statements[1]}
                  </p>
                </div>
              </div>
            ) : (
              item.statements.map((s, i) => (
                <div key={i} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#C96442] shrink-0 mt-0.5">
                    {i + 1}.
                  </span>
                  <span className="text-[#141413] dark:text-[#E5E3DC]">{s}</span>
                </div>
              ))
            )}
          </div>
        )}

        {/* ZONE DE RÉPONSE */}
        {item.format === "QNS" ? (
          <>
            <textarea
              value={chosen[0] || ""}
              disabled={!!activeSession?.finished}
              onChange={(e) => {
                const val = e.target.value;
                updateActiveAnswers((prev) => ({ ...prev, [item.id]: [val] }));
              }}
              placeholder="Rédigez votre réponse structurée comme sur une copie officielle…"
              rows={4}
              className="w-full p-3.5 rounded-xl border border-[#141413]/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#1B1B18] focus:bg-white dark:focus:bg-[#151513] text-sm text-[#141413] dark:text-[#F5F4EF] focus:outline-none focus:border-[#C96442] transition-colors"
            />
            {revealed && (
              <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#1B1B18] border border-[#1B7354]/35 text-xs leading-relaxed space-y-1.5">
                <strong className="text-[#1B7354] dark:text-[#4ADE80] font-mono uppercase tracking-wider block">
                  Grille de correction & éléments attendus :
                </strong>
                <p className="whitespace-pre-line text-[#141413] dark:text-[#E5E3DC]">
                  {item.explanation}
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="space-y-2">
              {item.options.map((opt) => {
                const picked = chosen.includes(opt.letter);
                const isKey = item.correct.includes(opt.letter);
                const isStruck = !revealed && itemEliminated.includes(opt.letter);
                let style = picked
                  ? "border-[var(--eb-accent)] bg-[var(--eb-accent-soft)] shadow-[inset_0_0_0_1px_var(--eb-accent)]"
                  : "border-[#141413]/10 dark:border-white/10 bg-white dark:bg-[#151513] hover:bg-[#FAF9F5] dark:hover:bg-[#1D1D1A] hover:border-[#141413]/25 dark:hover:border-white/25";
                if (isStruck && !picked) {
                  style = "border-[#141413]/[0.06] dark:border-white/[0.06] bg-transparent opacity-45 line-through";
                }
                if (revealed) {
                  if (isKey) {
                    style =
                      "border-[#1B7354] bg-[#1B7354]/[0.08] dark:bg-[#1B7354]/20 font-medium text-[#0F4D37] dark:text-[#86EFAC] shadow-[inset_0_0_0_1px_#1B7354]";
                  } else if (picked) {
                    style =
                      "border-[#BA392D] bg-[#BA392D]/[0.08] dark:bg-[#BA392D]/20 text-[#BA392D] dark:text-[#FCA5A5]";
                  } else {
                    style = "border-[#141413]/[0.05] dark:border-white/[0.05] opacity-55";
                  }
                }
                return (
                  <button
                    type="button"
                    key={opt.letter}
                    onClick={() => {
                      setFocusedItemId(item.id);
                      setAnswer(item, opt.letter);
                    }}
                    onContextMenu={(e) => {
                      if (revealed) return;
                      e.preventDefault();
                      toggleOptionElimination(item.id, opt.letter);
                    }}
                    title={revealed ? undefined : "Clic gauche : sélectionner · Clic droit : barrer ce distracteur"}
                    className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between gap-3 text-sm transition-all cursor-pointer ${style}`}
                  >
                    <span className="flex items-start gap-3 min-w-0">
                      <span
                        className={`w-6 h-6 ${
                          isMulti ? "rounded-md" : "rounded-full"
                        } border font-mono text-xs font-semibold flex items-center justify-center shrink-0 transition-colors ${
                          revealed && isKey
                            ? "bg-[#1B7354] text-white border-[#1B7354]"
                            : revealed && picked && !isKey
                            ? "bg-[#BA392D] text-white border-[#BA392D]"
                            : picked
                            ? "bg-[#141413] dark:bg-[#F5F4EF] text-white dark:text-[#141413] border-[#141413] dark:border-[#F5F4EF]"
                            : "bg-[#FAF9F5] dark:bg-[#20201D] border-[#141413]/20 dark:border-white/20 text-[#141413] dark:text-[#E5E3DC]"
                        }`}
                      >
                        {opt.letter}
                      </span>
                      <span className="pt-0.5 leading-relaxed">{opt.text}</span>
                    </span>
                    {revealed && isKey && (
                      <span className="text-[10.5px] font-mono font-semibold text-[#1B7354] dark:text-[#4ADE80] shrink-0 px-2 py-0.5 rounded bg-[#1B7354]/10 dark:bg-[#1B7354]/25">
                        ✓ Réponse attendue
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {isMulti && !revealed && (
              <p className="text-[11px] font-mono text-[#6E6D68] dark:text-[#9C9A92]">
                Complément multiple : sélectionnez l&apos;ensemble des propositions exactes (au moins deux).
              </p>
            )}

            {revealed && (
              <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#1B1B18] border border-[#141413]/10 dark:border-white/10 text-xs leading-relaxed space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong
                    className={`font-mono text-xs ${
                      chosen.length === 0
                        ? "text-[#6E6D68] dark:text-[#9C9A92]"
                        : ok
                        ? "text-[#1B7354] dark:text-[#4ADE80]"
                        : "text-[#BA392D] dark:text-[#F87171]"
                    }`}
                  >
                    {chosen.length === 0
                      ? "Sans réponse"
                      : ok
                      ? "✓ Réponse exacte"
                      : "✗ Réponse erronée"}{" "}
                    — Clé officielle : {item.correct.join(", ")}
                  </strong>
                  {item.trapHighlight && (
                    <span className="px-2 py-0.5 rounded bg-[#C96442]/12 text-[#C96442] font-mono text-[10.5px] font-medium">
                      Point de vigilance : {item.trapHighlight}
                    </span>
                  )}
                </div>
                <p className="text-[#2A2C32] dark:text-[#E5E3DC]">{item.explanation}</p>
                {!!item.sourceQuotes?.length && (
                  <details className="border-t border-[#141413]/10 dark:border-white/10 pt-2">
                    <summary className="cursor-pointer font-semibold text-[#141413] dark:text-[#F5F4EF]">
                      Passages de référence dans le cours
                    </summary>
                    {item.sourceQuotes.map((quote, index) => (
                      <blockquote
                        key={index}
                        className="mt-2 border-l-2 border-[#C96442]/60 pl-3 text-[#4A4D54] dark:text-[#B8B6AE] italic"
                      >
                        « {quote} »
                      </blockquote>
                    ))}
                  </details>
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div
      ref={pageRootRef}
      data-eb-theme={ebTheme}
      data-eb-font={atkinsonEnabled ? "atkinson" : "jakarta"}
      className={`eb-studio-root min-h-screen flex flex-col antialiased transition-colors duration-200 ${
        ebTheme === "obsidienne" ? "dark" : ""
      }`}
    >
      <input
        ref={coursesInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.doc,.txt,.pptx,.ppt,.md,.rtf,.odt,.png,.jpg,.jpeg,.webp"
        onChange={(e) => {
          void ingestFiles(e.target.files, "courses");
          e.target.value = "";
        }}
        className="hidden"
      />
      <input
        ref={annalesInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.doc,.txt,.rtf,.odt,.md,.png,.jpg,.jpeg,.webp"
        onChange={(e) => {
          void ingestFiles(e.target.files, "annales");
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* BARRE SUPÉRIEURE STUDIO 2026 */}
      <header
        className="sticky top-0 z-30 backdrop-blur-xl border-b px-4 sm:px-8 h-16 flex items-center justify-between gap-3 transition-colors"
        style={{
          backgroundColor:
            ebTheme === "obsidienne"
              ? "rgba(9, 10, 12, 0.90)"
              : ebTheme === "sepia"
              ? "rgba(250, 249, 245, 0.90)"
              : "rgba(248, 249, 251, 0.90)",
          borderColor: "var(--eb-border)",
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center eb-display text-base leading-none shrink-0 text-white"
            style={{ backgroundColor: "var(--eb-accent)" }}
          >
            E
          </div>
          <div className="flex items-baseline gap-2.5 min-w-0">
            <span className="eb-display text-lg sm:text-xl tracking-tight whitespace-nowrap">
              Examen Blanc
            </span>
            <span className="text-[#141413]/20 dark:text-white/20 hidden sm:inline">/</span>
            <span className="text-xs font-medium text-[#6E6D68] dark:text-[#9C9A92] truncate max-w-[180px] sm:max-w-[280px] hidden sm:inline">
              {activeView === "studio"
                ? subjectInput.trim()
                  ? `Atelier · ${subjectInput.trim()}`
                  : "Atelier de calibrage docimologique"
                : activeView === "library"
                ? "Archives & copies"
                : activeSession?.title || "Salle d'épreuve"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setHowItWorksOpen(true)}
            className="w-7 h-7 rounded-full border border-[#141413]/12 dark:border-white/12 bg-white dark:bg-[#151513] text-[#6E6D68] dark:text-[#9C9A92] hover:text-[#141413] dark:hover:text-white hover:border-[#C96442]/50 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
            title="Méthodologie docimologique et protocole de vérification"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <ThemeToolbar
            theme={ebTheme}
            onThemeChange={handleEbThemeChange}
            atkinsonEnabled={atkinsonEnabled}
            onToggleAtkinson={handleToggleAtkinson}
            showFontToggle={activeView === "exam"}
          />

          {/* SÉLECTEUR DE VUE À RESSORT PARTAGÉ */}
          <nav
            className="flex items-center p-1 rounded-full border text-xs font-medium shrink-0"
            style={{
              backgroundColor: "var(--eb-surface-alt)",
              borderColor: "var(--eb-border)",
            }}
          >
          {(
            [
              { id: "studio", label: "Atelier" },
              { id: "library", label: `Copies (${sessions.length})` },
              { id: "exam", label: "Salle d'épreuve" },
            ] as const
          ).map((tab) => {
            const isActive = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === "exam" && !activeSession) {
                    toast({
                      title: "Aucune copie active",
                      description: "Composez un sujet depuis l'Atelier ou ouvrez une archive.",
                    });
                    if (sessions.length > 0) setActiveView("library");
                    return;
                  }
                  setActiveView(tab.id);
                }}
                className={`relative px-3.5 py-1.5 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? "text-[#141413] dark:text-[#F5F4EF] font-semibold"
                    : "text-[#6E6D68] dark:text-[#9C9A92] hover:text-[#141413] dark:hover:text-white"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="eb-view-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white dark:bg-[#262622] shadow-xs border border-[#141413]/[0.06] dark:border-white/[0.08]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
          </nav>
        </div>
      </header>

      {/* CAPSULE FLOTTANTE DU CHRONOMÈTRE AU SCROLL */}
      <AnimatePresence>
        {activeView === "exam" && activeSession && timerDetached && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="fixed top-20 right-6 z-40 rounded-full bg-[#141413]/95 dark:bg-[#1F1F1C]/95 text-[#FAF9F5] px-4 py-2 flex items-center gap-3 shadow-2xl border border-white/12 backdrop-blur-xl"
          >
            <button
              type="button"
              onClick={() => {
                originStationRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                const mainEl = originStationRef.current?.closest("main");
                mainEl?.scrollTo({ top: 0, behavior: "smooth" });
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="flex items-center gap-2 pr-3 border-r border-white/15 cursor-pointer"
              title="Remonter en tête de copie"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  timerRunning ? "bg-[#C96442] animate-pulse" : "bg-white/35"
                }`}
              />
              <span className="font-mono tabular-nums text-sm font-semibold tracking-wider">
                {formatClock(timerRemainingSec)}
              </span>
            </button>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setTimerRunning(!timerRunning)}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
              >
                {timerRunning ? "Pause" : "Reprendre"}
              </button>
              {!activeSession.finished && (
                <button
                  type="button"
                  onClick={finishAndSave}
                  className="px-3 py-1 rounded-full bg-[#C96442] hover:bg-[#b55636] font-semibold transition-colors cursor-pointer"
                >
                  Rendre
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TIROIR LATÉRAL DE GRILLE OPTIQUE */}
      {activeView === "exam" && activeSession && (
        <>
          <button
            type="button"
            onClick={() => setLeftDrawerOpen(!leftDrawerOpen)}
            style={{
              left: `${sidebarBoundaryLeft}px`,
              transform: `translate(${leftDrawerOpen ? 288 : 0}px, -50%)`,
            }}
            className="fixed top-1/2 z-40 pl-2 pr-3 py-3 rounded-r-2xl bg-[#141413] dark:bg-[#22221E] text-[#FAF9F5] shadow-xl border-y border-r border-white/15 flex flex-col items-center gap-1 text-xs font-semibold cursor-pointer hover:bg-[#C96442] transition-[transform,colors] duration-300"
            title="Ouvrir ou refermer la grille optique"
          >
            <span>{leftDrawerOpen ? "‹" : "›"}</span>
            <span className="font-mono tabular-nums text-[10px]">
              {examStats.answered}/{examStats.total}
            </span>
          </button>
          <aside
            style={{ left: `${sidebarBoundaryLeft}px` }}
            className={`fixed top-20 bottom-6 w-72 z-40 rounded-r-3xl bg-white/95 dark:bg-[#151513]/95 backdrop-blur-xl border-y border-r border-[#141413]/10 dark:border-white/10 shadow-2xl p-5 flex flex-col justify-between transition-all duration-300 ${
              leftDrawerOpen
                ? "translate-x-0 opacity-100"
                : "-translate-x-full opacity-0 pointer-events-none"
            }`}
          >
            <div className="space-y-4 overflow-y-auto pr-1">
              <div className="flex items-center justify-between pb-3 border-b border-[#141413]/10 dark:border-white/10">
                <span className="font-semibold text-sm">Grille optique</span>
                <button
                  type="button"
                  onClick={() => setLeftDrawerOpen(false)}
                  className="text-xs text-[#6E6D68] hover:text-[#141413] dark:hover:text-white cursor-pointer p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/[0.06] dark:border-white/[0.06] space-y-2">
                <div className="flex justify-between text-xs font-medium">
                  <span>Progression</span>
                  <span className="font-mono tabular-nums font-semibold">{examStats.pct}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#141413]/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="bg-[#C96442] h-full transition-all duration-300"
                    style={{ width: `${examStats.pct}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-1 text-center font-mono tabular-nums text-[11px]">
                  <div className="p-1.5 rounded-lg bg-white dark:bg-[#151513] font-semibold border border-[#141413]/[0.06] dark:border-white/[0.06]">
                    {examStats.answered} rép.
                  </div>
                  <div className="p-1.5 rounded-lg bg-white dark:bg-[#151513] font-semibold border border-[#141413]/[0.06] dark:border-white/[0.06]">
                    {examStats.remaining} rest.
                  </div>
                  <div
                    className={`p-1.5 rounded-lg bg-white dark:bg-[#151513] font-semibold border border-[#141413]/[0.06] dark:border-white/[0.06] ${
                      revealed ? "text-[#1B7354] dark:text-[#4ADE80]" : "opacity-40"
                    }`}
                  >
                    {revealed ? `✓ ${examStats.found}` : "✓ —"}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {activeSession.blocks.flatMap((b) =>
                  b.items.map((it) => {
                    const a = answers[it.id];
                    const has = a && a.length > 0 && a[0] !== "";
                    let cls =
                      "bg-white dark:bg-[#1C1C19] text-[#141413] dark:text-[#E5E3DC] border-[#141413]/12 dark:border-white/12 hover:border-[#C96442]";
                    if (revealed && has && it.format !== "QNS") {
                      cls = isItemCorrect(it, a)
                        ? "bg-[#1B7354] text-white border-[#1B7354]"
                        : "bg-[#BA392D] text-white border-[#BA392D]";
                    } else if (has) {
                      cls =
                        "bg-[#141413] dark:bg-[#F5F4EF] text-white dark:text-[#141413] border-[#141413] dark:border-[#F5F4EF]";
                    }
                    const isItemFlagged = flaggedItemIds.has(it.id);
                    return (
                      <button
                        type="button"
                        key={it.id}
                        onClick={() => {
                          setFocusedItemId(it.id);
                          document
                            .getElementById(`q-${it.id}`)
                            ?.scrollIntoView({ behavior: "smooth", block: "center" });
                          setLeftDrawerOpen(false);
                        }}
                        className={`relative h-8 rounded-lg font-mono tabular-nums text-xs font-semibold transition-all border cursor-pointer ${cls}`}
                      >
                        {it.number}
                        {isItemFlagged && (
                          <span
                            className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-white dark:border-slate-900"
                            title="Question marquée à revoir"
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
            <div className="pt-3 border-t border-[#141413]/10 dark:border-white/10 space-y-2">
              <button
                type="button"
                onClick={() => void exportSessionPdf(activeSession)}
                className="w-full py-2 rounded-xl border border-[#141413]/15 dark:border-white/15 bg-white dark:bg-[#1C1C19] hover:bg-[#FAF9F5] dark:hover:bg-[#252521] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Imprimer en PDF
              </button>
              {!activeSession.finished && (
                <button
                  type="button"
                  onClick={finishAndSave}
                  className="w-full py-2.5 rounded-xl bg-[#C96442] hover:bg-[#b55636] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Clôturer & Corriger la copie
                </button>
              )}
            </div>
          </aside>
        </>
      )}

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-10">
        <AnimatePresence mode="wait">
          {/* ================= VUE 1 : ATELIER DE COMPOSITION ================= */}
          {activeView === "studio" && (
            <motion.div
              key="view-studio"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
              className="space-y-8"
            >
              {/* EN-TÊTE ÉDITORIAL */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#141413]/[0.08] dark:border-white/[0.08]">
                <div className="space-y-2 max-w-2xl">
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#C96442] font-medium">
                    <Compass className="w-3.5 h-3.5" /> Calibrage sur annales & référentiel de cours
                  </div>
                  <h1 className="eb-display text-3xl sm:text-4xl tracking-tight text-[#141413] dark:text-[#F5F4EF] leading-[1.08]">
                    Atelier de composition d&apos;épreuves
                  </h1>
                  <p className="text-sm text-[#5C5B56] dark:text-[#A6A49C] leading-relaxed">
                    Déposez vos chapitres de cours et vos sujets d&apos;annales : la structure docimologique,
                    les formats rares et la fréquence par chapitre sont mesurés instantanément pour composer
                    un cahier d&apos;examen fidèle à votre faculté.
                  </p>
                </div>
                {(lessons.length > 0 || annales.length > 0 || subjectInput.trim()) && (
                  <button
                    type="button"
                    onClick={resetStudio}
                    className="px-3.5 py-2 rounded-full border border-[#141413]/12 dark:border-white/12 bg-white dark:bg-[#151513] hover:border-[#C96442]/50 text-xs font-medium text-[#5C5B56] dark:text-[#B8B6AE] hover:text-[#141413] dark:hover:text-white flex items-center gap-1.5 shrink-0 self-start sm:self-end cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Nouvel atelier
                  </button>
                )}
              </div>

              {/* 01 · CADRE DISCIPLINAIRE */}
              <section className="rounded-3xl bg-white dark:bg-[#151513] border border-[#141413]/[0.08] dark:border-white/[0.08] p-6 sm:p-7 space-y-5 shadow-xs">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-xs font-semibold text-[#C96442]">01</span>
                    <h2 className="eb-display text-2xl tracking-tight">
                      Cadre disciplinaire & durée réglementaire
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono text-[#6E6D68] dark:text-[#9C9A92]">
                    Isole automatiquement chaque matière au sein d&apos;une UE commune
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#5C5B56] dark:text-[#A6A49C] mb-1.5">
                      Unité d&apos;enseignement (UE / Module)
                    </label>
                    <input
                      value={ueInput}
                      onChange={(e) => setUeInput(e.target.value)}
                      placeholder="Ex. : Appareil locomoteur, Droit privé…"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/12 dark:border-white/12 text-sm font-medium text-[#141413] dark:text-[#F5F4EF] placeholder:text-[#9C9A92] focus:outline-none focus:bg-white dark:focus:bg-[#151513] focus:border-[#C96442] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5C5B56] dark:text-[#A6A49C] mb-1.5">
                      Discipline évaluée <span className="text-[#C96442]">*</span>
                    </label>
                    <input
                      value={subjectInput}
                      onChange={(e) => setSubjectInput(e.target.value)}
                      onBlur={() => {
                        if (subjectInput.trim() && !activeWorkspaceKeyRef.current) {
                          switchOrInitSubjectWorkspace(ueInput, subjectInput);
                        }
                      }}
                      placeholder="Ex. : Rhumatologie, Cardiologie, Droit civil…"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/12 dark:border-white/12 text-sm font-medium text-[#141413] dark:text-[#F5F4EF] placeholder:text-[#9C9A92] focus:outline-none focus:bg-white dark:focus:bg-[#151513] focus:border-[#C96442] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#5C5B56] dark:text-[#A6A49C] mb-1.5">
                      Durée de l&apos;épreuve
                    </label>
                    <select
                      value={durationMin}
                      onChange={(e) => setDurationMin(parseInt(e.target.value, 10))}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/12 dark:border-white/12 text-sm font-mono tabular-nums font-medium text-[#141413] dark:text-[#F5F4EF] focus:outline-none focus:border-[#C96442] cursor-pointer transition-colors"
                    >
                      {Array.from(new Set([...DURATION_CHOICES, durationMin]))
                        .sort((a, b) => a - b)
                        .map((d) => (
                          <option key={d} value={d}>
                            {Math.floor(d / 60) > 0
                              ? `${Math.floor(d / 60)}h${String(d % 60).padStart(2, "0")}`
                              : `${d} minutes`}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {(detectedUeSubjects.length > 1 || workspacePendingSwitch) && (
                  <div className="pt-3 border-t border-[#141413]/[0.07] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#6E6D68] dark:text-[#9C9A92] mr-1">
                        Disciplines de l&apos;UE :
                      </span>
                      {detectedUeSubjects.map((subj) => {
                        const targetKey = buildSubjectWorkspaceKey(ueInput, subj);
                        const isCurrent =
                          normalizeWsPart(subjectInput) === normalizeWsPart(subj) &&
                          !workspacePendingSwitch;
                        const savedCount =
                          targetKey === activeWorkspaceKeyRef.current
                            ? lessons.length
                            : subjectWorkspaces[targetKey]?.lessons?.length || 0;
                        return (
                          <button
                            key={subj}
                            type="button"
                            onClick={() => {
                              switchOrInitSubjectWorkspace(ueInput, subj);
                              toast({
                                title: `Espace actif : ${subj}`,
                                description: `Référentiel isolé pour « ${subj} » · ${annales.length} annale(s) d'UE partagée(s).`,
                              });
                            }}
                            className={`px-3 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                              isCurrent
                                ? "bg-[#141413] dark:bg-[#F5F4EF] text-white dark:text-[#141413] border-[#141413] dark:border-[#F5F4EF]"
                                : "bg-[#FAF9F5] dark:bg-[#1C1C19] text-[#5C5B56] dark:text-[#B8B6AE] border-[#141413]/12 dark:border-white/12 hover:border-[#C96442]"
                            }`}
                          >
                            <span>{subj}</span>
                            {savedCount > 0 && (
                              <span
                                className={`font-mono tabular-nums text-[10px] px-1.5 rounded-full ${
                                  isCurrent
                                    ? "bg-white/20 dark:bg-black/15"
                                    : "bg-[#141413]/10 dark:bg-white/10"
                                }`}
                              >
                                {savedCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* PROGRESSION D'EXTRACTION DOCUMENTAIRE */}
              <AnimatePresence>
                {(readingProgress || batchFileProgress) && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#151513] border border-[#C96442]/35 space-y-2 shadow-xs">
                      <div className="flex items-center justify-between gap-3 text-xs font-medium">
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Loader2 className="w-4 h-4 animate-spin text-[#C96442] shrink-0" />
                          {batchFileProgress && batchFileProgress.total > 1 && (
                            <span className="px-2 py-0.5 rounded bg-[#141413] dark:bg-[#F5F4EF] text-white dark:text-[#141413] font-mono tabular-nums text-[10.5px] font-semibold shrink-0">
                              {batchFileProgress.current}/{batchFileProgress.total}
                            </span>
                          )}
                          <span className="truncate">
                            {readingProgress?.stage ||
                              `Lecture de « ${batchFileProgress?.name || "document"} »…`}
                          </span>
                        </span>
                        {readingProgress?.pct !== undefined && (
                          <span className="font-mono tabular-nums font-semibold text-[#C96442] shrink-0">
                            {readingProgress.pct}%
                          </span>
                        )}
                      </div>
                      <div className="h-1 rounded-full bg-[#141413]/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#C96442] transition-all duration-200"
                          style={{ width: `${readingProgress?.pct ?? 50}%` }}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 02 · CORPUS DOCUMENTAIRE (DOUBLE PÔLE GLISSER-DÉPOSER) */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-xs font-semibold text-[#C96442]">02</span>
                    <h2 className="eb-display text-2xl tracking-tight">Corpus documentaire</h2>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[11px] text-[#6E6D68] dark:text-[#9C9A92] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={forceOpticalScan}
                      onChange={(e) => setForceOpticalScan(e.target.checked)}
                      className="rounded border-[#141413]/25 accent-[#C96442]"
                    />
                    Forcer la lecture optique sur les PDF mixtes
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* PÔLE A : COURS */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragTarget("courses");
                    }}
                    onDragLeave={() => setDragTarget(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragTarget(null);
                      void ingestFiles(e.dataTransfer.files, "courses");
                    }}
                    className={`rounded-3xl bg-white dark:bg-[#151513] border p-6 flex flex-col justify-between gap-4 transition-colors shadow-xs ${
                      dragTarget === "courses"
                        ? "border-[#C96442] bg-[#C96442]/[0.03]"
                        : "border-[#141413]/[0.08] dark:border-white/[0.08]"
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#6E6D68] dark:text-[#9C9A92] block">
                            Référentiel de vérité
                          </span>
                          <h3 className="font-semibold text-base mt-0.5">Chapitres de cours</h3>
                          <p className="text-xs text-[#6E6D68] dark:text-[#9C9A92] mt-0.5">
                            Source unique des faits, valeurs seuils et corrigés
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/10 dark:border-white/10">
                          {usableLessons.length} cours
                        </span>
                      </div>

                      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                        {activeLessons.length === 0 ? (
                          <div
                            onClick={() => coursesInputRef.current?.click()}
                            className="py-9 px-4 text-center border border-dashed border-[#141413]/15 dark:border-white/15 rounded-2xl bg-[#FAF9F5]/60 dark:bg-[#1C1C19]/50 hover:border-[#C96442]/50 transition-colors cursor-pointer space-y-1.5"
                          >
                            <FileText className="w-5 h-5 mx-auto text-[#6E6D68] dark:text-[#9C9A92]" />
                            <p className="text-xs font-medium text-[#5C5B56] dark:text-[#B8B6AE]">
                              Glissez vos polycopiés ou diaporamas ici
                            </p>
                            <p className="text-[11px] font-mono text-[#8C8B85]">
                              PDF, DOCX, PPTX, ODT, RTF, TXT
                            </p>
                          </div>
                        ) : (
                          activeLessons.map((c) => (
                            <div
                              key={c.id}
                              className="px-3 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/[0.06] dark:border-white/[0.06] flex justify-between items-center text-xs gap-2 group"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-medium block truncate" title={c.title}>
                                  {cleanLessonTitle(c.title)}
                                </span>
                                <span className="text-[10.5px] text-[#6E6D68] dark:text-[#9C9A92] font-mono tabular-nums">
                                  {c.wordCount.toLocaleString("fr-FR")} mots · {c.sizeLabel}
                                  {c.duplicateOf ? " · doublon ignoré" : ""}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeLesson(c.id)}
                                className="text-[#8C8B85] hover:text-[#BA392D] p-1 cursor-pointer shrink-0 transition-colors"
                                title="Retirer ce cours"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={isReading}
                        onClick={() => coursesInputRef.current?.click()}
                        className="py-2.5 px-3 rounded-xl bg-[#141413] dark:bg-[#F5F4EF] hover:bg-[#C96442] dark:hover:bg-[#C96442] text-white dark:text-[#141413] dark:hover:text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5" /> Importer
                      </button>
                      <button
                        type="button"
                        onClick={openLibraryPicker}
                        className="py-2.5 px-3 rounded-xl border border-[#141413]/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#1C1C19] hover:border-[#C96442]/60 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <LibraryIcon className="w-3.5 h-3.5" /> Bibliothèque
                      </button>
                    </div>
                  </div>

                  {/* PÔLE B : ANNALES */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragTarget("annales");
                    }}
                    onDragLeave={() => setDragTarget(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragTarget(null);
                      void ingestFiles(e.dataTransfer.files, "annales");
                    }}
                    className={`rounded-3xl bg-white dark:bg-[#151513] border p-6 flex flex-col justify-between gap-4 transition-colors shadow-xs ${
                      dragTarget === "annales"
                        ? "border-[#C96442] bg-[#C96442]/[0.03]"
                        : "border-[#141413]/[0.08] dark:border-white/[0.08]"
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#C96442] block">
                            Empreinte docimologique
                          </span>
                          <h3 className="font-semibold text-base mt-0.5">
                            Annales & sujets d&apos;évaluation
                          </h3>
                          <p className="text-xs text-[#6E6D68] dark:text-[#9C9A92] mt-0.5">
                            Calibre le volume, les formats rares et le style des énoncés
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-xs font-semibold px-2.5 py-1 rounded-full bg-[#C96442]/10 text-[#C96442] border border-[#C96442]/20">
                          {annales.length} sujet{annales.length > 1 ? "s" : ""}
                        </span>
                      </div>

                      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                        {annales.length === 0 ? (
                          <div
                            onClick={() => annalesInputRef.current?.click()}
                            className="py-9 px-4 text-center border border-dashed border-[#C96442]/30 rounded-2xl bg-[#C96442]/[0.03] hover:bg-[#C96442]/[0.06] transition-colors cursor-pointer space-y-1.5"
                          >
                            <Fingerprint className="w-5 h-5 mx-auto text-[#C96442]" />
                            <p className="text-xs font-medium text-[#5C5B56] dark:text-[#B8B6AE]">
                              Déposez vos sujets passés (optionnel mais recommandé)
                            </p>
                            <p className="text-[11px] font-mono text-[#8C8B85]">
                              Sans annale, un calibre standard de 12 QCM est appliqué
                            </p>
                          </div>
                        ) : (
                          annales.map((a) => (
                            <div
                              key={a.id}
                              className="px-3 py-2.5 rounded-xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/[0.06] dark:border-white/[0.06] flex justify-between items-center text-xs gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-medium block truncate" title={a.title}>
                                  {a.title}
                                </span>
                                <span className="text-[10.5px] text-[#6E6D68] dark:text-[#9C9A92] font-mono tabular-nums">
                                  {a.year ? `Session ${a.year}` : "Session non datée"} ·{" "}
                                  {a.wordCount.toLocaleString("fr-FR")} mots ·{" "}
                                  {sanitizeSizeBadge(a.sizeLabel)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setAnnales((prev) => prev.filter((x) => x.id !== a.id))
                                }
                                className="text-[#8C8B85] hover:text-[#BA392D] p-1 cursor-pointer shrink-0 transition-colors"
                                title="Retirer cette annale"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isReading}
                      onClick={() => annalesInputRef.current?.click()}
                      className="w-full py-2.5 px-3 rounded-xl border border-[#C96442]/35 bg-[#C96442]/[0.07] hover:bg-[#C96442] text-[#C96442] hover:text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" /> Ajouter des annales ou évaluations
                    </button>
                  </div>
                </div>
              </section>

              {/* 03 · CALIBRAGE DOCIMOLOGIQUE & MATRICE D'INCIDENCE */}
              {(usableLessons.length > 0 || !!analysis) && (
                <section className="rounded-3xl bg-white dark:bg-[#151513] border border-[#141413]/[0.08] dark:border-white/[0.08] p-6 sm:p-7 space-y-6 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-baseline gap-3">
                        <span className="font-mono text-xs font-semibold text-[#C96442]">03</span>
                        <h2 className="eb-display text-2xl tracking-tight">
                          Calibrage docimologique & empreinte des sujets
                        </h2>
                      </div>
                      <p className="text-xs text-[#6E6D68] dark:text-[#9C9A92] max-w-2xl">
                        {subjectInput.trim()
                          ? `Mesure directe sur « ${subjectInput.trim()} » : isolation des sections d'UE, décompte exact des formats et corrélation lexicale aux chapitres.`
                          : "Saisissez l'intitulé de la discipline à l'étape 01 pour activer le calibrage automatique."}
                      </p>
                    </div>

                    {analyzing ? (
                      <button
                        type="button"
                        onClick={() => (cancelRef.current = true)}
                        className="px-4 py-2 rounded-full border border-[#141413]/20 dark:border-white/20 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[#FAF9F5] dark:hover:bg-[#1C1C19] shrink-0"
                      >
                        <Square className="w-3 h-3" /> Interrompre
                      </button>
                    ) : (
                      annales.length > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleAnalyze()}
                          disabled={generating || !subjectInput.trim() || usableLessons.length === 0}
                          className="px-4 py-2 rounded-full border border-[#141413]/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#1C1C19] hover:border-[#C96442] text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-45 transition-colors shrink-0"
                        >
                          <Fingerprint className="w-3.5 h-3.5 text-[#C96442]" />
                          Affiner la corrélation des scans
                        </button>
                      )
                    )}
                  </div>

                  {analyzing && analysisProgress && (
                    <div className="p-4 rounded-2xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/10 dark:border-white/10 space-y-2">
                      <div className="flex justify-between text-xs font-medium">
                        <span className="flex items-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C96442]" />
                          {analysisProgress.message}
                        </span>
                        <span className="font-mono tabular-nums">
                          {Math.min(analysisProgress.current, analysisProgress.total)}/
                          {analysisProgress.total}
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-[#141413]/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#C96442] transition-all duration-300"
                          style={{ width: `${progressPct(analysisProgress)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {analysis ? (
                    <div className="space-y-6">
                      {/* QUATRE MÉTRIQUES ÉDITORIALES */}
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                        {[
                          {
                            k: "Épreuves retenues",
                            v:
                              annales.length > 0
                                ? `${analysis.exams.filter((e) => e.questionCount > 0).length} / ${
                                    analysis.exams.length
                                  }`
                                : "Mode direct",
                            sub:
                              annales.length > 0
                                ? `${analysis.totalAnalyzedQcm} QCM recensés`
                                : "Sans annale importée",
                          },
                          {
                            k: "Calibre du sujet",
                            v:
                              analysis.totalAnalyzedQcm > 0
                                ? `${
                                    analysis.plannedExamTotalQcm ||
                                    analysis.maxQcm ||
                                    analysis.avgQcmPerExam
                                  } QCM`
                                : annales.length > 0
                                ? "0 QCM"
                                : "12 QCM",
                            sub:
                              analysis.totalAnalyzedQcm > 0 && analysis.maxQcmExamTitle
                                ? `Réf. : ${analysis.maxQcmExamTitle}`
                                : "Calibre d'entraînement",
                          },
                          {
                            k: "Couverture moyenne",
                            v:
                              analysis.totalAnalyzedQcm > 0 && analysis.avgLessonsPerExam > 0
                                ? `${analysis.avgLessonsPerExam} chap.`
                                : `${quota} chap.`,
                            sub: "Par session d'évaluation",
                          },
                          {
                            k: "Chapitres ciblés",
                            v: `${selectedLessonIds.length} / ${quota}`,
                            sub: `Sur ${usableLessons.length} cours indexé(s)`,
                          },
                        ].map((metric) => (
                          <div
                            key={metric.k}
                            className="p-4 rounded-2xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/[0.07] dark:border-white/[0.07] space-y-1"
                          >
                            <div className="text-[11px] font-medium text-[#6E6D68] dark:text-[#9C9A92]">
                              {metric.k}
                            </div>
                            <div className="text-2xl font-mono tabular-nums font-semibold tracking-tight text-[#141413] dark:text-[#F5F4EF]">
                              {metric.v}
                            </div>
                            <div className="text-[10.5px] font-mono text-[#8C8B85] truncate">
                              {metric.sub}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* SYNTHÈSE STYLISTIQUE & RÉPARTITION DES FORMATS */}
                      <div className="p-5 rounded-2xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/[0.07] dark:border-white/[0.07] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[10.5px] uppercase tracking-[0.15em] font-semibold text-[#C96442]">
                            Architecture docimologique observée
                          </span>
                          {(analysis.style?.measuredProfile?.tracedCount || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowDnaModal(true)}
                              className="px-3 py-1 rounded-full bg-white dark:bg-[#151513] border border-[#141413]/12 dark:border-white/12 hover:border-[#C96442] text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#C96442]" /> Spécimens & métriques
                            </button>
                          )}
                        </div>

                        <p className="text-xs sm:text-[13px] text-[#2A2C32] dark:text-[#E5E3DC] leading-relaxed">
                          {analysis.style?.professorSignatureSummary}
                        </p>

                        {(() => {
                          const entries = Object.entries(analysis.formatDistribution || {})
                            .filter(([f, n]) => Boolean(EB_FORMAT_LABELS[f as EBFormat]) && (n || 0) > 0)
                            .sort((a, b) => (b[1] || 0) - (a[1] || 0));
                          const totalFmtCount = entries.reduce((s, [, n]) => s + (n || 0), 0);
                          const perExamStats = analysis.formatStatsPerExam || [];
                          if (entries.length === 0) return null;

                          return (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {entries.map(([f, n], idx) => {
                                const fmtKey = f as EBFormat;
                                const stat = perExamStats.find((s) => s.format === fmtKey);
                                const pct =
                                  analysis.formatPercentages?.[fmtKey] !== undefined
                                    ? analysis.formatPercentages[fmtKey]!
                                    : Math.round(((n || 0) / Math.max(1, totalFmtCount)) * 100);
                                const isRare = stat ? stat.isRare : pct < 15;
                                const isDominant = stat ? stat.isDominant : idx === 0;
                                const plannedQuota =
                                  stat?.plannedInExamBlanc ??
                                  analysis.plannedExamFormatCounts?.[fmtKey] ??
                                  stat?.maxInSingleExam ??
                                  1;
                                return (
                                  <span
                                    key={f}
                                    className={`px-3 py-1.5 rounded-xl border font-mono tabular-nums text-[11px] flex items-center gap-2 ${
                                      isDominant
                                        ? "bg-[#141413] dark:bg-[#F5F4EF] border-[#141413] dark:border-[#F5F4EF] text-white dark:text-[#141413]"
                                        : isRare
                                        ? "bg-[#C96442]/[0.08] border-[#C96442]/30 text-[#C96442]"
                                        : "bg-white dark:bg-[#151513] border-[#141413]/12 dark:border-white/12 text-[#141413] dark:text-[#E5E3DC]"
                                    }`}
                                  >
                                    <span className="font-semibold">
                                      {EB_FORMAT_SHORT_LABELS[fmtKey]}
                                    </span>
                                    <span className="opacity-80">
                                      {plannedQuota} QCM ({pct}%)
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          );
                        })()}

                        {analysis.style?.detectedGroupageCode && (
                          <div className="text-[11px] font-mono text-[#5C5B56] dark:text-[#B8B6AE] bg-white dark:bg-[#151513] px-3 py-1.5 rounded-lg border border-[#141413]/10 dark:border-white/10 inline-block">
                            <strong className="text-[#141413] dark:text-[#F5F4EF]">
                              Code de groupage :
                            </strong>{" "}
                            {analysis.style.detectedGroupageCode}
                          </div>
                        )}
                      </div>

                      <CorpusHealthDrawer
                        analysis={analysis}
                        programGaps={programGaps}
                        onRerunOpticalOcr={(examTitle) => {
                          setForceOpticalScan(true);
                          toast({
                            title: "Mode OCR haute précision armé",
                            description: `Ré-importez « ${examTitle} » dans la zone Annales pour déclencher Mistral OCR 3.`,
                          });
                          annalesInputRef.current?.click();
                        }}
                      />

                      {/* TRAÇABILITÉ ÉPREUVE PAR ÉPREUVE */}
                      {analysis.exams.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#6E6D68] dark:text-[#9C9A92]">
                            Détail par sujet d&apos;annale ({analysis.exams.length})
                          </h4>
                          <div className="space-y-1.5">
                            {analysis.exams.map((e) => {
                              const open = expandedExamId === e.examId;
                              return (
                                <div
                                  key={e.examId}
                                  className="rounded-2xl border border-[#141413]/[0.08] dark:border-white/[0.08] overflow-hidden"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setExpandedExamId(open ? null : e.examId)}
                                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left bg-[#FAF9F5] dark:bg-[#1C1C19] hover:bg-[#F2EFE7] dark:hover:bg-[#23231F] transition-colors cursor-pointer"
                                  >
                                    <span className="min-w-0">
                                      <span className="flex items-center gap-2">
                                        <span className="block text-xs font-semibold truncate">
                                          {e.title}
                                        </span>
                                        {e.ignoredReason === "OTHER_SUBJECT" && (
                                          <span className="px-2 py-0.5 rounded-full bg-[#141413]/10 dark:bg-white/10 text-[10px] font-mono shrink-0">
                                            Autre discipline
                                          </span>
                                        )}
                                        {e.ignoredReason === "DUPLICATE_EXAM" && (
                                          <span className="px-2 py-0.5 rounded-full bg-[#C96442]/15 text-[#C96442] text-[10px] font-mono shrink-0">
                                            Doublon fusionné
                                          </span>
                                        )}
                                      </span>
                                      <span className="block text-[10.5px] text-[#6E6D68] dark:text-[#9C9A92] font-mono tabular-nums mt-0.5">
                                        {e.ignoredReason
                                          ? e.ignoredReason === "DUPLICATE_EXAM"
                                            ? `Fusionné avec « ${e.duplicateOfTitle || "sujet précédent"} »`
                                            : "Section hors discipline cible"
                                          : `${e.questionCount} QCM retenus · ${e.caseCount} dossier(s) · ${e.lessonsUsed.length} chapitre(s) corrélé(s)`}
                                      </span>
                                    </span>
                                    {open ? (
                                      <ChevronDown className="w-4 h-4 shrink-0 text-[#6E6D68]" />
                                    ) : (
                                      <ChevronRight className="w-4 h-4 shrink-0 text-[#6E6D68]" />
                                    )}
                                  </button>
                                  {open && (
                                    <div className="p-4 space-y-2 text-xs bg-white dark:bg-[#151513] border-t border-[#141413]/[0.06] dark:border-white/[0.06]">
                                      {!e.ignoredReason && (
                                        <>
                                          <div className="flex flex-wrap gap-1.5">
                                            {Object.entries(e.formatCounts)
                                              .filter(
                                                ([f, n]) =>
                                                  Boolean(EB_FORMAT_LABELS[f as EBFormat]) &&
                                                  (n || 0) > 0
                                              )
                                              .map(([f, n]) => (
                                                <span
                                                  key={f}
                                                  className="px-2.5 py-0.5 rounded-md bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/10 dark:border-white/10 font-mono tabular-nums text-[10.5px]"
                                                >
                                                  {EB_FORMAT_SHORT_LABELS[f as EBFormat]} × {n}
                                                </span>
                                              ))}
                                          </div>
                                          <p className="text-[#5C5B56] dark:text-[#B8B6AE]">
                                            <strong className="text-[#141413] dark:text-[#F5F4EF]">
                                              Chapitres sollicités :
                                            </strong>{" "}
                                            {e.lessonsUsed.length
                                              ? e.lessonsUsed
                                                  .map(
                                                    (id) =>
                                                      analysis.lessonStats.find(
                                                        (s) => s.lessonId === id
                                                      )?.title || id
                                                  )
                                                  .join(" · ")
                                              : "aucune correspondance lexicale directe avec les cours chargés"}
                                          </p>
                                        </>
                                      )}
                                      {Array.isArray(e.summaryNotes) && e.summaryNotes.length > 0 && (
                                        <ul className="space-y-0.5 text-[11px] text-[#6E6D68] dark:text-[#9C9A92] list-disc list-inside">
                                          {e.summaryNotes.map((note, idx) => (
                                            <li key={idx}>{note}</li>
                                          ))}
                                        </ul>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-6 rounded-2xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-dashed border-[#141413]/15 dark:border-white/15 text-center text-xs text-[#6E6D68] dark:text-[#9C9A92]">
                      Renseignez l&apos;intitulé exact de la discipline à l&apos;étape 01 pour afficher
                      instantanément le calibrage docimologique.
                    </div>
                  )}
                </section>
              )}

              {/* 04 · SÉLECTION DES CHAPITRES & COMPOSITION DU CAHIER */}
              {analysis && usableLessons.length > 0 && (
                <section className="rounded-3xl bg-white dark:bg-[#151513] border border-[#141413]/[0.08] dark:border-white/[0.08] p-6 sm:p-7 space-y-6 shadow-xs">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#141413]/[0.08] dark:border-white/[0.08]">
                    <div className="space-y-1">
                      <div className="flex items-baseline gap-3">
                        <span className="font-mono text-xs font-semibold text-[#C96442]">04</span>
                        <h2 className="eb-display text-2xl tracking-tight">
                          Programme de la session ({selectedLessonIds.length} / {quota} chapitre
                          {quota > 1 ? "s" : ""})
                        </h2>
                      </div>
                      <p className="text-xs text-[#6E6D68] dark:text-[#9C9A92]">
                        Fréquence historique relevée sur les annales importées (indicative, sans prédiction
                        du prochain sujet).
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/12 dark:border-white/12 text-xs">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#6E6D68]" />
                        <span className="text-[#5C5B56] dark:text-[#B8B6AE]">Quota :</span>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, usableLessons.length)}
                          value={quota}
                          onChange={(e) => {
                            const val = Math.max(
                              1,
                              Math.min(usableLessons.length, parseInt(e.target.value, 10) || 1)
                            );
                            setCustomQuota(val);
                            setSelectedLessonIds((prev) => prev.slice(0, val));
                          }}
                          className="w-12 bg-transparent font-mono tabular-nums font-semibold text-center focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={selectMostFrequentLessons}
                        className="px-3.5 py-1.5 rounded-full bg-[#141413] dark:bg-[#F5F4EF] text-white dark:text-[#141413] hover:bg-[#C96442] dark:hover:bg-[#C96442] dark:hover:text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Top {quota} observé
                      </button>

                      <button
                        type="button"
                        onClick={() => setProbSortOrder(probSortOrder === "desc" ? "asc" : "desc")}
                        className="px-3 py-1.5 rounded-full border border-[#141413]/12 dark:border-white/12 bg-[#FAF9F5] dark:bg-[#1C1C19] text-xs font-medium flex items-center gap-1.5 cursor-pointer hover:border-[#C96442]/50 transition-colors"
                      >
                        <ArrowUpDown className="w-3 h-3" />
                        {probSortOrder === "desc" ? "Plus fréquents" : "Moins fréquents"}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {rankedLessons.map((st) => {
                      const isSel = selectedLessonIds.includes(st.lessonId);
                      const expanded = expandedLessonId === st.lessonId;
                      return (
                        <div
                          key={st.lessonId}
                          className={`rounded-2xl border transition-all ${
                            isSel
                              ? "bg-white dark:bg-[#1C1C19] border-[#141413] dark:border-[#F5F4EF] shadow-xs"
                              : "bg-[#FAF9F5]/80 dark:bg-[#181816] hover:bg-white dark:hover:bg-[#1C1C19] border-[#141413]/[0.08] dark:border-white/[0.08]"
                          }`}
                        >
                          <div
                            className="p-4 flex items-center justify-between gap-3 cursor-pointer"
                            onClick={() => toggleLesson(st.lessonId)}
                          >
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <span
                                className={`w-5 h-5 rounded-md border flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 transition-colors ${
                                  isSel
                                    ? "bg-[#C96442] text-white border-[#C96442]"
                                    : "bg-white dark:bg-[#151513] border-[#141413]/20 dark:border-white/20"
                                }`}
                              >
                                {isSel && <Check className="w-3 h-3" />}
                              </span>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="text-xs sm:text-[13px] font-semibold truncate">
                                  {st.title}
                                </div>
                                <div className="text-[10.5px] text-[#6E6D68] dark:text-[#9C9A92] font-mono tabular-nums flex items-center gap-1.5 flex-wrap">
                                  <span>
                                    {st.examsAppeared}/{st.totalExams} épreuve
                                    {st.totalExams > 1 ? "s" : ""}
                                  </span>
                                  <span>·</span>
                                  <span>{st.totalQcm} QCM</span>
                                  {(st.tracedAnnaleQuestions || 0) > 0 && (
                                    <span className="px-1.5 py-0.2 rounded bg-[#C96442]/12 text-[#C96442] text-[9.5px] font-semibold">
                                      {st.tracedAnnaleQuestions} réf.
                                    </span>
                                  )}
                                </div>
                                <div className="h-1 rounded-full bg-[#141413]/10 dark:bg-white/10 overflow-hidden">
                                  <div
                                    className="h-full bg-[#C96442] transition-all duration-500"
                                    style={{ width: `${st.percent ?? 0}%` }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-mono tabular-nums text-xs font-semibold">
                                {st.percent === null ? "—" : `${st.percent}%`}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedLessonId(expanded ? null : st.lessonId);
                                }}
                                className="p-1 rounded-lg hover:bg-[#141413]/5 dark:hover:bg-white/5 cursor-pointer"
                                title="Historique des occurrences"
                              >
                                {expanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          {expanded && (
                            <div className="px-4 pb-4 pt-2.5 text-[11px] space-y-2 border-t border-[#141413]/[0.06] dark:border-white/[0.06]">
                              {st.perExam.length === 0 ? (
                                <p className="text-[#6E6D68] dark:text-[#9C9A92]">
                                  Chapitre non tombé dans les annales importées (sujet inédit potentiel).
                                </p>
                              ) : (
                                st.perExam.map((p) => (
                                  <div key={p.examId} className="space-y-0.5">
                                    <div className="flex justify-between gap-2">
                                      <span className="truncate font-medium">{p.examTitle}</span>
                                      <span className="font-mono tabular-nums shrink-0 text-[#C96442] font-semibold">
                                        {p.qcm} QCM
                                      </span>
                                    </div>
                                    {p.summary && (
                                      <p className="text-[10.5px] text-[#6E6D68] dark:text-[#9C9A92] pl-2 border-l-2 border-[#C96442]/40">
                                        {p.summary}
                                      </p>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* SYNTHÈSE DU CAHIER PRÉVISIONNEL & LANCEMENT */}
                  <div className="pt-4 border-t border-[#141413]/[0.08] dark:border-white/[0.08] space-y-4">
                    {planPreview.error && (
                      <div
                        role="alert"
                        className="p-4 rounded-2xl border border-[#BA392D]/30 bg-[#BA392D]/[0.06] text-xs text-[#BA392D] dark:text-[#FCA5A5] flex items-center gap-2.5"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{planPreview.error}</span>
                      </div>
                    )}

                    {planPreview.design && (
                      <div className="p-5 rounded-2xl bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/[0.08] dark:border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                        <div className="space-y-2 text-xs max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10.5px] uppercase tracking-[0.15em] font-semibold text-[#C96442]">
                              Cahier prévisionnel
                            </span>
                            {infiniteStats.totalUniqueQuestionsTracked > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-white dark:bg-[#151513] border border-[#141413]/10 dark:border-white/10 font-mono tabular-nums text-[10px] text-[#6E6D68] dark:text-[#9C9A92]">
                                Registre anti-redondance : {infiniteStats.totalUniqueQuestionsTracked} QCM
                                suivis
                              </span>
                            )}
                            {infiniteStats.totalUniqueQuestionsTracked > 0 && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await resetInfiniteMemoryLedger();
                                  setInfiniteStats({
                                    totalGenerations: 0,
                                    totalUniqueQuestionsTracked: 0,
                                  });
                                  toast({ title: "Registre anti-redondance purgé" });
                                }}
                                className="text-[10.5px] font-mono text-[#C96442] hover:underline cursor-pointer"
                              >
                                Réinitialiser
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
                            <span>
                              <strong className="font-mono tabular-nums">
                                {planPreview.design.totalQuestions}
                              </strong>{" "}
                              questions programmées
                            </span>
                            <span className="text-[#6E6D68] dark:text-[#9C9A92]">·</span>
                            <span>
                              <strong className="font-mono tabular-nums">
                                {planPreview.design.caseQuestions}
                              </strong>{" "}
                              en dossier,{" "}
                              <strong className="font-mono tabular-nums">
                                {planPreview.design.totalQuestions - planPreview.design.caseQuestions}
                              </strong>{" "}
                              indépendantes
                            </span>
                            <span className="text-[#6E6D68] dark:text-[#9C9A92]">·</span>
                            <span className="font-mono tabular-nums">{durationMin} min</span>
                          </div>

                          <p className="text-[11.5px] text-[#6E6D68] dark:text-[#9C9A92]">
                            Répartition :{" "}
                            {Object.entries(planPreview.design.formatCounts)
                              .map(
                                ([format, count]) =>
                                  `${count} ${EB_FORMAT_SHORT_LABELS[format as EBFormat]}`
                              )
                              .join(" · ")}
                          </p>
                          {programGaps.length > 0 && (
                            <p className="text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-1.5 pt-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                              <span>
                                Thèmes d&apos;annales absents de votre sélection :{" "}
                                <strong>
                                  {programGaps
                                    .slice(0, 3)
                                    .map((g) => `${g.theme} (${g.sharePct}%)`)
                                    .join(", ")}
                                </strong>
                                {programGaps.length > 3 ? ` (+${programGaps.length - 3})` : ""}.
                              </span>
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleGenerate()}
                          disabled={!canComposeExam}
                          className={`px-7 py-4 rounded-full font-semibold text-sm transition-all flex items-center justify-center gap-2.5 shrink-0 ${
                            canComposeExam
                              ? "bg-[#C96442] hover:bg-[#b55636] text-white shadow-lg shadow-[#C96442]/20 cursor-pointer"
                              : "bg-[#141413]/10 dark:bg-white/10 text-[#6E6D68] cursor-not-allowed"
                          }`}
                        >
                          {generating ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" /> Composition du sujet…
                            </>
                          ) : (
                            <>
                              <span>Composer le sujet d&apos;épreuve</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {generating && genProgress && (
                      <div className="p-4 rounded-2xl bg-white dark:bg-[#151513] border border-[#C96442]/35 space-y-2.5 shadow-sm">
                        <div className="flex justify-between text-xs font-medium gap-3">
                          <span className="flex items-center gap-2 min-w-0">
                            <Loader2 className="w-4 h-4 animate-spin text-[#C96442] shrink-0" />
                            <span className="truncate">{genProgress.message}</span>
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {Math.min(genProgress.current, genProgress.total)}/{genProgress.total}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#141413]/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-[#C96442] transition-all duration-300"
                            style={{ width: `${progressPct(genProgress)}%` }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => (cancelRef.current = true)}
                          className="text-[11px] text-[#6E6D68] hover:text-[#141413] dark:hover:text-white underline cursor-pointer"
                        >
                          Interrompre la composition
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </motion.div>
          )}

          {/* ================= VUE 2 : ARCHIVES & COPIES ================= */}
          {activeView === "library" && (
            <motion.div
              key="view-library"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.26, ease: EASE_EDITORIAL }}
              className="space-y-6"
            >
              <div className="flex flex-wrap justify-between items-end gap-4 pb-5 border-b border-[#141413]/[0.08] dark:border-white/[0.08]">
                <div className="space-y-1">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#C96442] font-semibold">
                    Conservation locale intégrale
                  </span>
                  <h2 className="eb-display text-3xl tracking-tight">
                    Archives & copies d&apos;examen
                  </h2>
                  <p className="text-xs text-[#6E6D68] dark:text-[#9C9A92]">
                    Reprenez une épreuve en cours, consultez vos corrigés détaillés ou imprimez un cahier
                    PDF officiel.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView("studio")}
                  className="px-4 py-2.5 rounded-full bg-[#141413] dark:bg-[#F5F4EF] hover:bg-[#C96442] dark:hover:bg-[#C96442] text-white dark:text-[#141413] dark:hover:text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Nouveau sujet
                </button>
              </div>

              {sessions.length === 0 ? (
                <div className="p-14 text-center bg-white dark:bg-[#151513] rounded-3xl border border-[#141413]/[0.08] dark:border-white/[0.08] space-y-3">
                  <BookOpen className="w-9 h-9 mx-auto text-[#8C8B85]" />
                  <h3 className="eb-display text-2xl">Aucune copie archivée</h3>
                  <p className="text-xs text-[#6E6D68] dark:text-[#9C9A92] max-w-sm mx-auto leading-relaxed">
                    Rendez-vous dans l&apos;Atelier pour importer vos cours et composer votre premier
                    sujet calibré.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveView("studio")}
                    className="px-5 py-2.5 rounded-full bg-[#C96442] text-white text-xs font-semibold cursor-pointer"
                  >
                    Ouvrir l&apos;Atelier
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {sessions.map((s) => {
                    const total = s.blocks.reduce((n, b) => n + b.items.length, 0);
                    return (
                      <div
                        key={s.id}
                        onClick={() => openSession(s)}
                        className="p-5 rounded-3xl bg-white dark:bg-[#151513] border border-[#141413]/[0.08] dark:border-white/[0.08] hover:border-[#C96442]/60 shadow-xs cursor-pointer flex flex-col justify-between gap-4 group transition-all min-w-0"
                      >
                        <div className="space-y-2.5 min-w-0">
                          <div className="flex justify-between items-center gap-2 text-[11px] text-[#6E6D68] dark:text-[#9C9A92] font-mono tabular-nums">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#FAF9F5] dark:bg-[#1C1C19] font-semibold text-[#141413] dark:text-[#E5E3DC] border border-[#141413]/[0.06] dark:border-white/[0.06] truncate max-w-[62%]">
                              {s.subjectName || `${s.lessonTitles.length} chap.`}
                            </span>
                            <span className="inline-flex items-center gap-1 shrink-0">
                              <Clock className="w-3 h-3" />
                              {formatSessionDate(s.createdAt)}
                            </span>
                          </div>
                          <h3 className="font-semibold text-base leading-snug group-hover:text-[#C96442] transition-colors line-clamp-2">
                            {s.title}
                          </h3>
                          <p className="text-xs text-[#6E6D68] dark:text-[#9C9A92] line-clamp-2">
                            {s.subtitle}
                          </p>
                          {s.score && (
                            <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] pt-1">
                              <span className="px-2 py-0.5 rounded-md bg-[#1B7354]/12 text-[#1B7354] dark:text-[#4ADE80] font-semibold">
                                ✓ {s.score.found}/{s.score.total}
                              </span>
                              <span className="text-[#5C5B56] dark:text-[#B8B6AE] font-semibold">
                                {Math.round((s.score.found / (s.score.total || 1)) * 100)}%
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="pt-3 border-t border-[#141413]/[0.06] dark:border-white/[0.06] flex justify-between items-center text-xs font-medium">
                          <span className="text-[#6E6D68] dark:text-[#9C9A92] font-mono tabular-nums">
                            {total} QCM · {s.durationMin} min
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => void exportSessionPdf(s, e)}
                              className="p-1.5 rounded-lg hover:bg-[#FAF9F5] dark:hover:bg-[#1C1C19] text-[#6E6D68] hover:text-[#141413] dark:hover:text-white cursor-pointer"
                              title="Exporter en PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => deleteSession(s.id, e)}
                              className="p-1.5 rounded-lg hover:bg-[#BA392D]/10 text-[#6E6D68] hover:text-[#BA392D] cursor-pointer"
                              title="Supprimer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-[#C96442] font-semibold flex items-center gap-0.5 pl-1">
                              {s.finished ? "Corrigé" : "Composer"}{" "}
                              <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* ================= VUE 3 : SALLE D'ÉPREUVE OFFICIELLE ================= */}
          {activeView === "exam" && activeSession && (
            <motion.div
              key="view-exam"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: EASE_EDITORIAL }}
              className="space-y-6"
            >
              {/* PUPITRE CHRONOMÉTRIQUE */}
              <div
                ref={originStationRef}
                className="bg-white dark:bg-[#151513] rounded-3xl border border-[#141413]/[0.08] dark:border-white/[0.08] p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 shadow-xs"
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="px-4 py-2 rounded-full bg-[#141413] dark:bg-[#F5F4EF] text-[#FAF9F5] dark:text-[#141413] font-mono tabular-nums text-base font-semibold flex items-center gap-2.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        timerRunning ? "bg-[#C96442] animate-pulse" : "opacity-40 bg-current"
                      }`}
                    />
                    {formatClock(timerRemainingSec)}
                  </div>
                  <div className="flex items-center p-1 rounded-full bg-[#FAF9F5] dark:bg-[#1C1C19] border border-[#141413]/[0.06] dark:border-white/[0.06] text-xs font-mono tabular-nums font-medium flex-wrap gap-0.5">
                    {DURATION_CHOICES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={activeSession.finished}
                        onClick={() => {
                          const sec = m * 60;
                          setTimerRemainingSec(sec);
                          persistTimerForActive(sec);
                        }}
                        className="px-2.5 py-1 rounded-full cursor-pointer text-[#6E6D68] dark:text-[#9C9A92] hover:text-[#141413] dark:hover:text-white hover:bg-white dark:hover:bg-[#262622] disabled:opacity-40 transition-colors"
                      >
                        {m >= 60
                          ? `${Math.floor(m / 60)}h${
                              m % 60 === 0 ? "00" : String(m % 60).padStart(2, "0")
                            }`
                          : `${m}m`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold flex-wrap">
                  <button
                    type="button"
                    onClick={() => setLeftDrawerOpen(true)}
                    className="px-3.5 py-2 rounded-full border border-[#141413]/12 dark:border-white/12 bg-[#FAF9F5] dark:bg-[#1C1C19] hover:border-[#C96442]/50 cursor-pointer flex items-center gap-1.5 transition-colors"
                  >
                    <Layers className="w-3.5 h-3.5" /> Grille ({examStats.answered}/{examStats.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (timerRunning) persistTimerForActive(timerRemainingSec);
                      setTimerRunning(!timerRunning);
                    }}
                    disabled={activeSession.finished}
                    className="px-3.5 py-2 rounded-full border border-[#141413]/12 dark:border-white/12 bg-[#FAF9F5] dark:bg-[#1C1C19] hover:border-[#C96442]/50 cursor-pointer flex items-center gap-1.5 disabled:opacity-40 transition-colors"
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {timerRunning ? "Pause" : "Reprendre"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCorrectionMode(!correctionMode)}
                    className={`px-3.5 py-2 rounded-full transition-colors cursor-pointer ${
                      revealed
                        ? "bg-[#1B7354] text-white"
                        : "border border-[#141413]/12 dark:border-white/12 bg-[#FAF9F5] dark:bg-[#1C1C19] hover:border-[#C96442]/50"
                    }`}
                  >
                    {revealed ? "✓ Corrigé affiché" : "Consulter le corrigé"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportSessionPdf(activeSession)}
                    className="px-3.5 py-2 rounded-full border border-[#141413]/12 dark:border-white/12 bg-[#FAF9F5] dark:bg-[#1C1C19] hover:border-[#C96442]/50 flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  {!activeSession.finished && (
                    <button
                      type="button"
                      onClick={finishAndSave}
                      className="px-4 py-2 rounded-full bg-[#C96442] hover:bg-[#b55636] text-white cursor-pointer transition-colors"
                    >
                      Rendre la copie
                    </button>
                  )}
                </div>
              </div>

              {/* BANDEAU DE RÉSULTAT DOCIMOLOGIQUE & DÉBRIEFING */}
              {revealed && (
                <>
                  <div className="p-6 rounded-3xl bg-[#141413] dark:bg-[#1C1C19] text-[#FAF9F5] border border-white/10 flex flex-wrap items-center justify-between gap-4 shadow-md">
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-[#1B7354] flex items-center justify-center shrink-0">
                        <Award className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-white/60">
                          Relevé docimologique de la copie
                        </div>
                        <div className="eb-display text-2xl sm:text-3xl tracking-tight">
                          {examStats.found} / {examStats.total} —{" "}
                          {Math.round((examStats.found / Math.max(1, examStats.total)) * 20 * 10) / 10} / 20{" "}
                          <span className="font-mono text-sm text-white/70">
                            ({Math.round((examStats.found / Math.max(1, examStats.total)) * 100)}%)
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-xs">
                      <span className="px-3 py-1 rounded-full bg-[#1B7354]/25 text-[#6EE7B7] font-semibold">
                        ✓ {examStats.found} exactes
                      </span>
                      <span className="px-3 py-1 rounded-full bg-[#BA392D]/25 text-[#FCA5A5] font-semibold">
                        ✗ {examStats.wrong} erreurs
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/10 text-white/80">
                        {examStats.remaining} omises
                      </span>
                      <button
                        type="button"
                        disabled={generating}
                        onClick={() => void handleGenerate()}
                        className="ml-1 px-4 py-1.5 rounded-full eb-accent-btn font-sans font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Nouveau sujet inédit
                      </button>
                    </div>
                  </div>
                  <DebriefAnalytics
                    session={activeSession}
                    answers={answers}
                    generating={generating}
                    onLaunchRemediation={(weakIds) => void handleGenerate(weakIds, true)}
                  />
                </>
              )}

              {!revealed && (
                <div
                  className="px-4 py-2 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  style={{
                    backgroundColor: "var(--eb-surface)",
                    borderColor: "var(--eb-border)",
                    color: "var(--eb-muted)",
                  }}
                >
                  <span className="flex items-center gap-1.5">
                    <Keyboard className="w-3.5 h-3.5" style={{ color: "var(--eb-accent)" }} />
                    <span>
                      Raccourcis : <kbd className="kbd-badge">A–E</kbd> répondre ·{" "}
                      <kbd className="kbd-badge">←</kbd>/<kbd className="kbd-badge">→</kbd> naviguer ·{" "}
                      <kbd className="kbd-badge">M</kbd> marquer · <strong>Clic droit</strong> barrer un distracteur
                    </span>
                  </span>
                  {flaggedItemIds.size > 0 && (
                    <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
                      {flaggedItemIds.size} marquée(s)
                    </span>
                  )}
                </div>
              )}

              {/* COMPARAISON DESCRIPTIVE AVEC LES ANNALES */}
              {activeSession.styleReport && (
                <details className="rounded-2xl border border-[#141413]/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#151513] p-4 shadow-xs">
                  <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-[#141413] dark:text-[#F5F4EF] flex items-center gap-2">
                    <Fingerprint className="w-4 h-4 text-[#C96442]" />
                    Concordance structurelle avec le corpus d&apos;annales
                  </summary>
                  <div className="mt-3 space-y-2 text-[11px] text-[#5C5B56] dark:text-[#B8B6AE]">
                    <p>
                      {activeSession.styleReport.referenceCount} énoncé(s) d&apos;annales de référence ·{" "}
                      {activeSession.styleReport.generatedCount} question(s) composées (longueurs en mots).
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left font-mono tabular-nums text-[10.5px]">
                        <thead>
                          <tr className="text-[#6E6D68] dark:text-[#9C9A92]">
                            <th className="py-1 pr-3">Format</th>
                            <th className="py-1 pr-3">Annales : médiane (P10–P90)</th>
                            <th className="py-1 pr-3">Sujet : médiane (P10–P90)</th>
                            <th className="py-1">Tournures négatives</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeSession.styleReport.rows.map((row) => (
                            <tr
                              key={row.format}
                              className="border-t border-[#141413]/[0.06] dark:border-white/[0.06]"
                            >
                              <td className="py-1.5 pr-3 font-semibold text-[#141413] dark:text-[#F5F4EF]">
                                {EB_FORMAT_SHORT_LABELS[row.format as EBFormat] || row.format}
                              </td>
                              <td className="py-1.5 pr-3">
                                {row.reference
                                  ? `${row.reference.stemWords.median} (${row.reference.stemWords.p10}–${row.reference.stemWords.p90}) · ${row.reference.count} réf.`
                                  : "non mesuré"}
                              </td>
                              <td className="py-1.5 pr-3">
                                {row.generated.stemWords.median} ({row.generated.stemWords.p10}–
                                {row.generated.stemWords.p90}) · {row.generated.count} QCM
                              </td>
                              <td className="py-1.5">
                                {row.reference
                                  ? `${row.reference.negativeCount}/${row.reference.count}`
                                  : "—"}{" "}
                                → {row.generated.negativeCount}/{row.generated.count}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </details>
              )}

              {/* CAHIER D'EXAMEN OFFICIEL */}
              <article className="bg-white dark:bg-[#151513] rounded-3xl border border-[#141413]/[0.1] dark:border-white/[0.1] p-6 sm:p-12 space-y-10 shadow-sm">
                <header className="border-b-2 border-[#141413] dark:border-[#F5F4EF] pb-7 text-center space-y-2">
                  <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#6E6D68] dark:text-[#9C9A92]">
                    {studentProfile.university ||
                      "Établissement d'Enseignement Supérieur & Universitaire"}
                    {studentProfile.faculty ? ` · ${studentProfile.faculty}` : ""}
                  </div>
                  {activeSession.ueName && (
                    <div className="text-xs font-mono uppercase tracking-[0.16em] text-[#C96442]">
                      {activeSession.ueName}
                    </div>
                  )}
                  <h2 className="eb-display text-3xl sm:text-4xl tracking-tight text-[#141413] dark:text-[#F5F4EF] pt-1">
                    Épreuve de {activeSession.subjectName}
                  </h2>
                  <p className="text-xs text-[#6E6D68] dark:text-[#9C9A92] max-w-2xl mx-auto">
                    {activeSession.title} · Chapitres évalués : {activeSession.lessonTitles.join(" · ")}
                  </p>
                </header>

                <div className="space-y-10">
                  {activeSession.blocks.map((b, bIdx) => (
                    <section
                      key={b.id}
                      className="space-y-5 pt-8 border-t border-[#141413]/[0.08] dark:border-white/[0.08] first:border-t-0 first:pt-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-lg bg-[#141413] dark:bg-[#F5F4EF] text-[#FAF9F5] dark:text-[#141413]">
                          {b.header || `Section ${bIdx + 1}`}
                        </span>
                        <span className="text-[10.5px] font-mono text-[#1B7354] dark:text-[#4ADE80] bg-[#1B7354]/10 dark:bg-[#1B7354]/20 px-2.5 py-0.5 rounded-full font-medium">
                          {b.validation?.version === 1 && b.validation.status === "passed"
                            ? "Conformité vérifiée sur référentiel"
                            : "Archive antérieure"}
                        </span>
                      </div>

                      {b.kind === "CAS_CLINIQUE" && b.vignette && (
                        <HighlightableVignette vignette={b.vignette} />
                      )}

                      <div className="space-y-4">
                        {b.items.map((it) => renderItem(it, b.kind === "CAS_CLINIQUE"))}
                      </div>
                    </section>
                  ))}
                </div>
              </article>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* MODAL SPÉCIMENS & PROFIL DOCIMOLOGIQUE */}
      <AnimatePresence>
        {showDnaModal && analysis && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
              className="bg-[#FAF9F5] dark:bg-[#151513] border border-[#141413]/12 dark:border-white/12 rounded-3xl max-w-3xl w-full p-6 space-y-4 shadow-2xl flex flex-col max-h-[85vh]"
            >
              <div className="flex justify-between items-center pb-3 border-b border-[#141413]/10 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <Fingerprint className="w-5 h-5 text-[#C96442]" />
                  <h3 className="eb-display text-2xl">
                    Métriques & spécimens extraits de vos annales
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDnaModal(false)}
                  className="text-[#6E6D68] hover:text-[#141413] dark:hover:text-white cursor-pointer p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
                <div className="p-4 rounded-2xl bg-[#141413] dark:bg-[#1C1C19] text-white space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#C96442] font-semibold">
                      Empreinte mesurée — {analysis.subjectName || subjectInput || "Discipline"}
                    </span>
                    <span className="font-mono tabular-nums text-[10.5px] px-2.5 py-0.5 rounded-full bg-white/10">
                      {(analysis.style?.measuredQuestions || 0) > 0
                        ? `${Math.round((analysis.style?.clinicalCaseRatio || 0) * 100)}% en dossier`
                        : "Sans dossier"}
                    </span>
                  </div>
                  <p className="text-white/80 text-[11.5px] leading-relaxed">
                    {analysis.style?.professorSignatureSummary}
                  </p>
                </div>

                {analysis.style?.measuredProfile &&
                  analysis.style.measuredProfile.questionCount > 0 && (
                    <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1C19] border border-[#141413]/10 dark:border-white/10 space-y-2">
                      <div className="font-mono font-semibold uppercase text-[10.5px] text-[#C96442]">
                        Morphologie des énoncés ({analysis.style.measuredProfile.questionCount} QCM)
                      </div>
                      <div className="space-y-1.5">
                        {analysis.style.measuredProfile.formats.map((m) => (
                          <div key={m.format} className="text-[11px] leading-relaxed">
                            <strong>{EB_FORMAT_LABELS[m.format as EBFormat] || m.format}</strong> —{" "}
                            {m.count} QCM : médiane {m.stemWords.median} mots (P10–P90{" "}
                            {m.stemWords.p10}–{m.stemWords.p90})
                            {m.openings.length > 0 && (
                              <span className="block text-[#6E6D68] dark:text-[#9C9A92]">
                                Amorces :{" "}
                                {m.openings.map((o) => `« ${o.text} » (×${o.count})`).join(", ")}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {(analysis.style?.measuredProfile?.examples?.length || 0) > 0 && (
                  <div className="space-y-2">
                    <div className="font-mono font-semibold uppercase text-[10.5px] text-[#6E6D68] dark:text-[#9C9A92]">
                      Spécimens de tournures (gabarit formel uniquement, jamais reproduits à l&apos;identique)
                    </div>
                    {analysis.style?.measuredProfile?.examples.map((ex, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-white dark:bg-[#1C1C19] border border-[#141413]/10 dark:border-white/10 font-mono text-[11px] leading-relaxed space-y-1"
                      >
                        <div className="text-[#C96442] text-[10px]">
                          {EB_FORMAT_SHORT_LABELS[ex.format as EBFormat] || ex.format} — «{" "}
                          {ex.source!.title} »
                          {ex.source!.questionNumber ? `, Q${ex.source!.questionNumber}` : ""}, l.{" "}
                          {ex.source!.lineStart}
                        </div>
                        <div className="whitespace-pre-wrap">{ex.stem}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowDnaModal(false)}
                className="w-full py-2.5 rounded-full bg-[#141413] dark:bg-[#F5F4EF] text-white dark:text-[#141413] text-xs font-semibold cursor-pointer"
              >
                Fermer
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL BIBLIOTHÈQUE DE COURS */}
      <AnimatePresence>
        {libraryPickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white dark:bg-[#151513] border border-[#141413]/12 dark:border-white/12 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[80vh] flex flex-col"
            >
              <div className="flex justify-between items-center pb-3 border-b border-[#141413]/10 dark:border-white/10">
                <h3 className="eb-display text-2xl">Importer depuis la bibliothèque</h3>
                <button
                  type="button"
                  onClick={() => setLibraryPickerOpen(false)}
                  className="text-[#6E6D68] hover:text-[#141413] dark:hover:text-white cursor-pointer p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-1.5">
                {libraryCourses.length === 0 ? (
                  <p className="text-xs text-[#6E6D68] py-8 text-center">
                    Aucun cours enregistré dans votre bibliothèque.
                  </p>
                ) : (
                  libraryCourses.map((c) => {
                    const on = libraryPicked.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`flex items-center gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                          on
                            ? "border-[#C96442] bg-[#C96442]/[0.06]"
                            : "border-[#141413]/10 dark:border-white/10 hover:bg-[#FAF9F5] dark:hover:bg-[#1C1C19]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() =>
                            setLibraryPicked((prev) =>
                              on ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                            )
                          }
                          className="accent-[#C96442]"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{c.title}</span>
                          {c.subject && (
                            <span className="text-[10.5px] font-mono text-[#6E6D68] dark:text-[#9C9A92]">
                              {c.subject}
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
              <button
                type="button"
                disabled={libraryPicked.length === 0}
                onClick={importFromLibrary}
                className="w-full py-2.5 rounded-full bg-[#C96442] text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                Ajouter {libraryPicked.length || ""} cours au référentiel
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL PROTOCOLE DOCIMOLOGIQUE */}
      <AnimatePresence>
        {howItWorksOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white dark:bg-[#151513] border border-[#141413]/12 dark:border-white/12 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
            >
              <div className="flex justify-between items-center pb-3 border-b border-[#141413]/10 dark:border-white/10">
                <h3 className="eb-display text-2xl">Protocole docimologique</h3>
                <button
                  type="button"
                  onClick={() => setHowItWorksOpen(false)}
                  className="text-[#6E6D68] hover:text-[#141413] dark:hover:text-white cursor-pointer p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs text-[#5C5B56] dark:text-[#B8B6AE] leading-relaxed space-y-3 list-decimal list-inside">
                <li>
                  <strong className="text-[#141413] dark:text-[#F5F4EF]">
                    Indexation vectorielle rapide :
                  </strong>{" "}
                  vos cours et annales sont lus localement en parallèle et mis en cache afin de
                  produire immédiatement la matrice docimologique.
                </li>
                <li>
                  <strong className="text-[#141413] dark:text-[#F5F4EF]">
                    Isolation disciplinaire :
                  </strong>{" "}
                  au sein d&apos;une épreuve commune d&apos;UE, seules les questions relevant de la
                  matière cible sont retenues pour calibrer votre sujet.
                </li>
                <li>
                  <strong className="text-[#141413] dark:text-[#F5F4EF]">
                    Respect des formats rares :
                  </strong>{" "}
                  les formats spécifiques (Censure, Groupage et son code exact, Jumelage, Complément
                  multiple, Association) conservent leur quota réel.
                </li>
                <li>
                  <strong className="text-[#141413] dark:text-[#F5F4EF]">
                    Ancrage sur référentiel :
                  </strong>{" "}
                  chaque question publiée est rattachée à un extrait vérifié de votre cours et toute
                  question trop proche d&apos;une annale est écartée.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setHowItWorksOpen(false)}
                className="w-full py-2.5 rounded-full bg-[#141413] dark:bg-[#F5F4EF] text-white dark:text-[#141413] text-xs font-semibold cursor-pointer"
              >
                Fermer
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ExamenBlanc;
