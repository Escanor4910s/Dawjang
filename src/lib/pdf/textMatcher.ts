// src/lib/pdf/textMatcher.ts
// Moteur de surlignage PDF résilient en coordonnées mathématiques normalisées (0 à 100 %).
// Gère les ligatures (NFKD : ﬁ/ﬂ/ﬀ), les coupures de crénage, les césures inter-lignes,
// les polycopiés 2 colonnes (zéro fusion inter-colonnes) et un pré-filtre rapide avant Levenshtein.

import type { PDFPageProxy } from "pdfjs-dist";
import type { TextItem } from "pdfjs-dist/types/src/display/api";

export interface HighlightRect {
  left: number; // %
  top: number; // %
  width: number; // %
  height: number; // %
}

export interface QuoteMatchResult {
  rects: HighlightRect[];
  pageHasSelectableText: boolean;
}

export function normalizePdfText(str: string): string {
  return (str || "")
    .replace(/\u00AD/g, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[-‐‑‒–—]\s+/g, "") // Supprime les césures en fin de ligne
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[n];
}

/**
 * Regroupe les rectangles par bande horizontale (ligne), trie chaque ligne par `left`,
 * puis fusionne uniquement les mots contigus d'une même colonne (zéro pont inter-colonnes).
 */
export function mergeLineRects(rects: HighlightRect[]): HighlightRect[] {
  if (rects.length <= 1) return rects;

  const sortedByTop = [...rects]
    .map((r) => ({ ...r }))
    .sort((a, b) => a.top - b.top || a.left - b.left);

  // 1. Regroupement en lignes (tolérance verticale 1.2 %)
  const lineBuckets: Array<{ anchorTop: number; items: HighlightRect[] }> = [];
  for (const rect of sortedByTop) {
    const bucket = lineBuckets.find((b) => Math.abs(rect.top - b.anchorTop) < 1.2);
    if (bucket) {
      bucket.items.push(rect);
    } else {
      lineBuckets.push({ anchorTop: rect.top, items: [rect] });
    }
  }

  // 2. Dans chaque ligne, tri gauche -> droite et fusion bidirectionnelle si contigu (<= 2.5 %)
  const merged: HighlightRect[] = [];
  for (const bucket of lineBuckets) {
    bucket.items.sort((a, b) => a.left - b.left);
    const lineMerged: HighlightRect[] = [bucket.items[0]];
    for (let i = 1; i < bucket.items.length; i++) {
      const curr = bucket.items[i];
      const last = lineMerged[lineMerged.length - 1];
      const gap = curr.left - (last.left + last.width);
      if (gap <= 2.5) {
        const right = Math.max(last.left + last.width, curr.left + curr.width);
        const bottom = Math.max(last.top + last.height, curr.top + curr.height);
        last.top = Math.min(last.top, curr.top);
        last.left = Math.min(last.left, curr.left);
        last.width = right - last.left;
        last.height = bottom - last.top;
      } else {
        lineMerged.push(curr);
      }
    }
    merged.push(...lineMerged);
  }

  return merged;
}

