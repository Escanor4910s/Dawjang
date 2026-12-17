// src/pages/Library.tsx
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { get as idbGet, set as idbSet } from "idb-keyval";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import {
  Plus,
  FileUp,
  Search,
  Trash2,
  CheckSquare,
  FileText,
  Layers,
  LayoutGrid,
  List as ListIcon,
  Folder,
  FolderOpen,
  CheckCircle2,
  AlertTriangle,
  File,
  BookOpen,
  Target,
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
  Award,
} from "lucide-react";
import { extractObjectivesFromCourseText } from "@/lib/summaryEngine";
import { detectSubjectFromCourse, COMPREHENSIVE_MEDICAL_SUBJECTS } from "@/lib/disciplineProfileEngine";
import { getLocalSummaries } from "@/lib/summaryStorage";
import {
  buildCleanCoursePreview,
  cleanUploadedFileTitle,
  estimateReadingMinutes,
  groupItemsBySubject,
  normalizeEntityKey,
} from "@/lib/studioLibraryHelpers";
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

export function formatCourseDate(dateStr?: string): string {
  if (!dateStr) return "Aujourd'hui";
  const trimmed = dateStr.trim();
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
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [selectedSubject, setSelectedSubject] = useState("Tous");
  const [openedFolder, setOpenedFolder] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Drag & drop pleine page
  const [isPageDragActive, setIsPageDragActive] = useState(false);
  const pageDragCounter = useRef(0);

  // Lecteur / Inspecteur de cours intégré
  const [readerCourseId, setReaderCourseId] = useState<string | null>(null);
  const [readerSearch, setReaderSearch] = useState("");
  const [readerEditingMeta, setReaderEditingMeta] = useState(false);
  const [readerDraftTitle, setReaderDraftTitle] = useState("");
  const [readerDraftSubject, setReaderDraftSubject] = useState("");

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
          const { data } = await supabase
            .from("courses")
            .select("id, title, content, file_name, created_at")
            .eq("user_id", authData.user.id)
            .order("created_at", { ascending: false });

          if (data && data.length > 0 && mounted) {
            const existingByTitle = new Map(
              localLoaded.map((c) => [normalizeEntityKey(c.title), c])
            );
            const remoteCourses: StoredCourse[] = [];
            for (const row of data as Array<{
              id: string;
              title: string;
              content: string;
              file_name?: string | null;
              created_at?: string | null;
            }>) {
              if (!row.content || row.content.trim().length < 20) continue;
              const titleKey = normalizeEntityKey(row.title);
              if (existingByTitle.has(titleKey)) continue;
              const detected = detectSubjectFromCourse(row.title || "", row.content);
              const subj =
                detected && detected !== "Médecine Clinique" ? detected : "Médecine Générale";
              remoteCourses.push({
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

            if (remoteCourses.length > 0) {
              const merged = filterOutTombstoned(
                "course",
                mergeCourseLists(localLoaded, remoteCourses)
              );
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

  const totalLibraryWords = useMemo(
    () => courses.reduce((sum, c) => sum + (c.wordCount || 0), 0),
    [courses]
  );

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
    setReaderSearch("");
    setReaderEditingMeta(false);
    setReaderDraftTitle(course.title);
    setReaderDraftSubject(course.subject);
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

      const createdCourses: StoredCourse[] = readyStaged.map((item) => {
        const cleanTitle = item.title.trim() || item.fileName;
        const prior = existingByTitle.get(cleanTitle.toLowerCase());
        const subj = item.subject.trim() || prior?.subject || "Médecine Générale";
        const courseId = prior ? prior.id : `course-${Date.now()}-${item.orderIndex}`;
        try {
          unTombstoneEntity("course", courseId, cleanTitle);
        } catch {
          // ignore
        }
        return {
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
      });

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
          await supabase.from("courses").insert(
            createdCourses.map((c) => ({
              user_id: user.id,
              title: c.title,
              content: c.content.slice(0, 250000),
              file_name: c.fileName || `${c.title}.pdf`,
            }))
          );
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
    destination: "/summaries/new" | "/quiz" | "/smart-flashcards",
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
    navigate(`${destination}?courseId=${encodeURIComponent(course.id)}${modeQuery}`);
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

  // Extraits filtrés dans le lecteur de cours
  const readerParagraphs = useMemo(() => {
    if (!readerCourse?.content) return [];
    const blocks = readerCourse.content
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean);
    const q = readerSearch.trim().toLowerCase();
    if (!q) return blocks;
    return blocks.filter((b) => b.toLowerCase().includes(q));
  }, [readerCourse, readerSearch]);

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
              <p className="font-serif text-xl font-semibold text-foreground">
                Déposez vos cours ici
              </p>
              <p className="text-xs text-muted-foreground">
                PDF, PowerPoint (.pptx, .ppt), Word (.docx) ou images scannées
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Conteneur optiquement centré quel que soit l'état de la sidebar */}
      <div className="mx-auto w-full max-w-[1120px] px-4 sm:px-6 lg:px-8 py-7 sm:py-9 pb-28 space-y-7">
        {/* EN-TÊTE SOBRE ET AUTORITAIRE */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-border/70">
          <div className="space-y-1.5 min-w-0">
            {openedFolder ? (
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setOpenedFolder(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Toutes les matières</span>
                </button>
                <h1 className="font-serif text-2xl sm:text-[30px] font-semibold tracking-tight text-foreground leading-tight truncate">
                  {openedFolder}
                </h1>
              </div>
            ) : (
              <h1 className="font-serif text-2xl sm:text-[30px] font-semibold tracking-tight text-foreground leading-tight">
                Cours
              </h1>
            )}
            <p className="text-sm text-muted-foreground tabular-nums">
              {openedFolder
                ? `${filteredCourses.length} cours dans cette matière`
                : `${courses.length} cours · ${subjectGroups.length} matière${
                    subjectGroups.length > 1 ? "s" : ""
                  } · ${totalLibraryWords.toLocaleString("fr-FR")} mots`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              onClick={() =>
                openUploadModal(openedFolder || (selectedSubject !== "Tous" ? selectedSubject : ""))
              }
              className="h-10 gap-2 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground px-4 text-xs font-semibold transition-colors active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Importer un cours</span>
            </Button>
          </div>
        </header>

        {/* BARRE DE CONTRÔLE UNIFIÉE : RECHERCHE, TRI & VUE */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un cours, un concept, une matière…"
                className="h-10 pl-10 pr-8 text-sm rounded-xl border-border/80 bg-card focus-visible:ring-primary/25"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Effacer la recherche"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              {/* Tri */}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-border/80 bg-card text-xs font-medium text-muted-foreground hover:text-foreground hover:border-border transition-colors cursor-pointer"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {sortMode === "recent"
                        ? "Récents"
                        : sortMode === "title"
                        ? "Titre A–Z"
                        : "Longueur"}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44 rounded-xl p-1">
                  {[
                    { id: "recent" as const, label: "Plus récents" },
                    { id: "title" as const, label: "Ordre alphabétique" },
                    { id: "length" as const, label: "Plus volumineux" },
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

              {/* Sélecteur de vue : Dossiers / Grille / Liste */}
              <div
                role="tablist"
                aria-label="Mode d'affichage des cours"
                className="inline-flex items-center rounded-xl border border-border/80 bg-muted/60 p-1"
              >
                {[
                  { id: "folders" as const, label: "Matières", icon: Folder },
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
                        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "bg-card text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="hidden md:inline">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Filtre par matière (uniquement matières réelles, hors vue dossiers) */}
          {!showingFoldersGrid && !openedFolder && availableSubjects.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {availableSubjects.map((subj) => {
                const active = selectedSubject === subj;
                const count =
                  subj === "Tous"
                    ? courses.length
                    : subjectGroups.find((g) => g.name === subj)?.items.length || 0;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSelectedSubject(subj)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer",
                      active
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                    )}
                  >
                    <span>{subj}</span>
                    <span
                      className={cn(
                        "font-mono text-[10.5px] tabular-nums",
                        active ? "text-background/75" : "text-muted-foreground/75"
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* CONTENU PRINCIPAL */}
        {isHydrating && courses.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <Loader2 className="h-6 w-6 text-primary animate-spin mx-auto" />
            <p className="text-sm text-muted-foreground">Chargement de vos cours…</p>
          </div>
        ) : courses.length === 0 ? (
          /* ÉTAT VIDE INITIAL : INVITATION CALME AU PREMIER IMPORT */
          <div className="rounded-3xl border border-dashed border-border bg-card/60 px-6 py-16 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-foreground">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Votre bibliothèque de cours est vide
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Glissez un PDF, un PowerPoint ou un document Word ici pour centraliser vos leçons et générer synthèses, QCM et cartes mémoire en un clic.
              </p>
            </div>
            <div className="pt-1">
              <Button
                type="button"
                onClick={() => openUploadModal()}
                className="h-10 gap-2 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground px-5 text-xs font-semibold"
              >
                <FileUp className="h-4 w-4" />
                <span>Importer mon premier cours</span>
              </Button>
            </div>
          </div>
        ) : showingFoldersGrid ? (
          /* VUE DOSSIERS PAR MATIÈRE / UE */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFolders.map((folder) => {
              const linkedSummariesCount = folder.items.filter((c) =>
                summaryLookup.has(normalizeEntityKey(c.title))
              ).length;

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
                  className="group rounded-2xl border border-border/80 bg-card p-5 flex flex-col justify-between gap-4 cursor-pointer transition-[border-color,box-shadow,transform] duration-200 hover:border-primary/45 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted/80 text-foreground group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                        <FolderOpen className="h-5 w-5" />
                      </div>

                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Options pour ${folder.name}`}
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
                            onClick={() => openUploadModal(folder.name)}
                            className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                          >
                            <Plus className="h-3.5 w-3.5 text-primary" />
                            Importer dans cette matière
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
                            Renommer la matière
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

                    <div>
                      <h2 className="font-serif text-lg font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                        {folder.name}
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                        {folder.items.length} cours · ~{folder.readingMinutes} min de lecture
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="tabular-nums">
                      {folder.totalWords.toLocaleString("fr-FR")} mots
                    </span>
                    {linkedSummariesCount > 0 ? (
                      <span className="text-primary font-medium tabular-nums">
                        {linkedSummariesCount} synthèse{linkedSummariesCount > 1 ? "s" : ""}
                      </span>
                    ) : (
                      <span>Ouvrir</span>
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
              const readMin = estimateReadingMinutes(course.wordCount);
              const preview = buildCleanCoursePreview(course.content, 145);
              const courseKey = normalizeEntityKey(course.title);
              const linkedSummaryId = summaryLookup.get(courseKey);
              const hasQcm = qcmLessonKeys.has(courseKey);

              return (
                <article
                  key={course.id}
                  onClick={() => openCourseReader(course)}
                  className={cn(
                    "group relative rounded-2xl border bg-card p-5 flex flex-col justify-between gap-4 cursor-pointer transition-[border-color,box-shadow,background-color] duration-200",
                    isSelected
                      ? "border-primary ring-2 ring-primary/20 bg-primary/[0.03]"
                      : "border-border/80 hover:border-primary/45 hover:shadow-md"
                  )}
                >
                  <div className="space-y-3">
                    {/* Ligne supérieure : sélection discrète + matière + menu ••• */}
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
                        <span className="text-[11px] text-muted-foreground/80 tabular-nums">
                          {formatCourseDate(course.updatedAt)}
                        </span>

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
                              onClick={(e) => launchShortcut(course, "/quiz", e)}
                              className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                            >
                              <CheckSquare className="h-3.5 w-3.5 text-primary" />
                              Générer des QCM
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={(e) => launchShortcut(course, "/smart-flashcards", e)}
                              className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                            >
                              <Layers className="h-3.5 w-3.5 text-primary" />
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

                    {/* Titre & extrait lisible */}
                    <div className="space-y-1.5">
                      <h3 className="font-serif text-[17px] font-semibold text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-2">
                        {course.title}
                      </h3>
                      {preview && (
                        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                          {preview}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Pied calme : métadonnées + signaux vivants + action discrète au survol */}
                  <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-muted-foreground tabular-nums min-w-0">
                      <span>{(course.wordCount || 0).toLocaleString("fr-FR")} mots</span>
                      <span className="text-border">·</span>
                      <span>~{readMin} min</span>
                    </div>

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
              const readMin = estimateReadingMinutes(course.wordCount);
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
                      <p className="text-xs text-muted-foreground truncate tabular-nums mt-0.5">
                        {course.subject} · {(course.wordCount || 0).toLocaleString("fr-FR")} mots · ~{readMin} min · {formatCourseDate(course.updatedAt)}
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
                      onClick={(e) => launchShortcut(course, "/quiz", e)}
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
                          onClick={(e) => launchShortcut(course, "/quiz", e)}
                          className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                        >
                          <CheckSquare className="h-3.5 w-3.5 text-primary" />
                          Générer des QCM
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={(e) => launchShortcut(course, "/smart-flashcards", e)}
                          className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                        >
                          <Layers className="h-3.5 w-3.5 text-primary" />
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
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-2xl border border-border bg-card/95 backdrop-blur-md px-4 py-2.5 shadow-xl"
          >
            <span className="text-xs font-semibold text-foreground tabular-nums pr-1">
              {selectedIds.length} sélectionné{selectedIds.length > 1 ? "s" : ""}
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
          LECTEUR & INSPECTEUR DE COURS INTÉGRÉ (65ch SERENE READING)
         ===================================================================== */}
      <Dialog
        open={Boolean(readerCourse)}
        onOpenChange={(open) => {
          if (!open) setReaderCourseId(null);
        }}
      >
        <DialogContent className="sm:max-w-[780px] max-h-[88dvh] flex flex-col p-0 overflow-hidden rounded-2xl border border-border bg-card gap-0">
          {readerCourse && (
            <>
              <DialogHeader className="px-6 pt-5 pb-4 border-b border-border/80 space-y-3 shrink-0">
                <div className="flex items-start justify-between gap-3 pr-8">
                  <div className="min-w-0 flex-1 space-y-1">
                    {readerEditingMeta ? (
                      <div className="space-y-2 pt-0.5">
                        <Input
                          value={readerDraftTitle}
                          onChange={(e) => setReaderDraftTitle(e.target.value)}
                          placeholder="Titre du cours"
                          className="h-9 text-sm font-semibold"
                        />
                        <div className="flex items-center gap-2">
                          <Input
                            value={readerDraftSubject}
                            onChange={(e) => setReaderDraftSubject(e.target.value)}
                            placeholder="Matière / UE"
                            list="dawjang-subjects-datalist"
                            className="h-8 text-xs flex-1"
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={async () => {
                              await saveCourseMetadata(
                                readerCourse.id,
                                readerDraftTitle,
                                readerDraftSubject
                              );
                              setReaderEditingMeta(false);
                            }}
                            className="h-8 rounded-lg text-xs"
                          >
                            Enregistrer
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setReaderEditingMeta(false)}
                            className="h-8 rounded-lg text-xs"
                          >
                            Annuler
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-medium text-primary">{readerCourse.subject}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {(readerCourse.wordCount || 0).toLocaleString("fr-FR")} mots
                          </span>
                          <span>·</span>
                          <span className="tabular-nums">
                            ~{estimateReadingMinutes(readerCourse.wordCount)} min
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <DialogTitle className="font-serif text-xl font-semibold tracking-tight text-foreground leading-snug">
                            {readerCourse.title}
                          </DialogTitle>
                          <button
                            type="button"
                            onClick={() => {
                              setReaderDraftTitle(readerCourse.title);
                              setReaderDraftSubject(readerCourse.subject);
                              setReaderEditingMeta(true);
                            }}
                            aria-label="Modifier le titre ou la matière"
                            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                    <DialogDescription className="sr-only">
                      Aperçu du texte intégral et actions de révision pour ce cours
                    </DialogDescription>
                  </div>
                </div>

                {/* Barre d'actions directes du cours */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={(e) =>
                        launchShortcut(readerCourse, "/summaries/new", e, "objectives_verbatim")
                      }
                      className="h-8 gap-1.5 rounded-lg bg-foreground text-background hover:bg-primary hover:text-primary-foreground text-xs font-medium"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Créer une synthèse</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={(e) => launchShortcut(readerCourse, "/quiz", e)}
                      className="h-8 gap-1.5 rounded-lg text-xs"
                    >
                      <CheckSquare className="h-3.5 w-3.5 text-primary" />
                      <span>QCM</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={(e) => launchShortcut(readerCourse, "/smart-flashcards", e)}
                      className="h-8 gap-1.5 rounded-lg text-xs"
                    >
                      <Layers className="h-3.5 w-3.5 text-primary" />
                      <span>Cartes</span>
                    </Button>
                    <Button
                      type="button"
                      variant={masteredCourseIds.includes(readerCourse.id) ? "secondary" : "outline"}
                      size="sm"
                      onClick={() => toggleCourseMastered(readerCourse)}
                      className={cn(
                        "h-8 gap-1.5 rounded-lg text-xs",
                        masteredCourseIds.includes(readerCourse.id) &&
                          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      )}
                    >
                      <Award className="h-3.5 w-3.5" />
                      <span>
                        {masteredCourseIds.includes(readerCourse.id)
                          ? "Maîtrisé"
                          : "Marquer maîtrisé (+20 XP)"}
                      </span>
                    </Button>
                  </div>

                  <div className="relative w-full sm:w-52">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={readerSearch}
                      onChange={(e) => setReaderSearch(e.target.value)}
                      placeholder="Chercher dans ce cours…"
                      className="h-8 pl-8 pr-7 text-xs rounded-lg bg-background"
                    />
                    {readerSearch && (
                      <button
                        type="button"
                        onClick={() => setReaderSearch("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </DialogHeader>

              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 bg-background/50">
                <div className="mx-auto max-w-[65ch] space-y-5">
                  {readerObjectives.length > 0 && !readerSearch.trim() && (
                    <div className="rounded-xl border border-border/80 bg-card p-4 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Target className="h-3.5 w-3.5 text-primary" />
                        <span>
                          {readerObjectives.length} objectif{readerObjectives.length > 1 ? "s" : ""} repéré{readerObjectives.length > 1 ? "s" : ""} dans le support
                        </span>
                      </div>
                      <ol className="space-y-1 pl-4 list-decimal text-xs text-muted-foreground leading-relaxed">
                        {readerObjectives.slice(0, 8).map((obj, idx) => (
                          <li key={idx}>{obj}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {readerParagraphs.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      Aucun passage trouvé pour « {readerSearch} ».
                    </p>
                  ) : (
                    <div className="space-y-3.5 text-[14.5px] leading-[1.7] text-foreground/90 whitespace-pre-wrap">
                      {readerParagraphs.map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <DialogFooter className="px-6 py-3 border-t border-border/80 bg-card flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDeleteCourses([readerCourse.id])}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Supprimer ce cours</span>
                </button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setReaderCourseId(null)}
                  className="rounded-lg text-xs"
                >
                  Fermer
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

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
            <DialogTitle className="font-serif text-lg font-semibold">
              Modifier le cours
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ajustez le titre ou la matière pour garder vos dossiers bien organisés.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Titre du cours</label>
              <Input
                value={editTitleDraft}
                onChange={(e) => setEditTitleDraft(e.target.value)}
                placeholder="Ex : Hémophilie et troubles de l'hémostase"
                className="h-10 text-sm rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Matière / Unité d&apos;enseignement</label>
              <Input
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
                <DialogTitle className="font-serif text-lg font-semibold">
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
                <DialogTitle className="font-serif text-lg font-semibold">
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
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border/80 shrink-0">
            <DialogTitle className="font-serif text-xl font-semibold tracking-tight">
              Importer des cours
            </DialogTitle>
            <DialogDescription className="text-xs">
              PDF (texte ou scannés), PowerPoint (.pptx, .ppt), Word (.docx) ou images. La matière est détectée automatiquement après lecture.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-6 py-4 flex-1 min-h-0 overflow-y-auto bg-background/40">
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
                        ? "bg-card text-foreground shadow-2xs"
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

          <DialogFooter className="px-6 py-3.5 border-t border-border/80 bg-card flex items-center justify-between gap-2 shrink-0">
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
