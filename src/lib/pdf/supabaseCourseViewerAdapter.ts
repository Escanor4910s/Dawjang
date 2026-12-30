// src/lib/pdf/supabaseCourseViewerAdapter.ts
// Pont découplé entre CourseViewerProvider, `public.courses` et Storage (`course-viewers`, `course-originals`, `course-files`).
// 100 % gratuit côté client pour .pdf, .docx, .pptx et images (zéro Gotenberg requis, respecte la RLS `course-viewers`).

import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import type {
  ConversionStatus,
  CourseViewerAdapter,
  DocumentViewerMeta,
} from "@/contexts/CourseViewerContext";
import { isCourseUuid, normalizeCourseTitleKey } from "./courseSourceRef";
import {
  CLIENT_RENDERABLE_COURSE_EXTS,
  inferCourseOriginalExtension,
} from "./courseUploadPipeline";
import { deleteCachedPdfBytes } from "./pdfCache";

export interface CourseConversionRow {
  id: string;
  title?: string | null;
  original_file_path?: string | null;
  file_path?: string | null;
  viewer_pdf_path?: string | null;
  conversion_status?: string | null;
  conversion_error?: string | null;
  page_count?: number | null;
}

const COURSE_META_SELECT =
  "id, title, original_file_path, file_path, viewer_pdf_path, conversion_status, conversion_error, page_count";

export const ORIGINALS_BUCKET_PREFIX = "originals::";

const UNSUPPORTED_CLIENT_OFFICE_EXTS = new Set([
  "doc",
  "ppt",
  "xlsx",
  "xls",
  "odp",
  "odt",
  "ods",
  "rtf",
]);

function extractExtension(path: string | null | undefined): string {
  if (!path) return "";
  const clean = path.split("?")[0].trim();
  const lastDot = clean.lastIndexOf(".");
  return lastDot === -1 ? "" : clean.slice(lastDot + 1).toLowerCase();
}

function getOriginalPath(row: CourseConversionRow | null | undefined): string | null {
  const raw = row?.original_file_path || row?.file_path || null;
  return raw ? raw.trim().replace(/^\/+/, "") || null : null;
}

function canRenderOriginalClientSide(row: CourseConversionRow | null | undefined): boolean {
  const orig = getOriginalPath(row);
  return Boolean(orig && CLIENT_RENDERABLE_COURSE_EXTS.has(extractExtension(orig)));
}

function normalizeStatus(raw: string | null | undefined): ConversionStatus {
  if (raw === "processing" || raw === "ready" || raw === "failed") return raw;
  return "pending";
}

function resolveEffectiveViewerPath(row: CourseConversionRow): string | null {
  if (normalizeStatus(row.conversion_status) === "ready" && row.viewer_pdf_path) {
    return row.viewer_pdf_path;
  }
  const orig = getOriginalPath(row);
  if (orig && CLIENT_RENDERABLE_COURSE_EXTS.has(extractExtension(orig))) {
    return `${ORIGINALS_BUCKET_PREFIX}${orig}`;
  }
  return row.viewer_pdf_path ?? null;
}

function isRowReady(row: CourseConversionRow | null | undefined): boolean {
  if (!row) return false;
  const hasReadyPdf =
    normalizeStatus(row.conversion_status) === "ready" && Boolean(row.viewer_pdf_path);
  return hasReadyPdf || canRenderOriginalClientSide(row);
}

function rowHasOriginal(row: CourseConversionRow | null | undefined): boolean {
  return Boolean(getOriginalPath(row));
}

function formatUnsupportedExtError(ext: string): string {
  if (ext === "doc" || ext === "ppt") {
    return `L'ancien format .${ext} (Office 97-2003) ne peut pas s'ouvrir directement dans le navigateur. Enregistre-le en .${ext}x ou .pdf puis réimporte-le.`;
  }
  return `Le format .${ext} n'est pas lisible directement dans le navigateur. Enregistre-le en .pdf, .docx ou .pptx puis réimporte-le.`;
}

export function mapCourseRowToViewerMeta(row: CourseConversionRow): DocumentViewerMeta {
  const directReady = canRenderOriginalClientSide(row);
  const rawStatus = normalizeStatus(row.conversion_status);
  const effectivePath = resolveEffectiveViewerPath(row);
  const ext = extractExtension(getOriginalPath(row));
  const isUnsupportedOffice = Boolean(ext && UNSUPPORTED_CLIENT_OFFICE_EXTS.has(ext));

  return {
    id: row.id,
    title: row.title ?? "Support de cours",
    hasOriginalFile: rowHasOriginal(row),
    viewerPdfPath: effectivePath,
    conversionStatus: directReady ? "ready" : isUnsupportedOffice ? "failed" : rawStatus,
    conversionError: directReady
      ? null
      : isUnsupportedOffice
      ? formatUnsupportedExtError(ext)
      : row.conversion_error ?? null,
    pageCount: row.page_count ?? null,
  };
}

