// src/hooks/useFileReader.ts
// Lecteur documentaire universel haute vitesse : PDF (vectoriel parallèle + reconnaissance optique + OCR local),
// PowerPoint (.pptx ET .ppt binaire OLE2), Word (.docx ET .doc), ODT, RTF, TXT/MD et Images, avec cache persistant.
import { useState, useCallback, useRef } from "react";
import { get as idbGet, set as idbSet } from "idb-keyval";
import { supabase } from "@/integrations/supabase/client";
import { getEdgeAccessToken } from "@/lib/edgeAuth";

export interface ReadingProgress {
  stage: string;
  pct?: number;
  page?: number;
  total?: number;
}
export type FileReaderProgress = ReadingProgress;

export interface ReadFileOptions {
  mode?: "courses" | "annales";
  forceFullExtraction?: boolean;
  stripHandwrittenCorrections?: boolean;
  preferMistralPdfOcr?: boolean;
  disableLocalOcrFallback?: boolean;
  onProgress?: (progress: ReadingProgress) => void;
}

export interface ReadFileResult {
  success: boolean;
  content: string;
  usedVision?: boolean;
  usedLocalOcr?: boolean;
  pageCount?: number;
  extractionMethod?: "vector" | "vision" | "ocr" | "office" | "legacy_binary" | "text";
  error?: string;
}

const SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? "/supabase-proxy"
    : import.meta.env.VITE_SUPABASE_URL || "https://vhzdbhdyytvaipkbcsvs.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

const FILE_EXTRACT_CACHE_KEY = "dawjang_file_extract_cache_v2";
const MAX_CACHED_EXTRACTIONS = 60;

interface CachedFileExtractionEntry {
  result: ReadFileResult;
  updatedAt: number;
}

const memoryExtractCache = new Map<string, CachedFileExtractionEntry>();
let idbExtractCacheLoaded = false;

function canUseExtractionCache(file: File): boolean {
  if (!file || file.size < 128) return false;
  if (import.meta.env.MODE === "test") return false;
  return true;
}

function buildFileExtractionCacheKey(file: File, mode: string, forceFull: boolean): string {
  return `${file.name}::${file.size}::${file.lastModified || 0}::${mode}::${forceFull ? "full" : "smart"}`;
}

async function getCachedExtraction(cacheKey: string): Promise<ReadFileResult | null> {
  const mem = memoryExtractCache.get(cacheKey);
  if (mem?.result?.success && mem.result.content.length >= 20) {
    return mem.result;
  }
  if (!idbExtractCacheLoaded) {
    idbExtractCacheLoaded = true;
    try {
      const persisted = await idbGet<Record<string, CachedFileExtractionEntry>>(FILE_EXTRACT_CACHE_KEY);
      if (persisted && typeof persisted === "object") {
        for (const [k, v] of Object.entries(persisted)) {
          if (v?.result?.success && v.result.content?.length >= 20) {
            memoryExtractCache.set(k, v);
          }
        }
      }
    } catch {
      // ignore IndexedDB unavailability
    }
  }
  const hydrated = memoryExtractCache.get(cacheKey);
  return hydrated?.result?.success && hydrated.result.content.length >= 20 ? hydrated.result : null;
}

async function saveCachedExtraction(cacheKey: string, result: ReadFileResult): Promise<void> {
  if (!result.success || result.content.length < 20) return;
  memoryExtractCache.set(cacheKey, { result, updatedAt: Date.now() });
  if (memoryExtractCache.size > MAX_CACHED_EXTRACTIONS) {
    const oldest = [...memoryExtractCache.entries()]
      .sort((a, b) => a[1].updatedAt - b[1].updatedAt)
      .slice(0, memoryExtractCache.size - MAX_CACHED_EXTRACTIONS);
    for (const [k] of oldest) {
      memoryExtractCache.delete(k);
    }
  }
  try {
    const serialized: Record<string, CachedFileExtractionEntry> = {};
    for (const [k, v] of memoryExtractCache.entries()) {
      serialized[k] = v;
    }
    await idbSet(FILE_EXTRACT_CACHE_KEY, serialized);
  } catch {
    // ignore IndexedDB quota
  }
}

function stripNullBytes(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    if (input.charCodeAt(i) !== 0) out += input[i];
  }
  return out;
}

// ============================================================================
// 1. LECTEUR BINAIRE OLE2 / CFB NATIF POUR ANCIENS FICHIERS .PPT & .DOC
// ============================================================================
const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ENDOFCHAIN = 0xfffffffe;
const FREESECT = 0xffffffff;

function isOle2Container(bytes: Uint8Array): boolean {
  if (bytes.length < 512) return false;
  for (let i = 0; i < OLE2_MAGIC.length; i++) {
    if (bytes[i] !== OLE2_MAGIC[i]) return false;
  }
  return true;
}

function readOle2Stream(buffer: ArrayBuffer, targetStreamName: string): Uint8Array | null {
  const bytes = new Uint8Array(buffer);
  if (!isOle2Container(bytes)) return null;
  const dv = new DataView(buffer);

  const sectorShift = dv.getUint16(30, true);
  if (sectorShift < 7 || sectorShift > 16) return null;
  const sectorSize = 1 << sectorShift;
  const entriesPerSector = sectorSize >>> 2;

  const firstDirSector = dv.getUint32(48, true);
  let difatSector = dv.getUint32(68, true);
  const numDifatSectors = dv.getUint32(72, true);

  // 1. Collecte des secteurs FAT depuis l'en-tête (109 entrées) puis les secteurs DIFAT
  const fatSectorIds: number[] = [];
  for (let i = 0; i < 109; i++) {
    const sid = dv.getUint32(76 + i * 4, true);
    if (sid === FREESECT || sid === ENDOFCHAIN) break;
    fatSectorIds.push(sid);
  }

  let difatLoops = 0;
  while (
    difatSector !== FREESECT &&
    difatSector !== ENDOFCHAIN &&
    difatLoops < Math.min(numDifatSectors + 2, 256)
  ) {
    const base = (difatSector + 1) * sectorSize;
    if (base + sectorSize > bytes.length) break;
    for (let i = 0; i < entriesPerSector - 1; i++) {
      const sid = dv.getUint32(base + i * 4, true);
      if (sid !== FREESECT && sid !== ENDOFCHAIN) fatSectorIds.push(sid);
    }
    difatSector = dv.getUint32(base + (entriesPerSector - 1) * 4, true);
    difatLoops++;
  }

  // 2. Assemblage de la table FAT
  const fat = new Uint32Array(fatSectorIds.length * entriesPerSector);
  for (let f = 0; f < fatSectorIds.length; f++) {
    const base = (fatSectorIds[f] + 1) * sectorSize;
    if (base + sectorSize > bytes.length) continue;
    for (let i = 0; i < entriesPerSector; i++) {
      fat[f * entriesPerSector + i] = dv.getUint32(base + i * 4, true);
    }
  }

  const readChain = (startSector: number, maxBytes?: number): Uint8Array => {
    const chunks: Uint8Array[] = [];
    const visited = new Set<number>();
    let sec = startSector;
    let collected = 0;

    while (sec !== ENDOFCHAIN && sec !== FREESECT && sec < fat.length && !visited.has(sec)) {
      visited.add(sec);
      const offset = (sec + 1) * sectorSize;
      if (offset >= bytes.length) break;
      const available = Math.min(sectorSize, bytes.length - offset);
      const take = maxBytes !== undefined ? Math.min(available, maxBytes - collected) : available;
      if (take <= 0) break;
      chunks.push(bytes.subarray(offset, offset + take));
      collected += take;
      if (maxBytes !== undefined && collected >= maxBytes) break;
      sec = fat[sec];
    }

    const out = new Uint8Array(collected);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  };

  // 3. Lecture du répertoire racine et recherche du flux demandé
  const dirBytes = readChain(firstDirSector);
  const dirDv = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
  const utf16Decoder = new TextDecoder("utf-16le");
  const wanted = targetStreamName.toLowerCase();

  for (let off = 0; off + 128 <= dirBytes.length; off += 128) {
    const objType = dirBytes[off + 66];
    if (objType !== 2) continue; // 2 = Stream
    const nameByteLen = dirDv.getUint16(off + 64, true);
    if (nameByteLen < 2 || nameByteLen > 64) continue;
    const rawName = stripNullBytes(
      utf16Decoder.decode(dirBytes.subarray(off, off + Math.max(0, nameByteLen - 2)))
    )
      .trim()
      .toLowerCase();
    if (rawName === wanted) {
      const startSec = dirDv.getUint32(off + 116, true);
      const streamSize = dirDv.getUint32(off + 120, true);
      if (streamSize > 0) {
        return readChain(startSec, streamSize);
      }
    }
  }

  return null;
}

