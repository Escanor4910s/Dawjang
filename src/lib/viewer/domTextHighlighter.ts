// src/lib/viewer/domTextHighlighter.ts
// Surligneur DOM universel (exact + tolérance floue Levenshtein bornée sans famine)
// Compatible docx-preview (Word) et pptx-preview (PowerPoint).
// Gère les ligatures œ/æ, les accents NFD décomposés (macOS) et les paires de substitution UTF-16.

const HIGHLIGHT_ATTR = "data-course-quote-highlight";
const COMBINING_DIACRITIC_RE = /^[\u0300-\u036f]+$/;

interface CharSource {
  node: Text;
  start: number;
  end: number;
}

/**
 * Retourne :
 * - `""` pour une marque diacritique combinante isolée (NFD, ex: `\u0301`) -> ignorée (ne crée PAS d'espace)
 * - `" "` pour un séparateur/ponctuation
 * - sinon la chaîne alphanumérique normalisée (`oe`, `ae`, lettre/chiffre minuscule)
 */
function normalizeCodePoint(ch: string): string {
  if (COMBINING_DIACRITIC_RE.test(ch)) return "";
  if (ch === "œ" || ch === "Œ") return "oe";
  if (ch === "æ" || ch === "Æ") return "ae";
  const base = ch
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (!base) return "";
  return /[\p{L}\p{N}]/u.test(base) ? base : " ";
}

export function normalizeDomSearchText(str: string): string {
  let out = "";
  let prevSpace = true;
  for (const ch of str || "") {
    const mapped = normalizeCodePoint(ch);
    if (mapped === "") continue;
    if (mapped === " ") {
      if (!prevSpace) {
        out += " ";
        prevSpace = true;
      }
    } else {
      out += mapped;
      prevSpace = false;
    }
  }
  return out.trim();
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

/** Nettoie proprement les anciens <mark> sans casser les styles Word/PPTX */
export function clearDomHighlights(root: HTMLElement): void {
  const marks = root.querySelectorAll<HTMLElement>(`mark[${HIGHLIGHT_ATTR}]`);
  const parents = new Set<Node>();
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    parents.add(parent);
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
  });
  parents.forEach((p) => p.normalize());
}

/**
 * Surligne une ou plusieurs citations dans `root` et fait défiler sur la première occurrence
 * dans l'ordre du document (sauf si `scrollToFirst` est false).
 * Retourne le nombre de citations trouvées et surlignées.
 */
