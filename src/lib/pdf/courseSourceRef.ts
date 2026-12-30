// src/lib/pdf/courseSourceRef.ts
// Contrat canonique sourceRef partagé entre Résumés, QCM, Flashcards, Smart Flashcards et la Sidebar PDF.

export interface CourseSourceRef {
  documentId: string;
  page: number; // Numéro exact issu de la balise [PAGE N]
  quote: string; // Extrait littéral de 8 à 16 mots copié mot pour mot depuis cette page
  label?: string; // Ex: "Diapo 14 — Physiopathologie"
}

export interface ItemSourceRef {
  page: number;
  quote: string;
  label?: string;
}

const COURSE_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isCourseUuid(value: string | null | undefined): value is string {
  return typeof value === "string" && COURSE_UUID_RE.test(value.trim());
}

/**
 * Clé de comparaison canonique pour associer un titre de cours/série/deck/résumé
 * à sa ligne `public.courses` prête pour le lecteur PDF natif.
 */
export function normalizeCourseTitleKey(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .trim()
    .replace(/\.(pdf|docx?|pptx?|xlsx?|od[pts]|rtf|txt|md|csv)$/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractPageNumberFromLabel(label: string | null | undefined): number | undefined {
  if (!label) return undefined;
  const match = label.match(/(?:page|p\.?|diapositive|diapo|slide|unit[eé])\s*(?:n[°o]?\s*)?(\d{1,4})/i);
  if (!match) return undefined;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : undefined;
}
