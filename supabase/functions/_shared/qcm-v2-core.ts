// supabase/functions/_shared/qcm-v2-core.ts
// ============================================================================
// DAWJANG QCM ENGINE v2 UNIVERSAL — NOYAU MÉTIER AGNOSTIQUE (ZÉRO FRONT-END)
// - 2 modes stricts : "entrainement" | "concours" (purge totale du mode 45/60)
// - Découpage sémantique universel + indexation slides/pages (prêt sidebar cours)
// - Couche Puces Atomiques RemNote (6 rôles docimologiques spécialisés)
// - Verrou Anti-Facilité déterministe + Validateur Zéro-Corruption
// - Boucle infinie +5 / +10 par escalade d'angles & non-répétition perpétuelle
// ============================================================================

export type QcmModeV2 = "entrainement" | "concours";

export type OptionLetterV2 = "A" | "B" | "C" | "D" | "E";

export type QuestionArchetypeV2 =
  | "election"
  | "censure"
  | "complement_multiple"
  | "groupage"
  | "jumelage"
  | "association"
  | "cas_applique"; // Universel (clinique en santé, cas pratique en droit, problème en STEM, etc.)

export type AtomRole =
  | "definition_seuil"
  | "mecanisme_causal"
  | "differentiel_comparaison"
  | "exception_piege"
  | "procedure_decision"
  | "classification_association";

export type CognitiveAngle =
  | "seuil_borne"
  | "causalite_mecanisme"
  | "differentiel_piege"
  | "exception_limite"
  | "application_situation"
  | "synthese_croisee";

export type DomainAdapterId =
  | "universal"
  | "health_sciences"
  | "law_governance"
  | "stem_quantitative"
  | "economics_management"
  | "humanities_social";

export interface DomainProfile {
  adapterId: DomainAdapterId;
  disciplineLabel: string;
  caseScenarioLabel: string;
  evaluatorPersona: string;
  numericUnitHints: string[];
}

export interface CourseDocumentUnit {
  unitIndex: number; // 1-based (Slide 1, Page 1, Section 1)
  kind: "slide" | "page" | "section";
  label: string;
  heading?: string;
  text: string;
  wordCount: number;
}

export interface CourseSegmentV2 {
  segmentId: string; // Hash stable dérivé du cours + contenu du segment
  index: number; // 0-based
  title: string;
  thematicSummary: string;
  content: string;
  contentHash: string;
  wordCount: number;
  sourceRange: {
    kind: "slide" | "page" | "section";
    startUnit: number;
    endUnit: number;
  };
  recommendedInitialCount: 5 | 7 | 10;
  atoms?: KnowledgeAtom[];
}

export interface KnowledgeAtom {
  atomId: string; // ex: "seg2_a04"
  segmentId: string;
  role: AtomRole;
  concept: string; // 2 à 7 mots précis
  coreFact: string; // Fait atomique autonome et vérifiable
  criticalDetail?: string; // Seuil, condition, exception, borne exacte
  confusableWith?: string[]; // Notions proches du même cours (pour distracteurs endogènes)
  unitIndex?: number; // Slide / Page source exacte pour la future sidebar
  verbatimQuote: string; // Citation exacte <= 180 car.
}

export interface LedgerEntryV2 {
  fingerprint: string;
  segmentId: string;
  atomIds: string[];
  archetype: QuestionArchetypeV2;
  cognitiveAngle: CognitiveAngle;
  signatureText: string;
}

export interface RigorCheckResult {
  passed: boolean;
  score: number; // 0..100
  blockingReasons: string[];
  warnings: string[];
}

export interface NormalizedQuestionV2 {
  id: string;
  archetype: QuestionArchetypeV2;
  mode: QcmModeV2;
  segmentId?: string;
  atomIds: string[];
  cognitiveAngle: CognitiveAngle;
  stem: string;
  conceptTag: string;
  options: Array<{
    letter: OptionLetterV2;
    text: string;
    isCorrect: boolean;
    rationale: string;
  }>;
  correctLetters: OptionLetterV2[];
  groupageStatements?: Array<{ num: number; text: string; isTrue: boolean }> | null;
  jumelageData?: {
    statementOne: string;
    connector: "PARCE QUE" | "D’OÙ" | "ALORS QUE";
    statementTwo: string;
    stmt1True?: boolean;
    stmt2True?: boolean;
    causalLink?: boolean;
  } | null;
  matchingColumns?: {
    leftColumnTitle: string;
    rightColumnTitle: string;
    leftItems: Array<{ id: string; text: string }>;
    rightItems: Array<{ id: string; text: string }>;
  } | null;
  appliedCase?: {
    caseId: string;
    caseTitle: string;
    mode: "isole" | "progressif";
    stepIndex: number;
    totalSteps: number;
    stepLabel: string;
    initialVignette?: string;
    progressiveReveal?: string;
  } | null;
  globalExplanation: string;
  pedagogicalHint?: string | null;
  pivotClues?: string[];
  criticalErrorFlag?: boolean;
  sourceAnchor: {
    segmentId?: string;
    unitIndex?: number;
    unitLabel?: string;
    exactQuote: string;
  } | null;
  sourceRef?: {
    page: number;
    quote: string;
    label?: string;
  } | null;
  rigorScore: number;
  fingerprint: string;
}

export const LETTERS_V2: readonly OptionLetterV2[] = ["A", "B", "C", "D", "E"] as const;

// ============================================================================
// 1. HASH DÉTERMINISTE & NORMALISATION TEXTE
// ============================================================================

