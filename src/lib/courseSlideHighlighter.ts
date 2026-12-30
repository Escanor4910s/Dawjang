// src/lib/courseSlideHighlighter.ts
// Passerelle de surlignage multi-diapositives temps réel (pins façon RemNote) entre le résumé
// et le lecteur de cours (PDF.js canvas overlays + lecteur texte DOM).

export interface SlideSourceAnchor {
  page: number;
  quote: string;
}

export interface MultiSlideHighlightPayload {
  /** Titre du bloc ou de l'objectif cliqué */
  label: string;
  /** Toutes les pages concernées (triées, incluant amont / cible / aval) */
  pages: number[];
  /** Première page sur laquelle ouvrir le lecteur immédiatement */
  primaryPage: number;
  /** Extraits littéraux à surligner sur chaque page concernée */
  anchors: SlideSourceAnchor[];
  /** Mots-clés de secours si aucun extrait littéral ne matche exactement sur une page */
  fallbackKeywords: string[];
}

export const MULTI_SLIDE_HIGHLIGHT_EVENT = "dawjang:course-highlight-slides";

/** Émet une demande d'ouverture + surlignage multi-diapositives vers le panneau Cours */
export function dispatchCourseMultiSlideHighlight(
  payload: MultiSlideHighlightPayload
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<MultiSlideHighlightPayload>(MULTI_SLIDE_HIGHLIGHT_EVENT, {
      detail: payload,
    })
  );
}

function normalizeForMatch(text: string): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Calcule si une page donnée fait partie du périmètre actif (cible, amont ou aval)
 * et retourne les extraits / mots-clés à surligner spécifiquement sur cette page.
 */
export function getHighlightsForCoursePage(
  payload: MultiSlideHighlightPayload | null | undefined,
  pageNumber: number
): {
  isHighlightedPage: boolean;
  relation: "primary" | "upstream" | "downstream" | "none";
  queries: string[];
} {
  if (!payload || !payload.pages.includes(pageNumber)) {
    return { isHighlightedPage: false, relation: "none", queries: [] };
  }

  const relation =
    pageNumber === payload.primaryPage
      ? "primary"
      : pageNumber < payload.primaryPage
      ? "upstream"
      : "downstream";

  const pageQuotes = payload.anchors
    .filter((a) => a.page === pageNumber)
    .map((a) => a.quote.trim())
    .filter((q) => q.length >= 4);

  return {
    isHighlightedPage: true,
    relation,
    queries:
      pageQuotes.length > 0 ? pageQuotes : payload.fallbackKeywords.slice(0, 4),
  };
}

/**
 * Applique un surlignage visuel propre et réversible sur la couche texte d'une page PDF
 * (PDF.js `.textLayer`) ou sur un conteneur texte de diapositive, sans muter le document source.
 */
export function applyMultiSlideHighlightsToDom(
  pageRoot: HTMLElement,
  queries: string[]
): number {
  // 1. Nettoyage des anciens surlignages de cette page
  pageRoot
    .querySelectorAll<HTMLElement>("[data-dawjang-pin-hl='true']")
    .forEach((el) => {
      el.removeAttribute("data-dawjang-pin-hl");
      el.style.backgroundColor = "";
      el.style.borderRadius = "";
      el.style.boxShadow = "";
    });

  if (queries.length === 0) return 0;

  // Prépare des fragments significatifs (extraits complets + trigrammes si l'OCR découpe une ligne)
  const normalizedNeedles = Array.from(
    new Set(
      queries.flatMap((q) => {
        const norm = normalizeForMatch(q);
        const words = norm.split(" ").filter((w) => w.length >= 3);
        const needles = [norm];
        if (words.length >= 3) {
          needles.push(words.slice(0, 3).join(" "));
          needles.push(words.slice(-3).join(" "));
        }
        return needles.filter((n) => n.length >= 4);
      })
    )
  );

  // Cible les spans de la textLayer PDF.js ou les paragraphes/lignes du lecteur texte
  const textSpans = Array.from(
    pageRoot.querySelectorAll<HTMLElement>(
      ".textLayer span, [data-slide-line], p, li"
    )
  ).filter((el) => (el.textContent || "").trim().length >= 3);

  let matchedCount = 0;

  for (const span of textSpans) {
    const normText = normalizeForMatch(span.textContent || "");
    if (!normText) continue;

    const isMatch = normalizedNeedles.some(
      (needle) =>
        normText.includes(needle) ||
        (normText.length >= 8 && needle.includes(normText))
    );

    if (isMatch) {
      span.setAttribute("data-dawjang-pin-hl", "true");
      span.style.backgroundColor = "rgba(250, 204, 21, 0.38)";
      span.style.borderRadius = "3px";
      span.style.boxShadow = "0 0 0 1px rgba(217, 119, 6, 0.25)";
      matchedCount++;
    }
  }

  return matchedCount;
}
