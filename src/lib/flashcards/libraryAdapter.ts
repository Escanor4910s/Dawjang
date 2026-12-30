// src/lib/flashcards/libraryAdapter.ts
// Connecteur exact vers la bibliothèque interne (Library.tsx : IndexedDB + localStorage + Supabase)
// et détection des synthèses liées (summaryStorage.ts).

import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import {
  formatCourseDate,
  getSavedCoursesAsync,
  type StoredCourse,
} from "@/pages/Library";
import { detectSubjectFromCourse } from "@/lib/disciplineProfileEngine";
import { getLocalSummaries } from "@/lib/summaryStorage";
import { normalizeEntityKey } from "@/lib/studioLibraryHelpers";
import { filterOutTombstoned, isItemTombstoned } from "@/lib/syncEngine";
import { isCourseUuid, normalizeCourseTitleKey } from "@/lib/pdf/courseSourceRef";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface LibraryCourseItem extends StoredCourse {
  /** ID d'une synthèse liée si l'étudiant en a déjà généré une pour ce cours */
  linkedSummaryId?: string;
}

/**
 * Charge l'ensemble des cours de la bibliothèque (IndexedDB intégral + Supabase)
 * en conservant exactement la logique de fusion, de matière et de tombstones de Library.tsx.
 */
export async function loadLibraryCoursesForFlashcards(): Promise<LibraryCourseItem[]> {
  const localCourses = await getSavedCoursesAsync();
  const byId = new Map<string, StoredCourse>();
  const idByTitleKey = new Map<string, string>();

  for (const c of localCourses) {
    if (!c?.id) continue;
    byId.set(c.id, c);
    const titleKey = normalizeEntityKey(c.title);
    if (titleKey && !idByTitleKey.has(titleKey)) {
      idByTitleKey.set(titleKey, c.id);
    }
  }

  try {
    const { data: authData } = await supabase.auth.getUser();
    if (authData?.user) {
      // Priorise les cours convertis en PDF (`conversion_status = 'ready'`) et met à niveau les anciens IDs locaux
      const { data, error } = await untypedTable("courses")
        .select(
          "id, title, content, file_name, created_at, viewer_pdf_path, conversion_status, original_file_path"
        )
        .eq("user_id", authData.user.id)
        .order("created_at", { ascending: false })
        .limit(80);

      if (!error && Array.isArray(data)) {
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

        const seenCloudTitles = new Set<string>();
        for (const row of rows) {
          if (!row.id || !row.content || row.content.trim().length < 20) continue;
          const normTitleKey = normalizeCourseTitleKey(row.title);
          if (normTitleKey && seenCloudTitles.has(normTitleKey)) continue;
          if (normTitleKey) seenCloudTitles.add(normTitleKey);

          const titleKey = normalizeEntityKey(row.title);
          const existingId = byId.has(row.id)
            ? row.id
            : titleKey
            ? idByTitleKey.get(titleKey)
            : undefined;

          if (existingId) {
            const existing = byId.get(existingId);
            if (existing) {
              const mergedContent =
                row.content.length > (existing.content?.length || 0)
                  ? row.content
                  : existing.content;
              const shouldUpgradeId =
                !isCourseUuid(existing.id) || (rankRow(row) >= 2 && existing.id !== row.id);
              const upgraded: StoredCourse = {
                ...existing,
                // Promouvoir un ID local (`upload_...`, `course-...`) ou un doublon non-converti vers l'UUID cloud prêt
                id: shouldUpgradeId ? row.id : existing.id,
                content: mergedContent,
                wordCount: mergedContent.trim().split(/\s+/).filter(Boolean).length,
                fileName: existing.fileName || row.file_name || undefined,
              };
              if (upgraded.id !== existingId) {
                byId.delete(existingId);
              }
              byId.set(upgraded.id, upgraded);
              if (titleKey) idByTitleKey.set(titleKey, upgraded.id);
            }
            continue;
          }

          const detected = detectSubjectFromCourse(row.title || "", row.content);
          const subject =
            detected && detected !== "Médecine Clinique" ? detected : "Médecine Générale";

          byId.set(row.id, {
            id: row.id,
            code: subject.slice(0, 8).toUpperCase(),
            title: row.title || "Cours sans titre",
            subject,
            updatedAt: row.created_at ? formatCourseDate(row.created_at) : "Récent",
            wordCount: row.content.trim().split(/\s+/).filter(Boolean).length,
            content: row.content,
            fileName: row.file_name || undefined,
          });
          if (titleKey) idByTitleKey.set(titleKey, row.id);
        }
      }
    }
  } catch {
    // Hors-ligne : IndexedDB fournit déjà 100 % des cours locaux
  }

  // Enrichissement discret avec les synthèses existantes (pour le badge « Synthèse »)
  const summaryLookup = new Map<string, string>();
  try {
    for (const s of getLocalSummaries()) {
      const k = normalizeEntityKey(s.title);
      if (k && !summaryLookup.has(k)) summaryLookup.set(k, s.id);
    }
  } catch {
    // ignore
  }

  const active = filterOutTombstoned("course", Array.from(byId.values()));
  return active.map((c) => ({
    ...c,
    linkedSummaryId: summaryLookup.get(normalizeEntityKey(c.title)),
  }));
}

