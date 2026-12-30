// src/pages/Library.tsx
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { get as idbGet, set as idbSet } from "idb-keyval";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import {
  Plus,
  FileUp,
  Trash2,
  CheckSquare,
  FileText,
  Layers,
  LayoutGrid,
  List as ListIcon,
  Folder,
  CheckCircle2,
  AlertTriangle,
  File,
  BookOpen,
  Loader2,
  RotateCw,
  XCircle,
  MoreHorizontal,
  Pencil,
  ArrowLeft,
  X,
  Check,
  FolderInput,
  ArrowUpDown,
} from "lucide-react";
import { extractObjectivesFromCourseText } from "@/lib/summaryEngine";
import { detectSubjectFromCourse, COMPREHENSIVE_MEDICAL_SUBJECTS } from "@/lib/disciplineProfileEngine";
import { getLocalSummaries } from "@/lib/summaryStorage";
import {
  buildCleanCoursePreview,
  cleanUploadedFileTitle,
  groupItemsBySubject,
  normalizeEntityKey,
} from "@/lib/studioLibraryHelpers";
import { ExpandableSearch } from "@/components/ui/ExpandableSearch";
import { CourseDocumentReader } from "@/components/courses/CourseDocumentReader";
import { archiveOriginalAndConvertCourse } from "@/lib/pdf/courseUploadPipeline";
import { isCourseUuid, normalizeCourseTitleKey } from "@/lib/pdf/courseSourceRef";
import { untypedTable } from "@/lib/untypedDb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { notify } from "@/lib/notificationHub";
import { recordStudyAction } from "@/hooks/useGamification";
import { playDragonSound } from "@/lib/dragonAudio";
import { useFileReader, type ReadFileResult } from "@/hooks/useFileReader";
import { cn } from "@/lib/utils";
import {
  permanentlyDeleteEntity,
  filterOutTombstoned,
  unTombstoneEntity,
} from "@/lib/syncEngine";

export interface StoredCourse {
  id: string;
  code: string;
  title: string;
  subject: string;
  updatedAt: string;
  wordCount: number;
  content: string;
  fileName?: string;
  pageCount?: number;
}

type StagedStatus = "queued" | "reading" | "ready" | "error";
type ViewMode = "folders" | "grid" | "list";
type SortMode = "recent" | "title" | "length";

interface StagedUploadItem {
  tempId: string;
  orderIndex: number;
  rawFile: File;
  fileName: string;
  fileSizeKb: number;
  title: string;
  subject: string;
  subjectTouched: boolean;
  content: string;
  wordCount: number;
  pageCount?: number;
  method?: ReadFileResult["extractionMethod"];
  status: StagedStatus;
  progressPct: number;
  stageLabel: string;
  error?: string;
  isDuplicate: boolean;
}

export const COURSES_STORAGE_KEY = "hippocampus_courses_library_v2";
const COURSES_IDB_KEY = "dawjang_courses_library_idb_v2";
const QCM_SERIES_STORAGE_KEY = "dawjang_qcm_series_v2";
const MASTERED_COURSES_KEY = "dawjang_mastered_course_ids_v1";

