// src/lib/pdf/courseUploadPipeline.ts
// Archive le fichier brut dans `course-originals` et active immédiatement le lecteur côté client
// (.pdf, .docx, .pptx, images) à 0 € sans serveur Gotenberg.
// Pour les PDF, déclenche aussi l'indexation serveur gratuite [PAGE N] dans `course_document_pages`.

import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { isCourseUuid } from "./courseSourceRef";
import { deleteCachedPdfBytes } from "./pdfCache";

const SUPPORTED_ORIGINAL_EXTS = new Set([
  "pdf",
  "pptx",
  "ppt",
  "docx",
  "doc",
  "xlsx",
  "xls",
  "odp",
  "odt",
  "ods",
  "rtf",
  "png",
  "jpg",
  "jpeg",
  "webp",
]);

export const CLIENT_RENDERABLE_COURSE_EXTS = new Set([
  "pdf",
  "docx",
  "pptx",
  "png",
  "jpg",
  "jpeg",
  "webp",
]);

function inferExtension(file: File): string | null {
  const nameExt = file.name.split(".").pop()?.toLowerCase()?.trim() ?? "";
  if (SUPPORTED_ORIGINAL_EXTS.has(nameExt)) return nameExt;

  const mime = (file.type || "").toLowerCase();
  if (mime === "application/pdf") return "pdf";
  if (mime.includes("presentationml")) return "pptx";
  if (mime === "application/vnd.ms-powerpoint") return "ppt";
  if (mime.includes("wordprocessingml")) return "docx";
  if (mime === "application/msword") return "doc";
  if (mime.includes("spreadsheetml")) return "xlsx";
  if (mime === "application/vnd.ms-excel") return "xls";
  if (mime === "image/png") return "png";
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/webp") return "webp";
  return null;
}

export { inferExtension as inferCourseOriginalExtension };

export interface ArchiveCourseFileParams {
  userId: string;
  courseId: string;
  file: File;
}

/**
 * Upload le support brut dans `course-originals`, active immédiatement le rendu client-side 0 €
 * pour `.pdf`, `.docx`, `.pptx` et images, et ne lance `convert-course-to-pdf` que pour les PDF
 * (indexation serveur gratuite `[PAGE N]` sans Gotenberg).
 */
export async function archiveOriginalAndConvertCourse({
  userId,
  courseId,
  file,
}: ArchiveCourseFileParams): Promise<string | null> {
  if (!userId || !isCourseUuid(courseId) || !file) return null;

  const ext = inferExtension(file);
  if (!ext) return null;

  const originalPath = `${userId}/${courseId}/original.${ext}`;
  const isClientRenderable = CLIENT_RENDERABLE_COURSE_EXTS.has(ext);

  try {
    const { error: uploadError } = await supabase.storage
      .from("course-originals")
      .upload(originalPath, file, {
        contentType: file.type || undefined,
        upsert: true,
      });

    if (uploadError) {
      return null;
    }

    await untypedTable("courses")
      .update({
        original_file_path: originalPath,
        file_path: originalPath,
        viewer_pdf_path: null,
        page_count: null,
        scanned_page_count: 0,
        conversion_status: isClientRenderable ? "ready" : "failed",
        conversion_error: isClientRenderable
          ? null
          : `Le format .${ext} n'est pas lisible directement. Réenregistre-le en .docx, .pptx ou .pdf.`,
      })
      .eq("id", courseId)
      .eq("user_id", userId);

    // Purge le cache IndexedDB local afin qu'un remplacement de fichier n'affiche jamais d'anciens octets
    await Promise.all([
      deleteCachedPdfBytes(`originals::${originalPath}`),
      deleteCachedPdfBytes(`${userId}/${courseId}/viewer.pdf`),
    ]);

    // Uniquement pour les PDF : l'Edge Function tourne gratuitement (unpdf, zéro Gotenberg)
    // pour peupler `course-viewers` et les marqueurs [PAGE N] de `course_document_pages`.
    if (ext === "pdf") {
      void supabase.functions
        .invoke("convert-course-to-pdf", {
          body: { documentId: courseId },
        })
        .catch(() => {
          // Non bloquant : le PDF reste immédiatement lisible depuis `course-originals`
        });
    }

    return originalPath;
  } catch {
    return null;
  }
}

/**
 * Crée un enregistrement `public.courses` (si l'utilisateur est connecté) puis archive
 * le fichier original en arrière-plan. Renvoie l'UUID cloud du cours créé, ou null hors-ligne.
 */
export async function ensureCloudCourseAndConvert(params: {
  title: string;
  content: string;
  file?: File | null;
}): Promise<string | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const cleanTitle = params.title.trim() || params.file?.name || "Cours sans titre";
    const { data, error } = await supabase
      .from("courses")
      .insert({
        user_id: user.id,
        title: cleanTitle,
        content: params.content.slice(0, 250_000),
        file_name: params.file?.name || `${cleanTitle}.pdf`,
      })
      .select("id")
      .single();

    if (error || !data?.id) return null;

    if (params.file) {
      void archiveOriginalAndConvertCourse({
        userId: user.id,
        courseId: data.id,
        file: params.file,
      });
    }

    return data.id;
  } catch {
    return null;
  }
}
