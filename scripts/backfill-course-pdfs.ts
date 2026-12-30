// scripts/backfill-course-pdfs.ts
// Script Deno local de migration des cours existants (public.courses) vers course-viewers + course_document_pages.
// Usage :
//   deno run --env-file=.env.migration --allow-net --allow-env scripts/backfill-course-pdfs.ts --dry-run --source-bucket=course-originals

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  extractPdfPages,
  type ExtractedPdfPage,
} from "../supabase/functions/_shared/pdfPageExtractor.ts";

const OFFICE_EXTS = new Set(["pptx", "ppt", "docx", "doc", "xlsx", "xls", "odp", "odt", "ods", "rtf"]);
const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);
const PAGE_UPSERT_BATCH_SIZE = 50;

interface CliOptions {
  dryRun: boolean;
  retryFailed: boolean;
  limit: number | null;
  concurrency: number;
  sourceBucket: string;
  delayMs: number;
}

interface LegacyDocumentRow {
  id: string;
  user_id: string;
  title: string | null;
  original_file_path: string;
  conversion_status: string;
}

interface MigrationStats {
  total: number;
  succeeded: number;
  failed: number;
  skipped: number;
  totalPages: number;
  totalScannedPages: number;
}

function parseCliArgs(args: string[]): CliOptions {
  const getValue = (flag: string): string | undefined => {
    const prefix = `${flag}=`;
    const match = args.find((a) => a.startsWith(prefix));
    return match ? match.slice(prefix.length) : undefined;
  };

  const limitRaw = getValue("--limit");
  const concurrencyRaw = getValue("--concurrency");
  const delayRaw = getValue("--delay-ms");

  return {
    dryRun: args.includes("--dry-run"),
    retryFailed: args.includes("--retry-failed"),
    limit: limitRaw ? Math.max(1, Number.parseInt(limitRaw, 10)) : null,
    concurrency: concurrencyRaw ? Math.min(4, Math.max(1, Number.parseInt(concurrencyRaw, 10))) : 2,
    sourceBucket: getValue("--source-bucket") ?? "course-originals",
    delayMs: delayRaw ? Math.max(0, Number.parseInt(delayRaw, 10)) : 300,
  };
}

function requireEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) {
    throw new Error(`Variable d'environnement manquante : ${name}`);
  }
  return value;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeStoragePath(rawPath: string, bucket: string): string {
  let clean = rawPath.trim().replace(/^\/+/, "");
  if (clean.startsWith(`${bucket}/`)) {
    clean = clean.slice(bucket.length + 1);
  }
  return clean;
}

function extractExtension(path: string): string {
  const withoutQuery = path.split("?")[0];
  return withoutQuery.split(".").pop()?.toLowerCase() ?? "";
}

async function fetchWithRetry(
  url: string,
  initFactory: () => RequestInit,
  maxAttempts = 3,
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, initFactory());
      if (res.ok) return res;

      const isTransient = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;
      if (!isTransient || attempt === maxAttempts) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      }
      await res.body?.cancel();
    } catch (err) {
      lastError = err;
      if (attempt === maxAttempts) throw err;
    }

    const backoffMs = 2000 * attempt;
    console.warn(`  [retry ${attempt}/${maxAttempts - 1}] attente ${backoffMs} ms...`);
    await sleep(backoffMs);
  }

  throw lastError;
}

function buildGotenbergAuthHeader(): string {
  const user = requireEnv("GOTENBERG_USER");
  const pass = requireEnv("GOTENBERG_PASS");
  return `Basic ${btoa(`${user}:${pass}`)}`;
}

async function convertOfficeToPdf(file: Blob, filename: string): Promise<Uint8Array> {
  const baseUrl = requireEnv("GOTENBERG_URL").replace(/\/+$/, "");
  const auth = buildGotenbergAuthHeader();

  const res = await fetchWithRetry(`${baseUrl}/forms/libreoffice/convert`, () => {
    const form = new FormData();
    form.append("files", file, filename);
    form.append("losslessImageCompression", "false");
    form.append("quality", "85");
    return {
      method: "POST",
      headers: { Authorization: auth },
      body: form,
    };
  });

  return new Uint8Array(await res.arrayBuffer());
}