function cleanLegacySlideLine(raw: string): string {
  let normalizedChars = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code === 11) {
      normalizedChars += "\n";
    } else if ((code >= 0 && code <= 8) || (code >= 14 && code <= 31) || code === 127) {
      normalizedChars += " ";
    } else {
      normalizedChars += raw[i];
    }
  }
  return normalizedChars
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isBoilerplatePptString(s: string): boolean {
  if (s.length < 2) return true;
  if (/^(arial|calibri|times new roman|cambria|verdana|tahoma|helvetica|wingdings|symbol|monotype|default design|slide layout|click to edit|cliquez pour modifier)$/i.test(s)) {
    return true;
  }
  if (/^[*•\-_–—.,;:/\\|]+$/.test(s)) return true;
  return false;
}

async function readLegacyPptFile(file: File): Promise<{ text: string; slideCount: number }> {
  const arrayBuffer = await file.arrayBuffer();
  // Certains fichiers .ppt sont en réalité des .pptx renommés (ZIP "PK")
  const head = new Uint8Array(arrayBuffer.slice(0, 4));
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const pptxText = await readPowerPointFile(file);
    return { text: pptxText, slideCount: (pptxText.match(/--- Diapositive/g) || []).length };
  }

  const stream = readOle2Stream(arrayBuffer, "PowerPoint Document") || new Uint8Array(arrayBuffer);
  const dv = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  const utf16 = new TextDecoder("utf-16le");
  const win1252 = new TextDecoder("windows-1252");

  const slides: string[][] = [];
  let currentSlide: string[] = [];

  const flushSlide = () => {
    const cleaned = currentSlide.filter((l) => !isBoilerplatePptString(l));
    if (cleaned.length > 0) slides.push(cleaned);
    currentSlide = [];
  };

  // Parcours structuré des enregistrements MS-PPT (Slide 0x03EE, TextCharsAtom 0x0FA0, TextBytesAtom 0x0FA8)
  const walkRecords = (start: number, end: number, depth = 0) => {
    if (depth > 18) return;
    let pos = start;
    while (pos + 8 <= end) {
      const verInst = dv.getUint16(pos, true);
      const recType = dv.getUint16(pos + 2, true);
      const recLen = dv.getUint32(pos + 4, true);
      const ver = verInst & 0x000f;
      const payloadStart = pos + 8;
      const payloadEnd = payloadStart + recLen;

      if (recLen > end - payloadStart) break;

      if (recType === 0x03ee) {
        // Nouveau conteneur Slide
        flushSlide();
      }

      if (recType === 0x0fa0 && recLen >= 2 && recLen <= 200000) {
        const text = cleanLegacySlideLine(utf16.decode(stream.subarray(payloadStart, payloadEnd)));
        if (text && !isBoilerplatePptString(text)) currentSlide.push(text);
      } else if (recType === 0x0fa8 && recLen >= 1 && recLen <= 200000) {
        const text = cleanLegacySlideLine(win1252.decode(stream.subarray(payloadStart, payloadEnd)));
        if (text && !isBoilerplatePptString(text)) currentSlide.push(text);
      } else if (ver === 0x000f && recLen > 0) {
        walkRecords(payloadStart, payloadEnd, depth + 1);
      }

      pos = payloadEnd;
    }
  };

  walkRecords(0, stream.length);
  flushSlide();

  // Filet de secours par scan direct si le conteneur racine a un décalage non standard
  if (slides.length === 0) {
    const fallbackLines: string[] = [];
    for (let i = 0; i + 8 < stream.length; i++) {
      const verInst = dv.getUint16(i, true);
      const recType = dv.getUint16(i + 2, true);
      if (verInst !== 0x0000 || (recType !== 0x0fa0 && recType !== 0x0fa8)) continue;
      const recLen = dv.getUint32(i + 4, true);
      if (recLen < 4 || recLen > 120000 || i + 8 + recLen > stream.length) continue;
      const slice = stream.subarray(i + 8, i + 8 + recLen);
      const raw = recType === 0x0fa0 ? utf16.decode(slice) : win1252.decode(slice);
      const cleaned = cleanLegacySlideLine(raw);
      if (cleaned.length >= 3 && !isBoilerplatePptString(cleaned) && /[a-zA-ZÀ-ÿ]{3,}/.test(cleaned)) {
        fallbackLines.push(cleaned);
        i += 7 + recLen;
      }
    }
    if (fallbackLines.length > 0) {
      slides.push(Array.from(new Set(fallbackLines)));
    }
  }

  const formatted = slides
    .map((lines, idx) => `--- Diapositive ${idx + 1} ---\n${Array.from(new Set(lines)).join("\n")}`)
    .join("\n\n")
    .trim();

  return { text: formatted, slideCount: slides.length };
}