function scoreTitleCandidate(
  candidateTitle: string,
  targetKey: string,
  row: CourseConversionRow,
): number {
  const candKey = normalizeCourseTitleKey(candidateTitle);
  if (!candKey || !targetKey) return 0;

  const ready = isRowReady(row);
  const hasOrig = rowHasOriginal(row);

  if (candKey === targetKey) {
    if (ready) return 100;
    if (hasOrig) return 80;
    return 25;
  }

  const minLen = Math.min(candKey.length, targetKey.length);
  if (minLen >= 6 && (candKey.includes(targetKey) || targetKey.includes(candKey))) {
    if (ready) return 70;
    if (hasOrig) return 50;
    return 10;
  }

  return 0;
}

async function findBestCourseRowByTitle(
  titleHint: string,
  userId: string,
  excludeId?: string,
): Promise<CourseConversionRow | null> {
  const targetKey = normalizeCourseTitleKey(titleHint);
  if (!targetKey || !userId) return null;

  const { data, error } = await untypedTable("courses")
    .select(COURSE_META_SELECT)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(120);

  if (error || !Array.isArray(data)) return null;

  let bestRow: CourseConversionRow | null = null;
  let bestScore = 0;

  for (const raw of data as CourseConversionRow[]) {
    if (!raw?.id || raw.id === excludeId) continue;
    const score = scoreTitleCandidate(raw.title ?? "", targetKey, raw);
    if (score > bestScore) {
      bestScore = score;
      bestRow = raw;
      if (score === 100) break;
    }
  }

  return bestRow;
}