async function convertImageToPdf(file: Blob, ext: string): Promise<Uint8Array> {
  const baseUrl = requireEnv("GOTENBERG_URL").replace(/\/+$/, "");
  const auth = buildGotenbergAuthHeader();

  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64 = btoa(binary);
  const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  const html = `<!doctype html><html><body style="margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;"><img src="data:${mime};base64,${base64}" style="max-width:100%;max-height:100vh;object-fit:contain;" /></body></html>`;

  const res = await fetchWithRetry(`${baseUrl}/forms/chromium/convert/html`, () => {
    const form = new FormData();
    form.append("files", new Blob([html], { type: "text/html" }), "index.html");
    form.append("marginTop", "0");
    form.append("marginBottom", "0");
    form.append("marginLeft", "0");
    form.append("marginRight", "0");
    return {
      method: "POST",
      headers: { Authorization: auth },
      body: form,
    };
  });

  return new Uint8Array(await res.arrayBuffer());
}

async function persistDocumentPages(
  supabase: SupabaseClient,
  documentId: string,
  userId: string,
  pages: ExtractedPdfPage[],
): Promise<void> {
  const { error: delErr } = await supabase
    .from("course_document_pages")
    .delete()
    .eq("document_id", documentId)
    .gt("page_number", pages.length);

  if (delErr) throw new Error(`Purge pages failed: ${delErr.message}`);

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
    const { error: upsertErr } = await supabase
      .from("course_document_pages")
      .upsert(batch, { onConflict: "document_id,page_number" });

    if (upsertErr) {
      throw new Error(`Upsert pages batch ${i + 1} failed: ${upsertErr.message}`);
    }
  }
}

