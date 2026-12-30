import { useCallback, useRef, useState } from "react";
import type {
  CognitiveTier,
  CourseChapterBlock,
  CourseSourceItem,
  QcmModeV2,
  QuestionArchetype,
  QuizQuestion,
  QuizSeriesSession,
} from "@/types/quiz";
import {
  generateQcmV2,
  segmentCourseV2,
  type ProfessorStyleProfile,
  type SegmentCourseV2Result,
} from "@/lib/dawiaQcmEngine";
import {
  buildQuestionSemanticSignatureText,
  deduplicateQuestionsSemantically,
  segmentCourseIntoChapters,
} from "@/lib/qcmPedagogyEngine";
import {
  createUuid,
  extractCleanRootName,
  formatMinuteTimestamp,
  mapV2QuestionsToQuizQuestions,
  normalizeStudioMode,
  resolveEffectiveQuestionTarget,
  type StudioMode,
} from "@/lib/qcmConstructeurHelpers";
import { notify } from "@/lib/notificationHub";
import {
  createCooperativePauseGate,
  generationTracker,
} from "@/contexts/GenerationTrackerContext";

export interface GenerationProgressState {
  pct: number;
  stepLabel: string;
  readyCount: number;
  targetCount: number;
  etaSeconds: number;
  kind: "new" | "append" | "chapter";
}

export interface GenerateSeriesParams {
  course: CourseSourceItem;
  mode: StudioMode;
  questionCount: number;
  chapterIndex?: number;
  chapterIndices?: number[];
  folderName?: string;
  selectedFormats: QuestionArchetype[];
  clinicalCaseMode: "isole" | "progressif";
  useAnnaleCalibration: boolean;
  annaleFiles: Array<{ id: string; name: string; excerpt: string }>;
  professorStyle: ProfessorStyleProfile | null;
  includeCrossChapterReview?: boolean;
  kind?: "new" | "chapter";
}

export interface AppendQuestionsParams {
  series: QuizSeriesSession;
  sourceCourse: CourseSourceItem;
  count?: number;
  selectedFormats: QuestionArchetype[];
  clinicalCaseMode: "isole" | "progressif";
  useAnnaleCalibration: boolean;
  annaleFiles: Array<{ id: string; name: string; excerpt: string }>;
  professorStyle: ProfessorStyleProfile | null;
}

const STREAM_BATCH_SIZE = 10;

