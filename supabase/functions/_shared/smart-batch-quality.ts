// supabase/functions/_shared/smart-batch-quality.ts
// Utilitaires purs (zéro dépendance Deno) pour Smart Flashcards :
// - Partitionnement en micro-lots parallèles disjoints (max 4 cartes/appel, max 3 simultanés)
// - A6 allégé : prompt ciblé uniquement sur les modalités activées + shortWhyWrong
// - E2 : validation souple (sous-formats optionnels nullables, jamais de fabrication QCM)
// - E1 léger : déduplication normalisée (préservant sous-types) + ancrage minimal sur le cours

export const MAX_CARDS_PER_LLM_CALL = 4;
export const MAX_PARALLEL_LLM_CALLS = 3;

export const VALID_MODALITIES = new Set<string>([
  "multiple_choice",
  "word_bank",
  "categorize",
  "matching",
  "true_false",
  "fill_blank",
  "open_question",
  "read_understand",
]);

export const PARALLEL_BATCH_ANGLES = [
  "FOCUS LOT 1 : Définitions précises, mécanismes fondamentaux et valeurs seuils exactes.",
  "FOCUS LOT 2 : Pièges d'examen, exceptions, contre-exemples et mode censure.",
  "FOCUS LOT 3 : Mises en situation pratiques, chaînes causales et comparaisons.",
  "FOCUS LOT 4 : Synthèse transversale, formulations inversées et détails de haut niveau.",
] as const;

export interface MicroBatchSpec {
  batchIndex: number;
  count: number;
  content: string;
  unitIds: string[];
  focusDirective: string;
}

export interface ParsedUnitBlock {
  unitId: string;
  rawBlock: string;
}

export interface ValidatedSmartCard {
  id: string;
  position: number;
  subjectTag: string;
  courseSection: string;
  objectiveTitle: string;
  difficulty: 1 | 2 | 3;
  prompt: string;
  answer: string;
  shortWhyWrong: string;
  hint: string;
  keywords: string[];
  variants: {
    level1Prompt: string;
    level2Prompt: string;
    level3Prompt: string;
  };
  mcq: {
    mode: "exact" | "censure";
    question: string;
    options: Array<{ id: "A" | "B" | "C" | "D"; text: string; isStatementTrue: boolean }>;
    targetIds: Array<"A" | "B" | "C" | "D">;
  } | null;
  trueFalse: {
    statement: string;
    isTrue: boolean;
  } | null;
  cloze: {
    sentenceBefore: string;
    missingTerm: string;
    acceptedAliases: string[];
    sentenceMiddle: string;
    secondMissingTerm: string | null;
    secondAcceptedAliases: string[];
    sentenceAfter: string;
    distractors: string[];
  } | null;
  categorize: {
    instruction: string;
    categoryA: string;
    categoryB: string;
    items: Array<{ id: string; label: string; target: "A" | "B" }>;
  } | null;
  matching: {
    instruction: string;
    pairs: Array<{ id: string; left: string; right: string }>;
  } | null;
  openCriteria: Array<{
    id: string;
    label: string;
    keywords: string[];
  }>;
  deepDive: {
    expectedSummary: string;
    coreExplanation: string;
    distinctionOrCounterExample: string;
    commonPitfall: string;
    causalChainProTip: string;
  };
  sourceRef?: {
    page: number;
    quote: string;
  } | null;
  sourceUnitIds?: string[];
  availableModalities: string[];
}

export interface QualityRejectedStats {
  malformed: number;
  noRequestedModality: number;
  duplicates: number;
  ungrounded: number;
}

export function parseTaggedUnitBlocks(content: string): ParsedUnitBlock[] {
  const regex = /\[\[UNIT_ID:([^|\]]+)(?:\|[^\]]+)?\]\][\s\S]*?(?=\[\[UNIT_ID:|$)/g;
  const blocks: ParsedUnitBlock[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const unitId = match[1].trim();
    const rawBlock = match[0].trim();
    if (unitId && rawBlock) {
      blocks.push({ unitId, rawBlock });
    }
  }
  return blocks;
}

/**
 * Découpe une demande de N cartes en micro-lots de 4 cartes max,
 * avec répartition disjointe des blocs [[UNIT_ID:...]] pour empêcher toute redondance.
 */
export function buildMicroBatchPlan(
  totalCount: number,
  fullContent: string,
  fallbackUnitIds: string[]
): MicroBatchSpec[] {
  const safeTotal = Math.max(1, Math.floor(totalCount));
  const numBatches = Math.max(1, Math.ceil(safeTotal / MAX_CARDS_PER_LLM_CALL));
  const baseSize = Math.floor(safeTotal / numBatches);
  const remainder = safeTotal % numBatches;
  const counts = Array.from(
    { length: numBatches },
    (_, i) => baseSize + (i < remainder ? 1 : 0)
  );

  const taggedBlocks = parseTaggedUnitBlocks(fullContent);

  if (taggedBlocks.length >= numBatches) {
    const buckets: ParsedUnitBlock[][] = Array.from({ length: numBatches }, () => []);
    taggedBlocks.forEach((blk, idx) => {
      const targetBucket = Math.min(
        numBatches - 1,
        Math.floor((idx * numBatches) / taggedBlocks.length)
      );
      buckets[targetBucket].push(blk);
    });
    return counts.map((count, i) => ({
      batchIndex: i,
      count,
      content: buckets[i].map((b) => b.rawBlock).join("\n\n"),
      unitIds: buckets[i].map((b) => b.unitId),
      focusDirective: PARALLEL_BATCH_ANGLES[i % PARALLEL_BATCH_ANGLES.length],
    }));
  }

  return counts.map((count, i) => ({
    batchIndex: i,
    count,
    content: fullContent,
    unitIds: fallbackUnitIds,
    focusDirective: PARALLEL_BATCH_ANGLES[i % PARALLEL_BATCH_ANGLES.length],
  }));
}

export async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }

  const runners = Array.from(
    { length: Math.min(Math.max(1, limit), items.length) },
    () => next()
  );
  await Promise.all(runners);
  return results;
}

