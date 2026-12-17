import { useCallback, useRef, useState } from "react";
import type {
  CognitiveTier,
  CourseChapterBlock,
  CourseSourceItem,
  QuestionArchetype,
  QuizQuestion,
  QuizSeriesSession,
} from "@/types/quiz";
import {
  buildUniversalDocimologicalBatchPrompt,
  getCourseGenerationMemory,
  recordCourseGenerationMemory,
  sanitizeAndValidateQuestions,
  type NormalizedQcmQuestion,
} from "@/lib/annalesMimicryEngine";
import { callDawiaEngine, type ProfessorStyleProfile } from "@/lib/dawiaQcmEngine";
import { repairAndParseQuizJson } from "@/lib/jsonRepair";
import {
  buildQuestionSemanticSignatureText,
  deduplicateQuestionsSemantically,
  segmentCourseIntoChapters,
} from "@/lib/qcmPedagogyEngine";
import {
  createUuid,
  extractCleanRootName,
  formatMinuteTimestamp,
  mapNormalizedToQuizQuestions,
  partitionFormatsIntoBatches,
  resolveEffectiveQuestionTarget,
  resolveScheduledDocimologicalFormats,
  sliceCourseSafely,
  type StudioMode,
} from "@/lib/qcmConstructeurHelpers";
import { notify } from "@/lib/notificationHub";
import { generationTracker } from "@/contexts/GenerationTrackerContext";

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

