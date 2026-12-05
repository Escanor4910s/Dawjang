// src/pages/Library.tsx
import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { get as idbGet, set as idbSet } from "idb-keyval";
import { supabase } from "@/integrations/supabase/client";
import {
  Plus,
  FileUp,
  Search,
  Trash2,
  CheckSquare,
  FileText,
  Layers,
  Clock,
  LayoutGrid,
  List as ListIcon,
  CheckCircle2,
  AlertTriangle,
  File,
  BookOpen,
  Target,
  Loader2,
  RotateCw,
  HardDrive,
  XCircle,
} from "lucide-react";
import { extractObjectivesFromCourseText } from "@/lib/summaryEngine";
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
import { notify } from "@/lib/notificationHub";
import { recordStudyAction } from "@/hooks/useGamification";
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

interface StagedUploadItem {
  tempId: string;
  orderIndex: number;
  rawFile: File;
  fileName: string;
  fileSizeKb: number;
  title: string;
  subject: string;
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
    title: "Généralités — Infections",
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

// Cache mémoire synchronisé avec IndexedDB pour un accès rapide sans limite de 5 Mo
let memoryCoursesCache: StoredCourse[] | null = null;

export function getSavedCourses(): StoredCourse[] {
  if (memoryCoursesCache) {
    return filterOutTombstoned("course", memoryCoursesCache);
  }
  try {
    const saved = localStorage.getItem(COURSES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return filterOutTombstoned("course", parsed);
      }
    }
  } catch (e) {
    console.warn("[Library] Lecture localStorage impossible:", e);
  }
  return filterOutTombstoned("course", INITIAL_COURSES);
}

