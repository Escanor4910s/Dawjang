// src/hooks/useQcmTrackStore.ts
// ============================================================================
// STORE CLIENT QCM v3.2 :
// - File d'attente bornée à 2 ORBS simultanés max (ex: +10 QCM puis +5 QCM)
// - États de chargement GRANULAIRES par triggerKey (seul le bouton cliqué tourne)
// - Verrouillage anti-surcharge sans faux spinners sur les boutons voisins
// - Mise à jour optimiste instantanée de la jauge de couverture & cycles C1..CN
// - Références stables (overviewsRef / inFlightHashesRef / depsRef) anti-boucle
// ============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type {
  CourseChapterBlock,
  CourseSourceItem,
  QuestionArchetype,
  QuizSeriesSession,
  UserQuestionAnswerState,
} from "@/types/quiz";
import type {
  CourseTrackOverview,
  PartTrackViewModel,
  QcmCoverageCycleRecord,
  QcmPartTrackRecord,
  QcmTrackSessionSummary,
  TraversalOrder,
} from "@/types/qcmTrack";
import {
  segmentCourseV2,
  type ProfessorStyleProfile,
  type SegmentCourseV2Result,
} from "@/lib/dawiaQcmEngine";
import {
  fetchAllTrackOverviewsV3,
  fetchCourseTrackOverviewV3,
  generateTrackSessionV3,
  manageTrackSessionV3,
  mapServerQuestionsPreservingIds,
  mapTrackSessionToQuizSeries,
  startNextCoverageCycleV3,
  type GenerateTrackSessionV3Result,
} from "@/lib/qcmTrackClient";
import { generationTracker } from "@/contexts/GenerationTrackerContext";
import { notify } from "@/lib/notificationHub";

const MAX_CONCURRENT_ORBS = 2;

export interface ActiveTrackJob {
  jobId: string;
  /** Identifiant exact du bouton cliqué (ex: "append:serId:10", "part:segId", "next-part:serId") */
  triggerKey: string;
  /** Périmètre de sérialisation (2 jobs sur la même série s'exécutent l'un après l'autre) */
  scopeKey: string;
  status: "running" | "queued";
}

export interface LaunchTrackSessionParams {
  course: CourseSourceItem;
  chapterIndex: number;
  questionCount: number;
  traversalOrder?: TraversalOrder;
  folderName?: string;
  selectedFormats?: QuestionArchetype[];
  professorStyle?: ProfessorStyleProfile | null;
  injectMissedCount?: number;
  missedOnlyMode?: boolean;
  /** Clé UI exacte du bouton déclencheur */
  triggerKey?: string;
}

export interface AppendTrackSessionParams {
  series: QuizSeriesSession;
  course: CourseSourceItem;
  count: number;
  selectedFormats?: QuestionArchetype[];
  professorStyle?: ProfessorStyleProfile | null;
  triggerKey?: string;
}

export function buildPartTrackViewModels(
  course: CourseSourceItem | null,
  overview: CourseTrackOverview | null
): PartTrackViewModel[] {
  const chapters: CourseChapterBlock[] = course?.chapters || [];
  if (chapters.length === 0) return [];

  const trackBySeg = new Map<string, QcmPartTrackRecord>();
  const trackByIndex = new Map<number, QcmPartTrackRecord>();
  const cyclesBySeg = new Map<string, QcmCoverageCycleRecord[]>();
  const sessionsBySeg = new Map<string, QcmTrackSessionSummary[]>();

  if (overview) {
    for (const tr of overview.tracks) {
      trackBySeg.set(tr.segment_id, tr);
      trackByIndex.set(tr.segment_index, tr);
    }
    for (const cy of overview.cycles) {
      const list = cyclesBySeg.get(cy.segment_id) || [];
      list.push(cy);
      cyclesBySeg.set(cy.segment_id, list);
    }
    for (const s of overview.sessions) {
      const list = sessionsBySeg.get(s.segment_id) || [];
      list.push(s);
      sessionsBySeg.set(s.segment_id, list);
    }
  }

  return chapters.map((ch) => {
    const rawSegId = ch.segmentId || ch.id;
    const track = trackBySeg.get(rawSegId) || trackByIndex.get(ch.index) || null;
    const effectiveSegId = track?.segment_id || rawSegId;

    const rawCycles = [...(cyclesBySeg.get(effectiveSegId) || [])].sort(
      (a, b) => a.cycle_number - b.cycle_number
    );
    const rawSessions = [...(sessionsBySeg.get(effectiveSegId) || [])].sort(
      (a, b) => b.session_number - a.session_number
    );

    const sessionsByCycle: Record<number, QcmTrackSessionSummary[]> = {};
    for (const sess of rawSessions) {
      if (!sessionsByCycle[sess.cycle_number]) sessionsByCycle[sess.cycle_number] = [];
      sessionsByCycle[sess.cycle_number].push(sess);
    }

    return {
      segmentId: effectiveSegId,
      segmentIndex: ch.index,
      partTitle: ch.title,
      sourceKind: track?.source_kind || ch.sourceRange?.kind || "section",
      startUnit: track?.start_unit ?? ch.sourceRange?.startUnit ?? 1,
      endUnit: track?.end_unit ?? ch.sourceRange?.endUnit ?? 1,
      track,
      activeCycleNumber: track?.active_cycle_number ?? 1,
      traversalOrder: track?.traversal_order ?? "progressive",
      coveragePct: track ? Number(track.active_coverage_pct || 0) : 0,
      coveredAtomsCount: track?.active_covered_atom_ids?.length ?? 0,
      totalAtomsCount: track?.total_atoms ?? 0,
      coveredUnitsCount: track?.active_covered_unit_indices?.length ?? 0,
      totalUnitsCount:
        track?.total_units ??
        Math.max(1, (ch.sourceRange?.endUnit ?? 1) - (ch.sourceRange?.startUnit ?? 1) + 1),
      isActiveCycleCompleted: Boolean(track?.active_cycle_completed),
      completedCyclesCount: track?.completed_cycles_count ?? 0,
      pendingMissedCount: Array.isArray(track?.failed_question_snapshots)
        ? track!.failed_question_snapshots.length
        : 0,
      cycles: rawCycles,
      sessionsByCycle,
      allSessionsCount: rawSessions.length,
    };
  });
}

