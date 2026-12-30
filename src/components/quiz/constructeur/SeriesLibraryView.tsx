import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { CourseChapterBlock, CourseSourceItem, QuizSeriesSession } from "@/types/quiz";
import type { CourseTrackOverview, TraversalOrder } from "@/types/qcmTrack";
import type { EditorSummaryItem } from "@/components/synthesis/EditorView";
import { buildPartTrackViewModels } from "@/hooks/useQcmTrackStore";
import { PartTrackRow } from "./PartTrackRow";
import {
  buildPartMemoPoints,
  computeSeriesStats,
  extractPartExcerptFromSummary,
  formatSeriesDate,
  matchSummaryForLesson,
  normalizeFolderKey,
  normalizeLessonKey,
  resolveSeriesFolderName,
} from "@/lib/qcmConstructeurHelpers";
import {
  sanitizeChapterTitleDisplay,
  segmentCourseIntoChapters,
} from "@/lib/qcmPedagogyEngine";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ExpandableSearch } from "@/components/ui/ExpandableSearch";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  GraduationCap,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
  X,
} from "lucide-react";

type LibraryScope = "all" | "entrainement" | "concours" | "revisions";

interface SeriesLibraryViewProps {
  seriesList: QuizSeriesSession[];
  libraryCourses: CourseSourceItem[];
  summaries: EditorSummaryItem[];
  customFolders: string[];
  activeSeriesId: string;
  exportingPdfId: string | null;
  isGenerating: boolean;
  isTriggerSpinning?: (triggerKey: string) => boolean;
  isTriggerDisabled?: (triggerKey: string, allowSecondOrb?: boolean) => boolean;
  onOpenSeries: (series: QuizSeriesSession, asExamMode: boolean) => void;
  onResetSeries: (seriesId: string) => void;
  onExportPdf: (series: QuizSeriesSession) => void;
  onDeleteSeries: (seriesId: string) => void;
  onDeleteMultipleSeries: (seriesIds: string[], label?: string) => void;
  onCreateFolder: (folderName: string) => void;
  onRenameFolder: (oldName: string, newName: string, seriesIds: string[]) => void;
  onDeleteFolder: (folderName: string, seriesIds: string[]) => void;
  onMoveSeriesToFolder: (seriesIds: string[], targetFolder: string) => void;
  onGenerateLessonChapter: (
    course: CourseSourceItem,
    chapterIndex: number,
    folderName?: string
  ) => void;
  onOpenSummary: (summaryId: string) => void;
  onCreateSummary: (courseId?: string) => void;
  onCreateNew: (preferredFolder?: string) => void;
  /** Props optionnels Track QCM v3 (Multi-Couvertures C1..CN + Historique coulissant) */
  trackOverviewsByHash?: Record<string, CourseTrackOverview>;
  onLoadCourseTrackOverview?: (courseHash: string) => void;
  onGenerateTrackSession?: (params: {
    course: CourseSourceItem;
    chapterIndex: number;
    questionCount: number;
    traversalOrder: TraversalOrder;
    folderName?: string;
    injectMissedCount?: number;
    missedOnlyMode?: boolean;
    triggerKey?: string;
  }) => void;
  onStartNextCoverageCycle?: (params: {
    course: CourseSourceItem;
    chapterIndex: number;
    traversalOrder: TraversalOrder;
    questionCount: number;
    folderName?: string;
    triggerKey?: string;
  }) => void;
  onOpenTrackSession?: (params: {
    sessionId: string;
    course: CourseSourceItem;
    folderName?: string;
    replayFresh: boolean;
  }) => void;
  onRenameTrackSession?: (
    sessionId: string,
    courseHash: string,
    nextTitle: string
  ) => Promise<boolean>;
  onDeleteTrackSession?: (sessionId: string, courseHash: string) => Promise<boolean>;
}

interface LessonPartSlot {
  key: string;
  partIndex: number;
  title: string;
  wordCount?: number;
  series: QuizSeriesSession | null;
  extraSeries: QuizSeriesSession[];
}

interface TrainingLessonGroup {
  lessonKey: string;
  lessonTitle: string;
  subject?: string;
  folderName: string;
  sourceCourse: CourseSourceItem | null;
  linkedSummary: EditorSummaryItem | null;
  seriesIds: string[];
  parts: LessonPartSlot[];
  startedPartsCount: number;
  completedPartsCount: number;
  totalPartsCount: number;
  totalQuestions: number;
  answeredQuestions: number;
  exactQuestions: number;
  partialQuestions: number;
  wrongQuestions: number;
  scoreOutOf20: number;
  accuracy: number;
  hasActiveSeries: boolean;
  latestTimestampIndex: number;
}

interface FolderSummaryBucket {
  folderKey: string;
  folderName: string;
  seriesItems: QuizSeriesSession[];
  seriesIds: string[];
  lessonCount: number;
  trainingCount: number;
  concoursCount: number;
  revisionsCount: number;
  totalQuestions: number;
  answeredQuestions: number;
  exactQuestions: number;
  partialQuestions: number;
  wrongQuestions: number;
  toReviewCount: number;
  scoreOutOf20: number;
  accuracy: number;
  latestIndex: number;
}

function isConcoursOrExamSeries(s: QuizSeriesSession): boolean {
  return Boolean(s.isFacultyExamPreset || s.isCompetitionLevel);
}

function isTargetedReviewOrManualSeries(s: QuizSeriesSession): boolean {
  if (s.isFsrsReviewSession) return true;
  if (s.courseRootTitle === "Révisions ciblées du jour") return true;
  if (/^(?:Révisions du jour|À reprendre|Erreurs à reprendre)/i.test(s.displayTitle)) return true;
  return false;
}

function isTrainingLessonSeries(s: QuizSeriesSession): boolean {
  return !isConcoursOrExamSeries(s) && !isTargetedReviewOrManualSeries(s);
}