async function readLegacyDocFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const head = new Uint8Array(arrayBuffer.slice(0, 4));
  // Certains .doc sont des .docx ou .rtf renommés
  if (head[0] === 0x50 && head[1] === 0x4b) return readDocxFile(file);
  if (head[0] === 0x7b && head[1] === 0x5c) return stripRtfToText(await file.text());

  const stream = readOle2Stream(arrayBuffer, "WordDocument") || new Uint8Array(arrayBuffer);
  const win1252 = new TextDecoder("windows-1252");
  const utf16 = new TextDecoder("utf-16le");

  // Extraction des segments textuels lisibles (UTF-16LE puis Latin-1)
  const splitControlRuns = (decoded: string): string[] => {
    const segments: string[] = [];
    let current = "";
    for (let i = 0; i < decoded.length; i++) {
      const code = decoded.charCodeAt(i);
      if (code === 13) {
        current += "\n";
      } else if ((code >= 0 && code <= 8) || (code >= 11 && code <= 31) || (code >= 127 && code <= 159)) {
        if (current) {
          segments.push(current);
          current = "";
        }
      } else {
        current += decoded[i];
      }
    }
    if (current) segments.push(current);
    return segments;
  };

  const extractReadableRuns = (decoded: string): string[] => {
    const rawRuns = splitControlRuns(decoded)
      .map((s) => s.replace(/\s+/g, " ").trim())
      .filter((s) => s.length >= 18 && /[a-zA-ZÀ-ÿ]{4,}/.test(s) && !/^[A-Z0-9_\\/.:-]+$/.test(s));
    return rawRuns.filter((s) => {
      const letters = (s.match(/[a-zA-ZÀ-ÿ0-9\s.,;:!?()'’"«»\-°%/+]/g) || []).length;
      return letters / s.length >= 0.85;
    });
  };

  const runs16 = extractReadableRuns(utf16.decode(stream));
  const runs8 = extractReadableRuns(win1252.decode(stream));
  const best = runs16.join("\n").length >= runs8.join("\n").length ? runs16 : runs8;
  return Array.from(new Set(best)).join("\n\n").trim();
}

// ============================================================================
// 2. CONFIGURATION PDF.JS, DIAGNOSTIC DE QUALITÉ TEXTE & VISION OCR
// ============================================================================
interface PdfJsModuleLike {
  version?: string;
  GlobalWorkerOptions?: { workerSrc?: string };
  getDocument: (params: Record<string, unknown>) => { promise: Promise<PdfDocumentLike> };
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
}

const WORD_PUA_BULLET_REGEX =
  /[\uf0b7\uf0a7\uf071\uf0fc\uf06f\uf0d8\uf0a8\uf0fe\uf076\u274f\u2751\u2752❑➢►❖♦]/g;

function normalizeExtractedGlyphs(text: string): string {
  if (!text) return "";
  return text.replace(WORD_PUA_BULLET_REGEX, "•");
}

const INLINE_CHOICE_MARKER_START =
  /^(?:[•□☐■▪▫◦●∙·*–—-](?=\s*\S)|(?:\([A-Ja-j]\)|\[[A-Ja-j]\]|[A-Ja-j]\s*[.):/–-])\s*\S|[1-6]\s*[.):/–-]\s+\S)/;

function reconstructPdfPageLines(items: PdfTextItemLike[]): string[] {
  interface PositionedPiece {
    text: string;
    x: number;
    y: number;
    width: number;
    hasCoords: boolean;
    order: number;
  }

  const pieces: PositionedPiece[] = [];
  let hasDistinctCoords = false;
  let firstX: number | null = null;
  let firstY: number | null = null;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    if (typeof item.str !== "string") continue;
    const norm = normalizeExtractedGlyphs(item.str);
    if (!norm.trim()) continue;
    const tf = Array.isArray(item.transform) && item.transform.length >= 6 ? item.transform : null;
    const x = tf ? Number(tf[4]) || 0 : 0;
    const y = tf ? Number(tf[5]) || 0 : 0;
    if (tf) {
      if (firstX === null) {
        firstX = x;
        firstY = y;
      } else if (Math.abs(x - firstX) > 1 || Math.abs(y - (firstY ?? 0)) > 1) {
        hasDistinctCoords = true;
      }
    }
    const estimatedWidth =
      typeof item.width === "number" && item.width > 0 ? item.width : norm.length * 4.8;
    pieces.push({
      text: norm,
      x,
      y,
      width: estimatedWidth,
      hasCoords: Boolean(tf),
      order: idx,
    });
  }

  if (pieces.length === 0) return [];

  if (!hasDistinctCoords) {
    return pieces
      .map((p) => p.text.trim())
      .filter(Boolean);
  }

  // Regroupement spatial 2D par lignes horizontales (tolérance verticale 4.5 pt), triées du haut vers le bas
  const rows: Array<{ y: number; items: PositionedPiece[] }> = [];
  for (const piece of pieces) {
    let targetRow: { y: number; items: PositionedPiece[] } | null = null;
    let bestDy = 4.6;
    for (const row of rows) {
      const dy = Math.abs(piece.y - row.y);
      if (dy <= 4.5 && dy < bestDy) {
        bestDy = dy;
        targetRow = row;
      }
    }
    if (targetRow) {
      targetRow.items.push(piece);
      targetRow.y =
        (targetRow.y * (targetRow.items.length - 1) + piece.y) / targetRow.items.length;
    } else {
      rows.push({ y: piece.y, items: [piece] });
    }
  }

  rows.sort((a, b) => b.y - a.y || a.items[0].order - b.items[0].order);

  const lines: string[] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x || a.order - b.order);
    let currentLine = "";
    let prevRightEdge: number | null = null;

    for (const seg of row.items) {
      const cleanSeg = seg.text.replace(/\s+/g, " ");
      const trimmedSeg = cleanSeg.trim();
      if (!trimmedSeg) continue;

      if (prevRightEdge !== null) {
        const gapX = seg.x - prevRightEdge;
        // Saut de colonne PDF (ex: grille de propositions sur 2 colonnes côte à côte)
        if (gapX > 52 && INLINE_CHOICE_MARKER_START.test(trimmedSeg)) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = trimmedSeg;
          prevRightEdge = seg.x + seg.width;
          continue;
        }
        const needsSpace =
          gapX > 1.5 ||
          (!currentLine.endsWith(" ") && !cleanSeg.startsWith(" ") && gapX >= -0.5);
        currentLine += (needsSpace ? " " : "") + trimmedSeg;
      } else {
        currentLine = trimmedSeg;
      }
      prevRightEdge = Math.max(prevRightEdge ?? 0, seg.x + seg.width);
    }

    if (currentLine.trim()) lines.push(currentLine.trim());
  }

  return lines;
}

interface PdfPageLike {
  getTextContent: () => Promise<{ items: PdfTextItemLike[] }>;
  getViewport: (params: { scale: number }) => { width: number; height: number };
  render: (params: Record<string, unknown>) => { promise: Promise<void> };
}

interface PdfDocumentLike {
  numPages: number;
  getPage: (pageNum: number) => Promise<PdfPageLike>;
  destroy?: () => Promise<void>;
}

async function configurePdfJsWorker(pdfjsLib: PdfJsModuleLike): Promise<void> {
  if (typeof window === "undefined") return;
  if (pdfjsLib.GlobalWorkerOptions?.workerSrc) return;

  try {
    const workerUrl = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    if (workerUrl?.default) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl.default;
      return;
    }
  } catch {
    // Fallback CDN
  }

  if (pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${
      pdfjsLib.version || "5.4.149"
    }/build/pdf.worker.min.mjs`;
  }
}

function buildPdfDocumentInitParams(
  arrayBuffer: ArrayBuffer,
  pdfjsVersion?: string,
  safeMode = false
): Record<string, unknown> {
  const version = pdfjsVersion || "5.4.149";
  const cdnBase = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}`;
  return {
    data: new Uint8Array(arrayBuffer.slice(0)),
    wasmUrl: `${cdnBase}/wasm/`,
    iccUrl: `${cdnBase}/iccs/`,
    standardFontDataUrl: `${cdnBase}/standard_fonts/`,
    cMapUrl: `${cdnBase}/cmaps/`,
    cMapPacked: true,
    useSystemFonts: true,
    disableFontFace: safeMode,
    isEvalSupported: true,
    verbosity: 0,
  };
}