export function useQcmGeneration(deps: {
  seriesListRef: React.MutableRefObject<QuizSeriesSession[]>;
  setSeriesList: React.Dispatch<React.SetStateAction<QuizSeriesSession[]>>;
  persistSeriesToCloud: (series: QuizSeriesSession) => Promise<void>;
  openSeriesInPassation: (series: QuizSeriesSession, asExamMode: boolean) => void;
  onSeriesReadyToView?: (series: QuizSeriesSession) => void;
}) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<GenerationProgressState | null>(null);
  const [lastGenerationError, setLastGenerationError] = useState<string | null>(null);

  // Verrou synchrone anti-double-clic + AbortController pour annulation instantanée
  const lockRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const activeJobIdRef = useRef<string | null>(null);

  const cancelGeneration = useCallback(() => {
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

  const generateSeries = useCallback(
    async (params: GenerateSeriesParams): Promise<QuizSeriesSession | null> => {
      if (lockRef.current) {
        notify.info("Une génération est déjà en cours.");
        return null;
      }

      const {
        course,
        mode,
        questionCount,
        chapterIndex = 0,
        chapterIndices,
        folderName,
        selectedFormats,
        clinicalCaseMode,
        useAnnaleCalibration,
        annaleFiles,
        professorStyle,
        includeCrossChapterReview = false,
        kind = "new",
      } = params;

      if (!course || !course.content || course.content.trim().length < 40) {
        const msg = "Le support de cours sélectionné est vide ou trop court.";
        setLastGenerationError(msg);
        notify.error(msg);
        return null;
      }

      lockRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      setIsGenerating(true);
      setLastGenerationError(null);

      const chapters: CourseChapterBlock[] =
        course.chapters && course.chapters.length > 0
          ? course.chapters
          : segmentCourseIntoChapters(course.cleanRootName, course.content);

      const isFacultyExam = mode === "faculte";
      const isCompetition = mode === "concours" || isFacultyExam;
      const effectiveUseAnnale = useAnnaleCalibration && annaleFiles.length > 0;

      const normalizedChapterIndices = Array.isArray(chapterIndices)
        ? Array.from(
            new Set(
              chapterIndices.filter(
                (idx) => Number.isInteger(idx) && idx >= 0 && idx < chapters.length
              )
            )
          ).sort((a, b) => a - b)
        : [];

      let currentChapter: CourseChapterBlock | null = null;
      if (!isCompetition && chapters.length > 0) {
        if (normalizedChapterIndices.length > 1) {
          const pickedBlocks = normalizedChapterIndices.map((idx) => chapters[idx]);
          const combinedContent = pickedBlocks
            .map((ch) => `### Partie ${ch.index + 1} : ${ch.title}\n${ch.content}`)
            .join("\n\n");
          const firstIdx = pickedBlocks[0].index;
          const lastIdx = pickedBlocks[pickedBlocks.length - 1].index;
          currentChapter = {
            id: `chap_multi_${normalizedChapterIndices.join("_")}`,
            index: firstIdx,
            title:
              pickedBlocks.length === 2
                ? `${pickedBlocks[0].title} & ${pickedBlocks[1].title}`
                : `Parties ${firstIdx + 1} à ${lastIdx + 1}`,
            content: combinedContent,
            wordCount: pickedBlocks.reduce((acc, ch) => acc + ch.wordCount, 0),
            factDensity: pickedBlocks.reduce((acc, ch) => acc + ch.factDensity, 0),
            maxQuestions: Math.min(
              40,
              pickedBlocks.reduce((acc, ch) => acc + ch.maxQuestions, 0)
            ),
          };
        } else {
          const singleIdx =
            normalizedChapterIndices.length === 1 ? normalizedChapterIndices[0] : chapterIndex;
          currentChapter = chapters[Math.min(Math.max(0, singleIdx), chapters.length - 1)];
        }
      }

      const resolvedFolderName =
        (folderName && folderName.trim()) || course.subject || undefined;

      const effectiveTargetCount = resolveEffectiveQuestionTarget(
        mode,
        questionCount,
        currentChapter
      );
      const canonicalCourseRootTitle =
        course.cleanRootName || extractCleanRootName(course.title);

      const { docFormats, archetypes } = resolveScheduledDocimologicalFormats({
        targetCount: effectiveTargetCount,
        mode,
        selectedFormats,
        clinicalCaseMode,
        useAnnaleCalibration: effectiveUseAnnale,
        professorStyle: effectiveUseAnnale ? professorStyle : null,
      });

      const batches = partitionFormatsIntoBatches(docFormats, 8);
      const totalBatches = batches.length;
      const perBatchEstimatedSec = isCompetition ? 9 : 6;

      const nextNum = deps.seriesListRef.current.length + 1;
      const newSeriesId = createUuid();
      const jobId = `qcm-${newSeriesId}`;
      activeJobIdRef.current = jobId;

      const initialStepLabel = currentChapter
        ? `Préparation du chapitre ${currentChapter.index + 1}/${chapters.length}…`
        : "Structuration de votre série…";
      const initialEta = totalBatches * perBatchEstimatedSec;

      setGenerationProgress({
        pct: 8,
        stepLabel: initialStepLabel,
        readyCount: 0,
        targetCount: effectiveTargetCount,
        etaSeconds: initialEta,
        kind,
      });

      generationTracker.startJob({
        id: jobId,
        kind: "qcm",
        title:
          currentChapter && chapters.length > 1
            ? `Partie ${currentChapter.index + 1} · ${currentChapter.title}`
            : canonicalCourseRootTitle,
        stepLabel: initialStepLabel,
        pct: 8,
        readyCount: 0,
        targetCount: effectiveTargetCount,
        etaSeconds: initialEta,
        targetRoute: "/qcm",
        onCancel: cancelGeneration,
      });
      const tier: CognitiveTier = isCompetition ? "discernement" : "mecanismes";
      const engine = isCompetition || effectiveUseAnnale ? "dawia2" : "dawia1";

      // Clé mémoire dédiée au chapitre si Entraînement, ou au cours entier si Concours
      const memoryKey = currentChapter
        ? `${course.cleanRootName}::chap_${currentChapter.index + 1}`
        : course.cleanRootName;
      const courseMemory = getCourseGenerationMemory(memoryKey);

      // Ordre PLUS RÉCENT D'ABORD pour l'anti-répétition inter- et intra-sessions !
      const recentStems = [...courseMemory.pastStems];
      const recentConcepts = [...(courseMemory.coveredConcepts || [])];
      const existingSignatures = [...courseMemory.pastStems];

      let accumulatedQuestions: QuizQuestion[] = [];
      const accumulatedValidated: NormalizedQcmQuestion[] = [];
      let seriesInserted = false;
      let fatalErrorMsg: string | null = null;

      // Rappel croisé UNIQUEMENT si explicitement demandé (zéro fuite de chapitre par défaut !)
      const reviewExcerpt =
        includeCrossChapterReview && currentChapter && currentChapter.index > 0
          ? chapters
              .slice(Math.max(0, currentChapter.index - 1), currentChapter.index)
              .map((ch) => `[${ch.title}] : ${ch.content.slice(0, 900)}`)
              .join("\n")
          : undefined;

      const combinedAnnalesRaw =
        effectiveUseAnnale && annaleFiles.length > 0
          ? annaleFiles.map((a) => a.excerpt).join("\n---\n").slice(0, 8000)
          : undefined;

      // systemPrompt STRICTEMENT STATIQUE entre tous les lots -> active réellement le Prompt Caching (-90 %) !
      const stableSystemPrompt = `Tu es un Professeur Agrégé de Médecine de l'UCAD / Jury EDN. Rédige des QCM médicaux irréprochables et 100 % fidèles au support « ${course.cleanRootName} ».`;

      const displayTitle = isFacultyExam
        ? `Épreuve Faculté · ${canonicalCourseRootTitle}`
        : isCompetition
        ? canonicalCourseRootTitle
        : currentChapter && normalizedChapterIndices.length > 1
        ? `Parties ${normalizedChapterIndices.map((i) => i + 1).join(", ")} · ${currentChapter.title}`
        : currentChapter && chapters.length > 1
        ? `Partie ${currentChapter.index + 1} · ${currentChapter.title}`
        : canonicalCourseRootTitle;

      try {
        let runningIndex = 0;
        for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
          if (controller.signal.aborted) break;

          const batchFormats = batches[batchIdx];
          const batchTargetCount = batchFormats.length;
          const batchStartIndex = runningIndex;
          runningIndex += batchTargetCount;
          const batchStartTime = Date.now();

          const batchPct = Math.min(92, Math.round(12 + (batchIdx / totalBatches) * 80));
          const batchStepLabel = `Lot ${batchIdx + 1}/${totalBatches} (${accumulatedQuestions.length}/${effectiveTargetCount} QCM prêts)…`;
          const batchEta = Math.max(3, (totalBatches - batchIdx) * perBatchEstimatedSec);

          setGenerationProgress((prev) => ({
            pct: batchPct,
            stepLabel: batchStepLabel,
            readyCount: accumulatedQuestions.length,
            targetCount: effectiveTargetCount,
            etaSeconds: Math.max(
              3,
              (totalBatches - batchIdx) *
                (prev
                  ? Math.max(4, Math.round(prev.etaSeconds / Math.max(1, totalBatches - batchIdx + 1)))
                  : perBatchEstimatedSec)
            ),
            kind,
          }));

          generationTracker.updateJob(jobId, {
            pct: batchPct,
            stepLabel: batchStepLabel,
            readyCount: accumulatedQuestions.length,
            targetCount: effectiveTargetCount,
            etaSeconds: batchEta,
            targetState: seriesInserted ? { openSeriesId: newSeriesId } : undefined,
          });

          const courseWindow = currentChapter
            ? sliceCourseSafely(currentChapter.content, batchIdx, totalBatches, 26000)
            : sliceCourseSafely(course.content, batchIdx, totalBatches, 26000);

          let batchRaw: Record<string, unknown>[] = [];
          try {
            const batchPrompt = buildUniversalDocimologicalBatchPrompt({
              courseTitle: course.cleanRootName,
              courseChunk: courseWindow,
              batchFormats,
              batchStartIndex,
              difficulty: tier,
              pedagogicalMode: isCompetition ? "concours" : "entrainement",
              chapterContext: currentChapter
                ? {
                    chapterTitle: currentChapter.title,
                    chapterIndex: currentChapter.index,
                    totalChapters: chapters.length,
                    includeCrossChapterReview,
                    reviewExcerpt,
                  }
                : null,
              clinicalCaseMode,
              caseIdPrefix: `case_${newSeriesId.slice(0, 6)}_b${batchIdx + 1}`,
              professorStyle: effectiveUseAnnale ? professorStyle : null,
              annalesPoleB: combinedAnnalesRaw,
              sessionNumber: nextNum + batchIdx,
              pastStems: recentStems,
              coveredConcepts: recentConcepts,
              includeCourseInUserPrompt: false,
            });

            const dawiaRaw = await callDawiaEngine(
              engine,
              stableSystemPrompt,
              batchPrompt,
              0.28,
              `COURS DE RÉFÉRENCE (« ${course.cleanRootName} ») :\n\n${courseWindow}`
            );

            if (controller.signal.aborted) break;

            if (dawiaRaw) {
              const parsed = repairAndParseQuizJson(dawiaRaw);
              const arr = Array.isArray(parsed) ? parsed : parsed?.questions || [];
              if (Array.isArray(arr) && arr.length > 0) {
                batchRaw = arr as Record<string, unknown>[];
              }
            }
          } catch (err) {
            if (err instanceof Error && /quota|authentif|abonnement/i.test(err.message)) {
              fatalErrorMsg = err.message;
              break;
            }
          }

          if (controller.signal.aborted) break;

          let validatedBatch: NormalizedQcmQuestion[] = [];
          try {
            validatedBatch = sanitizeAndValidateQuestions(batchRaw, course.cleanRootName, {
              expectedCount: batchTargetCount,
              selectedFormats: batchFormats,
              courseText: courseWindow,
              difficulty: tier,
              sessionNumber: nextNum + batchIdx,
              allowOfflineFallback: false,
            });
          } catch (valErr) {
            console.warn("[useQcmGeneration] Validation lot ignorée:", valErr);
          }

          const mappedBatchRaw = mapNormalizedToQuizQuestions(
            validatedBatch,
            newSeriesId,
            accumulatedQuestions.length,
            tier,
            course.cleanRootName,
            currentChapter?.index
          );

          const mappedBatch = deduplicateQuestionsSemantically(
            mappedBatchRaw,
            existingSignatures,
            0.68
          );

          if (mappedBatch.length > 0) {
            accumulatedValidated.push(...validatedBatch);
            for (const q of mappedBatch) {
              const sig = buildQuestionSemanticSignatureText(q);
              existingSignatures.unshift(sig);
              recentStems.unshift(sig);
              if (q.conceptTag && q.conceptTag !== course.cleanRootName) {
                recentConcepts.unshift(q.conceptTag);
              }
            }

            accumulatedQuestions = [...accumulatedQuestions, ...mappedBatch].map((q, i) => ({
              ...q,
              index: i + 1,
            }));

            const snapshotSeries: QuizSeriesSession = {
              id: newSeriesId,
              courseRootTitle: canonicalCourseRootTitle,
              seriesNumber: nextNum,
              displayTitle,
              createdAt: formatMinuteTimestamp(),
              archetypes,
              cognitiveTier: tier,
              questions: accumulatedQuestions,
              userAnswers: {},
              examTimeLimitSec: isFacultyExam ? 3600 : null,
              isFacultyExamPreset: isFacultyExam,
              isCompetitionLevel: isCompetition,
              trainingChapterIndex: currentChapter?.index,
              trainingTotalChapters: currentChapter ? chapters.length : undefined,
              trainingSourceCourseId: course.id,
              chapterTitle: currentChapter?.title,
              folderName: resolvedFolderName,
            };

            if (!seriesInserted) {
              seriesInserted = true;
              deps.setSeriesList((prev) => [snapshotSeries, ...prev]);
              deps.openSeriesInPassation(snapshotSeries, isFacultyExam);
            } else {
              // Fusion non destructive : préserve les réponses déjà saisies par l'étudiant !
              deps.setSeriesList((prev) =>
                prev.map((s) =>
                  s.id === newSeriesId ? { ...s, questions: accumulatedQuestions } : s
                )
              );
            }
          }

          const elapsedSec = Math.max(2, Math.round((Date.now() - batchStartTime) / 1000));
          const remainingBatches = totalBatches - (batchIdx + 1);
          const afterBatchPct = Math.min(96, Math.round(((batchIdx + 1) / totalBatches) * 96));
          const afterBatchLabel =
            remainingBatches > 0
              ? `Lot ${batchIdx + 1}/${totalBatches} prêt (${accumulatedQuestions.length} QCM)…`
              : "Finalisation de la série…";

          setGenerationProgress({
            pct: afterBatchPct,
            stepLabel: afterBatchLabel,
            readyCount: accumulatedQuestions.length,
            targetCount: effectiveTargetCount,
            etaSeconds: remainingBatches * elapsedSec,
            kind,
          });

          generationTracker.updateJob(jobId, {
            pct: afterBatchPct,
            stepLabel: afterBatchLabel,
            readyCount: accumulatedQuestions.length,
            targetCount: effectiveTargetCount,
            etaSeconds: remainingBatches * elapsedSec,
            targetState: seriesInserted ? { openSeriesId: newSeriesId } : undefined,
          });
        }

        if (controller.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return accumulatedQuestions.length > 0
            ? deps.seriesListRef.current.find((s) => s.id === newSeriesId) || null
            : null;
        }

        if (accumulatedQuestions.length === 0) {
          const msg =
            fatalErrorMsg ||
            "Le service IA n'a pas pu générer ce lot (aucun crédit débité). Réessayez dans un instant.";
          setLastGenerationError(msg);
          generationTracker.failJob(jobId, msg);
          notify.error(msg);
          return null;
        }

        recordCourseGenerationMemory(memoryKey, accumulatedValidated);

        // Construit toujours la série finale avec TOUS les lots accumulés (corrige la perte des lots 2..N sur ref périmée !)
        const existingInStore = deps.seriesListRef.current.find((s) => s.id === newSeriesId);
        const finalSeries: QuizSeriesSession = {
          ...(existingInStore || {}),
          id: newSeriesId,
          courseRootTitle: canonicalCourseRootTitle,
          seriesNumber: nextNum,
          displayTitle,
          createdAt: existingInStore?.createdAt || formatMinuteTimestamp(),
          archetypes,
          cognitiveTier: tier,
          questions: accumulatedQuestions,
          userAnswers: existingInStore?.userAnswers || {},
          examTimeLimitSec: isFacultyExam ? 3600 : null,
          isFacultyExamPreset: isFacultyExam,
          isCompetitionLevel: isCompetition,
          trainingChapterIndex: currentChapter?.index,
          trainingTotalChapters: currentChapter ? chapters.length : undefined,
          trainingSourceCourseId: course.id,
          chapterTitle: currentChapter?.title,
          folderName: resolvedFolderName || existingInStore?.folderName,
        };

        void deps.persistSeriesToCloud(finalSeries);
        deps.onSeriesReadyToView?.(finalSeries);
        generationTracker.completeJob(jobId, {
          title: displayTitle,
          stepLabel: `${accumulatedQuestions.length} QCM prêts à réviser`,
          readyCount: accumulatedQuestions.length,
          targetCount: accumulatedQuestions.length,
          targetRoute: "/qcm",
          targetState: { openSeriesId: finalSeries.id },
        });
        notify.success(
          `${accumulatedQuestions.length} QCM prêts — ${displayTitle}.`
        );
        return finalSeries;
      } finally {
        lockRef.current = false;
        abortRef.current = null;
        activeJobIdRef.current = null;
        setIsGenerating(false);
        setGenerationProgress(null);
      }
    },
    [deps, cancelGeneration]
  );

  const appendQuestionsToSeries = useCallback(
    async (params: AppendQuestionsParams): Promise<number> => {
      if (lockRef.current) {
        notify.info("Une génération est déjà en cours.");
        return 0;
      }

      const {
        series,
        sourceCourse,
        count = 8,
        selectedFormats,
        clinicalCaseMode,
        useAnnaleCalibration,
        annaleFiles,
        professorStyle,
      } = params;

      const chapters =
        sourceCourse.chapters && sourceCourse.chapters.length > 0
          ? sourceCourse.chapters
          : segmentCourseIntoChapters(sourceCourse.cleanRootName, sourceCourse.content);

      const activeChap =
        typeof series.trainingChapterIndex === "number" && chapters[series.trainingChapterIndex]
          ? chapters[series.trainingChapterIndex]
          : null;

      if (activeChap && series.questions.length >= activeChap.maxQuestions) {
        notify.info(
          `Ce chapitre a atteint son plafond factuel (${activeChap.maxQuestions} QCM) pour éviter les répétitions. Passez au chapitre suivant.`
        );
        return 0;
      }

      lockRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      setIsGenerating(true);
      setLastGenerationError(null);

      const targetBatch = activeChap
        ? Math.min(count, Math.max(4, activeChap.maxQuestions - series.questions.length))
        : count;

      const appendJobId = `qcm-append-${series.id}-${Date.now()}`;
      activeJobIdRef.current = appendJobId;
      const appendStepLabel = activeChap
        ? `Ajout de ${targetBatch} nouveaux QCM sur le chapitre ${activeChap.index + 1}…`
        : `Ajout de ${targetBatch} nouveaux QCM…`;

      setGenerationProgress({
        pct: 20,
        stepLabel: appendStepLabel,
        readyCount: 0,
        targetCount: targetBatch,
        etaSeconds: 7,
        kind: "append",
      });

      generationTracker.startJob({
        id: appendJobId,
        kind: "qcm",
        title: series.displayTitle || sourceCourse.cleanRootName,
        stepLabel: appendStepLabel,
        pct: 20,
        readyCount: 0,
        targetCount: targetBatch,
        etaSeconds: 7,
        targetRoute: "/qcm",
        targetState: { openSeriesId: series.id },
        onCancel: cancelGeneration,
      });

      const mode: StudioMode = series.isFacultyExamPreset
        ? "faculte"
        : series.isCompetitionLevel
        ? "concours"
        : "entrainement";
      const effectiveUseAnnale = useAnnaleCalibration && annaleFiles.length > 0;
      const engine = series.isCompetitionLevel || effectiveUseAnnale ? "dawia2" : "dawia1";

      const { docFormats } = resolveScheduledDocimologicalFormats({
        targetCount: targetBatch,
        mode,
        selectedFormats: selectedFormats.length > 0 ? selectedFormats : series.archetypes,
        clinicalCaseMode,
        useAnnaleCalibration: effectiveUseAnnale,
        professorStyle: effectiveUseAnnale ? professorStyle : null,
      });

      const memoryKey = activeChap
        ? `${sourceCourse.cleanRootName}::chap_${activeChap.index + 1}`
        : sourceCourse.cleanRootName;
      const mem = getCourseGenerationMemory(memoryKey);

      const currentSignatures = series.questions.map((q) => buildQuestionSemanticSignatureText(q));
      const allPastStems = Array.from(new Set([...currentSignatures.reverse(), ...mem.pastStems]));
      const allConcepts = Array.from(
        new Set([
          ...series.questions
            .map((q) => q.conceptTag)
            .filter((c) => c && c !== sourceCourse.cleanRootName),
          ...(mem.coveredConcepts || []),
        ])
      );

      const courseWindow = activeChap
        ? activeChap.content.slice(0, 26000)
        : sliceCourseSafely(sourceCourse.content, 1, 2, 26000);

      const combinedAnnalesRaw =
        effectiveUseAnnale && annaleFiles.length > 0
          ? annaleFiles.map((a) => a.excerpt).join("\n---\n").slice(0, 8000)
          : undefined;

      const stableSystemPrompt = `Tu es un Professeur Agrégé de Médecine de l'UCAD / Jury EDN. Rédige des QCM médicaux irréprochables et 100 % fidèles au support « ${sourceCourse.cleanRootName} ».`;

      try {
        const batchPrompt = buildUniversalDocimologicalBatchPrompt({
          courseTitle: sourceCourse.cleanRootName,
          courseChunk: courseWindow,
          batchFormats: docFormats,
          batchStartIndex: series.questions.length,
          difficulty: series.cognitiveTier,
          pedagogicalMode: series.isCompetitionLevel ? "concours" : "entrainement",
          chapterContext: activeChap
            ? {
                chapterTitle: activeChap.title,
                chapterIndex: activeChap.index,
                totalChapters: chapters.length,
                includeCrossChapterReview: false,
              }
            : null,
          clinicalCaseMode,
          caseIdPrefix: `case_${series.id.slice(0, 6)}_ext${series.questions.length}`,
          professorStyle: effectiveUseAnnale ? professorStyle : null,
          annalesPoleB: combinedAnnalesRaw,
          sessionNumber: series.seriesNumber + Math.floor(series.questions.length / 8) + 1,
          pastStems: allPastStems,
          coveredConcepts: allConcepts,
          includeCourseInUserPrompt: false,
        });

        const raw = await callDawiaEngine(
          engine,
          stableSystemPrompt,
          batchPrompt,
          0.3,
          `COURS DE RÉFÉRENCE (« ${sourceCourse.cleanRootName} ») :\n\n${courseWindow}`
        );

        if (controller.signal.aborted) {
          generationTracker.dismissJob(appendJobId);
          return 0;
        }

        if (!raw) {
          const msg = "Le service IA n'a pas répondu pour ce lot complémentaire.";
          setLastGenerationError(msg);
          generationTracker.failJob(appendJobId, msg);
          notify.error(msg);
          return 0;
        }

        const parsed = repairAndParseQuizJson(raw);
        const arr = (Array.isArray(parsed) ? parsed : parsed?.questions || []) as Record<string, unknown>[];
        const validated = sanitizeAndValidateQuestions(arr, sourceCourse.cleanRootName, {
          expectedCount: targetBatch,
          selectedFormats: docFormats,
          courseText: courseWindow,
          difficulty: series.cognitiveTier,
          sessionNumber: series.seriesNumber + 1,
          allowOfflineFallback: false,
        });

        const mapped = mapNormalizedToQuizQuestions(
          validated,
          series.id,
          series.questions.length,
          series.cognitiveTier,
          sourceCourse.cleanRootName,
          activeChap?.index
        );

        const fresh = deduplicateQuestionsSemantically(mapped, allPastStems, 0.68);
        if (fresh.length === 0) {
          generationTracker.dismissJob(appendJobId);
          notify.info("Toutes les notions clés de cette section ont déjà été couvertes.");
          return 0;
        }

        recordCourseGenerationMemory(memoryKey, validated);

        // Calcul synchrone depuis la ref la plus fraîche (zéro race React 18 sur la sauvegarde Supabase !)
        const latestSeries =
          deps.seriesListRef.current.find((s) => s.id === series.id) || series;
        const mergedQuestions = [...latestSeries.questions, ...fresh].map((q, i) => ({
          ...q,
          index: i + 1,
        }));
        const mergedForCloud: QuizSeriesSession = {
          ...latestSeries,
          questions: mergedQuestions,
        };

        deps.setSeriesList((prev) =>
          prev.map((s) => {
            if (s.id !== series.id) return s;
            const syncedQuestions = [...s.questions, ...fresh].map((q, i) => ({
              ...q,
              index: i + 1,
            }));
            return { ...s, questions: syncedQuestions };
          })
        );

        void deps.persistSeriesToCloud(mergedForCloud);
        generationTracker.completeJob(appendJobId, {
          title: series.displayTitle || sourceCourse.cleanRootName,
          stepLabel: `+${fresh.length} nouvelles questions ajoutées`,
          readyCount: fresh.length,
          targetCount: fresh.length,
          targetRoute: "/qcm",
          targetState: { openSeriesId: series.id },
        });
        notify.success(`${fresh.length} nouvelles questions ajoutées à la suite.`);
        return fresh.length;
      } catch (err) {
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
    generateSeries,
    appendQuestionsToSeries,
    cancelGeneration,
  };
}