/**
 * Récupère le texte intégral non tronqué d'un cours (IndexedDB prioritaire, puis Supabase).
 */
export async function loadFullLibraryCourseContent(courseId: string): Promise<string> {
  if (!courseId || isItemTombstoned("course", courseId)) {
    return "";
  }

  const localCourses = await getSavedCoursesAsync();
  const match = localCourses.find((c) => c.id === courseId);
  if (match && isItemTombstoned("course", match.id, match.title)) {
    return "";
  }
  if (match?.content && match.content.trim().length >= 40) {
    return match.content;
  }

  // Évite une erreur PostgREST 400 (22P02) sur les identifiants locaux non-UUID (ex. "course-230")
  if (!UUID_RE.test(courseId)) {
    return match?.content || "";
  }

  try {
    const { data } = await supabase
      .from("courses")
      .select("content")
      .eq("id", courseId)
      .maybeSingle();
    return String(data?.content || match?.content || "");
  } catch {
    return match?.content || "";
  }
}

/** S'abonne aux mises à jour de la bibliothèque interne (ajout / renommage / suppression) */
export function subscribeLibraryCoursesUpdated(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("dawjang_courses_updated", cb);
  window.addEventListener("dawjang_summaries_updated", cb);
  return () => {
    window.removeEventListener("dawjang_courses_updated", cb);
    window.removeEventListener("dawjang_summaries_updated", cb);
  };
}

export const ACTIVE_COURSE_SHORTCUT_KEY = "hippocampus_active_course_shortcut";

/**
 * Lit, valide, filtre contre les tombstones puis nettoie le raccourci temporaire
 * déposé par Library.tsx avant navigation vers /flashcards?courseId=...
 */
export function consumeActiveCourseShortcut(paramCourseId: string): {
  course: LibraryCourseItem | null;
  rejectedByTombstone: boolean;
} {
  let rejectedByTombstone = isItemTombstoned("course", paramCourseId);
  let course: LibraryCourseItem | null = null;

  try {
    const rawShortcut =
      typeof localStorage !== "undefined"
        ? localStorage.getItem(ACTIVE_COURSE_SHORTCUT_KEY)
        : null;
    if (rawShortcut) {
      const parsed = JSON.parse(rawShortcut) as Partial<LibraryCourseItem> | null;
      if (
        parsed &&
        typeof parsed.id === "string" &&
        parsed.id === paramCourseId &&
        typeof parsed.title === "string" &&
        parsed.title.trim().length > 0
      ) {
        if (isItemTombstoned("course", parsed.id, parsed.title)) {
          rejectedByTombstone = true;
        } else {
          course = {
            id: parsed.id,
            code: typeof parsed.code === "string" ? parsed.code : "COURS",
            title: parsed.title.trim(),
            subject:
              typeof parsed.subject === "string" && parsed.subject.trim()
                ? parsed.subject.trim()
                : "Médecine Générale",
            updatedAt:
              typeof parsed.updatedAt === "string" && parsed.updatedAt.trim()
                ? parsed.updatedAt
                : "Récent",
            wordCount:
              typeof parsed.wordCount === "number" && parsed.wordCount >= 0
                ? parsed.wordCount
                : typeof parsed.content === "string"
                ? parsed.content.trim().split(/\s+/).filter(Boolean).length
                : 0,
            content: typeof parsed.content === "string" ? parsed.content : "",
            fileName: typeof parsed.fileName === "string" ? parsed.fileName : undefined,
            linkedSummaryId:
              typeof parsed.linkedSummaryId === "string" ? parsed.linkedSummaryId : undefined,
          };
        }
      }
    }
  } catch {
    // ignore JSON corrompu
  } finally {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(ACTIVE_COURSE_SHORTCUT_KEY);
      }
    } catch {
      // ignore restrictions de stockage
    }
  }

  return { course, rejectedByTombstone };
}