export async function findQuoteMatchesOnPage(
  page: PDFPageProxy,
  quote: string,
): Promise<QuoteMatchResult> {
  const viewport = page.getViewport({ scale: 1 });
  const textContent = await page.getTextContent();
  const items = textContent.items.filter(
    (it): it is TextItem => "str" in it && typeof it.str === "string" && it.str.trim().length > 0,
  );

  if (items.length === 0) {
    return { rects: [], pageHasSelectableText: false };
  }

  const target = normalizePdfText(quote);
  if (!target || target.length < 4) {
    return { rects: [], pageHasSelectableText: true };
  }

  // Construit une chaîne plate en respectant le crénage (ne casse pas "Dé"+"ﬁnition") et les césures
  const tokens: Array<{ itemIndex: number; text: string; start: number; end: number }> = [];
  let flat = "";
  let prevY: number | null = null;
  let prevEndX: number | null = null;
  let prevFontSize = 12;
  let prevEndedWithHyphen = false;

  items.forEach((item, itemIndex) => {
    const rawTrimmed = item.str.trim();
    const clean = normalizePdfText(item.str);
    if (!clean) return;

    const [, , c = 0, d = 0, tx = 0, ty = 0] = item.transform;
    const fontSize = Math.hypot(c, d) || item.height || prevFontSize || 12;

    if (flat.length > 0) {
      let joinWithoutSpace = false;
      if (prevY !== null && prevEndX !== null) {
        const dy = prevY - ty;
        const sameLine = Math.abs(dy) <= Math.max(fontSize, prevFontSize) * 0.55;
        if (sameLine) {
          const gapX = tx - prevEndX;
          if (gapX <= fontSize * 0.16 && !/^\s/.test(item.str)) {
            joinWithoutSpace = true;
          }
        } else if (prevEndedWithHyphen) {
          joinWithoutSpace = true;
        }
      }
      if (!joinWithoutSpace) {
        flat += " ";
      }
    }

    const start = flat.length;
    flat += clean;
    tokens.push({ itemIndex, text: clean, start, end: flat.length });

    prevY = ty;
    prevEndX = tx + (item.width || 0);
    prevFontSize = fontSize;
    prevEndedWithHyphen = /[-‐‑‒–—]$/.test(rawTrimmed);
  });

  if (!flat) {
    return { rects: [], pageHasSelectableText: false };
  }

  // 1. Recherche exacte rapide
  let matchStart = flat.indexOf(target);
  let matchEnd = matchStart !== -1 ? matchStart + target.length : -1;

  // 2. Fallback fenêtre glissante avec pré-filtre par mots partagés (rapide même sur 1000+ items)
  if (matchStart === -1) {
    const targetWords = target.split(" ").filter(Boolean);
    const windowSize = targetWords.length;
    const sigWords = new Set(targetWords.filter((w) => w.length >= 4));
    const minSigHits = sigWords.size >= 3 ? Math.max(2, Math.floor(sigWords.size * 0.35)) : 1;

    let bestScore = Infinity;
    let bestRange: [number, number] | null = null;
    let evalBudget = 0;

    for (let i = 0; i < tokens.length && evalBudget < 450; i++) {
      let acc = "";
      let wordCount = 0;
      for (let j = i; j < tokens.length && wordCount < windowSize + 3; j++) {
        acc = acc ? `${acc} ${tokens[j].text}` : tokens[j].text;
        wordCount = acc.split(" ").length;
        if (Math.abs(wordCount - windowSize) <= 2) {
          if (sigWords.size > 0) {
            let hits = 0;
            for (const sw of sigWords) {
              if (acc.includes(sw)) hits++;
            }
            if (hits < minSigHits) continue;
          }
          evalBudget++;
          const dist = levenshtein(target, acc);
          const ratio = dist / Math.max(target.length, acc.length);
          if (ratio < 0.22 && ratio < bestScore) {
            bestScore = ratio;
            bestRange = [tokens[i].start, tokens[j].end];
          }
        }
      }
    }

    if (bestRange) {
      [matchStart, matchEnd] = bestRange;
    }
  }

  if (matchStart === -1) {
    return { rects: [], pageHasSelectableText: true };
  }

  const matchedItemIndices = new Set(
    tokens
      .filter((t) => t.end > matchStart && t.start < matchEnd)
      .map((t) => t.itemIndex),
  );

  const rawRects: HighlightRect[] = [];
  matchedItemIndices.forEach((idx) => {
    const item = items[idx];
    const [, , c = 0, d = 0, tx = 0, ty = 0] = item.transform;
    const fontHeight = Math.hypot(c, d) || item.height || 12;
    const [vx1, vy1, vx2, vy2] = viewport.convertToViewportRectangle([
      tx,
      ty - fontHeight * 0.2,
      tx + (item.width || fontHeight * Math.max(1, item.str.length * 0.45)),
      ty + fontHeight * 0.95,
    ]);

    rawRects.push({
      left: Math.max(0, Math.min(100, (Math.min(vx1, vx2) / viewport.width) * 100)),
      top: Math.max(0, Math.min(100, (Math.min(vy1, vy2) / viewport.height) * 100)),
      width: Math.max(0.4, Math.min(100, (Math.abs(vx2 - vx1) / viewport.width) * 100)),
      height: Math.max(0.8, Math.min(100, (Math.abs(vy2 - vy1) / viewport.height) * 100)),
    });
  });

  return { rects: mergeLineRects(rawRects), pageHasSelectableText: true };
}

export async function findQuoteRectsOnPage(
  page: PDFPageProxy,
  quote: string,
): Promise<HighlightRect[]> {
  const { rects } = await findQuoteMatchesOnPage(page, quote);
  return rects;
}