export async function getSavedCoursesAsync(): Promise<StoredCourse[]> {
  try {
    const fromIdb = await idbGet<StoredCourse[]>(COURSES_IDB_KEY);
    if (Array.isArray(fromIdb) && fromIdb.length > 0) {
      const filtered = filterOutTombstoned("course", fromIdb);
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

  // 1. Stockage intégral sans limite dans IndexedDB
  try {
    await idbSet(COURSES_IDB_KEY, updated);
  } catch (e) {
    console.warn("[Library] Sauvegarde IndexedDB échouée:", e);
  }

  // 2. Miroir localStorage sécurisé (ne plante jamais sur QuotaExceededError)
  try {
    localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    try {
      // Garde tous les cours avec un extrait propre dans localStorage tandis que l'intégral reste dans IndexedDB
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
  vision: "OCR Vision IA",
  ocr: "OCR Local",
  office: "Office",
  legacy_binary: "Binaire (.ppt/.doc)",
  text: "Texte",
};

export default function Library() {
  const navigate = useNavigate();
  const { readFile } = useFileReader();

  const [courses, setCourses] = useState<StoredCourse[]>(getSavedCourses);
  const [layoutMode, setLayoutMode] = useState<"mosaic" | "list">("mosaic");
  const [selectedSubject, setSelectedSubject] = useState("Tous");
  const [searchQuery, setSearchQuery] = useState("");

  // Modale d'upload (Unique ou Masse avec file d'attente concurrente maîtrisée)
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<"single" | "bulk">("bulk");
  const [defaultSubject, setDefaultSubject] = useState("Médecine Générale");
  const [stagedFiles, setStagedFiles] = useState<StagedUploadItem[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Hydratation complète depuis IndexedDB au montage (charge les cours > 5 Mo)
  useEffect(() => {
    let mounted = true;
    getSavedCoursesAsync().then((loaded) => {
      if (mounted) setCourses(loaded);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Liste dynamique des matières basée sur les vrais cours de l'étudiant
  const availableSubjects = useMemo(() => {
    const unique = new Set<string>();
    courses.forEach((c) => {
      const s = (c.subject || "").trim();
      if (s) unique.add(s);
    });
    return ["Tous", ...Array.from(unique).sort((a, b) => a.localeCompare(b, "fr"))];
  }, [courses]);

  const totalLibraryWords = useMemo(
    () => courses.reduce((sum, c) => sum + (c.wordCount || 0), 0),
    [courses]
  );

  const openUploadModal = () => {
    // Libère le focus éventuel d'une notification avant l'ouverture du Dialog (supprime aria-hidden warning)
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setStagedFiles([]);
    setIsUploadModalOpen(true);
  };

  // Traitement d'un seul fichier avec mise à jour de sa progression individuelle
  const processSingleStagedItem = async (item: StagedUploadItem) => {
    setStagedFiles((prev) =>
      prev.map((f) =>
        f.tempId === item.tempId
          ? { ...f, status: "reading", progressPct: 8, stageLabel: "Initialisation…", error: undefined }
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
                  progressPct: Math.max(10, Math.min(98, p.pct ?? f.progressPct)),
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
        prev.map((f) =>
          f.tempId === item.tempId
            ? {
                ...f,
                status: "ready",
                progressPct: 100,
                stageLabel: "Prêt",
                content: trimmed,
                wordCount,
                pageCount: result.pageCount,
                method: result.extractionMethod,
                error: undefined,
              }
            : f
        )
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
                error: result.error || "Aucun texte exploitable détecté dans ce fichier.",
              }
            : f
        )
      );
    }
  };

  // File d'attente à concurrence maîtrisée (2 fichiers en parallèle max → zéro freeze / saturation)
  const enqueueFiles = async (incomingFiles: File[]) => {
    if (incomingFiles.length === 0) return;
    const filesToAdd = uploadMode === "single" ? [incomingFiles[0]] : incomingFiles;

    const existingTitlesLower = new Set(
      courses.map((c) => (c.title || "").trim().toLowerCase())
    );
    const alreadyStagedLower = new Set(
      (uploadMode === "single" ? [] : stagedFiles).map((s) => (s.title || "").trim().toLowerCase())
    );

    const baseOffset = uploadMode === "single" ? 0 : stagedFiles.length;
    const newItems: StagedUploadItem[] = filesToAdd.map((file, idx) => {
      const cleanTitle = file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const key = cleanTitle.toLowerCase();
      const isDuplicate = existingTitlesLower.has(key) || alreadyStagedLower.has(key);
      alreadyStagedLower.add(key);

      return {
        tempId: `staged-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        orderIndex: baseOffset + idx + 1,
        rawFile: file,
        fileName: file.name,
        fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
        title: cleanTitle || file.name,
        subject: defaultSubject.trim() || "Médecine Générale",
        content: "",
        wordCount: 0,
        status: "queued",
        progressPct: 0,
        stageLabel: "En file d'attente…",
        isDuplicate,
      };
    });

    setStagedFiles((prev) =>
      uploadMode === "single"
        ? newItems
        : [...prev, ...newItems].map((it, i) => ({ ...it, orderIndex: i + 1 }))
    );

    // Exécution par workers (2 fichiers simultanés max)
    const MAX_CONCURRENCY = 2;
    let cursor = 0;
    const runWorker = async () => {
      while (cursor < newItems.length) {
        const current = newItems[cursor++];
        if (current) await processSingleStagedItem(current);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(MAX_CONCURRENCY, newItems.length) }, () => runWorker())
    );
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
  };

  const updateStagedTitle = (tempId: string, newTitle: string) => {
    setStagedFiles((prev) =>
      prev.map((f) => (f.tempId === tempId ? { ...f, title: newTitle } : f))
    );
  };

  const updateStagedSubject = (tempId: string, newSubject: string) => {
    setStagedFiles((prev) =>
      prev.map((f) => (f.tempId === tempId ? { ...f, subject: newSubject } : f))
    );
  };

  const applyDefaultSubjectToAllStaged = () => {
    const subj = defaultSubject.trim();
    if (!subj) return;
    setStagedFiles((prev) => prev.map((f) => ({ ...f, subject: subj })));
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

  // Enregistrement final fiable (IndexedDB + miroir localStorage + synchro Supabase valide)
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
        // Retire un éventuel verrou tombstone si l'utilisateur réimporte un cours précédemment supprimé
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

      // Synchro Supabase conforme au vrai schéma `public.courses` (user_id, title, content, file_name)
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
        // Sauvegarde IndexedDB déjà sécurisée
      }

      // XP méritocratique uniquement sur les VRAIS nouveaux cours (pas sur les remplacements)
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
              : `${newlyAdded.length} nouveaux cours indexés`,
          subjectKey: first.subject.trim() || undefined,
        });
      }

      const skippedNote =
        errorCount > 0 ? ` (${errorCount} fichier(s) en erreur ignoré(s))` : "";
      notify.success(
        `${createdCourses.length} cours enregistré${createdCourses.length > 1 ? "s" : ""}`,
        `Indexé${createdCourses.length > 1 ? "s" : ""} dans votre Bibliothèque (stockage haute capacité)${skippedNote}.`,
        { category: "study" }
      );

      setIsUploadModalOpen(false);
      setStagedFiles([]);
    } catch (err: any) {
      notify.error(
        "Erreur lors de l'enregistrement",
        String(err?.message || "Impossible d'enregistrer ces cours dans le stockage local.")
      );
    } finally {
      setIsSavingBatch(false);
    }
  };

  const handleDeleteCourse = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = courses.find((c) => c.id === id);
    await permanentlyDeleteEntity("course", id, target?.title);
    const updated = filterOutTombstoned(
      "course",
      courses.filter((c) => c.id !== id)
    );
    setCourses(updated);
    await persistCoursesSafely(updated);
    notify.warning("Cours supprimé", `« ${target?.title || "Leçon"} » a été retiré de votre bibliothèque.`);
  };

  const launchShortcut = (
    course: StoredCourse,
    destination: "/summaries/new" | "/quiz" | "/smart-flashcards",
    e: React.MouseEvent,
    mode?: "objectives_verbatim" | "drive_objective_strategy"
  ) => {
    e.stopPropagation();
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

  const filteredCourses = courses.filter((c) => {
    const matchesSubject =
      selectedSubject === "Tous" || c.subject === selectedSubject;
    const q = (searchQuery || "").trim().toLowerCase();
    const matchesSearch =
      !q ||
      (c.title || "").toLowerCase().includes(q) ||
      (c.subject || "").toLowerCase().includes(q);
    return matchesSubject && matchesSearch;
  });

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-8 space-y-6 pb-16">
      {/* EN-TÊTE ÉDITORIAL DAWJANG */}
      <header className="relative overflow-hidden rounded-2xl border border-[#EAE4DC] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-7 shadow-[0_8px_30px_-12px_rgba(24,24,27,0.06)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.16em] text-[#D96B43] font-semibold">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Archives & Polycopiés Synchronisés • Studio Académique</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-semibold tracking-tight text-[#18181B] dark:text-zinc-100">
              Bibliothèque Centrale des Cours
            </h1>
            <p className="text-[13px] sm:text-sm text-[#52525B] dark:text-zinc-400 leading-relaxed">
              Déposez vos PDF (vectoriels ou scannés), PowerPoint (.pptx & .ppt) et Word en un lot : vos cours alimentent immédiatement les{" "}
              <strong className="font-semibold text-[#18181B] dark:text-zinc-200">Synthèses</strong>, le{" "}
              <strong className="font-semibold text-[#18181B] dark:text-zinc-200">Constructeur QCM</strong> et les{" "}
              <strong className="font-semibold text-[#18181B] dark:text-zinc-200">Smart Flashcards</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="outline"
              onClick={() => navigate("/summaries/new")}
              className="h-10 gap-2 rounded-xl border-[#EAE4DC] dark:border-zinc-700 bg-[#FAF8F5] dark:bg-zinc-800 text-[#18181B] dark:text-zinc-200 hover:border-[#D96B43]/50 text-xs font-medium"
            >
              <FileText className="h-3.5 w-3.5 text-[#D96B43]" />
              <span>Atelier de Synthèses</span>
            </Button>

            <Button
              onClick={openUploadModal}
              className="h-10 gap-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-[#FAF8F5] dark:bg-white dark:text-zinc-900 px-4 text-xs font-semibold shadow-xs transition-all"
            >
              <Plus className="h-4 w-4 text-[#D96B43]" />
              <span>Importer des Cours</span>
            </Button>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#EAE4DC]/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#71717A]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF8F5] dark:bg-zinc-800 border border-[#EAE4DC] dark:border-zinc-700 text-[#18181B] dark:text-zinc-200 font-medium">
              <Target className="h-3 w-3 text-[#D96B43]" />
              <span>PDF, PPT/PPTX, DOCX & OCR Vision IA</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF8F5] dark:bg-zinc-800 border border-[#EAE4DC] dark:border-zinc-700 text-[#18181B] dark:text-zinc-200 font-medium">
              <HardDrive className="h-3 w-3 text-[#D96B43]" />
              <span>Stockage IndexedDB haute capacité</span>
            </span>
          </div>

          <div className="font-mono text-[11px] text-[#71717A] tabular-nums">
            {courses.length} cours · {totalLibraryWords.toLocaleString("fr-FR")} mots indexés
          </div>
        </div>
      </header>

      {/* FILTRES DYNAMIQUES PAR MATIÈRE, RECHERCHE & BASCULE MOSAÏQUE / LISTE */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {availableSubjects.map((subj) => {
            const active = selectedSubject === subj;
            return (
              <button
                key={subj}
                type="button"
                onClick={() => setSelectedSubject(subj)}
                className={cn(
                  "px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all duration-200 whitespace-nowrap cursor-pointer",
                  active
                    ? "bg-[#18181B] text-[#FAF8F5] dark:bg-white dark:text-zinc-900 shadow-xs"
                    : "bg-white dark:bg-zinc-900 border border-[#EAE4DC] dark:border-zinc-800 text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] hover:border-[#D96B43]/50"
                )}
              >
                {subj}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#71717A]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un cours, une matière…"
              className="h-9 pl-10 pr-3 text-xs rounded-xl border-[#EAE4DC] dark:border-zinc-800 bg-white dark:bg-zinc-900 focus-visible:ring-[#D96B43]/30 focus-visible:border-[#D96B43]"
            />
          </div>

          <div className="inline-flex items-center rounded-xl border border-[#EAE4DC] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setLayoutMode("mosaic")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer",
                layoutMode === "mosaic"
                  ? "bg-[#18181B] text-[#FAF8F5] dark:bg-white dark:text-zinc-900 shadow-2xs"
                  : "text-[#71717A] hover:text-[#18181B]"
              )}
              title="Disposition en Mosaïque"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Mosaïque</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("list")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer",
                layoutMode === "list"
                  ? "bg-[#18181B] text-[#FAF8F5] dark:bg-white dark:text-zinc-900 shadow-2xs"
                  : "text-[#71717A] hover:text-[#18181B]"
              )}
              title="Disposition en Liste"
            >
              <ListIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Liste</span>
            </button>
          </div>
        </div>
      </div>

      {/* VUE MOSAÏQUE OU LISTE */}
      {layoutMode === "mosaic" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-in fade-in duration-200">
          {filteredCourses.map((course) => {
            const detectedObjs = extractObjectivesFromCourseText(course.content || "");
            const cleanPreview = (course.content || "")
              .replace(/---\s*(?:Diapositive|PAGE)\s*\d+\s*---/gi, "")
              .replace(/\s+/g, " ")
              .trim();

            return (
              <div
                key={course.id}
                onClick={(e) =>
                  launchShortcut(course, "/summaries/new", e, "objectives_verbatim")
                }
                className="group cursor-pointer rounded-2xl border border-[#EAE4DC] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 flex flex-col justify-between gap-4 transition-all duration-300 hover:-translate-y-1 hover:border-[#D96B43]/60 hover:shadow-[0_18px_38px_-12px_rgba(24,24,27,0.10)]"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#FAF8F5] dark:bg-zinc-800 border border-[#EAE4DC] dark:border-zinc-700 text-[#18181B] dark:text-zinc-200 text-[11px] font-semibold">
                      {course.subject}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10.5px] text-[#71717A] flex items-center gap-1 whitespace-nowrap">
                        <Clock className="h-3 w-3 shrink-0" />
                        {formatCourseDate(course.updatedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteCourse(course.id, e)}
                        className="p-1.5 rounded-lg text-[#71717A] hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                        title="Supprimer ce cours"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-lg font-serif font-semibold text-[#18181B] dark:text-zinc-100 group-hover:text-[#D96B43] transition-colors leading-snug line-clamp-2">
                      {course.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#D96B43]/10 text-[#C85A32] dark:text-[#E8845C] border border-[#D96B43]/25 font-mono text-[10px] font-semibold">
                        <Target className="h-3 w-3" />
                        {detectedObjs.length} objectif{detectedObjs.length > 1 ? "s" : ""}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FAF8F5] dark:bg-zinc-800 border border-[#EAE4DC] dark:border-zinc-700 text-[#71717A] font-mono text-[10px]">
                        {(course.wordCount || 0).toLocaleString("fr-FR")} mots
                      </span>
                    </div>
                  </div>

                  <p className="text-[12.5px] text-[#52525B] dark:text-zinc-400 line-clamp-2 leading-relaxed">
                    {cleanPreview}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-[#EAE4DC]/70 dark:border-zinc-800 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={(e) =>
                      launchShortcut(course, "/summaries/new", e, "objectives_verbatim")
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#18181B] hover:bg-[#D96B43] text-[#FAF8F5] dark:bg-white dark:text-zinc-900 dark:hover:bg-[#D96B43] dark:hover:text-white py-2 px-2.5 text-[11.5px] font-semibold transition-all shadow-2xs cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>Synthèse</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => launchShortcut(course, "/quiz", e)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EAE4DC] dark:border-zinc-700 bg-[#FAF8F5] dark:bg-zinc-800 hover:border-[#D96B43] hover:text-[#D96B43] py-2 px-2.5 text-[11.5px] font-semibold text-[#18181B] dark:text-zinc-200 transition-all cursor-pointer"
                  >
                    <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[#D96B43]" />
                    <span>QCM</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => launchShortcut(course, "/smart-flashcards", e)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EAE4DC] dark:border-zinc-700 bg-[#FAF8F5] dark:bg-zinc-800 hover:border-[#D96B43] hover:text-[#D96B43] py-2 px-2.5 text-[11.5px] font-semibold text-[#18181B] dark:text-zinc-200 transition-all cursor-pointer"
                  >
                    <Layers className="h-3.5 w-3.5 shrink-0 text-[#D96B43]" />
                    <span>Cartes</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#EAE4DC] dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-[#EAE4DC]/70 dark:divide-zinc-800 overflow-hidden shadow-2xs animate-in fade-in duration-200">
          {filteredCourses.map((course) => {
            const detectedObjs = extractObjectivesFromCourseText(course.content || "");
            return (
              <div
                key={course.id}
                onClick={(e) =>
                  launchShortcut(course, "/summaries/new", e, "objectives_verbatim")
                }
                className="group cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-[#FAF8F5] dark:hover:bg-zinc-800/50 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#FAF8F5] dark:bg-zinc-800 border border-[#EAE4DC] dark:border-zinc-700 text-[#18181B] dark:text-zinc-200 text-[11px] font-semibold shrink-0">
                    {course.subject}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-serif font-semibold text-[#18181B] dark:text-zinc-100 group-hover:text-[#D96B43] transition-colors truncate">
                      {course.title}
                    </h3>
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[#71717A]">
                      <span className="text-[#D96B43] font-semibold">
                        {detectedObjs.length} objectif(s)
                      </span>
                      <span>•</span>
                      <span>{(course.wordCount || 0).toLocaleString("fr-FR")} mots</span>
                      <span>•</span>
                      <span>{formatCourseDate(course.updatedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) =>
                      launchShortcut(course, "/summaries/new", e, "objectives_verbatim")
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] hover:bg-[#D96B43] text-[#FAF8F5] dark:bg-white dark:text-zinc-900 px-3 py-1.5 text-[11.5px] font-semibold transition-colors cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Synthèse</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => launchShortcut(course, "/quiz", e)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE4DC] dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:border-[#D96B43] hover:text-[#D96B43] px-3 py-1.5 text-[11.5px] font-medium text-[#18181B] dark:text-zinc-200 transition-colors cursor-pointer"
                  >
                    <CheckSquare className="h-3.5 w-3.5 text-[#D96B43]" />
                    <span>QCM</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => launchShortcut(course, "/smart-flashcards", e)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE4DC] dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:border-[#D96B43] hover:text-[#D96B43] px-3 py-1.5 text-[11.5px] font-medium text-[#18181B] dark:text-zinc-200 transition-colors cursor-pointer"
                  >
                    <Layers className="h-3.5 w-3.5 text-[#D96B43]" />
                    <span>Smart Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteCourse(course.id, e)}
                    className="p-1.5 rounded-lg text-[#71717A] hover:text-destructive hover:bg-destructive/10 transition-colors ml-1 cursor-pointer"
                    title="Supprimer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =====================================================================
          MODALE D'IMPORTATION : FILE D'ATTENTE TEMPS RÉEL, DRAG & DROP & RÉESSAI
         ===================================================================== */}
      <Dialog open={isUploadModalOpen} onOpenChange={setIsUploadModalOpen}>
        <DialogContent className="sm:max-w-[720px] max-h-[88vh] flex flex-col p-0 overflow-hidden rounded-[10px] border border-[#18181B]/18 dark:border-white/14 bg-[#FAF8F5] dark:bg-[#141312] gap-0">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-border/80 bg-white dark:bg-[#1A1917]">
            <DialogTitle className="font-serif text-[22px] font-normal tracking-tight">
              Importer des cours dans la Bibliothèque
            </DialogTitle>
            <DialogDescription className="text-[12.5px]">
              Glissez vos PDF (texte ou scannés), PowerPoint (.pptx & .ppt), Word (.docx & .doc) ou images. Chaque fichier est extrait en file maîtrisée avec contrôle qualité.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-6 py-4 flex-1 overflow-y-auto">
            {/* Mode + Matière par défaut sur une ligne propre */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="sm:col-span-5 inline-flex rounded-[6px] border border-border bg-white dark:bg-[#1A1917] p-1">
                {[
                  { id: "bulk" as const, label: "Import de masse" },
                  { id: "single" as const, label: "Fichier unique" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setUploadMode(m.id)}
                    className={cn(
                      "flex-1 rounded-[4px] py-1.5 px-2.5 text-[12px] font-semibold transition-colors cursor-pointer",
                      uploadMode === m.id
                        ? "bg-[#18181B] text-[#FAF8F5] dark:bg-[#FAF8F5] dark:text-[#18181B]"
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
                  placeholder="Matière (ex : Orthopédie, Traumatologie…)"
                  className="h-9 text-[12.5px] bg-white dark:bg-[#1A1917]"
                />
                {stagedFiles.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyDefaultSubjectToAllStaged}
                    className="h-9 shrink-0 text-[11.5px]"
                  >
                    Appliquer à tous
                  </Button>
                )}
              </div>
            </div>

            {/* Zone Drag & Drop */}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={handleDropFiles}
              className={cn(
                "group cursor-pointer flex flex-col items-center justify-center rounded-[8px] border-2 border-dashed p-6 text-center transition-all",
                isDraggingOver
                  ? "border-[#C96442] bg-[#C96442]/[0.06]"
                  : "border-border hover:border-[#C96442]/65 bg-white dark:bg-[#1A1917]"
              )}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-[6px] border border-[#C96442]/30 bg-[#C96442]/10 text-[#C96442] mb-2 transition-transform group-hover:scale-105">
                <FileUp className="h-5 w-5" />
              </div>
              <span className="text-[13.5px] font-semibold text-foreground">
                {uploadMode === "bulk"
                  ? "Glissez-déposez vos cours ici ou cliquez pour parcourir"
                  : "Déposez votre fichier de cours ou cliquez pour parcourir"}
              </span>
              <span className="text-[11.5px] text-muted-foreground mt-1 font-mono">
                PDF · PPTX · PPT · DOCX · DOC · ODT · RTF · TXT · Images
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

            {/* FILE D'ATTENTE EN TEMPS RÉEL */}
            {stagedFiles.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="font-semibold text-foreground">
                      {stagedFiles.length} fichier{stagedFiles.length > 1 ? "s" : ""}
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      · {readyStaged.length} prêt{readyStaged.length > 1 ? "s" : ""}
                    </span>
                    {readingCount > 0 && (
                      <span className="text-[#C96442]">
                        · {readingCount} en cours
                      </span>
                    )}
                    {errorCount > 0 && (
                      <span className="text-rose-600 dark:text-rose-400">
                        · {errorCount} en erreur
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setStagedFiles([])}
                    disabled={readingCount > 0}
                    className="text-[11.5px] text-muted-foreground hover:text-destructive disabled:opacity-40 cursor-pointer"
                  >
                    Tout vider
                  </button>
                </div>

                <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                  {stagedFiles.map((file) => {
                    const isBusy = file.status === "reading" || file.status === "queued";
                    const isErr = file.status === "error";
                    return (
                      <div
                        key={file.tempId}
                        className={cn(
                          "rounded-[6px] border p-3 transition-all bg-white dark:bg-[#1A1917] space-y-2",
                          isErr
                            ? "border-rose-500/40 bg-rose-500/[0.03]"
                            : file.isDuplicate
                            ? "border-amber-500/45 bg-amber-500/[0.04]"
                            : "border-border"
                        )}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] bg-secondary font-mono text-[10.5px] font-bold text-foreground">
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C96442]" />
                              ) : isErr ? (
                                <XCircle className="h-3.5 w-3.5 text-rose-600" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                            </span>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5">
                                <Input
                                  value={file.title}
                                  onChange={(e) => updateStagedTitle(file.tempId, e.target.value)}
                                  className="h-7 text-[12.5px] font-medium"
                                />
                                {file.isDuplicate && !isErr && (
                                  <span className="inline-flex items-center gap-1 rounded-[4px] bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                                    <AlertTriangle className="h-2.5 w-2.5" /> Remplacera
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted-foreground font-mono">
                                <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                                  <File className="h-3 w-3 shrink-0" />
                                  {file.fileName}
                                </span>
                                <span>· {file.fileSizeKb} Ko</span>
                                {file.status === "ready" && (
                                  <>
                                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                      · {file.wordCount.toLocaleString("fr-FR")} mots
                                    </span>
                                    {file.method && (
                                      <span className="rounded bg-secondary px-1.5 py-[0.5px] text-[9.5px] text-foreground">
                                        {METHOD_BADGE[file.method] || file.method}
                                      </span>
                                    )}
                                  </>
                                )}
                                {isBusy && (
                                  <span className="text-[#C96442]">· {file.stageLabel}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <Input
                              value={file.subject}
                              onChange={(e) => updateStagedSubject(file.tempId, e.target.value)}
                              className="h-7 w-28 text-[11.5px]"
                            />
                            {isErr && (
                              <button
                                type="button"
                                onClick={() => void processSingleStagedItem(file)}
                                className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-border bg-secondary px-2 font-mono text-[10.5px] font-semibold text-foreground hover:border-[#C96442] hover:text-[#C96442] cursor-pointer"
                                title="Réessayer l'extraction de ce fichier"
                              >
                                <RotateCw className="h-3 w-3" />
                                <span>Réessayer</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeStagedFile(file.tempId)}
                              className="p-1.5 rounded-[4px] text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                              title="Retirer de la file"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Barre de progression fine en cours de lecture */}
                        {isBusy && (
                          <div className="h-1 w-full rounded-[2px] bg-secondary overflow-hidden">
                            <div
                              className="h-full bg-[#C96442] transition-all duration-300"
                              style={{ width: `${Math.max(8, file.progressPct)}%` }}
                            />
                          </div>
                        )}

                        {/* Cause exacte si erreur (jamais de message générique trompeur) */}
                        {isErr && file.error && (
                          <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-snug pl-8">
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

          <DialogFooter className="px-6 py-3.5 border-t border-border/80 bg-white dark:bg-[#1A1917] flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-muted-foreground hidden sm:inline">
              {readingCount > 0
                ? `Extraction en cours (${readingCount} restant${readingCount > 1 ? "s" : ""})…`
                : errorCount > 0
                ? "Les fichiers en erreur ne seront pas enregistrés vides."
                : "Prêt pour indexation haute capacité."}
            </span>

            <div className="flex items-center gap-2 ml-auto">
              <Button variant="ghost" onClick={() => setIsUploadModalOpen(false)}>
                Annuler
              </Button>
              <Button
                onClick={handleConfirmSaveStagedCourses}
                disabled={readyStaged.length === 0 || readingCount > 0 || isSavingBatch}
              >
                {isSavingBatch ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>
                  Enregistrer {readyStaged.length > 0 ? `(${readyStaged.length})` : ""} dans la Bibliothèque
                </span>
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
