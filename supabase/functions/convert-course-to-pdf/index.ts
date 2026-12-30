// supabase/functions/convert-course-to-pdf/index.ts
// Convertit un support de cours original (.pdf, Office via Gotenberg LibreOffice, images via Gotenberg Chromium)
// en PDF canonique dans course-viewers, extrait le texte indexé [PAGE 1]...[PAGE N] dans course_document_pages,
// et met à jour les métadonnées sur public.courses.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireAuth } from "../_shared/auth-guard.ts";
import { extractPdfPages, type ExtractedPdfPage } from "../_shared/pdfPageExtractor.ts";
import {
  ALLOWED_SOURCE_BUCKETS,
  validateUserStorageSourcePath,
  type AllowedSourceBucket,
} from "../_shared/pdfPageTextUtils.ts";

const OFFICE_EXTS = new Set(["pptx", "ppt", "docx", "doc", "xlsx", "xls", "odp", "odt", "ods", "rtf"]);
const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);
const PAGE_UPSERT_BATCH_SIZE = 50;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonResponse(
  payload: unknown,
  corsHeaders: Record<string, string>,
  status = 200,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function downloadOriginalBlob(
  supabaseUser: SupabaseClient,
  userId: string,
  rawPath: string,
  preferredBucket?: string,
): Promise<{ blob: Blob; bucket: AllowedSourceBucket; normalizedPath: string }> {
  const validPreferred =
    preferredBucket && (ALLOWED_SOURCE_BUCKETS as readonly string[]).includes(preferredBucket)
      ? (preferredBucket as AllowedSourceBucket)
      : undefined;

  if (preferredBucket && !validPreferred) {
    throw new Error("Bucket source non autorisé.");
  }

  const candidates: AllowedSourceBucket[] = validPreferred
    ? [validPreferred, ...ALLOWED_SOURCE_BUCKETS.filter((b) => b !== validPreferred)]
    : [...ALLOWED_SOURCE_BUCKETS];

  let lastError = "Fichier original introuvable dans le stockage.";
  for (const bucket of candidates) {
    const checked = validateUserStorageSourcePath(userId, rawPath, bucket);
    if (!checked.ok) {
      throw new Error(checked.reason);
    }
    const { data, error } = await supabaseUser.storage.from(checked.bucket).download(checked.normalizedPath);
    if (!error && data) {
      return { blob: data, bucket: checked.bucket, normalizedPath: checked.normalizedPath };
    }
    if (error?.message) lastError = `${checked.bucket}: ${error.message}`;
  }

  throw new Error(`Téléchargement du support original impossible (${lastError})`);
}

function resolveGotenbergConfig(): { baseUrl: string; authHeader: string } {
  const rawUrl = Deno.env.get("GOTENBERG_URL")?.trim();
  const user = Deno.env.get("GOTENBERG_USER")?.trim();
  const pass = Deno.env.get("GOTENBERG_PASS")?.trim();

  if (!rawUrl || !user || !pass) {
    throw new Error(
      "Service de conversion Office/Image non configuré (secrets GOTENBERG_URL, GOTENBERG_USER et GOTENBERG_PASS requis pour les fichiers non-PDF).",
    );
  }

  return {
    baseUrl: rawUrl.replace(/\/+$/, ""),
    authHeader: `Basic ${btoa(`${user}:${pass}`)}`,
  };
}

async function convertViaGotenbergLibreOffice(file: Blob, filename: string): Promise<Uint8Array> {
  const { baseUrl, authHeader } = resolveGotenbergConfig();
  const form = new FormData();
  form.append("files", file, filename);
  form.append("losslessImageCompression", "false");
  form.append("quality", "85");

  const res = await fetch(`${baseUrl}/forms/libreoffice/convert`, {
    method: "POST",
    headers: { Authorization: authHeader },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Gotenberg LibreOffice ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

async function convertImageViaGotenbergChromium(file: Blob, ext: string): Promise<Uint8Array> {
  const { baseUrl, authHeader } = resolveGotenbergConfig();
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64 = btoa(binary);
  const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  const html = `<!doctype html><html><body style="margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;"><img src="data:${mime};base64,${base64}" style="max-width:100%;max-height:100vh;object-fit:contain;" /></body></html>`;

  const form = new FormData();
  form.append("files", new Blob([html], { type: "text/html" }), "index.html");
  form.append("marginTop", "0");
  form.append("marginBottom", "0");
  form.append("marginLeft", "0");
  form.append("marginRight", "0");

  const res = await fetch(`${baseUrl}/forms/chromium/convert/html`, {
    method: "POST",
    headers: { Authorization: authHeader },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Gotenberg Chromium ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

async function persistDocumentPages(
  supabaseAdmin: SupabaseClient,
  documentId: string,
  userId: string,
  pages: ExtractedPdfPage[],
): Promise<void> {
  const { error: delErr } = await supabaseAdmin
    .from("course_document_pages")
    .delete()
    .eq("document_id", documentId)
    .gt("page_number", pages.length);

  if (delErr) throw new Error(`Purge des pages obsolètes échouée : ${delErr.message}`);

  const rows = pages.map((p) => ({
    document_id: documentId,
    user_id: userId,
    page_number: p.pageNumber,
    raw_text: p.rawText,
    char_count: p.charCount,
    is_scanned: p.isScanned,
    updated_at: new Date().toISOString(),
  }));

  for (let i = 0; i < rows.length; i += PAGE_UPSERT_BATCH_SIZE) {
    const batch = rows.slice(i, i + PAGE_UPSERT_BATCH_SIZE);
    const { error: upsertErr } = await supabaseAdmin
      .from("course_document_pages")
      .upsert(batch, { onConflict: "document_id,page_number" });

    if (upsertErr) {
      throw new Error(`Indexation du lot de pages ${i + 1} échouée : ${upsertErr.message}`);
    }
  }
}

serve(async (req: Request) => {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;

  const { user, supabaseUser, supabaseAdmin, corsHeaders } = auth;

  let body: { documentId?: string; sourceBucket?: string } = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Corps JSON invalide." }, corsHeaders, 400);
  }

  const documentId = typeof body.documentId === "string" ? body.documentId.trim() : "";
  if (!documentId || !UUID_RE.test(documentId)) {
    return jsonResponse({ error: "Identifiant de document invalide." }, corsHeaders, 400);
  }

  const { data: doc, error: docErr } = await supabaseAdmin
    .from("courses")
    .select("id, user_id, original_file_path, file_path")
    .eq("id", documentId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (docErr || !doc) {
    return jsonResponse({ error: "Document introuvable." }, corsHeaders, 404);
  }

  const sourcePath = (doc.original_file_path || doc.file_path || "").trim();
  if (!sourcePath) {
    await supabaseAdmin
      .from("courses")
      .update({
        conversion_status: "failed",
        conversion_error: "Aucun fichier original archivé pour ce cours.",
      })
      .eq("id", doc.id);
    return jsonResponse({ error: "Aucun fichier original archivé pour ce cours." }, corsHeaders, 400);
  }

  await supabaseAdmin
    .from("courses")
    .update({ conversion_status: "processing", conversion_error: null })
    .eq("id", doc.id);

  try {
    const { blob: originalBlob, normalizedPath } = await downloadOriginalBlob(
      supabaseUser,
      user.id,
      sourcePath,
      typeof body.sourceBucket === "string" ? body.sourceBucket.trim() : undefined,
    );

    const ext = normalizedPath.split("?")[0].split(".").pop()?.toLowerCase() ?? "";

    const hasGotenberg = Boolean(
      Deno.env.get("GOTENBERG_URL")?.trim() &&
        Deno.env.get("GOTENBERG_USER")?.trim() &&
        Deno.env.get("GOTENBERG_PASS")?.trim(),
    );
    const CLIENT_SIDE_EXTS = new Set(["docx", "pptx", "png", "jpg", "jpeg", "webp"]);
    if (ext !== "pdf" && !hasGotenberg && CLIENT_SIDE_EXTS.has(ext)) {
      await supabaseAdmin
        .from("courses")
        .update({
          original_file_path: doc.original_file_path || sourcePath,
          viewer_pdf_path: null,
          page_count: null,
          scanned_page_count: 0,
          conversion_status: "ready",
          conversion_error: null,
        })
        .eq("id", doc.id);

      return jsonResponse({ status: "ready", clientRendered: true }, corsHeaders, 200);
    }

    let pdfBytes: Uint8Array;

    if (ext === "pdf") {
      pdfBytes = new Uint8Array(await originalBlob.arrayBuffer());
    } else if (OFFICE_EXTS.has(ext)) {
      pdfBytes = await convertViaGotenbergLibreOffice(originalBlob, `source.${ext}`);
    } else if (IMAGE_EXTS.has(ext)) {
      pdfBytes = await convertImageViaGotenbergChromium(originalBlob, ext);
    } else {
      throw new Error(`Format non pris en charge pour la conversion : .${ext || "inconnu"}`);
    }

    // 1. Upload du PDF canonique dans le bucket course-viewers
    const viewerPdfPath = `${user.id}/${doc.id}/viewer.pdf`;
    const { error: upErr } = await supabaseAdmin.storage
      .from("course-viewers")
      .upload(viewerPdfPath, pdfBytes, {
        contentType: "application/pdf",
        upsert: true,
      });

    if (upErr) throw new Error(`Enregistrement du PDF échoué : ${upErr.message}`);

    // 2. Extraction texte page par page [PAGE 1]...[PAGE N]
    const extraction = await extractPdfPages(pdfBytes);

    // 3. Alimentation de course_document_pages (lots de 50 + purge des pages excédentaires)
    await persistDocumentPages(supabaseAdmin, doc.id, user.id, extraction.pages);

    // 4. Finalisation des métadonnées sur public.courses
    const { error: metaErr } = await supabaseAdmin
      .from("courses")
      .update({
        original_file_path: doc.original_file_path || sourcePath,
        viewer_pdf_path: viewerPdfPath,
        page_count: extraction.pageCount,
        scanned_page_count: extraction.scannedPageCount,
        conversion_status: "ready",
        conversion_error: null,
      })
      .eq("id", doc.id);

    if (metaErr) throw new Error(`Mise à jour des métadonnées échouée : ${metaErr.message}`);

    return jsonResponse(
      {
        status: "ready",
        viewerPdfPath,
        pageCount: extraction.pageCount,
        scannedPageCount: extraction.scannedPageCount,
      },
      corsHeaders,
      200,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur de préparation du document.";
    await supabaseAdmin
      .from("courses")
      .update({
        conversion_status: "failed",
        conversion_error: message.slice(0, 500),
      })
      .eq("id", doc.id);

    return jsonResponse({ error: message }, corsHeaders, 500);
  }
});