// ============================================================================
// A6 ALLÉGÉ : PROMPT SYSTÈME CIBLÉ UNIQUEMENT SUR LES MODALITÉS ACTIVÉES
// ============================================================================
export function buildTargetedSmartPrompt(enabledModalities?: string[]): string {
  const active =
    Array.isArray(enabledModalities) && enabledModalities.length > 0
      ? new Set(enabledModalities.filter((m) => VALID_MODALITIES.has(m)))
      : new Set(["multiple_choice", "word_bank", "categorize", "matching"]);

  const needMcq = active.has("multiple_choice");
  const needTrueFalse = active.has("true_false");
  const needCloze = active.has("word_bank") || active.has("fill_blank");
  const needCategorize = active.has("categorize");
  const needMatching = active.has("matching");
  const needOpen = active.has("open_question");

  const rules: string[] = [
    `1. ZÉRO HALLUCINATION & COUVERTURE TOTALE : Base chaque fait, chiffre, seuil, date, article ou mécanisme STRICTEMENT sur le cours fourni. Répartis les cartes équitablement du début à la fin du document.`,
    `2. UNIVERSALITÉ : Adapte ton vocabulaire, tes exemples et tes cas pratiques à la discipline réelle du cours (rigueur maximale sur les seuils chiffrés et pièges d'examen).`,
    `3. FEEDBACK FLASH ("shortWhyWrong") : Une phrase courte et directe (<= 140 caractères) qui explique immédiatement la confusion classique à éviter.`,
    `4. INDICE GRADUEL ("hint") : Un indice court orientant la réflexion sans dévoiler le mot exact de la réponse.`,
    `5. ANCRAGE SOURCE ("sourceRef") : Si le texte comporte des balises [PAGE N], renseigne "sourceRef": { "page": N, "quote": "extrait littéral de 8 à 16 mots copié mot pour mot depuis la page N" }. Sinon mets "sourceRef": null.`,
  ];

  const schemaFields: string[] = [
    `      "sourceUnitId": "Identifiant exact [[UNIT_ID:...]] si balisé dans le texte source, sinon null",`,
    `      "subjectTag": "DISCIPLINE",`,
    `      "courseSection": "Chapitre ou partie exacte du cours",`,
    `      "objectiveTitle": "Compétence évaluée",`,
    `      "difficulty": 2,`,
    `      "prompt": "Question analytique ou mise en situation précise",`,
    `      "variants": {`,
    `        "level1Prompt": "Question sur le mécanisme fondamental",`,
    `        "level2Prompt": "Application ou analyse comparative",`,
    `        "level3Prompt": "Piège d'examen, exception ou cas limite"`,
    `      },`,
    `      "answer": "Réponse complète, structurée et fidèle au cours",`,
    `      "shortWhyWrong": "1 phrase directe (<= 140 car.) clarifiant le piège ou l'erreur fréquente",`,
    `      "hint": "Indice court orientant la réflexion sans donner la réponse",`,
    `      "keywords": ["terme1", "terme2", "terme3"],`,
  ];

  let ruleNum = 6;

  if (needMcq) {
    rules.push(
      `${ruleNum++}. QCM MULTI-RÉPONSES & MODE CENSURE COHÉRENTS ("mcq") : Varie entre 1, 2 ou 3 réponses cibles parmi A, B, C, D. ~2/3 "mode": "exact" (isStatementTrue: true pour les cibles), ~1/3 "mode": "censure" (demande explicitement les propositions FAUSSES, isStatementTrue: false pour les cibles). Jamais 0 ni 4 cibles.`
    );
    schemaFields.push(
      `      "mcq": {`,
      `        "mode": "exact",`,
      `        "question": "Parmi les affirmations suivantes, cochez la ou les proposition(s) exacte(s) :",`,
      `        "options": [`,
      `          { "id": "A", "text": "Proposition précise A", "isStatementTrue": true },`,
      `          { "id": "B", "text": "Proposition précise B", "isStatementTrue": false },`,
      `          { "id": "C", "text": "Proposition précise C", "isStatementTrue": true },`,
      `          { "id": "D", "text": "Proposition précise D", "isStatementTrue": false }`,
      `        ]`,
      `      },`
    );
  }

  if (needTrueFalse) {
    rules.push(
      `${ruleNum++}. VRAI / FAUX NUANCÉ ("trueFalse") : Affirmation précise testant un seuil, une exception ou un piège du cours.`
    );
    schemaFields.push(
      `      "trueFalse": {`,
      `        "statement": "Affirmation nuancée testant un point précis ou un piège du cours",`,
      `        "isTrue": false`,
      `      },`
    );
  }

  if (needCloze) {
    rules.push(
      `${ruleNum++}. CLOZE INTELLIGENT ("cloze") : Fournis "missingTerm" exact, "acceptedAliases" (sigles/synonymes), éventuellement un second trou ("secondMissingTerm" ou null), et 3 distracteurs réels tirés du cours (jamais de placeholders).`
    );
    schemaFields.push(
      `      "cloze": {`,
      `        "sentenceBefore": "Début de la phrase avant le 1er trou",`,
      `        "missingTerm": "terme exact 1",`,
      `        "acceptedAliases": ["synonyme ou sigle"],`,
      `        "sentenceMiddle": "suite de la phrase",`,
      `        "secondMissingTerm": null,`,
      `        "secondAcceptedAliases": [],`,
      `        "sentenceAfter": "",`,
      `        "distractors": ["distracteur plausible 1", "distracteur plausible 2", "distracteur plausible 3"]`,
      `      },`
    );
  }

  if (needCategorize) {
    rules.push(
      `${ruleNum++}. CLASSER A/B ("categorize") : Génère "categorize" uniquement sur une vraie opposition binaire du cours (2 catégories réelles + 4 éléments réels, au moins 1 par catégorie), sinon null. Interdiction absolue des placeholders ("Catégorie A", "Élément 1").`
    );
    schemaFields.push(
      `      "categorize": {`,
      `        "instruction": "Classez ces éléments selon la distinction du cours",`,
      `        "categoryA": "Vrai nom de catégorie A",`,
      `        "categoryB": "Vrai nom de catégorie B",`,
      `        "items": [`,
      `          { "id": "1", "label": "Fait précis 1", "target": "A" },`,
      `          { "id": "2", "label": "Fait précis 2", "target": "B" },`,
      `          { "id": "3", "label": "Fait précis 3", "target": "A" },`,
      `          { "id": "4", "label": "Fait précis 4", "target": "B" }`,
      `        ]`,
      `      },`
    );
  }

  if (needMatching) {
    rules.push(
      `${ruleNum++}. CORRESPONDANCE ("matching") : Génère "matching" uniquement si le concept comporte >= 3 paires distinctes du cours, sinon null. Zéro placeholder.`
    );
    schemaFields.push(
      `      "matching": {`,
      `        "instruction": "Associez chaque élément à sa correspondance exacte",`,
      `        "pairs": [`,
      `          { "id": "p1", "left": "Notion précise 1", "right": "Caractéristique précise 1" },`,
      `          { "id": "p2", "left": "Notion précise 2", "right": "Caractéristique précise 2" },`,
      `          { "id": "p3", "left": "Notion précise 3", "right": "Caractéristique précise 3" }`,
      `        ]`,
      `      },`
    );
  }

  if (needOpen) {
    rules.push(
      `${ruleNum++}. CRITÈRES QUESTION OUVERTE ("openCriteria") : 2 à 3 critères concis et vérifiables avec mots-clés essentiels.`
    );
    schemaFields.push(
      `      "openCriteria": [`,
      `        { "id": "c1", "label": "Identifier le principe ou mécanisme central", "keywords": ["mot1", "mot2"] },`,
      `        { "id": "c2", "label": "Préciser la conséquence ou condition limite", "keywords": ["mot3"] }`,
      `      ],`
    );
  }

  schemaFields.push(
    `      "sourceRef": null,`,
    `      "deepDive": {`,
    `        "expectedSummary": "Synthèse directe en 1 à 2 phrases",`,
    `        "coreExplanation": "Explication structurée avec **notions clés en gras**",`,
    `        "distinctionOrCounterExample": "Distinction avec une notion proche ou contre-exemple",`,
    `        "commonPitfall": "Erreur classique d'examen à éviter",`,
    `        "causalChainProTip": "Étape 1 → Étape 2 → Conséquence"`,
    `      }`
  );

  return `Tu es un Professeur d'Université concevant des évaluations exigeantes et rigoureuses pour toutes les disciplines académiques.
Transforme le cours fourni en un deck JSON de Smart Flashcards de haut niveau.
Ne génère QUE les champs demandés dans le schéma ci-dessous (ne perds pas de tokens sur des formats non demandés).

RÈGLES ABSOLUES DE CONCEPTION :
${rules.join("\n")}

Retourne UNIQUEMENT un objet JSON valide sans Markdown autour :
{
  "detectedSubject": "DISCIPLINE_DU_COURS",
  "cards": [
    {
${schemaFields.join("\n")}
    }
  ]
}`;
}

