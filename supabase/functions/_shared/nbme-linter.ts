// supabase/functions/_shared/nbme-linter.ts
// Linter docimologique NBME/UCAD v2.0 déterministe (0 jeton, < 5 ms), nettoyage typographique & méta-cours,
// mélange serveur zéro-désynchronisation ("Shuffle-Before-Render"), rééquilibrage Groupage A-E,
// garde-fous anti-tautologie Jumelage & anti-auto-contradiction, et portes qualité G1–G9.

import type {
  ExamDraftBlock,
  ExamDraftItem,
  ExamItemFormat,
  ExamVerdict,
  ReviewedExamBlock,
} from "./exam-validation.ts";

export interface NbmeLintIssue {
  index: number;
  code:
    | "LENGTH_BIAS"
    | "CLANG_CUE"
    | "ABSOLUTE_DISTRACTOR"
    | "POSITION_CLUSTER"
    | "META_COURSE_PHRASING"
    | "MISSING_PROGRESSIVE_LEAD"
    | "EXPLANATION_KEY_CONTRADICTION"
    | "SELF_CONTRADICTORY_VERDICT"
    | "JUMELAGE_TAUTOLOGY";
  message: string;
}

export interface NbmeLintResult {
  passed: boolean;
  flaggedIndices: number[];
  issues: NbmeLintIssue[];
}

export interface ExamGateCheck {
  id: "G1" | "G2" | "G3" | "G4" | "G5" | "G6" | "G7" | "G8" | "G9";
  name: string;
  passed: boolean;
  details?: string;
}

export interface ExamBlockGateReport {
  version: "2.0";
  passed: boolean;
  score: number;
  total: 9;
  gates: ExamGateCheck[];
  failedGateIds: ExamGateCheck["id"][];
}

const STOPWORDS_NBME = new Set([
  "dans", "avec", "pour", "sans", "sous", "chez", "entre", "vers", "plus", "moins",
  "cette", "mais", "donc", "alors", "apres", "avant", "contre", "selon", "comme",
  "ainsi", "etre", "avoir", "faire", "sont", "elle", "elles", "nous", "vous", "leur",
  "leurs", "patient", "patiente", "suivantes", "suivants", "propositions", "proposition",
  "laquelle", "lequel", "lesquelles", "lesquels", "parmi", "exacte", "fausse", "vraie",
  "concernant", "indiquez", "cocher", "choisir", "quelle", "quelles", "quel", "quels",
  "maladie", "syndrome", "diagnostic", "traitement", "examen", "clinique", "bilan",
]);

const ABSOLUTE_WORDS_REGEX =
  /\b(?:toujours|jamais|constamment|exclusivement|uniquement|syst[eé]matiquement|obligatoirement|absolument|aucune?\s+place|sans\s+(?:aucun\s+)?r[ôo]le|totalement\s+absent[e]?s?|constamment\s+normal[e]?s?)\b/i;
const HEDGED_WORDS_REGEX =
  /\b(?:souvent|parfois|habituellement|peut|fr[eé]quemment|g[eé]n[eé]ralement|possiblement)\b/i;

// Détection stricte des formules méta-cours (« selon le cours », « recommandée par le cours »,
// « tableau du cours », « le cours précise ») sans jamais toucher aux locutions cliniques
// (« au cours du lupus », « en cours de traitement »).
const META_COURSE_PHRASING_DETECT_RE =
  /\b(?:(?:selon|d['’]apr[èe]s)\s+(?:le\s+tableau(?:\s+d['’][ée]quivalence)?\s+du\s+cours|(?:le|ce)\s+(?:cours|polycopi[ée]|support|document)(?:\s+de\s+(?:cours|r[ée]f[ée]rence))?)|(?:le|ce)\s+(?:cours|polycopi[ée]|support)\s+(?:pr[ée]cise|indique|rappelle|mentionne|souligne|enseigne|note|stipule|recommande)(?:\s+(?:explicitement|clairement|express[ée]ment|bien|formellement|notamment))?(?:\s+(?:que|qu['’]))?|comme\s+(?:le\s+(?:pr[ée]cise|rappelle|mentionne|indique)\s+(?:le|ce)\s+cours|indiqu[ée]\s+dans\s+(?:le|ce)\s+cours)|(?:recommand[ée]e?s?|d[ée]crite?s?|mentionn[ée]e?s?|cit[ée]e?s?|indiqu[ée]e?s?|rapport[ée]e?s?|enseign[ée]e?s?|donn[ée]e?s?|pr[ée]sent[ée]e?s?|propos[ée]e?s?|d[ée]finie?s?|pr[ée]cis[ée]e?s?|retenue?s?)\s+(?:par|dans)\s+(?:le|ce)\s+(?:cours|polycopi[ée]|support|document)(?:\s+de\s+(?:cours|r[ée]f[ée]rence))?|(?:dans|par)\s+(?:le|ce)\s+(?:cours(?:\s+de\s+r[ée]f[ée]rence)?|polycopi[ée]|support\s+de\s+cours|document\s+de\s+r[ée]f[ée]rence)|(?:tableaux?(?:\s+d['’][ée]quivalence)?|crit[èe]res?|classifications?|sch[ée]mas?|donn[ée]es?|recommandations?|algorithmes?|seuils?)\s+du\s+(?:cours|polycopi[ée]|support)|dans\s+le\s+cadre\s+du\s+cours)\b/i;

