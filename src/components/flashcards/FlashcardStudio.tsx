// src/components/flashcards/FlashcardStudio.tsx
// Studio de création unifié v6 (CourseBlueprintV5 : 1 Angle = 1 Unité de ciblage = 1 Track propre) :
//   1. Depuis un cours : Bande d'import compacte / Bibliothèque -> Carte cours éditable ->
//      4 Angles distincts -> Zone de ciblage métamorphe + Track temps réel -> Quantité libre -> Générer centré
//   2. Carte guidée classique (interface épurée à 2 onglets)

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sparkles,
  FileUp,
  AlertCircle,
  Check,
  Zap,
  FileText,
  PenLine,
  Loader2,
  Target,
  BookOpen,
  Shuffle,
  ShieldAlert,
  RefreshCw,
  Pencil,
  X,
  ArrowRight,
  ClipboardPaste,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useFileReader } from "@/hooks/useFileReader";
import { ensureCloudCourseAndConvert } from "@/lib/pdf/courseUploadPipeline";
import { generationTracker } from "@/contexts/GenerationTrackerContext";
import { getLocalSummaries } from "@/lib/summaryStorage";
import { getSavedStudentProfile } from "@/lib/studentProfile";
import { getSavedQuizDecks } from "@/pages/Quiz";
import {
  buildCourseFailedQcmFlashcards,
  getCourseQcmErrorStatus,
} from "@/lib/flashcards/qcmErrorMatcher";
import {
  adaptCompiledSummaryToRemInput,
  compileRemSummaryToFlashcards,
  createManualFlashcard,
  formatLessonTitle,
} from "@/lib/flashcards/remParser";
import {
  analyzeCourseBlueprint,
  computeTrackMapForCourse,
  deduceCourseObjectives,
  loadStudentManualObjectives,
  mutateQcmErrorsToActiveCards,
  parseStudentManualObjectives,
  saveStudentManualObjectives,
} from "@/lib/flashcards/courseBlueprintEngine";
import {
  FlashcardGenerationError,
  generateAiFlashcards,
  type AiFlashcardMode,
} from "@/lib/flashcards/aiGenerator";
import { assessCourseContent, normalizeForKey } from "@/lib/flashcards/text";
import type {
  BlueprintObjective,
  CompiledRemInput,
  CourseBlueprintV5,
  FlashcardSourceCourse,
  GenerationTargetPayload,
  RemCardKind,
  RemFlashcardV3,
} from "@/lib/flashcards/types";
import type { ReviewGateMeta } from "./CardReviewGate";
import { ANGLE_META, type AngleBucket } from "./LessonPackLibrary";
import {
  ALL_SELECTABLE_MODALITIES,
  ModalityFilterPopover,
  type SelectableModality,
} from "./ModalityFilterPopover";
import { CourseLibraryModal } from "./CourseLibraryModal";
import type { LibraryCourseItem } from "@/lib/flashcards/libraryAdapter";

export type CourseListItem = LibraryCourseItem;

type StudioAngle = Exclude<AiFlashcardMode, "rem_summary"> | "qcm_error";

interface FlashcardStudioProps {
  courses: LibraryCourseItem[];
  allCards: RemFlashcardV3[];
  defaultCourseId?: string;
  defaultAngle?: AngleBucket;
  onCourseChange?: (courseId: string) => void;
  loadCourseContent: (courseId: string) => Promise<string>;
  onStageReviewCards: (cards: RemFlashcardV3[], meta: ReviewGateMeta) => void;
  onSaveDirectCards: (cards: RemFlashcardV3[]) => Promise<void> | void;
}

const PRESET_COUNTS = [8, 12, 16, 20, 30] as const;

