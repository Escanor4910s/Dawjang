// src/lib/qcmTrackClient.ts
// ============================================================================
// CLIENT API QCM v3 : TRACKS PAR PARTIE, CYCLES C1..CN, HISTORIQUE ÉDITABLE
// & INJECTION OPT-IN DES ERREURS (ZERO NIVEAU CHOISISSABLE)
// ============================================================================

import { supabase } from "@/integrations/supabase/client";
import type {
  ProfessorStyleProfile,
  ServerQuestionV2,
} from "@/lib/dawiaQcmEngine";
import type {
  CourseSourceItem,
  GroupageStatement,
  QcmModeV2,
  QuestionArchetype,
  QuizQuestion,
  QuizSeriesSession,
  SubjectFamily,
  UserQuestionAnswerState,
} from "@/types/quiz";
import type {
  CourseTrackOverview,
  CycleCoverageSnapshot,
  QcmCoverageCycleRecord,
  QcmPartTrackRecord,
  QcmTrackSessionFull,
  QcmTrackSessionSummary,
  TraversalOrder,
} from "@/types/qcmTrack";
import { formatMinuteTimestamp } from "@/lib/qcmConstructeurHelpers";

function newRequestId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function throwIfFatalHttpError(error: unknown, fallbackQuotaMsg: string): void {
  const errObj = error as { message?: string; context?: { status?: number } } | null;
  const status = errObj?.context?.status;
  if (status === 401 || status === 403 || status === 429) {
    throw new Error(
      errObj?.message ||
        (status === 429 ? fallbackQuotaMsg : "Authentification ou abonnement requis.")
    );
  }
}

const QCM_TRACKS_FUNCTION = "qcm-tracks-v3";

export interface AllTrackOverviewsV3Result {
  manifests: Array<{
    courseId: string | null;
    courseTitle: string;
    courseHash: string;
  }>;
  overviewsByHash: Record<string, CourseTrackOverview>;
}

export async function fetchAllTrackOverviewsV3(): Promise<AllTrackOverviewsV3Result | null> {
  try {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData?.user) return null;
    const { data, error } = await supabase.functions.invoke(QCM_TRACKS_FUNCTION, {
      body: { action: "get_all_tracks_summary_v3" },
    });
    if (error || !data?.ok) return null;

    const manifests = (Array.isArray(data.manifests) ? data.manifests : [])
      .map((m: Record<string, unknown>) => ({
        courseId: typeof m.course_id === "string" ? m.course_id : null,
        courseTitle: String(m.course_title || ""),
        courseHash: String(m.course_hash || ""),
      }))
      .filter((m) => m.courseHash.length > 0);

    const tracks = (Array.isArray(data.tracks) ? data.tracks : []) as QcmPartTrackRecord[];
    const cycles = (Array.isArray(data.cycles) ? data.cycles : []) as QcmCoverageCycleRecord[];
    const sessions = (Array.isArray(data.sessions) ? data.sessions : []) as Array<
      QcmTrackSessionSummary & { course_hash?: string }
    >;

    const overviewsByHash: Record<string, CourseTrackOverview> = {};
    const ensure = (h: string) => {
      if (!overviewsByHash[h]) {
        overviewsByHash[h] = { courseHash: h, tracks: [], cycles: [], sessions: [] };
      }
      return overviewsByHash[h];
    };
    for (const t of tracks) {
      if (t.course_hash) ensure(t.course_hash).tracks.push(t);
    }
    for (const c of cycles) {
      if (c.course_hash) ensure(c.course_hash).cycles.push(c);
    }
    for (const s of sessions) {
      if (s.course_hash) ensure(s.course_hash).sessions.push(s);
    }

    return { manifests, overviewsByHash };
  } catch {
    return null;
  }
}

export async function fetchCourseTrackOverviewV3(
  courseHash: string
): Promise<CourseTrackOverview | null> {
  if (!courseHash.trim()) return null;
  const { data, error } = await supabase.functions.invoke(QCM_TRACKS_FUNCTION, {
    body: {
      action: "get_track_overview_v3",
      courseHash: courseHash.trim(),
    },
  });
  if (error || !data?.ok) return null;
  return {
    courseHash: String(data.courseHash || courseHash),
    tracks: Array.isArray(data.tracks) ? (data.tracks as QcmPartTrackRecord[]) : [],
    cycles: Array.isArray(data.cycles) ? (data.cycles as QcmCoverageCycleRecord[]) : [],
    sessions: Array.isArray(data.sessions) ? data.sessions : [],
  };
}

