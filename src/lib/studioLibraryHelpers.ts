// src/lib/studioLibraryHelpers.ts
// Utilitaires partagés pour les espaces « Cours » et « Résumés » du Studio DawJang.

export interface SubjectFolderGroup<T> {
  name: string;
  key: string;
  items: T[];
  totalWords: number;
  readingMinutes: number;
}

/**
 * Clé canonique insensible aux accents et à la ponctuation pour relier
 * un cours à ses synthèses, ses séries QCM ou regrouper par matière.
 */
export function normalizeEntityKey(text?: string | null): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Temps de lecture estimé en minutes (arrondi au supérieur, min 1 min).
 */
export function estimateReadingMinutes(wordCount?: number, wordsPerMin = 210): number {
  const safeWords = Number.isFinite(wordCount) ? Math.max(0, Number(wordCount)) : 0;
  return Math.max(1, Math.ceil(safeWords / Math.max(60, wordsPerMin)));
}

/**
 * Nettoie le texte brut d'un cours pour afficher un extrait lisible
 * (retire les balises de diapositives/pages et les sauts multiples).
 */
export function buildCleanCoursePreview(content?: string | null, maxLength = 190): string {
  if (!content) return "";
  const cleaned = content
    .replace(/---\s*(?:Diapositive|Slide|Page)\s*\d+\s*---/gi, " ")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength).trimEnd()}…`;
}

/**
 * Nettoie l'aperçu textuel d'une synthèse en retirant les balises HTML,
 * les métadonnées @SYNTHESE_META_ et les bandeaux structurels (VOLET / PARTIE / OBJECTIF).
 */
export function buildCleanSummaryExcerpt(rawHtml?: string | null, maxLength = 190): string {
  if (!rawHtml) return "";
  const cleaned = rawHtml
    .replace(/<[^>]*>/g, " ")
    .replace(/^[ \t]*@SYNTHESE_META_[^\n]*$/gim, "")
    .replace(/^[ \t]*===\s*(?:VOLET|PARTIE|OBJECTIF)\s*[^=\n]*===[ \t]*$/gim, "")
    .replace(
      /^[ \t]*#{1,3}\s*(?:VOLET\s*\d+|PARTIE\s*(?:I{1,3}V?|\d+)|OBJECTIF\s*\d+|Sous-partie\s*\d+|\d+\.\d+\.)[^\n]*$/gim,
      ""
    )
    .replace(/^[ \t]*★[^\n]*$/gim, "")
    .replace(
      /^[ \t]*\[\s*(?:RAPPEL\s+CLINIQUE|R[ÈE]GLE\s+D['’]OR|AVERTISSEMENT|PI[ÈE]GE|[ÉE]TAPE)[^\]]*\]/gim,
      ""
    )
    .replace(/\|[^\n]+\|/g, " ")
    .replace(/==/g, "")
    .replace(/[#*`>|•◦✓→]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength).trimEnd()}…`;
}

/**
 * Compte le nombre d'objectifs/sections principaux dans une synthèse Markdown.
 */
export function countSummaryObjectives(rawHtml?: string | null): number {
  if (!rawHtml) return 1;
  const h2Matches = rawHtml.match(/(?:^##\s+.+$|^===\s*OBJECTIF.+===$)/gim) || [];
  const objectiveHeadings = h2Matches.filter(
    (h) => !/objectifs\s+p[ée]dagogiques/i.test(h)
  );
  return Math.max(1, objectiveHeadings.length || h2Matches.length || 1);
}

/**
 * Compte les tableaux Markdown dans une synthèse.
 */
export function countSummaryTables(rawHtml?: string | null): number {
  if (!rawHtml) return 0;
  return (rawHtml.match(/\|.*\|.*\n\|[\s\-:|]+\|/g) || []).length;
}

/**
 * Détermine si une synthèse relève du mode Audit d'annales (Protocole Argon).
 */
export function isArgonSummary(item: {
  doctrineLabel?: string;
  htmlContent?: string;
}): boolean {
  const labelLower = (item.doctrineLabel || "").toLowerCase();
  const rawHtml = item.htmlContent || "";
  return (
    labelLower.includes("argon") ||
    labelLower.includes("audit") ||
    rawHtml.includes("PARTIE I") ||
    rawHtml.includes("VOLET 2")
  );
}

/**
 * Regroupe des cours ou synthèses par matière/UE (triés par volume décroissant puis A–Z).
 */
export function groupItemsBySubject<
  T extends { subject?: string; wordCount?: number }
>(items: T[], fallbackSubject = "Non classé"): SubjectFolderGroup<T>[] {
  const map = new Map<string, SubjectFolderGroup<T>>();

  for (const item of items) {
    const rawName = (item.subject || "").trim() || fallbackSubject;
    const key = normalizeEntityKey(rawName) || "non-classe";
    const existing = map.get(key);
    const words = Number.isFinite(item.wordCount) ? Math.max(0, Number(item.wordCount)) : 0;

    if (existing) {
      existing.items.push(item);
      existing.totalWords += words;
      existing.readingMinutes = estimateReadingMinutes(existing.totalWords);
    } else {
      map.set(key, {
        name: rawName,
        key,
        items: [item],
        totalWords: words,
        readingMinutes: estimateReadingMinutes(words),
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.items.length !== a.items.length) return b.items.length - a.items.length;
    return a.name.localeCompare(b.name, "fr");
  });
}

/**
 * Convertit un fichier brut en titre de cours nettoyé (sans extension ni séparateurs techniques).
 */
export function cleanUploadedFileTitle(fileName: string): string {
  const cleaned = fileName
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fileName;
}