export const FlashcardStudio: React.FC<FlashcardStudioProps> = ({
  courses,
  allCards,
  defaultCourseId,
  defaultAngle,
  onCourseChange,
  loadCourseContent,
  onStageReviewCards,
  onSaveDirectCards,
}) => {
  const navigate = useNavigate();
  const { readFile, isReading } = useFileReader();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [studioTab, setStudioTab] = useState<"ai" | "manual">("ai");
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // 1. Source du cours (commence vide sauf defaultCourseId explicite pour afficher la barre d'import)
  const [selectedCourseId, setSelectedCourseId] = useState<string>(defaultCourseId || "");
  const [resolvedCourse, setResolvedCourse] = useState<FlashcardSourceCourse | null>(null);
  const [loadingCourse, setLoadingCourse] = useState(false);
  const [uploadedCourse, setUploadedCourse] = useState<FlashcardSourceCourse | null>(null);

  // Édition inline titre / matière sur la carte du cours chargé
  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [editedTitle, setEditedTitle] = useState("");
  const [editedSubject, setEditedSubject] = useState("");

  // 2. Angle pédagogique strictement cloisonné (miroiré dans node_name côté SQL)
  const [angle, setAngle] = useState<StudioAngle>("relevance");

  // 3. CourseBlueprintV5 + objectifs manuels + sélections par angle
  const [blueprint, setBlueprint] = useState<CourseBlueprintV5 | null>(null);
  const [blueprintLoading, setBlueprintLoading] = useState(false);
  const [isDeducingObjectives, setIsDeducingObjectives] = useState(false);

  const [manualObjectives, setManualObjectives] = useState<BlueprintObjective[]>([]);
  const [showManualObjEditor, setShowManualObjEditor] = useState(false);
  const [manualObjDraft, setManualObjDraft] = useState("");

  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [selectedObjectiveIds, setSelectedObjectiveIds] = useState<string[]>([]);
  const [selectedTrapIds, setSelectedTrapIds] = useState<string[]>([]);

  // Erreurs QCM (conversion 0 crédit par défaut + mutation active optionnelle)
  const [selectedQcmKeys, setSelectedQcmKeys] = useState<string[]>([]);
  const [mutateQcmActive, setMutateQcmActive] = useState(false);

  // 4. Quantité libre (jamais écrasée silencieusement) + Modalités désactivables
  const [batchCount, setBatchCount] = useState<number>(12);
  const [enabledModalities, setEnabledModalities] = useState<SelectableModality[]>(
    ALL_SELECTABLE_MODALITIES
  );
  const interactiveMix = useMemo(
    () => enabledModalities.some((m) => m !== "classic_rem"),
    [enabledModalities]
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorState, setErrorState] = useState<{
    message: string;
    upgradeRequired?: boolean;
  } | null>(null);

  // État Formulaire guidé
  const [manualLesson, setManualLesson] = useState("");
  const [manualSection, setManualSection] = useState("");
  const [manualKind, setManualKind] = useState<RemCardKind>("concept");
  const [manualFront, setManualFront] = useState("");
  const [manualBack, setManualBack] = useState("");
  const [manualItems, setManualItems] = useState("");
  const [manualTrap, setManualTrap] = useState("");

  // Miroir SQL rétrocompatible (zéro nœud dans l'UI : node_name reflète l'angle pédagogique)
  const angleNodeLabel = ANGLE_META[angle].label;

  // Synchronisation réactive de defaultAngle (ex. "Créer cet angle maintenant" depuis LessonPackLibrary)
  const lastAppliedAngleRef = useRef<AngleBucket | undefined>(undefined);
  useEffect(() => {
    if (!defaultAngle) {
      lastAppliedAngleRef.current = undefined;
      return;
    }
    if (defaultAngle === lastAppliedAngleRef.current) return;
    lastAppliedAngleRef.current = defaultAngle;
    if (defaultAngle === "manual") {
      setStudioTab("manual");
    } else {
      setStudioTab("ai");
      setAngle(defaultAngle);
    }
  }, [defaultAngle]);

  // Synchronisation réactive de defaultCourseId sans écraser un fichier importé
  const lastAppliedDefaultRef = useRef<string | undefined>(defaultCourseId);
  useEffect(() => {
    if (defaultCourseId && defaultCourseId !== lastAppliedDefaultRef.current) {
      lastAppliedDefaultRef.current = defaultCourseId;
      setUploadedCourse(null);
      setSelectedCourseId(defaultCourseId);
      return;
    }
    if (!defaultCourseId) {
      lastAppliedDefaultRef.current = undefined;
    }
    if (uploadedCourse || !selectedCourseId) return;

    const existsInLibrary = courses.some((c) => c.id === selectedCourseId);
    if (!existsInLibrary && courses.length > 0) {
      setSelectedCourseId("");
    }
  }, [defaultCourseId, courses, selectedCourseId, uploadedCourse]);

  const selectedLibraryCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  );

  // Chargement du texte intégral non tronqué depuis IndexedDB / Supabase
  useEffect(() => {
    if (uploadedCourse) return;
    if (!selectedCourseId || !selectedLibraryCourse) {
      setResolvedCourse(null);
      setLoadingCourse(false);
      return;
    }
    let cancelled = false;
    setErrorState(null);

    if (selectedLibraryCourse.content && selectedLibraryCourse.content.trim().length >= 120) {
      setResolvedCourse({
        id: selectedLibraryCourse.id,
        title: selectedLibraryCourse.title,
        subject: selectedLibraryCourse.subject,
        content: selectedLibraryCourse.content,
      });
      setLoadingCourse(false);
      return;
    }

    setResolvedCourse(null);
    setLoadingCourse(true);
    loadCourseContent(selectedCourseId)
      .then((fullContent) => {
        if (cancelled) return;
        setResolvedCourse({
          id: selectedLibraryCourse.id,
          title: selectedLibraryCourse.title,
          subject: selectedLibraryCourse.subject,
          content: fullContent || selectedLibraryCourse.content || "",
        });
      })
      .catch(() => {
        if (!cancelled) setResolvedCourse(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingCourse(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCourseId, selectedLibraryCourse, uploadedCourse, loadCourseContent]);

  const activeCourse =
    uploadedCourse || (resolvedCourse?.id === selectedCourseId ? resolvedCourse : null);

  useEffect(() => {
    if (activeCourse) {
      setEditedTitle(formatLessonTitle(activeCourse.title));
      setEditedSubject(activeCourse.subject || "Général");
      setIsEditingMeta(false);
    } else {
      setEditedTitle("");
      setEditedSubject("");
      setIsEditingMeta(false);
    }
  }, [activeCourse?.id, activeCourse?.title, activeCourse?.subject]);

  const effectiveCourse = useMemo<FlashcardSourceCourse | null>(() => {
    if (!activeCourse) return null;
    return {
      ...activeCourse,
      title: editedTitle.trim() || activeCourse.title,
      subject: editedSubject.trim() || activeCourse.subject || "Général",
    };
  }, [activeCourse, editedTitle, editedSubject]);

  const contentQuality = useMemo(
    () => (effectiveCourse ? assessCourseContent(effectiveCourse.content) : "empty"),
    [effectiveCourse]
  );

  // Scan Blueprint v5 unifié (1 seul appel par version du cours, mis en cache IndexedDB)
  const runBlueprintScan = useCallback(
    async (course: FlashcardSourceCourse, forceRefresh = false) => {
      if (assessCourseContent(course.content) !== "ok") {
        setBlueprint(null);
        setManualObjectives([]);
        return;
      }
      setBlueprintLoading(true);
      try {
        const bp = await analyzeCourseBlueprint(course.content, course.title, forceRefresh);
        setBlueprint(bp);
        const savedManual = await loadStudentManualObjectives(bp.courseHash);
        setManualObjectives(savedManual);
      } finally {
        setBlueprintLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!activeCourse || contentQuality !== "ok") {
      setBlueprint(null);
      setManualObjectives([]);
      return;
    }
    let cancelled = false;
    setBlueprintLoading(true);
    setSelectedChapterIds([]);
    setSelectedObjectiveIds([]);
    setSelectedTrapIds([]);
    setShowManualObjEditor(false);

    analyzeCourseBlueprint(activeCourse.content, activeCourse.title, false)
      .then(async (bp) => {
        if (cancelled) return;
        setBlueprint(bp);
        const savedManual = await loadStudentManualObjectives(bp.courseHash);
        if (!cancelled) setManualObjectives(savedManual);
        if (
          uploadedCourse &&
          bp.detectedDiscipline &&
          bp.detectedDiscipline !== "Général" &&
          editedSubject === "Document importé"
        ) {
          setEditedSubject(bp.detectedDiscipline);
        }
      })
      .finally(() => {
        if (!cancelled) setBlueprintLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCourse?.id, activeCourse?.content, contentQuality]);

  // Fusion des objectifs (manuels étudiant + prof / déduits IA)
  const effectiveObjectives = useMemo(() => {
    const base = blueprint?.objectives || [];
    if (manualObjectives.length === 0) return base;
    return [...manualObjectives, ...base];
  }, [blueprint?.objectives, manualObjectives]);

  // Track 100 % dérivé en temps réel depuis la banque réelle de cartes
  const trackMap = useMemo(() => {
    if (!effectiveCourse || !blueprint) return new Map();
    const allTargets = [
      ...blueprint.chapters.map((c) => ({
        trackKey: `ch:${c.id}`,
        recommendedCards: c.recommendedCards,
      })),
      ...effectiveObjectives.map((o) => ({
        trackKey: `obj:${o.id}`,
        recommendedCards: o.recommendedCards,
      })),
      ...blueprint.trapLenses.map((t) => ({
        trackKey: `trap:${t.id}`,
        recommendedCards: t.recommendedCards,
      })),
    ];
    return computeTrackMapForCourse(allCards, effectiveCourse.id, effectiveCourse.title, allTargets);
  }, [effectiveCourse, blueprint, effectiveObjectives, allCards]);

  // Prochain chapitre non encore couvert pour le bouton 1-clic
  const nextUncoveredChapter = useMemo(() => {
    if (!blueprint) return null;
    return (
      blueprint.chapters.find((c) => trackMap.get(`ch:${c.id}`)?.status !== "covered") ||
      blueprint.chapters[0] ||
      null
    );
  }, [blueprint, trackMap]);

  // Budget réaliste calculé STRICTEMENT pour l'angle actif et les éléments cochés
  const activeBudget = useMemo(() => {
    if (!blueprint) return { min: 8, recommended: 12, maxRealistic: 30 };

    if (angle === "relevance") {
      const list =
        selectedChapterIds.length > 0
          ? blueprint.chapters.filter((c) => selectedChapterIds.includes(c.id))
          : blueprint.chapters;
      const min = Math.max(6, Math.min(35, list.reduce((s, x) => s + x.minCards, 0)));
      const rec = Math.max(8, Math.min(40, list.reduce((s, x) => s + x.recommendedCards, 0)));
      const maxR = Math.max(rec, Math.min(50, list.reduce((s, x) => s + x.maxRealisticCards, 0)));
      return { min, recommended: rec, maxRealistic: maxR };
    }

    if (angle === "objectives") {
      const list =
        selectedObjectiveIds.length > 0
          ? effectiveObjectives.filter((o) => selectedObjectiveIds.includes(o.id))
          : effectiveObjectives;
      if (list.length === 0) return { min: 0, recommended: 0, maxRealistic: 0 };
      const min = Math.max(2, Math.min(30, list.reduce((s, x) => s + x.minCards, 0)));
      const rec = Math.max(4, Math.min(35, list.reduce((s, x) => s + x.recommendedCards, 0)));
      const maxR = Math.max(rec, Math.min(45, list.reduce((s, x) => s + x.maxRealisticCards, 0)));
      return { min, recommended: rec, maxRealistic: maxR };
    }

    if (angle === "annales") {
      const list =
        selectedTrapIds.length > 0
          ? blueprint.trapLenses.filter((t) => selectedTrapIds.includes(t.id))
          : blueprint.trapLenses;
      const min = Math.max(4, Math.min(25, list.reduce((s, x) => s + x.minCards, 0)));
      const rec = Math.max(6, Math.min(30, list.reduce((s, x) => s + x.recommendedCards, 0)));
      const maxR = Math.max(rec, Math.min(40, list.reduce((s, x) => s + x.maxRealisticCards, 0)));
      return { min, recommended: rec, maxRealistic: maxR };
    }

    return { min: 8, recommended: 12, maxRealistic: 30 };
  }, [blueprint, angle, selectedChapterIds, selectedObjectiveIds, selectedTrapIds, effectiveObjectives]);

  const activeWordCount = useMemo(() => {
    if (!effectiveCourse?.content) return 0;
    return effectiveCourse.content.trim().split(/\s+/).filter(Boolean).length;
  }, [effectiveCourse]);

  // Pont 0 crédit IA : détecte une synthèse Rem déjà compilée
  const matchedCompiledRem = useMemo<CompiledRemInput | null>(() => {
    if (!effectiveCourse) return null;
    const summaries = getLocalSummaries();
    const targetNorm = normalizeForKey(effectiveCourse.title);
    for (const s of summaries) {
      if (!s.remDocument) continue;
      const sumTitleNorm = normalizeForKey(s.title || s.remDocument.courseTitle || "");
      const matchesTitle =
        targetNorm.length >= 4 &&
        (sumTitleNorm === targetNorm ||
          sumTitleNorm.includes(targetNorm) ||
          targetNorm.includes(sumTitleNorm));
      if (matchesTitle) {
        return adaptCompiledSummaryToRemInput({
          id: s.id,
          courseId: effectiveCourse.id,
          title: effectiveCourse.title,
          subject: effectiveCourse.subject || s.subject,
          remDocument: s.remDocument,
        });
      }
    }
    return null;
  }, [effectiveCourse]);

  // Erreurs QCM liées au cours actif
  const qcmErrorStatus = useMemo(() => {
    if (!effectiveCourse) return null;
    const decks = getSavedQuizDecks();
    return getCourseQcmErrorStatus(effectiveCourse, decks);
  }, [effectiveCourse]);

  const existingQcmFrontSet = useMemo(
    () =>
      new Set(
        allCards
          .filter((c) => c.originMode === "qcm_error")
          .map((c) => normalizeForKey(c.content.front))
      ),
    [allCards]
  );

  useEffect(() => {
    const failed = qcmErrorStatus?.failedQuestions || [];
    const unconverted = failed
      .map((f) => normalizeForKey(f.question.question))
      .filter((k) => !existingQcmFrontSet.has(k));
    setSelectedQcmKeys(unconverted);
  }, [qcmErrorStatus?.failedQuestions, existingQcmFrontSet]);

  const existingForActiveCourse = useMemo(
    () =>
      effectiveCourse
        ? allCards.filter(
            (c) =>
              c.courseId === effectiveCourse.id ||
              normalizeForKey(c.lessonTitle) === normalizeForKey(effectiveCourse.title)
          )
        : [],
    [allCards, effectiveCourse]
  );

  const ingestFile = async (file: File) => {
    setErrorState(null);
    const result = await readFile(file);
    if (!result || !result.content || result.content.trim().length < 120) {
      setErrorState({
        message:
          result?.error ||
          "Impossible d'extraire suffisamment de texte de ce fichier (120 caractères min).",
      });
      return;
    }
    const localId = `upload-${crypto.randomUUID()}`;
    const cleanTitle = formatLessonTitle(file.name.replace(/\.[^.]+$/, ""));
    setUploadedCourse({
      id: localId,
      title: cleanTitle,
      subject: "Document importé",
      content: result.content,
    });
    setSelectedCourseId("");
    onCourseChange?.("");

    // Archive le fichier original (PDF / Word / PowerPoint) sur Supabase et promeut vers le vrai UUID cloud
    void ensureCloudCourseAndConvert({
      title: cleanTitle,
      content: result.content,
      file,
    }).then((cloudId) => {
      if (!cloudId) return;
      setUploadedCourse((prev) => (prev && prev.id === localId ? { ...prev, id: cloudId } : prev));
    });
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await ingestFile(file);
  };

  const handleClearSource = () => {
    setUploadedCourse(null);
    setSelectedCourseId("");
    setResolvedCourse(null);
    setBlueprint(null);
    setManualObjectives([]);
    setSelectedChapterIds([]);
    setSelectedObjectiveIds([]);
    setSelectedTrapIds([]);
    setErrorState(null);
    onCourseChange?.("");
  };

  const handleCompileFromRemSummary = () => {
    if (!matchedCompiledRem) return;
    setErrorState(null);
    const compiledCards = compileRemSummaryToFlashcards(
      matchedCompiledRem,
      ANGLE_META.relevance.label,
      existingForActiveCourse,
      40
    );
    if (compiledCards.length === 0) {
      setErrorState({
        message:
          "Toutes les notions de cette synthèse Rem figurent déjà dans votre banque de flashcards.",
      });
      return;
    }
    onStageReviewCards(compiledCards, {
      sourceLabel: "Compilateur Rem (0 crédit IA)",
    });
  };

  const handleDeduceObjectivesClick = async () => {
    if (!effectiveCourse || !blueprint || isDeducingObjectives) return;
    setErrorState(null);
    setIsDeducingObjectives(true);
    try {
      const updated = await deduceCourseObjectives(
        effectiveCourse.content,
        effectiveCourse.title,
        blueprint
      );
      setBlueprint(updated);
      setSelectedObjectiveIds([]);
    } finally {
      setIsDeducingObjectives(false);
    }
  };

  const handleSaveManualObjectives = async () => {
    if (!effectiveCourse || !blueprint || !manualObjDraft.trim()) return;
    const parsed = parseStudentManualObjectives(
      manualObjDraft,
      effectiveCourse.content,
      blueprint.chapters
    );
    if (parsed.length === 0) return;
    setManualObjectives(parsed);
    await saveStudentManualObjectives(blueprint.courseHash, parsed);
    setSelectedObjectiveIds(parsed.map((o) => o.id));
    setShowManualObjEditor(false);
  };

  const handleGenerate = async () => {
    if (!effectiveCourse || isGenerating) return;
    setErrorState(null);

    // ── ANGLE 4 : ERREURS QCM ────────────────────────────────────────────────
    if (angle === "qcm_error") {
      const picked = (qcmErrorStatus?.failedQuestions || []).filter((f) =>
        selectedQcmKeys.includes(normalizeForKey(f.question.question))
      );
      if (picked.length === 0) {
        setErrorState({ message: "Cochez au moins une erreur QCM à convertir." });
        return;
      }

      if (!mutateQcmActive) {
        const directCards = buildCourseFailedQcmFlashcards(
          effectiveCourse,
          picked,
          ANGLE_META.qcm_error.label
        );
        const existingHashes = new Set(allCards.map((c) => c.contentHash));
        const fresh = directCards.filter((c) => !existingHashes.has(c.contentHash));
        if (fresh.length === 0) {
          setErrorState({
            message: "Les erreurs QCM sélectionnées figurent déjà dans votre banque.",
          });
          return;
        }
        onStageReviewCards(fresh, {
          sourceLabel: "Import Erreurs QCM (0 crédit IA)",
        });
        return;
      }

      setIsGenerating(true);
      const mutController = new AbortController();
      const jobId = generationTracker.startJob({
        id: `flashcards-mut-${crypto.randomUUID()}`,
        kind: "flashcards",
        title: `${effectiveCourse.title} · Mutation QCM`,
        stepLabel: "Mutation en cartes actives (Triage / Trous)…",
        pct: 16,
        targetCount: picked.length,
        targetRoute: "/flashcards",
        onCancel: () => mutController.abort(),
        onRetry: () => {
          void handleGenerate();
        },
      });
      try {
        const mutated = await mutateQcmErrorsToActiveCards({
          course: effectiveCourse,
          failedItems: picked,
          nodeName: ANGLE_META.qcm_error.label,
          signal: mutController.signal,
        });
        if (mutController.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return;
        }
        generationTracker.completeJob(jobId, {
          stepLabel: `${mutated.length} cartes actives prêtes`,
          readyCount: mutated.length,
          targetCount: picked.length,
        });
        onStageReviewCards(mutated, {
          sourceLabel: "Mutation active Erreurs QCM",
        });
      } catch (err) {
        if (mutController.signal.aborted) {
          generationTracker.dismissJob(jobId);
          setErrorState({ message: "Mutation annulée." });
          return;
        }
        const msg = err instanceof Error ? err.message : "Échec de la mutation active.";
        generationTracker.failJob(jobId, msg);
        setErrorState({ message: msg });
      } finally {
        setIsGenerating(false);
      }
      return;
    }

    // ── ANGLES 1, 2, 3 : CONSTRUCTION STRICTE DES CIBLES SANS OVERLAP ────────
    if (!blueprint) return;
    let generationTargets: GenerationTargetPayload[] = [];

    if (angle === "relevance") {
      const picked =
        selectedChapterIds.length > 0
          ? blueprint.chapters.filter((c) => selectedChapterIds.includes(c.id))
          : blueprint.chapters;
      generationTargets = picked.map((c) => ({
        trackKey: `ch:${c.id}`,
        title: c.title,
        hints: c.subtopics,
        ranges: [{ startChar: c.startChar, endChar: c.endChar }],
        weightPct: c.coveragePct,
      }));
    } else if (angle === "objectives") {
      const picked =
        selectedObjectiveIds.length > 0
          ? effectiveObjectives.filter((o) => selectedObjectiveIds.includes(o.id))
          : effectiveObjectives;
      if (picked.length === 0) {
        setErrorState({
          message: "Déduisez les objectifs clés du cours ou collez vos propres objectifs ci-dessus.",
        });
        return;
      }
      generationTargets = picked.map((o) => ({
        trackKey: `obj:${o.id}`,
        title: o.label,
        hints: [`Objectif (${o.source}) : ${o.label}`],
        ranges: o.matchedRanges,
        weightPct: Math.max(10, Math.round(100 / picked.length)),
      }));
    } else if (angle === "annales") {
      const picked =
        selectedTrapIds.length > 0
          ? blueprint.trapLenses.filter((t) => selectedTrapIds.includes(t.id))
          : blueprint.trapLenses;
      generationTargets = picked.map((t) => ({
        trackKey: `trap:${t.id}`,
        title: t.title,
        hints: [`Format privilégié : ${t.preferredKind}`, ...t.previews],
        ranges: t.matchedRanges,
        weightPct: Math.max(15, Math.round(100 / Math.max(1, picked.length))),
      }));
    }

    setIsGenerating(true);
    const abortController = new AbortController();
    const jobId = generationTracker.startJob({
      id: `flashcards-${crypto.randomUUID()}`,
      kind: "flashcards",
      title: effectiveCourse.title,
      stepLabel: "Compilation Blueprint v5…",
      pct: 14,
      targetCount: batchCount,
      targetRoute: "/flashcards",
      onCancel: () => abortController.abort(),
      onRetry: () => {
        void handleGenerate();
      },
    });

    try {
      const profile = getSavedStudentProfile();
      const result = await generateAiFlashcards({
        course: effectiveCourse,
        mode: angle,
        nodeName: angleNodeLabel,
        count: batchCount,
        existingForCourse: existingForActiveCourse,
        targetFocusLabels: generationTargets.map((t) =>
          t.hints.length > 0 ? `${t.title} — ${t.hints.join(", ")}` : t.title
        ),
        generationTargets,
        interactiveMix,
        enabledModalities,
        studyLevel: profile.studyLevel,
        persistImmediately: false,
        signal: abortController.signal,
      });

      generationTracker.completeJob(jobId, {
        stepLabel: `${result.cards.length} flashcards prêtes pour validation`,
        readyCount: result.cards.length,
        targetCount: result.cards.length,
      });
      onStageReviewCards(result.cards, {
        sourceLabel: interactiveMix ? "Moteur Blueprint v5 · Formats actifs" : "Moteur Blueprint v5",
        rejectedCount: result.qualityGate?.rejected,
        quotaRemainingDay: result.quota?.remainingDay,
      });
    } catch (err) {
      const isAbort = abortController.signal.aborted;
      const message = isAbort
        ? "Génération annulée."
        : err instanceof Error
        ? err.message
        : "La génération IA a échoué. Veuillez réessayer.";
      if (isAbort) {
        generationTracker.dismissJob(jobId);
      } else {
        generationTracker.failJob(jobId, message);
      }
      setErrorState({
        message,
        upgradeRequired: err instanceof FlashcardGenerationError ? err.upgradeRequired : false,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSubmitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualFront.trim() || !manualBack.trim()) return;
    const lesson = manualLesson.trim() || effectiveCourse?.title || "Notes personnelles";
    const items = manualItems
      .split("\n")
      .map((l) => l.replace(/^[•\-*\d.)]+\s*/, "").trim())
      .filter(Boolean);

    const card = createManualFlashcard({
      courseId: effectiveCourse?.id || `manual-${normalizeForKey(lesson) || "notes"}`,
      lessonTitle: lesson,
      subject: effectiveCourse?.subject || "Général",
      nodeName: ANGLE_META.manual.label,
      sectionTitle: manualSection.trim() || lesson,
      kind: manualKind,
      front: manualFront,
      backSummary: manualBack,
      backItems: items,
      examTrap: manualTrap.trim() || undefined,
    });
    await onSaveDirectCards([card]);
    setManualFront("");
    setManualBack("");
    setManualItems("");
    setManualTrap("");
  };

  const canGenerate =
    Boolean(effectiveCourse) &&
    !loadingCourse &&
    !isGenerating &&
    !blueprintLoading &&
    (angle === "qcm_error"
      ? selectedQcmKeys.length > 0
      : contentQuality === "ok" &&
        Boolean(blueprint) &&
        (angle !== "objectives" || effectiveObjectives.length > 0));

  const angleOptions: Array<{
    id: StudioAngle;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    desc: string;
    disabled: boolean;
  }> = [
    {
      id: "relevance",
      icon: Shuffle,
      title: "Parcours Intégral",
      desc: "Track par grands chapitres réels du cours, du début à la fin.",
      disabled: false,
    },
    {
      id: "objectives",
      icon: Target,
      title: "Objectifs du cours",
      desc: "Ciblage 1:1 sur les objectifs pédagogiques uniquement.",
      disabled: false,
    },
    {
      id: "annales",
      icon: ShieldAlert,
      title: "Pièges & Différentiels",
      desc: "Radar de friction : duels A vs B, seuils, exclusions, décisions.",
      disabled: false,
    },
    {
      id: "qcm_error",
      icon: AlertCircle,
      title: "Erreurs QCM",
      desc: qcmErrorStatus?.isAccessible
        ? `${qcmErrorStatus.failedQuestions.length} question(s) ratée(s) détectée(s).`
        : "Aucune erreur QCM sur ce cours.",
      disabled: Boolean(effectiveCourse) && !qcmErrorStatus?.isAccessible,
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      {/* Navigation interne du studio de création */}
      <div className="flex justify-center sm:justify-start">
        <div
          role="tablist"
          aria-label="Méthode de création"
          className="inline-flex flex-wrap items-center rounded-xl border border-border bg-secondary/60 p-1"
        >
          {[
            { id: "ai" as const, label: "Depuis un cours", icon: Sparkles },
            { id: "manual" as const, label: "Carte guidée", icon: PenLine },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={studioTab === tab.id}
                onClick={() => {
                  setStudioTab(tab.id);
                  setErrorState(null);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  studioTab === tab.id
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {studioTab === "ai" && (
        <div className="space-y-6 rounded-2xl border border-border/80 bg-card p-5 sm:p-7">
          <input
            id="flashcard-studio-course-upload"
            name="flashcardCourseFile"
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,.pptx,.ppt,.odt,.rtf,.txt,.md"
            onChange={(e) => void handleFileImport(e)}
            className="hidden"
          />

          {/* SUPPORT DE COURS : ZONE D'IMPORTATION -> CARTE DU COURS CHARGÉ (ÉDITABLE) */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Support de cours
            </h2>

            {loadingCourse && !uploadedCourse ? (
              <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-border/80 bg-secondary/25 px-6 py-10 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                <span>Chargement du texte intégral du cours…</span>
              </div>
            ) : !effectiveCourse ? (
              /* Zone d'importation compacte & ergonomique */
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <label
                  htmlFor="flashcard-studio-dropzone-upload"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void ingestFile(f);
                  }}
                  className={cn(
                    "group flex flex-1 cursor-pointer items-center gap-3 rounded-xl border border-dashed px-4 py-3 transition-colors",
                    isDragging
                      ? "border-primary bg-primary/[0.08]"
                      : "border-border/90 bg-background/50 hover:border-primary/60 hover:bg-primary/[0.03]",
                    isReading && "pointer-events-none opacity-65"
                  )}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    {isReading ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileUp className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 text-left">
                    <p className="truncate text-xs font-semibold text-foreground">
                      {isReading ? "Extraction en cours…" : "Importer un fichier (PDF, PPTX, DOCX)"}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      Glissez-déposez ou cliquez pour parcourir votre appareil
                    </p>
                  </div>
                  <input
                    id="flashcard-studio-dropzone-upload"
                    name="flashcardDropzoneFile"
                    type="file"
                    accept=".pdf,.doc,.docx,.pptx,.ppt,.odt,.rtf,.txt,.md"
                    onChange={(e) => void handleFileImport(e)}
                    disabled={isReading}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={libraryModalOpen}
                  onClick={() => setLibraryModalOpen(true)}
                  className="inline-flex h-[54px] shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span className="tabular-nums">Bibliothèque ({courses.length})</span>
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-primary/35 bg-primary/5 p-4 sm:p-5 space-y-3.5">
                {isEditingMeta ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label htmlFor="flashcard-studio-course-title" className="text-[11px] font-medium text-muted-foreground">
                          Titre du cours
                        </label>
                        <Input
                          id="flashcard-studio-course-title"
                          name="courseTitle"
                          value={editedTitle}
                          onChange={(e) => setEditedTitle(e.target.value)}
                          className="h-9 rounded-xl bg-background text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="flashcard-studio-course-subject" className="text-[11px] font-medium text-muted-foreground">
                          Matière / Discipline
                        </label>
                        <Input
                          id="flashcard-studio-course-subject"
                          name="courseSubject"
                          value={editedSubject}
                          onChange={(e) => setEditedSubject(e.target.value)}
                          className="h-9 rounded-xl bg-background text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setIsEditingMeta(false)}
                        className="h-8 rounded-lg text-xs gap-1"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Valider</span>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-background border border-border/70 text-primary">
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm sm:text-base font-semibold text-foreground">
                            {effectiveCourse.title}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setIsEditingMeta(true)}
                            aria-label="Modifier le titre ou la matière du cours"
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                          <span>{effectiveCourse.subject || "Général"}</span>
                          {activeWordCount > 0 && (
                            <span>· {activeWordCount.toLocaleString("fr-FR")} mots</span>
                          )}
                          {blueprint && (
                            <span>· {blueprint.chapters.length} chapitres</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-haspopup="dialog"
                        aria-expanded={libraryModalOpen}
                        onClick={() => setLibraryModalOpen(true)}
                        className="h-8 rounded-lg bg-background text-xs"
                      >
                        Bibliothèque
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isReading}
                        onClick={() => fileInputRef.current?.click()}
                        className="h-8 rounded-lg bg-background text-xs"
                      >
                        Fichier
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={handleClearSource}
                        aria-label="Retirer ce cours"
                        className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                )}

                {/* Pont 0 crédit IA : Synthèse Rem déjà compilée */}
                {matchedCompiledRem && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/75 bg-background px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span className="text-xs text-foreground">
                        Synthèse Rem disponible — compilez ses concepts en 0 crédit IA
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={isGenerating}
                      onClick={handleCompileFromRemSummary}
                      className="h-8 rounded-lg text-xs font-semibold gap-1.5"
                    >
                      <Zap className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <span>Compiler (0 crédit)</span>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* ANGLE PÉDAGOGIQUE (4 OPTIQUES STRICTEMENT DISTINCTES) */}
          <section className="space-y-2.5 border-t border-border/60 pt-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Angle pédagogique
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {angleOptions.map((opt) => {
                const Icon = opt.icon;
                const active = angle === opt.id && !opt.disabled;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    disabled={opt.disabled}
                    onClick={() => {
                      if (opt.disabled) return;
                      setAngle(opt.id);
                      setErrorState(null);
                    }}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      opt.disabled
                        ? "cursor-not-allowed border-border/60 bg-secondary/20 opacity-50"
                        : active
                        ? "border-primary bg-primary/10"
                        : "border-border/75 bg-background hover:border-foreground/25"
                    )}
                  >
                    <Icon
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0",
                        active ? "text-primary" : "text-muted-foreground"
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <span className="text-xs font-semibold text-foreground">{opt.title}</span>
                      <p className="text-[11.5px] text-muted-foreground leading-snug">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ZONE DE CIBLAGE MÉTAMORPHE + TRACK 100 % DÉRIVÉ */}
          {effectiveCourse && (contentQuality === "ok" || angle === "qcm_error") && (
            <section className="space-y-3 border-t border-border/60 pt-5">
              {blueprintLoading && angle !== "qcm_error" ? (
                <div className="space-y-2.5">
                  <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
                    <span>Cartographie du cours (chapitres, objectifs et radar de pièges)…</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-24 rounded-xl border border-border/60 bg-secondary/40 animate-pulse"
                      />
                    ))}
                  </div>
                </div>
              ) : angle === "relevance" && blueprint ? (
                /* ── VUE 1 : TRACK PAR GRANDS CHAPITRES RÉELS ── */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground tabular-nums">
                        Track par chapitres ({blueprint.chapters.length})
                      </h2>
                      <p className="text-[11.5px] text-muted-foreground tabular-nums">
                        {selectedChapterIds.length === 0
                          ? "Balayage intégral (100 % du cours). Cochez un chapitre pour l'attaquer en profondeur."
                          : `${selectedChapterIds.length} chapitre(s) ciblé(s) · ~${activeBudget.min}–${activeBudget.recommended} cartes conseillées.`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {nextUncoveredChapter && selectedChapterIds.length === 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChapterIds([nextUncoveredChapter.id]);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="max-w-[160px] truncate">
                            Attaquer « {nextUncoveredChapter.title} »
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </button>
                      )}
                      {selectedChapterIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChapterIds([]);
                          }}
                          className="rounded text-xs font-medium text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          Tout le cours
                        </button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={blueprintLoading}
                        onClick={() => void runBlueprintScan(effectiveCourse, true)}
                        aria-label="Ré-analyser la structure du cours"
                        className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground"
                      >
                        <RefreshCw
                          className={cn("h-3.5 w-3.5", blueprintLoading && "animate-spin")}
                          aria-hidden="true"
                        />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {blueprint.chapters.map((ch) => {
                      const selected = selectedChapterIds.includes(ch.id);
                      const tr = trackMap.get(`ch:${ch.id}`);
                      const pctRatio = Math.min(1, Math.max(0, (tr?.pct || 0) / 100));
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setSelectedChapterIds((prev) =>
                              prev.includes(ch.id)
                                ? prev.filter((id) => id !== ch.id)
                                : [...prev, ch.id]
                            );
                          }}
                          className={cn(
                            "flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 text-left transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            selected
                              ? "border-primary bg-primary/10"
                              : "border-border/80 bg-background hover:border-foreground/25"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-[13px] font-semibold leading-snug text-foreground">
                                {ch.title}
                              </p>
                              <p className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
                                {ch.minCards}–{ch.recommendedCards} cartes estimées
                              </p>
                            </div>
                            <span
                              className={cn(
                                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background"
                              )}
                            >
                              {selected && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between font-mono text-[10.5px] text-muted-foreground tabular-nums">
                              <span>
                                {tr?.createdCount || 0} / {ch.recommendedCards} créées
                              </span>
                              {tr?.status === "covered" && (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  <span>Couvert</span>
                                </span>
                              )}
                            </div>
                            <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
                              <div
                                className={cn(
                                  "h-full w-full origin-left rounded-full transition-transform duration-200",
                                  tr?.status === "covered" ? "bg-emerald-500" : "bg-primary"
                                )}
                                style={{ transform: `scaleX(${pctRatio})` }}
                              />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : angle === "objectives" && blueprint ? (
                /* ── VUE 2 : OBJECTIFS PÉDAGOGIQUES UNIQUEMENT (1:1) ── */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground tabular-nums">
                        Objectifs pédagogiques ciblés ({effectiveObjectives.length})
                      </h2>
                      <p className="text-[11.5px] text-muted-foreground">
                        {effectiveObjectives.length > 0
                          ? "Les flashcards répondront strictement aux objectifs sélectionnés et à leurs passages exacts."
                          : "Aucun objectif explicite n'a été rédigé dans ce support."}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedObjectiveIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedObjectiveIds([]);
                          }}
                          className="rounded text-xs font-medium text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          Tous les objectifs
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowManualObjEditor((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ClipboardPaste className="h-3 w-3 text-primary" aria-hidden="true" />
                        <span>{showManualObjEditor ? "Fermer" : "Coller mes objectifs"}</span>
                      </button>
                    </div>
                  </div>

                  {effectiveObjectives.length === 0 && !showManualObjEditor && (
                    <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-5 text-center space-y-3">
                      <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                        Ce support ne comporte pas de chapeau d&apos;objectifs rédigé par
                        l&apos;enseignant. Extrayez les objectifs implicites du plan, collez votre
                        propre liste ou basculez sur le Parcours Intégral.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isDeducingObjectives}
                          onClick={() => void handleDeduceObjectivesClick()}
                          className="h-9 rounded-xl text-xs gap-1.5"
                        >
                          {isDeducingObjectives ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {isDeducingObjectives
                              ? "Analyse en cours…"
                              : "Déduire les objectifs clés"}
                          </span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setShowManualObjEditor(true)}
                          className="h-9 rounded-xl text-xs gap-1.5"
                        >
                          <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Coller mes objectifs</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setAngle("relevance");
                          }}
                          className="h-9 rounded-xl text-xs"
                        >
                          Basculer sur Parcours Intégral
                        </Button>
                      </div>
                    </div>
                  )}

                  {showManualObjEditor && (
                    <div className="rounded-xl border border-primary/35 bg-primary/5 p-4 space-y-2.5">
                      <label htmlFor="flashcard-studio-manual-objectives" className="text-xs font-medium text-foreground block">
                        Collez ou saisissez vos objectifs (1 par ligne)
                      </label>
                      <Textarea
                        id="flashcard-studio-manual-objectives"
                        name="manualObjectives"
                        rows={4}
                        value={manualObjDraft}
                        onChange={(e) => setManualObjDraft(e.target.value)}
                        placeholder={[
                          "1. Définir la notion et son mécanisme principal",
                          "2. Distinguer les formes simples et sévères",
                          "3. Énoncer la conduite à tenir de première intention",
                        ].join("\n")}
                        className="rounded-xl text-xs bg-background"
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setShowManualObjEditor(false)}
                          className="h-8 rounded-lg text-xs"
                        >
                          Annuler
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={!manualObjDraft.trim()}
                          onClick={() => void handleSaveManualObjectives()}
                          className="h-8 rounded-lg text-xs gap-1"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Appliquer ces objectifs</span>
                        </Button>
                      </div>
                    </div>
                  )}

                  {effectiveObjectives.length > 0 && (
                    <div className="space-y-2">
                      {effectiveObjectives.map((obj) => {
                        const selected = selectedObjectiveIds.includes(obj.id);
                        const tr = trackMap.get(`obj:${obj.id}`);
                        const badgeText =
                          obj.source === "professor"
                            ? "Professeur"
                            : obj.source === "student_manual"
                            ? "Mes objectifs"
                            : "Déduit du cours";
                        const statusLabel =
                          tr?.status === "covered"
                            ? "Couvert"
                            : tr?.status === "in_progress"
                            ? "Partiel"
                            : "Non couvert";

                        return (
                          <button
                            key={obj.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setSelectedObjectiveIds((prev) =>
                                prev.includes(obj.id)
                                  ? prev.filter((id) => id !== obj.id)
                                  : [...prev, obj.id]
                              );
                            }}
                            className={cn(
                              "flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              selected
                                ? "border-primary bg-primary/10"
                                : "border-border/80 bg-background hover:border-foreground/25"
                            )}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-xs sm:text-[13px] font-medium leading-snug text-foreground">
                                {obj.label}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                                <Badge variant="secondary" className="text-[10px] font-sans px-1.5 py-0">
                                  {badgeText}
                                </Badge>
                                <span>
                                  {tr?.createdCount || 0} / {obj.recommendedCards} cartes
                                </span>
                                <span
                                  className={cn(
                                    tr?.status === "covered" &&
                                      "font-semibold text-emerald-600 dark:text-emerald-400"
                                  )}
                                >
                                  · {statusLabel}
                                </span>
                              </div>
                            </div>
                            <span
                              className={cn(
                                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background"
                              )}
                            >
                              {selected && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : angle === "annales" && blueprint ? (
                /* ── VUE 3 : RADAR DE FRICTION (PIÈGES & DIFFÉRENTIELS RÉELS) ── */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Radar de friction détecté dans ce cours
                      </h2>
                      <p className="text-[11.5px] text-muted-foreground">
                        Lentilles d&apos;erreurs d&apos;examen réellement extraites de cette leçon.
                      </p>
                    </div>
                    {selectedTrapIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTrapIds([]);
                        }}
                        className="rounded text-xs font-medium text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        Toutes les lentilles
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {blueprint.trapLenses.map((lens) => {
                      const selected = selectedTrapIds.includes(lens.id);
                      const tr = trackMap.get(`trap:${lens.id}`);
                      return (
                        <button
                          key={lens.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setSelectedTrapIds((prev) =>
                              prev.includes(lens.id)
                                ? prev.filter((id) => id !== lens.id)
                                : [...prev, lens.id]
                            );
                          }}
                          className={cn(
                            "flex flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            selected
                              ? "border-primary bg-primary/10"
                              : "border-border/80 bg-background hover:border-foreground/25"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-[13px] font-semibold text-foreground leading-snug">
                                {lens.title}
                              </p>
                              <p className="font-mono text-[10.5px] text-amber-700 dark:text-amber-400 tabular-nums">
                                {lens.minCards}–{lens.recommendedCards} pièges ·{" "}
                                {tr?.createdCount || 0} déminés
                              </p>
                            </div>
                            <span
                              className={cn(
                                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background"
                              )}
                            >
                              {selected && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
                            </span>
                          </div>

                          {lens.previews.length > 0 && (
                            <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                              {lens.previews.join(" · ")}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : angle === "qcm_error" && qcmErrorStatus ? (
                /* ── VUE 4 : ERREURS QCM (0 CRÉDIT + SWITCH MUTATION ACTIVE) ── */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground tabular-nums">
                        Questions QCM ratées ({selectedQcmKeys.length} /{" "}
                        {qcmErrorStatus.failedQuestions.length})
                      </h2>
                      <p className="text-[11.5px] text-muted-foreground">
                        Conversion directe gratuite par défaut, ou activez la mutation en Triage /
                        Trous.
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={mutateQcmActive}
                      onClick={() => setMutateQcmActive((v) => !v)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        mutateQcmActive
                          ? "border-primary/50 bg-primary/10 text-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Wand2
                        className={cn("h-3.5 w-3.5", mutateQcmActive && "text-primary")}
                        aria-hidden="true"
                      />
                      <span>
                        {mutateQcmActive
                          ? "Mutation active (Triage / Trous · IA)"
                          : "Conversion directe (0 crédit)"}
                      </span>
                    </button>
                  </div>

                  <div className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                    {qcmErrorStatus.failedQuestions.map((item) => {
                      const key = normalizeForKey(item.question.question);
                      const checked = selectedQcmKeys.includes(key);
                      const alreadyConverted = existingQcmFrontSet.has(key);
                      return (
                        <button
                          key={item.question.id}
                          type="button"
                          aria-pressed={checked}
                          onClick={() =>
                            setSelectedQcmKeys((prev) =>
                              prev.includes(key)
                                ? prev.filter((k) => k !== key)
                                : [...prev, key]
                            )
                          }
                          className={cn(
                            "flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            checked
                              ? "border-primary/60 bg-primary/5"
                              : "border-border/70 bg-background opacity-75 hover:opacity-100"
                          )}
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="line-clamp-2 font-medium text-foreground">
                              {item.question.question}
                            </p>
                            <span className="font-mono text-[10.5px] text-muted-foreground">
                              {alreadyConverted ? "Déjà dans votre banque" : "À convertir"}
                            </span>
                          </div>
                          <span
                            className={cn(
                              "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                              checked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background"
                            )}
                          >
                            {checked && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>
          )}

          {/* QUANTITÉ CALIBRÉE + FORMATS ACTIFS */}
          {effectiveCourse && angle !== "qcm_error" && activeBudget.recommended > 0 && (
            <section className="space-y-4 border-t border-border/60 pt-5">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Nombre de flashcards
                  </h2>
                  {batchCount > activeBudget.maxRealistic && (
                    <span className="text-[11.5px] font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                      Densité estimée : ~{activeBudget.maxRealistic} notions max dans cette
                      sélection
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {PRESET_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={batchCount === n}
                      onClick={() => setBatchCount(n)}
                      className={cn(
                        "h-10 min-w-[3.25rem] rounded-xl border px-3 font-mono text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        batchCount === n
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/75 bg-background text-foreground hover:border-foreground/25"
                      )}
                    >
                      {n}
                    </button>
                  ))}

                  {!PRESET_COUNTS.includes(activeBudget.recommended as 8 | 12 | 16 | 20 | 30) && (
                    <button
                      type="button"
                      aria-pressed={batchCount === activeBudget.recommended}
                      onClick={() => setBatchCount(activeBudget.recommended)}
                      className={cn(
                        "h-10 rounded-xl border px-3.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        batchCount === activeBudget.recommended
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
                      )}
                    >
                      Conseillé ({activeBudget.recommended})
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/75 bg-secondary/25 px-4 py-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-foreground">
                    Modalités actives pour ce lot
                  </p>
                  <p className="text-[11.5px] text-muted-foreground leading-snug">
                    Activez ou désactivez librement les formats ; la rigueur s&apos;adapte automatiquement via FSRS-6.
                  </p>
                </div>
                <ModalityFilterPopover
                  enabled={enabledModalities}
                  onChange={setEnabledModalities}
                />
              </div>
            </section>
          )}

          {/* Alerte qualité texte ou erreur serveur honnête */}
          {!loadingCourse && effectiveCourse && contentQuality !== "ok" && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-foreground">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                Le texte enregistré pour ce cours est trop court ou illisible. Importez le document
                d&apos;origine ci-dessus.
              </span>
            </div>
          )}

          {errorState && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorState.message}</span>
              </div>
              {errorState.upgradeRequired && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => navigate("/pricing")}
                  className="h-8 rounded-lg text-xs"
                >
                  Voir les offres
                </Button>
              )}
            </div>
          )}

          {/* BOUTON GÉNÉRER CENTRÉ */}
          <div className="flex justify-center border-t border-border/60 pt-5">
            <Button
              type="button"
              disabled={!canGenerate}
              onClick={() => void handleGenerate()}
              className="h-11 w-full sm:w-auto sm:min-w-[260px] rounded-xl px-7 text-sm font-semibold gap-2"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Génération en cours…</span>
                </>
              ) : angle === "qcm_error" ? (
                <>
                  <Target className="h-4 w-4" aria-hidden="true" />
                  <span className="tabular-nums">
                    {mutateQcmActive
                      ? `Muter ${selectedQcmKeys.length} erreur(s) en cartes actives`
                      : `Convertir ${selectedQcmKeys.length} erreur(s) QCM (0 crédit)`}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span className="tabular-nums">Générer {batchCount} flashcards</span>
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {studioTab === "manual" && (
        <form
          onSubmit={(e) => void handleSubmitManual(e)}
          className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 sm:p-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              value={manualLesson}
              onChange={(e) => setManualLesson(e.target.value)}
              placeholder="Leçon"
              className="h-9 rounded-xl text-xs"
            />
            <Input
              value={manualSection}
              onChange={(e) => setManualSection(e.target.value)}
              placeholder="Section (optionnel)"
              className="h-9 rounded-xl text-xs"
            />
            <select
              id="flashcard-studio-manual-kind"
              name="manualKind"
              aria-label="Type de flashcard"
              value={manualKind}
              onChange={(e) => setManualKind(e.target.value as RemCardKind)}
              className="h-9 rounded-xl border border-border bg-background px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="concept">Concept</option>
              <option value="descriptor">Descripteur</option>
              <option value="multi_set">Ensemble (puces)</option>
              <option value="multi_list">Séquence ordonnée</option>
              <option value="qa">Question directe</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="flashcard-studio-manual-front" className="text-xs font-medium text-muted-foreground">Question (Recto)</label>
            <Textarea
              id="flashcard-studio-manual-front"
              name="manualFront"
              required
              value={manualFront}
              onChange={(e) => setManualFront(e.target.value)}
              rows={2}
              placeholder="Formulez une question précise et autonome…"
              className="rounded-xl text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="flashcard-studio-manual-back" className="text-xs font-medium text-muted-foreground">
              Réponse directe (Verso)
            </label>
            <Textarea
              id="flashcard-studio-manual-back"
              name="manualBack"
              required
              value={manualBack}
              onChange={(e) => setManualBack(e.target.value)}
              rows={3}
              placeholder="Réponse concise et rigoureuse…"
              className="rounded-xl text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Textarea
              value={manualItems}
              onChange={(e) => setManualItems(e.target.value)}
              rows={3}
              placeholder="Points clés (1 par ligne, optionnel)…"
              className="rounded-xl text-xs"
            />
            <Textarea
              value={manualTrap}
              onChange={(e) => setManualTrap(e.target.value)}
              rows={3}
              placeholder="Piège d'examen à éviter (optionnel)…"
              className="rounded-xl text-xs"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={!manualFront.trim() || !manualBack.trim()}
              className="h-9 rounded-xl px-4 text-xs font-semibold"
            >
              Enregistrer la carte
            </Button>
          </div>
        </form>
      )}

      <CourseLibraryModal
        open={libraryModalOpen}
        courses={courses}
        selectedCourseId={uploadedCourse ? "" : selectedCourseId}
        onSelect={(course) => {
          setUploadedCourse(null);
          setSelectedCourseId(course.id);
          onCourseChange?.(course.id);
        }}
        onClose={() => setLibraryModalOpen(false)}
      />
    </div>
  );
};