async function processOneDocument(
  supabase: SupabaseClient,
  doc: LegacyDocumentRow,
  options: CliOptions,
  stats: MigrationStats,
  indexLabel: string,
): Promise<void> {
  const normalizedPath = normalizeStoragePath(doc.original_file_path, options.sourceBucket);
  const ext = extractExtension(normalizedPath);
  const title = doc.title ?? doc.id;

  if (ext !== "pdf" && !OFFICE_EXTS.has(ext) && !IMAGE_EXTS.has(ext)) {
    stats.skipped++;
    console.log(`${indexLabel} [IGNORE] ${title} — extension non supportée (.${ext || "aucune"})`);
    return;
  }

  if (options.dryRun) {
    console.log(`${indexLabel} [DRY-RUN] ${title} (.${ext}) -> ${options.sourceBucket}/${normalizedPath}`);
    return;
  }

  const startedAt = performance.now();

  await supabase
    .from("courses")
    .update({ conversion_status: "processing", conversion_error: null })
    .eq("id", doc.id);

  try {
    const { data: originalBlob, error: dlErr } = await supabase.storage
      .from(options.sourceBucket)
      .download(normalizedPath);

    if (dlErr || !originalBlob) {
      throw new Error(`Téléchargement impossible (${options.sourceBucket}/${normalizedPath}) : ${dlErr?.message}`);
    }

    let pdfBytes: Uint8Array;
    if (ext === "pdf") {
      pdfBytes = new Uint8Array(await originalBlob.arrayBuffer());
    } else if (OFFICE_EXTS.has(ext)) {
      pdfBytes = await convertOfficeToPdf(originalBlob, `source.${ext}`);
    } else {
      pdfBytes = await convertImageToPdf(originalBlob, ext);
    }

    const viewerPdfPath = `${doc.user_id}/${doc.id}/viewer.pdf`;
    const { error: upErr } = await supabase.storage
      .from("course-viewers")
      .upload(viewerPdfPath, pdfBytes, {
        contentType: "application/pdf",
        upsert: true,
      });

    if (upErr) throw new Error(`Upload course-viewers échoué : ${upErr.message}`);

    const extraction = await extractPdfPages(pdfBytes);
    await persistDocumentPages(supabase, doc.id, doc.user_id, extraction.pages);

    const { error: metaErr } = await supabase
      .from("courses")
      .update({
        viewer_pdf_path: viewerPdfPath,
        page_count: extraction.pageCount,
        scanned_page_count: extraction.scannedPageCount,
        conversion_status: "ready",
        conversion_error: null,
      })
      .eq("id", doc.id);

    if (metaErr) throw new Error(`Mise à jour courses échouée : ${metaErr.message}`);

    const elapsed = ((performance.now() - startedAt) / 1000).toFixed(1);
    stats.succeeded++;
    stats.totalPages += extraction.pageCount;
    stats.totalScannedPages += extraction.scannedPageCount;

    console.log(
      `${indexLabel} [OK] ${title} (.${ext}) — ${extraction.pageCount} p. (${extraction.scannedPageCount} scans) en ${elapsed}s`,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    stats.failed++;

    await supabase
      .from("courses")
      .update({
        conversion_status: "failed",
        conversion_error: message.slice(0, 500),
      })
      .eq("id", doc.id);

    console.error(`${indexLabel} [ECHEC] ${title} — ${message}`);
  }
}

async function fetchTargetDocuments(
  supabase: SupabaseClient,
  options: CliOptions,
): Promise<LegacyDocumentRow[]> {
  const statuses = options.retryFailed ? ["pending", "failed", "processing"] : ["pending"];
  const pageSize = 200;
  const collected: LegacyDocumentRow[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("courses")
      .select("id, user_id, title, original_file_path, conversion_status")
      .in("conversion_status", statuses)
      .not("original_file_path", "is", null)
      .order("created_at", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) throw new Error(`Lecture courses échouée : ${error.message}`);
    if (!data || data.length === 0) break;

    collected.push(...(data as LegacyDocumentRow[]));
    if (options.limit && collected.length >= options.limit) {
      return collected.slice(0, options.limit);
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return collected;
}

async function main() {
  const options = parseCliArgs(Deno.args);
  const supabase = createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  );

  console.log("Configuration migration :", {
    dryRun: options.dryRun,
    retryFailed: options.retryFailed,
    limit: options.limit ?? "tous",
    concurrency: options.concurrency,
    sourceBucket: options.sourceBucket,
  });

  const docs = await fetchTargetDocuments(supabase, options);
  if (docs.length === 0) {
    console.log("Aucun document à migrer.");
    return;
  }

  console.log(`${docs.length} document(s) à traiter...\n`);

  const stats: MigrationStats = {
    total: docs.length,
    succeeded: 0,
    failed: 0,
    skipped: 0,
    totalPages: 0,
    totalScannedPages: 0,
  };

  const startedGlobal = performance.now();
  let cursor = 0;

  const workers = Array.from({ length: Math.min(options.concurrency, docs.length) }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= docs.length) break;
      const label = `[${idx + 1}/${docs.length}]`;
      await processOneDocument(supabase, docs[idx], options, stats, label);
      if (!options.dryRun && options.delayMs > 0) {
        await sleep(options.delayMs);
      }
    }
  });

  await Promise.all(workers);

  const totalSec = ((performance.now() - startedGlobal) / 1000).toFixed(1);
  console.log("\n--- Bilan de migration ---");
  console.log(`Documents ciblés   : ${stats.total}`);
  console.log(`Convertis & indexés: ${stats.succeeded}`);
  console.log(`Échecs             : ${stats.failed}`);
  console.log(`Ignorés            : ${stats.skipped}`);
  console.log(`Pages indexées     : ${stats.totalPages} (dont ${stats.totalScannedPages} scans)`);
  console.log(`Durée totale       : ${totalSec}s`);
}

if (import.meta.main) {
  await main();
}