function isGarbledPdfPageText(text: string): boolean {
  const normalizedGlyphs = normalizeExtractedGlyphs(text);
  const trimmed = normalizedGlyphs.replace(/\s+/g, "");
  if (trimmed.length < 12) return true;
  let replacementCount = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (
      code === 0xfffd ||
      code === 0x25a1 ||
      code === 0x25af ||
      (code >= 0 && code <= 8) ||
      (code >= 14 && code <= 31)
    ) {
      replacementCount++;
    }
  }
  if (replacementCount / trimmed.length > 0.2) return true;
  const readableLetters = (trimmed.match(/[a-zA-ZÀ-ÿ0-9]/g) || []).length;
  return readableLetters / trimmed.length < 0.34;
}

function describePdfOpenError(err: unknown, fileName: string): string {
  const errObj = err as { name?: string; message?: string } | null;
  const name = String(errObj?.name || "");
  const msg = String(errObj?.message || "");
  if (name === "PasswordException" || /password/i.test(msg)) {
    return `« ${fileName} » est protégé par mot de passe. Déverrouillez-le avant de l'importer.`;
  }
  if (name === "InvalidPDFException" || /invalid pdf/i.test(msg)) {
    return `« ${fileName} » semble corrompu ou incomplet (en-tête PDF invalide).`;
  }
  return `Erreur de lecture sur « ${fileName} » : ${msg || "fichier illisible"}`;
}

function prepareGrayscaleScanDataUrl(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const { width, height } = canvas;
  if (width === 0 || height === 0) return null;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  let nonWhitePixels = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (r < 245 || g < 245 || b < 245) {
      nonWhitePixels++;
    }
    const lum = (r * 77 + g * 150 + b * 29) >> 8;
    const boosted = lum > 232 ? 255 : lum < 45 ? 0 : lum;
    data[i] = boosted;
    data[i + 1] = boosted;
    data[i + 2] = boosted;
  }

  // Échantillonnage compatible : si moins de ~140 pixels d'encre sur toute la page, elle est blanche
  if (nonWhitePixels <= 35) return null;

  if (typeof ctx.putImageData === "function") {
    try {
      ctx.putImageData(imgData, 0, 0);
    } catch {
      // ignore mock context without putImageData
    }
  }
  return canvas.toDataURL("image/jpeg", 0.68);
}

function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

function extractEmbeddedJpegBlobsFromPdfBytes(pdfBytes: Uint8Array, maxImages = 30): Blob[] {
  const blobs: Blob[] = [];
  const len = pdfBytes.length;
  let i = 0;

  while (i < len - 4 && blobs.length < maxImages) {
    if (
      pdfBytes[i] === 0xff &&
      pdfBytes[i + 1] === 0xd8 &&
      pdfBytes[i + 2] === 0xff &&
      [0xe0, 0xe1, 0xdb, 0xc0, 0xc2, 0xee, 0xfe].includes(pdfBytes[i + 3])
    ) {
      const start = i;
      let end = -1;
      for (let j = start + 1024; j < len - 1; j++) {
        if (pdfBytes[j] === 0xff && pdfBytes[j + 1] === 0xd9) {
          end = j + 2;
          let foundEndstream = false;
          const lookAheadLimit = Math.min(len - 9, end + 36);
          for (let k = end; k <= lookAheadLimit; k++) {
            if (
              pdfBytes[k] === 0x65 &&
              pdfBytes[k + 1] === 0x6e &&
              pdfBytes[k + 2] === 0x64 &&
              pdfBytes[k + 3] === 0x73 &&
              pdfBytes[k + 4] === 0x74
            ) {
              foundEndstream = true;
              break;
            }
          }
          if (foundEndstream) break;
        }
      }

      if (end !== -1 && end - start >= 4096) {
        blobs.push(new Blob([pdfBytes.subarray(start, end)], { type: "image/jpeg" }));
        i = end;
        continue;
      }
    }
    i++;
  }

  return blobs;
}

async function blobToDataUrl(blob: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, 1350 / Math.max(1, bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close?.();
      return null;
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const out = canvas.toDataURL("image/jpeg", 0.78);
    releaseCanvas(canvas);
    return out;
  } catch {
    return null;
  }
}

function rawBlobToBase64DataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(typeof reader.result === "string" ? reader.result : null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    } catch {
      resolve(null);
    }
  });
}

async function callVisionBatchAI(
  batch: Array<{ pageNumber: number; dataUrl: string }>,
  mode: "courses" | "annales"
): Promise<{ text: string | null; error?: string; status?: number }> {
  const payload = {
    action: "vision_ocr_extract",
    mode,
    images: batch.map((p) => ({
      pageNumber: p.pageNumber,
      mimeType: "image/jpeg",
      data: p.dataUrl.includes(",") ? p.dataUrl.split(",")[1] : p.dataUrl,
    })),
  };

  let accessToken = await getEdgeAccessToken();
  if (!accessToken) {
    return { text: null, error: "Connectez-vous pour activer la reconnaissance optique.", status: 401 };
  }

  const sendOnce = async (token: string): Promise<{ text: string | null; error?: string; status?: number }> => {
    const controller = new AbortController();
    // Strictement supérieur au timeout serveur Vision (22s) pour ne jamais couper une requête déjà facturée
    const timer = setTimeout(() => controller.abort(), 38000);
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/dawjang-exam-ai`, {
        method: "POST",
        credentials: "omit",
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (resp.ok) {
        const data = (await resp.json()) as { extractedText?: string; text?: string } | null;
        const extracted = normalizeExtractedGlyphs(String(data?.extractedText || data?.text || "")).trim();
        return extracted.length >= 10 ? { text: extracted } : { text: null, error: "Page sans texte détectable" };
      }

      const errText = await resp.text().catch(() => "");
      return { text: null, error: `HTTP ${resp.status}: ${errText.slice(0, 140)}`, status: resp.status };
    } catch (err: unknown) {
      clearTimeout(timer);
      const errMsg = err instanceof Error ? err.message : String(err || "");
      return { text: null, error: errMsg || "Erreur réseau lors de la reconnaissance optique" };
    }
  };

  if (SUPABASE_URL && SUPABASE_ANON_KEY) {
    let result = await sendOnce(accessToken);
    if (result.status === 401) {
      try {
        const refreshed = await supabase.auth.refreshSession();
        const fresh = refreshed.data?.session?.access_token;
        if (!refreshed.error && fresh && fresh !== accessToken) {
          accessToken = fresh;
          result = await sendOnce(accessToken);
        }
      } catch {
        // garde le 401
      }
    }
    // Zéro relance aveugle payante : en cas d'échec, le lot bascule immédiatement sur l'OCR local gratuit
    return result;
  }

  try {
    const { data, error } = await supabase.functions.invoke("dawjang-exam-ai", {
      body: payload,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const typedData = data as { extractedText?: string; text?: string; error?: string } | null;
    if (!error && typedData && !typedData.error) {
      const extracted = String(typedData.extractedText || typedData.text || "").trim();
      if (extracted.length >= 10) return { text: extracted };
    }
    const errObj = error as { context?: { status?: number }; status?: number; message?: string } | null;
    const status = Number(errObj?.context?.status || errObj?.status || 0) || undefined;
    return {
      text: null,
      error: errObj?.message || typedData?.error || "Reconnaissance optique indisponible",
      status,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err || "");
    return { text: null, error: errMsg || "Erreur réseau lors de la reconnaissance optique" };
  }
}

async function callMistralPdfOcrAI(
  file: File,
  numPages: number,
  mode: "courses" | "annales"
): Promise<{ text: string | null; error?: string; status?: number }> {
  const accessToken = await getEdgeAccessToken();
  if (!accessToken || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { text: null, error: "Session non disponible", status: 401 };
  }
  const pdfDataUrl = await rawBlobToBase64DataUrl(file);
  if (!pdfDataUrl) return { text: null, error: "Lecture binaire PDF impossible" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 38000);
  try {
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/dawjang-exam-ai`, {
      method: "POST",
      credentials: "omit",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "vision_ocr_extract",
        mode,
        fileName: file.name,
        pageCount: numPages,
        pdfBase64: pdfDataUrl,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as { extractedText?: string; text?: string } | null;
      const extracted = normalizeExtractedGlyphs(String(data?.extractedText || data?.text || "")).trim();
      return extracted.length >= 25 ? { text: extracted } : { text: null, error: "Mistral OCR : texte insuffisant" };
    }
    const errText = await resp.text().catch(() => "");
    return { text: null, error: `HTTP ${resp.status}: ${errText.slice(0, 140)}`, status: resp.status };
  } catch (err: unknown) {
    clearTimeout(timer);
    return { text: null, error: err instanceof Error ? err.message : String(err || "Erreur Mistral OCR") };
  }
}