export function computeMaxTokensForMicroBatch(
  batchCount: number,
  enabledModalities?: string[]
): number {
  const activeCount =
    Array.isArray(enabledModalities) && enabledModalities.length > 0
      ? enabledModalities.filter((m) => VALID_MODALITIES.has(m)).length
      : 4;
  // ~480 tokens socle + ~95 tokens par modalité activée, plafonné à 6500 pour des micro-lots <= 4 cartes
  const perCardBudget = Math.min(950, Math.max(580, 480 + activeCount * 95));
  return Math.min(6_500, Math.max(2_200, batchCount * perCardBudget));
}

// ============================================================================
// E2 (VALIDATION SOUPLE) + E1 LÉGER (DÉDUPLICATION & ANCRAGE SOURCE LOCAL)
// ============================================================================
const PLACEHOLDER_REGEX =
  /^(?:vrai(?:e)?\s+)?(?:cat[eéè]gorie(?:\s*[a-d\d]+)?|[\d\s\W]*[eéè]l[eéè]ment(?:\s*\d+)?|option\s*[a-d\d]+|proposition\s*[a-d\d]+|item\s*\d+|terme(?:\s+alternatif)?\s*\d+|terme\s+manquant|concept\s*\d+|d[eé]finition\s*\d+|distracteur\s*\d+|placeholder)$/i;