export function useQcmGeneration(deps: {
  seriesListRef: React.MutableRefObject<QuizSeriesSession[]>;
  setSeriesList: React.Dispatch<React.SetStateAction<QuizSeriesSession[]>>;
  persistSeriesToCloud: (series: QuizSeriesSession) => Promise<void>;
  openSeriesInPassation: (series: QuizSeriesSession, asExamMode: boolean) => void;
  onSeriesReadyToView?: (series: QuizSeriesSession) => void;
  onCourseSegmentsHydrated?: (courseId: string, result: SegmentCourseV2Result) => void;
}) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<GenerationProgressState | null>(
    null
  );
  const [lastGenerationError, setLastGenerationError] = useState<string | null>(null);

  const lockRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const pauseGateRef = useRef<ReturnType<typeof createCooperativePauseGate> | null>(null);
  const activeJobIdRef = useRef<string | null>(null);

  const cancelGeneration = useCallback(() => {
    pauseGateRef.current?.resume();
    pauseGateRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;
    lockRef.current = false;
    setIsGenerating(false);
    setGenerationProgress(null);
    if (activeJobIdRef.current) {
      const idToClear = activeJobIdRef.current;
      activeJobIdRef.current = null;
      generationTracker.dismissJob(idToClear);
    }
    notify.info("Génération annulée.");
  }, []);

  /**
   * Prépare et persiste en base le découpage sémantique d'un cours (1 seule passe, 0 crédit ensuite).
   */
  const prepareCourseSegments = useCallback(
    async (course: CourseSourceItem, forceRecompute = false): Promise<SegmentCourseV2Result | null> => {
      if (!course?.content || course.content.trim().length < 60) return null;
      const res = await segmentCourseV2({
        courseId: course.id,
        courseTitle: course.cleanRootName || course.title,
        courseContent: course.content,
        forceRecompute,
      });
      if (res) {
        deps.onCourseSegmentsHydrated?.(course.id, res);
      }
      return res;
    },
    [deps]
  );

  const generateSeries = useCallback(
    async (params: GenerateSeriesParams): Promise<QuizSeriesSession | null> => {
      if (lockRef.current) {
        notify.info("Une génération est déjà en cours.");
        return null;
      }

      const {
        course,
        mode: rawMode,
        questionCount,
        chapterIndex = 0,
        chapterIndices,
        folderName,
        selectedFormats,
        useAnnaleCalibration,
        annaleFiles,
        professorStyle,
        kind = "new",
      } = params;

      if (!course || !course.content || course.content.trim().length < 60) {
        const msg = "Le support de cours sélectionné est vide ou trop court.";
        setLastGenerationError(msg);
        notify.error(msg);
        return null;
      }

      // Purge stricte à 2 modes : "entrainement" | "concours"
      const mode: QcmModeV2 = normalizeStudioMode(rawMode);
      const isCompetition = mode === "concours";
      const effectiveUseAnnale = useAnnaleCalibration && annaleFiles.length > 0;
      const canonicalCourseRootTitle =
        course.cleanRootName || extractCleanRootName(course.title);

      lockRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      const pauseGate = createCooperativePauseGate(controller.signal);
      pauseGateRef.current = pauseGate;
      setIsGenerating(true);
      setLastGenerationError(null);

      const newSeriesId = createUuid();
      const jobId = `qcm-${newSeriesId}`;
      activeJobIdRef.current = jobId;
      const nextNum = deps.seriesListRef.current.length + 1;

      setGenerationProgress({
        pct: 6,
        stepLabel: "Analyse sémantique & indexation du cours…",
        readyCount: 0,
        targetCount: Math.max(5, Math.min(30, questionCount || 10)),
        etaSeconds: 10,
        kind,
      });

      generationTracker.startJob({
        id: jobId,
        kind: "qcm",
        title: canonicalCourseRootTitle,
        stepLabel: "Préparation des parties et des puces atomiques…",
        pct: 6,
        readyCount: 0,
        targetCount: Math.max(5, Math.min(30, questionCount || 10)),
        etaSeconds: 10,
        targetRoute: "/qcm",
        onCancel: cancelGeneration,
        onPause: pauseGate.pause,
        onResume: pauseGate.resume,
        onRetry: () => {
          void generateSeries(params);
        },
      });

      try {
        // 1. S'assurer que le cours dispose de segments v2 persistés (cache DB = 0 crédit après le 1er passage)
        let chapters: CourseChapterBlock[] =
          course.chapters && course.chapters.length > 0 && course.chapters.every((c) => c.segmentId)
            ? course.chapters
            : [];
        let courseHash = course.courseHash || "";
        let domainAdapterId = course.domainProfile?.adapterId;
        let domainLabel = course.domainProfile?.disciplineLabel;

        if (chapters.length === 0 || !courseHash) {
          const segRes = await segmentCourseV2({
            courseId: course.id,
            courseTitle: canonicalCourseRootTitle,
            courseContent: course.content,
          });
          if (controller.signal.aborted) {
            generationTracker.dismissJob(jobId);
            return null;
          }
          if (segRes && segRes.chapters.length > 0) {
            chapters = segRes.chapters;
            courseHash = segRes.courseHash;
            domainAdapterId = segRes.domain?.adapterId;
            domainLabel = segRes.domain?.disciplineLabel;
            deps.onCourseSegmentsHydrated?.(course.id, segRes);
          } else {
            chapters =
              course.chapters && course.chapters.length > 0
                ? course.chapters
                : segmentCourseIntoChapters(canonicalCourseRootTitle, course.content);
          }
        }

        // 2. Sélection stricte de la ou des parties en Entraînement (jamais tout le cours !)
        const normalizedIndices = Array.isArray(chapterIndices)
          ? Array.from(
              new Set(
                chapterIndices.filter(
                  (idx) => Number.isInteger(idx) && idx >= 0 && idx < chapters.length
                )
              )
            ).sort((a, b) => a - b)
          : [];

        let targetChapters: CourseChapterBlock[] = [];
        let primaryChapter: CourseChapterBlock | null = null;
        if (!isCompetition && chapters.length > 0) {
          if (normalizedIndices.length > 0) {
            targetChapters = normalizedIndices.map((idx) => chapters[idx]);
          } else {
            const safeIdx = Math.min(Math.max(0, chapterIndex), chapters.length - 1);
            targetChapters = [chapters[safeIdx]];
          }
          primaryChapter = targetChapters[0];
        }

        const effectiveTargetCount = resolveEffectiveQuestionTarget(
          mode,
          questionCount,
          primaryChapter
        );
        const resolvedFolderName =
          (folderName && folderName.trim()) || course.subject || domainLabel || undefined;
        const tier: CognitiveTier = isCompetition ? "discernement" : "mecanismes";

        const displayTitle = isCompetition
          ? canonicalCourseRootTitle
          : targetChapters.length > 1
          ? `Parties ${targetChapters.map((c) => c.index + 1).join(", ")} · ${primaryChapter?.title || ""}`
          : primaryChapter && chapters.length > 1
          ? `Partie ${primaryChapter.index + 1} · ${primaryChapter.title}`
          : canonicalCourseRootTitle;

        const targetSegmentIds = targetChapters
          .map((c) => c.segmentId)
          .filter((id): id is string => Boolean(id));
        const primarySegmentId = targetSegmentIds.length === 1 ? targetSegmentIds[0] : undefined;

        // 3. Découpage en lots de 10 max pour ouverture rapide en passation
        const batchSizes: number[] = [];
        let rem = effectiveTargetCount;
        while (rem > 0) {
          const take = Math.min(STREAM_BATCH_SIZE, rem);
          batchSizes.push(take);
          rem -= take;
        }

        let accumulatedQuestions: QuizQuestion[] = [];
        const sessionSignatures: string[] = [];
        let seriesInserted = false;
        let lastAvgRigor = 0;

        for (let bIdx = 0; bIdx < batchSizes.length; bIdx++) {
          await pauseGate.waitIfPaused();
          if (controller.signal.aborted) break;

          const desiredForBatch = batchSizes[bIdx];
          const pct = Math.min(90, Math.round(14 + (bIdx / batchSizes.length) * 76));
          const stepLabel =
            batchSizes.length > 1
              ? `Génération lot ${bIdx + 1}/${batchSizes.length} (${accumulatedQuestions.length}/${effectiveTargetCount} QCM)…`
              : `Génération de ${effectiveTargetCount} QCM exigeants…`;

          setGenerationProgress({
            pct,
            stepLabel,
            readyCount: accumulatedQuestions.length,
            targetCount: effectiveTargetCount,
            etaSeconds: Math.max(4, (batchSizes.length - bIdx) * (isCompetition ? 9 : 6)),
            kind,
          });
          generationTracker.updateJob(jobId, {
            title: displayTitle,
            pct,
            stepLabel,
            readyCount: accumulatedQuestions.length,
            targetCount: effectiveTargetCount,
            etaSeconds: Math.max(4, (batchSizes.length - bIdx) * (isCompetition ? 9 : 6)),
            targetState: seriesInserted ? { openSeriesId: newSeriesId } : undefined,
          });

          const res = await generateQcmV2({
            mode,
            questionCount: desiredForBatch,
            courseTitle: canonicalCourseRootTitle,
            courseHash: courseHash || undefined,
            segmentId: !isCompetition ? primarySegmentId : undefined,
            segmentIds: !isCompetition && targetSegmentIds.length > 0 ? targetSegmentIds : undefined,
            segmentIndex: !isCompetition ? primaryChapter?.index : undefined,
            segmentContent:
              !isCompetition && targetSegmentIds.length === 0
                ? targetChapters.map((c) => c.content).join("\n\n")
                : undefined,
            courseContent:
              !courseHash && isCompetition ? course.content.slice(0, 160_000) : undefined,
            selectedFormats: selectedFormats.length > 0 ? selectedFormats : undefined,
            professorStyle: effectiveUseAnnale ? professorStyle : null,
            excludedSignatures: sessionSignatures.slice(0, 45),
          });

          if (controller.signal.aborted) break;
          if (!res || res.questions.length === 0) continue;

          courseHash = res.courseHash || courseHash;
          domainAdapterId = res.domain?.adapterId || domainAdapterId;
          domainLabel = res.domain?.disciplineLabel || domainLabel;
          lastAvgRigor = res.avgRigorScore || lastAvgRigor;

          const mapped = mapV2QuestionsToQuizQuestions(
            res.questions,
            newSeriesId,
            accumulatedQuestions.length,
            tier,
            canonicalCourseRootTitle,
            primaryChapter?.index,
            domainAdapterId,
            primaryChapter?.sourceRange?.kind || course.documentUnits?.[0]?.kind
          );

          const fresh = deduplicateQuestionsSemantically(mapped, sessionSignatures, 0.65);
          if (fresh.length === 0) continue;

          for (const q of fresh) {
            sessionSignatures.unshift(buildQuestionSemanticSignatureText(q));
          }

          accumulatedQuestions = [...accumulatedQuestions, ...fresh].map((q, i) => ({
            ...q,
            index: i + 1,
          }));

          const archetypesUsed = Array.from(new Set(accumulatedQuestions.map((q) => q.archetype)));

          const snapshotSeries: QuizSeriesSession = {
            id: newSeriesId,
            courseRootTitle: canonicalCourseRootTitle,
            seriesNumber: nextNum,
            displayTitle,
            createdAt: formatMinuteTimestamp(),
            archetypes: archetypesUsed,
            cognitiveTier: tier,
            questions: accumulatedQuestions,
            userAnswers: {},
            examTimeLimitSec: null,
            isFacultyExamPreset: false,
            isCompetitionLevel: isCompetition,
            trainingChapterIndex: primaryChapter?.index,
            trainingTotalChapters: primaryChapter ? chapters.length : undefined,
            trainingSourceCourseId: course.id,
            chapterTitle: primaryChapter?.title,
            folderName: resolvedFolderName,
            courseHash: courseHash || undefined,
            segmentId: primarySegmentId,
            domainLabel,
            engineVersion: "qcm-v2-universal",
            avgRigorScore: lastAvgRigor || undefined,
          };

          if (!seriesInserted) {
            seriesInserted = true;
            deps.setSeriesList((prev) => [snapshotSeries, ...prev]);
            deps.openSeriesInPassation(snapshotSeries, false);
          } else {
            deps.setSeriesList((prev) =>
              prev.map((s) =>
                s.id === newSeriesId
                  ? {
                      ...s,
                      archetypes: archetypesUsed,
                      questions: accumulatedQuestions,
                      avgRigorScore: lastAvgRigor || s.avgRigorScore,
                    }
                  : s
              )
            );
          }
        }

        // 3b. Complétion automatique garantie si un lot ou la déduplication a laissé un déficit
        for (
          let topAttempt = 0;
          topAttempt < 2 &&
          !controller.signal.aborted &&
          accumulatedQuestions.length > 0 &&
          accumulatedQuestions.length < effectiveTargetCount;
          topAttempt++
        ) {
          await pauseGate.waitIfPaused();
          if (controller.signal.aborted) break;

          const missingCount = effectiveTargetCount - accumulatedQuestions.length;
          const topLabel = `Complétion (${accumulatedQuestions.length}/${effectiveTargetCount} QCM prêts)…`;
          setGenerationProgress({
            pct: Math.min(95, Math.round(78 + topAttempt * 8)),
            stepLabel: topLabel,
            readyCount: accumulatedQuestions.length,
            targetCount: effectiveTargetCount,
            etaSeconds: 6,
            kind,
          });
          generationTracker.updateJob(jobId, {
            title: displayTitle,
            pct: Math.min(95, Math.round(78 + topAttempt * 8)),
            stepLabel: topLabel,
            readyCount: accumulatedQuestions.length,
            targetCount: effectiveTargetCount,
            etaSeconds: 6,
            targetState: seriesInserted ? { openSeriesId: newSeriesId } : undefined,
          });

          const topRes = await generateQcmV2({
            mode,
            questionCount: Math.min(STREAM_BATCH_SIZE, missingCount),
            courseTitle: canonicalCourseRootTitle,
            courseHash: courseHash || undefined,
            segmentId: !isCompetition ? primarySegmentId : undefined,
            segmentIds: !isCompetition && targetSegmentIds.length > 0 ? targetSegmentIds : undefined,
            segmentIndex: !isCompetition ? primaryChapter?.index : undefined,
            segmentContent:
              !isCompetition && targetSegmentIds.length === 0
                ? targetChapters.map((c) => c.content).join("\n\n")
                : undefined,
            courseContent:
              !courseHash && isCompetition ? course.content.slice(0, 160_000) : undefined,
            selectedFormats: selectedFormats.length > 0 ? selectedFormats : undefined,
            professorStyle: effectiveUseAnnale ? professorStyle : null,
            excludedSignatures: sessionSignatures.slice(0, 55),
          });

          if (controller.signal.aborted) break;
          if (!topRes || topRes.questions.length === 0) break;

          const mappedTop = mapV2QuestionsToQuizQuestions(
            topRes.questions,
            newSeriesId,
            accumulatedQuestions.length,
            tier,
            canonicalCourseRootTitle,
            primaryChapter?.index,
            domainAdapterId,
            primaryChapter?.sourceRange?.kind || course.documentUnits?.[0]?.kind
          );
          const freshTop = deduplicateQuestionsSemantically(mappedTop, sessionSignatures, 0.72).slice(
            0,
            missingCount
          );
          if (freshTop.length === 0) break;

          for (const q of freshTop) {
            sessionSignatures.unshift(buildQuestionSemanticSignatureText(q));
          }

          accumulatedQuestions = [...accumulatedQuestions, ...freshTop]
            .slice(0, effectiveTargetCount)
            .map((q, i) => ({ ...q, index: i + 1 }));

          const archetypesUsed = Array.from(new Set(accumulatedQuestions.map((q) => q.archetype)));
          deps.setSeriesList((prev) =>
            prev.map((s) =>
              s.id === newSeriesId
                ? {
                    ...s,
                    archetypes: archetypesUsed,
                    questions: accumulatedQuestions,
                    avgRigorScore: topRes.avgRigorScore || s.avgRigorScore,
                  }
                : s
            )
          );
        }

        if (controller.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return accumulatedQuestions.length > 0
            ? deps.seriesListRef.current.find((s) => s.id === newSeriesId) || null
            : null;
        }

        if (accumulatedQuestions.length === 0) {
          const msg =
            "Le moteur QCM v2 n'a pu valider aucune question sur ce lot (aucun crédit débité). Réessayez dans un instant.";
          setLastGenerationError(msg);
          generationTracker.failJob(jobId, msg);
          notify.error(msg);
          return null;
        }

        const existingInStore = deps.seriesListRef.current.find((s) => s.id === newSeriesId);
        const finalSeries: QuizSeriesSession = {
          ...(existingInStore || {}),
          id: newSeriesId,
          courseRootTitle: canonicalCourseRootTitle,
          seriesNumber: nextNum,
          displayTitle,
          createdAt: existingInStore?.createdAt || formatMinuteTimestamp(),
          archetypes: Array.from(new Set(accumulatedQuestions.map((q) => q.archetype))),
          cognitiveTier: tier,
          questions: accumulatedQuestions,
          userAnswers: existingInStore?.userAnswers || {},
          examTimeLimitSec: null,
          isFacultyExamPreset: false,
          isCompetitionLevel: isCompetition,
          trainingChapterIndex: primaryChapter?.index,
          trainingTotalChapters: primaryChapter ? chapters.length : undefined,
          trainingSourceCourseId: course.id,
          chapterTitle: primaryChapter?.title,
          folderName: resolvedFolderName || existingInStore?.folderName,
          courseHash: courseHash || existingInStore?.courseHash,
          segmentId: primarySegmentId || existingInStore?.segmentId,
          domainLabel: domainLabel || existingInStore?.domainLabel,
          engineVersion: "qcm-v2-universal",
          avgRigorScore: lastAvgRigor || existingInStore?.avgRigorScore,
        };

        void deps.persistSeriesToCloud(finalSeries);
        deps.onSeriesReadyToView?.(finalSeries);
        generationTracker.completeJob(jobId, {
          title: displayTitle,
          stepLabel: `${accumulatedQuestions.length} QCM exigeants prêts`,
          readyCount: accumulatedQuestions.length,
          targetCount: accumulatedQuestions.length,
          targetRoute: "/qcm",
          targetState: { openSeriesId: finalSeries.id },
        });
        notify.success(`${accumulatedQuestions.length} QCM prêts — ${displayTitle}.`);
        return finalSeries;
      } catch (err) {
        if (controller.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return null;
        }
        const msg =
          err instanceof Error
            ? err.message
            : "La génération a été interrompue de manière inattendue.";
        setLastGenerationError(msg);
        generationTracker.failJob(jobId, msg);
        notify.error(msg);
        return null;
      } finally {
        lockRef.current = false;
        abortRef.current = null;
        pauseGateRef.current = null;
        activeJobIdRef.current = null;
        setIsGenerating(false);
        setGenerationProgress(null);
      }
    },
    [deps, cancelGeneration]
  );

  /**
   * Boucle infinie "+5 / +10 QCM sur cette série" avant de cliquer sur "Terminer la série".
   * Ne bloque plus sur un plafond artificiel : le moteur v2 escalade automatiquement
   * les combinaisons de puces et les angles cognitifs en garantissant 100 % d'items inédits.
   */
  const appendQuestionsToSeries = useCallback(
    async (params: AppendQuestionsParams): Promise<number> => {
      if (lockRef.current) {
        notify.info("Une génération est déjà en cours.");
        return 0;
      }

      const {
        series,
        sourceCourse,
        count = 10,
        selectedFormats,
        useAnnaleCalibration,
        annaleFiles,
        professorStyle,
      } = params;

      const safeCount = Math.max(1, Math.min(20, Math.floor(count || 10)));
      const mode: QcmModeV2 = series.isCompetitionLevel ? "concours" : "entrainement";
      const effectiveUseAnnale = useAnnaleCalibration && annaleFiles.length > 0;
      const canonicalCourseRootTitle =
        sourceCourse.cleanRootName || extractCleanRootName(sourceCourse.title);

      lockRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      const pauseGate = createCooperativePauseGate(controller.signal);
      pauseGateRef.current = pauseGate;
      setIsGenerating(true);
      setLastGenerationError(null);

      const appendJobId = `qcm-append-${series.id}-${Date.now()}`;
      activeJobIdRef.current = appendJobId;
      const appendStepLabel = `Ajout de +${safeCount} QCM inédits sur cette série…`;

      setGenerationProgress({
        pct: 18,
        stepLabel: appendStepLabel,
        readyCount: 0,
        targetCount: safeCount,
        etaSeconds: 8,
        kind: "append",
      });

      generationTracker.startJob({
        id: appendJobId,
        kind: "qcm",
        title: series.displayTitle || canonicalCourseRootTitle,
        stepLabel: appendStepLabel,
        pct: 18,
        readyCount: 0,
        targetCount: safeCount,
        etaSeconds: 8,
        targetRoute: "/qcm",
        targetState: { openSeriesId: series.id },
        onCancel: cancelGeneration,
        onPause: pauseGate.pause,
        onResume: pauseGate.resume,
        onRetry: () => {
          void appendQuestionsToSeries(params);
        },
      });

      try {
        // Hydrater les segments v2 si la série provient d'un cours encore non indexé
        let courseHash = series.courseHash || sourceCourse.courseHash || "";
        let segmentId = series.segmentId;
        let segmentContentFallback: string | undefined;

        if (!courseHash || (mode === "entrainement" && !segmentId)) {
          const segRes = await segmentCourseV2({
            courseId: sourceCourse.id,
            courseTitle: canonicalCourseRootTitle,
            courseContent: sourceCourse.content,
          });
          if (segRes) {
            courseHash = segRes.courseHash;
            deps.onCourseSegmentsHydrated?.(sourceCourse.id, segRes);
            if (mode === "entrainement" && typeof series.trainingChapterIndex === "number") {
              const matched = segRes.chapters[series.trainingChapterIndex];
              if (matched) segmentId = matched.segmentId;
            }
          } else if (mode === "entrainement") {
            const localChaps =
              sourceCourse.chapters && sourceCourse.chapters.length > 0
                ? sourceCourse.chapters
                : segmentCourseIntoChapters(canonicalCourseRootTitle, sourceCourse.content);
            const idx = typeof series.trainingChapterIndex === "number" ? series.trainingChapterIndex : 0;
            segmentContentFallback = localChaps[idx]?.content;
          }
        }

        const currentSignatures = series.questions.map((q) =>
          buildQuestionSemanticSignatureText(q)
        );
        const collectedFresh: QuizQuestion[] = [];
        const runningSignatures = [...currentSignatures];

        // Jusqu'à 3 passes (passe principale + rattrapage chirurgical si déduplication serrée)
        for (let attempt = 0; attempt < 3 && collectedFresh.length < safeCount; attempt++) {
          await pauseGate.waitIfPaused();
          if (controller.signal.aborted) break;
          const remainingNeeded = safeCount - collectedFresh.length;

          const res = await generateQcmV2({
            mode,
            questionCount: remainingNeeded,
            courseTitle: canonicalCourseRootTitle,
            courseHash: courseHash || undefined,
            segmentId: mode === "entrainement" ? segmentId : undefined,
            segmentIndex:
              mode === "entrainement" && typeof series.trainingChapterIndex === "number"
                ? series.trainingChapterIndex
                : undefined,
            segmentContent: !segmentId ? segmentContentFallback : undefined,
            courseContent: !courseHash ? sourceCourse.content.slice(0, 160_000) : undefined,
            selectedFormats:
              selectedFormats.length > 0
                ? selectedFormats
                : series.archetypes.length > 0
                ? series.archetypes
                : undefined,
            professorStyle: effectiveUseAnnale ? professorStyle : null,
            excludedSignatures: runningSignatures.slice(0, 50),
          });

          if (controller.signal.aborted) break;
          if (!res || res.questions.length === 0) break;

          courseHash = res.courseHash || courseHash;
          const mapped = mapV2QuestionsToQuizQuestions(
            res.questions,
            series.id,
            series.questions.length + collectedFresh.length,
            series.cognitiveTier,
            canonicalCourseRootTitle,
            series.trainingChapterIndex,
            res.domain?.adapterId,
            sourceCourse.chapters?.[series.trainingChapterIndex ?? 0]?.sourceRange?.kind ||
              sourceCourse.documentUnits?.[0]?.kind
          );

          const fresh = deduplicateQuestionsSemantically(
            mapped,
            runningSignatures,
            attempt === 0 ? 0.65 : 0.72
          ).slice(0, remainingNeeded);
          for (const q of fresh) {
            runningSignatures.unshift(buildQuestionSemanticSignatureText(q));
            collectedFresh.push(q);
          }

          const appendPct = Math.min(92, Math.round(40 + (collectedFresh.length / safeCount) * 52));
          const appendLabel = `${collectedFresh.length}/${safeCount} nouveaux QCM validés…`;
          const appendEta = collectedFresh.length < safeCount ? 5 : 1;

          setGenerationProgress({
            pct: appendPct,
            stepLabel: appendLabel,
            readyCount: collectedFresh.length,
            targetCount: safeCount,
            etaSeconds: appendEta,
            kind: "append",
          });
          generationTracker.updateJob(appendJobId, {
            pct: appendPct,
            stepLabel: appendLabel,
            readyCount: collectedFresh.length,
            targetCount: safeCount,
            etaSeconds: appendEta,
          });
        }

        if (controller.signal.aborted) {
          generationTracker.dismissJob(appendJobId);
          return 0;
        }

        if (collectedFresh.length === 0) {
          generationTracker.dismissJob(appendJobId);
          notify.info("Aucun nouvel angle inédit n'a pu être validé sur ce tour. Réessayez.");
          return 0;
        }

        const latestSeries =
          deps.seriesListRef.current.find((s) => s.id === series.id) || series;
        const mergedQuestions = [...latestSeries.questions, ...collectedFresh].map((q, i) => ({
          ...q,
          index: i + 1,
        }));
        const mergedForCloud: QuizSeriesSession = {
          ...latestSeries,
          courseHash: courseHash || latestSeries.courseHash,
          segmentId: segmentId || latestSeries.segmentId,
          archetypes: Array.from(new Set(mergedQuestions.map((q) => q.archetype))),
          questions: mergedQuestions,
        };

        deps.setSeriesList((prev) =>
          prev.map((s) => (s.id === series.id ? mergedForCloud : s))
        );

        void deps.persistSeriesToCloud(mergedForCloud);
        generationTracker.completeJob(appendJobId, {
          title: series.displayTitle || canonicalCourseRootTitle,
          stepLabel: `+${collectedFresh.length} QCM inédits ajoutés`,
          readyCount: collectedFresh.length,
          targetCount: collectedFresh.length,
          targetRoute: "/qcm",
          targetState: { openSeriesId: series.id },
        });
        notify.success(`+${collectedFresh.length} nouveaux QCM inédits ajoutés à la série.`);
        return collectedFresh.length;
      } catch (err) {
        if (controller.signal.aborted) {
          generationTracker.dismissJob(appendJobId);
          return 0;
        }
        const msg =
          err instanceof Error
            ? err.message
            : "Impossible de générer des questions supplémentaires.";
        setLastGenerationError(msg);
        generationTracker.failJob(appendJobId, msg);
        notify.error(msg);
        return 0;
      } finally {
        lockRef.current = false;
        abortRef.current = null;
        pauseGateRef.current = null;
        activeJobIdRef.current = null;
        setIsGenerating(false);
        setGenerationProgress(null);
      }
    },
    [deps, cancelGeneration]
  );

  return {
    isGenerating,
    generationProgress,
    lastGenerationError,
    setLastGenerationError,
    prepareCourseSegments,
    generateSeries,
    appendQuestionsToSeries,
    cancelGeneration,
  };
}