export function fnv1aHash(input: string, prefix = "h"): string {
  const norm = (input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  let h = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${prefix}_${(h >>> 0).toString(36)}`;
}

const STOPWORDS_FR = new Set([
  "le", "la", "les", "un", "une", "des", "du", "de", "au", "aux", "et", "ou", "en", "dans",
  "sur", "sous", "par", "pour", "avec", "sans", "que", "qui", "quoi", "dont", "est", "sont",
  "etre", "avoir", "fait", "plus", "moins", "tres", "tout", "tous", "toute", "toutes", "cet",
  "cette", "ces", "son", "ses", "leur", "leurs", "entre", "vers", "chez", "comme", "donc",
  "mais", "car", "ainsi", "alors", "selon", "parmi", "suivantes", "suivants", "propositions",
  "proposition", "affirmation", "affirmations", "concernant", "propos", "indiquez", "quelle",
  "quelles", "quel", "quels", "exacte", "exactes", "fausse", "fausses", "vraie", "vraies",
  "reponse", "reponses", "question", "cours", "partie", "chapitre", "sauf",
]);

export function extractSignificantTokens(text: string): string[] {
  return (text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS_FR.has(w));
}

export function computeNgramCosineSimilarity(textA: string, textB: string): number {
  const tokA = extractSignificantTokens(textA);
  const tokB = extractSignificantTokens(textB);
  if (tokA.length === 0 || tokB.length === 0) return 0;

  const feats = (toks: string[]) => {
    const map = new Map<string, number>();
    for (let i = 0; i < toks.length; i++) {
      map.set(toks[i], (map.get(toks[i]) || 0) + 1);
      if (i + 1 < toks.length) {
        const bi = `${toks[i]}_${toks[i + 1]}`;
        map.set(bi, (map.get(bi) || 0) + 1.35);
      }
    }
    return map;
  };

  const fA = feats(tokA);
  const fB = feats(tokB);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of fA.entries()) {
    normA += v * v;
    const vb = fB.get(k);
    if (vb) dot += v * vb;
  }
  for (const v of fB.values()) normB += v * v;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// ============================================================================
// 2. ADAPTATEUR DISCIPLINAIRE DYNAMIQUE (UNIVERSEL PAR DÉFAUT — ZÉRO BLACKOUT)
// ============================================================================

export function detectDomainProfile(courseTitle: string, courseContent: string): DomainProfile {
  const sample = `${courseTitle} ${(courseContent || "").slice(0, 8000)}`.toLowerCase();

  const scores: Record<Exclude<DomainAdapterId, "universal">, number> = {
    health_sciences: (
      sample.match(
        /\b(s[ée]miologie|physiopathologie|diagnostic|posologie|h[ée]mogramme|sympt[ôo]me|patient|clinique|th[ée]rapeutique|contre[-\s]indication|anatomie|histologie|pharmacocin[ée]tique|[ée]pid[ée]miologie|biopsie|pronostic|maladie|syndrome)\b/g
      ) || []
    ).length,
    law_governance: (
      sample.match(
        /\b(jurisprudence|article\s+\d+|code\s+(?:civil|p[ée]nal|commerce)|contrat|responsabilit[ée]\s+(?:civile|p[ée]nale)|d[ée]cret|constitution|juridiction|cassation|obligation|l[ée]gislat|contentieux|nullit[ée]|proc[ée]dure|droit\s+(?:public|priv[ée]|administratif))\b/g
      ) || []
    ).length,
    stem_quantitative: (
      sample.match(
        /\b(th[ée]or[èe]me|d[ée]monstration|algorithme|complexit[ée]|matrice|d[ée]riv[ée]e|int[ée]grale|[ée]quation|thermodynamique|[ée]lectromagn[ée]tisme|mol[ée]cule|r[ée]action\s+chimique|quantique|syst[èe]me\s+lin[ée]aire|compilateur|base\s+de\s+donn[ée]es|protocole\s+tcp)\b/g
      ) || []
    ).length,
    economics_management: (
      sample.match(
        /\b(macro[ée]conomie|micro[ée]conomie|inflation|pib|[ée]lasticit[ée]|bilan\s+comptable|tr[ée]sorerie|amortissement|march[ée]\s+financier|taux\s+d['’]int[ée]r[êe]t|politique\s+mon[ée]taire|concurrence|marketing|supply\s+chain|rentabilit[ée])\b/g
      ) || []
    ).length,
    humanities_social: (
      sample.match(
        /\b(historiographie|r[ée]volution|si[èe]cle|trait[ée]\s+de|philosophie|[ée]pist[ée]mologie|sociologie|anthropologie|g[ée]opolitique|litt[ée]rature|esth[ée]tique|dialectique|id[ée]ologie|d[ée]mographie)\b/g
      ) || []
    ).length,
  };

  let bestAdapter: DomainAdapterId = "universal";
  let bestScore = 0;
  for (const [key, sc] of Object.entries(scores) as Array<[Exclude<DomainAdapterId, "universal">, number]>) {
    if (sc >= 4 && sc > bestScore) {
      bestScore = sc;
      bestAdapter = key;
    }
  }

  const profiles: Record<DomainAdapterId, DomainProfile> = {
    universal: {
      adapterId: "universal",
      disciplineLabel: "Cours universitaire",
      caseScenarioLabel: "Mise en situation appliquée",
      evaluatorPersona:
        "Professeur d'université membre de jury d'examen sélectif, spécialiste de l'évaluation docimologique rigoureuse.",
      numericUnitHints: ["%", "ans", "jours", "heures"],
    },
    health_sciences: {
      adapterId: "health_sciences",
      disciplineLabel: "Sciences de la santé",
      caseScenarioLabel: "Cas clinique / clinico-biologique",
      evaluatorPersona:
        "Professeur agrégé des sciences de la santé, membre de jury d'examen universitaire et de concours d'internat.",
      numericUnitHints: ["%", "mg", "g/dl", "g/l", "mmol", "µmol", "mm3", "fl", "pg", "ui", "mmhg"],
    },
    law_governance: {
      adapterId: "law_governance",
      disciplineLabel: "Droit & Sciences politiques",
      caseScenarioLabel: "Cas pratique juridique",
      evaluatorPersona:
        "Professeur agrégé des facultés de droit, concepteur d'épreuves sélectives à haute précision normative.",
      numericUnitHints: ["jours", "mois", "ans", "article", "alinéa", "%"],
    },
    stem_quantitative: {
      adapterId: "stem_quantitative",
      disciplineLabel: "Sciences & Ingénierie",
      caseScenarioLabel: "Problème appliqué / étude de système",
      evaluatorPersona:
        "Professeur de sciences et d'ingénierie, concepteur de concours exigeant la maîtrise des modèles, hypothèses et cas limites.",
      numericUnitHints: ["%", "hz", "khz", "mhz", "v", "a", "w", "j", "k", "mol", "m/s", "o(n)"],
    },
    economics_management: {
      adapterId: "economics_management",
      disciplineLabel: "Économie & Gestion",
      caseScenarioLabel: "Étude de cas économique / financière",
      evaluatorPersona:
        "Professeur d'économie et de gestion, concepteur d'épreuves d'analyse rigoureuse sur mécanismes, ratios et arbitrages.",
      numericUnitHints: ["%", "€", "$", "fcfa", "pib", "trimestres", "ans"],
    },
    humanities_social: {
      adapterId: "humanities_social",
      disciplineLabel: "Lettres & Sciences humaines",
      caseScenarioLabel: "Étude de corpus / situation problématisée",
      evaluatorPersona:
        "Professeur d'université en sciences humaines, exigeant la distinction conceptuelle exacte, la chronologie et les auteurs.",
      numericUnitHints: ["siècle", "ans", "%"],
    },
  };

  return profiles[bestAdapter];
}

// ============================================================================
// 3. PARSEUR D'UNITÉS (SLIDES / PAGES / SECTIONS) & SEGMENTEUR UNIVERSEL
// ============================================================================

const NON_EVALUABLE_HEADING_RE =
  /^(?:plan(?:\s+du\s+cours)?|sommaire|table\s+des\s+mati[èe]res|objectifs?(?:\s+p[ée]dagogiques?)?|en\s+conclusion|conclusion(?:s)?(?:\s+g[ée]n[ée]rale)?|bibliographie|r[ée]f[ée]rences?|webographie|remerciements?|merci(?:\s+de\s+votre\s+attention)?|fin\s+du\s+cours|page\s+de\s+garde)\b/i;

const SLIDE_OR_PAGE_MARKER_RE =
  /^(?:[-=]{2,}\s*)?\[?(?:diapositive|diapo|slide|page|feuille|f\.?)\s*(?:n[°o]?\s*)?(\d{1,4})(?:\s*\/\s*\d{1,4})?\]?\s*(?:[-=:—]\s*(.*))?$/i;

/**
 * Découpe le texte brut extrait en unités indexées (slides PowerPoint, pages PDF ou sections).
 * Ces unités servent à la fois au découpage réfléchi ET à la future sidebar synchronisée.
 */
export function parseDocumentIntoUnits(rawContent: string): CourseDocumentUnit[] {
  const normalized = (rawContent || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized.split("\n");
  let slideHits = 0;
  let pageHits = 0;
  for (const line of lines) {
    const m = line.trim().match(SLIDE_OR_PAGE_MARKER_RE);
    if (m) {
      if (/diapo|slide/i.test(line)) slideHits++;
      else pageHits++;
    }
  }

  // Cas 1 : Marqueurs explicites de diapositives ou de pages présents dans le texte extrait
  if (slideHits >= 2 || pageHits >= 2) {
    const kind: "slide" | "page" = slideHits >= pageHits ? "slide" : "page";
    const units: CourseDocumentUnit[] = [];
    let currentIndex = 1;
    let currentHeading = "";
    let buffer: string[] = [];

    const flush = () => {
      const txt = buffer.join("\n").trim();
      if (txt.length >= 15 || currentHeading.length >= 3) {
        const firstNonEmpty =
          currentHeading ||
          txt
            .split("\n")
            .map((l) => l.trim())
            .find((l) => l.length >= 3 && l.length <= 90) ||
          "";
        units.push({
          unitIndex: currentIndex,
          kind,
          label: `${kind === "slide" ? "Diapositive" : "Page"} ${currentIndex}`,
          heading: firstNonEmpty.replace(/^#{1,4}\s+/, "").trim() || undefined,
          text: txt,
          wordCount: Math.max(1, txt.split(/\s+/).filter(Boolean).length),
        });
      }
      buffer = [];
    };

    for (const rawLine of lines) {
      const m = rawLine.trim().match(SLIDE_OR_PAGE_MARKER_RE);
      if (m) {
        if (buffer.length > 0 || units.length > 0) flush();
        currentIndex = Number(m[1]) || units.length + 1;
        currentHeading = (m[2] || "").replace(/[-=]+\s*$/, "").trim();
      } else {
        buffer.push(rawLine);
      }
    }
    flush();
    if (units.length >= 2) return units;
  }

  // Cas 2 : Découpage par vraies ruptures structurelles (titres Markdown, numérotation hiérarchique universelle)
  const units: CourseDocumentUnit[] = [];
  let currentHeading = "Introduction & Fondamentaux";
  let buffer: string[] = [];

  const isUniversalStructuralHeading = (line: string, prevBlank: boolean): boolean => {
    const t = line.trim();
    if (!t || t.length < 3 || t.length > 105) return false;
    if (/[.!?]$/.test(t) && !/^(?:[IVX]{1,4}|[0-9]{1,2})\.\s+/.test(t)) return false;
    // Titres Markdown (#, ##, ###)
    if (/^#{1,3}\s+\S/.test(t)) return true;
    // Mots-clés structurels universels (Chapitre, Partie, Section, Titre, Module, Axe, Point)
    if (/^(?:chapitre|partie|section|module|titre|axe|th[èe]me)\s+[0-9IVX]+(?:[\s:.\-—]|$)/i.test(t)) {
      return true;
    }
    // Chiffres romains MAJUSCULES (I., II., III., IV., V., VI...)
    if (/^(?:I{1,3}|IV|V|VI{1,3}|IX|X|XI|XII)\s*[.)\-—]\s+[A-ZÀ-Ÿ0-9]/.test(t)) return true;
    // Numérotation décimale hiérarchique (1., 2., 1.1., II.1) précédée d'une ligne vide et suivie d'un intitulé nominal court
    if (
      prevBlank &&
      /^(?:[1-9][0-9]?(?:\.[1-9])?)\s*[.)\-—]\s+[A-ZÀ-Ÿ]/.test(t) &&
      t.length <= 80 &&
      !/,\s+/.test(t)
    ) {
      return true;
    }
    // Ligne entièrement en MAJUSCULES courte (vrai titre de section, pas une phrase ni un acronyme isolé)
    if (
      prevBlank &&
      t.length >= 6 &&
      t.length <= 68 &&
      /[A-ZÀ-Ÿ]{4}/.test(t) &&
      t === t.toUpperCase() &&
      !/[a-zà-ÿ]/.test(t) &&
      t.split(/\s+/).length >= 1 &&
      t.split(/\s+/).length <= 9
    ) {
      return true;
    }
    return false;
  };

  const flushSection = () => {
    const txt = buffer.join("\n").trim();
    if (txt.length >= 25) {
      const idx = units.length + 1;
      units.push({
        unitIndex: idx,
        kind: "section",
        label: `Section ${idx}`,
        heading: currentHeading,
        text: txt,
        wordCount: Math.max(1, txt.split(/\s+/).filter(Boolean).length),
      });
    }
    buffer = [];
  };

  let prevBlank = true;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      buffer.push("");
      prevBlank = true;
      continue;
    }
    if (isUniversalStructuralHeading(trimmed, prevBlank)) {
      flushSection();
      currentHeading = trimmed
        .replace(/^#{1,3}\s+/, "")
        .replace(/^(?:chapitre|partie|section|module|titre|axe)\s+[0-9IVX]+[\s:.\-—]*/i, "")
        .replace(/^(?:I{1,3}|IV|V|VI{1,3}|IX|X|[1-9][0-9]?(?:\.[1-9])?)\s*[.)\-—]+\s+/, "")
        .replace(/[:\s]+$/, "")
        .trim();
    } else {
      buffer.push(rawLine);
    }
    prevBlank = false;
  }
  flushSection();

  // Fallback si texte totalement plat (aucun titre) : découpage par paragraphes cohérents en sections ~250 mots
  if (units.length <= 1) {
    const paragraphs = normalized
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 30);
    if (paragraphs.length >= 4) {
      const flatUnits: CourseDocumentUnit[] = [];
      let acc: string[] = [];
      let accWords = 0;
      for (const p of paragraphs) {
        const w = p.split(/\s+/).filter(Boolean).length;
        acc.push(p);
        accWords += w;
        if (accWords >= 220) {
          const idx = flatUnits.length + 1;
          const body = acc.join("\n\n");
          flatUnits.push({
            unitIndex: idx,
            kind: "section",
            label: `Section ${idx}`,
            text: body,
            wordCount: accWords,
          });
          acc = [];
          accWords = 0;
        }
      }
      if (acc.length > 0) {
        const idx = flatUnits.length + 1;
        flatUnits.push({
          unitIndex: idx,
          kind: "section",
          label: `Section ${idx}`,
          text: acc.join("\n\n"),
          wordCount: Math.max(1, accWords),
        });
      }
      if (flatUnits.length >= 2) return flatUnits;
    }
  }

  return units.length > 0
    ? units
    : [
        {
          unitIndex: 1,
          kind: "section",
          label: "Section 1",
          heading: "Support complet",
          text: normalized,
          wordCount: Math.max(1, normalized.split(/\s+/).filter(Boolean).length),
        },
      ];
}

function cleanUniqueSegmentTitle(titles: string[], fallbackIndex: number): string {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const raw of titles) {
    const clean = (raw || "")
      .replace(/^#{1,4}\s+/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (clean.length < 3) continue;
    const key = clean
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    if (!key || seen.has(key) || NON_EVALUABLE_HEADING_RE.test(clean)) continue;
    seen.add(key);
    kept.push(clean.charAt(0).toUpperCase() + clean.slice(1));
  }
  if (kept.length === 0) return `Partie ${fallbackIndex + 1}`;
  const joined = kept.slice(0, 2).join(" · ");
  return joined.length > 76 ? `${joined.slice(0, 73).trim()}…` : joined;
}

/**
 * Découpage déterministe ÉQUILIBRÉ (0 crédit IA) utilisé en fallback ou sur cours courts.
 * Produit 3 à 7 parties équilibrées en volume de mots (ou 1 à 2 si cours très court),
 * en excluant les pages de garde, plans, conclusions rhétoriques et bibliographies.
 */
export function buildBalancedSegmentsDeterministic(
  courseTitle: string,
  units: CourseDocumentUnit[]
): CourseSegmentV2[] {
  const evaluable = units.filter((u) => {
    if (u.wordCount < 12) return false;
    if (units.length > 2 && u.heading && NON_EVALUABLE_HEADING_RE.test(u.heading) && u.wordCount < 220) {
      return false;
    }
    return true;
  });

  const activeUnits = evaluable.length > 0 ? evaluable : units;
  if (activeUnits.length === 0) return [];

  const totalWords = activeUnits.reduce((acc, u) => acc + u.wordCount, 0);
  const desiredCount =
    totalWords < 450
      ? 1
      : totalWords < 1100
      ? Math.min(2, activeUnits.length)
      : totalWords < 2200
      ? Math.min(3, activeUnits.length)
      : totalWords < 4200
      ? Math.min(4, activeUnits.length)
      : totalWords < 7500
      ? Math.min(5, activeUnits.length)
      : Math.min(6, activeUnits.length);

  // Partition contiguë optimale minimisant l'écart de taille entre parties (programmation dynamique simple)
  const targetWordsPerSeg = totalWords / Math.max(1, desiredCount);
  const groups: CourseDocumentUnit[][] = [];
  let current: CourseDocumentUnit[] = [];
  let currentWords = 0;

  for (let i = 0; i < activeUnits.length; i++) {
    const u = activeUnits[i];
    const remainingUnits = activeUnits.length - i;
    const remainingSlots = desiredCount - groups.length;

    const shouldBreak =
      current.length > 0 &&
      groups.length < desiredCount - 1 &&
      (remainingUnits <= remainingSlots ||
        (currentWords >= targetWordsPerSeg * 0.78 &&
          Math.abs(currentWords + u.wordCount - targetWordsPerSeg) >
            Math.abs(currentWords - targetWordsPerSeg)));

    if (shouldBreak) {
      groups.push(current);
      current = [u];
      currentWords = u.wordCount;
    } else {
      current.push(u);
      currentWords += u.wordCount;
    }
  }
  if (current.length > 0) groups.push(current);

  const courseKey = fnv1aHash(courseTitle, "crs");
  return groups.map((grp, idx) => {
    const startUnit = grp[0].unitIndex;
    const endUnit = grp[grp.length - 1].unitIndex;
    const kind = grp[0].kind;
    const content = grp
      .map((u) => (u.heading ? `[${u.label} — ${u.heading}]\n${u.text}` : `[${u.label}]\n${u.text}`))
      .join("\n\n");
    const wordCount = grp.reduce((acc, u) => acc + u.wordCount, 0);
    const contentHash = fnv1aHash(content, "seg");
    const title = cleanUniqueSegmentTitle(
      grp.map((u) => u.heading || ""),
      idx
    );
    const recommendedInitialCount: 5 | 7 | 10 =
      wordCount < 350 ? 5 : wordCount < 750 ? 7 : 10;

    return {
      segmentId: `${courseKey}_p${idx + 1}_${contentHash.slice(-6)}`,
      index: idx,
      title,
      thematicSummary: `${grp.length} ${kind === "slide" ? "diapositives" : kind === "page" ? "pages" : "sections"} (${wordCount} mots)`,
      content,
      contentHash,
      wordCount,
      sourceRange: { kind, startUnit, endUnit },
      recommendedInitialCount,
    };
  });
}

/**
 * Prompt compact (1 seule passe IA légère à l'ingestion) pour obtenir un découpage
 * sémantique RÉFLÉCHI et ÉQUILIBRÉ (ex: Définitions & Intérêt / Physiologie & Mécanismes /
 * Analyse & Sémiologie / Applications & Prise en charge — ou l'équivalent exact de la discipline).
 * L'IA ne réécrit PAS le cours : elle retourne uniquement les plages [startUnit..endUnit] !
 */
export function buildSemanticSegmentationPrompt(params: {
  courseTitle: string;
  units: CourseDocumentUnit[];
  domain: DomainProfile;
}): { systemPrompt: string; userPrompt: string } {
  const { courseTitle, units, domain } = params;
  const totalWords = units.reduce((acc, u) => acc + u.wordCount, 0);
  const minSegs = totalWords < 700 ? 1 : totalWords < 1600 ? 2 : 3;
  const maxSegs = totalWords < 1600 ? 3 : totalWords < 5000 ? 5 : 7;

  // On n'envoie qu'un sommaire ultra-compact des unités (économise 85 % de tokens !)
  const catalog = units
    .map((u) => {
      const preview = u.text.replace(/\s+/g, " ").slice(0, 180);
      return `U${u.unitIndex} (${u.wordCount}m) | Titre: ${u.heading || "—"} | Aperçu: ${preview}`;
    })
    .join("\n");

  const systemPrompt = `Tu es un ingénieur pédagogique universitaire (${domain.disciplineLabel}).
Ta mission : regrouper les unités contiguës d'un cours en parties thématiques RÉFLÉCHIES, COHÉRENTES et ÉQUILIBRÉES en volume.
RÈGLES STRICTES :
1. Produis entre ${minSegs} et ${maxSegs} parties contiguës couvrant TOUT le contenu évaluable (sans chevauchement).
2. Exclue uniquement les unités purement administratives (page de garde, sommaire, bibliographie, remerciements, conclusion sans nouvelle notion).
3. Regroupe les notions qui vont logiquement ensemble dans la discipline du cours (ex: fondements/définitions/enjeux ensemble ; mécanismes/lois/modèles ensemble ; analyse/diagnostic/régime ensemble ; applications/décisions/cas ensemble — adapte librement à la matière réelle, ne force jamais de termes médicaux sur un autre domaine).
4. Équilibre les volumes : évite une partie de 120 mots à côté d'une partie de 2500 mots.
5. Donne à chaque partie un titre académique clair (3 à 8 mots) qui reflète son contenu réel.
Retourne UNIQUEMENT un JSON strict :
{
  "segments": [
    {
      "title": "Titre thématique précis",
      "thematicSummary": "1 phrase listant les notions regroupées",
      "startUnit": 1,
      "endUnit": 5
    }
  ]
}`;

  const userPrompt = `COURS : « ${courseTitle} » (${units.length} unités, ${totalWords} mots)\n\nCATALOGUE DES UNITÉS :\n${catalog.slice(0, 28000)}`;
  return { systemPrompt, userPrompt };
}

/**
 * Matérialise le découpage proposé par l'IA en CourseSegmentV2 garantis valides,
 * contigus, sans perte d'unités et avec fallback déterministe si le JSON est incohérent.
 */
export function materializeAiSegments(
  courseTitle: string,
  units: CourseDocumentUnit[],
  aiProposal: Array<{ title?: string; thematicSummary?: string; startUnit?: number; endUnit?: number }>
): CourseSegmentV2[] {
  if (!Array.isArray(aiProposal) || aiProposal.length === 0 || units.length === 0) {
    return buildBalancedSegmentsDeterministic(courseTitle, units);
  }

  const courseKey = fnv1aHash(courseTitle, "crs");
  const sorted = [...aiProposal]
    .filter((s) => Number.isFinite(Number(s.startUnit)) && Number.isFinite(Number(s.endUnit)))
    .sort((a, b) => Number(a.startUnit) - Number(b.startUnit));

  const built: CourseSegmentV2[] = [];
  const usedUnitIndices = new Set<number>();

  for (const item of sorted) {
    const sU = Math.min(Number(item.startUnit), Number(item.endUnit));
    const eU = Math.max(Number(item.startUnit), Number(item.endUnit));
    const slice = units.filter((u) => u.unitIndex >= sU && u.unitIndex <= eU && !usedUnitIndices.has(u.unitIndex));
    if (slice.length === 0) continue;
    slice.forEach((u) => usedUnitIndices.add(u.unitIndex));

    const content = slice
      .map((u) => (u.heading ? `[${u.label} — ${u.heading}]\n${u.text}` : `[${u.label}]\n${u.text}`))
      .join("\n\n");
    const wordCount = slice.reduce((acc, u) => acc + u.wordCount, 0);
    if (wordCount < 25) continue;

    const contentHash = fnv1aHash(content, "seg");
    const idx = built.length;
    const title = (item.title || "").trim() || cleanUniqueSegmentTitle(slice.map((u) => u.heading || ""), idx);
    const recommendedInitialCount: 5 | 7 | 10 =
      wordCount < 350 ? 5 : wordCount < 750 ? 7 : 10;

    built.push({
      segmentId: `${courseKey}_p${idx + 1}_${contentHash.slice(-6)}`,
      index: idx,
      title: title.slice(0, 80),
      thematicSummary: (item.thematicSummary || "").trim() || `${wordCount} mots`,
      content,
      contentHash,
      wordCount,
      sourceRange: {
        kind: slice[0].kind,
        startUnit: slice[0].unitIndex,
        endUnit: slice[slice.length - 1].unitIndex,
      },
      recommendedInitialCount,
    });
  }

  // Vérification de couverture minimale (>= 65 % des mots évaluables couverts)
  const coveredWords = built.reduce((acc, s) => acc + s.wordCount, 0);
  const totalWords = units.reduce((acc, u) => acc + u.wordCount, 0);
  if (built.length === 0 || coveredWords < totalWords * 0.65) {
    return buildBalancedSegmentsDeterministic(courseTitle, units);
  }
  return built;
}

// ============================================================================
// 4. EXTRACTEUR DE PUCES ATOMIQUES FAÇON REMNOTE (1 PASSE MISE EN CACHE PAR PARTIE)
// ============================================================================

export function buildAtomExtractionPrompt(params: {
  courseTitle: string;
  segment: CourseSegmentV2;
  domain: DomainProfile;
}): { systemPrompt: string; userPrompt: string } {
  const { courseTitle, segment, domain } = params;
  const targetAtoms = Math.max(8, Math.min(28, Math.round(segment.wordCount / 55)));

  const systemPrompt = `Tu es un compilateur de connaissances universitaires (${domain.disciplineLabel}) inspiré du modèle à puces atomiques (RemNote).
Extrais de cette partie de cours un graphe de ${targetAtoms} à ${targetAtoms + 6} puces atomiques haute valeur, où CHAQUE puce a un rôle docimologique précis pour fabriquer des QCM exigeants (impossibles à résoudre sans avoir appris le cours).

LES 6 RÔLES AUTORISÉS ("role") :
1. "definition_seuil" : définition rigoureuse, valeur chiffrée, seuil, borne, condition nécessaire/suffisante.
2. "mecanisme_causal" : chaîne cause -> mécanisme -> conséquence (explication du "pourquoi / comment").
3. "differentiel_comparaison" : opposition ou distinction fine entre 2 entités/concepts/méthodes proches.
4. "exception_piege" : exception explicite, contre-indication, cas limite, piège classique (« sauf », « uniquement si »).
5. "procedure_decision" : hiérarchie de choix, ordre d'étapes, critère de décision ou conduite à tenir.
6. "classification_association" : correspondance structurée, taxonomie, couple élément <-> propriété.

RÈGLES STRICTES :
- 100 % fidèle au segment fourni : n'invente aucune donnée extérieure.
- Renseigne "confusableWith" avec 1 à 3 notions VOISINES issues du même segment (indispensable pour créer des distracteurs crédibles impossibles à deviner).
- Indique "unitIndex" (le numéro de Diapositive / Page / Section vu entre crochets [Diapositive X]) et "verbatimQuote" (citation courte vérifiable <= 160 car.).

Retourne UNIQUEMENT ce JSON strict :
{
  "atoms": [
    {
      "atomId": "${segment.segmentId}_a01",
      "role": "definition_seuil",
      "concept": "Nom court précis du concept (3-7 mots)",
      "coreFact": "Fait atomique complet et autonome",
      "criticalDetail": "Seuil, condition ou nuance exacte",
      "confusableWith": ["Notion proche A du cours", "Notion proche B du cours"],
      "unitIndex": ${segment.sourceRange.startUnit},
      "verbatimQuote": "Extrait court exact du segment"
    }
  ]
}`;

  const userPrompt = `COURS : « ${courseTitle} »
PARTIE ${segment.index + 1} : « ${segment.title} » (Unités ${segment.sourceRange.startUnit}..${segment.sourceRange.endUnit})

CONTENU ISOLÉ DE LA PARTIE :
${segment.content.slice(0, 24000)}`;

  return { systemPrompt, userPrompt };
}

export function sanitizeExtractedAtoms(
  segmentId: string,
  rawAtoms: unknown[]
): KnowledgeAtom[] {
  const validRoles = new Set<AtomRole>([
    "definition_seuil",
    "mecanisme_causal",
    "differentiel_comparaison",
    "exception_piege",
    "procedure_decision",
    "classification_association",
  ]);
  const out: KnowledgeAtom[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < (rawAtoms || []).length; i++) {
    const a = rawAtoms[i] as Record<string, unknown> | null;
    if (!a || typeof a !== "object") continue;
    const concept = String(a.concept || "").trim();
    const coreFact = String(a.coreFact || "").trim();
    if (concept.length < 3 || coreFact.length < 18) continue;

    const dedupKey = fnv1aHash(`${concept}::${coreFact}`);
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const rawRole = String(a.role || "").trim() as AtomRole;
    const role: AtomRole = validRoles.has(rawRole) ? rawRole : "definition_seuil";
    const confusableWith = Array.isArray(a.confusableWith)
      ? a.confusableWith.map((x) => String(x || "").trim()).filter((x) => x.length >= 2).slice(0, 4)
      : [];
    const unitNum = Number(a.unitIndex);

    out.push({
      atomId: String(a.atomId || `${segmentId}_a${String(out.length + 1).padStart(2, "0")}`).trim(),
      segmentId,
      role,
      concept: concept.slice(0, 90),
      coreFact: coreFact.slice(0, 360),
      criticalDetail: a.criticalDetail ? String(a.criticalDetail).trim().slice(0, 220) : undefined,
      confusableWith,
      unitIndex: Number.isFinite(unitNum) && unitNum > 0 ? Math.floor(unitNum) : undefined,
      verbatimQuote: String(a.verbatimQuote || coreFact).trim().slice(0, 180),
    });
  }
  return out;
}

// ============================================================================
// 5. PLANIFICATEUR DE BOUCLE INFINIE (+5 / +10) PAR ESCALADE D'ANGLES
// ============================================================================

const ROLE_TO_DEFAULT_ANGLE: Record<AtomRole, CognitiveAngle> = {
  definition_seuil: "seuil_borne",
  mecanisme_causal: "causalite_mecanisme",
  differentiel_comparaison: "differentiel_piege",
  exception_piege: "exception_limite",
  procedure_decision: "application_situation",
  classification_association: "differentiel_piege",
};

const ALL_ANGLES: CognitiveAngle[] = [
  "differentiel_piege",
  "causalite_mecanisme",
  "exception_limite",
  "application_situation",
  "seuil_borne",
  "synthese_croisee",
];

export interface PlannedQuestionSlot {
  slotIndex: number;
  archetype: QuestionArchetypeV2;
  cognitiveAngle: CognitiveAngle;
  targetAtoms: KnowledgeAtom[];
  passLevel: 1 | 2 | 3; // 1 = puces vierges, 2 = croisement 2-3 puces, 3 = inversion d'angle/format
  targetCodeHint?: OptionLetterV2;
}

/**
 * Sélectionne les cibles exactes de chaque question à générer pour :
 * - couvrir d'abord les puces vierges (Pass 1),
 * - puis croiser 2 à 3 puces liées (Pass 2),
 * - puis renouveler perpétuellement en changeant d'angle cognitif et d'archétype (Pass 3),
 * garantissant qu'on peut cliquer "+5" ou "+10" à l'infini sans jamais répéter le même QCM !
 */
export function planRenewalBatch(params: {
  atoms: KnowledgeAtom[];
  requestedCount: number;
  archetypesSchedule: QuestionArchetypeV2[];
  mode: QcmModeV2;
  ledger: LedgerEntryV2[];
}): PlannedQuestionSlot[] {
  const { atoms, requestedCount, archetypesSchedule, mode, ledger } = params;
  if (atoms.length === 0) return [];

  const atomUseCount = new Map<string, number>();
  const usedPairs = new Set<string>(); // "atomId|angle" ou "a1+a2|angle"

  for (const entry of ledger) {
    const sortedIds = [...(entry.atomIds || [])].sort();
    for (const id of sortedIds) {
      atomUseCount.set(id, (atomUseCount.get(id) || 0) + 1);
    }
    if (sortedIds.length > 0) {
      usedPairs.add(`${sortedIds.join("+")}|${entry.cognitiveAngle}`);
      usedPairs.add(`${sortedIds.join("+")}|${entry.archetype}`);
    }
  }

  const slots: PlannedQuestionSlot[] = [];
  const batchUsedAtomIds = new Map<string, number>();
  const priorArchCounts = new Map<QuestionArchetypeV2, number>();
  for (const entry of ledger) {
    priorArchCounts.set(entry.archetype, (priorArchCounts.get(entry.archetype) || 0) + 1);
  }
  const batchCodeCounters: Record<string, number> = {};

  const getScore = (a: KnowledgeAtom) =>
    (atomUseCount.get(a.atomId) || 0) * 10 + (batchUsedAtomIds.get(a.atomId) || 0) * 3;

  for (let i = 0; i < requestedCount; i++) {
    const archetype = archetypesSchedule[i % archetypesSchedule.length] || "election";
    let targetCodeHint: OptionLetterV2 | undefined;
    if (archetype === "groupage" || archetype === "jumelage") {
      const priorSame = priorArchCounts.get(archetype) || 0;
      const archIdx = batchCodeCounters[archetype] ?? 0;
      batchCodeCounters[archetype] = archIdx + 1;
      targetCodeHint = LETTERS_V2[(priorSame * 3 + archIdx * 3 + 1) % 5];
    }

    const sortedAtoms = [...atoms].sort((a, b) => getScore(a) - getScore(b));
    const primary = sortedAtoms[0];
    const primaryPastUses = atomUseCount.get(primary.atomId) || 0;

    // En Concours, ou dès Pass 2 en Entraînement, on combine 2 à 3 puces pour empêcher toute question triviale !
    const wantMultiAtom =
      mode === "concours" ||
      archetype === "groupage" ||
      archetype === "association" ||
      archetype === "cas_applique" ||
      primaryPastUses >= 1;

    const chosen: KnowledgeAtom[] = [primary];
    if (wantMultiAtom && sortedAtoms.length >= 2) {
      const extraNeeded =
        archetype === "association" || archetype === "groupage"
          ? 4
          : mode === "concours"
          ? 2
          : 1;
      for (const cand of sortedAtoms.slice(1)) {
        if (chosen.length >= 1 + extraNeeded) break;
        if (!chosen.some((c) => c.atomId === cand.atomId)) {
          chosen.push(cand);
        }
      }
    }

    const comboKeyBase = chosen
      .map((c) => c.atomId)
      .sort()
      .join("+");

    // Choisir un angle cognitif encore JAMAIS utilisé sur cette combinaison de puces
    const preferredAngle: CognitiveAngle =
      mode === "concours" && chosen.length >= 2
        ? "synthese_croisee"
        : ROLE_TO_DEFAULT_ANGLE[primary.role];

    const angleCandidates = [preferredAngle, ...ALL_ANGLES.filter((a) => a !== preferredAngle)];
    const chosenAngle =
      angleCandidates.find((ang) => !usedPairs.has(`${comboKeyBase}|${ang}`)) ||
      angleCandidates[(i + primaryPastUses) % angleCandidates.length];

    usedPairs.add(`${comboKeyBase}|${chosenAngle}`);
    usedPairs.add(`${comboKeyBase}|${archetype}`);
    for (const c of chosen) {
      batchUsedAtomIds.set(c.atomId, (batchUsedAtomIds.get(c.atomId) || 0) + 1);
    }

    const passLevel: 1 | 2 | 3 =
      primaryPastUses === 0 && chosen.length === 1
        ? 1
        : primaryPastUses <= 1
        ? 2
        : 3;

    slots.push({
      slotIndex: i,
      archetype,
      cognitiveAngle: chosenAngle,
      targetAtoms: chosen,
      passLevel,
      ...(targetCodeHint ? { targetCodeHint } : {}),
    });
  }

  return slots;
}

// ============================================================================
// 6. CONSTRUCTEUR DE PROMPT ANTI-FACILITÉ (PUCES ATOMIQUES -> QCM SÉLECTIFS)
// ============================================================================

export function buildRigorousQcmPromptV2(params: {
  courseTitle: string;
  mode: QcmModeV2;
  domain: DomainProfile;
  segmentTitle?: string;
  slots: PlannedQuestionSlot[];
  distractorPoolAtoms: KnowledgeAtom[];
  excludedSignatures: string[];
  professorStyleSummary?: string;
  fewShotExamples?: string[];
  caseIdPrefix: string;
}): { systemPrompt: string; userPrompt: string } {
  const {
    courseTitle,
    mode,
    domain,
    segmentTitle,
    slots,
    distractorPoolAtoms,
    excludedSignatures,
    professorStyleSummary,
    fewShotExamples,
    caseIdPrefix,
  } = params;

  const systemPrompt = `Tu es ${domain.evaluatorPersona}
Discipline détectée : ${domain.disciplineLabel}.
Tu conçois des QCM universitaires SÉLECTIFS sur « ${courseTitle} »${segmentTitle ? ` (Partie isolée : « ${segmentTitle} »)` : ""}.

=== DOCTRINE ANTI-FACILITÉ ABSOLUE (VERROU BLOQUANT) ===
Un étudiant qui n'a PAS appris ce cours doit être INCAPABLE de trouver la bonne réponse par déduction linguistique ou culture générale :
1. DISTRACTEURS 100 % ENDOGÈNES AU COURS : chaque proposition fausse doit réutiliser le vocabulaire exact et des faits réels d'AUTRES puces du cours (déplacés hors de leur contexte, avec seuil/borne inversé, condition manquante, chronologie inversée ou causalité intervertie). Interdiction totale de distracteurs absurdes, génériques ou fantaisistes.
2. SYMÉTRIE FORMELLE STRICTE : les 5 propositions A–E ont une longueur homogène (±30 % max d'écart entre la bonne réponse et la moyenne des distracteurs), la même structure grammaticale et le même degré de précision technique. Ne rends JAMAIS la bonne réponse plus longue ou plus nuancée que les fausses.
3. ZÉRO INDICE DE SURFACE : interdiction de concentrer les absolus (« toujours », « jamais », « exclusivement », « uniquement ») dans les seuls distracteurs, et interdiction de reprendre un mot rare de l'énoncé uniquement dans la bonne réponse.
4. INTERDICTION DU MIROIR LEXICAL : ne recopie jamais une phrase du cours en la transformant en question directe triviale. Exige systématiquement une discrimination, un calcul/seuil exact, un lien causal en 2 étapes ou une application à une micro-situation concrète.
5. VERROU D'EXACTITUDE : chaque "rationale" (A–E) prouve précisément pourquoi la proposition est vraie ou fausse selon le cours, avec citation courte dans "sourceAnchor.exactQuote".
${
  mode === "concours"
    ? `6. EXIGENCE MODE CONCOURS : synthèse transversale multi-puces obligatoire (2 à 3 sauts cognitifs), zéro indice ("pedagogicalHint": null), pièges de niveau concours sélectif.`
    : `6. EXIGENCE MODE ENTRAÎNEMENT : rigoureux dès la 1re question (maîtrise réelle de la partie exigée, jamais de question cadeau), mais accompagné d'un "pedagogicalHint" socratique (1 phrase qui oriente sans dévoiler la réponse).`
}

Retourne UNIQUEMENT un objet JSON valide { "questions": [...] } sans prose ni balises Markdown.`;

  const slotPlan = slots
    .map((s) => {
      const atomRefs = s.targetAtoms
        .map(
          (a) =>
            `[${a.atomId}|${a.role}|U${a.unitIndex ?? "?"}] ${a.concept} : ${a.coreFact}${
              a.criticalDetail ? ` (Détail critique: ${a.criticalDetail})` : ""
            }${a.confusableWith?.length ? ` (Confusions possibles: ${a.confusableWith.join(", ")})` : ""}`
        )
        .join("\n    ");
      return `Q${s.slotIndex + 1} | format="${s.archetype}" | angle="${s.cognitiveAngle}"${
        s.targetCodeHint ? ` | cibleCode="${s.targetCodeHint}"` : ""
      } | passe=${s.passLevel}
  Puces cibles (atomIds obligatoires dans le JSON: ${JSON.stringify(s.targetAtoms.map((a) => a.atomId))}) :
    ${atomRefs}`;
    })
    .join("\n\n");

  const distractorBank = distractorPoolAtoms
    .slice(0, 24)
    .map((a) => `- [${a.atomId}] ${a.concept} : ${a.coreFact.slice(0, 150)}`)
    .join("\n");

  const exclusionBlock =
    excludedSignatures.length > 0
      ? `\nQUESTIONS DÉJÀ POSÉES (INTERDICTION ABSOLUE DE REPOSER OU PARAPHRASER CES ANGLES) :\n${excludedSignatures
          .slice(0, 35)
          .map((s) => `• ${s.slice(0, 135)}`)
          .join("\n")}\n`
      : "";

  const annaleBlock =
    professorStyleSummary || fewShotExamples?.length
      ? `\nCALIBRAGE ANNALES (FORME & SUBTILITÉ UNIQUEMENT — FOND 100 % ISSU DES PUCES CI-DESSUS) :
${professorStyleSummary ? `- Profil : ${professorStyleSummary}\n` : ""}${
          fewShotExamples?.length
            ? fewShotExamples
                .slice(0, 4)
                .map((ex, i) => `  Exemple ${i + 1}: ${ex.slice(0, 420)}`)
                .join("\n")
            : ""
        }\n`
      : "";

  const userPrompt = `Génère EXACTEMENT ${slots.length} QCM exigeants suivant ce plan strict :

${slotPlan}

RÉSERVOIR DE PUCES DU MÊME COURS POUR FABRIQUER DES DISTRACTEURS ENDOGÈNES CRÉDIBLES :
${distractorBank}
${exclusionBlock}${annaleBlock}
RÈGLES PAR FORMAT :
- "election" : 1 seule exacte (isCorrect:true), 4 distracteurs endogènes plausibles.
- "censure" : 4 propositions VRAIES (isCorrect:false) + 1 UNIQUE proposition FAUSSE à identifier (isCorrect:true).
- "complement_multiple" : STRICTEMENT 5 affirmations complètes et indépendantes dans "options" (A à E), dont 1 à 5 sont vraies (varie 2, 3 ou 4 vraies avec isCorrect:true). INTERDICTION ABSOLUE de mettre des assertions numérotées (1)(2)(3)(4) dans le stem ou des combinaisons « 1, 2 et 3 » dans les options A–E !
- "groupage" : "stem" doit être UNE SEULE phrase d'amorce concise (max 16 mots) sans aucune assertion dedans ; mets EXACTEMENT 5 assertions numérotées 1 à 5 dans "groupageStatements": [{"num":1,"text":"...","isTrue":true},...,5] (barème A=1,2,3 (4 et 5 fausses) / B=1,3 (2,4,5 fausses) / C=2,4 (1,3,5 fausses) / D=4 seule (1,2,3,5 fausses) / E=autre combinaison). Respecte cibleCode si présent pour varier A/B/C/D/E sans monotonie.
- "jumelage" : "jumelageData": {"statementOne":"...","connector":"PARCE QUE","statementTwo":"...","stmt1True":true,"stmt2True":true,"causalLink":true}. Respecte cibleCode si présent pour varier A/B/C/D/E sans monotonie.
- "association" : "associationPairs": 5 paires exactes [{"leftIndex":1,"leftText":"...","rightText":"..."}, ..., 5] (le serveur construira la permutation dérangée et les 5 combinaisons pièges).
- "cas_applique" (${domain.caseScenarioLabel}) : renseigne "appliedCase" avec caseId="${caseIdPrefix}", situation réaliste de la discipline.

SCHÉMA JSON STRICT :
{
  "questions": [
    {
      "archetype": "election",
      "cognitiveAngle": "differentiel_piege",
      "atomIds": ["..."],
      "conceptTag": "Notion précise",
      "stem": "Énoncé exigeant...",
      "options": [
        { "letter": "A", "text": "...", "isCorrect": false, "rationale": "..." },
        { "letter": "B", "text": "...", "isCorrect": true, "rationale": "..." },
        { "letter": "C", "text": "...", "isCorrect": false, "rationale": "..." },
        { "letter": "D", "text": "...", "isCorrect": false, "rationale": "..." },
        { "letter": "E", "text": "...", "isCorrect": false, "rationale": "..." }
      ],
      "globalExplanation": "Explication rigoureuse reliant les puces...",
      "pedagogicalHint": ${mode === "concours" ? "null" : '"Indice socratique concis sans donner la réponse"'},
      "pivotClues": ["indice 1", "indice 2"],
      "criticalErrorFlag": false,
      "sourceAnchor": { "unitIndex": 1, "unitLabel": "Page 1", "exactQuote": "Extrait littéral de 8 à 16 mots copié mot pour mot depuis cette page..." },
      "sourceRef": { "page": 1, "quote": "Extrait littéral de 8 à 16 mots copié mot pour mot depuis cette page..." }
    }
  ]
}`;

  return { systemPrompt, userPrompt };
}

// ============================================================================
// 7. CALCULATEURS EXACTS (GROUPAGE, JUMELAGE, ASSOCIATION DÉRANGÉE)
// ============================================================================

export function computeGroupageLetterV2(trueNums: number[]): OptionLetterV2 {
  const key = Array.from(new Set(trueNums.filter((n) => n >= 1 && n <= 5)))
    .sort((a, b) => a - b)
    .join(",");
  if (key === "1,2,3") return "A"; // 4 et 5 fausses
  if (key === "1,3") return "B"; // 2, 4 et 5 fausses
  if (key === "2,4") return "C"; // 1, 3 et 5 fausses
  if (key === "4") return "D"; // 1, 2, 3 et 5 fausses (si 4+5 vraies => E !)
  return "E"; // Toute autre combinaison (ex: 4+5, 1+5, 1+2+3+5, 5 seule…)
}

export function computeJumelageLetterV2(
  stmt1True: boolean,
  stmt2True: boolean,
  causalLink: boolean
): OptionLetterV2 {
  if (stmt1True && stmt2True) return causalLink ? "A" : "B";
  if (stmt1True && !stmt2True) return "C";
  if (!stmt1True && stmt2True) return "D";
  return "E";
}

const DERANGEMENTS_5: ReadonlyArray<ReadonlyArray<number>> = [
  [2, 0, 4, 1, 3],
  [1, 3, 0, 4, 2],
  [3, 4, 1, 2, 0],
  [4, 2, 3, 0, 1],
  [1, 4, 3, 0, 2],
  [2, 3, 4, 0, 1],
];

export function buildAssociationFromPairsV2(
  pairs: Array<{ leftText: string; rightText: string }>,
  seed: number,
  leftTitle = "Éléments (1–5)",
  rightTitle = "Correspondances (A–E)"
) {
  const clean = pairs
    .filter((p) => p && p.leftText?.trim().length >= 2 && p.rightText?.trim().length >= 2)
    .slice(0, 5);
  if (clean.length < 4) return null;

  const n = clean.length === 5 ? 5 : 4;
  const used = clean.slice(0, n);
  const perm =
    n === 5
      ? DERANGEMENTS_5[Math.abs(seed) % DERANGEMENTS_5.length]
      : [2, 0, 3, 1];

  const leftItems = used.map((p, i) => ({ id: String(i + 1), text: p.leftText.trim() }));
  const rightItems: Array<{ id: string; text: string }> = new Array(n);
  for (let i = 0; i < n; i++) {
    const slot = perm[i];
    rightItems[slot] = { id: LETTERS_V2[slot], text: used[i].rightText.trim() };
  }

  const fmt = (p: ReadonlyArray<number>) =>
    p.map((slot, idx) => `${idx + 1}-${LETTERS_V2[slot]}`).join(" · ");
  const correctText = fmt(perm);
  const winnerIdx = Math.abs(seed * 3 + 1) % 5;

  const swaps: Array<[number, number]> =
    n === 5
      ? [
          [0, 1],
          [2, 3],
          [1, 4],
          [0, 3],
          [2, 4],
        ]
      : [
          [0, 1],
          [2, 3],
          [1, 2],
          [0, 3],
        ];
  const distractors: string[] = [];
  for (const [a, b] of swaps) {
    if (distractors.length >= 4) break;
    const copy = [...perm];
    [copy[a], copy[b]] = [copy[b], copy[a]];
    const txt = fmt(copy);
    if (txt !== correctText && !distractors.includes(txt)) distractors.push(txt);
  }

  let dPtr = 0;
  const options = LETTERS_V2.map((letter, idx) => {
    const isCorrect = idx === winnerIdx;
    return {
      letter,
      text: isCorrect ? correctText : distractors[dPtr++ % distractors.length],
      isCorrect,
      rationale: isCorrect
        ? `Appariement exact : ${correctText}.`
        : `Combinaison inexacte (attendu : ${correctText}).`,
    };
  });

  return {
    matchingColumns: {
      leftColumnTitle: leftTitle,
      rightColumnTitle: rightTitle,
      leftItems,
      rightItems,
    },
    options,
    correctLetter: LETTERS_V2[winnerIdx],
  };
}

// ============================================================================
// 8. VERROU ANTI-FACILITÉ DÉTERMINISTE & VALIDATEUR ZÉRO-CORRUPTION
// ============================================================================

const ABSOLUTE_GIVEAWAY_RE =
  /\b(toujours|jamais|uniquement|exclusivement|syst[ée]matiquement|absolument\s+aucun|en\s+aucun\s+cas|obligatoirement\s+tous)\b/i;

const TRIVIAL_FILLER_OPTION_RE =
  /^(?:aucune\s+des\s+r[ée]ponses|toutes\s+les\s+r[ée]ponses|proposition\s+compl[ée]mentaire|je\s+ne\s+sais\s+pas|sans\s+objet)/i;

export function evaluateQuestionRigor(
  q: NormalizedQuestionV2,
  courseVocabularyTokens: Set<string>
): RigorCheckResult {
  const blockingReasons: string[] = [];
  const warnings: string[] = [];
  let score = 100;

  // 1. Intégrité structurelle stricte (jamais de réparation fantôme)
  if (!q.stem || q.stem.trim().length < 18) {
    blockingReasons.push("Énoncé trop court ou vide.");
    score -= 40;
  }
  if (q.options.length !== 5) {
    blockingReasons.push("Exactement 5 options A–E sont requises.");
    score -= 50;
  }
  if (q.correctLetters.length === 0) {
    blockingReasons.push("Aucune bonne réponse déclarée.");
    score -= 60;
  }
  if (
    (q.archetype === "election" ||
      q.archetype === "censure" ||
      q.archetype === "groupage" ||
      q.archetype === "jumelage" ||
      q.archetype === "association") &&
    q.correctLetters.length !== 1
  ) {
    blockingReasons.push(`Le format ${q.archetype} exige exactement 1 lettre attendue.`);
    score -= 40;
  }

  const isFixedGrid =
    q.archetype === "groupage" || q.archetype === "jumelage" || q.archetype === "association";

  if (!isFixedGrid) {
    // 2. Options dupliquées ou bouche-trous
    const normTexts = q.options.map((o) => o.text.toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, " ").trim());
    if (new Set(normTexts).size < 5) {
      blockingReasons.push("Propositions en doublon détectées.");
      score -= 45;
    }
    if (q.options.some((o) => TRIVIAL_FILLER_OPTION_RE.test(o.text.trim()))) {
      blockingReasons.push("Option générique interdite (« toutes/aucune des réponses »).");
      score -= 35;
    }

    // 3. Symétrie de longueur (anti-repérage visuel de la bonne réponse)
    const correctOpts = q.options.filter((o) => o.isCorrect);
    const distractorOpts = q.options.filter((o) => !o.isCorrect);
    if (correctOpts.length > 0 && distractorOpts.length > 0) {
      const avgCorrectLen =
        correctOpts.reduce((acc, o) => acc + o.text.length, 0) / correctOpts.length;
      const avgDistLen =
        distractorOpts.reduce((acc, o) => acc + o.text.length, 0) / distractorOpts.length;
      const ratio = avgCorrectLen / Math.max(1, avgDistLen);
      if (ratio >= 1.65 || ratio <= 0.5) {
        blockingReasons.push(
          `Asymétrie de longueur trop forte (ratio=${ratio.toFixed(2)}) permettant de deviner sans connaître le cours.`
        );
        score -= 25;
      } else if (ratio >= 1.38 || ratio <= 0.65) {
        warnings.push(`Écart de longueur notable (ratio=${ratio.toFixed(2)}).`);
        score -= 10;
      }

      // 4. Asymétrie des adverbes absolus (« toujours / jamais » uniquement dans les distracteurs)
      const distAbsoluteCount = distractorOpts.filter((o) => ABSOLUTE_GIVEAWAY_RE.test(o.text)).length;
      const corrAbsoluteCount = correctOpts.filter((o) => ABSOLUTE_GIVEAWAY_RE.test(o.text)).length;
      if (distAbsoluteCount >= 2 && corrAbsoluteCount === 0) {
        blockingReasons.push("Adverbes absolus concentrés uniquement dans les distracteurs (indice gratuit).");
        score -= 25;
      }

      // 5. Fuite lexicale énoncé -> bonne réponse (terme rare présent uniquement dans l'énoncé et la bonne option)
      const stemTokens = new Set(extractSignificantTokens(q.stem).filter((t) => t.length >= 6));
      if (stemTokens.size > 0 && q.archetype === "election") {
        const corrToks = new Set(extractSignificantTokens(correctOpts[0].text));
        const distToks = new Set(
          distractorOpts.flatMap((d) => extractSignificantTokens(d.text))
        );
        let exclusiveLeaks = 0;
        for (const t of stemTokens) {
          if (corrToks.has(t) && !distToks.has(t)) exclusiveLeaks++;
        }
        if (exclusiveLeaks >= 2) {
          warnings.push("Fuite lexicale potentielle entre l'énoncé et la bonne réponse.");
          score -= 12;
        }
      }

      // 6. Vérification d'ancrage endogène des distracteurs dans le vocabulaire du cours
      //    (supporte les flexions françaises & radicaux >= 5 car. pour ne pas contredire la loi Zéro Miroir Lexical)
      if (courseVocabularyTokens.size >= 30) {
        const courseStemPrefixes = new Set<string>();
        for (const vt of courseVocabularyTokens) {
          if (vt.length >= 5) courseStemPrefixes.add(vt.slice(0, 5));
        }
        let groundedDistractors = 0;
        for (const d of distractorOpts) {
          const toks = extractSignificantTokens(d.text);
          const hits = toks.filter(
            (t) =>
              courseVocabularyTokens.has(t) ||
              (t.length >= 5 && courseStemPrefixes.has(t.slice(0, 5)))
          ).length;
          if (toks.length === 0 || hits >= 1) groundedDistractors++;
        }
        const minGroundedRequired = Math.max(1, Math.ceil(distractorOpts.length * 0.6));
        if (groundedDistractors < minGroundedRequired) {
          blockingReasons.push("Distracteurs insuffisamment ancrés dans le vocabulaire réel du cours.");
          score -= 25;
        }
      }
    }
  }

  // 7. Justification minimale obligatoire
  if (!q.globalExplanation || q.globalExplanation.trim().length < 24) {
    warnings.push("Explication globale trop brève.");
    score -= 10;
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const minThreshold = q.mode === "concours" ? 78 : 70;
  return {
    passed: blockingReasons.length === 0 && finalScore >= minThreshold,
    score: finalScore,
    blockingReasons,
    warnings,
  };
}

/**
 * Construit le texte de signature composite utilisé par le registre anti-répétition
 * et la déduplication cosinus TF.
 */
export function buildQuestionSignatureV2(q: Pick<
  NormalizedQuestionV2,
  "stem" | "options" | "correctLetters" | "groupageStatements" | "jumelageData" | "matchingColumns"
>): string {
  const parts: string[] = [q.stem];
  if (q.jumelageData) {
    parts.push(q.jumelageData.statementOne, q.jumelageData.statementTwo);
  } else if (q.groupageStatements?.length) {
    parts.push(q.groupageStatements.map((s) => s.text).join(" "));
  } else if (q.matchingColumns) {
    parts.push(
      q.matchingColumns.leftItems.map((i) => i.text).join(" "),
      q.matchingColumns.rightItems.map((i) => i.text).join(" ")
    );
  } else {
    const winners = q.options.filter((o) => q.correctLetters.includes(o.letter)).map((o) => o.text);
    if (winners.length > 0) parts.push(winners.join(" "));
  }
  return parts.join(" ");
}

const RNA_SPLICING_CONTEXT_RE =
  /\b(?:arn|rna|snrna|snrnp|spliceosom|[ée]pissage|intron|ribonucl)/i;

/**
 * Supprime toute fuite d'identifiants techniques internes (crs_..._a010, seg_...,
 * chash_..., qv2_..., chap_..., balises [prose|...], [U23]) dans les textes visibles.
 * Préserve les snRNA biologiques (U1), (U2), (U12) en contexte ARN/épissage.
 */
export function stripInternalEngineTokens(rawText: string): string {
  if (!rawText) return "";
  let s = String(rawText);
  const isRnaContext = RNA_SPLICING_CONTEXT_RE.test(s);

  // 1. Parenthèses ou crochets contenant uniquement des IDs internes (ex: "(voir crs_1fcqjle_p2_ue6a6c_a010)")
  s = s.replace(
    /\s*[\(\[]\s*(?:(?:voir|cf\.?|ref\.?)\s+)?(?:crs|seg|chash|qv2|chap)_[a-z0-9_]+(?:\s*[,;|/&\s]+\s*(?:crs|seg|chash|qv2|chap)_[a-z0-9_]+)*\s*[\)\]]/gi,
    ""
  );
  // 2. Balises de métadonnées d'atomes ([crs_...|prose|U12])
  s = s.replace(/\s*\[\s*(?:crs|seg|chash|qv2|chap)_[a-z0-9_]+\|[^\]]*\]/gi, "");
  // 3. IDs nus éventuellement cités hors parenthèses
  s = s.replace(/\b(?:crs|seg|chash|qv2|chap)_[a-z0-9_]{4,}\b/gi, "");
  // 4. Références techniques d'unités brutes ("[U23]", et "(U23)" hors contexte snRNA/spliceosome)
  s = s.replace(/\s*\[\s*U\d{1,4}\s*\]/g, "");
  if (!isRnaContext) {
    s = s.replace(/\s*\(\s*U\d{1,4}\s*\)/g, "");
  }
  // 5. Nettoyage ponctuation ou parenthèses orphelines après suppression (y compris "(voir )")
  s = s
    .replace(/\(\s*(?:(?:voir|cf\.?|ref\.?)\s*)?[,;:\-–—]*\s*\)/gi, "")
    .replace(/\[\s*(?:(?:voir|cf\.?|ref\.?)\s*)?[,;:\-–—]*\s*\]/gi, "")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  return s;
}

const CLINICAL_STAGE_BEFORE_NUM_RE =
  /\b(?:stade|grade|phase|type|classe|niveau|groupe|[ée]tape|jour|heure|mois|an|ans)\s*$/i;

/**
 * Nettoie les fuites méta de consignes ("Avant de les examiner, interrogez-vous...")
 * et supprime les assertions 1..4 dupliquées dans le stem sur les questions Groupage.
 */
export function sanitizeStemArtifacts(stem: string, archetype: QuestionArchetypeV2): string {
  let clean = stripInternalEngineTokens(stem);

  // 1. Retirer toute phrase méta de coaching générée par fuite de consigne
  clean = clean
    .replace(
      /(?:^|\s)Avant\s+de\s+(?:les\s+examiner|lire\s+les\s+(?:propositions|options)|r[ée]pondre)[^.!?]*[.!?]\s*/gi,
      " "
    )
    .replace(/(?:^|\s)Interrogez-vous\s+sur[^.!?]*[.!?]\s*/gi, " ")
    .replace(/(?:^|\s)R[ée]fl[ée]chissez\s+[àa][^.!?]*[.!?]\s*/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  // 2. Sur Groupage, retirer les assertions numérotées "1. ... 2. ... 3. ..." si elles fuient dans le stem
  //    (sans couper la prose clinique comme "Au stade 1. La fièvre ... au stade 2. L'ictère")
  if (archetype === "groupage") {
    const inlineListIdx = clean.search(/(?:^|\s)1[.)]\s+/);
    if (inlineListIdx >= 0) {
      const before = clean.slice(0, inlineListIdx);
      const after = clean.slice(inlineListIdx);
      const precededByStageWord = CLINICAL_STAGE_BEFORE_NUM_RE.test(before);
      const looksLikeAssertionList =
        !precededByStageWord &&
        /\b2[.)]\s+/.test(after) &&
        (/\b3[.)]\s+/.test(after) || /(?:^|[:?!\n])\s*$/.test(before));
      if (looksLikeAssertionList) {
        clean = before.trim();
      }
    }
    clean = clean
      .replace(/^(?:Quatre|Cinq)\s+assertions\s+(?:concernant|relatives\s+[àa]|sur)\s+/i, "À propos de ")
      .replace(/\s*sont\s+propos[ée]es\s*[.:]?\s*/i, " : ")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (clean.length < 18) {
      clean = "Parmi les assertions suivantes, lesquelles sont exactes ?";
    }
  }

  return clean;
}

/**
 * Normalise un item brut renvoyé par le LLM SANS JAMAIS inventer une bonne réponse (zéro corruption).
 * Retourne `null` si l'item est scientifiquement ou structurellement invalide.
 */
export function normalizeRawQuestionV2(params: {
  raw: Record<string, unknown>;
  mode: QcmModeV2;
  segmentId?: string;
  slot?: PlannedQuestionSlot;
  seed: number;
  courseVocabulary: Set<string>;
}): { question: NormalizedQuestionV2; rigor: RigorCheckResult } | null {
  const { raw, mode, segmentId, slot, seed, courseVocabulary } = params;
  if (!raw || typeof raw !== "object") return null;

  const rawArch = String(raw.archetype || raw.format || slot?.archetype || "election")
    .toLowerCase()
    .trim();
  const validArchSet = new Set<QuestionArchetypeV2>([
    "election",
    "censure",
    "complement_multiple",
    "groupage",
    "jumelage",
    "association",
    "cas_applique",
  ]);
  const archetype: QuestionArchetypeV2 = validArchSet.has(rawArch as QuestionArchetypeV2)
    ? (rawArch as QuestionArchetypeV2)
    : rawArch.includes("cas")
    ? "cas_applique"
    : rawArch.includes("mult") || rawArch === "choix_multiple"
    ? "complement_multiple"
    : rawArch.includes("group")
    ? "groupage"
    : rawArch.includes("jumel")
    ? "jumelage"
    : rawArch.includes("assoc")
    ? "association"
    : rawArch.includes("cens")
    ? "censure"
    : "election";

  const stem = sanitizeStemArtifacts(String(raw.stem || raw.question || ""), archetype);
  if (stem.length < 12) return null;

  // Verrouillage des atomIds réels (empêche qu'un ID altéré par le LLM ne bloque la jauge de couverture)
  const slotAtomIds = slot ? slot.targetAtoms.map((a) => a.atomId) : [];
  const slotAtomSet = new Set(slotAtomIds);
  const rawAtomIds = Array.isArray(raw.atomIds)
    ? raw.atomIds.map((x) => String(x || "").trim()).filter(Boolean)
    : [];
  const verifiedAtomIds =
    slotAtomSet.size > 0
      ? rawAtomIds.filter((id) => slotAtomSet.has(id))
      : rawAtomIds;
  const atomIds = verifiedAtomIds.length > 0 ? verifiedAtomIds : slotAtomIds;
  const cognitiveAngle: CognitiveAngle =
    (raw.cognitiveAngle as CognitiveAngle) || slot?.cognitiveAngle || "differentiel_piege";
  const conceptTag = stripInternalEngineTokens(
    String(raw.conceptTag || slot?.targetAtoms?.[0]?.concept || "Notion du cours")
  ).slice(0, 80) || "Notion du cours";

  const rawSourceRef = raw.sourceRef as Record<string, unknown> | undefined;
  const rawAnchor = raw.sourceAnchor as Record<string, unknown> | undefined;
  const parsedRefPage =
    rawSourceRef && Number.isFinite(Number(rawSourceRef.page)) && Number(rawSourceRef.page) >= 1
      ? Math.floor(Number(rawSourceRef.page))
      : undefined;
  const parsedRefQuote =
    rawSourceRef && typeof rawSourceRef.quote === "string"
      ? stripInternalEngineTokens(rawSourceRef.quote).slice(0, 220)
      : "";

  const cleanedAnchorQuote =
    rawAnchor && typeof rawAnchor.exactQuote === "string"
      ? stripInternalEngineTokens(rawAnchor.exactQuote).slice(0, 220)
      : "";

  const sourceAnchor =
    cleanedAnchorQuote.length >= 8
      ? {
          segmentId,
          unitIndex: Number.isFinite(Number(rawAnchor?.unitIndex))
            ? Number(rawAnchor?.unitIndex)
            : parsedRefPage ?? slot?.targetAtoms?.[0]?.unitIndex,
          unitLabel: rawAnchor?.unitLabel
            ? stripInternalEngineTokens(String(rawAnchor.unitLabel))
            : undefined,
          exactQuote: cleanedAnchorQuote,
        }
      : parsedRefQuote.length >= 8
      ? {
          segmentId,
          unitIndex: parsedRefPage ?? slot?.targetAtoms?.[0]?.unitIndex,
          unitLabel: parsedRefPage ? `Page ${parsedRefPage}` : undefined,
          exactQuote: parsedRefQuote,
        }
      : slot?.targetAtoms?.[0]
      ? {
          segmentId,
          unitIndex: slot.targetAtoms[0].unitIndex,
          exactQuote: stripInternalEngineTokens(slot.targetAtoms[0].verbatimQuote),
        }
      : null;

  const resolvedSourcePage = parsedRefPage ?? sourceAnchor?.unitIndex;
  const resolvedSourceQuote = parsedRefQuote || sourceAnchor?.exactQuote || "";
  const sourceRef =
    resolvedSourcePage && resolvedSourcePage >= 1 && resolvedSourceQuote.length >= 6
      ? {
          page: Math.floor(resolvedSourcePage),
          quote: resolvedSourceQuote,
          ...(sourceAnchor?.unitLabel ? { label: sourceAnchor.unitLabel } : {}),
        }
      : null;

  let options: NormalizedQuestionV2["options"] = [];
  let correctLetters: OptionLetterV2[] = [];
  let groupageStatements: NormalizedQuestionV2["groupageStatements"] = null;
  let jumelageData: NormalizedQuestionV2["jumelageData"] = null;
  let matchingColumns: NormalizedQuestionV2["matchingColumns"] = null;

  // --- CAS 1 : GROUPAGE (5 assertions 1..5 — brise l'élimination mécanique) ---
  if (archetype === "groupage") {
    const rawGroup = (raw.groupageStatements || raw.groupStatements) as
      | Array<Record<string, unknown>>
      | undefined;
    if (!Array.isArray(rawGroup) || rawGroup.length < 5) return null;
    groupageStatements = rawGroup.slice(0, 5).map((g, idx) => ({
      num: idx + 1,
      text: stripInternalEngineTokens(String(g.text || "").replace(/^[1-5][.)\-\s]+/, "").trim()),
      isTrue: Boolean(g.isTrue),
    }));
    if (groupageStatements.some((g) => g.text.length < 5)) return null;
    const trueNums = groupageStatements.filter((g) => g.isTrue).map((g) => g.num);
    const win = computeGroupageLetterV2(trueNums);
    const labels: Record<OptionLetterV2, string> = {
      A: "1, 2 et 3 seulement sont exactes",
      B: "1 et 3 seulement sont exactes",
      C: "2 et 4 seulement sont exactes",
      D: "4 seule est exacte",
      E: "Autre combinaison",
    };
    options = LETTERS_V2.map((letter) => ({
      letter,
      text: labels[letter],
      isCorrect: letter === win,
      rationale:
        letter === win
          ? `Combinaison exacte (${win}) : assertions vraies = [${trueNums.join(", ") || "aucune"}].`
          : "",
    }));
    correctLetters = [win];
  }
  // --- CAS 2 : JUMELAGE (calcul mathématique exact sur booléens) ---
  else if (archetype === "jumelage") {
    const rawJ = (raw.jumelageData || raw.jumelageStatements) as Record<string, unknown> | undefined;
    if (!rawJ) return null;
    const s1 = String(rawJ.statementOne || rawJ.statement1 || "").trim();
    const s2 = String(rawJ.statementTwo || rawJ.statement2 || "").trim();
    if (s1.length < 8 || s2.length < 8) return null;
    if (typeof rawJ.stmt1True !== "boolean" || typeof rawJ.stmt2True !== "boolean") return null;
    const causal = Boolean(rawJ.causalLink);
    const win = computeJumelageLetterV2(rawJ.stmt1True, rawJ.stmt2True, causal);
    const rawConn = String(rawJ.connector || "PARCE QUE").toUpperCase();
    const connector: "PARCE QUE" | "D’OÙ" | "ALORS QUE" = rawConn.includes("ALORS")
      ? "ALORS QUE"
      : rawConn.includes("OÙ") || rawConn.includes("OU")
      ? "D’OÙ"
      : "PARCE QUE";
    jumelageData = {
      statementOne: s1,
      connector,
      statementTwo: s2,
      stmt1True: rawJ.stmt1True,
      stmt2True: rawJ.stmt2True,
      causalLink: causal,
    };
    const labels: Record<OptionLetterV2, string> = {
      A: "Les deux propositions sont vraies avec relation de cause à effet",
      B: "Les deux propositions sont vraies sans relation de cause à effet",
      C: "La première proposition est vraie, la seconde est fausse",
      D: "La première proposition est fausse, la seconde est vraie",
      E: "Les deux propositions sont fausses",
    };
    options = LETTERS_V2.map((letter) => ({
      letter,
      text: labels[letter],
      isCorrect: letter === win,
      rationale: letter === win ? `Code exact (${win}).` : `Ne correspond pas au statut des deux propositions.`,
    }));
    correctLetters = [win];
  }
  // --- CAS 3 : ASSOCIATION (permutation dérangée côté serveur) ---
  else if (archetype === "association") {
    const rawPairs = raw.associationPairs as Array<{ leftText: string; rightText: string }> | undefined;
    if (!Array.isArray(rawPairs) || rawPairs.length < 4) return null;
    const built = buildAssociationFromPairsV2(rawPairs, seed);
    if (!built) return null;
    matchingColumns = built.matchingColumns;
    options = built.options;
    correctLetters = [built.correctLetter];
  }
  // --- CAS 4 : ÉLECTION / CENSURE / COMPLÉMENT MULTIPLE / CAS APPLIQUÉ ---
  else {
    const rawOpts = Array.isArray(raw.options) ? raw.options : [];
    if (rawOpts.length !== 5) return null;
    const parsed = rawOpts.map((oRaw, idx) => {
      const o = (oRaw && typeof oRaw === "object" ? oRaw : {}) as Record<string, unknown>;
      const text = String(o.text || "")
        .replace(/^[A-E][.)\-\s]+/i, "")
        .trim();
      const isCorrect = Boolean(o.isCorrect ?? o.isCorrectSelection);
      const rationale = String(o.rationale || o.detailedWhy || "").trim();
      return {
        letter: LETTERS_V2[idx],
        text,
        isCorrect,
        rationale,
      };
    });
    if (parsed.some((o) => o.text.length < 3)) return null;

    // VERROU PURETÉ DES FORMATS : interdit un faux Groupage déguisé en Complément multiple / Élection / Censure
    const COMBINATION_OPTION_RE =
      /^(?:(?:les\s+(?:assertions?|propositions?|items?)\s+)?(?:(?:[1-5]|I{1,3}|IV|V|[A-E])\s*(?:,|;|\/|&|et|\+|·|•|-|\s+et\s+)\s*)+(?:[1-5]|I{1,3}|IV|V|[A-E])(?:\s+(?:seulement|uniquement|exclusivement|seules?|exactes?|vraies?))*(?:\s+sont\s+(?:exactes?|vraies?))?|(?:seule\s+(?:l['’]assertion\s+)?(?:[1-5]|I{1,3}|IV|V|[A-E])|(?:[1-5]|I{1,3}|IV|V|[A-E])\s+seule)(?:\s+est\s+(?:exacte|vraie))?|(?:autre|aucune\s+des?)\s+(?:combinaisons?|choix))\.?$/i;
    const comboOptionHits = parsed.filter((o) => COMBINATION_OPTION_RE.test(o.text.trim())).length;
    const hasEnumeratedAssertions =
      /\(\s*1\s*\)[\s\S]{2,}\(\s*2\s*\)[\s\S]{2,}\(\s*3\s*\)/.test(stem) ||
      /(?:^|\s)1[.)]\s+[\s\S]{2,}\b2[.)]\s+[\s\S]{2,}\b3[.)]\s+/.test(stem) ||
      /(?:^|\s)I[.)]\s+[\s\S]{2,}\bII[.)]\s+[\s\S]{2,}\bIII[.)]\s+/.test(stem);
    const stemAsksCombination = /quelle\s+combinaison\s+(?:est|sont)\s+(?:exacte|vraie)/i.test(stem);
    const stemHasDisguisedGroupage =
      stemAsksCombination ||
      (comboOptionHits >= 1 && hasEnumeratedAssertions) ||
      (archetype === "complement_multiple" &&
        hasEnumeratedAssertions &&
        /(?:assertions?|propositions?|items?)\s*(?:suivantes?|ci-dessous)?\s*[:.]?\s*(?:\(\s*1\s*\)|1[.)]|I[.)])/i.test(
          stem
        ));
    if (comboOptionHits >= 2 || stemHasDisguisedGroupage) {
      return null; // Rejet strict -> la passe de complétion générera un vrai QRM à 5 assertions autonomes
    }

    // Sur Complément multiple, rejeter les fragments purement numériques/codes (tout en acceptant les réponses médicales/STEM courtes comme "HbS > 80%", "FVIII", "IgG", "pH < 7,35")
    if (
      archetype === "complement_multiple" &&
      parsed.some((o) => /^(?:[1-5A-E][\s,;+&/\-]*)+$/i.test(o.text.trim()))
    ) {
      return null;
    }

    // Détection stricte anti-inversion sur Censure (4 cochées au lieu de l'unique fausse)
    if (archetype === "censure" && parsed.filter((o) => o.isCorrect).length === 4) {
      for (const o of parsed) o.isCorrect = !o.isCorrect;
    }

    const winners = parsed.filter((o) => o.isCorrect).map((o) => o.letter);
    // ZÉRO CORRUPTION : si la cardinalité est invalide, on REJETTE l'item au lieu d'inventer A !
    if (winners.length === 0) return null;
    if ((archetype === "election" || archetype === "censure") && winners.length !== 1) {
      return null;
    }

    options = parsed;
    correctLetters = winners;
  }

  const rawCase = (raw.appliedCase || raw.clinicalCase) as Record<string, unknown> | undefined;
  const appliedCase =
    rawCase && typeof rawCase === "object"
      ? {
          caseId: String(rawCase.caseId || `case_${seed}`),
          caseTitle: stripInternalEngineTokens(String(rawCase.caseTitle || conceptTag)) || conceptTag,
          mode: rawCase.mode === "isole" ? ("isole" as const) : ("progressif" as const),
          stepIndex: Math.max(1, Number(rawCase.stepIndex) || 1),
          totalSteps: Math.max(1, Number(rawCase.totalSteps) || 1),
          stepLabel: stripInternalEngineTokens(String(rawCase.stepLabel || `Étape ${Number(rawCase.stepIndex) || 1}`)),
          initialVignette: rawCase.initialVignette
            ? stripInternalEngineTokens(String(rawCase.initialVignette))
            : undefined,
          progressiveReveal: rawCase.progressiveReveal
            ? stripInternalEngineTokens(String(rawCase.progressiveReveal))
            : undefined,
        }
      : null;

  // Sanitize garanti sur TOUTES les chaînes visibles (options, rationales, groupage, jumelage, association)
  options = options.map((o) => ({
    ...o,
    text: stripInternalEngineTokens(o.text),
    rationale: stripInternalEngineTokens(o.rationale),
  }));
  if (groupageStatements) {
    groupageStatements = groupageStatements.map((g) => ({
      ...g,
      text: stripInternalEngineTokens(g.text),
    }));
  }
  if (jumelageData) {
    jumelageData = {
      ...jumelageData,
      statementOne: stripInternalEngineTokens(jumelageData.statementOne),
      statementTwo: stripInternalEngineTokens(jumelageData.statementTwo),
    };
  }
  if (matchingColumns) {
    matchingColumns = {
      ...matchingColumns,
      leftItems: matchingColumns.leftItems.map((i) => ({ ...i, text: stripInternalEngineTokens(i.text) })),
      rightItems: matchingColumns.rightItems.map((i) => ({ ...i, text: stripInternalEngineTokens(i.text) })),
    };
  }

  const candidate: NormalizedQuestionV2 = {
    id: crypto.randomUUID(),
    archetype,
    mode,
    segmentId,
    atomIds,
    cognitiveAngle,
    stem,
    conceptTag,
    options,
    correctLetters,
    groupageStatements,
    jumelageData,
    matchingColumns,
    appliedCase,
    globalExplanation: stripInternalEngineTokens(
      String(raw.globalExplanation || raw.globalSynthesis || "")
    ),
    pedagogicalHint:
      mode === "concours"
        ? null
        : raw.pedagogicalHint || raw.clinicalHint
        ? stripInternalEngineTokens(String(raw.pedagogicalHint || raw.clinicalHint))
        : null,
    pivotClues: Array.isArray(raw.pivotClues)
      ? raw.pivotClues
          .map((c) => stripInternalEngineTokens(String(c || "")))
          .filter((c) => c.length >= 2)
          .slice(0, 5)
      : undefined,
    criticalErrorFlag: Boolean(raw.criticalErrorFlag ?? raw.r2cUnacceptable),
    sourceAnchor,
    ...(sourceRef ? { sourceRef } : {}),
    rigorScore: 0,
    fingerprint: "",
  };

  const signature = buildQuestionSignatureV2(candidate);
  candidate.fingerprint = fnv1aHash(
    `${segmentId || "full"}|${atomIds.slice().sort().join("+")}|${cognitiveAngle}|${signature.slice(0, 140)}`,
    "qv2"
  );

  const rigor = evaluateQuestionRigor(candidate, courseVocabulary);
  candidate.rigorScore = rigor.score;

  return { question: candidate, rigor };
}

/**
 * Prompt de réécriture CHIRURGICALE : ne renvoie à l'IA que les 1 ou 2 items qui ont échoué
 * au verrou anti-facilité (préserve les crédits et ne régénère jamais les items déjà validés).
 */
export function buildSurgicalHardeningPromptV2(params: {
  weakItems: Array<{ question: NormalizedQuestionV2; reasons: string[] }>;
  distractorPoolAtoms: KnowledgeAtom[];
  domain: DomainProfile;
}): { systemPrompt: string; userPrompt: string } {
  const { weakItems, distractorPoolAtoms, domain } = params;
  const systemPrompt = `Tu es réviseur docimologique exigeant (${domain.disciplineLabel}).
Tu dois DURCIR et CORRIGER uniquement les QCM listés ci-dessous qui ont échoué au contrôle anti-facilité.
Corrige chaque défaut cité (longueur homogène des 5 options, distracteurs 100 % issus des puces du cours, suppression des indices gratuits et adverbes absolus asymétriques, exactitude absolue).
Retourne UNIQUEMENT { "questions": [...] } avec exactement ${weakItems.length} QCM corrigés dans le même ordre.`;

  const itemsBlock = weakItems
    .map((w, idx) => {
      const payload: Record<string, unknown> = {
        archetype: w.question.archetype,
        cognitiveAngle: w.question.cognitiveAngle,
        atomIds: w.question.atomIds,
        conceptTag: w.question.conceptTag,
        stem: w.question.stem,
        options: w.question.options,
        globalExplanation: w.question.globalExplanation,
        sourceAnchor: w.question.sourceAnchor,
      };
      if (w.question.groupageStatements?.length) {
        payload.groupageStatements = w.question.groupageStatements;
      }
      if (w.question.jumelageData) {
        payload.jumelageData = w.question.jumelageData;
      }
      if (w.question.matchingColumns) {
        const rightById = new Map(
          w.question.matchingColumns.rightItems.map((r) => [r.id.toUpperCase(), r.text])
        );
        const winnerOpt = w.question.options.find((o) => o.isCorrect);
        const pairMap = new Map<string, string>();
        for (const m of (winnerOpt?.text || "").matchAll(/([1-5])\s*[-–→]\s*([A-E])/gi)) {
          pairMap.set(m[1], m[2].toUpperCase());
        }
        payload.associationPairs = w.question.matchingColumns.leftItems.map((l, lIdx) => ({
          leftIndex: lIdx + 1,
          leftText: l.text,
          rightText:
            rightById.get(pairMap.get(l.id) || "") ||
            w.question.matchingColumns!.rightItems[lIdx]?.text ||
            "",
        }));
      }
      if (w.question.appliedCase) {
        payload.appliedCase = w.question.appliedCase;
      }
      if (w.question.pedagogicalHint !== undefined) {
        payload.pedagogicalHint = w.question.pedagogicalHint;
      }
      if (w.question.pivotClues?.length) {
        payload.pivotClues = w.question.pivotClues;
      }
      if (w.question.criticalErrorFlag) {
        payload.criticalErrorFlag = w.question.criticalErrorFlag;
      }
      return `ITEM #${idx + 1} — Défauts à corriger : ${w.reasons.join(" ; ")}\nJSON actuel : ${JSON.stringify(payload)}`;
    })
    .join("\n\n");

  const bank = distractorPoolAtoms
    .slice(0, 18)
    .map((a) => `- [${a.atomId}] ${a.concept} : ${a.coreFact.slice(0, 140)}`)
    .join("\n");

  return {
    systemPrompt,
    userPrompt: `${itemsBlock}\n\nPUCES DU COURS POUR DISTRACTEURS ENDOGÈNES :\n${bank}`,
  };
}