const STOP_WORDS = new Set([
  "les", "des", "une", "pour", "dans", "avec", "sans", "sous", "chez", "vers",
  "quel", "quelle", "quels", "quelles", "est", "sont", "etait", "etre", "avoir",
  "fait", "faire", "peut", "doit", "cette", "celui", "celle", "ceux", "celles",
  "comme", "plus", "moins", "entre", "dont", "mais", "donc", "alors", "ainsi",
  "tout", "tous", "toute", "toutes", "leur", "leurs", "notre", "votre", "par",
  "sur", "aux", "qui", "que", "quoi", "comment", "pourquoi", "quand", "du", "de",
  "la", "le", "un", "en", "au", "ou", "et", "ni", "ne", "pas", "se", "ce", "ci",
]);

function isPlaceholder(value: unknown): boolean {
  if (typeof value !== "string") return true;
  const trimmed = value.trim();
  if (trimmed.length < 2) return true;
  return PLACEHOLDER_REGEX.test(trimmed);
}

function cleanStr(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function clampSentence(value: string, maxLen = 140): string {
  const cleaned = cleanStr(value, maxLen * 2);
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function cleanStringList(input: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    const s = cleanStr(item, maxLen);
    if (!s || isPlaceholder(s)) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

const GENERIC_GROUNDING_WORDS = new Set([
  "taux", "mode", "type", "risque", "dose", "phase", "niveau", "patient",
  "patients", "effet", "effets", "forme", "formes", "signe", "signes",
  "cas", "valeur", "valeurs", "action", "role", "traitement", "diagnostic",
  "examen", "examens", "cours", "sujet", "stade", "classe", "groupe",
  "facteur", "facteurs", "critere", "criteres", "regle", "regles",
  "principe", "principes", "mecanisme", "mecanismes", "notion", "notions",
  "surveillance", "biologique", "clinique", "medical", "medicale",
]);

export function normalizeForQuality(text: string): string {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, " ")
    .replace(/(\d)\s+%/g, "$1%")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSubtypeSignature(text: string): string[] {
  const norm = normalizeForQuality(text);
  const matches: string[] = [];
  const regex =
    /\b(?:type|stade|classe|grade|groupe|phase|facteur|hemophilie|hepatite|vitamine|diabete|trisomie|article|art|alinea|loi|chapitre|recepteur|complexe|onde|bloc|luminal|nerf|voie|cycle|immunoglobuline|ig|score|niveau|degre|branche|allele)\s+([a-z0-9]{1,4})\b/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(norm)) !== null) {
    matches.push(m[0]);
  }
  return Array.from(new Set(matches)).sort();
}

function tokenizePromptForDedup(prompt: string): Set<string> {
  const tokens = normalizeForQuality(prompt)
    .split(" ")
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

/**
 * Détecte si deux prompts sont identiques ou quasi-identiques, tout en préservant
 * les paires cliniques / académiques distinctes par sous-type (ex. Hémophilie A vs B).
 */
export function isNearDuplicatePrompt(promptA: string, promptB: string): boolean {
  const normA = normalizeForQuality(promptA);
  const normB = normalizeForQuality(promptB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const subA = extractSubtypeSignature(promptA);
  const subB = extractSubtypeSignature(promptB);
  if (
    subA.length > 0 &&
    subB.length > 0 &&
    subA.join("|") !== subB.join("|")
  ) {
    return false;
  }

  const setA = tokenizePromptForDedup(promptA);
  const setB = tokenizePromptForDedup(promptB);
  if (setA.size === 0 || setB.size === 0) return false;

  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  const jaccard = union > 0 ? intersection / union : 0;
  return jaccard >= 0.78;
}

function extractUppercaseAcronyms(raw: string): string[] {
  const matches = String(raw || "").match(/\b[A-Z][A-Z0-9]{1,5}\b/g) || [];
  return Array.from(new Set(matches.map((m) => m.toLowerCase())));
}

function hasMinimalSourceGrounding(
  card: { keywords: string[]; answer: string; prompt: string },
  normalizedSource: string,
  sourceTokenSet: Set<string>,
  sourceAcronyms: Set<string>
): boolean {
  if (!normalizedSource || normalizedSource.length < 80) return true;
  if (sourceTokenSet.size < 8) return true;

  // 1. Correspondance directe d'un sigle/acronyme court (AVK, INR, CCP, TVA, HTA, ETO...)
  const cardAcronyms = extractUppercaseAcronyms(
    `${card.keywords.join(" ")} ${card.answer} ${card.prompt}`
  );
  if (cardAcronyms.some((acr) => sourceAcronyms.has(acr) || sourceTokenSet.has(acr))) {
    return true;
  }

  const matchedSpecific = new Set<string>();
  const matchedGeneric = new Set<string>();

  const checkPhrase = (phrase: string, allowShort: boolean) => {
    const norm = normalizeForQuality(phrase);
    if (!norm) return;
    const parts = norm
      .split(" ")
      .filter((t) => !STOP_WORDS.has(t) && (allowShort ? t.length >= 2 : t.length >= 4 || /\d/.test(t)));

    for (const tok of parts) {
      if (!sourceTokenSet.has(tok)) continue;
      if (GENERIC_GROUNDING_WORDS.has(tok)) {
        matchedGeneric.add(tok);
      } else if (tok.length >= 4 || /\d/.test(tok) || sourceAcronyms.has(tok)) {
        matchedSpecific.add(tok);
      }
    }
  };

  for (const kw of card.keywords) {
    checkPhrase(kw, true);
  }
  checkPhrase(card.answer, false);

  // Au moins 1 terme spécifique (non générique, mot entier) OU 2 termes génériques distincts
  return matchedSpecific.size >= 1 || matchedGeneric.size >= 2;
}

export function validateAndSanitizeSmartPayload(
  rawObj: unknown,
  options: {
    fallbackSubject: string;
    targetUnitIds?: string[];
    enabledModalities?: string[];
    sourceText?: string;
    existingPrompts?: string[];
  }
): {
  detectedSubject: string;
  cards: ValidatedSmartCard[];
  rejectedStats: QualityRejectedStats;
} {
  const targetUnitIds = options.targetUnitIds ?? [];
  const requestedModalities = (options.enabledModalities ?? []).filter((m) =>
    VALID_MODALITIES.has(m)
  );
  const requestedSet = new Set(requestedModalities);
  const normalizedSource = options.sourceText
    ? normalizeForQuality(options.sourceText)
    : "";
  const sourceTokenSet = new Set(
    normalizedSource.split(" ").filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
  );
  const sourceAcronyms = new Set(
    options.sourceText ? extractUppercaseAcronyms(options.sourceText) : []
  );

  const rejectedStats: QualityRejectedStats = {
    malformed: 0,
    noRequestedModality: 0,
    duplicates: 0,
    ungrounded: 0,
  };

  const root = (rawObj && typeof rawObj === "object" ? rawObj : {}) as Record<string, unknown>;
  const rawCards = Array.isArray(root.cards)
    ? root.cards
    : Array.isArray(rawObj)
    ? rawObj
    : [];

  const detectedSubject =
    cleanStr(root.detectedSubject, 60).toUpperCase().replace(/\s+/g, "_") ||
    cleanStr(options.fallbackSubject, 60).toUpperCase().replace(/\s+/g, "_") ||
    "UNIVERSITAIRE";

  // Passe 1 (E1) : filtre les cartes malformées / hors-source / doublons AVANT de constituer le pool de distracteurs
  const acceptedPrompts: string[] = [...(options.existingPrompts ?? [])];
  const eligibleRawCards: Array<{
    raw: Record<string, unknown>;
    prompt: string;
    answer: string;
    keywordsPre: string[];
  }> = [];

  for (let idx = 0; idx < rawCards.length; idx++) {
    const raw = rawCards[idx] as Record<string, unknown>;
    if (!raw || typeof raw !== "object") {
      rejectedStats.malformed++;
      continue;
    }

    const prompt = cleanStr(raw.prompt, 600);
    const answer = cleanStr(raw.answer, 1400);
    if (prompt.length < 12 || answer.length < 12) {
      rejectedStats.malformed++;
      continue;
    }

    if (acceptedPrompts.some((prev) => isNearDuplicatePrompt(prev, prompt))) {
      rejectedStats.duplicates++;
      continue;
    }

    const keywordsPre = cleanStringList(raw.keywords, 6, 80);

    if (
      normalizedSource &&
      !hasMinimalSourceGrounding(
        { keywords: keywordsPre, answer, prompt },
        normalizedSource,
        sourceTokenSet,
        sourceAcronyms
      )
    ) {
      rejectedStats.ungrounded++;
      continue;
    }

    acceptedPrompts.push(prompt);
    eligibleRawCards.push({ raw, prompt, answer, keywordsPre });
  }

  // Pool de termes réels issu UNIQUEMENT des cartes ancrées et valides (empêche toute pollution par des hallucinations)
  const batchRealTerms: string[] = [];
  for (const item of eligibleRawCards) {
    for (const kw of item.keywordsPre) {
      if (!batchRealTerms.some((t) => t.toLowerCase() === kw.toLowerCase())) {
        batchRealTerms.push(kw);
      }
    }
    const rCloze = (item.raw.cloze && typeof item.raw.cloze === "object"
      ? item.raw.cloze
      : null) as Record<string, unknown> | null;
    const mt = rCloze ? cleanStr(rCloze.missingTerm, 100) : "";
    if (mt && !isPlaceholder(mt) && !batchRealTerms.some((t) => t.toLowerCase() === mt.toLowerCase())) {
      batchRealTerms.push(mt);
    }
  }

  const cards: ValidatedSmartCard[] = [];
  const letters: Array<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];

  const wantsMcq = requestedSet.size === 0 || requestedSet.has("multiple_choice");
  const wantsCloze =
    requestedSet.size === 0 ||
    requestedSet.has("word_bank") ||
    requestedSet.has("fill_blank");
  const wantsTrueFalse = requestedSet.size === 0 || requestedSet.has("true_false");
  const wantsCategorize = requestedSet.size === 0 || requestedSet.has("categorize");
  const wantsMatching = requestedSet.size === 0 || requestedSet.has("matching");

  for (let idx = 0; idx < eligibleRawCards.length; idx++) {
    const { raw, prompt, answer, keywordsPre } = eligibleRawCards[idx];

    // E2 : validation souple — un sous-format invalide ou non demandé passe à null sans jeter toute la carte
    let mcq: ValidatedSmartCard["mcq"] = null;
    if (wantsMcq && raw.mcq && typeof raw.mcq === "object") {
      const rawMcq = raw.mcq as Record<string, unknown>;
      const rawOptions = Array.isArray(rawMcq.options) ? rawMcq.options : [];
      const seenOptTexts = new Set<string>();
      const validOpts = rawOptions
        .slice(0, 4)
        .map((opt, i) => {
          const o = (opt && typeof opt === "object" ? opt : {}) as Record<string, unknown>;
          const text = cleanStr(o.text, 360);
          if (isPlaceholder(text) || text.length < 3) return null;
          const low = text.toLowerCase();
          if (seenOptTexts.has(low)) return null;
          seenOptTexts.add(low);
          const isTrue =
            typeof o.isStatementTrue === "boolean"
              ? o.isStatementTrue
              : Boolean(o.isCorrect);
          return { id: letters[i], text, isStatementTrue: isTrue };
        })
        .filter(
          (x): x is { id: "A" | "B" | "C" | "D"; text: string; isStatementTrue: boolean } =>
            x !== null
        );

      if (validOpts.length === 4) {
        const mode: "exact" | "censure" = rawMcq.mode === "censure" ? "censure" : "exact";
        const targetIds = validOpts
          .filter((o) => (mode === "censure" ? !o.isStatementTrue : o.isStatementTrue))
          .map((o) => o.id);

        // Cohérence stricte E1/E2 : entre 1 et 3 cibles valides, jamais de clé fabriquée
        if (targetIds.length >= 1 && targetIds.length <= 3) {
          const mcqQuestion =
            cleanStr(rawMcq.question, 500) ||
            (mode === "censure"
              ? `Parmi les propositions suivantes concernant « ${cleanStr(raw.courseSection, 80) || prompt} », cochez la ou les proposition(s) fausse(s) :`
              : prompt);

          mcq = {
            mode,
            question: mcqQuestion,
            options: validOpts,
            targetIds,
          };
        }
      }
    }

    const rawDeepPre = (raw.deepDive && typeof raw.deepDive === "object"
      ? raw.deepDive
      : {}) as Record<string, unknown>;

    // E2 : ne jamais fabriquer artificiellement un Vrai/Faux si le LLM l'a omis
    let trueFalse: ValidatedSmartCard["trueFalse"] = null;
    if (wantsTrueFalse && raw.trueFalse && typeof raw.trueFalse === "object") {
      const rawTf = raw.trueFalse as Record<string, unknown>;
      const tfStatement = cleanStr(rawTf.statement, 500);
      if (tfStatement.length >= 12 && !isPlaceholder(tfStatement)) {
        trueFalse = { statement: tfStatement, isTrue: Boolean(rawTf.isTrue) };
      }
    }

    let cloze: ValidatedSmartCard["cloze"] = null;
    let clozePlayable = false;
    if (wantsCloze) {
      const rawCloze = (raw.cloze && typeof raw.cloze === "object"
        ? raw.cloze
        : {}) as Record<string, unknown>;
      let missingTerm = cleanStr(rawCloze.missingTerm, 120);
      let sentenceBefore = cleanStr(rawCloze.sentenceBefore, 400);
      let sentenceMiddle = cleanStr(rawCloze.sentenceMiddle ?? rawCloze.sentenceAfter, 400);

      // Réparation non destructive uniquement si cloze est demandé
      if (
        wantsCloze &&
        (isPlaceholder(missingTerm) || sentenceBefore.length + sentenceMiddle.length < 10)
      ) {
        const candidateTerm =
          (!isPlaceholder(missingTerm) ? missingTerm : "") ||
          keywordsPre.find((k) => k.length >= 3 && answer.toLowerCase().includes(k.toLowerCase())) ||
          keywordsPre[0] ||
          "";
        if (candidateTerm && !isPlaceholder(candidateTerm)) {
          const lowerAns = answer.toLowerCase();
          const pos = lowerAns.indexOf(candidateTerm.toLowerCase());
          if (pos !== -1) {
            missingTerm = answer.slice(pos, pos + candidateTerm.length);
            sentenceBefore = answer.slice(0, pos).trim();
            sentenceMiddle = answer.slice(pos + candidateTerm.length).trim();
          } else {
            missingTerm = candidateTerm;
            sentenceBefore = `${prompt.replace(/\?\s*$/, "")} repose notamment sur :`;
            sentenceMiddle = ".";
          }
        }
      }

      const hasValidCloze =
        !isPlaceholder(missingTerm) && sentenceBefore.length + sentenceMiddle.length >= 10;

      if (hasValidCloze) {
        const rawSecondTerm = cleanStr(rawCloze.secondMissingTerm, 120);
        const secondMissingTerm =
          rawSecondTerm &&
          !isPlaceholder(rawSecondTerm) &&
          rawSecondTerm.toLowerCase() !== missingTerm.toLowerCase()
            ? rawSecondTerm
            : null;
        const sentenceAfter = secondMissingTerm ? cleanStr(rawCloze.sentenceAfter, 400) : "";

        const distractors = cleanStringList(rawCloze.distractors, 4, 120).filter(
          (d) =>
            d.toLowerCase() !== missingTerm.toLowerCase() &&
            (!secondMissingTerm || d.toLowerCase() !== secondMissingTerm.toLowerCase())
        );
        if (distractors.length < 2) {
          for (const candidate of batchRealTerms) {
            if (distractors.length >= 3) break;
            const low = candidate.toLowerCase();
            if (
              low === missingTerm.toLowerCase() ||
              (secondMissingTerm && low === secondMissingTerm.toLowerCase()) ||
              distractors.some((d) => d.toLowerCase() === low)
            ) {
              continue;
            }
            distractors.push(candidate);
          }
        }

        clozePlayable = distractors.length >= 2;
        cloze = {
          sentenceBefore,
          missingTerm,
          acceptedAliases: cleanStringList(rawCloze.acceptedAliases, 4, 120),
          sentenceMiddle,
          secondMissingTerm,
          secondAcceptedAliases: secondMissingTerm
            ? cleanStringList(rawCloze.secondAcceptedAliases, 4, 120)
            : [],
          sentenceAfter,
          distractors: distractors.slice(0, 3),
        };
      }
    }

    let categorize: ValidatedSmartCard["categorize"] = null;
    if (wantsCategorize && raw.categorize && typeof raw.categorize === "object") {
      const rc = raw.categorize as Record<string, unknown>;
      const catA = cleanStr(rc.categoryA, 140);
      const catB = cleanStr(rc.categoryB, 140);
      const rawItems = Array.isArray(rc.items) ? rc.items : [];
      const cleanItems = rawItems
        .slice(0, 4)
        .map((it, i) => {
          const item = (it && typeof it === "object" ? it : {}) as Record<string, unknown>;
          const label = cleanStr(item.label ?? item.text, 180);
          if (isPlaceholder(label) || label.length < 3) return null;
          const target: "A" | "B" = item.target === "B" ? "B" : "A";
          return { id: String(i + 1), label, target };
        })
        .filter((x): x is { id: string; label: string; target: "A" | "B" } => x !== null);

      const hasA = cleanItems.some((i) => i.target === "A");
      const hasB = cleanItems.some((i) => i.target === "B");
      if (
        !isPlaceholder(catA) &&
        !isPlaceholder(catB) &&
        catA.toLowerCase() !== catB.toLowerCase() &&
        cleanItems.length === 4 &&
        hasA &&
        hasB
      ) {
        categorize = {
          instruction:
            cleanStr(rc.instruction, 240) ||
            "Classez chaque élément dans la catégorie correspondante.",
          categoryA: catA,
          categoryB: catB,
          items: cleanItems,
        };
      }
    }

    let matching: ValidatedSmartCard["matching"] = null;
    if (wantsMatching && raw.matching && typeof raw.matching === "object") {
      const rm = raw.matching as Record<string, unknown>;
      const rawPairs = Array.isArray(rm.pairs) ? rm.pairs : [];
      const seenLeft = new Set<string>();
      const seenRight = new Set<string>();
      const cleanPairs = rawPairs
        .slice(0, 4)
        .map((p, i) => {
          const pair = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
          const left = cleanStr(pair.left, 160);
          const right = cleanStr(pair.right, 220);
          if (isPlaceholder(left) || isPlaceholder(right)) return null;
          if (seenLeft.has(left.toLowerCase()) || seenRight.has(right.toLowerCase())) return null;
          seenLeft.add(left.toLowerCase());
          seenRight.add(right.toLowerCase());
          return { id: `p-${idx + 1}-${i + 1}`, left, right };
        })
        .filter((x): x is { id: string; left: string; right: string } => x !== null);

      if (cleanPairs.length >= 3) {
        matching = {
          instruction:
            cleanStr(rm.instruction, 240) ||
            "Associez chaque notion à sa correspondance exacte.",
          pairs: cleanPairs,
        };
      }
    }

    const keywords = keywordsPre;
    const rawCriteria = Array.isArray(raw.openCriteria) ? raw.openCriteria : [];
    let openCriteria = rawCriteria
      .slice(0, 4)
      .map((c, i) => {
        const crit = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
        const label = cleanStr(crit.label, 200);
        const kws = cleanStringList(crit.keywords, 4, 60);
        if (label.length < 5) return null;
        return {
          id: `crit-${i + 1}`,
          label,
          keywords: kws.length > 0 ? kws : [label.split(" ").slice(0, 3).join(" ")],
        };
      })
      .filter((x): x is { id: string; label: string; keywords: string[] } => x !== null);

    if (openCriteria.length === 0 && keywords.length > 0) {
      openCriteria = keywords.slice(0, 3).map((kw, i) => ({
        id: `crit-${i + 1}`,
        label: `Mentionner la notion clé : ${kw}`,
        keywords: [kw],
      }));
    }

    const deepDive = {
      expectedSummary: cleanStr(rawDeepPre.expectedSummary, 500) || answer.slice(0, 260),
      coreExplanation: cleanStr(rawDeepPre.coreExplanation, 900) || answer,
      distinctionOrCounterExample: cleanStr(rawDeepPre.distinctionOrCounterExample, 600),
      commonPitfall: cleanStr(rawDeepPre.commonPitfall, 500),
      causalChainProTip: cleanStr(rawDeepPre.causalChainProTip, 400),
    };

    const rawShortWhy =
      cleanStr(raw.shortWhyWrong, 240) ||
      deepDive.commonPitfall ||
      deepDive.expectedSummary;
    const shortWhyWrong = clampSentence(rawShortWhy, 140);

    const rawVars = (raw.variants && typeof raw.variants === "object"
      ? raw.variants
      : {}) as Record<string, unknown>;
    const variants = {
      level1Prompt: cleanStr(rawVars.level1Prompt, 500) || prompt,
      level2Prompt: cleanStr(rawVars.level2Prompt, 500) || prompt,
      level3Prompt: cleanStr(rawVars.level3Prompt, 500) || prompt,
    };

    const availableModalities = [
      ...(mcq ? ["multiple_choice"] : []),
      ...(clozePlayable ? ["word_bank", "fill_blank"] : cloze ? ["fill_blank"] : []),
      ...(trueFalse ? ["true_false"] : []),
      "open_question",
      "read_understand",
      ...(categorize ? ["categorize"] : []),
      ...(matching ? ["matching"] : []),
    ];

    // E2 : si l'étudiant a demandé des modalités précises, exige au moins 1 modalité valide parmi elles
    if (
      requestedSet.size > 0 &&
      !availableModalities.some((m) => requestedSet.has(m))
    ) {
      rejectedStats.noRequestedModality++;
      continue;
    }

    const diffNum = Number(raw.difficulty);
    const difficulty: 1 | 2 | 3 = diffNum === 1 ? 1 : diffNum === 3 ? 3 : 2;

    const rawRef =
      raw.sourceRef && typeof raw.sourceRef === "object"
        ? (raw.sourceRef as Record<string, unknown>)
        : null;
    const refPage =
      rawRef && Number.isFinite(Number(rawRef.page)) && Number(rawRef.page) >= 1
        ? Math.floor(Number(rawRef.page))
        : null;
    const refQuote = rawRef ? cleanStr(rawRef.quote, 220) : "";
    const sourceRef =
      refPage !== null && refQuote.length >= 6 ? { page: refPage, quote: refQuote } : null;

    const validUnitSet = new Set(targetUnitIds);
    const candidateUnitIds = Array.isArray(raw.sourceUnitIds)
      ? raw.sourceUnitIds.map((u) => cleanStr(u, 64)).filter(Boolean)
      : typeof raw.sourceUnitId === "string" && raw.sourceUnitId.trim()
      ? [cleanStr(raw.sourceUnitId, 64)]
      : [];
    const sourceUnitIds = Array.from(
      new Set(
        candidateUnitIds.filter(
          (id) => validUnitSet.size === 0 || validUnitSet.has(id)
        )
      )
    );

    const fallbackTerm = cloze?.missingTerm || keywords[0] || "";

    cards.push({
      id: `sc-${cards.length + 1}`,
      position: cards.length,
      subjectTag:
        cleanStr(raw.subjectTag, 60).toUpperCase().replace(/\s+/g, "_") || detectedSubject,
      courseSection: cleanStr(raw.courseSection, 140) || `Section ${cards.length + 1}`,
      objectiveTitle: cleanStr(raw.objectiveTitle, 200),
      difficulty,
      prompt,
      answer,
      shortWhyWrong,
      hint:
        cleanStr(raw.hint, 240) ||
        (fallbackTerm
          ? `Pensez au mécanisme clé lié à « ${fallbackTerm.slice(0, 2)}… ».`
          : "Relisez le mécanisme central de cette partie du cours."),
      keywords: keywords.length > 0 ? keywords : fallbackTerm ? [fallbackTerm] : [],
      variants,
      mcq,
      trueFalse,
      cloze,
      categorize,
      matching,
      openCriteria,
      deepDive,
      ...(sourceRef ? { sourceRef } : {}),
      ...(sourceUnitIds.length > 0 ? { sourceUnitIds } : {}),
      availableModalities,
    });
  }

  return { detectedSubject, cards, rejectedStats };
}
