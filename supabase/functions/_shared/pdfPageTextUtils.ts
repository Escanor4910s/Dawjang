// supabase/functions/_shared/pdfPageTextUtils.ts
// Utilitaires purs (zéro dépendance Deno/DOM) pour reconstruire le texte par page PDF,
// formater [PAGE N], valider les chemins Storage multi-tenant et charger les pages indexées.

export interface RawPdfTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

export const SCANNED_CHAR_THRESHOLD = 25;

export const ALLOWED_SOURCE_BUCKETS = [
  "course-originals",
  "course-files",
  "course-documents",
] as const;

export type AllowedSourceBucket = (typeof ALLOWED_SOURCE_BUCKETS)[number];

const ALLOWED_SOURCE_BUCKET_SET = new Set<string>(ALLOWED_SOURCE_BUCKETS);

export function normalizeLigatures(str: string): string {
  return str
    .replace(/\u00AD/g, "")
    .replace(/\uFB00/g, "ff")
    .replace(/\uFB01/g, "fi")
    .replace(/\uFB02/g, "fl")
    .replace(/\uFB03/g, "ffi")
    .replace(/\uFB04/g, "ffl")
    .replace(/\u00A0/g, " ");
}

export function cleanupExtractedText(raw: string): string {
  return raw
    .replace(/([\p{L}])[-‐‑]\s*\n\s*([\p{Ll}])/gu, "$1$2")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Valide strictement qu'un couple (bucket, chemin) appartient au dossier `{userId}/**`
 * sans aucune traversée de répertoire (`..`, `\`, `?`, `#`).
 */
export function validateUserStorageSourcePath(
  userId: string,
  rawPath: string,
  bucket: string,
): { ok: true; bucket: AllowedSourceBucket; normalizedPath: string } | { ok: false; reason: string } {
  const cleanUserId = (userId || "").trim();
  const cleanBucket = (bucket || "").trim();
  if (!cleanUserId) {
    return { ok: false, reason: "Identifiant utilisateur manquant." };
  }
  if (!ALLOWED_SOURCE_BUCKET_SET.has(cleanBucket)) {
    return { ok: false, reason: `Bucket non autorisé : ${cleanBucket}` };
  }

  let clean = (rawPath || "").trim().replace(/^\/+/, "");
  if (clean.startsWith(`${cleanBucket}/`)) {
    clean = clean.slice(cleanBucket.length + 1);
  }

  if (!clean || /[\\?#]/.test(clean)) {
    return { ok: false, reason: "Chemin de fichier invalide." };
  }

  const segments = clean.split("/");
  if (
    segments.length < 2 ||
    segments.some((seg) => !seg || seg === "." || seg === "..") ||
    segments[0] !== cleanUserId
  ) {
    return { ok: false, reason: "Accès refusé hors de l'espace du propriétaire." };
  }

  return {
    ok: true,
    bucket: cleanBucket as AllowedSourceBucket,
    normalizedPath: segments.join("/"),
  };
}

/**
 * Reconstruit les lignes et paragraphes en suivant le flux de boîtes du PDF.
 * Évite les sauts de ligne doublés lorsque PDF.js émet à la fois `hasEOL: true` et un changement de Y.
 */
export function reconstructPageText(items: RawPdfTextItem[]): string {
  if (items.length === 0) return "";

  const chunks: string[] = [];
  let prevY: number | null = null;
  let prevEndX: number | null = null;
  let prevFontSize = 10;

  for (const item of items) {
    const text = normalizeLigatures(item.str);
    const [, , c = 0, d = 0, tx = 0, ty = 0] = item.transform;
    const fontSize = Math.hypot(c, d) || item.height || prevFontSize || 10;

    if (!text) {
      if (item.hasEOL && chunks[chunks.length - 1] !== "\n") {
        chunks.push("\n");
      }
      continue;
    }

    if (prevY !== null && prevEndX !== null) {
      const dy = prevY - ty;
      const sameLine = Math.abs(dy) <= Math.max(fontSize, prevFontSize) * 0.55;

      if (!sameLine) {
        const isNewBlock = dy < -fontSize * 1.2 || dy > Math.max(fontSize, prevFontSize) * 1.55;
        const alreadyEndedWithNewline = chunks[chunks.length - 1] === "\n";
        if (isNewBlock) {
          chunks.push(alreadyEndedWithNewline ? "\n" : "\n\n");
        } else if (!alreadyEndedWithNewline) {
          chunks.push("\n");
        }
      } else {
        const gapX = tx - prevEndX;
        const lastChar = chunks[chunks.length - 1]?.slice(-1) ?? "";
        const needsSpace =
          gapX > fontSize * 0.16 &&
          lastChar !== "" &&
          !/\s/.test(lastChar) &&
          !/^\s/.test(text);

        if (needsSpace) chunks.push(" ");
      }
    }

    chunks.push(text);
    if (item.hasEOL && chunks[chunks.length - 1] !== "\n") {
      chunks.push("\n");
    }

    prevY = ty;
    prevEndX = tx + (item.width || 0);
    prevFontSize = fontSize;
  }

  return cleanupExtractedText(chunks.join(""));
}

export function formatPagesWithMarkers(
  pages: Array<{ page_number: number; raw_text: string; is_scanned?: boolean }>,
  options?: { maxChars?: number },
): string {
  const sections = pages.map((p) => {
    const body =
      p.is_scanned || !p.raw_text.trim()
        ? "[Page visuelle ou scan sans texte sélectionnable]"
        : p.raw_text.trim();
    return `[PAGE ${p.page_number}]\n${body}`;
  });

  const joined = sections.join("\n\n");
  if (options?.maxChars && joined.length > options.maxChars) {
    return `${joined.slice(0, options.maxChars)}\n\n[TRONQUÉ — limite de contexte atteinte]`;
  }
  return joined;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface IndexedPagesQueryChain {
  eq: (col: string, val: string) => IndexedPagesQueryChain;
  order: (col: string, opts: { ascending: boolean }) => IndexedPagesQueryBuilder;
}

interface IndexedPagesQueryClient {
  from: (table: string) => {
    select: (columns: string) => IndexedPagesQueryChain;
  };
}

interface IndexedPagesQueryBuilder
  extends PromiseLike<{
    data: Array<{ page_number: number; raw_text: string; is_scanned?: boolean }> | null;
    error: unknown;
  }> {
  gte?: (col: string, val: number) => IndexedPagesQueryBuilder;
  lte?: (col: string, val: number) => IndexedPagesQueryBuilder;
}

/**
 * Charge les pages indexées [PAGE 1]...[PAGE N] depuis Postgres si elles existent pour ce cours.
 * Passez impérativement `userId` dès lors que `supabase` est un client service_role (anti-IDOR).
 */
export async function tryLoadIndexedCourseText(
  supabase: unknown,
  documentId: string | null | undefined,
  options?: { maxChars?: number; userId?: string; pageRange?: { from: number; to: number } },
): Promise<{ text: string; pageCount: number } | null> {
  const cleanId = typeof documentId === "string" ? documentId.trim() : "";
  if (!cleanId || !UUID_REGEX.test(cleanId) || !supabase) return null;

  try {
    const client = supabase as IndexedPagesQueryClient;
    let baseChain = client
      .from("course_document_pages")
      .select("page_number, raw_text, is_scanned")
      .eq("document_id", cleanId);

    if (options?.userId) {
      baseChain = baseChain.eq("user_id", options.userId);
    }

    let query = baseChain.order("page_number", { ascending: true });

    if (options?.pageRange && query.gte && query.lte) {
      query = query
        .gte("page_number", options.pageRange.from)
        .lte("page_number", options.pageRange.to);
    }

    const { data: pages, error } = await query;
    if (error || !pages || pages.length === 0) return null;

    const usableTextChars = pages.reduce(
      (acc, p) => acc + String(p.raw_text || "").trim().length,
      0,
    );
    if (usableTextChars < SCANNED_CHAR_THRESHOLD) return null;

    return {
      text: formatPagesWithMarkers(pages, { maxChars: options?.maxChars }),
      pageCount: pages.length,
    };
  } catch {
    return null;
  }
}