export async function compileExhaustiveAtomsV3(params: {
  segmentId: string;
  forceRecompute?: boolean;
}): Promise<{ totalAtoms: number; totalUnits: number; track: QcmPartTrackRecord } | null> {
  const { data, error } = await supabase.functions.invoke(QCM_TRACKS_FUNCTION, {
    body: {
      action: "compile_exhaustive_atoms_v3",
      segmentId: params.segmentId,
      forceRecompute: Boolean(params.forceRecompute),
    },
  });
  if (error || !data?.ok || !data.track) return null;
  return {
    totalAtoms: Number(data.totalAtoms || 0),
    totalUnits: Number(data.totalUnits || 1),
    track: data.track as QcmPartTrackRecord,
  };
}

export async function startNextCoverageCycleV3(params: {
  segmentId: string;
  traversalOrder: TraversalOrder;
}): Promise<{ track: QcmPartTrackRecord; activeCycle: QcmCoverageCycleRecord } | null> {
  const { data, error } = await supabase.functions.invoke(QCM_TRACKS_FUNCTION, {
    body: {
      action: "start_next_coverage_cycle_v3",
      segmentId: params.segmentId,
      traversalOrder: params.traversalOrder,
    },
  });
  if (error || !data?.ok || !data.track) {
    throwIfFatalHttpError(error, "Impossible de démarrer la nouvelle couverture.");
    return null;
  }
  return {
    track: data.track as QcmPartTrackRecord,
    activeCycle: data.activeCycle as QcmCoverageCycleRecord,
  };
}

export interface GenerateTrackSessionV3Params {
  mode: QcmModeV2;
  segmentId: string;
  questionCount: number;
  traversalOrder?: TraversalOrder;
  appendToSessionId?: string;
  injectMissedCount?: number;
  missedOnlyMode?: boolean;
  selectedFormats?: QuestionArchetype[];
  professorStyle?: ProfessorStyleProfile | null;
  requestId?: string;
}

export interface GenerateTrackSessionV3Result {
  session: QcmTrackSessionFull;
  track: QcmPartTrackRecord;
  coverage?: CycleCoverageSnapshot;
  badgeUnlockedNow: boolean;
  pendingMissedCount: number;
  avgRigorScore?: number;
  requestedCount?: number;
  deliveredCount?: number;
  questions: ServerQuestionV2[];
  remainingDay?: number;
  remainingMonth?: number;
}

export async function generateTrackSessionV3(
  params: GenerateTrackSessionV3Params
): Promise<GenerateTrackSessionV3Result | null> {
  const { data, error } = await supabase.functions.invoke(QCM_TRACKS_FUNCTION, {
    body: {
      action: "generate_track_session_v3",
      mode: params.mode,
      segmentId: params.segmentId,
      questionCount: Math.max(1, Math.min(25, Math.floor(params.questionCount || 10))),
      traversalOrder: params.traversalOrder || "progressive",
      appendToSessionId: params.appendToSessionId || undefined,
      injectMissedCount: params.injectMissedCount || 0,
      missedOnlyMode: Boolean(params.missedOnlyMode),
      selectedFormats: params.selectedFormats?.length ? params.selectedFormats : undefined,
      professorStyle: params.professorStyle || undefined,
      requestId: params.requestId || newRequestId("trksess"),
    },
  });

  if (error) {
    throwIfFatalHttpError(error, "Quota quotidien ou mensuel de QCM atteint.");
    console.warn("[qcmTrackClient] generate_track_session_v3 error:", error.message);
    return null;
  }
  if (!data?.ok || !data.session || !Array.isArray(data.questions)) {
    return null;
  }

  return {
    session: data.session as QcmTrackSessionFull,
    track: data.track as QcmPartTrackRecord,
    coverage: data.coverage as CycleCoverageSnapshot | undefined,
    badgeUnlockedNow: Boolean(data.badgeUnlockedNow),
    pendingMissedCount: Number(data.pendingMissedCount || 0),
    avgRigorScore: typeof data.avgRigorScore === "number" ? data.avgRigorScore : undefined,
    requestedCount: typeof data.requestedCount === "number" ? data.requestedCount : undefined,
    deliveredCount: typeof data.deliveredCount === "number" ? data.deliveredCount : undefined,
    questions: data.questions as ServerQuestionV2[],
    remainingDay: data.remainingDay,
    remainingMonth: data.remainingMonth,
  };
}