function loadMasteredCourseIds(): string[] {
  try {
    const raw = localStorage.getItem(MASTERED_COURSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export const INITIAL_COURSES: StoredCourse[] = [
  {
    id: "course-230",
    code: "CARDIO",
    title: "Douleur thoracique aiguë et chronique",
    subject: "Cardiologie",
    updatedAt: "21 Oct. 2026",
    wordCount: 420,
    content: `Orientation diagnostique devant une douleur thoracique aiguë. Les 4 urgences vitales cardiovasculaires (PIED) doivent être éliminées en priorité absolue : Péricardite aiguë, Infarctus du myocarde (SCA), Embolie pulmonaire, Dissection aortique aiguë.`,
  },
  {
    id: "course-mi",
    code: "INFECTIO",
    title: "Généralités sur les infections",
    subject: "Maladies Infectieuses",
    updatedAt: "20 Oct. 2026",
    wordCount: 510,
    content: `Une infection résulte de la pénétration et de la multiplication d'un micro-organisme pathogène dans un hôte. Les 4 facteurs favorisant l'émergence des infections sont les mutations microbiennes, la démographie humaine, la mobilité internationale et les changements climatiques.`,
  },
  {
    id: "course-irc",
    code: "PNEUMO",
    title: "Insuffisance Respiratoire Chronique (IRC)",
    subject: "Pneumologie",
    updatedAt: "18 Oct. 2026",
    wordCount: 380,
    content: `Le diagnostic positif d'IRC repose sur la gazométrie artérielle en air ambiant au repos montrant une PaO2 < 70 mmHg. Causes : BPCO, SOH, séquelles de tuberculose. Traitement : Oxygénothérapie de longue durée (OLD), VNI et réhabilitation.`,
  },
];

let memoryCoursesCache: StoredCourse[] | null = null;

function readLocalStorageCoursesRaw(): StoredCourse[] | null {
  try {
    const saved = localStorage.getItem(COURSES_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function mergeCourseLists(primary: StoredCourse[], secondary: StoredCourse[]): StoredCourse[] {
  const byId = new Map<string, StoredCourse>();
  for (const c of primary) {
    if (c?.id) byId.set(c.id, c);
  }
  for (const c of secondary) {
    if (!c?.id) continue;
    const existing = byId.get(c.id);
    if (!existing) {
      byId.set(c.id, c);
    } else if ((c.content?.length || 0) > (existing.content?.length || 0)) {
      byId.set(c.id, { ...existing, content: c.content, wordCount: Math.max(existing.wordCount || 0, c.wordCount || 0) });
    }
  }
  return Array.from(byId.values());
}

export function getSavedCourses(): StoredCourse[] {
  const fromLs = readLocalStorageCoursesRaw();
  if (memoryCoursesCache && fromLs) {
    // Fusionne les ajouts externes (ex. depuis ConstructeurQCM) sans perdre le texte intégral d'IndexedDB
    const merged = mergeCourseLists(fromLs, memoryCoursesCache);
    memoryCoursesCache = filterOutTombstoned("course", merged);
    return memoryCoursesCache;
  }
  if (memoryCoursesCache) {
    return filterOutTombstoned("course", memoryCoursesCache);
  }
  if (fromLs) {
    return filterOutTombstoned("course", fromLs);
  }
  return filterOutTombstoned("course", INITIAL_COURSES);
}

export async function getSavedCoursesAsync(): Promise<StoredCourse[]> {
  const fromLs = readLocalStorageCoursesRaw();
  try {
    const fromIdb = await idbGet<StoredCourse[]>(COURSES_IDB_KEY);
    if (Array.isArray(fromIdb) && fromIdb.length > 0) {
      const merged = fromLs ? mergeCourseLists(fromIdb, fromLs) : fromIdb;
      const filtered = filterOutTombstoned("course", merged);
      memoryCoursesCache = filtered;
      return filtered;
    }
  } catch (e) {
    console.warn("[Library] Lecture IndexedDB impossible:", e);
  }
  const fallback = getSavedCourses();
  memoryCoursesCache = fallback;
  return fallback;
}

async function persistCoursesSafely(updated: StoredCourse[]): Promise<void> {
  memoryCoursesCache = updated;

  try {
    await idbSet(COURSES_IDB_KEY, updated);
  } catch (e) {
    console.warn("[Library] Sauvegarde IndexedDB échouée:", e);
  }

  try {
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    try {
      const compact = updated.map((c) => ({
        ...c,
        content: c.content.length > 18000 ? c.content.slice(0, 18000) : c.content,
      }));
      localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      try {
        const metaOnly = updated.slice(0, 40).map((c) => ({
          ...c,
          content: c.content.slice(0, 4000),
        }));
        localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(metaOnly));
      } catch {
        // IndexedDB reste la source de vérité intégrale
      }
    }
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("dawjang_courses_updated"));
  }
}

export function formatCourseDate(dateStr?: string | number | null): string {
  if (dateStr === undefined || dateStr === null || dateStr === "") return "Aujourd'hui";
  if (typeof dateStr === "number") {
    if (!Number.isFinite(dateStr) || dateStr <= 0) return "Aujourd'hui";
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
    return "Aujourd'hui";
  }
  const trimmed = String(dateStr).trim();
  if (!trimmed) return "Aujourd'hui";
  if (/^\d{10,13}$/.test(trimmed)) {
    const ms = trimmed.length === 10 ? Number(trimmed) * 1000 : Number(trimmed);
    const d = new Date(ms);
    if (ms > 0 && !isNaN(d.getTime())) {
      return d.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
    return "Aujourd'hui";
  }
  if (/^(aujourd['’]hui|hier|il y a|\d{1,2}\s+[a-zà-ÿ]+\.?\s+\d{4})/i.test(trimmed)) {
    return trimmed;
  }
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    return d.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }
  return trimmed;
}

const ACCEPTED_FILE_EXTENSIONS =
  ".pdf,.pptx,.ppt,.docx,.doc,.odt,.rtf,.txt,.md,.png,.jpg,.jpeg,.webp";

const METHOD_BADGE: Record<string, string> = {
  vector: "PDF Texte",
  vision: "OCR Vision",
  ocr: "OCR Local",
  office: "Office",
  legacy_binary: "Binaire",
  text: "Texte",
};

function readLinkedQcmLessonKeys(): Set<string> {
  const keys = new Set<string>();
  try {
    const raw = localStorage.getItem(QCM_SERIES_STORAGE_KEY);
    if (!raw) return keys;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const s of parsed) {
        const title = s?.sourceTitle || s?.title || "";
        const k = normalizeEntityKey(title);
        if (k) keys.add(k);
      }
    }
  } catch {
    // ignore
  }
  return keys;
}

export default function Library() {
  const navigate = useNavigate();
  const { readFile } = useFileReader();
  const prefersReducedMotion = useReducedMotion();

  const [courses, setCourses] = useState<StoredCourse[]>(getSavedCourses);
  const [isHydrating, setIsHydrating] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("folders");
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [selectedSubject, setSelectedSubject] = useState("Tous");
  const [openedFolder, setOpenedFolder] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Drag & drop pleine page
  const [isPageDragActive, setIsPageDragActive] = useState(false);
  const pageDragCounter = useRef(0);

  // Lecteur immersif de cours (plein écran flouté)
  const [readerCourseId, setReaderCourseId] = useState<string | null>(null);

  // Modale d'édition rapide (titre & matière)
  const [editingCourse, setEditingCourse] = useState<StoredCourse | null>(null);
  const [editTitleDraft, setEditTitleDraft] = useState("");
  const [editSubjectDraft, setEditSubjectDraft] = useState("");

  // Modale de renommage / déplacement de dossier matière
  const [folderModalState, setFolderModalState] = useState<
    | { kind: "rename"; oldName: string; draft: string }
    | { kind: "move_bulk"; ids: string[]; draft: string }
    | { kind: "delete_folder"; folderName: string; count: number }
    | null
  >(null);

  // Modale d'importation
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<"single" | "bulk">("bulk");
  const [defaultSubject, setDefaultSubject] = useState("");
  const [stagedFiles, setStagedFiles] = useState<StagedUploadItem[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Signaux croisés vivants (synthèses & séries QCM liées à chaque cours)
  const [summaryLookup, setSummaryLookup] = useState<Map<string, string>>(() => {
    const map = new Map<string, string>();
    for (const s of getLocalSummaries()) {
      const k = normalizeEntityKey(s.title);
      if (k && !map.has(k)) map.set(k, s.id);
    }
    return map;
  });
  const [qcmLessonKeys, setQcmLessonKeys] = useState<Set<string>>(() => readLinkedQcmLessonKeys());

  const refreshCrossLinks = useCallback(() => {
    const map = new Map<string, string>();
    for (const s of getLocalSummaries()) {
      const k = normalizeEntityKey(s.title);
      if (k && !map.has(k)) map.set(k, s.id);
    }
    setSummaryLookup(map);
    setQcmLessonKeys(readLinkedQcmLessonKeys());
  }, []);

  // Hydratation complète (IndexedDB + localStorage + Supabase)
  useEffect(() => {
    let mounted = true;

    const hydrate = async () => {
      const localLoaded = await getSavedCoursesAsync();
      if (mounted) {
        setCourses(localLoaded);
      }

      try {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user && mounted) {
          const { data } = await untypedTable("courses")
            .select(
              "id, title, content, file_name, created_at, viewer_pdf_path, conversion_status, original_file_path"
            )
            .eq("user_id", authData.user.id)
            .order("created_at", { ascending: false })
            .limit(120);

          if (Array.isArray(data) && data.length > 0 && mounted) {
            const rows = (
              data as Array<{
                id: string;
                title: string;
                content: string;
                file_name?: string | null;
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

            const bestRemoteByTitle = new Map<string, (typeof rows)[number]>();
            for (const row of rows) {
              if (!row.content || row.content.trim().length < 20) continue;
              const tKey = normalizeCourseTitleKey(row.title);
              if (tKey && !bestRemoteByTitle.has(tKey)) {
                bestRemoteByTitle.set(tKey, row);
              }
            }

            let changed = false;
            const upgradedLocal: StoredCourse[] = [];
            const seenIds = new Set<string>();
            const seenTitles = new Set<string>();

            for (const local of localLoaded) {
              const tKey = normalizeCourseTitleKey(local.title);
              const bestRemote = tKey ? bestRemoteByTitle.get(tKey) : undefined;
              // Si un cours cloud prêt (`ready`) porte le même titre, promouvoir l'ID local ou ancien doublon
              if (
                bestRemote &&
                bestRemote.id !== local.id &&
                (rankRow(bestRemote) >= 2 || !isCourseUuid(local.id))
              ) {
                changed = true;
                if (!seenIds.has(bestRemote.id)) {
                  seenIds.add(bestRemote.id);
                  if (tKey) seenTitles.add(tKey);
                  const content =
                    bestRemote.content.length > (local.content?.length || 0)
                      ? bestRemote.content
                      : local.content;
                  upgradedLocal.push({
                    ...local,
                    id: bestRemote.id,
                    content,
                    wordCount: content.trim().split(/\s+/).filter(Boolean).length,
                    fileName: local.fileName || bestRemote.file_name || undefined,
                  });
                }
                continue;
              }
              if (seenIds.has(local.id)) continue;
              seenIds.add(local.id);
              if (tKey) seenTitles.add(tKey);
              upgradedLocal.push(local);
            }

            for (const row of rows) {
              if (!row.content || row.content.trim().length < 20) continue;
              const tKey = normalizeCourseTitleKey(row.title);
              if (seenIds.has(row.id) || (tKey && seenTitles.has(tKey))) continue;
              seenIds.add(row.id);
              if (tKey) seenTitles.add(tKey);
              changed = true;
              const detected = detectSubjectFromCourse(row.title || "", row.content);
              const subj =
                detected && detected !== "Médecine Clinique" ? detected : "Médecine Générale";
              upgradedLocal.push({
                id: row.id,
                code: subj.slice(0, 8).toUpperCase(),
                title: row.title || "Cours sans titre",
                subject: subj,
                updatedAt: row.created_at
                  ? formatCourseDate(row.created_at)
                  : "Récent",
                wordCount: row.content.trim().split(/\s+/).filter(Boolean).length,
                content: row.content,
                fileName: row.file_name || undefined,
              });
            }

            if (changed) {
              const merged = filterOutTombstoned("course", upgradedLocal);
              setCourses(merged);
              await persistCoursesSafely(merged);
            }
          }
        }
      } catch {
        // Mode local garanti
      } finally {
        if (mounted) setIsHydrating(false);
      }
    };

    void hydrate();

    const onExternalUpdate = () => {
      if (mounted) {
        setCourses(getSavedCourses());
        refreshCrossLinks();
      }
    };
    window.addEventListener("dawjang_courses_updated", onExternalUpdate);
    window.addEventListener("dawjang_summaries_updated", onExternalUpdate);
    return () => {
      mounted = false;
      window.removeEventListener("dawjang_courses_updated", onExternalUpdate);
      window.removeEventListener("dawjang_summaries_updated", onExternalUpdate);
    };
  }, [refreshCrossLinks]);

  // Matières présentes uniquement dans les cours réels de l'étudiant
  const subjectGroups = useMemo(
    () => groupItemsBySubject(courses, "Médecine Générale"),
    [courses]
  );

  const availableSubjects = useMemo(
    () => ["Tous", ...subjectGroups.map((g) => g.name)],
    [subjectGroups]
  );

  // Sécurité : si la matière filtrée disparaît (après suppression), revenir sur « Tous »
  useEffect(() => {
    if (selectedSubject !== "Tous" && !availableSubjects.includes(selectedSubject)) {
      setSelectedSubject("Tous");
    }
    if (openedFolder && !subjectGroups.some((g) => g.name === openedFolder)) {
      setOpenedFolder(null);
    }
  }, [availableSubjects, selectedSubject, openedFolder, subjectGroups]);

  const readerCourse = useMemo(
    () => courses.find((c) => c.id === readerCourseId) || null,
    [courses, readerCourseId]
  );

  const [masteredCourseIds, setMasteredCourseIds] = useState<string[]>(loadMasteredCourseIds);

  const toggleCourseMastered = useCallback(
    (course: StoredCourse) => {
      const alreadyMastered = masteredCourseIds.includes(course.id);
      const next = alreadyMastered
        ? masteredCourseIds.filter((x) => x !== course.id)
        : [...masteredCourseIds, course.id];
      setMasteredCourseIds(next);
      try {
        localStorage.setItem(MASTERED_COURSES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      if (!alreadyMastered) {
        playDragonSound("click");
        recordStudyAction({
          type: "course_mastered",
          label: course.title,
          subjectKey: course.subject,
        });
      }
    },
    [masteredCourseIds]
  );

  const openCourseReader = useCallback((course: StoredCourse) => {
    setReaderCourseId(course.id);
  }, []);

  const openUploadModal = useCallback((prefillSubject?: string) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setStagedFiles([]);
    setDefaultSubject(prefillSubject && prefillSubject !== "Tous" ? prefillSubject : "");
    setIsUploadModalOpen(true);
  }, []);

  // Extraction d'un fichier avec auto-détection réelle de la matière
  const processSingleStagedItem = useCallback(
    async (item: StagedUploadItem) => {
      setStagedFiles((prev) =>
        prev.map((f) =>
          f.tempId === item.tempId
            ? {
                ...f,
                status: "reading",
                progressPct: 10,
                stageLabel: "Lecture du document…",
                error: undefined,
              }
            : f
        )
      );

      const result = await readFile(item.rawFile, {
        mode: "courses",
        onProgress: (p) => {
          setStagedFiles((prev) =>
            prev.map((f) =>
              f.tempId === item.tempId
                ? {
                    ...f,
                    status: "reading",
                    progressPct: Math.max(12, Math.min(96, p.pct ?? f.progressPct)),
                    stageLabel: p.stage || f.stageLabel,
                  }
                : f
            )
          );
        },
      });

      const trimmed = (result.content || "").trim();
      const wordCount = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;

      if (result.success && trimmed.length >= 30) {
        setStagedFiles((prev) =>
          prev.map((f) => {
            if (f.tempId !== item.tempId) return f;
            const autoDetected = detectSubjectFromCourse(f.title, trimmed);
            const resolvedSubject =
              f.subjectTouched && f.subject.trim()
                ? f.subject.trim()
                : autoDetected && autoDetected !== "Médecine Clinique"
                ? autoDetected
                : f.subject.trim() || "Médecine Générale";

            return {
              ...f,
              status: "ready",
              progressPct: 100,
              stageLabel: "Prêt",
              content: trimmed,
              wordCount,
              pageCount: result.pageCount,
              method: result.extractionMethod,
              subject: resolvedSubject,
              error: undefined,
            };
          })
        );
      } else {
        setStagedFiles((prev) =>
          prev.map((f) =>
            f.tempId === item.tempId
              ? {
                  ...f,
                  status: "error",
                  progressPct: 100,
                  stageLabel: "Échec",
                  content: "",
                  wordCount: 0,
                  error:
                    result.error || "Aucun texte exploitable détecté dans ce fichier.",
                }
              : f
          )
        );
      }
    },
    [readFile]
  );

  const enqueueFiles = useCallback(
    async (incomingFiles: File[], forcedSubject?: string) => {
      if (incomingFiles.length === 0) return;
      const filesToAdd = uploadMode === "single" ? [incomingFiles[0]] : incomingFiles;

      const existingTitlesLower = new Set(
        courses.map((c) => (c.title || "").trim().toLowerCase())
      );
      const alreadyStagedLower = new Set(
        (uploadMode === "single" ? [] : stagedFiles).map((s) =>
          (s.title || "").trim().toLowerCase()
        )
      );

      const explicitSubj = (forcedSubject ?? defaultSubject).trim();
      const baseOffset = uploadMode === "single" ? 0 : stagedFiles.length;

      const newItems: StagedUploadItem[] = filesToAdd.map((file, idx) => {
        const cleanTitle = cleanUploadedFileTitle(file.name);
        const key = cleanTitle.toLowerCase();
        const isDuplicate = existingTitlesLower.has(key) || alreadyStagedLower.has(key);
        alreadyStagedLower.add(key);

        const initialGuess = explicitSubj || detectSubjectFromCourse(cleanTitle, "");
        return {
          tempId: `staged-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          orderIndex: baseOffset + idx + 1,
          rawFile: file,
          fileName: file.name,
          fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
          title: cleanTitle,
          subject:
            explicitSubj ||
            (initialGuess && initialGuess !== "Médecine Clinique"
              ? initialGuess
              : "Médecine Générale"),
          subjectTouched: Boolean(explicitSubj),
          content: "",
          wordCount: 0,
          status: "queued",
          progressPct: 0,
          stageLabel: "En attente…",
          isDuplicate,
        };
      });

      setStagedFiles((prev) =>
        uploadMode === "single"
          ? newItems
          : [...prev, ...newItems].map((it, i) => ({ ...it, orderIndex: i + 1 }))
      );

      const MAX_CONCURRENCY = 2;
      let cursor = 0;
      const runWorker = async () => {
        while (cursor < newItems.length) {
          const current = newItems[cursor++];
          if (current) await processSingleStagedItem(current);
        }
      };
      await Promise.all(
        Array.from({ length: Math.min(MAX_CONCURRENCY, newItems.length) }, () =>
          runWorker()
        )
      );
    },
    [uploadMode, courses, stagedFiles, defaultSubject, processSingleStagedItem]
  );

  // Drag & drop direct n'importe où sur la page Cours
  const handlePageDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes("Files") || isUploadModalOpen) return;
    e.preventDefault();
    pageDragCounter.current += 1;
    setIsPageDragActive(true);
  };

  const handlePageDragLeave = (e: React.DragEvent) => {
    if (isUploadModalOpen) return;
    e.preventDefault();
    pageDragCounter.current = Math.max(0, pageDragCounter.current - 1);
    if (pageDragCounter.current === 0) {
      setIsPageDragActive(false);
    }
  };

  const handlePageDrop = (e: React.DragEvent) => {
    if (isUploadModalOpen) return;
    e.preventDefault();
    pageDragCounter.current = 0;
    setIsPageDragActive(false);
    const list = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    if (list.length === 0) return;
    const prefill = openedFolder || (selectedSubject !== "Tous" ? selectedSubject : "");
    setDefaultSubject(prefill);
    setUploadMode(list.length > 1 ? "bulk" : "single");
    setIsUploadModalOpen(true);
    void enqueueFiles(list, prefill);
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    void enqueueFiles(list);
  };

  const handleDropFiles = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const list = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    void enqueueFiles(list);
  };

  const removeStagedFile = (tempId: string) => {
    setStagedFiles((prev) =>
      prev
        .filter((f) => f.tempId !== tempId)
        .map((item, idx) => ({ ...item, orderIndex: idx + 1 }))
    );
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const updateStagedTitle = (tempId: string, newTitle: string) => {
    setStagedFiles((prev) =>
      prev.map((f) => (f.tempId === tempId ? { ...f, title: newTitle } : f))
    );
  };

  const updateStagedSubject = (tempId: string, newSubject: string) => {
    setStagedFiles((prev) =>
      prev.map((f) =>
        f.tempId === tempId
          ? { ...f, subject: newSubject, subjectTouched: true }
          : f
      )
    );
  };

  const applyDefaultSubjectToAllStaged = () => {
    const subj = defaultSubject.trim();
    if (!subj) return;
    setStagedFiles((prev) =>
      prev.map((f) => ({ ...f, subject: subj, subjectTouched: true }))
    );
  };

  const readyStaged = useMemo(
    () => stagedFiles.filter((f) => f.status === "ready" && f.content.length >= 30),
    [stagedFiles]
  );
  const readingCount = useMemo(
    () => stagedFiles.filter((f) => f.status === "queued" || f.status === "reading").length,
    [stagedFiles]
  );
  const errorCount = useMemo(
    () => stagedFiles.filter((f) => f.status === "error").length,
    [stagedFiles]
  );

  const handleConfirmSaveStagedCourses = async () => {
    if (readyStaged.length === 0 || isSavingBatch) return;
    setIsSavingBatch(true);

    try {
      const existingByTitle = new Map(
        courses.map((c) => [(c.title || "").trim().toLowerCase(), c])
      );

      const stagedCourseEntries = readyStaged.map((item) => {
        const cleanTitle = item.title.trim() || item.fileName;
        const prior = existingByTitle.get(cleanTitle.toLowerCase());
        const subj = item.subject.trim() || prior?.subject || "Médecine Générale";
        const isExistingCloudCourse = Boolean(prior && isCourseUuid(prior.id));
        const courseId = isExistingCloudCourse
          ? prior!.id
          : typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `course-${Date.now()}-${item.orderIndex}`;
        try {
          unTombstoneEntity("course", courseId, cleanTitle);
        } catch {
          // ignore
        }
        const course: StoredCourse = {
          id: courseId,
          code: subj.substring(0, 8).toUpperCase(),
          title: cleanTitle,
          subject: subj,
          updatedAt: "Aujourd'hui",
          wordCount: Math.max(1, item.wordCount),
          content: item.content,
          fileName: item.fileName,
          pageCount: item.pageCount,
        };
        return { course, staged: item, isExistingCloudCourse };
      });

      const createdCourses = stagedCourseEntries.map((e) => e.course);
      const replacedIds = new Set(createdCourses.map((c) => c.id));
      const updated = [
        ...createdCourses,
        ...courses.filter((c) => !replacedIds.has(c.id)),
      ];

      setCourses(updated);
      await persistCoursesSafely(updated);

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const toUpdate = stagedCourseEntries.filter((e) => e.isExistingCloudCourse);
          const toInsert = stagedCourseEntries.filter((e) => !e.isExistingCloudCourse);

          // 1. Mise à jour sur place des cours cloud déjà existants (zéro doublon + PDF ré-archivé sur le même UUID)
          for (const entry of toUpdate) {
            await supabase
              .from("courses")
              .update({
                title: entry.course.title,
                content: entry.course.content.slice(0, 250000),
                file_name: entry.course.fileName || `${entry.course.title}.pdf`,
              })
              .eq("id", entry.course.id)
              .eq("user_id", user.id);

            if (entry.staged.rawFile) {
              void archiveOriginalAndConvertCourse({
                userId: user.id,
                courseId: entry.course.id,
                file: entry.staged.rawFile,
              });
            }
          }

          // 2. Insertion des nouveaux cours avec UUID généré côté client (appariement 1:1 garanti)
          if (toInsert.length > 0) {
            const { error: insertErr } = await supabase.from("courses").insert(
              toInsert.map(({ course }) => ({
                ...(isCourseUuid(course.id) ? { id: course.id } : {}),
                user_id: user.id,
                title: course.title,
                content: course.content.slice(0, 250000),
                file_name: course.fileName || `${course.title}.pdf`,
              }))
            );

            if (!insertErr) {
              for (const entry of toInsert) {
                if (isCourseUuid(entry.course.id) && entry.staged.rawFile) {
                  void archiveOriginalAndConvertCourse({
                    userId: user.id,
                    courseId: entry.course.id,
                    file: entry.staged.rawFile,
                  });
                }
              }
            }
          }
        }
      } catch {
        // IndexedDB déjà sécurisé
      }

      const newlyAdded = readyStaged.filter(
        (item) => !existingByTitle.has((item.title.trim() || item.fileName).toLowerCase())
      );
      if (newlyAdded.length > 0) {
        const first = newlyAdded[0];
        recordStudyAction({
          type: "course_added",
          label:
            newlyAdded.length === 1
              ? first.title.trim() || first.fileName
              : `${newlyAdded.length} nouveaux cours ajoutés`,
          subjectKey: first.subject.trim() || undefined,
        });
      }

      const skippedNote =
        errorCount > 0 ? ` (${errorCount} en erreur ignoré${errorCount > 1 ? "s" : ""})` : "";
      notify.success(
        createdCourses.length === 1
          ? `Cours importé : ${createdCourses[0].title}`
          : `${createdCourses.length} cours importés`,
        `Prêt pour vos synthèses, QCM et cartes mémoire${skippedNote}.`,
        { category: "study" }
      );

      setIsUploadModalOpen(false);
      setStagedFiles([]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Enregistrement impossible.";
      notify.error("Erreur lors de l'enregistrement", msg);
    } finally {
      setIsSavingBatch(false);
    }
  };

  // Sauvegarde d'une édition de titre ou matière (depuis la modale ou le lecteur)
  const saveCourseMetadata = async (courseId: string, nextTitle: string, nextSubject: string) => {
    const cleanTitle = nextTitle.trim();
    const cleanSubject = nextSubject.trim() || "Médecine Générale";
    if (!cleanTitle) return;

    const updated = courses.map((c) =>
      c.id === courseId
        ? {
            ...c,
            title: cleanTitle,
            subject: cleanSubject,
            code: cleanSubject.slice(0, 8).toUpperCase(),
            updatedAt: "Aujourd'hui",
          }
        : c
    );
    setCourses(updated);
    await persistCoursesSafely(updated);

    try {
      await supabase
        .from("courses")
        .update({ title: cleanTitle })
        .eq("id", courseId);
    } catch {
      // Sauvegarde locale effectuée
    }

    notify.success("Cours mis à jour", `« ${cleanTitle} » (${cleanSubject}).`, {
      category: "study",
    });
  };

  const handleDeleteCourses = async (ids: string[], label?: string) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const targets = courses.filter((c) => idSet.has(c.id));

    for (const c of targets) {
      await permanentlyDeleteEntity("course", c.id, c.title);
    }

    const updated = filterOutTombstoned(
      "course",
      courses.filter((c) => !idSet.has(c.id))
    );
    setCourses(updated);
    setSelectedIds((prev) => prev.filter((x) => !idSet.has(x)));
    if (readerCourseId && idSet.has(readerCourseId)) {
      setReaderCourseId(null);
    }
    await persistCoursesSafely(updated);

    notify.warning(
      ids.length === 1 ? "Cours supprimé" : `${ids.length} cours supprimés`,
      label ||
        (targets.length === 1
          ? `« ${targets[0].title} » a été retiré de vos cours.`
          : "Les cours sélectionnés ont été retirés.")
    );
  };

  const handleMoveOrRenameSubject = async (
    targetIds: string[],
    newSubjectName: string,
    successTitle: string
  ) => {
    const cleanSubj = newSubjectName.trim();
    if (!cleanSubj || targetIds.length === 0) return;
    const idSet = new Set(targetIds);
    const updated = courses.map((c) =>
      idSet.has(c.id)
        ? {
            ...c,
            subject: cleanSubj,
            code: cleanSubj.slice(0, 8).toUpperCase(),
          }
        : c
    );
    setCourses(updated);
    await persistCoursesSafely(updated);
    if (openedFolder && folderModalState?.kind === "rename" && openedFolder === folderModalState.oldName) {
      setOpenedFolder(cleanSubj);
    }
    setSelectedIds([]);
    setFolderModalState(null);
    notify.success(successTitle, `${targetIds.length} cours classé${targetIds.length > 1 ? "s" : ""} dans « ${cleanSubj} ».`, {
      category: "study",
    });
  };

  const launchShortcut = (
    course: StoredCourse,
    destination: "/summaries/new" | "/qcm" | "/flashcards" | "/smart-flashcards",
    e?: React.MouseEvent,
    mode?: "objectives_verbatim" | "drive_objective_strategy"
  ) => {
    e?.stopPropagation();
    try {
      localStorage.setItem(
        "hippocampus_active_course_shortcut",
        JSON.stringify(course)
      );
    } catch {
      try {
        localStorage.setItem(
          "hippocampus_active_course_shortcut",
          JSON.stringify({ ...course, content: course.content.slice(0, 120000) })
        );
      } catch {
        // ignore quota
      }
    }
    const modeQuery = mode ? `&mode=${mode}` : "";
    const actionQuery = destination === "/flashcards" ? "&action=create" : "";
    navigate(`${destination}?courseId=${encodeURIComponent(course.id)}${actionQuery}${modeQuery}`);
  };

  const toggleSelectId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const activeSubjectFilter = openedFolder || selectedSubject;

  const filteredCourses = useMemo(() => {
    const q = (searchQuery || "").trim().toLowerCase();
    const list = courses.filter((c) => {
      const matchesSubject =
        activeSubjectFilter === "Tous" ||
        normalizeEntityKey(c.subject) === normalizeEntityKey(activeSubjectFilter);
      const matchesSearch =
        !q ||
        (c.title || "").toLowerCase().includes(q) ||
        (c.subject || "").toLowerCase().includes(q) ||
        (c.content || "").toLowerCase().includes(q);
      return matchesSubject && matchesSearch;
    });

    if (sortMode === "title") {
      return [...list].sort((a, b) => a.title.localeCompare(b.title, "fr"));
    }
    if (sortMode === "length") {
      return [...list].sort((a, b) => (b.wordCount || 0) - (a.wordCount || 0));
    }
    return list;
  }, [courses, activeSubjectFilter, searchQuery, sortMode]);

  const filteredFolders = useMemo(() => {
    const q = (searchQuery || "").trim().toLowerCase();
    if (!q) return subjectGroups;
    return subjectGroups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.items.some((c) => (c.title || "").toLowerCase().includes(q))
    );
  }, [subjectGroups, searchQuery]);

  const readerObjectives = useMemo(
    () => (readerCourse ? extractObjectivesFromCourseText(readerCourse.content || "") : []),
    [readerCourse]
  );

  const showingFoldersGrid = viewMode === "folders" && !openedFolder && !searchQuery.trim();
  const effectiveItemView: "grid" | "list" = viewMode === "list" ? "list" : "grid";

  return (
    <div
      onDragEnter={handlePageDragEnter}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDragLeave={handlePageDragLeave}
      onDrop={handlePageDrop}
      className="relative min-h-full w-full"
    >
      {/* Overlay discret lors d'un glisser-déposer direct sur la page */}
      <AnimatePresence>
        {isPageDragActive && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-6 pointer-events-none"
          >
            <div className="w-full max-w-md rounded-3xl border-2 border-dashed border-primary bg-card/95 p-10 text-center shadow-2xl space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <FileUp className="h-6 w-6" />
              </div>
              <p className="font-display text-lg font-semibold text-foreground">
                Déposez vos cours ici
              </p>
              <p className="text-xs text-muted-foreground">
                PDF, PowerPoint (.pptx, .ppt), Word (.docx) ou images scannées
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Conteneur optiquement centré — zéro répétition de titre sidebar ni compteur de mots */}
      <div className="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-28 space-y-6">
        {/* BARRE SUPÉRIEURE ÉPURÉE : FIL D'ARIANE / VUES / LOUPE DÉROULANTE / + */}
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border/70">
            <div className="flex items-center gap-2.5 min-w-0">
              {openedFolder ? (
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setOpenedFolder(null)}
                    aria-label="Revenir aux dossiers"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-95 cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-foreground truncate">
                      {openedFolder}
                    </h1>
                  </div>
                </div>
              ) : (
                <div
                  role="tablist"
                  aria-label="Mode d'affichage des cours"
                  className="inline-flex items-center rounded-xl border border-border/80 bg-muted/60 p-1"
                >
                  {[
                    { id: "folders" as const, label: "Dossiers", icon: Folder },
                    { id: "grid" as const, label: "Grille", icon: LayoutGrid },
                    { id: "list" as const, label: "Liste", icon: ListIcon },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = viewMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setViewMode(tab.id);
                          if (tab.id !== "folders") setOpenedFolder(null);
                        }}
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer",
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

            <div className="flex items-center gap-2 shrink-0">
              <ExpandableSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Rechercher un cours, une matière…"
                ariaLabel="Rechercher dans vos cours"
                align="right"
              />

              {/* Tri */}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Trier les cours"
                    title="Trier"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border/80 bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground active:scale-[0.97] cursor-pointer"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {sortMode === "recent"
                        ? "Récents"
                        : sortMode === "title"
                        ? "A–Z"
                        : "Longueur"}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44 rounded-xl p-1">
                  {[
                    { id: "recent" as const, label: "Plus récents" },
                    { id: "title" as const, label: "Ordre alphabétique" },
                    { id: "length" as const, label: "Plus complets" },
                  ].map((opt) => (
                    <DropdownMenuItem
                      key={opt.id}
                      onClick={() => setSortMode(opt.id)}
                      className="rounded-lg text-xs cursor-pointer flex items-center justify-between py-2"
                    >
                      <span>{opt.label}</span>
                      {sortMode === opt.id && <Check className="h-3.5 w-3.5 text-primary" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Action directe d'import minimaliste */}
              <Button
                type="button"
                onClick={() =>
                  openUploadModal(openedFolder || (selectedSubject !== "Tous" ? selectedSubject : ""))
                }
                aria-label="Importer un cours"
                title="Importer un cours"
                className="h-9 gap-1.5 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground px-3 text-xs font-semibold transition-colors active:scale-[0.97]"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Ajouter</span>
              </Button>
            </div>
          </div>

          {/* Filtre par matière (uniquement hors vue dossiers) */}
          {!showingFoldersGrid && !openedFolder && availableSubjects.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {availableSubjects.map((subj) => {
                const active = selectedSubject === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSelectedSubject(subj)}
                    className={cn(
                      "inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer",
                      active
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                    )}
                  >
                    <span>{subj}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* CONTENU PRINCIPAL */}
        {isHydrating && courses.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 py-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-32 rounded-2xl border border-border/60 bg-card/60 animate-pulse" />
            ))}
          </div>
        ) : courses.length === 0 ? (
          /* ÉTAT VIDE INITIAL : INVITATION CALME AU PREMIER IMPORT */
          <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center space-y-4">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-muted text-foreground">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Aucun cours importé
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Glissez un PDF, un PowerPoint ou un Word ici pour ouvrir le lecteur fidèle et créer synthèses, QCM ou flashcards.
              </p>
            </div>
            <div className="pt-1">
              <Button
                type="button"
                onClick={() => openUploadModal()}
                className="h-9 gap-2 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground px-4 text-xs font-semibold active:scale-[0.97]"
              >
                <Plus className="h-4 w-4" />
                <span>Importer un cours</span>
              </Button>
            </div>
          </div>
        ) : showingFoldersGrid ? (
          /* VUE DOSSIERS ARCHITECTURALE PAR MATIÈRE / UE (ZÉRO BRUIT VISUEL) */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFolders.map((folder) => {
              const linkedSummariesCount = folder.items.filter((c) =>
                summaryLookup.has(normalizeEntityKey(c.title))
              ).length;
              const previewTitles = folder.items.slice(0, 2).map((c) => c.title);

              return (
                <div
                  key={folder.key}
                  onClick={() => setOpenedFolder(folder.name)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setOpenedFolder(folder.name);
                    }
                  }}
                  className="group relative rounded-2xl border border-border/80 bg-card p-4 sm:p-5 flex flex-col justify-between gap-4 cursor-pointer transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-[0_12px_30px_-16px_rgba(18,22,20,0.18)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
                          <Folder className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <h2 className="font-display text-[15.5px] font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors truncate">
                            {folder.name}
                          </h2>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {folder.items.length} cours
                            {linkedSummariesCount > 0
                              ? ` · ${linkedSummariesCount} synthèse${linkedSummariesCount > 1 ? "s" : ""}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Options pour ${folder.name}`}
                            className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-lg text-muted-foreground opacity-70 group-hover:opacity-100 hover:text-foreground hover:bg-muted transition-[color,background-color,opacity] cursor-pointer"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          onClick={(e) => e.stopPropagation()}
                          className="w-52 rounded-xl p-1"
                        >
                          <DropdownMenuItem
                            onClick={() => openUploadModal(folder.name)}
                            className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                          >
                            <Plus className="h-3.5 w-3.5 text-primary" />
                            Ajouter dans cette matière
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              setFolderModalState({
                                kind: "rename",
                                oldName: folder.name,
                                draft: folder.name,
                              })
                            }
                            className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Renommer
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() =>
                              setFolderModalState({
                                kind: "delete_folder",
                                folderName: folder.name,
                                count: folder.items.length,
                              })
                            }
                            className="rounded-lg text-xs cursor-pointer gap-2 py-2 text-destructive focus:text-destructive focus:bg-destructive/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Supprimer le dossier ({folder.items.length})
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {previewTitles.length > 0 && (
                      <ul className="space-y-1 border-t border-border/50 pt-3">
                        {previewTitles.map((t, i) => (
                          <li
                            key={i}
                            className="truncate text-xs text-muted-foreground/90"
                          >
                            {t}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : filteredCourses.length === 0 ? (
          /* ÉTAT VIDE DE RECHERCHE / FILTRE */
          <div className="rounded-2xl border border-border/80 bg-card px-6 py-14 text-center space-y-3">
            <p className="text-sm font-semibold text-foreground">
              Aucun cours ne correspond à « {searchQuery || activeSubjectFilter} »
            </p>
            <p className="text-xs text-muted-foreground">
              Essayez un autre mot-clé ou réinitialisez vos filtres.
            </p>
            <div className="pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedSubject("Tous");
                  setOpenedFolder(null);
                }}
                className="rounded-xl text-xs"
              >
                Réinitialiser les filtres
              </Button>
            </div>
          </div>
        ) : effectiveItemView === "grid" ? (
          /* VUE GRILLE ÉDITORIALE ÉPURÉE */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCourses.map((course) => {
              const isSelected = selectedIds.includes(course.id);
              const preview = buildCleanCoursePreview(course.content, 130);
              const courseKey = normalizeEntityKey(course.title);
              const linkedSummaryId = summaryLookup.get(courseKey);
              const hasQcm = qcmLessonKeys.has(courseKey);

              return (
                <article
                  key={course.id}
                  onClick={() => openCourseReader(course)}
                  className={cn(
                    "group relative rounded-2xl border bg-card p-4 sm:p-5 flex flex-col justify-between gap-4 cursor-pointer transition-[border-color,box-shadow,background-color,transform] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.99]",
                    isSelected
                      ? "border-primary ring-2 ring-primary/20 bg-primary/[0.03]"
                      : "border-border/80 hover:border-foreground/25 hover:shadow-[0_12px_30px_-16px_rgba(18,22,20,0.16)]"
                  )}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => toggleSelectId(course.id, e)}
                          aria-label={
                            isSelected ? `Désélectionner ${course.title}` : `Sélectionner ${course.title}`
                          }
                          className={cn(
                            "h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-opacity cursor-pointer",
                            isSelected
                              ? "bg-primary border-primary text-primary-foreground opacity-100"
                              : "border-border bg-background opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
                            selectedIds.length > 0 && "opacity-100"
                          )}
                        >
                          {isSelected && <Check className="h-3 w-3" />}
                        </button>
                        <span className="text-xs font-medium text-muted-foreground truncate">
                          {course.subject}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <DropdownMenu modal={false}>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Actions pour ${course.title}`}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            onClick={(e) => e.stopPropagation()}
                            className="w-52 rounded-xl p-1"
                          >
                            <DropdownMenuItem
                              onClick={() => openCourseReader(course)}
                              className="rounded-lg text-xs font-medium cursor-pointer gap-2 py-2"
                            >
                              <BookOpen className="h-3.5 w-3.5 text-primary" />
                              Lire le cours
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingCourse(course);
                                setEditTitleDraft(course.title);
                                setEditSubjectDraft(course.subject);
                              }}
                              className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Renommer / Matière
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={(e) =>
                                launchShortcut(course, "/summaries/new", e, "objectives_verbatim")
                              }
                              className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                            >
                              <FileText className="h-3.5 w-3.5 text-primary" />
                              Créer une synthèse
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={(e) => launchShortcut(course, "/qcm", e)}
                              className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                            >
                              <CheckSquare className="h-3.5 w-3.5 text-primary" />
                              Générer des QCM
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={(e) => launchShortcut(course, "/flashcards", e)}
                              className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                            >
                              <Layers className="h-3.5 w-3.5 text-primary" />
                              Flashcards (FSRS-6)
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={(e) => launchShortcut(course, "/smart-flashcards", e)}
                              className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                            >
                              <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                              Smart Flashcards
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => void handleDeleteCourses([course.id])}
                              className="rounded-lg text-xs cursor-pointer gap-2 py-2 text-destructive focus:text-destructive focus:bg-destructive/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Supprimer
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="font-display text-[15.5px] font-semibold tracking-tight text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-2">
                        {course.title}
                      </h3>
                      {preview && (
                        <p className="hidden sm:block text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                          {preview}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border/50 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[11.5px] text-muted-foreground/80 tabular-nums">
                      {formatCourseDate(course.updatedAt)}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {linkedSummaryId && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/summary/${linkedSummaryId}`);
                          }}
                          className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-medium hover:bg-primary/20 transition-colors cursor-pointer"
                          title="Ouvrir la synthèse liée"
                        >
                          Synthèse
                        </button>
                      )}
                      {hasQcm && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate("/qcm");
                          }}
                          className="px-2 py-0.5 rounded-md bg-muted text-foreground/80 text-[11px] font-medium hover:bg-muted/80 transition-colors cursor-pointer"
                          title="Séries QCM liées"
                        >
                          QCM
                        </button>
                      )}
                      {!linkedSummaryId && !hasQcm && (
                        <button
                          type="button"
                          onClick={(e) =>
                            launchShortcut(course, "/summaries/new", e, "objectives_verbatim")
                          }
                          className="text-[11.5px] font-medium text-muted-foreground group-hover:text-primary transition-colors cursor-pointer"
                        >
                          Synthétiser
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* VUE LISTE DENSE FAÇON LINEAR / READWISE */
          <div className="rounded-2xl border border-border/80 bg-card divide-y divide-border/70 overflow-hidden">
            {filteredCourses.map((course) => {
              const isSelected = selectedIds.includes(course.id);
              const courseKey = normalizeEntityKey(course.title);
              const linkedSummaryId = summaryLookup.get(courseKey);
              const hasQcm = qcmLessonKeys.has(courseKey);

              return (
                <div
                  key={course.id}
                  onClick={() => openCourseReader(course)}
                  className={cn(
                    "group flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 cursor-pointer transition-colors",
                    isSelected ? "bg-primary/[0.04]" : "hover:bg-muted/40"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={(e) => toggleSelectId(course.id, e)}
                      aria-label={
                        isSelected ? `Désélectionner ${course.title}` : `Sélectionner ${course.title}`
                      }
                      className={cn(
                        "h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-opacity cursor-pointer",
                        isSelected
                          ? "bg-primary border-primary text-primary-foreground opacity-100"
                          : "border-border bg-background opacity-40 group-hover:opacity-100"
                      )}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                          {course.title}
                        </h3>
                        {linkedSummaryId && (
                          <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10.5px] font-medium shrink-0">
                            Synthèse
                          </span>
                        )}
                        {hasQcm && (
                          <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10.5px] font-medium shrink-0">
                            QCM
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {course.subject} · {formatCourseDate(course.updatedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(e) =>
                        launchShortcut(course, "/summaries/new", e, "objectives_verbatim")
                      }
                      className="hidden md:inline-flex h-8 rounded-lg text-xs text-muted-foreground hover:text-foreground"
                    >
                      Synthèse
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(e) => launchShortcut(course, "/qcm", e)}
                      className="hidden md:inline-flex h-8 rounded-lg text-xs text-muted-foreground hover:text-foreground"
                    >
                      QCM
                    </Button>

                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Options pour ${course.title}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        onClick={(e) => e.stopPropagation()}
                        className="w-52 rounded-xl p-1"
                      >
                        <DropdownMenuItem
                          onClick={() => openCourseReader(course)}
                          className="rounded-lg text-xs font-medium cursor-pointer gap-2 py-2"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-primary" />
                          Lire le cours
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            setEditingCourse(course);
                            setEditTitleDraft(course.title);
                            setEditSubjectDraft(course.subject);
                          }}
                          className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Renommer / Matière
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={(e) =>
                            launchShortcut(course, "/summaries/new", e, "objectives_verbatim")
                          }
                          className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                        >
                          <FileText className="h-3.5 w-3.5 text-primary" />
                          Créer une synthèse
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={(e) => launchShortcut(course, "/qcm", e)}
                          className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                        >
                          <CheckSquare className="h-3.5 w-3.5 text-primary" />
                          Générer des QCM
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={(e) => launchShortcut(course, "/flashcards", e)}
                          className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                        >
                          <Layers className="h-3.5 w-3.5 text-primary" />
                          Flashcards (FSRS-6)
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={(e) => launchShortcut(course, "/smart-flashcards", e)}
                          className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                        >
                          <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                          Smart Flashcards
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => void handleDeleteCourses([course.id])}
                          className="rounded-lg text-xs cursor-pointer gap-2 py-2 text-destructive focus:text-destructive focus:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Supprimer
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* BARRE FLOTTANTE DE SÉLECTION MULTIPLE */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 left-1/2 -translate-x-1/2 z-40 flex flex-wrap w-[calc(100vw-1.5rem)] sm:w-auto sm:flex-nowrap items-center justify-between sm:justify-center gap-1.5 sm:gap-2 rounded-2xl border border-border bg-card/95 backdrop-blur-md px-3 sm:px-4 py-2.5 shadow-xl"
          >
            <span className="text-xs font-semibold text-foreground tabular-nums pr-1">
              {selectedIds.length}
              <span className="hidden sm:inline">
                {" "}sélectionné{selectedIds.length > 1 ? "s" : ""}
              </span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === filteredCourses.length
                    ? []
                    : filteredCourses.map((c) => c.id)
                )
              }
              className="h-8 rounded-lg text-xs"
            >
              {selectedIds.length === filteredCourses.length ? "Aucun" : "Tout"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setFolderModalState({
                  kind: "move_bulk",
                  ids: selectedIds,
                  draft: "",
                })
              }
              className="h-8 gap-1.5 rounded-lg text-xs"
            >
              <FolderInput className="h-3.5 w-3.5" />
              <span>Classer</span>
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => void handleDeleteCourses(selectedIds)}
              className="h-8 gap-1.5 rounded-lg text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Supprimer</span>
            </Button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              aria-label="Fermer la sélection"
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =====================================================================
          LECTEUR IMMERSIF DE COURS (FLOU D'ARRIÈRE-PLAN, RECONSTRUCTION FIDÈLE)
         ===================================================================== */}
      <CourseDocumentReader
        course={readerCourse}
        objectives={readerObjectives}
        isMastered={readerCourse ? masteredCourseIds.includes(readerCourse.id) : false}
        onClose={() => setReaderCourseId(null)}
        onSaveMetadata={saveCourseMetadata}
        onDelete={(id) => void handleDeleteCourses([id])}
        onToggleMastered={() => {
          if (readerCourse) toggleCourseMastered(readerCourse);
        }}
        onLaunchSummary={(e) => {
          if (readerCourse)
            launchShortcut(readerCourse, "/summaries/new", e, "objectives_verbatim");
        }}
        onLaunchQcm={(e) => {
          if (readerCourse) launchShortcut(readerCourse, "/qcm", e);
        }}
        onLaunchRemFlashcards={(e) => {
          if (readerCourse) launchShortcut(readerCourse, "/flashcards", e);
        }}
        onLaunchFlashcards={(e) => {
          if (readerCourse) launchShortcut(readerCourse, "/smart-flashcards", e);
        }}
      />

      {/* =====================================================================
          MODALE RAPIDE : RENOMMER / CHANGER LA MATIÈRE D'UN COURS
         ===================================================================== */}
      <Dialog
        open={Boolean(editingCourse)}
        onOpenChange={(open) => {
          if (!open) setEditingCourse(null);
        }}
      >
        <DialogContent className="sm:max-w-[440px] rounded-2xl border border-border bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-semibold">
              Modifier le cours
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ajustez le titre ou la matière pour garder vos dossiers bien organisés.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-2">
            <div className="space-y-1.5">
              <label htmlFor="library-edit-title" className="text-xs font-medium text-foreground">Titre du cours</label>
              <Input
                id="library-edit-title"
                name="courseTitle"
                value={editTitleDraft}
                onChange={(e) => setEditTitleDraft(e.target.value)}
                placeholder="Ex : Hémophilie et troubles de l'hémostase"
                className="h-10 text-sm rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="library-edit-subject" className="text-xs font-medium text-foreground">Matière / Unité d&apos;enseignement</label>
              <Input
                id="library-edit-subject"
                name="courseSubject"
                value={editSubjectDraft}
                onChange={(e) => setEditSubjectDraft(e.target.value)}
                list="dawjang-subjects-datalist"
                placeholder="Ex : Hématologie"
                className="h-10 text-sm rounded-xl"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditingCourse(null)}>
              Annuler
            </Button>
            <Button
              disabled={!editTitleDraft.trim()}
              onClick={async () => {
                if (!editingCourse) return;
                await saveCourseMetadata(
                  editingCourse.id,
                  editTitleDraft,
                  editSubjectDraft
                );
                setEditingCourse(null);
              }}
            >
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =====================================================================
          MODALE DOSSIER : RENOMMER, CLASSER EN MASSE OU SUPPRIMER UN DOSSIER
         ===================================================================== */}
      <Dialog
        open={Boolean(folderModalState)}
        onOpenChange={(open) => {
          if (!open) setFolderModalState(null);
        }}
      >
        <DialogContent className="sm:max-w-[420px] rounded-2xl border border-border bg-card">
          {folderModalState?.kind === "delete_folder" ? (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-lg font-semibold">
                  Supprimer le dossier « {folderModalState.folderName} » ?
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Les {folderModalState.count} cours de cette matière seront définitivement retirés de votre bibliothèque.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="pt-2">
                <Button variant="ghost" onClick={() => setFolderModalState(null)}>
                  Annuler
                </Button>
                <Button
                  variant="destructive"
                  onClick={async () => {
                    const targetIds = courses
                      .filter(
                        (c) =>
                          normalizeEntityKey(c.subject) ===
                          normalizeEntityKey(folderModalState.folderName)
                      )
                      .map((c) => c.id);
                    const fname = folderModalState.folderName;
                    setFolderModalState(null);
                    await handleDeleteCourses(
                      targetIds,
                      `Le dossier « ${fname} » a été supprimé.`
                    );
                  }}
                >
                  Supprimer ({folderModalState.count})
                </Button>
              </DialogFooter>
            </>
          ) : folderModalState ? (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-lg font-semibold">
                  {folderModalState.kind === "rename"
                    ? "Renommer la matière"
                    : `Classer ${folderModalState.ids.length} cours`}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {folderModalState.kind === "rename"
                    ? `Tous les cours de « ${folderModalState.oldName} » seront déplacés sous ce nom.`
                    : "Choisissez une matière existante ou saisissez un nouveau dossier."}
                </DialogDescription>
              </DialogHeader>
              <div className="py-2">
                <Input
                  value={folderModalState.draft}
                  onChange={(e) =>
                    setFolderModalState({ ...folderModalState, draft: e.target.value })
                  }
                  list="dawjang-subjects-datalist"
                  placeholder="Ex : Cardiologie, Hématologie…"
                  className="h-10 text-sm rounded-xl"
                />
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setFolderModalState(null)}>
                  Annuler
                </Button>
                <Button
                  disabled={!folderModalState.draft.trim()}
                  onClick={async () => {
                    if (folderModalState.kind === "rename") {
                      const ids = courses
                        .filter(
                          (c) =>
                            normalizeEntityKey(c.subject) ===
                            normalizeEntityKey(folderModalState.oldName)
                        )
                        .map((c) => c.id);
                      await handleMoveOrRenameSubject(
                        ids,
                        folderModalState.draft,
                        "Matière renommée"
                      );
                    } else {
                      await handleMoveOrRenameSubject(
                        folderModalState.ids,
                        folderModalState.draft,
                        "Cours classés"
                      );
                    }
                  }}
                >
                  Confirmer
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* =====================================================================
          MODALE D'IMPORTATION DE COURS (100% THÈMES STUDIO)
         ===================================================================== */}
      <Dialog open={isUploadModalOpen} onOpenChange={setIsUploadModalOpen}>
        <DialogContent className="sm:max-w-[680px] max-h-[88dvh] flex flex-col p-0 overflow-hidden rounded-2xl border border-border bg-card gap-0">
          <DialogHeader className="px-4 sm:px-6 pt-5 pb-4 border-b border-border/80 shrink-0">
            <DialogTitle className="font-display text-lg font-semibold tracking-tight">
              Importer des cours
            </DialogTitle>
            <DialogDescription className="text-xs">
              PDF (texte ou scannés), PowerPoint (.pptx, .ppt), Word (.docx) ou images. La matière est détectée automatiquement après lecture.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-4 sm:px-6 py-4 flex-1 min-h-0 overflow-y-auto bg-background/40">
            {/* Mode + Matière optionnelle */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="sm:col-span-5 inline-flex rounded-xl border border-border bg-muted/60 p-1">
                {[
                  { id: "bulk" as const, label: "Import multiple" },
                  { id: "single" as const, label: "Fichier unique" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setUploadMode(m.id)}
                    className={cn(
                      "flex-1 rounded-lg py-1.5 px-2.5 text-xs font-medium transition-colors cursor-pointer",
                      uploadMode === m.id
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="sm:col-span-7 flex items-center gap-2">
                <Input
                  value={defaultSubject}
                  onChange={(e) => setDefaultSubject(e.target.value)}
                  list="dawjang-subjects-datalist"
                  placeholder="Matière (laisser vide pour auto-détection)"
                  className="h-9 text-xs bg-card rounded-xl"
                />
                {stagedFiles.length > 0 && defaultSubject.trim() && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyDefaultSubjectToAllStaged}
                    className="h-9 shrink-0 text-xs rounded-xl"
                  >
                    Appliquer
                  </Button>
                )}
              </div>
            </div>

            {/* Zone Drag & Drop (disparaît en mode fichier unique dès qu'un fichier est chargé) */}
            {!(uploadMode === "single" && stagedFiles.length > 0) && (
              <label
                htmlFor="library-course-upload"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={handleDropFiles}
                className={cn(
                  "group cursor-pointer flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition-colors",
                  isDraggingOver
                    ? "border-primary bg-primary/[0.06]"
                    : "border-border hover:border-primary/60 bg-card"
                )}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary mb-2.5 transition-transform group-hover:scale-105">
                  <FileUp className="h-5 w-5" />
                </div>
                <span className="text-sm font-semibold text-foreground">
                  {uploadMode === "bulk"
                    ? "Glissez vos fichiers ici ou cliquez pour parcourir"
                    : "Déposez votre cours ici ou cliquez pour parcourir"}
                </span>
                <span className="text-xs text-muted-foreground mt-1">
                  PDF, PPTX, PPT, DOCX, DOC, ODT, RTF, TXT ou images
                </span>
                <input
                  id="library-course-upload"
                  name="courseFiles"
                  ref={fileInputRef}
                  type="file"
                  multiple={uploadMode === "bulk"}
                  accept={ACCEPTED_FILE_EXTENSIONS}
                  onChange={handleFilesSelected}
                  className="hidden"
                />
              </label>
            )}

            {/* File d'extraction en temps réel */}
            {stagedFiles.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-semibold text-foreground">
                      {stagedFiles.length} fichier{stagedFiles.length > 1 ? "s" : ""}
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      · {readyStaged.length} prêt{readyStaged.length > 1 ? "s" : ""}
                    </span>
                    {readingCount > 0 && (
                      <span className="text-primary">· {readingCount} en cours</span>
                    )}
                    {errorCount > 0 && (
                      <span className="text-destructive">· {errorCount} en erreur</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setStagedFiles([]);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    disabled={readingCount > 0}
                    className="text-xs text-muted-foreground hover:text-destructive disabled:opacity-40 cursor-pointer"
                  >
                    Tout retirer
                  </button>
                </div>

                <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                  {stagedFiles.map((file) => {
                    const isBusy = file.status === "reading" || file.status === "queued";
                    const isErr = file.status === "error";
                    return (
                      <div
                        key={file.tempId}
                        className={cn(
                          "rounded-xl border p-3 bg-card space-y-2 transition-colors",
                          isErr
                            ? "border-destructive/40 bg-destructive/[0.03]"
                            : file.isDuplicate
                            ? "border-amber-500/40 bg-amber-500/[0.03]"
                            : "border-border"
                        )}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                              ) : isErr ? (
                                <XCircle className="h-3.5 w-3.5 text-destructive" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              )}
                            </span>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5">
                                <Input
                                  value={file.title}
                                  onChange={(e) => updateStagedTitle(file.tempId, e.target.value)}
                                  className="h-7 text-xs font-medium rounded-lg"
                                />
                                {file.isDuplicate && !isErr && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300 shrink-0">
                                    <AlertTriangle className="h-2.5 w-2.5" /> Mise à jour
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                                <span className="inline-flex items-center gap-1 truncate max-w-[190px]">
                                  <File className="h-3 w-3 shrink-0" />
                                  {file.fileName}
                                </span>
                                <span>· {file.fileSizeKb} Ko</span>
                                {file.status === "ready" && (
                                  <>
                                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                      · {file.wordCount.toLocaleString("fr-FR")} mots
                                    </span>
                                    {file.method && (
                                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-foreground">
                                        {METHOD_BADGE[file.method] || file.method}
                                      </span>
                                    )}
                                  </>
                                )}
                                {isBusy && <span className="text-primary">· {file.stageLabel}</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <Input
                              value={file.subject}
                              onChange={(e) => updateStagedSubject(file.tempId, e.target.value)}
                              list="dawjang-subjects-datalist"
                              className="h-7 w-32 text-xs rounded-lg"
                            />
                            {isErr && (
                              <button
                                type="button"
                                onClick={() => void processSingleStagedItem(file)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-muted px-2 text-[11px] font-medium text-foreground hover:border-primary hover:text-primary cursor-pointer"
                              >
                                <RotateCw className="h-3 w-3" />
                                <span>Réessayer</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeStagedFile(file.tempId)}
                              aria-label={`Retirer ${file.fileName}`}
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {isBusy && (
                          <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full bg-primary transition-[width] duration-300"
                              style={{ width: `${Math.max(8, file.progressPct)}%` }}
                            />
                          </div>
                        )}

                        {isErr && file.error && (
                          <p className="text-[11px] text-destructive leading-snug pl-9">
                            {file.error}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-3.5 border-t border-border/80 bg-card flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs text-muted-foreground hidden sm:inline">
              {readingCount > 0
                ? `Extraction en cours (${readingCount} restant${readingCount > 1 ? "s" : ""})…`
                : errorCount > 0
                ? "Les fichiers en erreur seront ignorés."
                : "Prêt à enregistrer."}
            </span>

            <div className="flex items-center gap-2 ml-auto">
              <Button variant="ghost" onClick={() => setIsUploadModalOpen(false)}>
                Annuler
              </Button>
              <Button
                onClick={handleConfirmSaveStagedCourses}
                disabled={readyStaged.length === 0 || readingCount > 0 || isSavingBatch}
                className="gap-1.5 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground"
              >
                {isSavingBatch ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>
                  Enregistrer{readyStaged.length > 0 ? ` (${readyStaged.length})` : ""}
                </span>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Datalist partagé pour l'autocomplétion des matières médicales */}
      <datalist id="dawjang-subjects-datalist">
        {Array.from(
          new Set([
            ...subjectGroups.map((g) => g.name),
            ...COMPREHENSIVE_MEDICAL_SUBJECTS.filter(
              (s) => s !== "Tous" && !s.startsWith("Auto-")
            ),
          ])
        ).map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