export function highlightQuotesInDom(
  root: HTMLElement,
  queries: string[],
  options: { scrollToFirst?: boolean } = {},
): number {
  const { scrollToFirst = true } = options;
  clearDomHighlights(root);

  const normalizedQueries = Array.from(
    new Set(queries.map(normalizeDomSearchText).filter((q) => q.length >= 4)),
  ).slice(0, 6);

  if (normalizedQueries.length === 0) return 0;

  // 1. Indexation linéaire par point de code Unicode (préserve les paires de substitution et accents NFD)
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const tag = node.parentElement?.tagName?.toUpperCase();
      if (tag === "STYLE" || tag === "SCRIPT" || tag === "NOSCRIPT") {
        return NodeFilter.FILTER_REJECT;
      }
      return node.nodeValue && node.nodeValue.trim().length > 0
        ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_SKIP;
    },
  });

  let flat = "";
  const charMap: Array<CharSource | null> = [];
  let prevSpace = true;

  let currentNode: Node | null;
  while ((currentNode = walker.nextNode())) {
    const textNode = currentNode as Text;
    const raw = textNode.nodeValue || "";

    // Séparateur virtuel entre deux nœuds (ex: deux cellules <td> ou deux paragraphes)
    if (!prevSpace && flat.length > 0) {
      flat += " ";
      charMap.push(null);
      prevSpace = true;
    }

    let lastSourceInNode: CharSource | null = null;
    for (let offset = 0; offset < raw.length; ) {
      const cp = raw.codePointAt(offset);
      if (cp === undefined) break;
      const ch = String.fromCodePoint(cp);
      const step = ch.length;
      const mapped = normalizeCodePoint(ch);

      if (mapped === "") {
        // Marque combinante NFD : rattachée à la tranche du caractère précédent dans ce nœud
        if (lastSourceInNode) {
          lastSourceInNode.end = offset + step;
        }
      } else if (mapped === " ") {
        if (!prevSpace) {
          const src: CharSource = { node: textNode, start: offset, end: offset + step };
          flat += " ";
          charMap.push(src);
          lastSourceInNode = src;
          prevSpace = true;
        }
      } else {
        const src: CharSource = { node: textNode, start: offset, end: offset + step };
        for (let k = 0; k < mapped.length; k++) {
          flat += mapped[k];
          charMap.push(src);
        }
        lastSourceInNode = src;
        prevSpace = false;
      }

      offset += step;
    }
  }

  if (!flat) return 0;

  // Pré-index des mots pour le fallback Levenshtein (construit uniquement si nécessaire)
  let wordSpans: Array<{ word: string; start: number; end: number }> | null = null;
  const getWordSpans = () => {
    if (wordSpans) return wordSpans;
    wordSpans = [];
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(flat))) {
      wordSpans.push({ word: m[0], start: m.index, end: m.index + m[0].length });
    }
    return wordSpans;
  };

  // 2. Résout les plages [start, end] de chaque citation (exact puis fallback classé sur TOUT le document)
  const matchedRanges: Array<[number, number]> = [];
  for (const target of normalizedQueries) {
    let matchStart = flat.indexOf(target);
    let matchEnd = matchStart !== -1 ? matchStart + target.length : -1;

    if (matchStart === -1) {
      const spans = getWordSpans();
      const fuzzyTarget = target.length > 180 ? target.slice(0, 180).trim() : target;
      const targetWords = fuzzyTarget.split(" ").filter(Boolean);
      const winSize = Math.max(1, targetWords.length);
      const sigWords = Array.from(new Set(targetWords.filter((w) => w.length >= 4)));
      const minSigHits =
        sigWords.length >= 3 ? Math.max(2, Math.floor(sigWords.length * 0.35)) : 1;

      // Passe 1 rapide sur TOUT le document : score par mots-clés significatifs (pas de famine en début de doc)
      const sigSet = new Set(sigWords);
      const wordIsSig = spans.map((s) => sigSet.has(s.word));
      const candidates: Array<{ start: number; end: number; hits: number; lenDiff: number }> = [];

      if (sigWords.length > 0 && spans.length > 0) {
        // Pré-calcul par fenêtre glissante O(N) du nombre de mots significatifs présents
        const activeCounts = new Map<string, number>();
        let distinctHits = 0;
        const scanWin = Math.min(spans.length, winSize + 1);

        const addWord = (idx: number) => {
          if (!wordIsSig[idx]) return;
          const w = spans[idx].word;
          const prev = activeCounts.get(w) ?? 0;
          if (prev === 0) distinctHits++;
          activeCounts.set(w, prev + 1);
        };
        const removeWord = (idx: number) => {
          if (!wordIsSig[idx]) return;
          const w = spans[idx].word;
          const prev = activeCounts.get(w) ?? 0;
          if (prev <= 1) {
            activeCounts.delete(w);
            if (prev === 1) distinctHits--;
          } else {
            activeCounts.set(w, prev - 1);
          }
        };

        for (let k = 0; k < scanWin; k++) addWord(k);

        for (let i = 0; i < spans.length; i++) {
          if (distinctHits >= minSigHits) {
            const minJ = Math.max(i, i + winSize - 2);
            const maxJ = Math.min(spans.length - 1, i + winSize + 1);
            for (let j = minJ; j <= maxJ; j++) {
              const candLen = spans[j].end - spans[i].start;
              const lenDiff = Math.abs(candLen - fuzzyTarget.length);
              if (lenDiff <= fuzzyTarget.length * 0.3) {
                candidates.push({
                  start: spans[i].start,
                  end: spans[j].end,
                  hits: distinctHits,
                  lenDiff,
                });
              }
            }
          }
          removeWord(i);
          if (i + scanWin < spans.length) addWord(i + scanWin);
        }
      } else {
        for (let i = 0; i < spans.length && candidates.length < 120; i++) {
          const j = Math.min(spans.length - 1, i + winSize - 1);
          const candLen = spans[j].end - spans[i].start;
          const lenDiff = Math.abs(candLen - fuzzyTarget.length);
          if (lenDiff <= fuzzyTarget.length * 0.3) {
            candidates.push({ start: spans[i].start, end: spans[j].end, hits: 0, lenDiff });
          }
        }
      }

      // Passe 2 : Levenshtein uniquement sur les 120 meilleurs candidats répartis sur tout le cours
      candidates.sort((a, b) => b.hits - a.hits || a.lenDiff - b.lenDiff);
      const topCandidates = candidates.slice(0, 120);

      let bestRatio = 0.23;
      let bestRange: [number, number] | null = null;
      for (const cand of topCandidates) {
        const candidateStr = flat.slice(cand.start, cand.end);
        const dist = levenshtein(fuzzyTarget, candidateStr);
        const ratio = dist / Math.max(fuzzyTarget.length, candidateStr.length);
        if (ratio < bestRatio) {
          bestRatio = ratio;
          bestRange = [cand.start, cand.end];
        }
      }

      if (bestRange) {
        [matchStart, matchEnd] = bestRange;
      }
    }

    if (matchStart !== -1 && matchEnd > matchStart) {
      matchedRanges.push([matchStart, matchEnd]);
    }
  }

  if (matchedRanges.length === 0) return 0;

  // 3. Regroupe et trie les tranches par nœud texte (découpe de droite à gauche pour garder les offsets valides)
  const slicesByNode = new Map<Text, Array<{ start: number; end: number }>>();
  for (const [mStart, mEnd] of matchedRanges) {
    const perNode = new Map<Text, { start: number; end: number }>();
    for (let i = mStart; i < mEnd; i++) {
      const src = charMap[i];
      if (!src) continue;
      const cur = perNode.get(src.node);
      if (!cur) perNode.set(src.node, { start: src.start, end: src.end });
      else {
        cur.start = Math.min(cur.start, src.start);
        cur.end = Math.max(cur.end, src.end);
      }
    }
    perNode.forEach((range, node) => {
      const list = slicesByNode.get(node) ?? [];
      list.push(range);
      slicesByNode.set(node, list);
    });
  }

  slicesByNode.forEach((rawRanges, textNode) => {
    if (!textNode.parentNode) return;
    const sorted = rawRanges.sort((a, b) => a.start - b.start);
    const merged: Array<{ start: number; end: number }> = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      const prev = merged[merged.length - 1];
      if (sorted[i].start <= prev.end) prev.end = Math.max(prev.end, sorted[i].end);
      else merged.push(sorted[i]);
    }

    for (let i = merged.length - 1; i >= 0; i--) {
      const { start, end } = merged[i];
      const len = textNode.nodeValue?.length ?? 0;
      if (start >= len || end <= start) continue;
      const clampedEnd = Math.min(end, len);
      if (clampedEnd < len) textNode.splitText(clampedEnd);
      const targetSlice = start > 0 ? textNode.splitText(start) : textNode;

      const mark = document.createElement("mark");
      mark.setAttribute(HIGHLIGHT_ATTR, "true");
      mark.style.backgroundColor = "rgba(251, 191, 36, 0.44)";
      mark.style.color = "inherit";
      mark.style.borderRadius = "3px";
      mark.style.padding = "0 1px";
      mark.style.boxShadow = "0 0 0 1px rgba(245, 158, 11, 0.55)";

      targetSlice.parentNode?.insertBefore(mark, targetSlice);
      mark.appendChild(targetSlice);
    }
  });

  if (scrollToFirst) {
    const firstMark = root.querySelector<HTMLElement>(`mark[${HIGHLIGHT_ATTR}]`);
    if (firstMark && typeof firstMark.scrollIntoView === "function") {
      firstMark.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  return matchedRanges.length;
}

/** Raccourci mono-citation */
export function highlightQuoteInDom(root: HTMLElement, quote?: string | null): boolean {
  if (!quote) {
    clearDomHighlights(root);
    return false;
  }
  return highlightQuotesInDom(root, [quote]) > 0;
}