export async function manageTrackSessionV3(params: {
  op: "get" | "rename" | "replay" | "delete" | "complete";
  sessionId: string;
  customTitle?: string;
  userAnswers?: Record<string, UserQuestionAnswerState>;
}): Promise<{
  ok: boolean;
  session?: QcmTrackSessionFull;
  deletedId?: string;
  scoreOutOf20?: number;
  pendingMissedCount?: number;
} | null> {
  const { data, error } = await supabase.functions.invoke(QCM_TRACKS_FUNCTION, {
    body: {
      action: "manage_track_session_v3",
      op: params.op,
      sessionId: params.sessionId,
      customTitle: params.customTitle,
      userAnswers: params.userAnswers,
    },
  });
  if (error || !data?.ok) {
    console.warn(`[qcmTrackClient] manage_track_session_v3(${params.op}) error:`, error?.message);
    return null;
  }
  return data;
}

const ADAPTER_TO_FAMILY: Record<string, SubjectFamily> = {
  health_sciences: "clinique",
  law_governance: "droit_gouvernance",
  stem_quantitative: "sciences_ingenierie",
  economics_management: "economie_gestion",
  humanities_social: "lettres_sciences_humaines",
};

export function mapServerQuestionsPreservingIds(
  serverQuestions: ServerQuestionV2[],
  startIndex: number,
  fallbackConcept: string,
  chapterIndex?: number,
  domainAdapterId?: string,
  sourceKind?: "slide" | "page" | "section"
): QuizQuestion[] {
  const family: SubjectFamily = (domainAdapterId && ADAPTER_TO_FAMILY[domainAdapterId]) || "universal";
  const humanKind =
    sourceKind === "slide" ? "Diapositive" : sourceKind === "page" ? "Page" : "Section";

  return serverQuestions
    .filter((q) => Array.isArray(q.options) && q.options.length === 5 && q.correctLetters.length > 0)
    .map((q, idx) => {
      const archetype: QuestionArchetype =
        q.archetype === "cas_applique" ? "cas_clinique" : q.archetype;

      const groupageStatements: GroupageStatement[] | null =
        q.groupageStatements && q.groupageStatements.length >= 4
          ? q.groupageStatements.slice(0, 5).map((gs, gi) => ({
              numeral: String(gi + 1) as GroupageStatement["numeral"],
              num: gi + 1,
              text: gs.text,
              isTrue: gs.isTrue,
            }))
          : null;

      const jumelageData = q.jumelageData
        ? {
            statementOne: q.jumelageData.statementOne,
            connector: q.jumelageData.connector || ("PARCE QUE" as const),
            statementTwo: q.jumelageData.statementTwo,
          }
        : null;

      const rawLabel = (q.sourceAnchor?.unitLabel || "").trim();
      const unitLabel =
        rawLabel && !/^unit[ée]\s+\d+$/i.test(rawLabel)
          ? rawLabel
          : typeof q.sourceAnchor?.unitIndex === "number"
          ? `${humanKind} ${q.sourceAnchor.unitIndex}`
          : undefined;

      return {
        id: q.id,
        index: startIndex + idx + 1,
        archetype,
        cognitiveTier: "discernement",
        stem: q.stem,
        conceptTag: q.conceptTag || fallbackConcept,
        matchingColumns: q.matchingColumns ?? null,
        groupageStatements,
        jumelageData,
        clinicalCase: q.appliedCase ? { ...q.appliedCase, family } : null,
        options: q.options.map((o) => ({
          letter: o.letter,
          text: o.text,
          rationale: o.rationale,
        })),
        correctLetter: q.correctLetters[0],
        correctLetters: [...q.correctLetters],
        globalExplanation: q.globalExplanation,
        sourceAnchor: q.sourceAnchor
          ? {
              pageOrSlide: unitLabel,
              exactQuote: q.sourceAnchor.exactQuote,
              segmentId: q.sourceAnchor.segmentId || q.segmentId,
              unitIndex: q.sourceAnchor.unitIndex,
              unitLabel,
              atomIds: q.atomIds,
            }
          : null,
        sourceRef:
          q.sourceRef ??
          (q.sourceAnchor?.unitIndex
            ? {
                page: q.sourceAnchor.unitIndex,
                quote: q.sourceAnchor.exactQuote,
                label: unitLabel,
              }
            : null),
        clinicalHint: q.pedagogicalHint ?? null,
        pivotClues: q.pivotClues,
        r2cUnacceptable: Boolean(q.criticalErrorFlag),
        originFingerprint: q.fingerprint,
        chapterIndex,
        segmentId: q.segmentId,
        atomIds: q.atomIds,
        cognitiveAngle: q.cognitiveAngle,
        rigorScore: q.rigorScore,
      };
    });
}