async function runLocalBrowserOcrOnPages(
  pages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>,
  numPages: number,
  fileName: string,
  onProgress?: (p: ReadingProgress) => void
): Promise<{ outputs: Array<{ pageIndex: number; text: string }>; error?: string }> {
  const outputs: Array<{ pageIndex: number; text: string }> = [];
  if (typeof window === "undefined" || pages.length === 0) return { outputs };

  let worker: import("tesseract.js").Worker | null = null;
  let error: string | undefined;
  try {
    const { createTesseractWorker } = await import("@/lib/ocrEngine");
    worker = await createTesseractWorker();

    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      onProgress?.({
        stage: `OCR local : page ${p.pageNumber}/${numPages}…`,
        pct: 85 + Math.round(((i + 1) / pages.length) * 14),
        page: p.pageNumber,
        total: numPages,
      });

      try {
        const res = await worker.recognize(p.dataUrl);
        const recognizedText = String(res.data.text || "").trim();
        if (recognizedText.length >= 10) {
          outputs.push({
            pageIndex: p.pageIndex,
            text: `--- PAGE ${p.pageNumber} ---\n${recognizedText}`,
          });
        }
      } catch (err) {
        error = err instanceof Error ? err.message : String(err);
      }
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
    console.warn("[useFileReader] OCR local Tesseract indisponible sur", fileName, err);
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // ignore
      }
    }
  }

  return { outputs, error };
}

// ============================================================================
// 3. LECTEURS OFFICE MODERNES (DOCX, PPTX, ODT, RTF)
// ============================================================================
async function readDocxFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docXml = await zip.file("word/document.xml")?.async("text");
  if (!docXml) throw new Error("Document Word (.docx) corrompu ou illisible.");
  const parser = new DOMParser();
  const xml = parser.parseFromString(docXml, "text/xml");
  const lines: string[] = [];

  const extractParagraphText = (pNode: Element): string => {
    const texts = pNode.getElementsByTagName("w:t");
    let line = "";
    for (let j = 0; j < texts.length; j++) line += texts[j].textContent || "";
    return normalizeExtractedGlyphs(line).trim();
  };

  const bodyEl = xml.getElementsByTagName("w:body")[0];
  if (bodyEl && bodyEl.children && bodyEl.children.length > 0) {
    for (let c = 0; c < bodyEl.children.length; c++) {
      const child = bodyEl.children[c];
      const tag = (child.tagName || "").toLowerCase();
      if (tag.endsWith("p")) {
        const line = extractParagraphText(child);
        if (line) lines.push(line);
      } else if (tag.endsWith("tbl")) {
        const rows = child.getElementsByTagName("w:tr");
        for (let r = 0; r < rows.length; r++) {
          const cells = rows[r].getElementsByTagName("w:tc");
          const cellTexts: string[] = [];
          for (let k = 0; k < cells.length; k++) {
            const cellParas = cells[k].getElementsByTagName("w:p");
            const parts: string[] = [];
            for (let p = 0; p < cellParas.length; p++) {
              const pt = extractParagraphText(cellParas[p]);
              if (pt) parts.push(pt);
            }
            if (parts.length > 0) cellTexts.push(parts.join(" "));
          }
          if (cellTexts.length > 0) {
            lines.push(cellTexts.join("   "));
          }
        }
      }
    }
    if (lines.length > 0) return lines.join("\n\n");
  }

  const paragraphs = xml.getElementsByTagName("w:p");
  for (let i = 0; i < paragraphs.length; i++) {
    const line = extractParagraphText(paragraphs[i]);
    if (line) lines.push(line);
  }
  return lines.join("\n\n");
}

async function readPowerPointFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  let fullText = "";
  const slideFiles: string[] = [];
  zip.forEach((path) => {
    if (/ppt\/slides\/slide\d+\.xml$/i.test(path)) slideFiles.push(path);
  });
  slideFiles.sort((a, b) => {
    const numA = parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] || "0", 10);
    const numB = parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] || "0", 10);
    return numA - numB;
  });
  for (const path of slideFiles) {
    const content = await zip.file(path)?.async("text");
    if (content) {
      const parser = new DOMParser();
      const xml = parser.parseFromString(content, "text/xml");
      const paragraphs = xml.getElementsByTagName("a:p");
      const slideLines: string[] = [];
      if (paragraphs.length > 0) {
        for (let p = 0; p < paragraphs.length; p++) {
          const runs = paragraphs[p].getElementsByTagName("a:t");
          let line = "";
          for (let r = 0; r < runs.length; r++) {
            line += runs[r].textContent || "";
          }
          const cleaned = line.replace(/\s+/g, " ").trim();
          if (cleaned) slideLines.push(cleaned);
        }
      } else {
        const texts = xml.getElementsByTagName("a:t");
        for (let i = 0; i < texts.length; i++) {
          const t = texts[i].textContent?.trim();
          if (t) slideLines.push(t);
        }
      }
      if (slideLines.length > 0) {
        const slideNum = path.match(/slide(\d+)\.xml$/i)?.[1];
        fullText += `\n\n--- Diapositive ${slideNum} ---\n${slideLines.join("\n")}`;
      }
    }
  }
  return fullText.trim();
}

async function readOdtFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  const contentXml = await zip.file("content.xml")?.async("text");
  if (!contentXml) throw new Error("Document OpenDocument (.odt) corrompu ou illisible.");
  const parser = new DOMParser();
  const xml = parser.parseFromString(contentXml, "text/xml");
  const blocks = xml.querySelectorAll("text\\:h, text\\:p, h, p");
  const lines: string[] = [];
  blocks.forEach((node) => {
    const t = (node.textContent || "").replace(/\s+/g, " ").trim();
    if (t) lines.push(t);
  });
  return lines.join("\n\n");
}