// Garde médicale/scientifique : préfixes immédiatement avant une lettre A-J qui interdisent tout remappage
// (ex. vitamine D, hépatite B, stade C, protéine C, lymphocyte B, facteur B/D, groupe A, type B, classe A, etc.)
const MEDICAL_CLASSIFIER_PREFIX_RE =
  /(?:\b(?:vitamines?|h[ée]patites?|virus|stades?|classes?|grades?|groupes?(?:\s+sanguins?)?|sous-groupes?|types?|sous-types?|s[ée]rotypes?|ph[ée]notypes?|g[ée]notypes?|cat[ée]gories?|niveaux?|scores?|classifications?|child(?:-pugh)?|forrest|nyha|ann\s+arbor|binet|rai|fontaine|garden|pauwels|gustilo|prot[ée]ines?|facteurs?|fractions?|compl[ée]ments?|lymphocytes?|cellules?|globules?|cha[îi]nes?|antig[èe]nes?|anticorps|immunoglobulines?|r[ée]cepteurs?|enzymes?|toxines?|h[ée]moglobines?|h[ée]mophilies?|streptocoques?|staphylocoques?|grippes?|influenza|souches?|lign[ée]es?|ondes?|segments?|intervalles?|complexes?|d[ée]rivations?|lobes?|zones?|bandes?|plans?|axes?|phases?|voies?|cycles?|lois?|courbes?|spectres?|rayons?|coenzymes?|amphot[ée]ricines?|c[iy]closporines?|p[ée]nicillines?|polymyxines?|mitomycines?|apolipoprot[ée]ines?|apoprot[ée]ines?|troponines?|phospholipases?|prostaglandines?|leucotri[èe]nes?|thromboxanes?|collag[èe]nes?|syst[èe]mes?|tableaux?|figures?|sch[ée]mas?|colonnes?|annexes?))\s*(?:(?:de|du|des|d['’]|en)\s+)?$/i;

// Garde anti-gaslighting / auto-contradiction (ex. Sujet n°10 Q19 : « énoncé implicite », « vrai en soi mais »)
const SELF_CONTRADICTORY_VERDICT_RE =
  /\b(?:[ée]nonc[ée]\s+implicite|sous-?entendu\s+dans\s+l['’][ée]nonc[ée]|vraie?\s+en\s+soi\s*,?\s*mais|exacte?\s+en\s+soi\s*,?\s*mais|fausse?\s+car\s+(?:elle\s+est\s+)?pr[ée]sent[ée]e\s+comme|mais\s+(?:ce\s+n['’]est\s+pas\s+une\s+nouveaut[ée]|ici\s+(?:elle|il|l['’](?:assertion|option|proposition)\s+\d?)\s*est\s+(?:consid[ée]r[ée]e?\s+comme\s+)?fausse?)|(?:bien\s+que|m[êe]me\s+si)\s+(?:cette\s+(?:assertion|proposition)|elle|ce\s+fait)\s+soit\s+(?:vraie?|exacte?)\s*,?\s*(?:elle\s+est\s+(?:ici\s+)?(?:fausse|inexacte|exclue|retenue\s+comme\s+fausse)))\b/i;

// Paires d'antonymes médicaux courants pour le détecteur de tautologies en Jumelage (ex. Sujet n°10 Q09)
const JUMELAGE_ANTONYM_PAIRS: ReadonlyArray<[string, string]> = [
  ["constant", "inconstant"],
  ["constante", "inconstante"],
  ["constants", "inconstants"],
  ["constantes", "inconstantes"],
  ["toujours", "jamais"],
  ["frequent", "rare"],
  ["frequente", "rare"],
  ["frequent", "exceptionnel"],
  ["frequente", "exceptionnelle"],
  ["present", "absent"],
  ["presente", "absente"],
  ["presents", "absents"],
  ["presentes", "absentes"],
  ["positif", "negatif"],
  ["positive", "negative"],
  ["positifs", "negatifs"],
  ["positives", "negatives"],
  ["eleve", "abaisse"],
  ["elevee", "abaissee"],
  ["augmente", "diminue"],
  ["augmentee", "diminuee"],
  ["augmentation", "diminution"],
  ["specifique", "aspecifique"],
  ["sensible", "insensible"],
  ["sensible", "resistant"],
  ["sensible", "resistante"],
  ["indique", "contre"],
  ["indiquee", "contre"],
  ["efficace", "inefficace"],
  ["utile", "inutile"],
  ["precoce", "tardif"],
  ["precoce", "tardive"],
  ["aigu", "chronique"],
  ["aigue", "chronique"],
  ["benin", "malin"],
  ["benigne", "maligne"],
  ["normal", "anormal"],
  ["normale", "anormale"],
  ["obligatoire", "facultatif"],
  ["obligatoire", "facultative"],
  ["necessaire", "inutile"],
];

function isProtectedMedicalContext(fullText: string, matchStart: number): boolean {
  const before = fullText.slice(Math.max(0, matchStart - 50), matchStart);
  return MEDICAL_CLASSIFIER_PREFIX_RE.test(before);
}

function normalizeNbme(s: string): string {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function rareContentWords(text: string): Set<string> {
  return new Set(
    normalizeNbme(text)
      .split(" ")
      .filter((w) => w.length >= 6 && !STOPWORDS_NBME.has(w) && !/^\d+$/.test(w))
  );
}

/**
 * Nettoie de manière déterministe les défauts typographiques médicaux et UTF-8 / LaTeX :
 * - Supprime les traits d'union conditionnels (\u00AD) et caractères invisibles (ex. « télangiectasies »)
 * - Convertit >= / <= / != en ≥ / ≤ / ≠
 * - Nettoie les artefacts LaTeX ($...$, \hat{a}, \geq, \leq, ~ entre nombre et unité)
 * - Corrige les coquilles médicales récurrentes (anti-Sc170 → anti-Scl70, ædémati → œdémati,
 *   précèdu → précède le, glucocorticoïdu → glucocorticoïde le) sans altérer les contractions valides.
 */
export function sanitizeMedicalTypography(text: string): string {
  if (!text) return text;
  let out = String(text);

  // 1. Soft hyphens & caractères de largeur nulle
  out = out.replace(/[\u00AD\u200B\u200C\u200D\uFEFF]/g, "");

  // 2. Artefacts LaTeX courants sur accents, symboles et doses simples
  out = out
    .replace(/\\hat\{a\}/g, "â")
    .replace(/\\hat\{e\}/g, "ê")
    .replace(/\\hat\{i\}/g, "î")
    .replace(/\\hat\{o\}/g, "ô")
    .replace(/\\hat\{u\}/g, "û")
    .replace(/\\hat\{A\}/g, "Â")
    .replace(/\\hat\{E\}/g, "Ê")
    .replace(/\\(?:text|mathrm)\{([^{}]+)\}/g, "$1")
    .replace(/\\(?:geq|ge)\b/g, "≥")
    .replace(/\\(?:leq|le)\b/g, "≤")
    .replace(/\\neq\b/g, "≠")
    .replace(/\\pm\b/g, "±")
    .replace(/\\times\b/g, "×")
    .replace(/\\mu\b/g, "µ")
    .replace(/\\alpha\b/g, "α")
    .replace(/\\beta\b/g, "β")
    .replace(/\\gamma\b/g, "γ")
    .replace(/\\Delta\b/g, "Δ");

  // Retire les $...$ entourant des expressions simples de doses/seuils/unités
  out = out.replace(/\$([^$\n]{1,40})\$/g, (_full, inner: string) => inner.trim());

  // Remplace le tilde LaTeX insécable entre un chiffre et une unité/mot (ex. 5~mg, 20~mmHg)
  out = out.replace(/(\d)~(?=[A-Za-zÀ-ÿµ%°])/g, "$1 ");

  // 3. Comparateurs ASCII -> Unicode propres
  out = out
    .replace(/(?<![<>!=])>=(?!=)/g, "≥")
    .replace(/(?<![<>!=])<=(?!=)/g, "≤")
    .replace(/(?<![<>!=])!=(?!=)/g, "≠");

  // 4. Coquilles médicales / OCR / contraction cassée
  out = out
    .replace(/\banti-?Sc170\b/gi, (m) => (m.includes("-") ? "anti-Scl70" : "antiScl70"))
    .replace(/(?<![A-Za-zÀ-ÿ])æ(d[ée]mat)/g, "œ$1")
    .replace(/(?<![A-Za-zÀ-ÿ])Æ(d[ée]mat)/g, "Œ$1")
    .replace(/\bpr[ée]c[èe]du\b/gi, (m) => (m[0] === "P" ? "Précède le" : "précède le"))
    .replace(/\bglucocortico[ïi]du\b/gi, (m) =>
      m[0] === "G" ? "Glucocorticoïde le" : "glucocorticoïde le"
    );

  return out.replace(/[ \t]{2,}/g, " ").trim();
}

export function hasMetaCoursePhrasing(text: string): boolean {
  if (!text) return false;
  return META_COURSE_PHRASING_DETECT_RE.test(text);
}

/**
 * Retire de manière déterministe et grammaticalement propre les références méta-cours
 * (« selon le cours », « recommandée par le cours », « selon le tableau d'équivalence du cours »,
 * « le cours précise que ») sans jamais altérer les locutions cliniques (« au cours du lupus »,
 * « en cours de traitement »).
 */
export function sanitizeMetaCoursePhrasing(text: string): string {
  const raw = String(text || "").trim();
  if (!raw || !META_COURSE_PHRASING_DETECT_RE.test(raw)) return raw;

  const startsUpper = /^[A-ZÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ]/.test(raw);
  let out = raw;

  // 1. Clauses introductives en début de phrase
  out = out.replace(
    /^(?:Selon|D['’]apr[èe]s)\s+(?:le\s+tableau(?:\s+d['’][ée]quivalence)?\s+du\s+cours|(?:le|ce)\s+(?:cours|polycopi[ée]|support|document)(?:\s+de\s+(?:cours|r[ée]f[ée]rence))?)\s*,?\s*/i,
    ""
  );
  out = out.replace(
    /^(?:Dans\s+le\s+cadre\s+du\s+cours|Dans\s+(?:le|ce)\s+(?:cours(?:\s+de\s+r[ée]f[ée]rence)?|polycopi[ée]|support\s+de\s+cours|document\s+de\s+r[ée]f[ée]rence))\s*,?\s*/i,
    ""
  );
  out = out.replace(
    /^(?:(?:Le|Ce)\s+(?:cours|polycopi[ée]|support)\s+(?:pr[ée]cise|indique|rappelle|mentionne|souligne|enseigne|note|stipule|recommande)(?:\s+(?:explicitement|clairement|express[ée]ment|bien|formellement|notamment))?\s+(?:que\s+|qu['’])?|Comme\s+(?:le\s+(?:pr[ée]cise|rappelle|mentionne|indique)\s+(?:le|ce)\s+cours|indiqu[ée]\s+dans\s+(?:le|ce)\s+cours)\s*,?\s*)/i,
    ""
  );

  // 2. Incises / fins de phrase : « ..., selon le cours » / « ..., comme le précise le cours » / « le cours précise (explicitement) que »
  out = out.replace(
    /(?:,\s*|\s+)(?:selon|d['’]apr[èe]s)\s+(?:le\s+tableau(?:\s+d['’][ée]quivalence)?\s+du\s+cours|(?:le|ce)\s+(?:cours|polycopi[ée]|support|document)(?:\s+de\s+(?:cours|r[ée]f[ée]rence))?)\b/gi,
    ""
  );
  out = out.replace(
    /(?:,\s*|\s+)comme\s+(?:le\s+(?:pr[ée]cise|rappelle|mentionne|indique)\s+(?:le|ce)\s+cours|indiqu[ée]\s+dans\s+(?:le|ce)\s+cours)\b/gi,
    ""
  );
  out = out.replace(
    /(?:(?<=[.;:!?\n]\s*)|\b)(?:le|ce)\s+(?:cours|polycopi[ée]|support)\s+(?:pr[ée]cise|indique|rappelle|mentionne|souligne|enseigne|note|stipule|recommande)(?:\s+(?:explicitement|clairement|express[ée]ment|bien|formellement|notamment))?\s+(?:que\s+|qu['’])?/gi,
    ""
  );

  // 3. Compléments d'agent/lieu : « recommandée par le cours » -> « recommandée », « décrite dans le cours » -> « décrite »
  out = out.replace(
    /\s+(?:par|dans)\s+(?:le|ce)\s+(?:cours(?:\s+de\s+r[ée]f[ée]rence)?|polycopi[ée]|support(?:\s+de\s+cours)?|document(?:\s+de\s+r[ée]f[ée]rence)?)\b/gi,
    ""
  );

  // 4. « dans le cadre du cours »
  out = out.replace(/(?:,\s*|\s+)dans\s+le\s+cadre\s+du\s+cours\b/gi, "");

  // 5. « tableau du cours » / « critères du cours » -> « tableau » / « critères »
  out = out.replace(
    /\b(tableaux?(?:\s+d['’][ée]quivalence)?|crit[èe]res?|classifications?|sch[ée]mas?|donn[ée]es?|recommandations?|algorithmes?|seuils?)\s+du\s+(?:cours|polycopi[ée]|support)\b/gi,
    "$1"
  );

  // Nettoyage typographique propre
  out = out
    .replace(/\s+([,.;])/g, "$1")
    .replace(/,\s*([?!:;])/g, " $1")
    .replace(/,\s*,+/g, ",")
    .replace(/\(\s*\)/g, "")
    .replace(/^[,;:\s-]+/, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!out) return raw;
  if (startsUpper && /^[a-zàâäéèêëîïôöùûüç]/.test(out)) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }
  return out;
}

/**
 * Détecte les justifications auto-contradictoires / « gaslighting » (ex. Sujet n°10 Q19)
 * où une assertion littéralement vraie est déclarée fausse en invoquant un « énoncé implicite »
 * ou « vrai en soi mais… ».
 */
export function detectSelfContradictoryVerdict(text: string): boolean {
  if (!text) return false;
  return SELF_CONTRADICTORY_VERDICT_RE.test(text);
}

/**
 * Détecte les paires de Jumelage tautologiques ou par simple négation logique
 * (ex. Sujet n°10 Q09 : « la fièvre y est constante » vs « la fièvre est inconstante »).
 */
export function isJumelageTautology(statement1: string, statement2: string): boolean {
  const n1 = normalizeNbme(statement1);
  const n2 = normalizeNbme(statement2);
  if (!n1 || !n2) return false;
  if (n1 === n2) return true;

  const negWords = new Set(["pas", "non", "jamais", "aucun", "aucune", "sans", "ni"]);
  const contentWords = (s: string) =>
    s
      .split(" ")
      .filter((w) => w.length >= 4 && !STOPWORDS_NBME.has(w) && !negWords.has(w));

  const w1 = new Set(contentWords(n1));
  const w2 = new Set(contentWords(n2));
  if (w1.size === 0 || w2.size === 0) return false;

  const intersection = [...w1].filter((w) => w2.has(w));
  const unionSize = new Set([...w1, ...w2]).size;
  const jaccard = intersection.length / Math.max(1, unionSize);
  const containment = intersection.length / Math.max(1, Math.min(w1.size, w2.size));

  // 1. Quasi-répétition / simple négation (ne...pas / non / sans) sur le même noyau lexical
  const hasNeg1 = /\b(?:ne|n|pas|non|jamais|aucune?|sans)\b/.test(n1);
  const hasNeg2 = /\b(?:ne|n|pas|non|jamais|aucune?|sans)\b/.test(n2);
  if (jaccard >= 0.72) return true;
  if (hasNeg1 !== hasNeg2 && intersection.length >= 2 && (jaccard >= 0.5 || containment >= 0.65)) {
    return true;
  }

  // 2. Paire d'antonymes directs (ex. constante / inconstante) partageant le même sujet
  //    (utilise aussi le taux d'inclusion sur la proposition la plus courte pour les paires asymétriques comme Q09)
  const tokens1 = new Set(n1.split(" "));
  const tokens2 = new Set(n2.split(" "));
  const hasAntonymPair = JUMELAGE_ANTONYM_PAIRS.some(
    ([a, b]) => (tokens1.has(a) && tokens2.has(b)) || (tokens1.has(b) && tokens2.has(a))
  );
  if (hasAntonymPair && intersection.length >= 1 && (jaccard >= 0.25 || containment >= 0.45)) {
    return true;
  }

  return false;
}

function formatFrenchList(items: string[], conjunction: "et" | "ou" = "et"): string {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return `${items[0]} ${conjunction} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} ${conjunction} ${items[items.length - 1]}`;
}

function remapLetterListSpan(listStr: string, oldToNew: Map<string, string>): string {
  const tokens = listStr.match(/[A-J]/g);
  if (!tokens || tokens.length === 0) return listStr;

  const allMapped = tokens.every((ch) => oldToNew.has(ch));
  if (!allMapped) {
    return listStr.replace(/[A-J]/g, (ch) => oldToNew.get(ch) ?? ch);
  }

  // Conserve l'ordre si séparateur slash (ex: A/B) ; trie et déduplique les listes pures (A, B, E / A, C et D)
  if (tokens.length >= 2 && !listStr.includes("/")) {
    const mapped = Array.from(new Set(tokens.map((ch) => oldToNew.get(ch)!))).sort();
    if (/\bou\b/.test(listStr)) return formatFrenchList(mapped, "ou");
    if (/\bet\b/.test(listStr)) return formatFrenchList(mapped, "et");
    if (listStr.includes(";")) return mapped.join(" ; ");
    return mapped.join(", ");
  }

  return listStr.replace(/[A-J]/g, (ch) => oldToNew.get(ch) ?? ch);
}

// RegExp en passe unique (sans drapeau /i pour ne JAMAIS capturer le verbe français « a » en minuscule)
// couvrant tous les contextes syntaxiques de lettres d'options A-J dans les explications françaises,
// y compris les formes Sujet n°10 : « A VRAIE : », « E FAUSSE : », « (A faux) », « (E faux) ».
const SINGLE_PASS_LETTER_RE = new RegExp(
  [
    // 1. Parenthèses verdict court : (A faux), (E fausse), (B vraie), (C exacte)
    `(\\(\\s*)([A-J])(\\s+(?:[fF][aA][uU][xX]|[fF][aA][uU][sS][sS][eE]|[vV][rR][aA][iI][eE]?|[eE][xX][aA][cC][tT][eE]?|[iI][nN][eE][xX][aA][cC][tT][eE]?|[cC][oO][rR][rR][eE][cC][tT][eE]?|[iI][nN][cC][oO][rR][rR][eE][cC][tT][eE]?|[eE][rR][rR][oO][nN][eéEÉ][eE]?)\\s*\\))`,
    // 2. Parenthèses lettre ou liste : (A), (A, B, E), (A et C), (options A, B et D)
    `(\\(\\s*(?:(?:[oO]ptions?|[rR][eéEÉ]ponses?|[pP]ropositions?|[iI]tems?|[cC]hoix|[lL]ettres?|[dD]istracteurs?|[aA]ffirmations?)\\s+)?)([A-J](?:\\s*(?:,|;|\\/|\\bet\\b|\\bou\\b)\\s*[A-J])*)(\\s*\\))`,
    // 3. Mots-clés explicites + lettre ou liste : « Les options A, B, C et E », « La réponse exacte est B », « La proposition inexacte est donc B »
    `(\\b(?:[rR][eéEÉ]ponses?|[pP]ropositions?|[oO]ptions?|[lL]ettres?|[cC]hoix|[iI]tems?|[dD]istracteurs?|[aA]ffirmations?|[cC]l[eéEÉ]s?|[cC]orrections?)\\s*(?:(?:[eéEÉ]xactes?|[cC]orrectes?|[fF]ausses?|[fF]aux|[iI]nexactes?|[iI]ncorrectes?|[eéEÉ]rron[eéEÉ]e?s?|[jJ]ustes?|[vV]raies?|[bB]onnes?|[aA]ttendues?|[rR]etenues?|[sS]uivantes?)\\s*)*(?:(?:est|sont)\\s+(?:donc\\s+)?)?(?:\\s*:\\s*)?)([A-J](?:\\s*(?:,|;|\\/|\\bet\\b|\\bou\\b)\\s*[A-J])*)(?![A-Za-zÀ-ÿ0-9_-]|\\.[a-zà-ÿ])`,
    // 4. Liste autonome de 2+ lettres : « A, B, C et E », « A, C et D », « A et C »
    `(?<![A-Za-zÀ-ÿ0-9_-])([A-J](?:\\s*,\\s*[A-J])+(?:\\s*(?:,|\\bet\\b|\\bou\\b)\\s*[A-J])?|[A-J]\\s+(?:et|ou)\\s+[A-J])(?![A-Za-zÀ-ÿ0-9_-]|\\.[a-zà-ÿ])`,
    // 5. Lettre suivie d'un verdict nu sans « est » : « A VRAIE : », « E FAUSSE : », « B inexacte »
    `(?<![A-Za-zÀ-ÿ0-9_-])([A-J])(?=\\s+(?:[vV][rR][aA][iI][eE]?|[fF][aA][uU][xX]|[fF][aA][uU][sS][sS][eE]|[eE][xX][aA][cC][tT][eE]?|[iI][nN][eE][xX][aA][cC][tT][eE]?|[cC][oO][rR][rR][eE][cC][tT][eE]?|[iI][nN][cC][oO][rR][rR][eE][cC][tT][eE]?|[eE][rR][rR][oO][nN][eéEÉ][eE]?)\\b)`,
    // 6. Lettre suivie d'une glose ou verdict entre parenthèses : « A (achromie) », « B (FAUSSE) », « E (atteinte rénale) »
    `(?<![A-Za-zÀ-ÿ0-9_-])([A-J])(?=\\s*\\([^)]{1,140}\\))`,
    // 7. Lettre suivie de deux-points ou tiret verdict : « A : ... », « B - fausse »
    `(?<![A-Za-zÀ-ÿ0-9_-])([A-J])(?=\\s*:|\\s+[-–—]\\s+(?:[vV]rai|[fF]au|[eE]xact|[iI]nexact|[cC]orrect|[iI]ncorrect|[eE]rron|[bB]on))`,
    // 8. Lettre suivie d'un verbe de verdict ou d'explication : « B est la seule », « D est donc faux », « C est correct »
    `(?<![A-Za-zÀ-ÿ0-9_-])([A-J])(?=\\s+(?:n['’]est|est|sont|ne\\s+(?:correspond|fait|convient|s['’]applique|concerne|d[ée]crit|caract[ée]rise)|correspond(?:ent)?|fait|font|constitue(?:nt)?|repr[ée]sente(?:nt)?|d[ée]signe(?:nt)?|indique(?:nt)?|reste(?:nt)?|demeure(?:nt)?|d[ée]crit|d[ée]crivent|concerne(?:nt)?|traduit|s['’]applique(?:nt)?|se\\s+rapporte(?:nt)?|porte(?:nt)?|mentionne(?:nt)?|affirme(?:nt)?|stipule(?:nt)?|propose(?:nt)?|[ée]voque(?:nt)?|cite(?:nt)?|confond(?:ent)?|inverse(?:nt)?|omet(?:tent)?|exclut|inclut|associe(?:nt)?|convient|conviennent|caract[ée]rise(?:nt)?)\\b)`,
    // 9. Préfixe sélecteur explicite + lettre : « Seule B », « Sauf D », « Contrairement à B », « et non A », « C'est donc D »
    `(\\b(?:[sS]eule?s?|[sS]auf|[eE]xcept[eéEÉ]e?s?|[hH]ormis|[cC]ontrairement\\s+[àaÀA]|[cC]['’]est\\s+(?:donc\\s+)?|[rR]etenir|[cC]ocher|[sS]oit|[eE]t\\s+non(?:\\s+pas)?|[nN]on\\s+pas|[pP]lut[ôoÔO]t\\s+que|[aA]u\\s+lieu\\s+de)\\s+)([A-J])(?![A-Za-zÀ-ÿ0-9_-]|\\.[a-zà-ÿ])`,
    // 10. Marqueur de début de clause « A) ... »
    `(?:^|(?<=[\\n.;!?]\\s*))([A-J])(?=\\)\\s)`,
  ].join("|"),
  "g"
);

/**
 * Remappe en UNE SEULE PASSE SIMULTANÉE toutes les références aux lettres d'options A..J
 * dans une explication de QCM, tout en protégeant strictement les sigles et classifieurs médicaux
 * (vitamine A/B/C/D/E, B12, C3, C4, IgA/IgE, HLA-B27, hépatite B/C, stade C, protéine C, lymphocyte B, E. coli…).
 */
export function remapExplanationLetters(text: string, oldToNew: Map<string, string>): string {
  if (!text) return text;
  const upperMap = new Map<string, string>();
  for (const [k, v] of oldToNew.entries()) {
    upperMap.set(String(k).toUpperCase(), String(v).toUpperCase());
  }
  const changed = [...upperMap.entries()].some(([k, v]) => k !== v);
  if (!changed) return text;

  return text.replace(
    SINGLE_PASS_LETTER_RE,
    (
      full: string,
      g0PVOpen: string | undefined,
      g0PVLetter: string | undefined,
      g0PVClose: string | undefined,
      g1ParenOpen: string | undefined,
      g2ParenList: string | undefined,
      g3ParenClose: string | undefined,
      g4KwPrefix: string | undefined,
      g5KwList: string | undefined,
      g6StandaloneList: string | undefined,
      g6bBareVerdictLetter: string | undefined,
      g7GlossLetter: string | undefined,
      g8ColonLetter: string | undefined,
      g9VerbLetter: string | undefined,
      g10SelPrefix: string | undefined,
      g11SelLetter: string | undefined,
      g12ClauseParenLetter: string | undefined,
      offset: number
    ) => {
      // 1. Parenthèses verdict court : (A faux)
      if (g0PVLetter !== undefined) {
        if (isProtectedMedicalContext(text, offset)) return full;
        const mapped = upperMap.get(g0PVLetter);
        return mapped ? `${g0PVOpen || ""}${mapped}${g0PVClose || ""}` : full;
      }
      // 2. Parenthèses (A), (A, B, E)
      if (g2ParenList !== undefined) {
        if (isProtectedMedicalContext(text, offset)) return full;
        return `${g1ParenOpen || ""}${remapLetterListSpan(g2ParenList, upperMap)}${g3ParenClose || ""}`;
      }
      // 3. Mot-clé explicite + lettre ou liste
      if (g5KwList !== undefined) {
        return `${g4KwPrefix || ""}${remapLetterListSpan(g5KwList, upperMap)}`;
      }
      // 4. Liste autonome A, B, C et E
      if (g6StandaloneList !== undefined) {
        if (isProtectedMedicalContext(text, offset)) return full;
        return remapLetterListSpan(g6StandaloneList, upperMap);
      }
      // 5. Lettre + verdict nu : « A VRAIE : », « E FAUSSE : »
      if (g6bBareVerdictLetter !== undefined) {
        if (isProtectedMedicalContext(text, offset)) return full;
        return upperMap.get(g6bBareVerdictLetter) ?? full;
      }
      // 6. Lettre + (glose/verdict)
      if (g7GlossLetter !== undefined) {
        if (isProtectedMedicalContext(text, offset)) return full;
        return upperMap.get(g7GlossLetter) ?? full;
      }
      // 7. Lettre + : ou tiret verdict
      if (g8ColonLetter !== undefined) {
        if (isProtectedMedicalContext(text, offset)) return full;
        return upperMap.get(g8ColonLetter) ?? full;
      }
      // 8. Lettre + verbe de verdict/explication
      if (g9VerbLetter !== undefined) {
        if (isProtectedMedicalContext(text, offset)) return full;
        return upperMap.get(g9VerbLetter) ?? full;
      }
      // 9. Préfixe sélecteur + lettre
      if (g11SelLetter !== undefined) {
        if (isProtectedMedicalContext(text, offset + (g10SelPrefix?.length || 0))) return full;
        const mapped = upperMap.get(g11SelLetter);
        return mapped ? `${g10SelPrefix || ""}${mapped}` : full;
      }
      // 10. Marqueur de début de clause A)
      if (g12ClauseParenLetter !== undefined) {
        if (isProtectedMedicalContext(text, offset)) return full;
        return upperMap.get(g12ClauseParenLetter) ?? full;
      }
      return full;
    }
  );
}

/**
 * Détecte toute contradiction flagrante entre la clé officielle `correct` et les verdicts
 * explicites énoncés dans `explanation` (pour ELECTION, CENSURE et COMPLEMENT_MULTIPLE).
 */
export function detectExplanationKeyContradiction(
  explanation: string,
  format: ExamItemFormat,
  correct: readonly string[],
  validLetters: readonly string[]
): boolean {
  if (!explanation) return false;
  if (format !== "ELECTION" && format !== "CENSURE" && format !== "COMPLEMENT_MULTIPLE") {
    return false;
  }

  const validSet = new Set(validLetters.map((l) => l.toUpperCase()));
  const correctSet = new Set(correct.map((c) => c.toUpperCase()));
  const expectedIsTrue = (letter: string): boolean =>
    format === "CENSURE" ? !correctSet.has(letter) : correctSet.has(letter);

  // 1. Liste corrompue contenant une lettre dupliquée (ex: « Les options C, B, C et E »)
  const listDupRe =
    /(?:\b(?:[oO]ptions?|[rR][eéEÉ]ponses?|[pP]ropositions?|[cC]hoix|[iI]tems?|[dD]istracteurs?)\s+|\(\s*)([A-J](?:\s*(?:,|\bet\b|\bou\b)\s*[A-J])+)(?![A-Za-zÀ-ÿ0-9_-])/g;
  let dupMatch: RegExpExecArray | null;
  while ((dupMatch = listDupRe.exec(explanation)) !== null) {
    if (isProtectedMedicalContext(explanation, dupMatch.index)) continue;
    const letters = dupMatch[1].match(/[A-J]/g) || [];
    if (letters.length >= 2 && new Set(letters).size < letters.length) {
      return true;
    }
  }

  // 2. Désignation explicite de la clé unique (« La bonne réponse est X », « La proposition inexacte est donc B »)
  if (format === "ELECTION" || format === "CENSURE") {
    const keyClaimRe =
      format === "CENSURE"
        ? /\b(?:(?:la|l['’])\s+)?(?:seule\s+)?(?:bonne\s+)?(?:r[eé]ponse|cl[eé]|option|proposition)\s+(?:exacte|correcte|juste|attendue|retenue|inexacte|fausse|erron[eé]e)?\s*(?:à\s+retenir\s+)?est\s+(?:donc\s+)?(?:la\s+r[eé]ponse\s+)?([A-J])(?![A-Za-zÀ-ÿ0-9_-])/gi
        : /\b(?:(?:la|l['’])\s+)?(?:seule\s+)?(?:bonne\s+)?(?:r[eé]ponse|cl[eé]|option|proposition)\s+(?:exacte|correcte|juste|attendue|retenue)?\s*est\s+(?:donc\s+)?(?:la\s+r[eé]ponse\s+)?([A-J])(?![A-Za-zÀ-ÿ0-9_-])/gi;
    let km: RegExpExecArray | null;
    while ((km = keyClaimRe.exec(explanation)) !== null) {
      const letter = km[1];
      if (!/^[A-J]$/.test(letter) || !validSet.has(letter)) continue;
      if (!correctSet.has(letter)) return true;
    }
  }

  // 3. Verdicts individuels « X est vraie/exacte », « X VRAIE : », « X (VRAIE) », « (X vraie) »
  const singleTrueRe =
    /(?<![A-Za-zÀ-ÿ0-9_-])([A-J])(?:\s+est\s+(?:donc\s+)?(?:la\s+seule\s+(?:proposition|r[eé]ponse|option|affirmation)\s+|une\s+(?:proposition|affirmation|option)\s+)?(?:vraie?|exacte?|correcte?|juste)\b|\s+(?:[vV][rR][aA][iI][eE]?|[eE][xX][aA][cC][tT][eE]?|[cC][oO][rR][rR][eE][cC][tT][eE]?)(?=\s*[:.,;—–)-]|\b)|\s*\(\s*(?:[vV][rR][aA][iI][eE]?|[eE][xX][aA][cC][tT][eE]?|[cC][oO][rR][rR][eE][cC][tT][eE]?)\s*\))/g;
  let tm: RegExpExecArray | null;
  while ((tm = singleTrueRe.exec(explanation)) !== null) {
    const letter = tm[1];
    if (!validSet.has(letter) || isProtectedMedicalContext(explanation, tm.index)) continue;
    if (
      format === "CENSURE" &&
      /\best\s+(?:donc\s+)?(?:correct|exact)\b/i.test(tm[0]) &&
      correctSet.has(letter)
    ) {
      continue;
    }
    if (!expectedIsTrue(letter)) return true;
  }

  // 3b. Verdict parenthésé positif « (A vrai) », « (B exacte) »
  const parenPosVerdictRe =
    /\(\s*([A-J])\s+(?:vrai|vraie|exact|exacte|correct|correcte)\s*\)/gi;
  let ppv: RegExpExecArray | null;
  while ((ppv = parenPosVerdictRe.exec(explanation)) !== null) {
    const letter = ppv[1];
    if (!/^[A-J]$/.test(letter) || !validSet.has(letter) || isProtectedMedicalContext(explanation, ppv.index)) {
      continue;
    }
    if (!expectedIsTrue(letter)) return true;
  }

  // 4. Verdicts individuels « X est fausse/faux/inexacte/erronée », « X FAUSSE : », « X n'est pas ... », « X (FAUSSE) »,
  //    « X (glose) n'est pas un critère / ne fait pas partie / ne correspond pas »
  const singleFalseRe =
    /(?<![A-Za-zÀ-ÿ0-9_-])([A-J])(?:\s+est\s+(?:donc\s+)?(?:la\s+seule\s+(?:proposition|r[eé]ponse|option|affirmation)\s+)?(?:fausse?|faux|inexacte?|incorrecte?|erron[eé]e?)\b|\s+(?:[fF][aA][uU][sS][sS][eE]|[fF][aA][uU][xX]|[iI][nN][eE][xX][aA][cC][tT][eE]?|[iI][nN][cC][oO][rR][rR][eE][cC][tT][eE]?|[eE][rR][rR][oO][nN][eéEÉ][eE]?)(?=\s*[:.,;—–)-]|\b)|\s+n['’]est\s+pas\s+(?:vraie?|exacte?|correcte?|juste|un[e]?\s+(?:crit[èe]re|signe|manifestation|indication|traitement|diagnostic|caract[ée]ristique|[ée]l[ée]ment)|mentionn[ée]e?|retrouv[ée]e?|indiqu[ée]e?|recommand[ée]e?|observ[ée]e?|pr[ée]sente?|compatible|adapt[ée]e?|valide)\b|\s+ne\s+(?:fait\s+pas\s+partie|correspond\s+pas)\b|\s*\(\s*(?:[fF][aA][uU][sS][sS][eE]|[fF][aA][uU][xX]|[iI][nN][eE][xX][aA][cC][tT][eE]?|[iI][nN][cC][oO][rR][rR][eE][cC][tT][eE]?|[eE][rR][rR][oO][nN][eéEÉ][eE]?)\s*\)|\s*\([^)]{1,140}\)\s+(?:n['’]est\s+pas\s+(?:vraie?|exacte?|correcte?|juste|un[e]?\s+(?:crit[èe]re|signe|manifestation|indication|traitement|diagnostic|caract[ée]ristique|[ée]l[ée]ment)|mentionn[ée]e?|retrouv[ée]e?|indiqu[ée]e?|recommand[ée]e?|observ[ée]e?|pr[ée]sente?|compatible|adapt[ée]e?|valide)\b|ne\s+(?:fait\s+pas\s+partie|correspond\s+pas)\b|est\s+(?:fausse?|faux|inexacte?|incorrecte?|erron[eé]e?)\b))/g;
  let fm: RegExpExecArray | null;
  while ((fm = singleFalseRe.exec(explanation)) !== null) {
    const letter = fm[1];
    if (!validSet.has(letter) || isProtectedMedicalContext(explanation, fm.index)) continue;
    if (expectedIsTrue(letter)) return true;
  }

  // 4b. Verdict parenthésé négatif « (A faux) », « (E fausse) » (Sujet n°10 Q17)
  const parenNegVerdictRe =
    /\(\s*([A-J])\s+(?:faux|fausse|inexact|inexacte|incorrect|incorrecte|erron[eé]e?)\s*\)/gi;
  let pnv: RegExpExecArray | null;
  while ((pnv = parenNegVerdictRe.exec(explanation)) !== null) {
    const letter = pnv[1];
    if (!/^[A-J]$/.test(letter) || !validSet.has(letter) || isProtectedMedicalContext(explanation, pnv.index)) {
      continue;
    }
    if (expectedIsTrue(letter)) return true;
  }

  // 4c. Lettre ou liste entre parenthèses suivie d'une négation explicite :
  //     ex. « (A, B, E) ne correspond pas », « Le purpura (D) n'est pas mentionné »
  const parenNegRe =
    /\(\s*([A-J](?:\s*(?:,|\bet\b|\bou\b)\s*[A-J])*)\s*\)\s+(?:n['’]est\s+pas\s+(?:vraie?|exacte?|correcte?|juste|un[e]?\s+(?:crit[èe]re|signe|manifestation|indication|traitement|diagnostic|caract[ée]ristique|[ée]l[ée]ment)|mentionn[ée]e?|retrouv[ée]e?|indiqu[ée]e?|recommand[ée]e?|observ[ée]e?|pr[ée]sente?|compatible|adapt[ée]e?|valide)\b|ne\s+(?:correspond(?:ent)?\s+pas|(?:fait|font)\s+pas\s+partie|convient\s+pas|conviennent\s+pas)\b|(?:est|sont)\s+(?:fausses?|faux|inexactes?|incorrectes?|erron[eé]e?s?|insuffisantes?)\b)/g;
  let pnm: RegExpExecArray | null;
  while ((pnm = parenNegRe.exec(explanation)) !== null) {
    if (isProtectedMedicalContext(explanation, pnm.index)) continue;
    const letters = pnm[1].match(/[A-J]/g) || [];
    if (letters.some((l) => validSet.has(l) && expectedIsTrue(l))) return true;
  }

  // 5. Verdicts de listes « A, B, C et E sont exactes/vraies », « A, C et D font partie de ces critères »,
  //    et listes glosées « A (achromie), C (télangiectasies) et D (calcifications) sont des manifestations... »
  const listTrueRe =
    /(?<![A-Za-zÀ-ÿ0-9_-])([A-J](?:\s*,\s*[A-J])+(?:\s*(?:,|\bet\b)\s*[A-J])?|[A-J]\s+et\s+[A-J])\s+(?:sont\s+(?:toutes\s+)?(?:des\s+(?:affirmations?|propositions?|options?)\s+)?(?:vraies?|exactes?|correctes?|justes?)\b|font\s+partie\s+(?:de\s+ces|des)\s+(?:crit[èe]res?|signes?|manifestations?|[ée]l[ée]ments?)\b)/g;
  let ltm: RegExpExecArray | null;
  while ((ltm = listTrueRe.exec(explanation)) !== null) {
    if (isProtectedMedicalContext(explanation, ltm.index)) continue;
    const letters = ltm[1].match(/[A-J]/g) || [];
    if (letters.some((l) => validSet.has(l) && !expectedIsTrue(l))) return true;
  }

  // 5b. Listes glosées ou simples d'appartenance positive (pour COMPLEMENT_MULTIPLE & CENSURE)
  if (format === "COMPLEMENT_MULTIPLE" || format === "CENSURE") {
    const glossedListTrueRe =
      /(?<![A-Za-zÀ-ÿ0-9_-])([A-J](?:\s*\([^)]{1,140}\))?(?:\s*,\s*[A-J](?:\s*\([^)]{1,140}\))?)+(?:\s*(?:,|\bet\b)\s*[A-J](?:\s*\([^)]{1,140}\))?)?|[A-J](?:\s*\([^)]{1,140}\))?\s+et\s+[A-J](?:\s*\([^)]{1,140}\))?)\s+(?:sont\s+(?:toutes\s+)?(?:des\s+|les\s+)?(?:crit[èe]res?|signes?|manifestations?|caract[ée]ristiques?|indications?|complications?|sympt[ôo]mes?|[ée]l[ée]ments?|vraies?|exactes?|correctes?)\b|font\s+partie\b)/g;
    let gltm: RegExpExecArray | null;
    while ((gltm = glossedListTrueRe.exec(explanation)) !== null) {
      if (isProtectedMedicalContext(explanation, gltm.index)) continue;
      const headOnly = gltm[1].replace(/\([^)]*\)/g, "");
      const letters = headOnly.match(/[A-J]/g) || [];
      if (letters.some((l) => validSet.has(l) && !expectedIsTrue(l))) return true;
    }
  }

  const listFalseRe =
    /(?<![A-Za-zÀ-ÿ0-9_-])([A-J](?:\s*,\s*[A-J])+(?:\s*(?:,|\bet\b)\s*[A-J])?|[A-J]\s+et\s+[A-J])\s+sont\s+(?:toutes\s+)?(?:des\s+(?:affirmations?|propositions?|options?)\s+)?(?:fausses?|inexactes?|incorrectes?|erron[eé]es?)\b/g;
  let lfm: RegExpExecArray | null;
  while ((lfm = listFalseRe.exec(explanation)) !== null) {
    if (isProtectedMedicalContext(explanation, lfm.index)) continue;
    const letters = lfm[1].match(/[A-J]/g) || [];
    if (letters.some((l) => validSet.has(l) && expectedIsTrue(l))) return true;
  }

  return false;
}

function stripStaleLetterVerdictPrefix(reason: string): string {
  return String(reason || "")
    // Préfixes parenthésés : « (A faux) : ... », « (B vraie) - ... »
    .replace(
      /^\s*\(\s*[A-J]\s+(?:vrai|vraie|faux|fausse|exact|exacte|inexact|inexacte|correct|correcte|erron[eé]e?)\s*\)\s*[:.,;—–-]?\s*/i,
      ""
    )
    // Préfixes explicites ou nus : « A VRAIE : ... », « E FAUSSE : ... », « Proposition A vraie : ... », « La proposition B est fausse : ... »
    .replace(
      /^\s*(?:(?:La\s+|L['’])?(?:r[eé]ponse|proposition|option|lettre|item)\s+)?[A-J]\s*(?:(?:\(\s*(?:VRAIE?|FAUSSE?|FAUX|EXACTE?|INEXACTE?|CORRECTE?|ERRON[EÉ]E?)\s*\))|(?:est\s+(?:donc\s+)?)?(?:vraie?|fausse?|faux|exacte?|inexacte?|correcte?|incorrecte?|erron[eé]e?))?\s*[:.,;—–-]+\s*/i,
      ""
    )
    // Préfixe nu sans ponctuation finale (ex. « Proposition A vraie » seul)
    .replace(
      /^\s*(?:(?:La\s+|L['’])?(?:r[eé]ponse|proposition|option|lettre|item)\s+)?[A-J]\s+(?:est\s+)?(?:vraie?|fausse?|faux|exacte?|inexacte?|correcte?)\.?\s*$/i,
      ""
    )
    .trim();
}

/**
 * Synthétise une explication 100 % synchronisée par construction (« Shuffle-Before-Render »)
 * en parcourant les options mélangées dans l'ordre exact A → E puis en concluant sur la clé officielle.
 */
function synthesizeConsistentExplanation(
  format: ExamItemFormat,
  options: ReadonlyArray<{ letter: string; text: string }>,
  correct: readonly string[],
  verdicts: ReadonlyArray<ExamVerdict>
): string {
  const validLetters = options.map((o) => o.letter.toUpperCase());
  const verdictByLetter = new Map(verdicts.map((v) => [v.letter.toUpperCase(), v]));
  const safeReasonFor = (opt: { letter: string; text: string }): string => {
    const v = verdictByLetter.get(opt.letter.toUpperCase());
    if (!v) return "";
    const cleaned = sanitizeMedicalTypography(
      sanitizeMetaCoursePhrasing(stripStaleLetterVerdictPrefix(v.reason))
    );
    if (
      !cleaned ||
      /^(?:vrai|vraie|faux|fausse|exact|exacte|inexact|inexacte)\.?$/i.test(cleaned) ||
      detectExplanationKeyContradiction(cleaned, format, correct, validLetters)
    ) {
      return v.sourceQuote ? `Donnée de référence : « ${sanitizeMedicalTypography(v.sourceQuote)} ».` : "";
    }
    return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
  };

  const orderedLines: string[] = [];
  const seenReasons = new Set<string>();
  for (const opt of options) {
    const letter = opt.letter.toUpperCase();
    const isTrue = format === "CENSURE" ? !correct.includes(letter) : correct.includes(letter);
    const reason = safeReasonFor(opt);
    if (!reason || seenReasons.has(reason.toLowerCase())) continue;
    seenReasons.add(reason.toLowerCase());
    orderedLines.push(`${letter} (${isTrue ? "vraie" : "fausse"}) : ${reason}`);
  }

  let conclusion: string;
  if (format === "ELECTION") {
    conclusion = `La réponse ${correct[0]} est exacte.`;
  } else if (format === "CENSURE") {
    conclusion = `La proposition inexacte à retenir est donc la réponse ${correct[0]}.`;
  } else {
    conclusion = `Les réponses exactes sont ${formatFrenchList([...correct])}.`;
  }

  return orderedLines.length > 0 ? `${orderedLines.join(" ")} ${conclusion}` : conclusion;
}

function parseGroupageOptionCombo(text: string): number[] | "OTHER" | null {
  const trimmed = String(text || "").trim();
  if (/^(?:autre(?:s)?(?: choix| combinaison(?:s)?)?|other)$/i.test(trimmed)) return "OTHER";
  const clean = trimmed.replace(/\bseulement\b/gi, "").trim();
  if (!/^\d(?:\s*[+,]\s*\d)*$/.test(clean)) return null;
  const nums = (clean.match(/\d/g) || []).map(Number);
  if (new Set(nums).size !== nums.length) return null;
  return nums.sort((a, b) => a - b);
}

/**
 * Audite un brouillon d'épreuve selon les règles psychométriques NBME & docimologie UCAD v2.0 (0 jeton, < 5 ms) :
 * 1. Formules méta-cours (« selon le cours », « recommandée par le cours », « le cours précise »).
 * 2. Dossier clinique progressif (CAS_CLINIQUE >= 3 questions) sans évolution `lead`.
 * 3. Auto-contradiction / « énoncé implicite » (Sujet n°10 Q19).
 * 4. Tautologie / négation logique triviale en Jumelage (Sujet n°10 Q09).
 * 5. Biais d'absolus sur TOUS les formats (ELECTION, CENSURE, COMPLEMENT_MULTIPLE et assertions fausses de GROUPAGE).
 * 6. Biais de longueur, Clang cue, et contradiction clé/explication.
 */
export function lintExamBlockNbme(block: ExamDraftBlock): NbmeLintResult {
  const issues: NbmeLintIssue[] = [];
  const flaggedSet = new Set<number>();

  if (!block || !Array.isArray(block.items)) {
    return { passed: true, flaggedIndices: [], issues: [] };
  }

  // 0. Contrôle méta-cours sur la vignette
  if (block.kind === "CAS_CLINIQUE" && block.vignette && hasMetaCoursePhrasing(block.vignette)) {
    flaggedSet.add(0);
    issues.push({
      index: 0,
      code: "META_COURSE_PHRASING",
      message:
        "Vignette : formulation méta-cours interdite (« selon le cours » / « du cours ») — reformule directement en termes cliniques.",
    });
  }

  // 0b. Contrôle de progression clinique `lead` pour les dossiers de 3+ questions
  if (block.kind === "CAS_CLINIQUE" && block.items.length >= 3) {
    const hasAnyLead = block.items
      .slice(1)
      .some((it) => typeof it?.lead === "string" && it.lead.trim().length >= 8);
    if (!hasAnyLead) {
      flaggedSet.add(1);
      issues.push({
        index: 1,
        code: "MISSING_PROGRESSIVE_LEAD",
        message:
          "Dossier clinique de 3+ questions sans évolution progressive (`lead`) sur les questions suivantes : ajoute des données cliniques, biologiques ou évolutives progressives dans `lead`.",
      });
    }
  }

  block.items.forEach((item: ExamDraftItem, index: number) => {
    if (!item || !Array.isArray(item.options) || item.options.length < 2) return;

    // 1. Formules méta-cours interdites dans l'énoncé, le lead, les assertions ou les propositions (tous formats)
    const itemTextsToCheck = [
      item.stem,
      item.lead || "",
      ...(item.statements || []),
      ...item.options.map((o) => o.text),
    ];
    if (itemTextsToCheck.some((t) => hasMetaCoursePhrasing(t))) {
      flaggedSet.add(index);
      issues.push({
        index,
        code: "META_COURSE_PHRASING",
        message: `Question ${index + 1} : formulation méta-cours interdite (« selon le cours » / « par le cours » / « du cours ») — supprime toute référence au cours dans l'énoncé et les propositions.`,
      });
    }

    // 2. Garde anti-auto-contradiction / gaslighting (tous formats, ex. Sujet n°10 Q19)
    if (detectSelfContradictoryVerdict(item.explanation)) {
      flaggedSet.add(index);
      issues.push({
        index,
        code: "SELF_CONTRADICTORY_VERDICT",
        message: `Question ${index + 1} : justification auto-contradictoire (« énoncé implicite » / « vrai en soi mais ») — toute assertion fausse doit comporter une erreur factuelle explicite dans son libellé littéral.`,
      });
    }

    // 3. Garde anti-tautologie en JUMELAGE (ex. Sujet n°10 Q09)
    if (item.format === "JUMELAGE") {
      if (
        Array.isArray(item.statements) &&
        item.statements.length === 2 &&
        isJumelageTautology(item.statements[0], item.statements[1])
      ) {
        flaggedSet.add(index);
        issues.push({
          index,
          code: "JUMELAGE_TAUTOLOGY",
          message: `Question ${index + 1} : jumelage tautologique ou par simple négation logique entre les deux propositions — rédige deux faits médicaux distincts reliés (ou non) par une véritable causalité physiopathologique.`,
        });
      }
      return;
    }

    // 4. Anti-absolus sur les assertions fausses de GROUPAGE (ex. Sujet n°10 Q01, Q28)
    if (item.format === "GROUPAGE") {
      if (Array.isArray(item.statements) && item.statements.length >= 3 && item.correct?.[0]) {
        const keyOpt = item.options.find(
          (o) => o.letter.toUpperCase() === item.correct[0].toUpperCase()
        );
        const combo = keyOpt ? parseGroupageOptionCombo(keyOpt.text) : null;
        if (Array.isArray(combo)) {
          const trueSet = new Set(combo);
          const trueStmts = item.statements.filter((_, i) => trueSet.has(i + 1));
          const falseStmts = item.statements.filter((_, i) => !trueSet.has(i + 1));
          const absFalseCount = falseStmts.filter((s) => ABSOLUTE_WORDS_REGEX.test(s)).length;
          const absTrueCount = trueStmts.filter((s) => ABSOLUTE_WORDS_REGEX.test(s)).length;
          if (absFalseCount >= 1 && absTrueCount === 0) {
            flaggedSet.add(index);
            issues.push({
              index,
              code: "ABSOLUTE_DISTRACTOR",
              message: `Question ${index + 1} : assertion(s) fausse(s) de Groupage trahie(s) par des termes absolus (« exclusivement », « uniquement », « jamais », « aucune place ») absents des assertions vraies.`,
            });
          }
        }
      }
      return;
    }

    if (item.format === "ASSOCIATION") {
      return;
    }

    // 5. Contradiction explicite entre explanation et correct (ELECTION / CENSURE / COMPLEMENT_MULTIPLE)
    if (
      detectExplanationKeyContradiction(
        item.explanation,
        item.format,
        item.correct || [],
        item.options.map((o) => o.letter)
      )
    ) {
      flaggedSet.add(index);
      issues.push({
        index,
        code: "EXPLANATION_KEY_CONTRADICTION",
        message: `Question ${index + 1} : contradiction détectée entre les lettres mentionnées dans l'explication et la clé officielle (${(item.correct || []).join(", ")}).`,
      });
    }

    if (item.options.length < 3) return;
    const correctSet = new Set((item.correct || []).map((c) => String(c).toUpperCase()));
    const correctOpts = item.options.filter((o) => correctSet.has(o.letter.toUpperCase()));
    const distractorOpts = item.options.filter((o) => !correctSet.has(o.letter.toUpperCase()));
    if (correctOpts.length === 0 || distractorOpts.length === 0) return;

    // 6. Biais de longueur (> 1.45x médiane des distracteurs ET écart significatif >= 35 caractères)
    if (item.format === "ELECTION" || item.format === "COMPLEMENT_MULTIPLE") {
      const distLens = distractorOpts.map((o) => o.text.trim().length);
      const medDist = median(distLens);
      const maxCorrectLen = Math.max(...correctOpts.map((o) => o.text.trim().length));
      if (medDist >= 15 && maxCorrectLen > medDist * 1.45 && maxCorrectLen - medDist >= 35) {
        flaggedSet.add(index);
        issues.push({
          index,
          code: "LENGTH_BIAS",
          message: `Question ${index + 1} : biais de longueur NBME (bonne réponse ${maxCorrectLen} car. > 1,45× médiane distracteurs ${Math.round(medDist)} car.) — raccourcis la bonne réponse ou développe les distracteurs.`,
        });
      }
    }

    // 7. Clang cue (mot rare >= 6 car. présent dans l'énoncé et UNIQUEMENT dans la bonne réponse)
    if (item.format === "ELECTION") {
      const stemWords = rareContentWords(item.stem);
      const correctWords = rareContentWords(correctOpts.map((o) => o.text).join(" "));
      const distractorWords = rareContentWords(distractorOpts.map((o) => o.text).join(" "));
      const clangHits = [...stemWords].filter((w) => correctWords.has(w) && !distractorWords.has(w));
      if (clangHits.length >= 2) {
        flaggedSet.add(index);
        issues.push({
          index,
          code: "CLANG_CUE",
          message: `Question ${index + 1} : indice lexical (clang cue) sur « ${clangHits.slice(0, 2).join(", ")} » répété uniquement dans la bonne réponse.`,
        });
      }
    }

    // 8. Biais d'absolus triviaux sur ELECTION, CENSURE et COMPLEMENT_MULTIPLE
    if (item.format === "ELECTION") {
      const absDistractors = distractorOpts.filter((o) => ABSOLUTE_WORDS_REGEX.test(o.text)).length;
      const absCorrect = correctOpts.filter((o) => ABSOLUTE_WORDS_REGEX.test(o.text)).length;
      const correctHedged = correctOpts.every(
        (o) => HEDGED_WORDS_REGEX.test(o.text) && !ABSOLUTE_WORDS_REGEX.test(o.text)
      );
      if (
        (absDistractors >= Math.max(2, Math.ceil(distractorOpts.length * 0.6)) && correctHedged) ||
        (absDistractors >= 2 && absCorrect === 0)
      ) {
        flaggedSet.add(index);
        issues.push({
          index,
          code: "ABSOLUTE_DISTRACTOR",
          message: `Question ${index + 1} : distracteurs trahis par des termes absolus (« toujours » / « jamais » / « exclusivement ») absents de la bonne réponse.`,
        });
      }
    } else if (item.format === "CENSURE") {
      // En CENSURE, correctOpts contient l'unique proposition FAUSSE (à censurer) et distractorOpts les N-1 vraies
      const falseUsesAbs = correctOpts.some((o) => ABSOLUTE_WORDS_REGEX.test(o.text));
      const trueUsesAbs = distractorOpts.some((o) => ABSOLUTE_WORDS_REGEX.test(o.text));
      if (falseUsesAbs && !trueUsesAbs) {
        flaggedSet.add(index);
        issues.push({
          index,
          code: "ABSOLUTE_DISTRACTOR",
          message: `Question ${index + 1} : la proposition fausse en Censure est trahie par un terme absolu (« exclusivement » / « jamais » / « toujours ») absent des propositions vraies.`,
        });
      }
    } else if (item.format === "COMPLEMENT_MULTIPLE") {
      const absFalse = distractorOpts.filter((o) => ABSOLUTE_WORDS_REGEX.test(o.text)).length;
      const absTrue = correctOpts.filter((o) => ABSOLUTE_WORDS_REGEX.test(o.text)).length;
      if (absFalse >= 2 && absTrue === 0) {
        flaggedSet.add(index);
        issues.push({
          index,
          code: "ABSOLUTE_DISTRACTOR",
          message: `Question ${index + 1} : distracteurs trahis par des termes absolus absents des propositions exactes.`,
        });
      }
    }
  });

  return {
    passed: issues.length === 0,
    flaggedIndices: [...flaggedSet].sort((a, b) => a - b),
    issues,
  };
}

function seededRandom(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) || 1) % 2147483647;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const SHUFFLE_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"] as const;

/**
 * Mélange aléatoire déterministe côté serveur des propositions pour ELECTION, CENSURE et COMPLEMENT_MULTIPLE.
 * Garantie architecturale « Shuffle-Before-Render » (Zéro-Désynchronisation par construction) :
 * dès que les options sont permutées et que `optionVerdicts` est disponible, l'explication est
 * systématiquement synthétisée dans l'ordre mélangé A → E depuis les verdicts remappés par identité
 * d'option, éliminant structurellement toute désynchronisation de lettres.
 * Ne touche jamais GROUPAGE, JUMELAGE ni ASSOCIATION.
 */
export function shuffleBlockOptionsServerSide(
  block: ReviewedExamBlock,
  seed: number
): ReviewedExamBlock {
  const rng = seededRandom(seed * 7919 + 104729);

  const nextItems = block.items.map((item, idx) => {
    if (
      item.format !== "ELECTION" &&
      item.format !== "CENSURE" &&
      item.format !== "COMPLEMENT_MULTIPLE"
    ) {
      return { item, review: block.validation.items[idx] };
    }
    if (!Array.isArray(item.options) || item.options.length < 2) {
      return { item, review: block.validation.items[idx] };
    }

    const indices = item.options.map((_, k) => k);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    const oldToNew = new Map<string, string>();
    const newOptions = indices.map((oldIdx, newIdx) => {
      const oldOpt = item.options[oldIdx];
      const newLetter = SHUFFLE_LETTERS[newIdx] || oldOpt.letter;
      oldToNew.set(oldOpt.letter.toUpperCase(), newLetter);
      return {
        letter: newLetter,
        text: oldOpt.text,
      };
    });

    const changed = [...oldToNew.entries()].some(([k, v]) => k !== v);
    const newCorrect = item.correct
      .map((c) => oldToNew.get(c.toUpperCase()) || c.toUpperCase())
      .sort();

    const oldReview = block.validation.items[idx];
    const newLetters = newOptions.map((o) => o.letter);

    const remappedVerdicts: ExamVerdict[] = oldReview
      ? newOptions.map((opt) => {
          const origEntry = [...oldToNew.entries()].find(([, mapped]) => mapped === opt.letter);
          const origLetter = origEntry ? origEntry[0] : opt.letter;
          const found = oldReview.optionVerdicts.find(
            (v) => v.letter.toUpperCase() === origLetter
          );
          const isTrue =
            item.format === "CENSURE"
              ? !newCorrect.includes(opt.letter)
              : newCorrect.includes(opt.letter);
          if (found) {
            const cleanedReason = sanitizeMedicalTypography(
              sanitizeMetaCoursePhrasing(
                stripStaleLetterVerdictPrefix(remapExplanationLetters(found.reason, oldToNew))
              )
            );
            return {
              ...found,
              letter: opt.letter,
              isTrue,
              reason: cleanedReason || (isTrue ? "Conforme aux données de référence." : "Non conforme aux données de référence."),
            };
          }
          return {
            letter: opt.letter,
            isTrue,
            reason: isTrue ? "Conforme aux données de référence." : "Non conforme aux données de référence.",
            sourceQuote: oldReview.optionVerdicts[0]?.sourceQuote || "Extrait issu du cours.",
          };
        })
      : [];

    const distinctVerdictReasons = new Set(
      remappedVerdicts
        .map((v) => normalizeNbme(v.reason))
        .filter((r) => r.length >= 6 && r !== "faux" && r !== "vrai")
    );
    const hasRichVerdicts = remappedVerdicts.length >= 2 && distinctVerdictReasons.size >= 1;

    let newExplanation: string;
    if (hasRichVerdicts) {
      // Shuffle-Before-Render : synthèse déterministe A → E depuis optionVerdicts remappés par identité
      // (même en cas de permutation identité, garantit une sortie propre sans préfixes bruts A VRAIE / E FAUSSE)
      newExplanation = synthesizeConsistentExplanation(
        item.format,
        newOptions,
        newCorrect,
        remappedVerdicts
      );
    } else {
      // Filet de sécurité quand optionVerdicts est absent/vide
      newExplanation = sanitizeMedicalTypography(
        sanitizeMetaCoursePhrasing(
          changed ? remapExplanationLetters(item.explanation, oldToNew) : item.explanation
        )
      );
      if (
        remappedVerdicts.length > 0 &&
        detectExplanationKeyContradiction(newExplanation, item.format, newCorrect, newLetters)
      ) {
        newExplanation = synthesizeConsistentExplanation(
          item.format,
          newOptions,
          newCorrect,
          remappedVerdicts
        );
      }
    }

    const newReview = oldReview
      ? {
          ...oldReview,
          correct: [...newCorrect],
          explanation: newExplanation,
          optionVerdicts: remappedVerdicts,
        }
      : oldReview;

    return {
      item: {
        ...item,
        options: newOptions,
        correct: newCorrect,
        explanation: newExplanation,
      },
      review: newReview,
    };
  });

  return {
    ...block,
    items: nextItems.map((x) => x.item),
    validation: {
      ...block.validation,
      items: nextItems.map((x) => x.review),
    },
  };
}

const MEDICAL_NUMBER_PREFIX_RE =
  /(?:\b(?:stades?|classes?|grades?|types?|sous-types?|niveaux?|groupes?|phases?|degr[ée]s?|fractions?|facteurs?|crit[èe]res?|mois|semaines?|jours?|heures?|ans?|mg|g|ml|l|cm|mm|c|il|cd|hla|b|d|v))\s*[-–—]?\s*$/i;

function remapGroupageAssertionList(listStr: string, oldToNewNum: Map<number, number>): string {
  const nums = (listStr.match(/[1-4]/g) || []).map(Number);
  if (nums.length === 0) return listStr;
  const mapped = Array.from(new Set(nums.map((n) => oldToNewNum.get(n) ?? n))).sort((a, b) => a - b);
  if (listStr.includes("+")) return mapped.join("+");
  if (/\bou\b/.test(listStr)) return formatFrenchList(mapped.map(String), "ou");
  if (/\bet\b/.test(listStr)) return formatFrenchList(mapped.map(String), "et");
  return mapped.join(", ");
}

function remapGroupageExplanation(
  explanation: string,
  oldToNewNum: Map<number, number>,
  oldKey: string,
  newKey: string,
  newTrueNums: number[],
  newKeyOptionText: string
): string {
  const raw = String(explanation || "").trim();
  const trueLabel =
    newTrueNums.length === 0
      ? "Aucune des 4 assertions n'est exacte"
      : newTrueNums.length === 1
      ? `Seule l'assertion ${newTrueNums[0]} est exacte`
      : `Les assertions exactes sont ${formatFrenchList(newTrueNums.map(String))}`;
  const cleanSummary = `${trueLabel} (réponse ${newKey} : ${newKeyOptionText}).`;
  if (!raw) return cleanSummary;

  const groupageRe = new RegExp(
    [
      // 1. Mots-clés d'assertions + qualificatif/verbe optionnel + numéro(s)
      `(\\b(?:assertions?|affirmations?|propositions?|items?|num[eé]ros?|n°)\\s*(?:(?:exactes?|vraies?|correctes?|justes?|fausses?|inexactes?|erron[eé]es?)\\s*)*(?:(?:est|sont)\\s+(?:donc\\s+)?)?(?:\\s*:\\s*)?)([1-4](?:\\s*(?:,|\\+|\\bet\\b|\\bou\\b)\\s*[1-4])*)(?![0-9])`,
      // 2. Combinaisons explicites avec + : « 1+2+4 », « 1+3 »
      `(?<![0-9A-Za-zÀ-ÿ_-])([1-4](?:\\s*\\+\\s*[1-4])+)(?![0-9])`,
      // 3. Liste autonome suivie d'un verbe de vérité : « 1, 3 et 4 sont vraies »
      `(?<![0-9A-Za-zÀ-ÿ_-])([1-4](?:\\s*,\\s*[1-4])+(?:\\s*(?:,|\\bet\\b|\\bou\\b)\\s*[1-4])?|[1-4]\\s+(?:et|ou)\\s+[1-4])(?=\\s+sont\\s+(?:toutes\\s+)?(?:vraies?|exactes?|correctes?|fausses?|inexactes?))`,
      // 4. Début de clause numéroté : « 1 (vrai) », « 2 : ... », « 4 est fausse »
      `(?:^|(?<=[\\n.;!?]\\s*))([1-4])(?=\\s*(?:\\(|:|\\)|est\\s+(?:vraie?|fausse?|faux|exacte?|inexacte?)))`,
      // 5. Référence à la lettre-clé : « réponse E », « la réponse est E », « soit E », « (E) »
      `(\\b(?:r[eé]ponse|soit|option|lettre|choix|code)\\s*(?:(?:exacte|correcte|finale|attendue)\\s+)?(?:est\\s+(?:donc\\s+)?|:\\s*)?|\\(\\s*)(${oldKey})(?![A-Za-zÀ-ÿ0-9_-])`,
    ].join("|"),
    "gi"
  );

  const remapped = raw.replace(
    groupageRe,
    (
      full: string,
      g1AssertPrefix: string | undefined,
      g2AssertNums: string | undefined,
      g3PlusCombo: string | undefined,
      g4StandaloneNumList: string | undefined,
      g5ClauseNum: string | undefined,
      g6KeyPrefix: string | undefined,
      g7KeyLetter: string | undefined,
      offset: number
    ) => {
      if (g2AssertNums !== undefined) {
        return `${g1AssertPrefix || ""}${remapGroupageAssertionList(g2AssertNums, oldToNewNum)}`;
      }
      if (g3PlusCombo !== undefined) {
        return remapGroupageAssertionList(g3PlusCombo, oldToNewNum);
      }
      if (g4StandaloneNumList !== undefined) {
        const before = raw.slice(Math.max(0, offset - 25), offset);
        if (MEDICAL_NUMBER_PREFIX_RE.test(before)) return full;
        return remapGroupageAssertionList(g4StandaloneNumList, oldToNewNum);
      }
      if (g5ClauseNum !== undefined) {
        const before = raw.slice(Math.max(0, offset - 25), offset);
        if (MEDICAL_NUMBER_PREFIX_RE.test(before)) return full;
        return String(oldToNewNum.get(Number(g5ClauseNum)) ?? g5ClauseNum);
      }
      if (g7KeyLetter !== undefined) {
        if (g7KeyLetter !== oldKey.toUpperCase()) return full;
        if (isProtectedMedicalContext(raw, offset + (g6KeyPrefix?.length || 0))) return full;
        return `${g6KeyPrefix || ""}${newKey}`;
      }
      return full;
    }
  );

  // Lorsque la clé change entre E (« autre choix ») et A/B/C/D, supprime toute conclusion obsolète
  let cleanedRemapped = remapped;
  if (!/autre/i.test(newKeyOptionText) && oldKey !== newKey) {
    const staleOtherSentenceRe =
      /(?:^|(?<=[.!?\n]\s*))[^.!?\n]*(?:ne\s+correspond\s+[àa]\s+aucun|aucun\s+des\s+codes|absente?\s+des\s+codes|non\s+couverte?\s+par|ne\s+figure\s+pas\s+dans\s+les\s+codes|autre(?:s)?\s+(?:choix|combinaison(?:s)?))[^.!?\n]*[.!?]?/gi;
    if (staleOtherSentenceRe.test(cleanedRemapped)) {
      const stripped = cleanedRemapped
        .replace(staleOtherSentenceRe, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      cleanedRemapped = stripped ? `${stripped} ${cleanSummary}` : cleanSummary;
    } else {
      cleanedRemapped = cleanedRemapped
        .replace(
          new RegExp(
            `(\\b${newKey}\\s*(?:[:=]\\s*|\\(\\s*))autre(?:s)?\\s+(?:choix|combinaison(?:s)?)`,
            "gi"
          ),
          `$1${newKeyOptionText}`
        )
        .replace(
          new RegExp(`(\\b${newKey}\\s+)\\(autre(?:s)?\\s+(?:choix|combinaison(?:s)?)\\)`, "gi"),
          `$1(${newKeyOptionText})`
        );
    }
  } else if (/autre/i.test(newKeyOptionText) && oldKey !== newKey) {
    // Lorsque la clé passe d'un code nommé (A/B/C/D) à E (« autre choix »), s'assure d'une conclusion E limpide
    const staleNamedSentenceRe = new RegExp(
      `(?:^|(?<=[.!?\\n]\\s*))[^.!?\\n]*(?:correspond\\s+au\\s+code\\s+${oldKey}|r[eé]ponse\\s+(?:est\\s+)?${oldKey})[^.!?\\n]*[.!?]?`,
      "gi"
    );
    if (staleNamedSentenceRe.test(cleanedRemapped)) {
      const stripped = cleanedRemapped
        .replace(staleNamedSentenceRe, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      cleanedRemapped = stripped ? `${stripped} ${cleanSummary}` : cleanSummary;
    }
  }

  // Vérifie que la lettre finale et le résumé sont limpides sans contredire les nouvelles positions
  const hasNewKeyMention = new RegExp(
    `(?:r[eé]ponse|soit|option|lettre|choix|code)\\s*(?:(?:exacte|correcte|finale)\\s+)?(?:est\\s+(?:donc\\s+)?|:\\s*)?${newKey}\\b|\\(${newKey}\\)`,
    "i"
  ).test(cleanedRemapped);
  const stillClaimsOldKey =
    oldKey !== newKey &&
    new RegExp(
      `(?:r[eé]ponse|soit|option|lettre|choix|code)\\s*(?:(?:exacte|correcte|finale)\\s+)?(?:est\\s+(?:donc\\s+)?|:\\s*)?${oldKey}\\b|\\(${oldKey}\\)`,
      "i"
    ).test(cleanedRemapped);

  if (stillClaimsOldKey) {
    return `${cleanSummary} ${cleanedRemapped
      .replace(
        new RegExp(
          `\\b(?:soit|donc|r[eé]ponse|code)\\s*(?:(?:exacte|correcte|finale)\\s+)?(?:est\\s+(?:donc\\s+)?|:\\s*)?${oldKey}\\b`,
          "gi"
        ),
        `réponse ${newKey}`
      )
      .trim()}`;
  }

  return hasNewKeyMention ? cleanedRemapped : `${cleanSummary} ${cleanedRemapped}`;
}

/**
 * Rééquilibre mathématiquement (0 jeton) les assertions des QCM GROUPAGE à 4 assertions
 * pour garantir une distribution réaliste A / B / C / D / E (~15–20 % E, jamais 0 % sur un bloc large,
 * jamais > 28–30 %) ET cibler l'Assertion 1 FAUSSE dans ≥ 33 % des Groupages (C=2+4, D=4, E=2+3+4) :
 * - 3 vraies + 1 fausse -> permute vers A (1+2+3) en réservant ~15–20 % de créneaux E contrôlés (2+3+4 / 1+2+4 / 1+3+4)
 * - 2 vraies + 2 fausses -> alterne entre B (1+3) et C (2+4), en privilégiant C quand Assertion 1 FAUSSE est sous 33 %
 * - 1 vraie + 3 fausses -> permute vers D (4, Assertion 1 FAUSSE)
 * Met à jour atomiquement `statements`, `statementTruth`, `correct`, `explanation` et `optionVerdicts`.
 */
export function rebalanceGroupageAssertions(
  block: ReviewedExamBlock,
  seed: number
): ReviewedExamBlock {
  const keyCounts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  const groupageItems = block.items.filter(
    (it) => it.format === "GROUPAGE" && Array.isArray(it.statements) && it.statements.length === 4
  );
  const totalGroupage = groupageItems.length;
  if (totalGroupage === 0) return block;

  // Compte les E naturels (0T/4T) afin de calibrer exactement le quota E contrôlé (~15–20 % sur les blocs larges)
  let remainingNaturalE = 0;
  block.items.forEach((it, idx) => {
    if (it.format !== "GROUPAGE" || !Array.isArray(it.statements) || it.statements.length !== 4) return;
    const rev = block.validation.items[idx];
    if (Array.isArray(rev?.statementTruth) && rev.statementTruth.length === 4) {
      const tCount = rev.statementTruth.filter(Boolean).length;
      if (tCount === 0 || tCount === 4) remainingNaturalE++;
    }
  });

  const targetECount =
    totalGroupage >= 5 ? Math.max(1, Math.min(3, Math.round(totalGroupage * 0.18))) : 0;

  let groupageSeen = 0;
  let assertion1FalseCount = 0;

  const nextPairs = block.items.map((item, idx) => {
    const oldReview = block.validation.items[idx];
    if (item.format !== "GROUPAGE" || !Array.isArray(item.statements) || item.statements.length !== 4) {
      return { item, review: oldReview };
    }

    const parsedOptions = item.options.map((o) => ({
      letter: o.letter.toUpperCase(),
      text: o.text,
      combo: parseGroupageOptionCombo(o.text),
    }));
    const otherOpt = parsedOptions.find((o) => o.combo === "OTHER");

    let oldTruth: boolean[] | null =
      Array.isArray(oldReview?.statementTruth) && oldReview.statementTruth.length === 4
        ? oldReview.statementTruth.map(Boolean)
        : null;
    if (!oldTruth) {
      const currentOpt = parsedOptions.find((o) => o.letter === item.correct[0]?.toUpperCase());
      if (currentOpt && Array.isArray(currentOpt.combo)) {
        const set = new Set(currentOpt.combo);
        oldTruth = [1, 2, 3, 4].map((n) => set.has(n));
      }
    }
    if (!oldTruth) {
      return { item, review: oldReview };
    }

    const trueIndices = [0, 1, 2, 3].filter((i) => oldTruth![i]);
    const falseIndices = [0, 1, 2, 3].filter((i) => !oldTruth![i]);
    const k = trueIndices.length;
    const currentGroupageIdx = groupageSeen++;
    const oldKey = item.correct[0]?.toUpperCase() || otherOpt?.letter || "E";

    const matchingSizeOpts = parsedOptions.filter(
      (o): o is { letter: string; text: string; combo: number[] } =>
        Array.isArray(o.combo) && o.combo.length === k
    );

    // 0 ou 4 vraies : reste nécessairement sur OTHER (E)
    if (matchingSizeOpts.length === 0) {
      remainingNaturalE = Math.max(0, remainingNaturalE - 1);
      keyCounts[oldKey] = (keyCounts[oldKey] || 0) + 1;
      if (!oldTruth[0]) assertion1FalseCount++;
      return { item, review: oldReview };
    }

    let targetLetter: string;
    let targetTruePositions: number[]; // 0-based indices where TRUE statements must land
    let targetOptText: string;

    const size3Letter = k === 3 ? matchingSizeOpts[0].letter : "A";
    const needMoreEOnLargeBlock =
      k === 3 &&
      Boolean(otherOpt) &&
      totalGroupage >= 5 &&
      (keyCounts[size3Letter] || 0) >= 2 &&
      (keyCounts[otherOpt!.letter] || 0) + remainingNaturalE < targetECount &&
      ((keyCounts[otherOpt!.letter] || 0) + 1) / totalGroupage <= 0.28;

    // Sur petits blocs (2–4 Groupages en production), préserve 1 créneau E sur ~20 % des blocs
    // (uniquement quand l'item était déjà E ET qu'au moins 1 A existe déjà dans le bloc).
    const preserveControlledEOnSmallBlock =
      k === 3 &&
      Boolean(otherOpt) &&
      totalGroupage >= 2 &&
      totalGroupage < 5 &&
      oldKey === otherOpt!.letter &&
      (keyCounts[size3Letter] || 0) >= 1 &&
      (keyCounts[otherOpt!.letter] || 0) === 0 &&
      Math.abs(seed) % 5 === 0;

    if ((needMoreEOnLargeBlock || preserveControlledEOnSmallBlock) && otherOpt) {
      targetLetter = otherOpt.letter;
      targetOptText = otherOpt.text;
      const existingSize3 = new Set(matchingSizeOpts.map((o) => o.combo.join(",")));
      const needAss1False = assertion1FalseCount / Math.max(1, currentGroupageIdx + 1) < 0.35;
      // Privilégie 2+3+4 (Assertion 1 FAUSSE) lorsque le ratio Assertion 1 FAUSSE est < 35 %
      const candidateOtherCombos = needAss1False
        ? [
            [2, 3, 4],
            [1, 2, 4],
            [1, 3, 4],
          ]
        : [
            [1, 2, 4],
            [2, 3, 4],
            [1, 3, 4],
          ];
      const available = candidateOtherCombos.filter((c) => !existingSize3.has(c.join(",")));
      const chosen =
        available[
          needAss1False ? 0 : Math.abs(seed + (keyCounts[otherOpt.letter] || 0)) % Math.max(1, available.length)
        ] || [2, 3, 4];
      targetTruePositions = chosen.map((n) => n - 1);
    } else {
      const needAss1False = assertion1FalseCount / Math.max(1, currentGroupageIdx + 1) < 0.35;
      const rotatedCandidates = matchingSizeOpts.map((_, i) => {
        const rotIdx = (i + Math.abs(seed + currentGroupageIdx)) % matchingSizeOpts.length;
        return matchingSizeOpts[rotIdx];
      });
      rotatedCandidates.sort((a, b) => {
        const diff = (keyCounts[a.letter] || 0) - (keyCounts[b.letter] || 0);
        if (diff !== 0) return diff;
        if (needAss1False) {
          const aAss1False = a.combo.includes(1) ? 1 : 0;
          const bAss1False = b.combo.includes(1) ? 1 : 0;
          if (aAss1False !== bAss1False) return aAss1False - bAss1False;
        }
        return 0;
      });
      const chosenOpt = rotatedCandidates[0];
      targetLetter = chosenOpt.letter;
      targetOptText = chosenOpt.text;
      targetTruePositions = chosenOpt.combo.map((n) => n - 1);
    }

    const targetTrueSet = new Set(targetTruePositions);
    const perm: number[] = [-1, -1, -1, -1];
    let tCursor = 0;
    let fCursor = 0;
    for (let pos = 0; pos < 4; pos++) {
      if (targetTrueSet.has(pos)) {
        perm[pos] = trueIndices[tCursor++];
      } else {
        perm[pos] = falseIndices[fCursor++];
      }
    }

    const isIdentity = perm.every((oldIdx, newIdx) => oldIdx === newIdx) && oldKey === targetLetter;
    keyCounts[targetLetter] = (keyCounts[targetLetter] || 0) + 1;
    if (!targetTrueSet.has(0)) assertion1FalseCount++;

    if (isIdentity) {
      return { item, review: oldReview };
    }

    const newStatements = perm.map((oldIdx) => item.statements![oldIdx]);
    const newStatementTruth = perm.map((oldIdx) => oldTruth![oldIdx]);
    const oldToNewNum = new Map<number, number>();
    perm.forEach((oldIdx, newIdx) => {
      oldToNewNum.set(oldIdx + 1, newIdx + 1);
    });
    const newTrueNums = newStatementTruth.flatMap((v, i) => (v ? [i + 1] : []));
    const newCorrect = [targetLetter];

    const newExplanation = remapGroupageExplanation(
      item.explanation,
      oldToNewNum,
      oldKey,
      targetLetter,
      newTrueNums,
      targetOptText
    );
    const newReviewExplanation = oldReview
      ? remapGroupageExplanation(
          oldReview.explanation,
          oldToNewNum,
          oldKey,
          targetLetter,
          newTrueNums,
          targetOptText
        )
      : newExplanation;

    const newReview = oldReview
      ? {
          ...oldReview,
          correct: [...newCorrect],
          statementTruth: newStatementTruth,
          explanation: newReviewExplanation,
          optionVerdicts: item.options.map((opt) => {
            const letter = opt.letter.toUpperCase();
            const existing = oldReview.optionVerdicts.find(
              (v) => v.letter.toUpperCase() === letter
            );
            const isCorrectOpt = letter === targetLetter;
            const comboText = newTrueNums.join("+");
            const cleanReason = isCorrectOpt
              ? `Combinaison exacte (${comboText}) correspondant à ${letter} (${opt.text}).`
              : `Ne correspond pas aux assertions exactes (${comboText} = ${targetLetter}).`;
            return {
              letter: opt.letter,
              isTrue: isCorrectOpt,
              reason: cleanReason,
              sourceQuote:
                existing?.sourceQuote ||
                oldReview.optionVerdicts[0]?.sourceQuote ||
                "Extrait issu du cours.",
            };
          }),
        }
      : oldReview;

    return {
      item: {
        ...item,
        statements: newStatements,
        correct: newCorrect,
        explanation: newExplanation,
      },
      review: newReview,
    };
  });

  return {
    ...block,
    items: nextPairs.map((x) => x.item),
    validation: {
      ...block.validation,
      items: nextPairs.map((x) => x.review),
    },
  };
}

const TYPOGRAPHY_DEFECT_RE =
  /[\u00AD\u200B\u200C\u200D\uFEFF]|\$[^$\n]{1,40}\$|\\hat\{|\\(?:geq|leq|times|mu)\b|(?<![<>!=])[<>]=(?!=)|\banti-?Sc170\b|(?<![A-Za-zÀ-ÿ])[æÆ]d[ée]mat|\b(?:pr[ée]c[èe]du|glucocortico[ïi]du)\b/i;

/**
 * Porte de qualité docimologique automatisée DawJang-UCAD v2.0 (G1–G9).
 * Évalue de façon déterministe (0 jeton) la conformité complète d'un bloc relu avant livraison.
 */
export function auditExamBlockGates(block: ReviewedExamBlock): ExamBlockGateReport {
  const lint = lintExamBlockNbme(block);
  const items = Array.isArray(block.items) ? block.items : [];
  const reviews = Array.isArray(block.validation?.items) ? block.validation.items : [];

  // G1 : Zéro désynchronisation corrigé ↔ clé
  const desyncItems = items.filter((item, idx) => {
    const rev = reviews[idx];
    const keyMismatch =
      rev &&
      (rev.correct.length !== item.correct.length ||
        rev.correct.some((c) => !item.correct.includes(c)));
    const explConflict = detectExplanationKeyContradiction(
      item.explanation,
      item.format,
      item.correct,
      item.options.map((o) => o.letter)
    );
    return Boolean(keyMismatch || explConflict);
  });

  // G2 : Zéro formule méta-cours (énoncés, options, assertions, vignette, lead ET corrigés)
  const metaTexts: string[] = [
    block.vignette || "",
    ...items.flatMap((it) => [
      it.stem,
      it.lead || "",
      it.explanation,
      ...(it.statements || []),
      ...it.options.map((o) => o.text),
    ]),
  ];
  const hasMeta = metaTexts.some((t) => hasMetaCoursePhrasing(t));

  // G3 : Typographie médicale & UTF-8 propre
  const hasTypoDefect = metaTexts.some((t) => TYPOGRAPHY_DEFECT_RE.test(t));

  // G4 : Zéro verdict auto-contradictoire (« énoncé implicite », « vrai en soi mais »)
  const hasSelfContradiction =
    items.some((it) => detectSelfContradictoryVerdict(it.explanation)) ||
    reviews.some((r) =>
      (r?.optionVerdicts || []).some((v) => detectSelfContradictoryVerdict(v.reason))
    );

  // G5 : Symétrie OMR 5 options A–E (pour ELECTION, CENSURE, GROUPAGE, JUMELAGE)
  const omrItems = items.filter((it) =>
    ["ELECTION", "CENSURE", "GROUPAGE", "JUMELAGE"].includes(it.format)
  );
  const omrSymmetric =
    omrItems.length <= 1 ||
    omrItems.every((it) => it.options.length === omrItems[0].options.length);

  // G6 : Équilibre des clés Groupage (non effondré sur 1 seule lettre, E réaliste sur gros blocs)
  const groupageItems = items.filter((it) => it.format === "GROUPAGE");
  let groupageBalanced = true;
  let groupageDetail: string | undefined;
  if (groupageItems.length >= 4) {
    const keys = groupageItems.map((it) => it.correct[0]?.toUpperCase() || "");
    const distinct = new Set(keys).size;
    const eShare = keys.filter((k) => k === "E").length / keys.length;
    if (distinct < 2 || eShare > 0.35 || (groupageItems.length >= 6 && eShare === 0)) {
      groupageBalanced = false;
      groupageDetail = `Clés Groupage déséquilibrées (${keys.join(", ")})`;
    }
  }

  // G7 : Zéro tautologie en Jumelage
  const hasJumelageTautology = lint.issues.some((i) => i.code === "JUMELAGE_TAUTOLOGY");

  // G8 : Zéro biais d'absolus sur tous les formats
  const hasAbsoluteBias = lint.issues.some((i) => i.code === "ABSOLUTE_DISTRACTOR");

  // G9 : Progression clinique (CAS_CLINIQUE ≥ 3 items avec vignette et lead)
  const hasMissingLead = lint.issues.some((i) => i.code === "MISSING_PROGRESSIVE_LEAD");
  const vignetteValid =
    block.kind !== "CAS_CLINIQUE" || String(block.vignette || "").trim().length >= 20;

  const gates: ExamGateCheck[] = [
    {
      id: "G1",
      name: "ZERO_CORRIGE_DESYNC",
      passed: desyncItems.length === 0,
      ...(desyncItems.length ? { details: `${desyncItems.length} item(s) désynchronisé(s)` } : {}),
    },
    {
      id: "G2",
      name: "ZERO_META_COURSE",
      passed: !hasMeta,
      ...(hasMeta ? { details: "Formule méta-cours résiduelle détectée" } : {}),
    },
    {
      id: "G3",
      name: "CLEAN_TYPOGRAPHY",
      passed: !hasTypoDefect,
      ...(hasTypoDefect ? { details: "Artefact UTF-8/LaTeX ou coquille médicale détectée" } : {}),
    },
    {
      id: "G4",
      name: "ZERO_SELF_CONTRADICTION",
      passed: !hasSelfContradiction,
      ...(hasSelfContradiction ? { details: "Verdict auto-contradictoire (« énoncé implicite »)" } : {}),
    },
    {
      id: "G5",
      name: "OMR_OPTION_SYMMETRY",
      passed: omrSymmetric,
      ...(!omrSymmetric ? { details: "Nombre de choix hétérogène dans la grille OMR" } : {}),
    },
    {
      id: "G6",
      name: "GROUPAGE_KEY_BALANCE",
      passed: groupageBalanced,
      ...(groupageDetail ? { details: groupageDetail } : {}),
    },
    {
      id: "G7",
      name: "ZERO_JUMELAGE_TAUTOLOGY",
      passed: !hasJumelageTautology,
      ...(hasJumelageTautology ? { details: "Paire Jumelage tautologique détectée" } : {}),
    },
    {
      id: "G8",
      name: "ANTI_ABSOLUTE_BIAS",
      passed: !hasAbsoluteBias,
      ...(hasAbsoluteBias ? { details: "Biais de termes absolus sur distracteurs/assertions fausses" } : {}),
    },
    {
      id: "G9",
      name: "CLINICAL_DOSSIER_PROGRESSION",
      passed: vignetteValid && !hasMissingLead,
      ...(!vignetteValid || hasMissingLead
        ? { details: "Dossier clinique sans vignette complète ou sans évolution progressive `lead`" }
        : {}),
    },
  ];

  const failedGateIds = gates.filter((g) => !g.passed).map((g) => g.id);
  const score = gates.length - failedGateIds.length;

  return {
    version: "2.0",
    passed: failedGateIds.length === 0,
    score,
    total: 9,
    gates,
    failedGateIds,
  };
}