export function mapTrackSessionToQuizSeries(params: {
  session: QcmTrackSessionFull;
  course: CourseSourceItem;
  track?: QcmPartTrackRecord | null;
  folderName?: string;
  coverageBeforePct?: number;
  coverageAfterPct?: number;
  badgeUnlockedNow?: boolean;
  pendingMissedCount?: number;
}): QuizSeriesSession {
  const {
    session,
    course,
    track,
    folderName,
    coverageBeforePct,
    coverageAfterPct,
    badgeUnlockedNow,
    pendingMissedCount,
  } = params;

  const chapterIndex =
    typeof track?.segment_index === "number"
      ? track.segment_index
      : course.chapters?.findIndex((c) => c.segmentId === session.segment_id);
  const safeChapterIndex =
    typeof chapterIndex === "number" && chapterIndex >= 0 ? chapterIndex : 0;

  const resolvedSourceKind =
    track?.source_kind ||
    course.chapters?.[safeChapterIndex]?.sourceRange?.kind ||
    course.documentUnits?.[0]?.kind ||
    "section";

  const questions = mapServerQuestionsPreservingIds(
    session.questions || [],
    0,
    course.cleanRootName || course.title,
    safeChapterIndex,
    course.domainProfile?.adapterId,
    resolvedSourceKind
  );

  const archetypes = Array.from(new Set(questions.map((q) => q.archetype)));
  const createdDisplay = session.created_at
    ? formatMinuteTimestamp(new Date(session.created_at))
    : formatMinuteTimestamp();

  return {
    id: session.id,
    trackId: session.track_id || track?.id,
    trackSessionId: session.id,
    cycleNumber: session.cycle_number,
    sessionNumber: session.session_number,
    sessionKind: session.session_kind,
    traversalOrder: track?.traversal_order || "progressive",
    courseRootTitle: course.cleanRootName || course.title,
    seriesNumber: session.session_number,
    displayTitle: session.custom_title,
    createdAt: createdDisplay,
    archetypes: archetypes.length > 0 ? archetypes : ["election"],
    cognitiveTier: "discernement",
    questions,
    userAnswers: (session.user_answers || {}) as Record<string, UserQuestionAnswerState>,
    examTimeLimitSec: null,
    isFacultyExamPreset: false,
    isCompetitionLevel: session.mode === "concours",
    trainingChapterIndex: safeChapterIndex,
    trainingTotalChapters: course.chapters?.length || undefined,
    trainingSourceCourseId: course.id,
    chapterTitle: track?.part_title || course.chapters?.[safeChapterIndex]?.title,
    folderName: folderName || course.subject || course.domainProfile?.disciplineLabel,
    courseHash: session.course_hash || course.courseHash,
    segmentId: session.segment_id,
    domainLabel: course.domainProfile?.disciplineLabel,
    engineVersion: "qcm-v2-universal",
    avgRigorScore: session.avg_rigor_score ?? undefined,
    coverageBeforePct,
    coverageAfterPct:
      typeof coverageAfterPct === "number"
        ? coverageAfterPct
        : typeof track?.active_coverage_pct === "number"
        ? Number(track.active_coverage_pct)
        : undefined,
    badgeUnlockedNow: Boolean(badgeUnlockedNow),
    pendingMissedCount:
      typeof pendingMissedCount === "number"
        ? pendingMissedCount
        : Array.isArray(track?.failed_question_snapshots)
        ? track!.failed_question_snapshots.length
        : 0,
    injectedMissedCount: session.injected_missed_count || 0,
  };
}