function stripRtfToText(rawRtf: string): string {
  return rawRtf
    .replace(/\{\\\*\\[^}]+\}/g, " ")
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object)[\s\S]*?\}/gi, " ")
    .replace(/\\par\b/g, "\n")
    .replace(/\\tab\b/g, "\t")
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => {
      try {
        return String.fromCharCode(parseInt(hex, 16));
      } catch {
        return " ";
      }
    })
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, "")
    .replace(/[{}]/g, "")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ============================================================================
// 4. HOOK PRINCIPAL `useFileReader`
// ============================================================================
export function useFileReader() {
  const [isReading, setIsReading] = useState(false);
  const [readingProgress, setReadingProgress] = useState<ReadingProgress | null>(null);
  const activeReadsRef = useRef(0);

  const notifyProgress = (
    p: ReadingProgress | null,
    externalCb?: (progress: ReadingProgress) => void
  ) => {
    setReadingProgress(p);
    if (p && externalCb) {
      try {
        externalCb(p);
      } catch {
        // ignore
      }
    }
  };

  const readPdfHybrid = useCallback(
    async (file: File, options: ReadFileOptions): Promise<ReadFileResult> => {
      const mode = options.mode || "courses";
      notifyProgress({ stage: "Ouverture du PDF…", pct: 6 }, options.onProgress);

      const pdfjsLib = (await import("pdfjs-dist")) as unknown as PdfJsModuleLike;
      await configurePdfJsWorker(pdfjsLib);

      const arrayBuffer = await file.arrayBuffer();
      const rawPdfBytes = new Uint8Array(arrayBuffer.slice(0));

      let pdf: PdfDocumentLike | null = null;
      try {
        try {
          pdf = await pdfjsLib.getDocument(
            buildPdfDocumentInitParams(arrayBuffer, pdfjsLib.version, false)
          ).promise;
        } catch (firstErr: unknown) {
          const errName = (firstErr as { name?: string } | null)?.name;
          if (errName === "PasswordException" || errName === "InvalidPDFException") {
            throw firstErr;
          }
          // Seconde tentative en mode polices simplifiées si une police embarquée plante
          pdf = await pdfjsLib.getDocument(
            buildPdfDocumentInitParams(arrayBuffer, pdfjsLib.version, true)
          ).promise;
        }

        const numPages: number = pdf.numPages;
        const activePdf = pdf;
        const nativeOutputs: Array<string | null> = new Array(numPages).fill(null);
        const emptyPageIndices: number[] = [];
        let totalNativeCharacters = 0;

        // Parallélisation vectorielle large (jusqu'à 16 pages simultanées) : ~3,5x plus rapide sur les polycopiés
        const CHUNK_SIZE = Math.max(4, Math.min(16, Math.ceil(numPages / 3)));
        for (let startPage = 1; startPage <= numPages; startPage += CHUNK_SIZE) {
          const endPage = Math.min(numPages, startPage + CHUNK_SIZE - 1);
          const pageNumbers = Array.from(
            { length: endPage - startPage + 1 },
            (_, k) => startPage + k
          );

          notifyProgress(
            {
              stage: `Lecture vectorielle p. ${startPage}–${endPage}/${numPages}`,
              pct: Math.min(48, Math.round((endPage / numPages) * 45)),
              page: endPage,
              total: numPages,
            },
            options.onProgress
          );

          await Promise.all(
            pageNumbers.map(async (pageNum) => {
              const page = await activePdf.getPage(pageNum);
              const textContent = await page.getTextContent();
              const rawPageText = normalizeExtractedGlyphs(
                textContent.items
                  .map((item) => (typeof item.str === "string" ? item.str : ""))
                  .join(" ")
              )
                .replace(/\s+/g, " ")
                .trim();

              if (rawPageText.length >= 12 && !isGarbledPdfPageText(rawPageText)) {
                const lines = reconstructPdfPageLines(textContent.items);
                if (lines.length > 0) {
                  nativeOutputs[pageNum - 1] = `--- PAGE ${pageNum} ---\n${lines.join("\n")}`;
                  totalNativeCharacters += rawPageText.length;
                } else {
                  emptyPageIndices.push(pageNum);
                }
              } else {
                emptyPageIndices.push(pageNum);
              }
            })
          );
        }

        const nonEmptyPages = numPages - emptyPageIndices.length;
        const avgCharsPerReadablePage = nonEmptyPages > 0 ? totalNativeCharacters / nonEmptyPages : 0;
        const isVectorDocument =
          totalNativeCharacters >= 120 &&
          (emptyPageIndices.length <= Math.floor(numPages * 0.5) ||
            (nonEmptyPages >= 3 &&
              emptyPageIndices.length <= Math.floor(numPages * 0.72) &&
              avgCharsPerReadablePage >= 180));

        if (isVectorDocument && (!options.forceFullExtraction || emptyPageIndices.length === 0)) {
          notifyProgress(
            { stage: `Extraction vectorielle (${numPages} pages)`, pct: 100, page: numPages, total: numPages },
            options.onProgress
          );
          return {
            success: true,
            content: nativeOutputs.filter(Boolean).join("\n\n").trim(),
            usedVision: false,
            pageCount: numPages,
            extractionMethod: "vector",
          };
        }

        // PDF scanné ou polices non-Unicode : rendu optique + reconnaissance haute fidélité + secours local
        let anyVisionBatchSucceeded = false;
        let usedLocalOcr = false;
        let extractionError: string | undefined;

        if (emptyPageIndices.length > 0) {
          // Voie dédiée Mistral OCR 3 en 1 seul appel sur les PDF 100 % scannés (réels > 1 Ko, <= 7,5 Mo, <= 35 pages)
          const canUseSingleShotMistral =
            options.preferMistralPdfOcr !== false &&
            emptyPageIndices.length === numPages &&
            numPages <= 35 &&
            file.size >= 1024 &&
            file.size <= 7_500_000 &&
            Boolean(await getEdgeAccessToken());

          if (canUseSingleShotMistral) {
            notifyProgress(
              {
                stage: `OCR haute précision Mistral (${numPages} pages)…`,
                pct: 62,
                page: 1,
                total: numPages,
              },
              options.onProgress
            );
            const mistralRes = await callMistralPdfOcrAI(file, numPages, mode);
            if (mistralRes.text && mistralRes.text.length >= 25) {
              notifyProgress(
                { stage: "Extraction Mistral OCR terminée", pct: 100, page: numPages, total: numPages },
                options.onProgress
              );
              return {
                success: true,
                content: mistralRes.text,
                usedVision: true,
                usedLocalOcr: false,
                pageCount: numPages,
                extractionMethod: "vision",
              };
            }
          }

          const pagesToScan = emptyPageIndices.sort((a, b) => a - b);
          const renderedPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }> = [];
          let embeddedJpegCache: Blob[] | null = null;

          const RENDER_CONCURRENCY = 4;
          for (let i = 0; i < pagesToScan.length; i += RENDER_CONCURRENCY) {
            const slice = pagesToScan.slice(i, i + RENDER_CONCURRENCY);
            notifyProgress(
              {
                stage: `Rendu optique p. ${slice[0]}–${slice[slice.length - 1]}/${numPages}`,
                pct: 48 + Math.round(((i + slice.length) / pagesToScan.length) * 16),
                page: slice[slice.length - 1],
                total: numPages,
              },
              options.onProgress
            );

            const chunkRendered = await Promise.all(
              slice.map(async (pageNum) => {
                try {
                  const page = await activePdf.getPage(pageNum);
                  const baseVp = page.getViewport({ scale: 1.0 });
                  const scale = Math.min(1.38, Math.max(1.02, 980 / Math.max(1, baseVp.width)));
                  const viewport = page.getViewport({ scale });

                  const canvas = document.createElement("canvas");
                  canvas.width = Math.round(viewport.width);
                  canvas.height = Math.round(viewport.height);
                  const ctx = canvas.getContext("2d", { willReadFrequently: true });
                  if (!ctx) return null;

                  ctx.fillStyle = "#FFFFFF";
                  ctx.fillRect(0, 0, canvas.width, canvas.height);
                  await page.render({ canvas, canvasContext: ctx, viewport, intent: "print" }).promise;

                  const dataUrl = prepareGrayscaleScanDataUrl(canvas);
                  releaseCanvas(canvas);
                  if (dataUrl) {
                    return { pageIndex: pageNum - 1, pageNumber: pageNum, dataUrl };
                  }
                } catch {
                  // Repli extracteur JPEG brut
                }

                if (embeddedJpegCache === null) {
                  embeddedJpegCache = extractEmbeddedJpegBlobsFromPdfBytes(rawPdfBytes, 30);
                }
                const candidateBlob = embeddedJpegCache[pageNum - 1] || embeddedJpegCache[0] || null;
                if (candidateBlob) {
                  const directDataUrl = await blobToDataUrl(candidateBlob);
                  if (directDataUrl) {
                    return { pageIndex: pageNum - 1, pageNumber: pageNum, dataUrl: directDataUrl };
                  }
                }
                return null;
              })
            );

            for (const item of chunkRendered) {
              if (item) renderedPages.push(item);
            }
          }

          // Plafond anti-hémorragie Vision : max 28 pages scannées en Vision IA par document ; au-delà, OCR local gratuit
          const MAX_VISION_PAGES = options.forceFullExtraction ? 36 : 28;
          const visionTargetPages = renderedPages.slice(0, MAX_VISION_PAGES);
          const localOverflowPages = renderedPages.slice(MAX_VISION_PAGES);

          // Lots de 4 pages sur les documents > 4 pages (divise par 2 le nombre de requêtes Vision)
          const PAGES_PER_VISION_CALL = visionTargetPages.length > 4 ? 4 : 2;
          const PARALLEL_VISION_CALLS = 3;
          const visionBatches: Array<Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>> = [];
          for (let b = 0; b < visionTargetPages.length; b += PAGES_PER_VISION_CALL) {
            visionBatches.push(visionTargetPages.slice(b, b + PAGES_PER_VISION_CALL));
          }

          const failedRenderPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }> = [
            ...localOverflowPages,
          ];
          const hasVisionSession = Boolean(await getEdgeAccessToken());

          if (!hasVisionSession) {
            failedRenderPages.push(...visionTargetPages);
          } else {
            let visionAccessBlocked = false;

            const assignVisionTextToPages = (
              batchPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>,
              rawVisionText: string
            ) => {
              const splitBlocks = rawVisionText
                .split(/(?=---\s*PAGE\s+\d+\s*---)/gi)
                .map((s) => s.trim())
                .filter(Boolean);

              if (batchPages.length > 1 && splitBlocks.length >= batchPages.length) {
                batchPages.forEach((target, idx) => {
                  const block = splitBlocks[idx];
                  if (block) {
                    nativeOutputs[target.pageIndex] = block.includes("--- PAGE")
                      ? block
                      : `--- PAGE ${target.pageNumber} ---\n${block}`;
                  }
                });
                return;
              }

              const firstTarget = batchPages[0];
              if (firstTarget) {
                nativeOutputs[firstTarget.pageIndex] = rawVisionText.includes("--- PAGE")
                  ? rawVisionText
                  : `--- PAGE ${firstTarget.pageNumber} ---\n${rawVisionText}`;
              }
            };

            const processVisionBatch = async (
              batchPages: Array<{ pageIndex: number; pageNumber: number; dataUrl: string }>
            ) => {
              const res = await callVisionBatchAI(batchPages, mode);
              if (res.text && res.text.trim().length >= 12) {
                anyVisionBatchSucceeded = true;
                assignVisionTextToPages(batchPages, res.text.trim());
                return;
              }

              if (res.status === 401 || res.status === 403 || res.status === 429) {
                visionAccessBlocked = true;
                extractionError = res.error;
              }
              // Zéro cascade de micro-appels Vision unitaires : bascule directe sur l'OCR local gratuit Tesseract
              failedRenderPages.push(...batchPages);
            };

            let bIdx = 0;
            while (bIdx < visionBatches.length) {
              if (visionAccessBlocked) {
                for (let rem = bIdx; rem < visionBatches.length; rem++) {
                  failedRenderPages.push(...visionBatches[rem]);
                }
                break;
              }

              // Premier lot testé seul pour valider l'accès optique sans tempête 401/403, puis parallélisme x3
              const waveSize = bIdx === 0 ? 1 : PARALLEL_VISION_CALLS;
              const wave = visionBatches.slice(bIdx, bIdx + waveSize);
              const firstPage = wave[0]?.[0]?.pageNumber || 1;
              const lastBatch = wave[wave.length - 1] || [];
              const lastPage = lastBatch[lastBatch.length - 1]?.pageNumber || firstPage;

              notifyProgress(
                {
                  stage: `Reconnaissance optique p. ${firstPage}–${lastPage}/${numPages}`,
                  pct: 64 + Math.round(((bIdx + wave.length) / Math.max(1, visionBatches.length)) * 22),
                  page: lastPage,
                  total: numPages,
                },
                options.onProgress
              );

              await Promise.all(wave.map(processVisionBatch));
              bIdx += wave.length;
            }
          }

          if (failedRenderPages.length > 0 && !options.disableLocalOcrFallback) {
            const localOcrResults = await runLocalBrowserOcrOnPages(
              failedRenderPages.sort((a, b) => a.pageNumber - b.pageNumber),
              numPages,
              file.name,
              (p) => notifyProgress(p, options.onProgress)
            );
            extractionError = localOcrResults.error || extractionError;
            for (const item of localOcrResults.outputs) {
              usedLocalOcr = true;
              nativeOutputs[item.pageIndex] = item.text;
            }
          } else if (renderedPages.length === 0) {
            extractionError = "Aucune page visuelle exploitable détectée dans ce PDF.";
          }
        }

        const fullContent = nativeOutputs.filter(Boolean).join("\n\n").trim();
        if (fullContent.length >= 20) {
          notifyProgress({ stage: "Extraction terminée", pct: 100, page: numPages, total: numPages }, options.onProgress);
          return {
            success: true,
            content: fullContent,
            usedVision: anyVisionBatchSucceeded,
            usedLocalOcr,
            pageCount: numPages,
            extractionMethod: anyVisionBatchSucceeded ? "vision" : usedLocalOcr ? "ocr" : "vector",
          };
        }

        return {
          success: false,
          content: "",
          usedVision: false,
          pageCount: numPages,
          error: extractionError || "Impossible d'extraire ce PDF scanné : aucun texte lisible n'a pu être détecté.",
        };
      } catch (err: unknown) {
        return {
          success: false,
          content: "",
          error: describePdfOpenError(err, file.name),
        };
      } finally {
        if (pdf && typeof pdf.destroy === "function") {
          try {
            await pdf.destroy();
          } catch {
            // ignore cleanup error
          }
        }
      }
    },
    []
  );

  const readFile = useCallback(
    async (
      file: File,
      optionsOrProgress: ((progress: ReadingProgress) => void) | ReadFileOptions = {}
    ): Promise<ReadFileResult> => {
      const options: ReadFileOptions =
        typeof optionsOrProgress === "function"
          ? { onProgress: optionsOrProgress }
          : optionsOrProgress;

      const ext = (file.name.split(".").pop() || "").toLowerCase();
      const mode = options.mode || "courses";
      const cacheEnabled = canUseExtractionCache(file);
      const cacheKey = cacheEnabled
        ? buildFileExtractionCacheKey(file, mode, Boolean(options.forceFullExtraction))
        : "";

      activeReadsRef.current += 1;
      setIsReading(true);

      const finishAndCache = async (result: ReadFileResult): Promise<ReadFileResult> => {
        if (cacheEnabled && cacheKey && result.success && result.content.length >= 20) {
          await saveCachedExtraction(cacheKey, result);
        }
        return result;
      };

      try {
        if (cacheEnabled && cacheKey) {
          const cached = await getCachedExtraction(cacheKey);
          if (cached) {
            notifyProgress({ stage: "Document déjà indexé", pct: 100 }, options.onProgress);
            return cached;
          }
        }

        if (ext === "ppt") {
          notifyProgress({ stage: "Extraction binaire PowerPoint (.ppt)…", pct: 45 }, options.onProgress);
          const { text, slideCount } = await readLegacyPptFile(file);
          if (text.length >= 25) {
            notifyProgress({ stage: `${slideCount || 1} diapo(s) extraites`, pct: 100 }, options.onProgress);
            return await finishAndCache({
              success: true,
              content: text,
              pageCount: slideCount || 1,
              extractionMethod: "legacy_binary",
            });
          }
          return {
            success: false,
            content: "",
            error: "Ce fichier .ppt ne contient que des images sans texte natif : exportez-le en .pdf ou .pptx.",
          };
        }

        if (ext === "doc") {
          notifyProgress({ stage: "Extraction binaire Word (.doc)…", pct: 45 }, options.onProgress);
          const text = await readLegacyDocFile(file);
          if (text.length >= 25) {
            notifyProgress({ stage: "Extraction Word terminée", pct: 100 }, options.onProgress);
            return await finishAndCache({ success: true, content: text, extractionMethod: "legacy_binary" });
          }
          return {
            success: false,
            content: "",
            error: "Document .doc ancien illisible ou protégé : enregistrez-le en .docx ou .pdf.",
          };
        }

        if (ext === "pdf" || file.type === "application/pdf") {
          return await finishAndCache(await readPdfHybrid(file, { ...options, mode }));
        }

        if (["png", "jpg", "jpeg", "webp"].includes(ext) || file.type.startsWith("image/")) {
          notifyProgress({ stage: "Reconnaissance optique de l'image…", pct: 40 }, options.onProgress);
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close?.();
            const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
            releaseCanvas(canvas);
            const visionRes = await callVisionBatchAI([{ pageNumber: 1, dataUrl }], mode);
            if (visionRes.text) {
              return await finishAndCache({
                success: true,
                content: visionRes.text,
                usedVision: true,
                pageCount: 1,
                extractionMethod: "vision",
              });
            }
            const localOcr = await runLocalBrowserOcrOnPages(
              [{ pageIndex: 0, pageNumber: 1, dataUrl }],
              1,
              file.name,
              (p) => notifyProgress(p, options.onProgress)
            );
            if (localOcr.outputs[0]?.text) {
              return await finishAndCache({
                success: true,
                content: localOcr.outputs[0].text,
                usedVision: false,
                usedLocalOcr: true,
                pageCount: 1,
                extractionMethod: "ocr",
              });
            }
            if (localOcr.error) return { success: false, content: "", error: localOcr.error, pageCount: 1 };
          }
          return { success: false, content: "", pageCount: 1, error: "Aucun texte détecté sur cette image." };
        }

        if (ext === "docx") {
          notifyProgress({ stage: "Lecture Word (.docx)…", pct: 55 }, options.onProgress);
          const value = (await readDocxFile(file)).trim();
          return value.length >= 20
            ? await finishAndCache({ success: true, content: value, extractionMethod: "office" })
            : { success: false, content: "", error: "Document Word vide ou trop court." };
        }

        if (ext === "pptx") {
          notifyProgress({ stage: "Lecture PowerPoint (.pptx)…", pct: 55 }, options.onProgress);
          const value = (await readPowerPointFile(file)).trim();
          const slideCount = (value.match(/--- Diapositive/g) || []).length;
          return value.length >= 20
            ? await finishAndCache({ success: true, content: value, pageCount: slideCount || 1, extractionMethod: "office" })
            : { success: false, content: "", error: "Présentation PowerPoint vide ou uniquement composée d'images." };
        }

        if (ext === "odt") {
          notifyProgress({ stage: "Lecture OpenDocument (.odt)…", pct: 55 }, options.onProgress);
          const value = (await readOdtFile(file)).trim();
          return value.length >= 20
            ? await finishAndCache({ success: true, content: value, extractionMethod: "office" })
            : { success: false, content: "", error: "Document ODT vide ou trop court." };
        }

        if (ext === "rtf") {
          notifyProgress({ stage: "Lecture RTF…", pct: 55 }, options.onProgress);
          const cleaned = stripRtfToText(await file.text());
          return cleaned.length >= 20
            ? await finishAndCache({ success: true, content: cleaned, extractionMethod: "text" })
            : { success: false, content: "", error: "Document RTF vide ou trop court." };
        }

        notifyProgress({ stage: "Lecture texte…", pct: 55 }, options.onProgress);
        const text = (await file.text()).trim();
        return text.length >= 20
          ? await finishAndCache({ success: true, content: text, extractionMethod: "text" })
          : { success: false, content: "", error: "Fichier vide ou trop court." };
      } catch (err: unknown) {
        console.error("[useFileReader] Erreur sur", file.name, err);
        const errMsg = err instanceof Error ? err.message : String(err || "");
        return { success: false, content: "", error: errMsg || "Erreur lors de la lecture du fichier." };
      } finally {
        activeReadsRef.current = Math.max(0, activeReadsRef.current - 1);
        if (activeReadsRef.current === 0) {
          setIsReading(false);
          notifyProgress(null, options.onProgress);
        }
      }
    },
    [readPdfHybrid]
  );

  return { readFile, isReading, readingProgress };
}