export const SeriesLibraryView: React.FC<SeriesLibraryViewProps> = ({
  seriesList,
  libraryCourses,
  summaries,
  customFolders,
  activeSeriesId,
  exportingPdfId,
  isGenerating,
  isTriggerSpinning,
  isTriggerDisabled,
  onOpenSeries,
  onResetSeries,
  onExportPdf,
  onDeleteSeries,
  onDeleteMultipleSeries,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveSeriesToFolder,
  onGenerateLessonChapter,
  onOpenSummary,
  onCreateSummary,
  onCreateNew,
  trackOverviewsByHash,
  onLoadCourseTrackOverview,
  onGenerateTrackSession,
  onStartNextCoverageCycle,
  onOpenTrackSession,
  onRenameTrackSession,
  onDeleteTrackSession,
}) => {
  const prefersReducedMotion = useReducedMotion();

  // Navigation 2 niveaux : null = vue des Dossiers UE ; string = nom du dossier ouvert
  const [openFolderKey, setOpenFolderKey] = useState<string | null>(null);
  const [folderSearch, setFolderSearch] = useState("");
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<LibraryScope>("all");
  const [expandedLessons, setExpandedLessons] = useState<Record<string, boolean>>({});
  const [openPartFicheKey, setOpenPartFicheKey] = useState<string | null>(null);

  // Création / Renommage / Suppression sécurisée de dossiers + Sélection multiple
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderDraft, setNewFolderDraft] = useState("");
  const [renamingFolder, setRenamingFolder] = useState<{
    name: string;
    seriesIds: string[];
  } | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [deletingFolder, setDeletingFolder] = useState<FolderSummaryBucket | null>(null);
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedBulkIds, setSelectedBulkIds] = useState<Set<string>>(new Set());

  const courseById = useMemo(() => {
    const map = new Map<string, CourseSourceItem>();
    for (const c of libraryCourses) map.set(c.id, c);
    return map;
  }, [libraryCourses]);

  const courseByLessonKey = useMemo(() => {
    const map = new Map<string, CourseSourceItem>();
    for (const c of libraryCourses) {
      const k = normalizeLessonKey(c.cleanRootName || c.title);
      if (k && !map.has(k)) map.set(k, c);
    }
    return map;
  }, [libraryCourses]);

  const resolveCourseForSeries = useMemo(() => {
    return (s: QuizSeriesSession): CourseSourceItem | null => {
      if (s.trainingSourceCourseId && courseById.has(s.trainingSourceCourseId)) {
        return courseById.get(s.trainingSourceCourseId) || null;
      }
      const key = normalizeLessonKey(s.courseRootTitle || s.displayTitle);
      return key ? courseByLessonKey.get(key) || null : null;
    };
  }, [courseById, courseByLessonKey]);

  // 1. Agrégation de tous les Dossiers (UE / Matières) avec rapport statistique complet
  const folderBuckets = useMemo<FolderSummaryBucket[]>(() => {
    const map = new Map<string, FolderSummaryBucket>();

    const ensureBucket = (rawName: string, idx: number): FolderSummaryBucket => {
      const cleanName = rawName.trim() || "Médecine";
      const key = normalizeFolderKey(cleanName);
      const existing = map.get(key);
      if (existing) return existing;
      const created: FolderSummaryBucket = {
        folderKey: key,
        folderName: cleanName,
        seriesItems: [],
        seriesIds: [],
        lessonCount: 0,
        trainingCount: 0,
        concoursCount: 0,
        revisionsCount: 0,
        totalQuestions: 0,
        answeredQuestions: 0,
        exactQuestions: 0,
        partialQuestions: 0,
        wrongQuestions: 0,
        toReviewCount: 0,
        scoreOutOf20: 0,
        accuracy: 0,
        latestIndex: idx,
      };
      map.set(key, created);
      return created;
    };

    // Dossiers personnalisés existants (même s'ils sont encore vides)
    customFolders.forEach((f, idx) => {
      ensureBucket(f, 10_000 + idx);
    });

    // Dossiers dérivés des séries
    const lessonKeysByFolder = new Map<string, Set<string>>();
    const pointsByFolder = new Map<string, number>();

    seriesList.forEach((s, idx) => {
      const matchedCourse = resolveCourseForSeries(s);
      const fName = resolveSeriesFolderName(s, matchedCourse?.subject);
      const bucket = ensureBucket(fName, idx);
      bucket.latestIndex = Math.min(bucket.latestIndex, idx);
      bucket.seriesItems.push(s);
      bucket.seriesIds.push(s.id);

      if (isConcoursOrExamSeries(s)) bucket.concoursCount++;
      else if (isTargetedReviewOrManualSeries(s)) bucket.revisionsCount++;
      else bucket.trainingCount++;

      const lKey = normalizeLessonKey(s.courseRootTitle || s.displayTitle) || s.id;
      if (!lessonKeysByFolder.has(bucket.folderKey)) {
        lessonKeysByFolder.set(bucket.folderKey, new Set());
      }
      lessonKeysByFolder.get(bucket.folderKey)!.add(lKey);

      const st = computeSeriesStats(s);
      bucket.totalQuestions += st.total;
      bucket.answeredQuestions += st.answered;
      bucket.exactQuestions += st.exact;
      bucket.partialQuestions += st.partial;
      bucket.wrongQuestions += st.wrong;
      bucket.toReviewCount += st.wrong + st.unanswered;
      pointsByFolder.set(
        bucket.folderKey,
        (pointsByFolder.get(bucket.folderKey) || 0) + st.pointsSum
      );
    });

    const list = Array.from(map.values()).map((b) => {
      const pts = pointsByFolder.get(b.folderKey) || 0;
      const lessons = lessonKeysByFolder.get(b.folderKey)?.size || 0;
      return {
        ...b,
        lessonCount: lessons,
        accuracy: b.answeredQuestions > 0 ? Math.round((pts / b.answeredQuestions) * 100) : 0,
        scoreOutOf20:
          b.totalQuestions > 0 ? Number(((pts / b.totalQuestions) * 20).toFixed(1)) : 0,
      };
    });

    return list.sort((a, b) => a.latestIndex - b.latestIndex);
  }, [seriesList, customFolders, resolveCourseForSeries]);

  const allFolderNames = useMemo(
    () => folderBuckets.map((b) => b.folderName),
    [folderBuckets]
  );

  const activeFolder = useMemo(
    () => (openFolderKey ? folderBuckets.find((b) => b.folderKey === openFolderKey) || null : null),
    [folderBuckets, openFolderKey]
  );

  // Séries appartenant au dossier actuellement ouvert
  const scopedSeriesList = useMemo(
    () => (activeFolder ? activeFolder.seriesItems : []),
    [activeFolder]
  );

  // 2. Regroupement des séries d'Entraînement DANS le dossier ouvert par Leçon -> Parties
  const trainingLessonGroups = useMemo<TrainingLessonGroup[]>(() => {
    const map = new Map<
      string,
      {
        lessonTitle: string;
        folderName: string;
        sourceCourse: CourseSourceItem | null;
        seriesItems: QuizSeriesSession[];
        latestIdx: number;
      }
    >();

    scopedSeriesList.forEach((s, idx) => {
      if (!isTrainingLessonSeries(s)) return;
      const key = normalizeLessonKey(s.courseRootTitle || s.displayTitle) || s.id;
      const matchedCourse = resolveCourseForSeries(s);
      const folderName = resolveSeriesFolderName(s, matchedCourse?.subject);

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          lessonTitle: matchedCourse?.cleanRootName || s.courseRootTitle || s.displayTitle,
          folderName,
          sourceCourse: matchedCourse,
          seriesItems: [s],
          latestIdx: idx,
        });
      } else {
        existing.seriesItems.push(s);
        if (!existing.sourceCourse && matchedCourse) {
          existing.sourceCourse = matchedCourse;
        }
      }
    });

    const groups: TrainingLessonGroup[] = [];

    for (const [lessonKey, entry] of map.entries()) {
      const courseChapters: CourseChapterBlock[] = entry.sourceCourse
        ? segmentCourseIntoChapters(entry.sourceCourse.title, entry.sourceCourse.content)
        : [];

      const byChapterIdx = new Map<number, QuizSeriesSession[]>();
      const unindexedSeries: QuizSeriesSession[] = [];

      for (const s of entry.seriesItems) {
        if (typeof s.trainingChapterIndex === "number" && s.trainingChapterIndex >= 0) {
          const list = byChapterIdx.get(s.trainingChapterIndex) || [];
          list.push(s);
          byChapterIdx.set(s.trainingChapterIndex, list);
        } else {
          unindexedSeries.push(s);
        }
      }

      const maxKnownChapterIndex = Math.max(
        courseChapters.length - 1,
        ...Array.from(byChapterIdx.keys()),
        ...entry.seriesItems.map((s) =>
          typeof s.trainingTotalChapters === "number" ? s.trainingTotalChapters - 1 : -1
        )
      );

      const parts: LessonPartSlot[] = [];

      if (maxKnownChapterIndex >= 0) {
        for (let ci = 0; ci <= maxKnownChapterIndex; ci++) {
          const chap = courseChapters[ci];
          const matchedSeriesList = byChapterIdx.get(ci) || [];
          const primarySeries = matchedSeriesList[0] || null;
          const rawPartTitle =
            chap?.title ||
            primarySeries?.chapterTitle ||
            (primarySeries
              ? primarySeries.displayTitle.replace(
                  /^(?:Partie|Chap\.?)\s*\d+(?:\/\d+)?\s*[—·:-]\s*/i,
                  ""
                )
              : `Partie ${ci + 1}`);

          parts.push({
            key: `${lessonKey}::part_${ci}`,
            partIndex: ci,
            title: sanitizeChapterTitleDisplay(rawPartTitle),
            wordCount: chap?.wordCount,
            series: primarySeries,
            extraSeries: matchedSeriesList.slice(1),
          });
        }
      }

      unindexedSeries.forEach((s, uIdx) => {
        const cleanTitle = sanitizeChapterTitleDisplay(
          s.chapterTitle ||
            (s.displayTitle !== entry.lessonTitle ? s.displayTitle : `Entraînement ${uIdx + 1}`)
        );
        parts.push({
          key: `${lessonKey}::free_${s.id}`,
          partIndex: parts.length,
          title: cleanTitle,
          series: s,
          extraSeries: [],
        });
      });

      let totalQ = 0;
      let answeredQ = 0;
      let exactQ = 0;
      let partialQ = 0;
      let wrongQ = 0;
      let pointsSum = 0;
      let hasActive = false;

      for (const s of entry.seriesItems) {
        if (s.id === activeSeriesId) hasActive = true;
        const st = computeSeriesStats(s);
        totalQ += st.total;
        answeredQ += st.answered;
        exactQ += st.exact;
        partialQ += st.partial;
        wrongQ += st.wrong;
        pointsSum += st.pointsSum;
      }

      const startedPartsCount = parts.filter((p) => p.series !== null).length;
      const completedPartsCount = parts.filter((p) => {
        if (!p.series) return false;
        const st = computeSeriesStats(p.series);
        return st.total > 0 && st.answered >= st.total;
      }).length;
      const totalPartsCount = Math.max(parts.length, startedPartsCount, 1);
      const accuracy = answeredQ > 0 ? Math.round((pointsSum / answeredQ) * 100) : 0;
      const scoreOutOf20 = totalQ > 0 ? Number(((pointsSum / totalQ) * 20).toFixed(1)) : 0;
      const linkedSummary = matchSummaryForLesson(summaries, entry.lessonTitle);

      groups.push({
        lessonKey,
        lessonTitle: entry.lessonTitle,
        subject: entry.sourceCourse?.subject,
        folderName: entry.folderName,
        sourceCourse: entry.sourceCourse,
        linkedSummary,
        seriesIds: entry.seriesItems.map((s) => s.id),
        parts,
        startedPartsCount,
        completedPartsCount,
        totalPartsCount,
        totalQuestions: totalQ,
        answeredQuestions: answeredQ,
        exactQuestions: exactQ,
        partialQuestions: partialQ,
        wrongQuestions: wrongQ,
        scoreOutOf20,
        accuracy,
        hasActiveSeries: hasActive,
        latestTimestampIndex: entry.latestIdx,
      });
    }

    return groups.sort((a, b) => a.latestTimestampIndex - b.latestTimestampIndex);
  }, [scopedSeriesList, activeSeriesId, resolveCourseForSeries, summaries]);

  const concoursSeries = useMemo(
    () =>
      scopedSeriesList
        .filter(isConcoursOrExamSeries)
        .map((series) => ({ series, stats: computeSeriesStats(series) })),
    [scopedSeriesList]
  );

  const revisionSeries = useMemo(
    () =>
      scopedSeriesList
        .filter(isTargetedReviewOrManualSeries)
        .map((series) => ({ series, stats: computeSeriesStats(series) })),
    [scopedSeriesList]
  );

  const q = search.trim().toLowerCase();

  const filteredTrainingGroups = useMemo(() => {
    if (scope !== "all" && scope !== "entrainement") return [];
    if (!q) return trainingLessonGroups;
    return trainingLessonGroups.filter(
      (g) =>
        g.lessonTitle.toLowerCase().includes(q) ||
        (g.subject || "").toLowerCase().includes(q) ||
        g.parts.some((p) => p.title.toLowerCase().includes(q))
    );
  }, [trainingLessonGroups, scope, q]);

  const filteredConcours = useMemo(() => {
    if (scope !== "all" && scope !== "concours") return [];
    if (!q) return concoursSeries;
    return concoursSeries.filter(
      ({ series }) =>
        series.courseRootTitle.toLowerCase().includes(q) ||
        series.displayTitle.toLowerCase().includes(q)
    );
  }, [concoursSeries, scope, q]);

  const filteredRevisions = useMemo(() => {
    if (scope !== "all" && scope !== "revisions") return [];
    if (!q) return revisionSeries;
    return revisionSeries.filter(
      ({ series }) =>
        series.courseRootTitle.toLowerCase().includes(q) ||
        series.displayTitle.toLowerCase().includes(q)
    );
  }, [revisionSeries, scope, q]);

  const toggleLesson = (key: string, currentExpanded: boolean) => {
    setExpandedLessons((prev) => ({ ...prev, [key]: !currentExpanded }));
  };

  const requestedTrackHashesRef = useRef<Set<string>>(new Set());

  // Hydrate gratuitement (0 crédit) les Tracks v3 des leçons dépliées (dédupliqué par hash)
  useEffect(() => {
    if (!onLoadCourseTrackOverview) return;
    for (const group of filteredTrainingGroups) {
      const isExpanded = Boolean(
        expandedLessons[group.lessonKey] ?? filteredTrainingGroups.length === 1
      );
      const hash = group.sourceCourse?.courseHash;
      if (
        isExpanded &&
        hash &&
        !trackOverviewsByHash?.[hash] &&
        !requestedTrackHashesRef.current.has(hash)
      ) {
        requestedTrackHashesRef.current.add(hash);
        onLoadCourseTrackOverview(hash);
      }
    }
  }, [filteredTrainingGroups, expandedLessons, onLoadCourseTrackOverview, trackOverviewsByHash]);

  const toggleBulkIds = (ids: string[]) => {
    setSelectedBulkIds((prev) => {
      const next = new Set(prev);
      const allSelected = ids.every((id) => next.has(id));
      if (allSelected) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleConfirmCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderDraft.trim();
    if (clean.length < 2) return;
    onCreateFolder(clean);
    setNewFolderDraft("");
    setCreatingFolder(false);
  };

  const handleConfirmRenameFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingFolder) return;
    const clean = renameDraft.trim();
    if (clean.length < 2) return;
    const oldKey = normalizeFolderKey(renamingFolder.name);
    onRenameFolder(renamingFolder.name, clean, renamingFolder.seriesIds);
    if (openFolderKey === oldKey) {
      setOpenFolderKey(normalizeFolderKey(clean));
    }
    setRenamingFolder(null);
    setRenameDraft("");
  };

  const renderSeriesActionsMenu = (series: QuizSeriesSession) => {
    const isPdfLoading = exportingPdfId === series.id;
    const currentFolder = resolveSeriesFolderName(
      series,
      resolveCourseForSeries(series)?.subject
    );
    const otherFolders = allFolderNames.filter(
      (f) => normalizeFolderKey(f) !== normalizeFolderKey(currentFolder)
    );

    return (
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Actions pour ${series.displayTitle}`}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isPdfLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            onSelect={() => onOpenSeries(series, true)}
            className="cursor-pointer gap-2"
          >
            <Timer className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span>Passer en mode Examen</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => onResetSeries(series.id)}
            className="cursor-pointer gap-2"
          >
            <RotateCcw className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span>Refaire à zéro</span>
          </DropdownMenuItem>

          {otherFolders.length > 0 && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="cursor-pointer gap-2">
                <FolderInput className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Déplacer vers un dossier</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-48">
                {otherFolders.map((targetName) => (
                  <DropdownMenuItem
                    key={targetName}
                    onSelect={() => onMoveSeriesToFolder([series.id], targetName)}
                    className="cursor-pointer gap-2"
                  >
                    <Folder className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{targetName}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={isPdfLoading}
            onSelect={() => onExportPdf(series)}
            className="cursor-pointer gap-2"
          >
            {isPdfLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            )}
            <span>{isPdfLoading ? "Export PDF…" : "Exporter en PDF"}</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => onDeleteSeries(series.id)}
            className="cursor-pointer gap-2 text-rose-700 focus:bg-rose-500/10 focus:text-rose-800 dark:text-rose-400 dark:focus:text-rose-300"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Supprimer la série</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  // ÉTAT VIDE GLOBAL (aucune série ni aucun dossier créé)
  if (seriesList.length === 0 && folderBuckets.length === 0) {
    return (
      <div className="mx-auto max-w-[640px] py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
          <BookOpen className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-foreground">
          Aucune série enregistrée
        </h2>
        <p className="mx-auto mt-2 max-w-[440px] text-sm leading-relaxed text-muted-foreground">
          Vos séries seront rangées automatiquement dans des dossiers par matière ou UE, avec leurs rapports de maîtrise et leurs parties détaillées.
        </p>
        <button
          type="button"
          onClick={() => onCreateNew()}
          className="mt-6 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Créer ma première série</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[900px] space-y-7 pb-28" data-qcm-surface="true">
      {/* =====================================================================
          NIVEAU 1 : VUE DES DOSSIERS (UNITÉS D'ENSEIGNEMENT / MATIÈRES)
         ===================================================================== */}
      {!activeFolder ? (
        (() => {
          const fq = folderSearch.trim().toLowerCase();
          const visibleFolderBuckets = fq
            ? folderBuckets.filter(
                (b) =>
                  b.folderName.toLowerCase().includes(fq) ||
                  b.seriesItems.some(
                    (s) =>
                      s.displayTitle.toLowerCase().includes(fq) ||
                      s.courseRootTitle.toLowerCase().includes(fq)
                  )
              )
            : folderBuckets;
          return (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-muted-foreground tabular-nums">
              {visibleFolderBuckets.length} dossier{visibleFolderBuckets.length > 1 ? "s" : ""} ·{" "}
              {seriesList.length} série{seriesList.length > 1 ? "s" : ""} par matière ou UE
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <ExpandableSearch
                value={folderSearch}
                onChange={setFolderSearch}
                placeholder="Rechercher un dossier ou une leçon…"
                ariaLabel="Rechercher un dossier ou une leçon"
                align="right"
              />
              <button
                type="button"
                onClick={() => {
                  setNewFolderDraft("");
                  setCreatingFolder((v) => !v);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:border-foreground/30 hover:bg-secondary/50 active:scale-[0.98]"
              >
                <FolderPlus className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Nouveau dossier</span>
              </button>

              <button
                type="button"
                onClick={() => onCreateNew()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Nouvelle série</span>
              </button>
            </div>
          </div>

          {/* Création inline d'un dossier */}
          {creatingFolder && (
            <form
              onSubmit={handleConfirmCreateFolder}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-primary/40 bg-card p-3.5 shadow-sm"
            >
              <Folder className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <input
                id="series-library-new-folder"
                name="newFolder"
                type="text"
                value={newFolderDraft}
                onChange={(e) => setNewFolderDraft(e.target.value)}
                placeholder="Nom du dossier (ex. Hématologie, UE 3 Cardiologie, Semestre 1…)"
                autoFocus
                aria-label="Nom du nouveau dossier"
                className="h-9 min-w-[220px] flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
              <button
                type="submit"
                disabled={newFolderDraft.trim().length < 2}
                className="min-h-[36px] rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-45"
              >
                Créer le dossier
              </button>
              <button
                type="button"
                onClick={() => setCreatingFolder(false)}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground"
                aria-label="Annuler"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          )}

          {/* Grille de Dossiers académiques avec rapport statistique intégré */}
          {visibleFolderBuckets.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center space-y-2.5">
              <p className="text-sm font-medium text-foreground">
                Aucun dossier ne correspond à « {folderSearch} ».
              </p>
              <button
                type="button"
                onClick={() => setFolderSearch("")}
                className="text-xs font-medium text-primary underline underline-offset-4"
              >
                Effacer la recherche
              </button>
            </div>
          ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {visibleFolderBuckets.map((folder, idx) => {
              const exactPct =
                folder.totalQuestions > 0
                  ? (folder.exactQuestions / folder.totalQuestions) * 100
                  : 0;
              const partialPct =
                folder.totalQuestions > 0
                  ? (folder.partialQuestions / folder.totalQuestions) * 100
                  : 0;
              const wrongPct =
                folder.totalQuestions > 0
                  ? (folder.wrongQuestions / folder.totalQuestions) * 100
                  : 0;

              return (
                <motion.div
                  key={folder.folderKey}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: prefersReducedMotion ? 0 : Math.min(idx * 0.04, 0.2),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border/90 bg-card transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-[2px] hover:border-foreground/25 hover:shadow-[0_14px_34px_-22px_rgba(20,24,22,0.28)]"
                >
                  {/* Onglet supérieur discret façon chemise de faculté */}
                  <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenFolderKey(folder.folderKey);
                        setSearch("");
                        setScope("all");
                        setBulkMode(false);
                        setSelectedBulkIds(new Set());
                      }}
                      className="flex min-w-0 flex-1 items-start gap-3.5 text-left focus-visible:outline-none"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                        <Folder className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-[16px] font-semibold tracking-[-0.01em] text-foreground group-hover:text-primary transition-colors">
                          {folder.folderName}
                        </h2>
                        <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          {folder.lessonCount} leçon{folder.lessonCount > 1 ? "s" : ""} ·{" "}
                          {folder.seriesItems.length} série
                          {folder.seriesItems.length > 1 ? "s" : ""}
                        </p>
                      </div>
                    </button>

                    {/* Menu d'actions du Dossier (Ouvrir / Renommer / Supprimer tout le dossier) */}
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Options du dossier ${folder.folderName}`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-secondary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem
                          onSelect={() => {
                            setOpenFolderKey(folder.folderKey);
                            setSearch("");
                            setScope("all");
                          }}
                          className="cursor-pointer gap-2"
                        >
                          <FolderOpen className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          <span>Ouvrir le dossier</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => {
                            setRenameDraft(folder.folderName);
                            setRenamingFolder({
                              name: folder.folderName,
                              seriesIds: folder.seriesIds,
                            });
                          }}
                          className="cursor-pointer gap-2"
                        >
                          <Pencil className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          <span>Renommer le dossier</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => setDeletingFolder(folder)}
                          className="cursor-pointer gap-2 text-rose-700 focus:bg-rose-500/10 focus:text-rose-800 dark:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span>Supprimer tout le dossier</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {/* Rapport statistique synthétique du Dossier */}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenFolderKey(folder.folderKey);
                      setSearch("");
                      setScope("all");
                      setBulkMode(false);
                      setSelectedBulkIds(new Set());
                    }}
                    className="w-full space-y-3 border-t border-border/70 bg-secondary/20 px-4 py-3 sm:px-5 sm:py-3.5 text-left transition-colors group-hover:bg-secondary/35 focus-visible:outline-none"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <div className="flex items-center gap-3">
                        <span className="font-mono-metric font-semibold text-foreground">
                          {folder.answeredQuestions > 0
                            ? `${folder.scoreOutOf20}/20`
                            : "Non commencé"}
                        </span>
                        {folder.answeredQuestions > 0 && (
                          <span className="text-muted-foreground">
                            {folder.accuracy}% maîtrise
                          </span>
                        )}
                      </div>
                      <span className="font-mono-metric text-muted-foreground">
                        {folder.answeredQuestions}/{folder.totalQuestions} QCM
                      </span>
                    </div>

                    <div
                      aria-hidden="true"
                      className="flex h-1.5 w-full overflow-hidden rounded-full bg-border/80"
                    >
                      {exactPct > 0 && (
                        <div
                          className="h-full bg-emerald-600 dark:bg-emerald-500"
                          style={{ width: `${exactPct}%` }}
                        />
                      )}
                      {partialPct > 0 && (
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${partialPct}%` }}
                        />
                      )}
                      {wrongPct > 0 && (
                        <div
                          className="h-full bg-rose-500"
                          style={{ width: `${wrongPct}%` }}
                        />
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                        {folder.trainingCount > 0 && (
                          <span>{folder.trainingCount} entraînement</span>
                        )}
                        {folder.concoursCount > 0 && (
                          <span>{folder.concoursCount} concours</span>
                        )}
                        {folder.toReviewCount > 0 && (
                          <span className="font-medium text-rose-700 dark:text-rose-300">
                            {folder.toReviewCount} à reprendre
                          </span>
                        )}
                        {folder.seriesItems.length === 0 && (
                          <span>Dossier prêt à accueillir vos cours</span>
                        )}
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                </motion.div>
              );
            })}
          </div>
          )}
        </>
          );
        })()
      ) : (
        /* ===================================================================
           NIVEAU 2 : INTÉRIEUR DU DOSSIER OUVERT (STATS + RECHERCHE + LEÇONS)
           =================================================================== */
        <>
          {/* Fil d'Ariane + Actions du Dossier */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setOpenFolderKey(null);
                  setSearch("");
                  setScope("all");
                  setBulkMode(false);
                  setSelectedBulkIds(new Set());
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary/60 active:scale-[0.98]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dossiers</span>
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <FolderOpen
                    className="h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <h1 className="truncate font-display text-[22px] font-semibold leading-tight tracking-[-0.02em] text-foreground">
                    {activeFolder.folderName}
                  </h1>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeFolder.seriesIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setBulkMode((v) => !v);
                    setSelectedBulkIds(new Set());
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                    bulkMode
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-foreground hover:bg-secondary/50"
                  }`}
                >
                  <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{bulkMode ? "Terminer la sélection" : "Sélectionner"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onCreateNew(activeFolder.folderName)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Nouvelle série</span>
              </button>

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Gérer le dossier ${activeFolder.folderName}`}
                    className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem
                    onSelect={() => {
                      setRenameDraft(activeFolder.folderName);
                      setRenamingFolder({
                        name: activeFolder.folderName,
                        seriesIds: activeFolder.seriesIds,
                      });
                    }}
                    className="cursor-pointer gap-2"
                  >
                    <Pencil className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <span>Renommer ce dossier</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => setDeletingFolder(activeFolder)}
                    className="cursor-pointer gap-2 text-rose-700 focus:bg-rose-500/10 focus:text-rose-800 dark:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Supprimer tout le dossier</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Rapport Statistique détaillé du Dossier */}
          <section
            aria-label={`Rapport statistique du dossier ${activeFolder.folderName}`}
            className="grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-y-0 sm:divide-x divide-border overflow-hidden rounded-2xl border border-border/90 bg-card"
          >
            <div className="px-4 py-3.5">
              <p className="text-[11.5px] font-medium text-muted-foreground">Note moyenne</p>
              <p className="mt-1 font-mono-metric text-[21px] font-semibold text-foreground tabular-nums">
                {activeFolder.answeredQuestions > 0 ? activeFolder.scoreOutOf20 : "0.0"}
                <span className="ml-1 text-xs font-normal text-muted-foreground">/ 20</span>
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {activeFolder.accuracy}% de maîtrise
              </p>
            </div>

            <div className="border-l border-border sm:border-l-0 px-4 py-3.5">
              <p className="text-[11.5px] font-medium text-muted-foreground">Contenu</p>
              <p className="mt-1 font-mono-metric text-[21px] font-semibold text-foreground tabular-nums">
                {activeFolder.lessonCount}
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  leçon{activeFolder.lessonCount > 1 ? "s" : ""}
                </span>
              </p>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {activeFolder.seriesItems.length} série{activeFolder.seriesItems.length > 1 ? "s" : ""}
              </p>
            </div>

            <div className="px-4 py-3.5">
              <p className="text-[11.5px] font-medium text-muted-foreground">QCM validés</p>
              <p className="mt-1 font-mono-metric text-[21px] font-semibold text-foreground tabular-nums">
                {activeFolder.answeredQuestions}
                <span className="ml-1 text-xs font-normal text-muted-foreground">
                  / {activeFolder.totalQuestions}
                </span>
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                {activeFolder.exactQuestions} exactes
              </p>
            </div>

            <div className="border-l border-border sm:border-l-0 px-4 py-3.5">
              <p className="text-[11.5px] font-medium text-muted-foreground">À consolider</p>
              <p className="mt-1 font-mono-metric text-[21px] font-semibold text-foreground tabular-nums">
                {activeFolder.toReviewCount}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {activeFolder.toReviewCount > 0 ? "Questions à revoir" : "Dossier à jour"}
              </p>
            </div>
          </section>

          {/* Barre de suppression en masse quand la sélection multiple est active */}
          {bulkMode && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedBulkIds.size === activeFolder.seriesIds.length) {
                      setSelectedBulkIds(new Set());
                    } else {
                      setSelectedBulkIds(new Set(activeFolder.seriesIds));
                    }
                  }}
                  className="font-semibold text-foreground underline underline-offset-4"
                >
                  {selectedBulkIds.size === activeFolder.seriesIds.length
                    ? "Tout désélectionner"
                    : `Tout sélectionner (${activeFolder.seriesIds.length})`}
                </button>
                <span className="text-muted-foreground tabular-nums">
                  {selectedBulkIds.size} sélectionnée{selectedBulkIds.size > 1 ? "s" : ""}
                </span>
              </div>

              <button
                type="button"
                disabled={selectedBulkIds.size === 0}
                onClick={() => {
                  const ids = Array.from(selectedBulkIds);
                  onDeleteMultipleSeries(
                    ids,
                    `${ids.length} série${ids.length > 1 ? "s" : ""} supprimée${
                      ids.length > 1 ? "s" : ""
                    } de « ${activeFolder.folderName} ».`
                  );
                  setSelectedBulkIds(new Set());
                  setBulkMode(false);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Supprimer la sélection ({selectedBulkIds.size})</span>
              </button>
            </div>
          )}

          {/* Loupe extensible + Onglets Tout | Entraînement | Concours (à l'intérieur du dossier) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filtrer par catégorie de séries"
              className="flex max-w-full overflow-x-auto no-scrollbar rounded-xl border border-border bg-secondary/45 p-0.5 sm:inline-flex"
            >
              {(
                [
                  { id: "all", label: "Tout" },
                  { id: "entrainement", label: `Entraînement (${trainingLessonGroups.length})` },
                  { id: "concours", label: `Concours (${concoursSeries.length})` },
                  ...(revisionSeries.length > 0
                    ? [{ id: "revisions" as const, label: `Révisions (${revisionSeries.length})` }]
                    : []),
                ] as const
              ).map((tab) => {
                const active = scope === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setScope(tab.id)}
                    className={`min-h-[34px] rounded-[10px] px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <ExpandableSearch
              value={search}
              onChange={setSearch}
              placeholder={`Rechercher dans ${activeFolder.folderName}…`}
              ariaLabel={`Rechercher dans ${activeFolder.folderName}`}
              align="right"
            />
          </div>

          {filteredTrainingGroups.length + filteredConcours.length + filteredRevisions.length ===
          0 ? (
            <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center space-y-3">
              <p className="text-sm font-medium text-foreground">
                {activeFolder.seriesItems.length === 0
                  ? `Aucune série encore classée dans « ${activeFolder.folderName} ».`
                  : "Aucun résultat ne correspond à ce filtre."}
              </p>
              {activeFolder.seriesItems.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onCreateNew(activeFolder.folderName)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Créer une série dans ce dossier</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setScope("all");
                  }}
                  className="text-xs font-medium text-primary underline underline-offset-4"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-9">
              {/* BLOC 1 — ENTRAÎNEMENT PAR LEÇON -> PARTIES */}
              {filteredTrainingGroups.length > 0 && (
                <section aria-labelledby="series-sec-training" className="space-y-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 id="series-sec-training" className="text-base font-semibold text-foreground">
                      Entraînement par leçon
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Cliquez sur une leçon pour ouvrir ses parties et ses fiches associées.
                    </p>
                  </div>

                  <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                    {filteredTrainingGroups.map((group) => {
                      const isExpanded = Boolean(
                        expandedLessons[group.lessonKey] ?? filteredTrainingGroups.length === 1
                      );
                      const lessonProgressPct =
                        group.totalQuestions > 0
                          ? Math.round((group.answeredQuestions / group.totalQuestions) * 100)
                          : 0;
                      const exactShare =
                        group.totalQuestions > 0
                          ? group.exactQuestions / group.totalQuestions
                          : 0;
                      const partialShare =
                        group.totalQuestions > 0
                          ? group.partialQuestions / group.totalQuestions
                          : 0;
                      const wrongShare =
                        group.totalQuestions > 0
                          ? group.wrongQuestions / group.totalQuestions
                          : 0;
                      const lessonBulkChecked =
                        group.seriesIds.length > 0 &&
                        group.seriesIds.every((id) => selectedBulkIds.has(id));

                      return (
                        <div key={group.lessonKey}>
                          <div className="flex items-center">
                            {bulkMode && (
                              <button
                                type="button"
                                onClick={() => toggleBulkIds(group.seriesIds)}
                                aria-label={`Sélectionner la leçon ${group.lessonTitle}`}
                                className="pl-4 pr-1 py-4 text-muted-foreground hover:text-foreground"
                              >
                                {lessonBulkChecked ? (
                                  <CheckSquare className="h-4 w-4 text-primary" />
                                ) : (
                                  <Square className="h-4 w-4" />
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() => toggleLesson(group.lessonKey, isExpanded)}
                              className={`flex flex-1 items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-secondary/35 focus-visible:bg-secondary/45 focus-visible:outline-none ${
                                group.hasActiveSeries ? "bg-secondary/20" : ""
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-2">
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                  <span className="text-[15px] font-semibold text-foreground">
                                    {group.lessonTitle}
                                  </span>
                                  {group.linkedSummary && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                                      <FileText className="h-3 w-3" aria-hidden="true" />
                                      <span>Fiche liée</span>
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                                  <div
                                    aria-hidden="true"
                                    className="flex h-1.5 w-36 overflow-hidden rounded-full bg-secondary"
                                  >
                                    {exactShare > 0 && (
                                      <div
                                        className="h-full bg-emerald-600 dark:bg-emerald-500"
                                        style={{ width: `${exactShare * 100}%` }}
                                      />
                                    )}
                                    {partialShare > 0 && (
                                      <div
                                        className="h-full bg-amber-500"
                                        style={{ width: `${partialShare * 100}%` }}
                                      />
                                    )}
                                    {wrongShare > 0 && (
                                      <div
                                        className="h-full bg-rose-500"
                                        style={{ width: `${wrongShare * 100}%` }}
                                      />
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                                    <span>
                                      {group.completedPartsCount}/{group.totalPartsCount} terminée
                                      {group.completedPartsCount > 1 ? "s" : ""}
                                    </span>
                                    <span>
                                      {group.answeredQuestions}/{group.totalQuestions} QCM (
                                      {lessonProgressPct}%)
                                    </span>
                                    {group.answeredQuestions > 0 && (
                                      <span className="font-semibold text-foreground">
                                        {group.scoreOutOf20}/20
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <ChevronDown
                                className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 ${
                                  isExpanded ? "rotate-180" : ""
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-border bg-secondary/20 px-5 py-4 space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-xs">
                                {group.linkedSummary ? (
                                  <>
                                    <div className="inline-flex min-w-0 items-center gap-2 text-foreground">
                                      <FileText
                                        className="h-3.5 w-3.5 shrink-0 text-primary"
                                        aria-hidden="true"
                                      />
                                      <span className="truncate font-medium">
                                        Fiche associée : {group.linkedSummary.title}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onOpenSummary(group.linkedSummary!.id)}
                                      className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline"
                                    >
                                      <span>Ouvrir la fiche complète</span>
                                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-muted-foreground">
                                      Aucune fiche de synthèse enregistrée pour cette leçon.
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => onCreateSummary(group.sourceCourse?.id)}
                                      className="inline-flex shrink-0 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                                    >
                                      <FileText className="h-3 w-3" aria-hidden="true" />
                                      <span>Créer la fiche de cette leçon</span>
                                    </button>
                                  </>
                                )}
                              </div>

                              {/* Track v3 Multi-Couvertures (C1..CN + tiroir coulissant) si la leçon est rattachée à un support segmenté */}
                              {group.sourceCourse &&
                              onGenerateTrackSession &&
                              onStartNextCoverageCycle &&
                              onOpenTrackSession &&
                              onRenameTrackSession &&
                              onDeleteTrackSession ? (
                                <div className="divide-y divide-border/80">
                                  {buildPartTrackViewModels(
                                    group.sourceCourse,
                                    group.sourceCourse.courseHash
                                      ? trackOverviewsByHash?.[group.sourceCourse.courseHash] ||
                                          null
                                      : null
                                  ).map((partVm) => {
                                    const partKey = `part:${partVm.segmentId}`;
                                    return (
                                    <PartTrackRow
                                      key={`${group.lessonKey}::track_${partVm.segmentId}`}
                                      part={partVm}
                                      isSpinning={
                                        isTriggerSpinning ? isTriggerSpinning(partKey) : false
                                      }
                                      isDisabled={
                                        isTriggerDisabled
                                          ? isTriggerDisabled(partKey, false)
                                          : isGenerating
                                      }
                                      onGenerateSession={(req) =>
                                        onGenerateTrackSession({
                                          course: group.sourceCourse!,
                                          chapterIndex: req.chapterIndex,
                                          questionCount: req.questionCount,
                                          traversalOrder: req.traversalOrder,
                                          folderName: activeFolder.folderName,
                                          injectMissedCount: req.injectMissedCount,
                                          missedOnlyMode: req.missedOnlyMode,
                                          triggerKey: partKey,
                                        })
                                      }
                                      onStartNextCycle={(req) =>
                                        onStartNextCoverageCycle({
                                          course: group.sourceCourse!,
                                          chapterIndex: req.chapterIndex,
                                          traversalOrder: req.traversalOrder,
                                          questionCount: req.questionCount,
                                          folderName: activeFolder.folderName,
                                          triggerKey: partKey,
                                        })
                                      }
                                      onOpenSession={(sessionId, replayFresh) =>
                                        onOpenTrackSession({
                                          sessionId,
                                          course: group.sourceCourse!,
                                          folderName: activeFolder.folderName,
                                          replayFresh,
                                        })
                                      }
                                      onRenameSession={(sessionId, nextTitle) =>
                                        onRenameTrackSession(
                                          sessionId,
                                          group.sourceCourse?.courseHash || "",
                                          nextTitle
                                        )
                                      }
                                      onDeleteSession={(sessionId) =>
                                        onDeleteTrackSession(
                                          sessionId,
                                          group.sourceCourse?.courseHash || ""
                                        )
                                      }
                                    />
                                    );
                                  })}
                                </div>
                              ) : (
                              <ol className="divide-y divide-border/80">
                                {group.parts.map((part) => {
                                  const pSeries = part.series;
                                  const pStats = pSeries ? computeSeriesStats(pSeries) : null;
                                  const isFinished = Boolean(
                                    pStats && pStats.total > 0 && pStats.answered >= pStats.total
                                  );
                                  const isInProgress = Boolean(
                                    pStats && pStats.answered > 0 && pStats.answered < pStats.total
                                  );
                                  const isFicheOpen = openPartFicheKey === part.key;

                                  const partExcerpt =
                                    isFicheOpen && group.linkedSummary
                                      ? extractPartExcerptFromSummary(
                                          group.linkedSummary,
                                          part.title
                                        )
                                      : null;
                                  const memoPoints =
                                    isFicheOpen && pSeries ? buildPartMemoPoints(pSeries, 5) : [];

                                  const ctaLabel = !pStats
                                    ? "Commencer"
                                    : pStats.answered === 0
                                    ? "Commencer"
                                    : isFinished
                                    ? "Revoir"
                                    : "Continuer";

                                  return (
                                    <li key={part.key} className="py-3.5 first:pt-0 last:pb-0">
                                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="flex min-w-0 flex-1 items-start gap-3">
                                          <span
                                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono-metric text-xs font-semibold tabular-nums ${
                                              isFinished
                                                ? "bg-primary text-primary-foreground"
                                                : pSeries
                                                ? "bg-primary/15 text-primary"
                                                : "bg-secondary text-muted-foreground"
                                            }`}
                                          >
                                            {isFinished ? (
                                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                            ) : (
                                              part.partIndex + 1
                                            )}
                                          </span>

                                          <div className="min-w-0 flex-1 space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                              <p className="text-sm font-medium text-foreground">
                                                {part.title}
                                              </p>
                                              {isFinished ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                  <CheckCircle2
                                                    className="h-3 w-3"
                                                    aria-hidden="true"
                                                  />
                                                  <span>Terminée</span>
                                                </span>
                                              ) : isInProgress ? (
                                                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                                                  En cours
                                                </span>
                                              ) : null}
                                            </div>

                                            {pSeries && pStats ? (
                                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                                <div
                                                  aria-hidden="true"
                                                  className="flex h-1.5 w-28 overflow-hidden rounded-full bg-border"
                                                >
                                                  {pStats.exact > 0 && (
                                                    <div
                                                      className="h-full bg-emerald-600 dark:bg-emerald-500"
                                                      style={{
                                                        width: `${
                                                          (pStats.exact /
                                                            Math.max(1, pStats.total)) *
                                                          100
                                                        }%`,
                                                      }}
                                                    />
                                                  )}
                                                  {pStats.partial > 0 && (
                                                    <div
                                                      className="h-full bg-amber-500"
                                                      style={{
                                                        width: `${
                                                          (pStats.partial /
                                                            Math.max(1, pStats.total)) *
                                                          100
                                                        }%`,
                                                      }}
                                                    />
                                                  )}
                                                  {pStats.wrong > 0 && (
                                                    <div
                                                      className="h-full bg-rose-500"
                                                      style={{
                                                        width: `${
                                                          (pStats.wrong /
                                                            Math.max(1, pStats.total)) *
                                                          100
                                                        }%`,
                                                      }}
                                                    />
                                                  )}
                                                </div>
                                                <span className="text-xs text-muted-foreground tabular-nums">
                                                  {pStats.answered}/{pStats.total} QCM
                                                </span>
                                                {pStats.answered > 0 && (
                                                  <span className="text-xs font-semibold text-foreground tabular-nums">
                                                    {pStats.scoreOutOf20}/20
                                                  </span>
                                                )}
                                              </div>
                                            ) : (
                                              <p className="text-xs text-muted-foreground tabular-nums">
                                                Partie pas encore entraînée
                                                {part.wordCount ? ` (${part.wordCount} mots)` : ""}
                                              </p>
                                            )}
                                          </div>
                                        </div>

                                        <div className="flex shrink-0 flex-wrap items-center gap-2 pl-9 sm:pl-0">
                                          {(group.linkedSummary || pSeries) && (
                                            <button
                                              type="button"
                                              aria-expanded={isFicheOpen}
                                              onClick={() =>
                                                setOpenPartFicheKey((curr) =>
                                                  curr === part.key ? null : part.key
                                                )
                                              }
                                              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                                isFicheOpen
                                                  ? "border-primary bg-primary/10 text-primary"
                                                  : "border-border bg-card text-muted-foreground hover:text-foreground"
                                              }`}
                                            >
                                              <FileText
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                              />
                                              <span>Fiche partie</span>
                                            </button>
                                          )}

                                          {pSeries ? (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => onOpenSeries(pSeries, false)}
                                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                              >
                                                <span>{ctaLabel}</span>
                                                <ArrowRight
                                                  className="h-3.5 w-3.5"
                                                  aria-hidden="true"
                                                />
                                              </button>
                                              {renderSeriesActionsMenu(pSeries)}
                                            </>
                                          ) : group.sourceCourse ? (
                                            <button
                                              type="button"
                                              disabled={isGenerating}
                                              onClick={() =>
                                                onGenerateLessonChapter(
                                                  group.sourceCourse!,
                                                  part.partIndex,
                                                  activeFolder.folderName
                                                )
                                              }
                                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/5 px-3.5 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                            >
                                              <Plus
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                              />
                                              <span>Générer cette partie</span>
                                            </button>
                                          ) : null}
                                        </div>
                                      </div>

                                      {isFicheOpen && (
                                        <div className="mt-3 ml-9 space-y-3 rounded-xl bg-card p-4 text-xs">
                                          {partExcerpt && (
                                            <div className="space-y-1.5">
                                              <div className="flex flex-wrap items-center justify-between gap-2">
                                                <p className="font-semibold text-foreground">
                                                  Extrait de votre fiche
                                                  {partExcerpt.matchedSectionTitle
                                                    ? ` · ${partExcerpt.matchedSectionTitle}`
                                                    : ""}
                                                </p>
                                                <button
                                                  type="button"
                                                  onClick={() => onOpenSummary(partExcerpt.id)}
                                                  className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline"
                                                >
                                                  <span>Lire la fiche entière</span>
                                                  <ExternalLink
                                                    className="h-3 w-3"
                                                    aria-hidden="true"
                                                  />
                                                </button>
                                              </div>
                                              <p className="max-w-[68ch] whitespace-pre-line leading-relaxed text-muted-foreground">
                                                {partExcerpt.excerpt}
                                              </p>
                                            </div>
                                          )}

                                          {memoPoints.length > 0 && (
                                            <div
                                              className={`space-y-2 ${
                                                partExcerpt ? "border-t border-border pt-3" : ""
                                              }`}
                                            >
                                              <p className="font-semibold text-foreground">
                                                Points clés issus de vos QCM sur cette partie
                                              </p>
                                              <ul className="space-y-2">
                                                {memoPoints.map((pt) => (
                                                  <li
                                                    key={pt.id}
                                                    className="border-l-2 border-border pl-3 leading-relaxed"
                                                  >
                                                    <span className="font-semibold text-foreground">
                                                      {pt.concept}
                                                      {pt.wasMissed ? " (à consolider)" : ""} :
                                                    </span>{" "}
                                                    <span className="text-muted-foreground">
                                                      {pt.takeaway}
                                                    </span>
                                                  </li>
                                                ))}
                                              </ul>
                                            </div>
                                          )}

                                          {!partExcerpt && memoPoints.length === 0 && (
                                            <p className="text-muted-foreground">
                                              Validez quelques QCM sur cette partie ou générez la fiche complète de la leçon pour alimenter ce mémo.
                                            </p>
                                          )}
                                        </div>
                                      )}

                                      {part.extraSeries.length > 0 && (
                                        <div className="mt-2 ml-9 flex flex-wrap items-center gap-2">
                                          {part.extraSeries.map((extra, eIdx) => {
                                            const eStats = computeSeriesStats(extra);
                                            return (
                                              <button
                                                key={extra.id}
                                                type="button"
                                                onClick={() => onOpenSeries(extra, false)}
                                                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
                                              >
                                                <span>Tentative {eIdx + 2}</span>
                                                <span className="font-mono-metric tabular-nums">
                                                  {eStats.answered}/{eStats.total}
                                                </span>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </li>
                                  );
                                })}
                              </ol>
                              )}

                              {/* Séries antérieures pré-v3 éventuellement présentes (jamais orphelines) */}
                              {group.sourceCourse &&
                                onGenerateTrackSession &&
                                group.parts.some(
                                  (p) => p.series && !p.series.trackSessionId
                                ) && (
                                  <div className="border-t border-border/70 pt-3 space-y-1.5">
                                    <p className="text-[11px] font-medium text-muted-foreground">
                                      Séries précédentes
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {group.parts
                                        .flatMap((p) => [p.series, ...p.extraSeries])
                                        .filter(
                                          (s): s is QuizSeriesSession =>
                                            Boolean(s && !s.trackSessionId)
                                        )
                                        .map((legacy) => {
                                          const lStats = computeSeriesStats(legacy);
                                          return (
                                            <button
                                              key={legacy.id}
                                              type="button"
                                              onClick={() => onOpenSeries(legacy, false)}
                                              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
                                            >
                                              <span className="max-w-[180px] truncate">
                                                {legacy.displayTitle}
                                              </span>
                                              <span className="font-mono-metric text-muted-foreground tabular-nums">
                                                {lStats.answered}/{lStats.total}
                                              </span>
                                            </button>
                                          );
                                        })}
                                    </div>
                                  </div>
                                )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* BLOC 2 — NIVEAU CONCOURS */}
              {filteredConcours.length > 0 && (
                <section aria-labelledby="series-sec-concours" className="space-y-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 id="series-sec-concours" className="text-base font-semibold text-foreground">
                      Niveau Concours
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Accès direct en un clic vers la passation.
                    </p>
                  </div>

                  <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                    {filteredConcours.map(({ series, stats }) => {
                      const exactPct = stats.total > 0 ? (stats.exact / stats.total) * 100 : 0;
                      const partialPct = stats.total > 0 ? (stats.partial / stats.total) * 100 : 0;
                      const wrongPct = stats.total > 0 ? (stats.wrong / stats.total) * 100 : 0;
                      const isFinished = stats.total > 0 && stats.answered >= stats.total;
                      const ctaLabel =
                        stats.answered === 0
                          ? "Commencer"
                          : isFinished
                          ? "Revoir"
                          : "Continuer";
                      const isChecked = selectedBulkIds.has(series.id);

                      return (
                        <div
                          key={series.id}
                          className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-secondary/20 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            {bulkMode && (
                              <button
                                type="button"
                                onClick={() => toggleBulkIds([series.id])}
                                aria-label={`Sélectionner ${series.courseRootTitle}`}
                                className="text-muted-foreground hover:text-foreground"
                              >
                                {isChecked ? (
                                  <CheckSquare className="h-4 w-4 text-primary" />
                                ) : (
                                  <Square className="h-4 w-4" />
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                onOpenSeries(
                                  series,
                                  Boolean(series.isFacultyExamPreset && stats.answered === 0)
                                )
                              }
                              className="min-w-0 flex-1 space-y-2 text-left focus-visible:outline-none"
                            >
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <span className="text-[15px] font-semibold text-foreground hover:text-primary">
                                  {series.courseRootTitle}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground">
                                  <GraduationCap className="h-3 w-3" aria-hidden="true" />
                                  <span>
                                    {series.isFacultyExamPreset
                                      ? "Concours (archive 45)"
                                      : "Niveau Concours"}
                                  </span>
                                </span>
                                {isFinished && (
                                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    Terminée
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                                <div
                                  aria-hidden="true"
                                  className="flex h-1.5 w-32 overflow-hidden rounded-full bg-border"
                                >
                                  {exactPct > 0 && (
                                    <div
                                      className="h-full bg-emerald-600 dark:bg-emerald-500"
                                      style={{ width: `${exactPct}%` }}
                                    />
                                  )}
                                  {partialPct > 0 && (
                                    <div
                                      className="h-full bg-amber-500"
                                      style={{ width: `${partialPct}%` }}
                                    />
                                  )}
                                  {wrongPct > 0 && (
                                    <div
                                      className="h-full bg-rose-500"
                                      style={{ width: `${wrongPct}%` }}
                                    />
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                                  <span>
                                    {stats.answered}/{stats.total} QCM
                                  </span>
                                  {stats.answered > 0 && (
                                    <span className="font-semibold text-foreground">
                                      {stats.scoreOutOf20}/20 ({stats.accuracy}%)
                                    </span>
                                  )}
                                  <span>{formatSeriesDate(series.createdAt)}</span>
                                </div>
                              </div>
                            </button>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenSeries(
                                  series,
                                  Boolean(series.isFacultyExamPreset && stats.answered === 0)
                                )
                              }
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                            >
                              <span>{ctaLabel}</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            {renderSeriesActionsMenu(series)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* BLOC 3 — RÉVISIONS CIBLÉES */}
              {filteredRevisions.length > 0 && (
                <section aria-labelledby="series-sec-revisions" className="space-y-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 id="series-sec-revisions" className="text-base font-semibold text-foreground">
                      Révisions ciblées FSRS-6
                    </h2>
                  </div>

                  <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                    {filteredRevisions.map(({ series, stats }) => {
                      const isChecked = selectedBulkIds.has(series.id);
                      return (
                        <div
                          key={series.id}
                          className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-secondary/20 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            {bulkMode && (
                              <button
                                type="button"
                                onClick={() => toggleBulkIds([series.id])}
                                aria-label={`Sélectionner ${series.displayTitle}`}
                                className="text-muted-foreground hover:text-foreground"
                              >
                                {isChecked ? (
                                  <CheckSquare className="h-4 w-4 text-primary" />
                                ) : (
                                  <Square className="h-4 w-4" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenSeries(series, false)}
                              className="min-w-0 flex-1 text-left focus-visible:outline-none"
                            >
                              <p className="truncate text-sm font-semibold text-foreground hover:text-primary">
                                {series.displayTitle}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                                <span>{series.courseRootTitle}</span>
                                <span>
                                  {stats.answered}/{stats.total} QCM
                                </span>
                                {stats.answered > 0 && (
                                  <span className="font-semibold text-foreground">
                                    {stats.scoreOutOf20}/20
                                  </span>
                                )}
                                <span>{formatSeriesDate(series.createdAt)}</span>
                              </div>
                            </button>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenSeries(series, false)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
                            >
                              <span>{stats.answered >= stats.total ? "Revoir" : "Reprendre"}</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            {renderSeriesActionsMenu(series)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}

      {/* MODAL RENOMMER UN DOSSIER */}
      <Dialog
        open={Boolean(renamingFolder)}
        onOpenChange={(open) => {
          if (!open) setRenamingFolder(null);
        }}
      >
        <DialogContent className="sm:max-w-[420px] rounded-2xl border border-border bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-semibold tracking-tight">
              Renommer le dossier
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Toutes les séries de ce dossier seront regroupées sous le nouveau nom.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmRenameFolder} className="space-y-4">
            <input
              id="series-library-rename-draft"
              name="renameDraft"
              aria-label="Nouveau nom"
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              autoFocus
              placeholder="Ex. UE 4 Hématologie"
              className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingFolder(null)}
                className="min-h-[38px] rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground hover:bg-secondary/50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={renameDraft.trim().length < 2}
                className="min-h-[38px] rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-45"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL CONFIRMATION SUPPRESSION ENTIÈRE D'UN DOSSIER */}
      <Dialog
        open={Boolean(deletingFolder)}
        onOpenChange={(open) => {
          if (!open) setDeletingFolder(null);
        }}
      >
        <DialogContent className="sm:max-w-[440px] rounded-2xl border border-border bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-semibold tracking-tight">
              Supprimer le dossier « {deletingFolder?.folderName} » ?
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
              {deletingFolder && deletingFolder.seriesIds.length > 0
                ? `Cette action supprime d'un seul coup les ${deletingFolder.seriesIds.length} série${
                    deletingFolder.seriesIds.length > 1 ? "s" : ""
                  } contenues dans ce dossier. Vous disposerez de 5 secondes pour annuler.`
                : "Ce dossier vide sera retiré de votre liste."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDeletingFolder(null)}
              className="min-h-[38px] rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground hover:bg-secondary/50"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => {
                if (!deletingFolder) return;
                const target = deletingFolder;
                setDeletingFolder(null);
                if (openFolderKey === target.folderKey) {
                  setOpenFolderKey(null);
                }
                onDeleteFolder(target.folderName, target.seriesIds);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:opacity-90"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Supprimer le dossier</span>
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