export const supabaseCourseViewerAdapter: CourseViewerAdapter = {
  async resolveDocumentMeta(
    documentId: string,
    titleHint?: string,
  ): Promise<DocumentViewerMeta | null> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    let directRow: CourseConversionRow | null = null;

    if (isCourseUuid(documentId)) {
      const { data, error } = await untypedTable("courses")
        .select(COURSE_META_SELECT)
        .eq("id", documentId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (data) {
        directRow = data as CourseConversionRow;
        if (isRowReady(directRow)) {
          return mapCourseRowToViewerMeta(directRow);
        }
      }
    }

    const lookupTitle = titleHint?.trim() || directRow?.title?.trim() || "";
    if (lookupTitle) {
      const matched = await findBestCourseRowByTitle(lookupTitle, user.id, directRow?.id);
      if (matched) {
        if (!directRow) return mapCourseRowToViewerMeta(matched);
        const matchedBetterThanDirect =
          isRowReady(matched) || (!rowHasOriginal(directRow) && rowHasOriginal(matched));
        if (matchedBetterThanDirect) return mapCourseRowToViewerMeta(matched);
      }
    }

    return directRow ? mapCourseRowToViewerMeta(directRow) : null;
  },

  async getSignedUrl(viewerPath: string): Promise<string> {
    if (!viewerPath.startsWith(ORIGINALS_BUCKET_PREFIX)) {
      const { data, error } = await supabase.storage
        .from("course-viewers")
        .createSignedUrl(viewerPath, 300);

      if (error || !data?.signedUrl) {
        throw new Error(error?.message ?? "Impossible de préparer le lien du support.");
      }
      return data.signedUrl;
    }

    const rawPath = viewerPath.slice(ORIGINALS_BUCKET_PREFIX.length);
    const buckets: Array<"course-originals" | "course-files"> = rawPath.startsWith("course-files/")
      ? ["course-files", "course-originals"]
      : ["course-originals", "course-files"];

    let lastError = "Impossible de préparer le lien du support original.";
    for (const bucket of buckets) {
      const cleanPath = rawPath.replace(new RegExp(`^${bucket}/`), "");
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(cleanPath, 300);
      if (!error && data?.signedUrl) {
        return data.signedUrl;
      }
      if (error?.message) lastError = error.message;
    }

    throw new Error(lastError);
  },

  async triggerConversion(documentId: string): Promise<void> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Connecte-toi à ton compte pour actualiser le support.");
    }

    const { data, error: selectErr } = await untypedTable("courses")
      .select(COURSE_META_SELECT)
      .eq("id", documentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (selectErr) {
      throw new Error(selectErr.message);
    }

    const row = data as CourseConversionRow | null;
    const origPath = getOriginalPath(row);
    const ext = extractExtension(origPath);

    // Purge le cache local avant ré-ouverture
    if (origPath) {
      await deleteCachedPdfBytes(`${ORIGINALS_BUCKET_PREFIX}${origPath}`);
    }
    if (row?.viewer_pdf_path) {
      await deleteCachedPdfBytes(row.viewer_pdf_path);
    }

    // Pour un PDF : l'Edge Function est 100 % gratuite (unpdf, zéro Gotenberg) et ré-indexe [PAGE N]
    if (ext === "pdf" && rowHasOriginal(row)) {
      const { error } = await supabase.functions.invoke("convert-course-to-pdf", {
        body: { documentId },
      });
      if (!error) return;
      const { error: fallbackErr } = await untypedTable("courses")
        .update({ conversion_status: "ready", conversion_error: null })
        .eq("id", documentId)
        .eq("user_id", user.id);
      if (fallbackErr) throw new Error(fallbackErr.message);
      return;
    }

    // Pour .docx, .pptx et images : aucun serveur requis, vide viewer_pdf_path obsolète et passe en `ready`
    if (row && canRenderOriginalClientSide(row)) {
      const { error: updateErr } = await untypedTable("courses")
        .update({
          viewer_pdf_path: null,
          page_count: null,
          scanned_page_count: 0,
          conversion_status: "ready",
          conversion_error: null,
        })
        .eq("id", documentId)
        .eq("user_id", user.id);
      if (updateErr) throw new Error(updateErr.message);
      return;
    }

    if (ext && UNSUPPORTED_CLIENT_OFFICE_EXTS.has(ext)) {
      throw new Error(formatUnsupportedExtError(ext));
    }

    throw new Error("Aucun support (.pdf, .docx, .pptx ou image) n'est associé à ce cours.");
  },

  async attachOriginalFile(
    documentId: string | null,
    title: string,
    file: File,
  ): Promise<DocumentViewerMeta | null> {
    const ext = inferCourseOriginalExtension(file);
    if (!ext || !CLIENT_RENDERABLE_COURSE_EXTS.has(ext)) {
      throw new Error(
        "Format non pris en charge directement. Importe un fichier PDF (.pdf), Word (.docx), PowerPoint (.pptx) ou une image (.png/.jpg).",
      );
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Connecte-toi à ton compte pour associer le support original.");
    }

    const cleanTitle =
      title.trim() || file.name.replace(/\.[^.]+$/, "").trim() || "Support de cours";

    let targetCourseId: string | null = null;
    let previousViewerPdfPath: string | null = null;

    if (isCourseUuid(documentId)) {
      const { data: owned } = await untypedTable("courses")
        .select("id, viewer_pdf_path")
        .eq("id", documentId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (owned && typeof (owned as { id?: unknown }).id === "string") {
        targetCourseId = (owned as { id: string }).id;
        previousViewerPdfPath = (owned as { viewer_pdf_path?: string | null }).viewer_pdf_path ?? null;
      }
    }

    if (!targetCourseId) {
      const matched = await findBestCourseRowByTitle(cleanTitle, user.id);
      if (matched?.id) {
        targetCourseId = matched.id;
        previousViewerPdfPath = matched.viewer_pdf_path ?? null;
      }
    }

    if (!targetCourseId) {
      const { data: inserted, error: insertErr } = await supabase
        .from("courses")
        .insert({
          user_id: user.id,
          title: cleanTitle,
          content: "",
          file_name: file.name,
        })
        .select("id")
        .single();

      if (insertErr || !inserted?.id) {
        throw new Error(insertErr?.message ?? "Impossible de créer la fiche du support de cours.");
      }
      targetCourseId = inserted.id;
    }

    const originalPath = `${user.id}/${targetCourseId}/original.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("course-originals")
      .upload(originalPath, file, {
        contentType: file.type || undefined,
        upsert: true,
      });

    if (uploadError) {
      throw new Error(uploadError.message || "Échec du téléversement du fichier original.");
    }

    // Invalide le cache IndexedDB avant la réouverture afin de ne jamais servir l'ancien fichier
    const cacheKeysToClear = [
      `${ORIGINALS_BUCKET_PREFIX}${originalPath}`,
      `${user.id}/${targetCourseId}/viewer.pdf`,
    ];
    if (previousViewerPdfPath) cacheKeysToClear.push(previousViewerPdfPath);
    await Promise.all(cacheKeysToClear.map((k) => deleteCachedPdfBytes(k)));

    // Marque immédiatement `ready` (zéro appel bloquant à Gotenberg, respecte la RLS `course-viewers`)
    const { data: updated, error: updateErr } = await untypedTable("courses")
      .update({
        original_file_path: originalPath,
        file_path: originalPath,
        viewer_pdf_path: null,
        page_count: null,
        scanned_page_count: 0,
        conversion_status: "ready",
        conversion_error: null,
      })
      .eq("id", targetCourseId)
      .eq("user_id", user.id)
      .select(COURSE_META_SELECT)
      .maybeSingle();

    if (updateErr) {
      throw new Error(updateErr.message);
    }

    // Pour les PDF uniquement : indexation [PAGE N] asynchrone gratuite en tâche de fond
    if (ext === "pdf") {
      void supabase.functions
        .invoke("convert-course-to-pdf", { body: { documentId: targetCourseId } })
        .catch(() => {});
    }

    if (updated) {
      return mapCourseRowToViewerMeta(updated as CourseConversionRow);
    }

    return {
      id: targetCourseId,
      title: cleanTitle,
      hasOriginalFile: true,
      viewerPdfPath: `${ORIGINALS_BUCKET_PREFIX}${originalPath}`,
      conversionStatus: "ready",
      conversionError: null,
      pageCount: null,
    };
  },
};