export function useQcmTrackStore(deps: {
  seriesListRef: React.MutableRefObject<QuizSeriesSession[]>;
  setSeriesList: React.Dispatch<React.SetStateAction<QuizSeriesSession[]>>;
  openSeriesInPassation: (series: QuizSeriesSession, asExamMode: boolean) => void;
  onCourseSegmentsHydrated?: (courseId: string, result: SegmentCourseV2Result) => void;
  onManifestCourseHashesHydrated?: (
    entries: Array<{ courseId?: string | null; courseTitle: string; courseHash: string }>
  ) => void;
}) {
  const [overviewsByHash, setOverviewsByHash] = useState<Record<string, CourseTrackOverview>>({});
  const [loadingCourseHashes, setLoadingCourseHashes] = useState<Record<string, boolean>>({});
  const [activeJobs, setActiveJobs] = useState<ActiveTrackJob[]>([]);

  const depsRef = useRef(deps);
  depsRef.current = deps;

  const overviewsRef = useRef<Record<string, CourseTrackOverview>>({});
  overviewsRef.current = overviewsByHash;

  const activeJobsRef = useRef<ActiveTrackJob[]>([]);
  activeJobsRef.current = activeJobs;

  const inFlightHashesRef = useRef<Set<string>>(new Set());
  const failedHashesAtRef = useRef<Record<string, number>>({});
  const scopeChainsRef = useRef<Map<string, Promise<unknown>>>(new Map());
  // Compteur monotone par courseHash : empêche une réponse réseau périmée d'écraser une jauge optimiste plus récente
  const overviewVersionRef = useRef<Record<string, number>>({});
  const cycleInFlightRef = useRef<Set<string>>(new Set());

  const isTriggerSpinning = useCallback(
    (triggerKey: string) => activeJobs.some((j) => j.triggerKey === triggerKey),
    [activeJobs]
  );

  const isQueueAtCapacity = activeJobs.length >= MAX_CONCURRENT_ORBS;

  const isTriggerDisabled = useCallback(
    (triggerKey: string, allowSecondOrb = false) => {
      if (activeJobs.some((j) => j.triggerKey === triggerKey)) return true;
      if (allowSecondOrb) return activeJobs.length >= MAX_CONCURRENT_ORBS;
      return activeJobs.length > 0;
    },
    [activeJobs]
  );

  /**
   * Fusionne immédiatement un Track + Session mis à jour dans overviewsByHash
   * (la jauge et l'historique progressent à la milliseconde, zéro reset visuel).
   */
  const upsertOptimisticTrackState = useCallback(
    (courseHash: string, track: QcmPartTrackRecord, sessionSummary?: QcmTrackSessionSummary) => {
      if (!courseHash || !track) return;
      overviewVersionRef.current[courseHash] = (overviewVersionRef.current[courseHash] || 0) + 1;
      setOverviewsByHash((prev) => {
        const curr: CourseTrackOverview = prev[courseHash] || {
          courseHash,
          tracks: [],
          cycles: [],
          sessions: [],
        };

        const nextTracks = [
          ...curr.tracks.filter((t) => t.segment_id !== track.segment_id),
          track,
        ].sort((a, b) => a.segment_index - b.segment_index);

        const nextSessions = sessionSummary
          ? [
              sessionSummary,
              ...curr.sessions.filter((s) => s.id !== sessionSummary.id),
            ].sort((a, b) => b.session_number - a.session_number)
          : curr.sessions;

        const existingCycle = curr.cycles.find(
          (c) =>
            c.segment_id === track.segment_id && c.cycle_number === track.active_cycle_number
        );
        const syntheticCycle: QcmCoverageCycleRecord = {
          id: existingCycle?.id || `local_cy_${track.segment_id}_${track.active_cycle_number}`,
          track_id: track.id,
          user_id: track.user_id,
          course_hash: courseHash,
          segment_id: track.segment_id,
          cycle_number: track.active_cycle_number,
          traversal_order: track.traversal_order,
          status: track.active_cycle_completed ? "completed" : "in_progress",
          coverage_pct: Number(track.active_coverage_pct || 0),
          covered_atoms_count: track.active_covered_atom_ids?.length || 0,
          total_atoms_count: track.total_atoms,
          covered_units_count: track.active_covered_unit_indices?.length || 0,
          total_units_count: track.total_units,
          sessions_count: nextSessions.filter(
            (s) =>
              s.segment_id === track.segment_id && s.cycle_number === track.active_cycle_number
          ).length,
          avg_score_out_of_20: existingCycle?.avg_score_out_of_20 ?? null,
          started_at: existingCycle?.started_at || track.created_at,
          completed_at: track.active_cycle_completed
            ? existingCycle?.completed_at || new Date().toISOString()
            : null,
          updated_at: new Date().toISOString(),
        };

        const nextCycles = [
          ...curr.cycles.filter(
            (c) =>
              !(
                c.segment_id === track.segment_id &&
                c.cycle_number === track.active_cycle_number
              )
          ),
          syntheticCycle,
        ].sort((a, b) => a.cycle_number - b.cycle_number);

        const nextMap = {
          ...prev,
          [courseHash]: {
            courseHash,
            tracks: nextTracks,
            cycles: nextCycles,
            sessions: nextSessions,
          },
        };
        overviewsRef.current = nextMap;
        return nextMap;
      });
    },
    []
  );

  // Hydratation globale au montage (0 crédit) : répare définitivement la jauge à 0 % après rechargement
  // Ne fige hydratedAllRef que sur succès effectif, et retente automatiquement si la session auth s'hydrate tardivement
  const hydratedAllRef = useRef(false);
  const hydratingAllInFlightRef = useRef(false);
  const hydrateAllTrackOverviews = useCallback(async () => {
    if (hydratingAllInFlightRef.current) return;
    hydratingAllInFlightRef.current = true;
    const capturedVersions = { ...overviewVersionRef.current };
    try {
      const res = await fetchAllTrackOverviewsV3();
      if (!res) return;
      hydratedAllRef.current = true;

      if (res.manifests.length > 0) {
        depsRef.current.onManifestCourseHashesHydrated?.(res.manifests);
      }

      setOverviewsByHash((prev) => {
        const merged = { ...prev };
        for (const [hash, overview] of Object.entries(res.overviewsByHash)) {
          const currentVer = overviewVersionRef.current[hash] || 0;
          const startVer = capturedVersions[hash] || 0;
          if (currentVer > startVer) continue;
          merged[hash] = overview;
        }
        overviewsRef.current = merged;
        return merged;
      });
    } finally {
      hydratingAllInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!hydratedAllRef.current) {
      void hydrateAllTrackOverviews();
    }
    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (!hydratedAllRef.current && (event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        void hydrateAllTrackOverviews();
      }
    });
    return () => {
      authSub?.subscription?.unsubscribe();
    };
  }, [hydrateAllTrackOverviews]);

  const loadTrackOverview = useCallback(
    async (courseHash: string, force = false): Promise<CourseTrackOverview | null> => {
      const cleanHash = (courseHash || "").trim();
      if (!cleanHash) return null;
      if (!force && overviewsRef.current[cleanHash]) return overviewsRef.current[cleanHash];
      if (inFlightHashesRef.current.has(cleanHash)) return null;
      if (!force) {
        const lastFail = failedHashesAtRef.current[cleanHash];
        if (lastFail && Date.now() - lastFail < 15_000) return null;
      }

      const startVer = overviewVersionRef.current[cleanHash] || 0;
      inFlightHashesRef.current.add(cleanHash);
      setLoadingCourseHashes((prev) => (prev[cleanHash] ? prev : { ...prev, [cleanHash]: true }));
      try {
        const overview = await fetchCourseTrackOverviewV3(cleanHash);
        if (overview) {
          delete failedHashesAtRef.current[cleanHash];
          if ((overviewVersionRef.current[cleanHash] || 0) <= startVer) {
            overviewsRef.current = { ...overviewsRef.current, [cleanHash]: overview };
            setOverviewsByHash((prev) => ({ ...prev, [cleanHash]: overview }));
          }
        } else {
          failedHashesAtRef.current[cleanHash] = Date.now();
        }
        return overview;
      } finally {
        inFlightHashesRef.current.delete(cleanHash);
        setLoadingCourseHashes((prev) => {
          if (!prev[cleanHash]) return prev;
          const next = { ...prev };
          delete next[cleanHash];
          return next;
        });
      }
    },
    []
  );

  const refreshCourseOverview = useCallback(async (courseHash?: string) => {
    if (!courseHash) return null;
    const startVer = overviewVersionRef.current[courseHash] || 0;
    const overview = await fetchCourseTrackOverviewV3(courseHash);
    if (overview && (overviewVersionRef.current[courseHash] || 0) <= startVer) {
      overviewsRef.current = { ...overviewsRef.current, [courseHash]: overview };
      setOverviewsByHash((prev) => ({ ...prev, [courseHash]: overview }));
    }
    return overview;
  }, []);

  /**
   * Enfile un job dans la limite stricte de 2 Orbs simultanés max.
   * Si un job tourne déjà sur le même `scopeKey` (ex: +10 puis +5 sur la même série),
   * le 2e orb s'affiche immédiatement en état "En file" et s'exécute juste après le 1er.
   */
  const enqueueOrbJob = useCallback(
    async <T,>(
      meta: { jobId: string; triggerKey: string; scopeKey: string },
      runner: () => Promise<T>
    ): Promise<T | null> => {
      if (activeJobsRef.current.length >= MAX_CONCURRENT_ORBS) {
        notify.info("2 générations sont déjà en cours. Patientez quelques secondes.");
        return null;
      }

      const existingChain = scopeChainsRef.current.get(meta.scopeKey);
      const isQueued =
        Boolean(existingChain) || activeJobsRef.current.some((j) => j.scopeKey === meta.scopeKey);

      const newEntry: ActiveTrackJob = {
        jobId: meta.jobId,
        triggerKey: meta.triggerKey,
        scopeKey: meta.scopeKey,
        status: isQueued ? "queued" : "running",
      };
      activeJobsRef.current = [...activeJobsRef.current, newEntry];
      setActiveJobs(activeJobsRef.current);

      const markRunning = () => {
        activeJobsRef.current = activeJobsRef.current.map((j) =>
          j.jobId === meta.jobId ? { ...j, status: "running" } : j
        );
        setActiveJobs(activeJobsRef.current);
      };

      const execute = async () => {
        if (isQueued) markRunning();
        return await runner();
      };

      const taskPromise = (
        existingChain ? existingChain.catch(() => undefined).then(execute) : execute()
      ).finally(() => {
        activeJobsRef.current = activeJobsRef.current.filter((j) => j.jobId !== meta.jobId);
        setActiveJobs(activeJobsRef.current);
        if (scopeChainsRef.current.get(meta.scopeKey) === taskPromise) {
          scopeChainsRef.current.delete(meta.scopeKey);
        }
      });

      scopeChainsRef.current.set(meta.scopeKey, taskPromise);
      return await taskPromise;
    },
    []
  );

  const ensureCourseSegmented = useCallback(
    async (
      course: CourseSourceItem,
      chapterIndex: number
    ): Promise<{ courseHash: string; segmentId: string; chapters: CourseChapterBlock[] } | null> => {
      if (course.courseHash && course.chapters && course.chapters[chapterIndex]?.segmentId) {
        return {
          courseHash: course.courseHash,
          segmentId: course.chapters[chapterIndex].segmentId!,
          chapters: course.chapters,
        };
      }

      const segRes = await segmentCourseV2({
        courseId: course.id,
        courseTitle: course.cleanRootName || course.title,
        courseContent: course.content,
      });
      if (!segRes || segRes.chapters.length === 0) return null;
      depsRef.current.onCourseSegmentsHydrated?.(course.id, segRes);
      const safeIdx = Math.min(Math.max(0, chapterIndex), segRes.chapters.length - 1);
      const target = segRes.chapters[safeIdx];
      if (!target?.segmentId) return null;

      return {
        courseHash: segRes.courseHash,
        segmentId: target.segmentId,
        chapters: segRes.chapters,
      };
    },
    []
  );

  const launchTrackSession = useCallback(
    async (params: LaunchTrackSessionParams): Promise<QuizSeriesSession | null> => {
      const {
        course,
        chapterIndex,
        questionCount,
        traversalOrder = "progressive",
        folderName,
        selectedFormats,
        professorStyle,
        injectMissedCount = 0,
        missedOnlyMode = false,
      } = params;

      if (activeJobsRef.current.length >= MAX_CONCURRENT_ORBS) {
        notify.info("2 générations sont déjà en cours. Patientez quelques secondes.");
        return null;
      }

      const segHint = course.chapters?.[chapterIndex]?.segmentId || `${course.id}_ch_${chapterIndex}`;
      const triggerKey = params.triggerKey || `part:${segHint}`;
      const jobId = `qcm-track-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const partLabel = course.chapters?.[chapterIndex]?.title || `Partie ${chapterIndex + 1}`;

      generationTracker.startJob({
        id: jobId,
        kind: "qcm",
        title: missedOnlyMode ? `Reprise · ${partLabel}` : partLabel,
        stepLabel: missedOnlyMode
          ? "Préparation de vos QCM ratés…"
          : `Rédaction de ${questionCount} QCM exigeants…`,
        pct: 12,
        readyCount: 0,
        targetCount: questionCount,
        etaSeconds: missedOnlyMode ? 2 : 11,
        targetRoute: "/qcm",
      });

      return await enqueueOrbJob(
        { jobId, triggerKey, scopeKey: `part:${segHint}` },
        async () => {
          try {
            const segInfo = await ensureCourseSegmented(course, chapterIndex);
            if (!segInfo) {
              generationTracker.failJob(jobId, "Impossible de structurer ce cours.");
              notify.error("Impossible de découper ce support de cours.");
              return null;
            }

            const prevTrack = overviewsRef.current[segInfo.courseHash]?.tracks.find(
              (t) => t.segment_id === segInfo.segmentId
            );
            const coverageBeforePct = prevTrack ? Number(prevTrack.active_coverage_pct || 0) : 0;

            generationTracker.updateJob(jobId, {
              pct: 40,
              stepLabel: missedOnlyMode
                ? "Assemblage de la reprise…"
                : "Contrôle anti-facilité & non-répétition…",
            });

            let res = await generateTrackSessionV3({
              mode: "entrainement",
              segmentId: segInfo.segmentId,
              questionCount,
              traversalOrder,
              injectMissedCount,
              missedOnlyMode,
              selectedFormats,
              professorStyle,
            });

            if (!res || res.questions.length === 0) {
              generationTracker.failJob(jobId, "Aucun QCM validé (0 crédit débité).");
              notify.error("Aucun QCM n'a franchi le contrôle d'exigence. Réessayez.");
              return null;
            }

            // Filet de sécurité client anti-sous-livraison : si le serveur (timeout/budget) a renvoyé
            // moins de questions que demandé, complète automatiquement le delta exact dans la même session.
            let currentSession = res.session;
            let currentTrack = res.track;
            let currentCoverage = res.coverage;
            let badgeUnlockedNow = res.badgeUnlockedNow;
            let pendingMissedCount = res.pendingMissedCount;
            let currentQuestions = Array.isArray(currentSession.questions)
              ? [...currentSession.questions]
              : [...res.questions];

            const serverReportedShortfall =
              typeof res.deliveredCount === "number"
                ? res.deliveredCount < questionCount
                : typeof res.requestedCount === "number"
                ? currentQuestions.length < res.requestedCount
                : false;

            if (!missedOnlyMode && serverReportedShortfall && currentQuestions.length < questionCount) {
              for (
                let topUpAttempt = 0;
                topUpAttempt < 2 && currentQuestions.length < questionCount;
                topUpAttempt++
              ) {
                const missingDelta = questionCount - currentQuestions.length;
                generationTracker.updateJob(jobId, {
                  pct: Math.min(92, 68 + topUpAttempt * 12),
                  stepLabel: `Complétion (${currentQuestions.length}/${questionCount} QCM prêts)…`,
                  readyCount: currentQuestions.length,
                  targetCount: questionCount,
                  etaSeconds: 6,
                });

                const topRes = await generateTrackSessionV3({
                  mode: "entrainement",
                  segmentId: segInfo.segmentId,
                  questionCount: missingDelta,
                  traversalOrder,
                  appendToSessionId: currentSession.id,
                  selectedFormats,
                  professorStyle,
                });
                if (!topRes || topRes.questions.length === 0) break;

                currentSession = topRes.session;
                currentTrack = topRes.track;
                currentCoverage = topRes.coverage ?? currentCoverage;
                badgeUnlockedNow = Boolean(badgeUnlockedNow || topRes.badgeUnlockedNow);
                pendingMissedCount = topRes.pendingMissedCount;
                if (Array.isArray(topRes.session?.questions) && topRes.session.questions.length > currentQuestions.length) {
                  currentQuestions = [...topRes.session.questions];
                } else {
                  const existingIds = new Set(currentQuestions.map((q) => q.id));
                  const freshDelta = topRes.questions.filter((q) => !existingIds.has(q.id));
                  if (freshDelta.length === 0) break;
                  currentQuestions = [...currentQuestions, ...freshDelta];
                }
              }

              if (currentQuestions.length > questionCount) {
                currentQuestions = currentQuestions.slice(0, questionCount);
              }
              currentSession = {
                ...currentSession,
                questions: currentQuestions,
                total_questions: currentQuestions.length,
              };
            }

            const enrichedCourse: CourseSourceItem = {
              ...course,
              courseHash: segInfo.courseHash,
              chapters: segInfo.chapters,
            };

            const series = mapTrackSessionToQuizSeries({
              session: currentSession,
              course: enrichedCourse,
              track: currentTrack,
              folderName,
              coverageBeforePct,
              coverageAfterPct:
                currentCoverage?.coveragePct ?? Number(currentTrack.active_coverage_pct || 0),
              badgeUnlockedNow,
              pendingMissedCount,
            });

            // Mise à jour optimiste IMMÉDIATE de la jauge (zéro attente, zéro remise à zéro)
            upsertOptimisticTrackState(segInfo.courseHash, currentTrack, currentSession);
            depsRef.current.setSeriesList((prev) => [
              series,
              ...prev.filter((s) => s.id !== series.id),
            ]);
            depsRef.current.openSeriesInPassation(series, false);
            void refreshCourseOverview(segInfo.courseHash);

            const deliveredCount = series.questions.length;
            const isShortfall = !missedOnlyMode && deliveredCount < questionCount;

            generationTracker.completeJob(jobId, {
              title: series.displayTitle,
              stepLabel: badgeUnlockedNow
                ? `Couverture C${currentTrack.active_cycle_number} complète (100 %) !`
                : isShortfall
                ? `${deliveredCount}/${questionCount} QCM prêts (crédités au réel)`
                : `${deliveredCount} QCM prêts`,
              readyCount: deliveredCount,
              targetCount: deliveredCount,
              targetRoute: "/qcm",
              targetState: { openSeriesId: series.id },
            });

            if (isShortfall) {
              notify.info(
                `${deliveredCount}/${questionCount} QCM validés sur cette partie — seuls les QCM livrés ont été décomptés.`
              );
            } else {
              notify.success(
                badgeUnlockedNow
                  ? `Couverture C${currentTrack.active_cycle_number} atteinte à 100 % !`
                  : `${deliveredCount} QCM prêts — ${series.displayTitle}`
              );
            }
            return series;
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Erreur lors de la génération.";
            generationTracker.failJob(jobId, msg);
            notify.error(msg);
            return null;
          }
        }
      );
    },
    [enqueueOrbJob, ensureCourseSegmented, refreshCourseOverview, upsertOptimisticTrackState]
  );

  /**
   * Boucle "+5 QCM" / "+10 QCM" avec support natif d'un 2e orb en file d'attente :
   * L'étudiant peut cliquer "+10" puis "+5" immédiatement -> 2 orbs distincts s'affichent
   * et s'exécutent l'un après l'autre sur la même série sans jamais créer de doublons.
   */
  const appendToTrackSession = useCallback(
    async (params: AppendTrackSessionParams): Promise<number> => {
      const { series, course, count, selectedFormats, professorStyle } = params;
      if (!series.segmentId || !series.trackSessionId) return 0;

      if (activeJobsRef.current.length >= MAX_CONCURRENT_ORBS) {
        notify.info("2 générations sont déjà en cours. Patientez quelques secondes.");
        return 0;
      }

      const triggerKey = params.triggerKey || `append:${series.id}:${count}`;
      const jobId = `qcm-append-${series.id}-${count}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const willQueue = activeJobsRef.current.some((j) => j.scopeKey === `series:${series.id}`);

      generationTracker.startJob({
        id: jobId,
        kind: "qcm",
        title: `+${count} QCM · ${series.displayTitle}`,
        stepLabel: willQueue
          ? "En file (attend le lot précédent pour éviter tout doublon)…"
          : `Ajout de +${count} QCM inédits…`,
        pct: willQueue ? 8 : 22,
        readyCount: 0,
        targetCount: count,
        etaSeconds: willQueue ? 14 : 8,
        targetRoute: "/qcm",
        targetState: { openSeriesId: series.id },
      });

      const addedCount = await enqueueOrbJob(
        { jobId, triggerKey, scopeKey: `series:${series.id}` },
        async () => {
          try {
            let totalUniqueAdded = 0;
            let latestTrack = null as GenerateTrackSessionV3Result["track"] | null;
            let latestSession = null as GenerateTrackSessionV3Result["session"] | null;
            let badgeUnlockedNow = false;
            let finalDisplayTitle = series.displayTitle;

            for (let topUpAttempt = 0; topUpAttempt < 3 && totalUniqueAdded < count; topUpAttempt++) {
              const neededNow = count - totalUniqueAdded;
              generationTracker.updateJob(jobId, {
                pct: topUpAttempt === 0 ? 36 : Math.min(90, 62 + topUpAttempt * 14),
                stepLabel:
                  topUpAttempt === 0
                    ? `Rédaction de +${count} QCM inédits…`
                    : `Complétion (+${totalUniqueAdded}/${count} QCM prêts)…`,
                readyCount: totalUniqueAdded,
                targetCount: count,
              });

              const res = await generateTrackSessionV3({
                mode: "entrainement",
                segmentId: series.segmentId!,
                questionCount: neededNow,
                traversalOrder: series.traversalOrder || "progressive",
                appendToSessionId: series.trackSessionId,
                selectedFormats,
                professorStyle,
              });

              if (!res || res.questions.length === 0) {
                if (totalUniqueAdded === 0) {
                  generationTracker.failJob(jobId, "Aucun nouveau QCM validé.");
                  notify.error("Impossible d'ajouter ces QCM pour l'instant.");
                  return 0;
                }
                break;
              }

              latestTrack = res.track;
              latestSession = res.session;
              badgeUnlockedNow = Boolean(badgeUnlockedNow || res.badgeUnlockedNow);

              // Fusion atomique dans setSeriesList : préserve toujours les réponses concurrentes de l'utilisateur (s.userAnswers)
              const resolvedSourceKind =
                res.track?.source_kind ||
                course.chapters?.[series.trainingChapterIndex ?? 0]?.sourceRange?.kind ||
                course.documentUnits?.[0]?.kind ||
                "section";

              let addedThisPass = 0;
              depsRef.current.setSeriesList((prev) =>
                prev.map((s) => {
                  if (s.id !== series.id) return s;
                  const mapped = mapServerQuestionsPreservingIds(
                    res.questions,
                    s.questions.length,
                    course.cleanRootName || course.title,
                    s.trainingChapterIndex,
                    course.domainProfile?.adapterId,
                    resolvedSourceKind
                  );
                  const existingIds = new Set(s.questions.map((q) => q.id));
                  const uniqueNew = mapped.filter((q) => !existingIds.has(q.id)).slice(0, neededNow);
                  addedThisPass = uniqueNew.length;
                  finalDisplayTitle = s.displayTitle;
                  if (uniqueNew.length === 0) return s;

                  const mergedQuestions = [...s.questions, ...uniqueNew].map((q, idx) => ({
                    ...q,
                    index: idx + 1,
                  }));

                  return {
                    ...s,
                    questions: mergedQuestions,
                    archetypes: Array.from(new Set(mergedQuestions.map((q) => q.archetype))),
                    coverageAfterPct:
                      res.coverage?.coveragePct ?? Number(res.track.active_coverage_pct || 0),
                    badgeUnlockedNow: Boolean(s.badgeUnlockedNow || res.badgeUnlockedNow),
                    pendingMissedCount: res.pendingMissedCount,
                  };
                })
              );

              if (addedThisPass === 0) break;
              totalUniqueAdded += addedThisPass;
              const appendServerReportedShortfall =
                typeof res.deliveredCount === "number"
                  ? res.deliveredCount < neededNow
                  : typeof res.requestedCount === "number"
                  ? res.questions.length < res.requestedCount
                  : false;
              if (!appendServerReportedShortfall) break;
            }

            if (totalUniqueAdded === 0 || !latestTrack || !latestSession) {
              generationTracker.dismissJob(jobId);
              return 0;
            }

            const cHash = series.courseHash || course.courseHash || latestTrack.course_hash;
            upsertOptimisticTrackState(cHash, latestTrack, latestSession);
            void refreshCourseOverview(cHash);

            generationTracker.completeJob(jobId, {
              title: finalDisplayTitle,
              stepLabel:
                totalUniqueAdded < count
                  ? `+${totalUniqueAdded}/${count} QCM ajoutés`
                  : `+${totalUniqueAdded} QCM inédits ajoutés`,
              readyCount: totalUniqueAdded,
              targetCount: totalUniqueAdded,
              targetRoute: "/qcm",
              targetState: { openSeriesId: series.id },
            });
            notify.success(
              badgeUnlockedNow
                ? `+${totalUniqueAdded} QCM ajoutés — Couverture 100 % complète !`
                : `+${totalUniqueAdded} QCM inédits ajoutés.`
            );
            return totalUniqueAdded;
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Erreur lors de l'ajout de QCM.";
            generationTracker.failJob(jobId, msg);
            notify.error(msg);
            return 0;
          }
        }
      );

      return addedCount ?? 0;
    },
    [enqueueOrbJob, refreshCourseOverview, upsertOptimisticTrackState]
  );

  const startNextCoverageCycle = useCallback(
    async (params: {
      course: CourseSourceItem;
      chapterIndex: number;
      traversalOrder: TraversalOrder;
      launchFirstSessionCount?: number;
      folderName?: string;
      triggerKey?: string;
    }): Promise<QuizSeriesSession | null> => {
      const segHint =
        params.course.chapters?.[params.chapterIndex]?.segmentId ||
        `${params.course.id}_ch_${params.chapterIndex}`;
      const effectiveTriggerKey = params.triggerKey || `part:${segHint}`;

      // Verrou anti-double-clic : empêche de sauter un cycle (C1 -> C3) pendant l'appel réseau
      if (cycleInFlightRef.current.has(segHint)) {
        return null;
      }
      cycleInFlightRef.current.add(segHint);

      const cycleJobId = `qcm-cycle-${segHint}-${Date.now()}`;
      const cycleEntry: ActiveTrackJob = {
        jobId: cycleJobId,
        triggerKey: effectiveTriggerKey,
        scopeKey: `cycle:${segHint}`,
        status: "running",
      };
      activeJobsRef.current = [...activeJobsRef.current, cycleEntry];
      setActiveJobs(activeJobsRef.current);

      let segInfo: {
        courseHash: string;
        segmentId: string;
        chapters: CourseChapterBlock[];
      } | null = null;
      let cycleOk = false;

      try {
        segInfo = await ensureCourseSegmented(params.course, params.chapterIndex);
        if (!segInfo) {
          notify.error("Partie introuvable pour démarrer une nouvelle couverture.");
          return null;
        }

        const cycleRes = await startNextCoverageCycleV3({
          segmentId: segInfo.segmentId,
          traversalOrder: params.traversalOrder,
        });
        if (!cycleRes) {
          notify.error("Impossible d'initialiser la nouvelle couverture.");
          return null;
        }

        cycleOk = true;
        upsertOptimisticTrackState(segInfo.courseHash, cycleRes.track);
        void refreshCourseOverview(segInfo.courseHash);
        notify.success(`Couverture C${cycleRes.track.active_cycle_number} initialisée.`);
      } finally {
        cycleInFlightRef.current.delete(segHint);
        activeJobsRef.current = activeJobsRef.current.filter((j) => j.jobId !== cycleJobId);
        setActiveJobs(activeJobsRef.current);
      }

      if (cycleOk && segInfo && params.launchFirstSessionCount && params.launchFirstSessionCount > 0) {
        return await launchTrackSession({
          course: { ...params.course, courseHash: segInfo.courseHash, chapters: segInfo.chapters },
          chapterIndex: params.chapterIndex,
          questionCount: params.launchFirstSessionCount,
          traversalOrder: params.traversalOrder,
          folderName: params.folderName,
          triggerKey: effectiveTriggerKey,
        });
      }
      return null;
    },
    [ensureCourseSegmented, launchTrackSession, refreshCourseOverview, upsertOptimisticTrackState]
  );

  const openHistoricalSession = useCallback(
    async (params: {
      sessionId: string;
      course: CourseSourceItem;
      folderName?: string;
      replayFresh?: boolean;
    }): Promise<QuizSeriesSession | null> => {
      const res = await manageTrackSessionV3({
        op: params.replayFresh ? "replay" : "get",
        sessionId: params.sessionId,
      });
      if (!res?.session) {
        notify.error("Impossible de charger cette session depuis l'historique.");
        return null;
      }

      const overview = params.course.courseHash
        ? overviewsRef.current[params.course.courseHash]
        : null;
      const track =
        overview?.tracks.find((t) => t.segment_id === res.session!.segment_id) || null;

      const series = mapTrackSessionToQuizSeries({
        session: res.session,
        course: params.course,
        track,
        folderName: params.folderName,
      });

      depsRef.current.setSeriesList((prev) => [series, ...prev.filter((s) => s.id !== series.id)]);
      depsRef.current.openSeriesInPassation(series, false);
      if (params.replayFresh) {
        void refreshCourseOverview(res.session.course_hash);
        notify.info(`Session « ${series.displayTitle} » réinitialisée.`);
      }
      return series;
    },
    [refreshCourseOverview]
  );

  const renameHistoricalSession = useCallback(
    async (sessionId: string, courseHash: string, newTitle: string): Promise<boolean> => {
      const clean = newTitle.trim();
      if (clean.length < 2) return false;

      const res = await manageTrackSessionV3({
        op: "rename",
        sessionId,
        customTitle: clean,
      });
      if (!res?.ok) {
        notify.error("Impossible de renommer cette session.");
        return false;
      }

      setOverviewsByHash((prev) => {
        const curr = prev[courseHash];
        if (!curr) return prev;
        const next = {
          ...prev,
          [courseHash]: {
            ...curr,
            sessions: curr.sessions.map((s) =>
              s.id === sessionId ? { ...s, custom_title: clean } : s
            ),
          },
        };
        overviewsRef.current = next;
        return next;
      });

      depsRef.current.setSeriesList((prev) =>
        prev.map((s) =>
          s.id === sessionId || s.trackSessionId === sessionId ? { ...s, displayTitle: clean } : s
        )
      );
      notify.success("Nom de session mis à jour.");
      return true;
    },
    []
  );

  const deleteHistoricalSession = useCallback(
    async (sessionId: string, courseHash: string): Promise<boolean> => {
      const res = await manageTrackSessionV3({
        op: "delete",
        sessionId,
      });
      if (!res?.ok) {
        notify.error("Impossible de supprimer cette session.");
        return false;
      }

      setOverviewsByHash((prev) => {
        const curr = prev[courseHash];
        if (!curr) return prev;
        const next = {
          ...prev,
          [courseHash]: {
            ...curr,
            sessions: curr.sessions.filter((s) => s.id !== sessionId),
          },
        };
        overviewsRef.current = next;
        return next;
      });

      depsRef.current.setSeriesList((prev) =>
        prev.filter((s) => s.id !== sessionId && s.trackSessionId !== sessionId)
      );
      notify.warning("Session retirée de l'historique.");
      return true;
    },
    []
  );

  const completeTrackSession = useCallback(
    async (
      series: QuizSeriesSession,
      finalAnswers: Record<string, UserQuestionAnswerState>
    ): Promise<{ scoreOutOf20: number; pendingMissedCount: number } | null> => {
      if (!series.trackSessionId) return null;
      const res = await manageTrackSessionV3({
        op: "complete",
        sessionId: series.trackSessionId,
        userAnswers: finalAnswers,
      });
      if (!res?.ok) return null;

      const pendingMissedCount = Number(res.pendingMissedCount ?? 0);
      depsRef.current.setSeriesList((prev) =>
        prev.map((s) => (s.id === series.id ? { ...s, pendingMissedCount } : s))
      );
      if (series.courseHash) {
        void refreshCourseOverview(series.courseHash);
      }
      return {
        scoreOutOf20: Number(res.scoreOutOf20 ?? 0),
        pendingMissedCount,
      };
    },
    [refreshCourseOverview]
  );

  return {
    overviewsByHash,
    loadingCourseHashes,
    activeJobs,
    isTrackBusy: activeJobs.length > 0,
    isQueueAtCapacity,
    isTriggerSpinning,
    isTriggerDisabled,
    hydrateAllTrackOverviews,
    loadTrackOverview,
    refreshCourseOverview,
    launchTrackSession,
    appendToTrackSession,
    startNextCoverageCycle,
    openHistoricalSession,
    renameHistoricalSession,
    deleteHistoricalSession,
    completeTrackSession,
  };
}
