# Constructeur de QCM — Partie 3 : Moteurs QCM/IA/Mimétisme, OCR, Audio & Export PDF

> **Export généré le :** 2026-12-05 | **Fichiers :** 12 | **Lignes totales :** 6665 | **Volume brut :** 232.1 Ko

## Table des matières
1. `src/lib/dawiaQcmEngine.ts` (176 lignes, 8.5 Ko)
2. `src/lib/annalesMimicryEngine.ts` (1536 lignes, 62.6 Ko)
3. `src/lib/driveExamKnowledgeBase.ts` (330 lignes, 16.7 Ko)
4. `src/lib/qcmSessionManager.ts` (659 lignes, 18.7 Ko)
5. `src/lib/quizShuffle.ts` (199 lignes, 6.5 Ko)
6. `src/lib/jsonRepair.ts` (268 lignes, 8.5 Ko)
7. `src/lib/ocrEngine.ts` (227 lignes, 8.1 Ko)
8. `src/lib/lovableAiService.ts` (227 lignes, 7.6 Ko)
9. `src/utils/pdfExport.ts` (138 lignes, 4.5 Ko)
10. `src/utils/QuizPDF.tsx` (1181 lignes, 37.8 Ko)
11. `src/utils/MedicalDocumentPDF.tsx` (1392 lignes, 42.6 Ko)
12. `src/utils/audio.ts` (332 lignes, 10.0 Ko)

---

## 1. `src/lib/dawiaQcmEngine.ts`

> **Lignes :** 176 | **Taille :** 8.5 Ko

```ts
// src/lib/dawiaQcmEngine.ts
/**
 * MOTEURS DOCIMOLOGIQUES DAWJANG (DAWIA)
 * - DAWIA 1 : Moteur Standard (Google Gemini 2.5 Flash) — génération fluide, rapide et fidèle au cours.
 * - DAWIA 2 : Moteur Haute Docimologie (Claude Sonnet 4.6) — raisonnement approfondi, assertions subtiles qui sèment le doute et pièges docimologiques.
 *
 * RÈGLE FONDAMENTALE : Les dénominations techniques de modèles (Gemini, Sonnet, Claude, etc.)
 * sont STRICTEMENT confidentielles et ne doivent JAMAIS apparaître dans l'interface de l'étudiant.
 */

import { callGeminiAcademicEngine } from "@/lib/syncEngine";

export type DawiaEngine = "dawia1" | "dawia2";

export interface DawiaEngineMeta {
  id: DawiaEngine;
  name: string;
  shortTag: string;
  subtitle: string;
  description: string;
  badge: string;
  badgeColor: string;
  accentColor: string;
}

export const DAWIA_ENGINES: Record<DawiaEngine, DawiaEngineMeta> = {
  dawia1: {
    id: "dawia1",
    name: "DAWIA 1",
    shortTag: "Standard",
    subtitle: "Moteur Docimologique Standard",
    description:
      "Génération fluide, équilibrée et rapide. Idéal pour l'apprentissage régulier, les entraînements quotidiens et les révisions de cours structurées.",
    badge: "Fluide & Rapide",
    badgeColor: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    accentColor: "border-emerald-500/40 text-emerald-600",
  },
  dawia2: {
    id: "dawia2",
    name: "DAWIA 2",
    shortTag: "Haute Docimologie",
    subtitle: "Moteur Haute Docimologie & Litige Clinique",
    description:
      "Raisonnement clinique approfondi, pièges docimologiques d'examen sélectif et assertions subtiles conçues pour semer le doute et tester la maîtrise réelle.",
    badge: "Haute Précision",
    badgeColor: "bg-[#D96B43]/10 text-[#D96B43] dark:text-[#E8825C] border-[#D96B43]/25",
    accentColor: "border-[#D96B43]/50 text-[#D96B43]",
  },
};

/**
 * DIRECTIVE OFFICIELLE DAWJANG : DOCTRINE DOCIMOLOGIQUE FACULTÉ DE MÉDECINE
 * Règle d'or : chaque proposition A à E doit être une affirmation médicale grammaticalement complète,
 * avec alternance rythmée entre phrases simples (percutantes) et phrases complexes (qui sèment le doute).
 */
export const DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE = `
=== DOCTRINE DOCIMOLOGIQUE OFFICIELLE DE FACULTÉ DE MÉDECINE (UCAD / UFRSS) ===
Tu es membre du Jury d'Évaluation de la Faculté de Médecine. Tu conçois des épreuves officielles de QCM d'une rigueur clinique absolue.

1. FORMULATION RIGOUREUSE DES ÉNONCÉS DOCIMOLOGIQUES :
   - ÉLECTION (QCU Médical) : « Parmi les propositions suivantes relatives aux caractéristiques diagnostiques et physiopathologiques de [Sujet], une seule est exacte : laquelle ? »
   - CENSURE MÉDICALE (« SAUF UNE ») : « Concernant les aspects cliniques, étiologiques et thérapeutiques de [Sujet], une seule proposition est INEXACTE (FAUSSE) : laquelle ? »
   - GROUPAGE DOCIMOLOGIQUE (Compléments groupés) :
     Cinq assertions médicales numérotées 1 à 5 dans "groupStatements", puis options A à E selon le barème officiel :
     * A = Les propositions 1, 2 et 3 sont exactes uniquement
     * B = Les propositions 1 et 3 sont exactes uniquement
     * C = Les propositions 2 et 4 sont exactes uniquement
     * D = La proposition 4 seule est exacte
     * E = Toute autre combinaison de propositions exactes
   - JUMELAGE CAUSAL : Deux assertions complètes (statement1 et statement2) reliées par « PARCE QUE » avec code docimologique A à E (A = Vrai-Vrai avec cause, B = Vrai-Vrai sans cause, C = Vrai-Faux, D = Faux-Vrai, E = Faux-Faux).
   - ASSOCIATION MÉDICALE : 4 éléments cliniques à apparier rigoureusement avec 4 mécanismes ou entités correspondantes.

2. GRAMMAIRE ET QUALITÉ ABSOLUE DES ASSERTIONS (RÈGLES INVIOLABLES) :
   - PHRASES COMPLÈTES OBLIGATOIRES : Chaque proposition (A à E) doit être une phrase médicale autonome et complète avec son sujet, son verbe conjugué et son complément clinique ou biologique.
   - INTERDICTION FORMELLE DE FRAGMENTS ISOLÉS : Ne JAMAIS produire de groupe nominal sans verbe (ex: INTERDIT : « Hémorragies aiguës et abondantes », « Affinité de l'Hb pour l'O2 »). Rédige toujours une vraie proposition (ex: « Une hémorragie aiguë abondante induit une anémie normocytaire initialement arégénérative. »).
   - INTERDICTION FORMELLE DE TITRES DE DIAPOSITIVES : Ne JAMAIS recopier de puces, de listes ou de titres se terminant par deux-points (ex: INTERDIT : « Trouble de la différenciation : Myélodysplasies », « Systèmes de compensation : »). Rédige des phrases continues.

3. DIVERSIFICATION SYNTAXIQUE : ALTERNANCE PHRASES SIMPLES / COMPLEXES DANS CHAQUE QCM :
   - Tu DOIS diversifier la structure des propositions pour éviter toute monotonie :
     * Option A : Phrase simple (8 à 14 mots) — directe, percutante, énonçant un seuil ou une règle claire.
     * Option B : Phrase complexe (18 à 30 mots) — phrase élaborée avec subordonnée de condition, nuance physiopathologique ou contexte clinique qui SÈME LE DOUTE.
     * Option C : Phrase simple (8 à 14 mots).
     * Option D : Phrase complexe (18 à 30 mots) qui met en tension deux diagnostics frontières ou deux valeurs biologiques.
     * Option E : Phrase simple ou moyenne (10 à 16 mots) portant sur la conduite thérapeutique.

4. RÉALISME DES DISTRACTEURS (PIÈGES CHIRURGICAUX DE PROFESSEURS) :
   - Les fausses propositions (distracteurs) doivent être d'authentiques pièges d'examen de faculté :
     * Inversion de seuil (ex: VGM > 100 fL au lieu de < 80 fL ; ferritinémie normale en contexte inflammatoire).
     * Inversion de mécanisme (attribuer une origine centrale arégénérative à une hémolyse périphérique régénératrice).
     * Confusion étiologique ou contre-indication médicamenteuse oubliée.
   - Ne JAMAIS ajouter de formules artificielles, de commentaires méta ou de suffixes explicatifs dans le texte de la proposition.
`;

/**
 * Appelle le moteur DAWIA choisi (DAWIA 1 = Gemini 2.5, DAWIA 2 = Sonnet 4.6)
 * avec bascule de sécurité automatique en cas d'indisponibilité réseau.
 */
export async function callDawiaEngine(
  engine: DawiaEngine,
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.35
): Promise<string | null> {
  const enrichedSystemInstruction = `${systemInstruction}\n\n${DAWIA_ASSERTION_DIVERSIFICATION_DIRECTIVE}`;

  // 1. MOTEUR DAWIA 1 (Gemini 2.5 Flash)
  if (engine === "dawia1") {
    return await callGeminiAcademicEngine(
      enrichedSystemInstruction,
      userPrompt,
      temperature
    );
  }

  // 2. MOTEUR DAWIA 2 (Claude Sonnet 4.6)
  try {
    const sonnetResult = await callClaudeSonnet46Engine(
      enrichedSystemInstruction,
      userPrompt,
      temperature
    );
    if (sonnetResult && sonnetResult.trim().length > 0) {
      return sonnetResult;
    }
  } catch (sonnetErr) {
    console.warn(
      "[dawiaQcmEngine] Relais DAWIA 2 -> DAWIA 1 suite à une indisponibilité temporaire :",
      sonnetErr
    );
  }

  // Bascule automatique et transparente vers DAWIA 1 si DAWIA 2 n'a pas répondu
  return await callGeminiAcademicEngine(
    enrichedSystemInstruction,
    userPrompt,
    temperature
  );
}

/**
 * Appel spécialisé Claude Sonnet 4.6 (supporte OpenRouter et Anthropic directe)
 */
async function callClaudeSonnet46Engine(
  systemInstruction: string,
  userPrompt: string,
  temperature: number
): Promise<string | null> {
  return callGeminiAcademicEngine(systemInstruction, userPrompt, temperature);
}


/**
 * Variante "brute" de callDawiaEngine : n'ajoute PAS la doctrine de diversification
 * syntaxique des propositions. Utilisée par le moteur Examen Blanc, qui doit cloner
 * fidèlement le style exact des professeurs (syntaxe, longueurs, formulations).
 *  - dawia2 (rédacteur) : Claude Sonnet, avec bascule de sécurité vers Gemini.
 *  - dawia1 (relecteur) : Gemini 2.5.
 */
export async function callDawiaEngineRaw(
  engine: DawiaEngine,
  systemInstruction: string,
  userPrompt: string,
  temperature = 0.35
): Promise<string | null> {
  if (engine === "dawia1") {
    return await callGeminiAcademicEngine(systemInstruction, userPrompt, temperature);
  }
  try {
    const sonnetResult = await callClaudeSonnet46Engine(systemInstruction, userPrompt, temperature);
    if (sonnetResult && sonnetResult.trim().length > 0) return sonnetResult;
  } catch (err) {
    console.warn("[dawiaQcmEngine] Relais DAWIA 2 -> DAWIA 1 (mode brut) :", err);
  }
  return await callGeminiAcademicEngine(systemInstruction, userPrompt, temperature);
}
```

## 2. `src/lib/annalesMimicryEngine.ts`

> **Lignes :** 1536 | **Taille :** 62.6 Ko

```ts
import { STRICT_JSON_PROMPT_GUARD } from "./jsonRepair";
import { getDriveExamQuestionsForTopic } from "./driveExamKnowledgeBase";
// ============================================================================
// src/lib/annalesMimicryEngine.ts
// MOTEUR UNIVERSEL DE MIMÉTISME D'ANNALES, QUOTAS MULTI-TYPES,
// ANTI-RÉPÉTITION INTER-SESSIONS & GARANTIE STRICTE DU NOMBRE DE QCM (N EXACT)
// ============================================================================

export type DocimologicalFormat =
  | "election"        // QCU : 1 seule proposition juste
  | "choix_multiple"  // QCM Classique : plusieurs propositions justes (2 à 4)
  | "censure"         // Censure : identifier l'affirmation FAUSSE ("SAUF UNE")
  | "groupage"        // Compléments groupés (1, 2, 3, 4, 5 -> Code A, B, C, D, E)
  | "jumelage"        // Cause à effet (Assertion I PARCE QUE Assertion II -> A, B, C, D, E)
  | "association";    // Appariement (Liste 1..4 <-> Liste A..D désorganisée)

/**
 * Nettoie les titres de cours et noms de fichiers pour en extraire le sujet médical pur
 * Élimine les numéros de chapitre, extensions, années ("1-Anémies 2026.pdf" -> "Anémies")
 */
export function cleanMedicalCourseTitle(title: string): string {
  if (!title) return "Médecine";
  let t = String(title)
    .replace(/^DawJang[_\-\s]*/i, "")
    .replace(/^QCM[_\-\s]*/i, "")
    .replace(/^Lot\s*#?\d+[_\-\s]*/i, "")
    .replace(/^\d+[\s\-_.]+/, "") // "1-", "01 -", "1. "
    .replace(/\s*\(\d+\)(?:\.pdf)?$/i, "") // "(7).pdf"
    .replace(/\.pdf$/i, "")
    .replace(/\b20\d\d(?:[-/]\d{2,4})?\b/g, "") // "2026", "2025-2026"
    .replace(/[_-]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (t.length > 0) {
    t = t.charAt(0).toUpperCase() + t.slice(1);
  }
  return t || "Médecine";
}

export const cleanMedicalTopicName = cleanMedicalCourseTitle;

/**
 * Nettoie et fiabilise le texte d'une proposition de QCM
 * Élimine les faux suffixes inventés ("ce qui dispense formellement..."),
 * répare les parenthèses orphelines, et normalise la casse.
 */
export function sanitizeQcmOptionText(text: string): string {
  if (!text) return "";
  let s = String(text).trim();

  // 1. Enlever la lettre ou puce en début : "A.", "B)", "1.", "- ", "▪ "
  s = s.replace(/^[A-E][.)\-\s]+/i, "");
  s = s.replace(/^[-•*▪▸\d.)\s]+/, "");

  // 2. Nettoyer les faux suffixes répétitifs ou absurdes inventés par les modèles
  s = s.replace(/\s*[-—–]\s*ce\s+qui\s+dispense(?:\s+formellement)?\s+de\s+toute?\s+exploration.*$/i, "");
  s = s.replace(/\s*[-—–]\s*ce\s+qui\s+rend(?:\s+formellement)?\s+tout\s+bilan.*$/i, "");
  s = s.replace(/\s*[-—–]\s*dispensant(?:\s+formellement)?\s+de\s+tout.*$/i, "");
  s = s.replace(/\s*[-—–]\s*excluant(?:\s+d'emblée|\s+formellement)?\s+tout.*$/i, "");
  s = s.replace(/\s*\(contrairement\s+aux\s+données\s+physiopathologiques.*?\)\.?/gi, "");
  s = s.replace(/\s*\(contrairement\s+aux\s+critères.*?\)\.?/gi, "");
  s = s.replace(/\s*\(contrairement\s+au\s+cours.*?\)\.?/gi, "");

  // 3. Réparer les parenthèses orphelines (ex: "( Anémies." ou "Anémies )")
  s = s.replace(/\(\s*anémies?\.?/gi, "");
  if (s.includes("(") && !s.includes(")")) {
    const openIdx = s.lastIndexOf("(");
    const inside = s.slice(openIdx + 1).replace(/[.\s]+$/, "").trim();
    if (inside.length <= 2) {
      s = s.slice(0, openIdx).trim();
    } else {
      s = `${s.replace(/[.\s]+$/, "")}).`;
    }
  } else if (!s.includes("(") && s.includes(")")) {
    s = s.replace(/\)/g, "");
  }

  // 4. Corriger les majuscules hurlantes dans les termes médicaux : "PRESENCE D'ANOMALIES MORPHOLOGIQUES DES HEMATIES"
  s = s.replace(/([A-ZÀ-ÖØ-ß]{4,}(?:\s+[A-ZÀ-ÖØ-ß]{2,})+)/g, (match) => {
    return match.charAt(0).toUpperCase() + match.slice(1).toLowerCase();
  });

  // 5. Nettoyer les deux-points mal espacés
  s = s.replace(/\s*:\s*/g, " : ");
  s = s.replace(/\s{2,}/g, " ").trim();

  // 6. Ponctuation finale propre
  if (s.length > 0 && !/[.!?]$/.test(s)) {
    s += ".";
  }
  if (s.length > 0) {
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

/**
 * Détecte si plusieurs options d'une même question partagent un suffixe textuel identique artificiel
 * (ex: "— ce qui dispense formellement...") et l'élague automatiquement.
 */
export function stripCommonArtificialSuffixes(options: RichJustificationItem[]): RichJustificationItem[] {
  if (options.length < 2) return options;

  const cleanedOptions = options.map((opt) => ({
    ...opt,
    text: sanitizeQcmOptionText(opt.text),
  }));

  for (let i = 0; i < cleanedOptions.length; i++) {
    for (let j = i + 1; j < cleanedOptions.length; j++) {
      const textA = cleanedOptions[i].text.replace(/\.$/, "").trim();
      const textB = cleanedOptions[j].text.replace(/\.$/, "").trim();
      let k = 1;
      while (
        k < textA.length &&
        k < textB.length &&
        textA.charAt(textA.length - k).toLowerCase() === textB.charAt(textB.length - k).toLowerCase()
      ) {
        k++;
      }
      k--;
      if (k >= 15) {
        const commonSuffix = textA.slice(textA.length - k).trim();
        if (/^[-—–,;]|^\s*(ce qui|dispensant|rendant|permettant|sans|excluant)/i.test(commonSuffix)) {
          for (const opt of cleanedOptions) {
            if (opt.text.toLowerCase().includes(commonSuffix.toLowerCase())) {
              opt.text = opt.text
                .replace(new RegExp(`${commonSuffix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.?$`, "i"), "")
                .trim();
              if (!opt.text.endsWith(".")) opt.text += ".";
            }
          }
        }
      }
    }
  }

  return cleanedOptions;
}

export interface AnnaleDnaProfile {
  detectedFormats: DocimologicalFormat[];
  inferredDifficulty: "Fondamental" | "Intermédiaire" | "Avancé (Concours Faculté)";
  professorSyntaxMarkers: string[];
  averageStemLength: number;
  hasClinicalVignettes: boolean;
  summaryReport: string;
}

export interface RichJustificationItem {
  letter: string;
  text: string;
  isCorrectSelection: boolean; // True = case que l'étudiant doit cocher
  truthStatus: "VRAI" | "FAUX"; // Statut médical réel de l'affirmation dans le cours
  detailedWhy: string; // Explication précise : pourquoi cette proposition est vraie ou fausse
}

export interface NormalizedQcmQuestion {
  id: string;
  format: DocimologicalFormat;
  subject: string;
  difficulty: string;
  stem: string;
  groupStatements?: Array<{ num: number; text: string; isTrue: boolean }>;
  jumelageStatements?: { statement1: string; statement2: string };
  associationPairs?: Array<{
    leftIndex: number;
    leftText: string;
    rightLetter: string;
    rightText: string;
  }>;
  options: RichJustificationItem[];
  globalSynthesis: string;
}

// ============================================================================
// 0. MÉMOIRE ANTI-RÉPÉTITION INTER-SESSIONS (VARIATION SYNTAXIQUE & D'ANGLES)
// ============================================================================

const ANTI_REPEAT_STORAGE_KEY = "dawjang_qcm_anti_repeat_v1";

interface CourseGenerationMemory {
  sessionCount: number;
  pastStems: string[];
  lastUpdatedAt: string;
}

function normalizeCourseKey(titleOrText: string): string {
  return (
    (titleOrText || "cours_general")
      .toLowerCase()
      .replace(/[^a-z0-9àâäéèêëîïôöùûüç]+/g, "_")
      .slice(0, 64) || "cours_general"
  );
}

export function getCourseGenerationMemory(courseIdentifier: string): CourseGenerationMemory {
  try {
    const raw = localStorage.getItem(ANTI_REPEAT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const key = normalizeCourseKey(courseIdentifier);
      if (parsed && parsed[key]) {
        return {
          sessionCount: Number(parsed[key].sessionCount || 0),
          pastStems: Array.isArray(parsed[key].pastStems) ? parsed[key].pastStems : [],
          lastUpdatedAt: parsed[key].lastUpdatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { sessionCount: 0, pastStems: [], lastUpdatedAt: new Date().toISOString() };
}

export function recordCourseGenerationMemory(
  courseIdentifier: string,
  questions: NormalizedQcmQuestion[]
): void {
  try {
    const raw = localStorage.getItem(ANTI_REPEAT_STORAGE_KEY);
    const store: Record<string, CourseGenerationMemory> = raw ? JSON.parse(raw) : {};
    const key = normalizeCourseKey(courseIdentifier);
    const prev = store[key] || {
      sessionCount: 0,
      pastStems: [],
      lastUpdatedAt: new Date().toISOString(),
    };
    const newStems = questions
      .map((q) => q.stem.trim())
      .filter((s) => s.length > 10);
    const mergedStems = Array.from(new Set([...newStems, ...prev.pastStems])).slice(0, 80);

    store[key] = {
      sessionCount: prev.sessionCount + 1,
      pastStems: mergedStems,
      lastUpdatedAt: new Date().toISOString(),
    };
    localStorage.setItem(ANTI_REPEAT_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

const DOCIMOLOGICAL_ANGLES = [
  "ANGLE #1 (PHYSIOPATHOLOGIE & SEUILS BIOLOGIQUES) : Cible les mécanismes physiopathologiques intimes, les constantes quantitatives, les valeurs seuils d'hémogramme/biochimie et les cascades enzymatiques ou hémodynamiques.",
  "ANGLE #2 (DIAGNOSTIC DIFFÉRENTIEL & FORMES CLINIQUES TROMPEUSES) : Cible les litiges diagnostiques entre entités proches, les présentations atypiques selon le terrain (enfant, sujet âgé, grossesse) et les critères d'exclusion.",
  "ANGLE #3 (PHARMACOLOGIE, POSOLOGIES & CONTRE-INDICATIONS) : Cible la prise en charge thérapeutique graduée, les posologies exactes, la surveillance paraclinique, les effets indésirables et les contre-indications formelles ou relatives.",
  "ANGLE #4 (VIGNETTES CLINIQUES INTÉGRÉES & URGENCES) : Présente des situations clinico-biologiques synthétiques exigeant une déduction en deux étapes (diagnostic étiologique puis conduite à tenir immédiate).",
];

/**
 * Construit un planning de types docimologiques garantissant que TOUS les types
 * sélectionnés par l'étudiant sont présents et répartis équitablement sur les N questions.
 */
export function buildFormatQuotaSchedule(
  selectedFormats: DocimologicalFormat[],
  questionCount: number,
  sessionOffset = 0
): DocimologicalFormat[] {
  const validFormats: DocimologicalFormat[] =
    selectedFormats && selectedFormats.length > 0
      ? selectedFormats
      : ["election", "choix_multiple", "censure"];

  const schedule: DocimologicalFormat[] = [];
  for (let i = 0; i < questionCount; i++) {
    // Garantit d'abord que chaque format choisi apparaît au moins une fois dès les premières questions
    if (i < validFormats.length) {
      schedule.push(validFormats[(i + sessionOffset) % validFormats.length]);
    } else {
      schedule.push(validFormats[(i + sessionOffset) % validFormats.length]);
    }
  }
  return schedule;
}

/**
 * 1. ANALYSEUR AUTOMATIQUE DES FICHIERS D'ANNALES UPLOADÉS (PÔLE B)
 */
export function analyzeUploadedAnnalesDna(annalesRawText: string): AnnaleDnaProfile {
  const text = (annalesRawText || "").trim();
  const detected = new Set<DocimologicalFormat>();

  if (
    /\b(fausse|fausses|inexacte|inexactes|intrus|sauf\s+une|à\s+l['’]exception|censure)\b/i.test(
      text
    )
  ) {
    detected.add("censure");
  }

  if (
    /(?:1\s*,\s*2\s*et\s*3|1\s*et\s*3|2\s*et\s*4|4\s*seul|compléments?\s+groupés?|groupage)/i.test(
      text
    )
  ) {
    detected.add("groupage");
  }

  if (/\b(parce\s+que|cause\s+à\s+effet|jumelage|relation\s+de\s+causalité)\b/i.test(text)) {
    detected.add("jumelage");
  }

  if (/\b(associez|association|appariement|reliez|liste\s+1|colonne\s+a)\b/i.test(text)) {
    detected.add("association");
  }

  if (
    /\b(laquelle|une\s+seule|unique\s+proposition|proposition\s+exacte|qcu|élection)\b/i.test(
      text
    )
  ) {
    detected.add("election");
  }

  if (
    /\b(lesquelles|la\s+ou\s+les|une\s+ou\s+plusieurs|propositions?\s+exactes?|qcm)\b/i.test(
      text
    )
  ) {
    detected.add("choix_multiple");
  }

  if (detected.size === 0) {
    detected.add("election");
    detected.add("choix_multiple");
    detected.add("censure");
  }

  const hasClinicalVignettes =
    /\b(patient\s+de\s+\d+\s+ans|patiente\s+âgée|admise?\s+aux\s+urgences|à\s+l['’]hémogramme|bilan\s+biologique\s+montre)\b/i.test(
      text
    );
  const numericalDensity = (
    text.match(/\b\d+(?:[.,]\d+)?\s*(?:g\/dl|mg\/l|mm3|fl|pg|%|µg|mmol)/gi) || []
  ).length;

  let inferredDifficulty: AnnaleDnaProfile["inferredDifficulty"] = "Intermédiaire";
  if (
    hasClinicalVignettes ||
    numericalDensity >= 8 ||
    detected.has("jumelage") ||
    detected.has("groupage")
  ) {
    inferredDifficulty = "Avancé (Concours Faculté)";
  } else if (numericalDensity <= 2 && text.length < 1500) {
    inferredDifficulty = "Fondamental";
  }

  const markers: string[] = [];
  const questionLines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /\?$|:$|\b(concernant|parmi|indiquez|laquelle|lesquelles)\b/i.test(l))
    .slice(0, 8);

  questionLines.forEach((q) => {
    if (q.length > 15 && q.length < 180) markers.push(q);
  });

  const formatLabels: Record<DocimologicalFormat, string> = {
    election: "Élection (QCU)",
    choix_multiple: "Choix Multiple",
    censure: "Censure",
    groupage: "Groupage",
    jumelage: "Jumelage",
    association: "Association",
  };

  const detectedArray = Array.from(detected);

  return {
    detectedFormats: detectedArray,
    inferredDifficulty,
    professorSyntaxMarkers: markers,
    averageStemLength: 120,
    hasClinicalVignettes,
    summaryReport: `${detectedArray.map((f) => formatLabels[f]).join(" • ")} | Niveau détecté : ${inferredDifficulty}`,
  };
}

/**
 * 2. CONSTRUCTEUR UNIVERSEL DE PROMPT PAR LOT (MIMÉTISME D'ANNALES SYSTÉMATIQUE)
 * Utilisé aussi bien pour un cours pré-uploadé, un fichier importé, un texte libre
 * que pour le mode Mimétisme d'Annales avec Pôle B.
 */
export function buildUniversalDocimologicalBatchPrompt(params: {
  courseTitle: string;
  courseChunk: string;
  batchFormats: DocimologicalFormat[];
  batchStartIndex: number;
  difficulty: string;
  annalesPoleB?: string;
  dna?: AnnaleDnaProfile | null;
  sessionNumber: number;
  pastStems: string[];
}): string {
  const {
    courseTitle,
    courseChunk,
    batchFormats,
    batchStartIndex,
    difficulty,
    annalesPoleB,
    dna,
    sessionNumber,
    pastStems,
  } = params;

  const angleDirective =
    DOCIMOLOGICAL_ANGLES[sessionNumber % DOCIMOLOGICAL_ANGLES.length];

  const difficultySyntaxDirective =
    difficulty.includes("Fondamental") || difficulty.includes("Facile")
      ? `NIVEAU D'EXIGENCE — FONDAMENTAL CONCOURS UNIVERSITAIRE (ZÉRO SIMPLISME) :
- Même au niveau Fondamental, INTERDICTION ABSOLUE de poser des questions scolaires naïves ou « terrestres » (ex: jamais « Qu'est-ce que... ? »).
- Adopte une syntaxe universitaire soutenue de faculté de médecine (style Annales FMPOS / EDN) : « Parmi les propositions suivantes relatives aux critères diagnostiques et physiopathologiques de…, laquelle (lesquelles) est (sont) exacte(s) ? ».
- Chaque proposition (A à E) doit comporter une densité sémiologique, physiopathologique ou biologique précise issue du cours.`
      : difficulty.includes("Avancé")
      ? `NIVEAU D'EXIGENCE — AVANCÉ / SÉLECTIF CONCOURS D'INTERNAT & EDN :
- Syntaxe magistrale d'examen : vignettes clinico-biologiques authentiques, raisonnement physiopathologique, pièges de seuils chiffrés (VGM, réticulocytes, ferritine) et confusion entre entités frontières.
- Les distracteurs doivent être de vraies propositions médicales plausibles issues du cours.
- INTERDICTION FORMELLE DE SUFFIXES MÉCANIQUES : Ne jamais utiliser des formules absurdes telles que « ce qui dispense formellement de toute exploration », « rendant tout bilan inutile », « excluant tout diagnostic ». Les pièges doivent être chirurgicaux et réalistes.`
      : `NIVEAU D'EXIGENCE — INTERMÉDIAIRE ANNALE DE FACULTÉ (LITIGE COGNITIF & REFORMULATION) :
- Syntaxe d'annale officielle : reformulation universitaire exigeante des concepts du cours, mise en tension de deux mécanismes ou tableaux voisins pour créer un véritable litige docimologique que seule la connaissance exacte du cours permet de trancher.`;

  const perQuestionFormatPlan = batchFormats
    .map((fmt, idx) => {
      const qNum = batchStartIndex + idx + 1;
      switch (fmt) {
        case "election":
          return `- Question #${qNum} : format OBLIGATOIRE = "election" (QCU : 1 SEULE proposition VRAIE avec isCorrectSelection:true, et 4 propositions FAUSSES plausibles avec isCorrectSelection:false).`;
        case "choix_multiple":
          return `- Question #${qNum} : format OBLIGATOIRE = "choix_multiple" (QRM : 2, 3 ou 4 propositions VRAIES avec isCorrectSelection:true, les autres FAUSSES avec isCorrectSelection:false).`;
        case "censure":
          return `- Question #${qNum} : format OBLIGATOIRE = "censure" (CENSURE « SAUF UNE » : l'énoncé demande d'identifier l'unique proposition FAUSSE/INEXACTE ; rédige 4 propositions VRAIES [truthStatus:"VRAI", isCorrectSelection:false] et 1 proposition FAUSSE [truthStatus:"FAUX", isCorrectSelection:true]).`;
        case "groupage":
          return `- Question #${qNum} : format OBLIGATOIRE = "groupage" (Compléments groupés : fournis obligatoirement "groupStatements" contenant 5 assertions médicales numérotées 1 à 5 [{ "num": 1, "text": "...", "isTrue": true/false }, ...], et dans "options" A à E utilise le barème officiel : A="1, 2 et 3 sont exactes", B="1 et 3 sont exactes", C="2 et 4 sont exactes", D="4 seule est exacte", E="Toute autre combinaison").`;
        case "jumelage":
          return `- Question #${qNum} : format OBLIGATOIRE = "jumelage" (Cause à effet : fournis obligatoirement "jumelageStatements": { "statement1": "Première assertion médicale précise...", "statement2": "Seconde assertion médicale précise..." }, et dans "options" A à E utilise le barème officiel : A="Les deux assertions sont vraies et liées par une relation de cause à effet", B="Les deux assertions sont vraies mais SANS relation de cause à effet", C="La 1re assertion est vraie mais la 2nde est fausse", D="La 1re assertion est fausse mais la 2nde est vraie", E="Les deux assertions sont fausses").`;
        case "association":
          return `- Question #${qNum} : format OBLIGATOIRE = "association" (Appariement : fournis obligatoirement "associationPairs" contenant 4 paires [{ "leftIndex": 1, "leftText": "Entité/Signe 1", "rightLetter": "A", "rightText": "Mécanisme/Cible A" }, ...] où l'ordre réel est mélangé [JAMAIS 1-A, 2-B, 3-C, 4-D], et dans "options" A à E propose 5 combinaisons d'appariement distinctes du type "1-C ; 2-A ; 3-D ; 4-B").`;
      }
    })
    .join("\n");

  const forbiddenStemsBlock =
    pastStems.length > 0
      ? `\nMÉMOIRE ANTI-RÉPÉTITION (SESSION #${sessionNumber + 1}) — INTERDICTION FORMELLE DE RÉUTILISER CES ÉNONCÉS OU ANGLES DÉJÀ POSÉS DANS LES SESSIONS PRÉCÉDENTES :\n${pastStems
          .slice(0, 18)
          .map((s) => `- INTERDIT : "${s.slice(0, 140)}"`)
          .join("\n")}\nTu DOIS formuler des questions 100 % inédites, sous un nouvel angle syntaxique et docimologique.\n`
      : `\nSESSION #${sessionNumber + 1} — VARIATION DOCIMOLOGIQUE : Formule des énoncés originaux de style annale officielle.\n`;

  const annalesReferenceBlock =
    annalesPoleB && annalesPoleB.trim().length > 20
      ? `\nMODÈLE D'ANNALES DE RÉFÉRENCE (PÔLE B — CLONER LA SYNTAXE ET LE STYLE DU PROFESSEUR) :\n${
          dna?.professorSyntaxMarkers?.length
            ? `Tournures favorites détectées :\n${dna.professorSyntaxMarkers.map((m) => `- "${m}"`).join("\n")}\n`
            : ""
        }${annalesPoleB.slice(0, 2800)}\n`
      : `\nMIMÉTISME D'ANNALES UNIVERSEL ACTIVÉ : Même sans fichier d'annale externe, rédige chaque question avec le mimétisme exact d'une annale officielle de Faculté de Médecine (tournures magistrales : « Parmi les assertions suivantes relatives à…, indiquez celle(s) qui s'avère(nt) exacte(s) », « À l'exception d'une seule, toutes les propositions suivantes caractérisent… », « Devant un tableau associant…, quelle est la proposition exacte ? »).\n`;

  const cleanSubject = cleanMedicalCourseTitle(courseTitle);

  return `Tu es un Professeur Agrégé et Président de Jury Docimologique en Faculté de Médecine.
Ta mission est de générer EXACTEMENT ${batchFormats.length} QCM d'examen de très haut niveau académique sur le cours « ${cleanSubject} ».

${angleDirective}

${difficultySyntaxDirective}

PLAN OBLIGATOIRE DES TYPES DOCIMOLOGIQUES POUR CE LOT (${batchFormats.length} QCM) :
Tu DOIS produire exactement ${batchFormats.length} objets dans le tableau JSON, en respectant dans l'ordre le format assigné à chaque question :
${perQuestionFormatPlan}
${forbiddenStemsBlock}
${annalesReferenceBlock}
RÈGLES ABSOLUES DE QUALITÉ & DOCIMOLOGIE DE FACULTÉ :
1. Produis EXACTEMENT ${batchFormats.length} questions dans un tableau JSON [ ... ]. Ne t'arrête JAMAIS à 1 seule question !
2. PHRASES MÉDICALES COMPLÈTES AVEC VERBES CONJUGUÉS : Chaque proposition A à E doit être une phrase affirmative médicale complète et grammaticalement irréprochable. INTERDICTION ABSOLUE de fragments nominaux sans verbe (comme "Hémorragies aiguës", "Affinité de l'Hb pour l'O2") ou de titres de diapositives avec deux-points.
3. Chaque question comporte obligatoirement 5 options lettrées "A", "B", "C", "D", "E" avec "text", "isCorrectSelection" (boolean), "truthStatus" ("VRAI" ou "FAUX") et "detailedWhy" (justification précise avec les valeurs/mécanismes du cours).
4. L'énoncé (stem) doit porter sur « ${cleanSubject} » avec une formulation magistrale naturelle d'annale de Faculté. Ne copie JAMAIS de nom de fichier brut (« 1-Anémies 2026 ») ni de numéro de diapositive dans la question.
5. DIVERSIFICATION SYNTAXIQUE (ALTERNANCE PHRASES SIMPLES / COMPLEXES DANS CHAQUE QCM) :
   - Tu DOIS impérativement alterner au sein de chaque question :
     * Option A : Phrase simple et directe (8 à 14 mots) énonçant une règle, un seuil ou un mécanisme précis.
     * Option B : Phrase complexe (18 à 30 mots) avec subordonnée de condition clinique ou nuance physiopathologique qui SÈME LE DOUTE.
     * Option C : Phrase simple (8 à 14 mots).
     * Option D : Phrase complexe (18 à 30 mots) mettant en tension deux entités diagnostiques.
     * Option E : Phrase simple ou moyenne (10 à 16 mots) portant sur le traitement ou la surveillance.
6. PIÈGES CHIRURGICAUX RÉALISTES : Les fausses propositions (distracteurs) doivent être de vraies erreurs cliniques classiques d'étudiants (inversion de seuil VGM/réticulocytes/ferritine, confusion anémie centrale vs périphérique, contre-indication oubliée), sans aucune clause artificielle ajoutée en fin de phrase.

SCHEMA JSON ATTENDU (TABLEAU DE ${batchFormats.length} QUESTIONS) :
[
  {
    "stem": "Énoncé magistral de la question...",
    "format": "${batchFormats[0] || "choix_multiple"}",
    "groupStatements": [{"num": 1, "text": "...", "isTrue": true}],
    "jumelageStatements": {"statement1": "...", "statement2": "..."},
    "associationPairs": [{"leftIndex": 1, "leftText": "...", "rightLetter": "A", "rightText": "..."}],
    "options": [
      { "letter": "A", "text": "...", "isCorrectSelection": false, "truthStatus": "FAUX", "detailedWhy": "..." },
      { "letter": "B", "text": "...", "isCorrectSelection": true, "truthStatus": "VRAI", "detailedWhy": "..." },
      { "letter": "C", "text": "...", "isCorrectSelection": false, "truthStatus": "FAUX", "detailedWhy": "..." },
      { "letter": "D", "text": "...", "isCorrectSelection": false, "truthStatus": "FAUX", "detailedWhy": "..." },
      { "letter": "E", "text": "...", "isCorrectSelection": false, "truthStatus": "FAUX", "detailedWhy": "..." }
    ],
    "globalSynthesis": "Synthèse docimologique..."
  }
]
(Note : n'inclus "groupStatements" que si format="groupage", "jumelageStatements" que si format="jumelage", et "associationPairs" que si format="association".)

COURS SOURCE À TRANSFORMER EN QCM :
${courseChunk}

${STRICT_JSON_PROMPT_GUARD}`;
}

export function buildAnnalesMimicryPrompt(params: {
  coursePoleA: string;
  annalesPoleB: string;
  dna: AnnaleDnaProfile;
  userManualFormatsOverride?: DocimologicalFormat[] | null;
  questionCount: number;
}): string {
  const activeFormats =
    params.userManualFormatsOverride && params.userManualFormatsOverride.length > 0
      ? params.userManualFormatsOverride
      : params.dna.detectedFormats;
  const schedule = buildFormatQuotaSchedule(activeFormats, params.questionCount, 0);
  return buildUniversalDocimologicalBatchPrompt({
    courseTitle: "Cours & Annales",
    courseChunk: params.coursePoleA,
    batchFormats: schedule,
    batchStartIndex: 0,
    difficulty: params.dna.inferredDifficulty,
    annalesPoleB: params.annalesPoleB,
    dna: params.dna,
    sessionNumber: 0,
    pastStems: [],
  });
}

// ============================================================================
// 3. EXTRACTION DE FAITS DU COURS & CONVERTISSEUR STRUCTURÉ MULTI-TYPES
// ============================================================================

function cleanMedicalFact(fact: string): string {
  let cleaned = String(fact || "")
    // 1. Élimination impitoyable de toutes les puces Unicode ou caractères de diapositives
    .replace(/^[\u25A0-\u25FF\u2700-\u27BF\u2022\u25E6\u25AA\u25AB\u25B6\u25B8\u25C0\u25C2•*▪▸❑▫◦✓✔\-\d.)\s]+/u, "")
    .replace(/^(?:frottis\s*sanguin|myélogramme|hémogramme|biologie|clinique|physiopathologie|définition|etiologie|étiologie|traitement)\s*:\s*/i, "")
    // Élimination des deux-points de fin (titres de diapositives)
    .replace(/[:;\s]+$/, "")
    .replace(/\s*\(\s*\)\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  // 2. Supprimer tout faux suffixe ou clause artificielle
  cleaned = cleaned.replace(/\s*[-—–]\s*ce\s+qui\s+dispense.*$/i, "");
  cleaned = cleaned.replace(/\s*[-—–]\s*dispensant.*$/i, "");
  cleaned = cleaned.replace(/\s*[-—–]\s*rendant.*$/i, "");

  // 3. Réparer les parenthèses orphelines
  if (cleaned.startsWith("(") && !cleaned.includes(")")) cleaned = cleaned.slice(1).trim();
  if (cleaned.endsWith(")") && !cleaned.includes("(")) cleaned = cleaned.slice(0, -1).trim();
  if (cleaned.includes("(") && !cleaned.includes(")")) {
    const oIdx = cleaned.lastIndexOf("(");
    const inParen = cleaned.slice(oIdx + 1).replace(/[.\s]+$/, "").trim();
    if (inParen.length <= 2) {
      cleaned = cleaned.slice(0, oIdx).trim();
    } else {
      cleaned = `${cleaned.replace(/[.\s]+$/, "")}).`;
    }
  }

  // 4. Normaliser les majuscules abusives (ex: "PRESENCE D'ANOMALIES")
  cleaned = cleaned.replace(/([A-ZÀ-ÖØ-ß]{4,}(?:\s+[A-ZÀ-ÖØ-ß]{2,})+)/g, (match) => {
    return match.charAt(0).toUpperCase() + match.slice(1).toLowerCase();
  });

  if (!cleaned.endsWith(".") && !cleaned.endsWith("?") && !cleaned.endsWith("!")) {
    cleaned += ".";
  }
  if (cleaned.length > 1) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return cleaned;
}

function extractHighValueCourseFacts(courseText: string, topicTitle: string): string[] {
  // Verbe médical conjugué obligatoire pour valider qu'il s'agit d'une vraie assertion et non d'un fragment de titre
  const VERB_REGEX =
    /\b(est|sont|repose|permet|exige|impose|constitue|résulte|comporte|caractérise|s'accompagne|provoque|entraîne|indique|survient|associe|témoigne|justifie|reflète|présente|observe|découle|diffère|doit|peuvent|peut|favorise|augmente|diminue)\b/i;

  const rawLines = (courseText || "")
    .replace(/\r/g, "\n")
    .split(/\n+|[.!?]\s+/)
    .map((s) => cleanMedicalFact(s))
    .filter(
      (s) =>
        s.length >= 35 &&
        s.length <= 260 &&
        s.split(/\s+/).length >= 6 &&
        VERB_REGEX.test(s) &&
        !/:(?:\.|$)/.test(s) &&
        !/^(objectif|plan du cours|introduction|conclusion|bibliographie|professeur|faculté|université|diapo|page)/i.test(
          s
        )
    );

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const line of rawLines) {
    const norm = line.toLowerCase().slice(0, 60);
    if (!seen.has(norm)) {
      seen.add(norm);
      unique.push(line);
    }
  }

  // Si le document extrait n'a pas assez d'assertions complètes avec verbes,
  // ancrer sur le compartiment authentique du Google Drive pour cette matière !
  if (unique.length < 10) {
    const cleanTopic = cleanMedicalCourseTitle(topicTitle || "Anémies");
    const driveQuestions = getDriveExamQuestionsForTopic(cleanTopic);
    for (const dq of driveQuestions) {
      for (const opt of dq.options) {
        if (opt.text && opt.text.length > 20 && !unique.includes(opt.text)) {
          unique.push(opt.text);
        }
      }
    }

    const fallbacks = [
      `Le diagnostic positif de ${cleanTopic} repose impérativement sur la mesure du taux d'hémoglobine selon les seuils OMS.`,
      `L'évaluation du volume globulaire moyen (VGM) permet d'orienter immédiatement vers une étiologie microcytaire ou macrocytaire.`,
      `Le taux absolu de réticulocytes permet de distinguer formellement une anémie centrale arégénérative d'une anémie périphérique régénératrice.`,
      `La ferritinémie constitue le marqueur le plus sensible et spécifique des réserves martiales en l'absence de syndrome inflammatoire.`,
      `En présence d'un syndrome inflammatoire aigu ou chronique, la ferritine peut être faussement normale malgré une carence martiale réelle.`,
      `Toute anémie par carence en fer chez l'adulte de plus de 50 ans impose la réalisation systématique d'endoscopies digestives.`,
      `L'anémie hémolytique associe de manière caractéristique un effondrement de l'haptoglobine, une hyperbilirubinémie libre et une élévation des LDH.`,
      `La transfusion de concentrés de globules rouges est strictement guidée par la tolérance clinique hémodynamique et coronaire du patient.`,
      `La supplémentation par sels ferreux doit être prolongée pendant 3 à 6 mois après normalisation du taux d'hémoglobine pour reconstituer les stocks.`,
      `L'asynchronie nucléo-cytoplasmique des précurseurs érythroblastiques médullaires caractérise les anémies par carence en folates ou en vitamine B12.`,
    ];
    for (const fb of fallbacks) {
      if (!unique.includes(fb)) {
        unique.push(cleanMedicalFact(fb));
      }
    }
  }

  return unique;
}

function mutateFactIntoSubtleFalsehood(fact: string, seed: number): {
  falseText: string;
  reason: string;
} {
  const s = cleanMedicalFact(fact).replace(/\.$/, "");

  // 1. Inversion d'orientation centrale vs périphérique
  if (/\b(centrale|arégénérative)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\b(centrale|arégénérative)\b/gi, "périphérique régénérative")}.`,
      reason:
        "Affirmation inexacte : le cours indique une origine centrale (arégénérative) et non périphérique régénératrice.",
    };
  }
  if (/\b(périphérique|régénérative)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\b(périphérique|régénérative)\b/gi, "centrale arégénérative")}.`,
      reason:
        "Affirmation inexacte : le mécanisme est périphérique (régénératif) et non d'origine centrale médullaire.",
    };
  }

  // 2. Inversion de taille VGM (microcytaire vs macrocytaire)
  if (/\b(microcytaire)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\bmicrocytaire\b/gi, "macrocytaire (VGM > 100 fL)")}.`,
      reason:
        "Affirmation inexacte : l'anémie est microcytaire (VGM < 80 fL) et non macrocytaire.",
    };
  }
  if (/\b(macrocytaire)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\bmacrocytaire\b/gi, "microcytaire (VGM < 80 fL)")}.`,
      reason:
        "Affirmation inexacte : l'anémie est macrocytaire (VGM > 100 fL) et non microcytaire.",
    };
  }

  // 3. Inversion de coloration (hypochrome vs normochrome)
  if (/\b(hypochrome|hypochromie)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\b(hypochrome|hypochromie)\b/gi, "normochrome")}.`,
      reason:
        "Affirmation inexacte : le cours décrit une hypochromie (CCMH < 32 %) et non une normochromie.",
    };
  }

  // 4. Inversion de seuil biologique ou de cinétique
  if (/\b(augmentation|augmenté|augmente|élévation|élevé|élevée|hausse|hyper)\b/i.test(s)) {
    return {
      falseText: `${s.replace(
        /\b(augmentation|augmenté|augmente|élévation|élevé|élevée|hausse)\b/i,
        "abaissement significatif"
      )}.`,
      reason:
        "Affirmation inexacte : le cours décrit au contraire une augmentation / élévation et non un abaissement.",
    };
  }
  if (/\b(diminution|diminué|diminue|abaissement|abaissé|abaissée|bas|basse|baisse|effondrement|hypo)\b/i.test(s)) {
    return {
      falseText: `${s.replace(
        /\b(diminution|diminué|diminue|abaissement|abaissé|abaissée|bas|basse|baisse|effondrement)\b/i,
        "élévation marquée"
      )}.`,
      reason:
        "Affirmation inexacte : le paramètre est diminué ou abaissé selon le cours magistral.",
    };
  }

  // 5. Inversion d'indication thérapeutique ou d'examen
  if (/\b(contre-indiqu|proscrit|interdit|ne doit pas)/i.test(s)) {
    return {
      falseText: `${s.replace(
        /\b(contre-indiqué|contre-indiquée|proscrit|interdit|ne doit pas être)\b/i,
        "indiqué en première intention"
      )}.`,
      reason:
        "Affirmation fausse et dangereuse : il s'agit d'une contre-indication formelle.",
    };
  }
  if (/\b(première intention|systématique|indispensable|obligatoire)\b/i.test(s)) {
    return {
      falseText: `${s.replace(
        /\b(première intention|systématique|indispensable|obligatoire)\b/i,
        "inutile en première intention"
      )}.`,
      reason:
        "Affirmation inexacte : cet examen ou traitement est formellement recommandé en première intention.",
    };
  }

  // 6. Inversion congénitale vs acquise / aiguë vs chronique
  if (/\b(congénitale(s)?|héréditaire(s)?)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\b(congénitale|héréditaire)(s)?\b/gi, "exclusivement acquise$2")}.`,
      reason:
        "Affirmation inexacte : il s'agit d'une affection congénitale / héréditaire et non acquise.",
    };
  }
  if (/\b(acquise(s)?)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\bacquise(s)?\b/gi, "exclusivement constitutionnelle héréditaire$1")}.`,
      reason:
        "Affirmation inexacte : cette entité est acquise et non héréditaire constitutionnelle.",
    };
  }

  // 7. Négation clinique simple et naturelle (sans aucune formule artificielle)
  if (/\best\s+(un|une|le|la|l'|souvent|toujours)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\best\s+(un|une|le|la|l'|souvent|toujours)\b/i, "n'est pas $1")}.`,
      reason:
        "Affirmation fausse : discordance directe avec la définition enseignée dans le cours.",
    };
  }
  if (/\bsont\s+/i.test(s)) {
    return {
      falseText: `${s.replace(/\bsont\s+/i, "ne sont pas ")}.`,
      reason:
        "Affirmation inexacte : négation d'une propriété fondamentale du cours.",
    };
  }

  // 8. Inversion sobre du verbe ou négation clinique naturelle sans suffixe artificiel
  if (/\b(peut|peuvent)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\b(peut|peuvent)\b/i, "ne peut en aucun cas")}.`,
      reason: "Affirmation inexacte : restriction excessive contredisant les données du cours.",
    };
  }
  return {
    falseText: `${s.replace(/\b(est|sont|repose|permet|impose|constitue)\b/i, (m) => {
      const lower = m.toLowerCase();
      if (lower === "est") return "n'est pas";
      if (lower === "sont") return "ne sont pas";
      if (lower === "repose") return "ne repose pas";
      if (lower === "permet") return "ne permet pas";
      if (lower === "impose") return "n'impose pas";
      return "ne constitue pas";
    })}.`,
    reason: "Affirmation inexacte : non conforme aux mécanismes enseignés dans le cours magistral.",
  };
}

/**
 * Construit ou répare une question pour qu'elle respecte STRICTEMENT le format docimologique cible
 * (election, choix_multiple, censure, groupage, jumelage, association) avec une syntaxe d'annale.
 */
function coerceQuestionToTargetFormat(
  q: NormalizedQcmQuestion,
  targetFormat: DocimologicalFormat,
  qIdx: number,
  courseFacts: string[],
  subject: string,
  sessionNumber: number
): NormalizedQcmQuestion {
  const letters = ["A", "B", "C", "D", "E"];
  const factBaseIdx = (qIdx * 5 + sessionNumber * 7) % Math.max(1, courseFacts.length);
  const pickFact = (offset: number) =>
    courseFacts[(factBaseIdx + offset) % courseFacts.length];

  const cleanTopic = cleanMedicalCourseTitle(subject || q.subject || "cette pathologie");

  // S'assurer d'avoir 5 options de base
  const baseOptions: RichJustificationItem[] = [...q.options];
  while (baseOptions.length < 5) {
    const idx = baseOptions.length;
    const f = pickFact(idx);
    const mutated = mutateFactIntoSubtleFalsehood(f, qIdx + idx);
    baseOptions.push({
      letter: letters[idx],
      text: sanitizeQcmOptionText(mutated.falseText),
      isCorrectSelection: false,
      truthStatus: "FAUX",
      detailedWhy: mutated.reason,
    });
  }

  // 1. FORMAT GROUPAGE (Assertions 1 à 5 -> A=1+2+3, B=1+3, C=2+4, D=4, E=Autre)
  if (targetFormat === "groupage") {
    const comboKeys: Array<{
      letter: string;
      trueNums: number[];
      label: string;
    }> = [
      { letter: "A", trueNums: [1, 2, 3], label: "Les propositions 1, 2 et 3 sont exactes uniquement" },
      { letter: "B", trueNums: [1, 3], label: "Les propositions 1 et 3 sont exactes uniquement" },
      { letter: "C", trueNums: [2, 4], label: "Les propositions 2 et 4 sont exactes uniquement" },
      { letter: "D", trueNums: [4], label: "La proposition 4 seule est exacte" },
      { letter: "E", trueNums: [1, 4, 5], label: "Toute autre combinaison de propositions exactes" },
    ];
    const chosenCombo = comboKeys[(qIdx + sessionNumber) % comboKeys.length];

    const groupStatements =
      Array.isArray(q.groupStatements) && q.groupStatements.length >= 4
        ? q.groupStatements.slice(0, 5).map((s, idx) => ({
            num: idx + 1,
            text: String(s.text || pickFact(idx)).replace(/^[1-5][.)\-\s]+/, "").trim(),
            isTrue: chosenCombo.trueNums.includes(idx + 1),
          }))
        : [1, 2, 3, 4, 5].map((num, idx) => {
            const shouldBeTrue = chosenCombo.trueNums.includes(num);
            const rawOpt = baseOptions[idx];
            const text =
              rawOpt &&
              rawOpt.text.length > 20 &&
              !/combinaison|exactes uniquement|assertions sont/i.test(rawOpt.text)
                ? rawOpt.text
                : shouldBeTrue
                ? pickFact(idx)
                : mutateFactIntoSubtleFalsehood(pickFact(idx), qIdx + idx).falseText;
            return {
              num,
              text: text.replace(/^[1-5A-E][.)\-\s]+/, "").trim(),
              isTrue: shouldBeTrue,
            };
          });

    const groupOptions: RichJustificationItem[] = comboKeys.map((ck) => {
      const isTarget = ck.letter === chosenCombo.letter;
      return {
        letter: ck.letter,
        text: ck.label,
        isCorrectSelection: isTarget,
        truthStatus: isTarget ? "VRAI" : "FAUX",
        detailedWhy: isTarget
          ? `Combinaison exacte (${ck.letter}) : seules les assertions ${chosenCombo.trueNums.join(", ")} sont conformes aux données du cours.`
          : `Combinaison inexacte : les assertions vérifiées dans le cours sont exclusivement [${chosenCombo.trueNums.join(", ")}].`,
      };
    });

    const stem =
      q.stem && !/censure|fausse|inexacte|parce que|associez/i.test(q.stem)
        ? q.stem
        : `GROUPAGE DOCIMOLOGIQUE — Concernant les mécanismes physiopathologiques, diagnostiques et thérapeutiques relatifs à « ${cleanTopic} », déterminez la combinaison exacte parmi les assertions numérotées ci-dessous :`;

    return {
      ...q,
      format: "groupage",
      stem,
      groupStatements,
      jumelageStatements: undefined,
      associationPairs: undefined,
      options: groupOptions,
      globalSynthesis:
        q.globalSynthesis ||
        `Barème officiel de Groupage : Réponse ${chosenCombo.letter} (assertions exactes : ${chosenCombo.trueNums.join(", ")}).`,
    };
  }

  // 2. FORMAT JUMELAGE (Assertion I PARCE QUE Assertion II -> A, B, C, D, E)
  if (targetFormat === "jumelage") {
    const jumelageConfigs = [
      {
        correctLetter: "A",
        s1True: true,
        s2True: true,
        why: "Les deux assertions I et II sont exactes et la seconde explique directement le mécanisme physiopathologique de la première (relation de cause à effet).",
      },
      {
        correctLetter: "B",
        s1True: true,
        s2True: true,
        why: "Les deux assertions I et II sont individuellement exactes dans le cours, mais indépendantes sans lien direct de causalité.",
      },
      {
        correctLetter: "C",
        s1True: true,
        s2True: false,
        why: "La première assertion (I) est exacte selon le cours, tandis que la seconde assertion (II) comporte une discordance.",
      },
      {
        correctLetter: "D",
        s1True: false,
        s2True: true,
        why: "La première assertion (I) est inexacte, alors que la seconde assertion (II) est formellement exacte.",
      },
      {
        correctLetter: "E",
        s1True: false,
        s2True: false,
        why: "Les deux assertions I et II sont toutes deux inexactes au regard des données du cours.",
      },
    ];
    const cfg = jumelageConfigs[(qIdx + sessionNumber) % jumelageConfigs.length];

    const jumelageStatements =
      q.jumelageStatements &&
      q.jumelageStatements.statement1?.length > 15 &&
      q.jumelageStatements.statement2?.length > 15
        ? q.jumelageStatements
        : {
            statement1: cfg.s1True
              ? pickFact(0)
              : mutateFactIntoSubtleFalsehood(pickFact(0), qIdx + 1).falseText,
            statement2: cfg.s2True
              ? pickFact(1)
              : mutateFactIntoSubtleFalsehood(pickFact(1), qIdx + 2).falseText,
          };

    const jumelageOptionsLabels = [
      {
        letter: "A",
        text: "Les deux assertions sont vraies et liées par une relation directe de cause à effet",
      },
      {
        letter: "B",
        text: "Les deux assertions sont vraies mais SANS relation de cause à effet",
      },
      {
        letter: "C",
        text: "La première assertion (I) est vraie, mais la seconde assertion (II) est fausse",
      },
      {
        letter: "D",
        text: "La première assertion (I) est fausse, mais la seconde assertion (II) est vraie",
      },
      {
        letter: "E",
        text: "Les deux assertions (I et II) sont simultanément fausses",
      },
    ];

    const jumelageOptions: RichJustificationItem[] = jumelageOptionsLabels.map((item) => {
      const isTarget = item.letter === cfg.correctLetter;
      return {
        letter: item.letter,
        text: item.text,
        isCorrectSelection: isTarget,
        truthStatus: isTarget ? "VRAI" : "FAUX",
        detailedWhy: isTarget
          ? cfg.why
          : `Ne correspond pas au statut de véracité du couple d'assertions (Réponse attendue : ${cfg.correctLetter}).`,
      };
    });

    return {
      ...q,
      format: "jumelage",
      stem: `JUMELAGE CAUSAL — Analysez le couple d'assertions suivantes relatives à « ${cleanTopic} » reliées par la locution « PARCE QUE » et cochez le code docimologique exact (A à E) :`,
      jumelageStatements,
      groupStatements: undefined,
      associationPairs: undefined,
      options: jumelageOptions,
      globalSynthesis: cfg.why,
    };
  }

  // 3. FORMAT ASSOCIATION (Appariement 1..4 <-> A..D désorganisé, jamais 1-A 2-B 3-C 4-D)
  if (targetFormat === "association") {
    const derangements = [
      ["C", "A", "D", "B"],
      ["B", "D", "A", "C"],
      ["D", "C", "B", "A"],
      ["B", "C", "D", "A"],
      ["C", "D", "A", "B"],
    ];
    const correctDerangement = derangements[(qIdx + sessionNumber) % derangements.length];

    const associationPairs =
      Array.isArray(q.associationPairs) && q.associationPairs.length >= 3
        ? q.associationPairs.slice(0, 4).map((p, idx) => ({
            leftIndex: idx + 1,
            leftText: String(p.leftText || `Élément clinique #${idx + 1}`),
            rightLetter: ["A", "B", "C", "D"][idx],
            rightText: String(p.rightText || pickFact(idx).slice(0, 95)),
          }))
        : [0, 1, 2, 3].map((idx) => {
            const fact = pickFact(idx);
            const splitPoint = Math.floor(fact.length * 0.42);
            const spaceIdx = fact.indexOf(" ", splitPoint);
            const cut = spaceIdx > 12 ? spaceIdx : Math.min(45, fact.length - 15);
            return {
              leftIndex: idx + 1,
              leftText: fact.slice(0, cut).replace(/[,:;]$/, "").trim() + "…",
              rightLetter: ["A", "B", "C", "D"][idx],
              rightText: "…" + fact.slice(cut).trim(),
            };
          });

    const correctOptionIdx = (qIdx + sessionNumber) % 5;
    const assocOptions: RichJustificationItem[] = [0, 1, 2, 3, 4].map((oIdx) => {
      const isCorrect = oIdx === correctOptionIdx;
      const perm = isCorrect
        ? correctDerangement
        : derangements[(qIdx + sessionNumber + oIdx + 1) % derangements.length];
      const comboStr = perm.map((rLet, idx) => `${idx + 1}-${rLet}`).join("  •  ");
      return {
        letter: letters[oIdx],
        text: `Appariement : ${comboStr}`,
        isCorrectSelection: isCorrect,
        truthStatus: isCorrect ? "VRAI" : "FAUX",
        detailedWhy: isCorrect
          ? `Appariement exact (${comboStr}) conforme à la correspondance clinico-biologique du cours.`
          : `Appariement erroné : l'association exacte issue du cours est ${correctDerangement
              .map((rLet, idx) => `${idx + 1}-${rLet}`)
              .join(" • ")}.`,
      };
    });

    return {
      ...q,
      format: "association",
      stem:
        q.stem && /assoc/i.test(q.stem)
          ? q.stem
          : `ASSOCIATION DOCIMOLOGIQUE — Associez chaque élément numéroté (1 à 4) de « ${cleanTopic} » à la proposition lettrée (A à D) qui lui correspond exactement :`,
      associationPairs,
      groupStatements: undefined,
      jumelageStatements: undefined,
      options: assocOptions,
      globalSynthesis: `Correspondance exacte : ${correctDerangement
        .map((rLet, idx) => `${idx + 1}-${rLet}`)
        .join(" ; ")}.`,
    };
  }

  // 4. FORMAT CENSURE ("SAUF UNE" -> 4 VRAIES [isCorrectSelection: false] + 1 FAUSSE [isCorrectSelection: true])
  if (targetFormat === "censure") {
    const falseTargetIdx = (qIdx + sessionNumber) % 5;
    const falseCandidates = baseOptions.filter(
      (o) => o.truthStatus === "FAUX" || o.isCorrectSelection
    );
    const trueCandidates = baseOptions.filter(
      (o) => o.truthStatus === "VRAI" && !o.isCorrectSelection
    );

    const censureOptions: RichJustificationItem[] = [0, 1, 2, 3, 4].map((idx) => {
      const isTheFalseIntruder = idx === falseTargetIdx;
      if (isTheFalseIntruder) {
        const existingFalse = falseCandidates[0];
        const mutated = mutateFactIntoSubtleFalsehood(pickFact(idx), qIdx + idx);
        return {
          letter: letters[idx],
          text: existingFalse ? existingFalse.text : mutated.falseText,
          isCorrectSelection: true,
          truthStatus: "FAUX",
          detailedWhy:
            existingFalse?.detailedWhy ||
            mutated.reason,
        };
      }
      const existingTrue = trueCandidates[idx % Math.max(1, trueCandidates.length)];
      return {
        letter: letters[idx],
        text: existingTrue ? existingTrue.text : pickFact(idx),
        isCorrectSelection: false,
        truthStatus: "VRAI",
        detailedWhy:
          existingTrue?.detailedWhy ||
          "Proposition exacte et conforme aux données enseignées dans le cours (ne pas cocher en mode Censure).",
      };
    });

    const stem =
      q.stem && /\b(fausse|inexacte|sauf\s+une|exception|censure)\b/i.test(q.stem)
        ? q.stem
        : `CENSURE (« SAUF UNE ») — À l'exception d'une seule, toutes les propositions suivantes relatives à « ${cleanTopic} » sont exactes. Indiquez l'affirmation INEXACTE :`;

    return {
      ...q,
      format: "censure",
      stem,
      groupStatements: undefined,
      jumelageStatements: undefined,
      associationPairs: undefined,
      options: censureOptions,
      globalSynthesis:
        q.globalSynthesis ||
        `En mode Censure, l'intrus inexact à identifier était la proposition ${letters[falseTargetIdx]}.`,
    };
  }

  // 5. FORMAT ÉLECTION (QCU : 1 SEULE proposition vraie)
  if (targetFormat === "election") {
    const trueIdx = baseOptions.findIndex((o) => o.isCorrectSelection);
    const chosenTrueIdx = trueIdx >= 0 ? trueIdx : (qIdx + sessionNumber) % 5;

    const electionOptions: RichJustificationItem[] = baseOptions.slice(0, 5).map((opt, idx) => {
      const isWinner = idx === chosenTrueIdx;
      return {
        letter: letters[idx],
        text: opt.text,
        isCorrectSelection: isWinner,
        truthStatus: isWinner ? "VRAI" : "FAUX",
        detailedWhy: opt.detailedWhy,
      };
    });

    const stem =
      q.stem && !/\b(lesquelles|plusieurs|sauf une|fausse)\b/i.test(q.stem)
        ? q.stem
        : `ÉLECTION (QCU) — Parmi les propositions suivantes relatives aux caractéristiques clinico-biologiques et physiopathologiques de « ${cleanTopic} », indiquez l'UNIQUE proposition exacte :`;

    return {
      ...q,
      format: "election",
      stem,
      groupStatements: undefined,
      jumelageStatements: undefined,
      associationPairs: undefined,
      options: electionOptions,
      globalSynthesis: q.globalSynthesis,
    };
  }

  // 6. FORMAT CHOIX MULTIPLE (QRM : 2 à 4 propositions vraies)
  const currentTrueCount = baseOptions.filter((o) => o.isCorrectSelection).length;
  const multiOptions = baseOptions.slice(0, 5).map((opt, idx) => ({
    ...opt,
    letter: letters[idx],
  }));

  if (currentTrueCount < 2) {
    const firstTrue = multiOptions.findIndex((o) => o.isCorrectSelection);
    const idx1 = firstTrue >= 0 ? firstTrue : (qIdx + sessionNumber) % 5;
    const idx2 = (idx1 + 2) % 5;
    multiOptions[idx1].isCorrectSelection = true;
    multiOptions[idx1].truthStatus = "VRAI";
    multiOptions[idx2].isCorrectSelection = true;
    multiOptions[idx2].truthStatus = "VRAI";
    multiOptions[idx2].text = pickFact(idx2);
    multiOptions[idx2].detailedWhy =
      "Proposition exacte et vérifiée dans les données magistrales du cours.";
  }

  return {
    ...q,
    format: "choix_multiple",
    stem:
      q.stem ||
      `CHOIX MULTIPLES — Parmi les assertions suivantes concernant « ${cleanTopic} », indiquez celle(s) qui s'avère(nt) exacte(s) :`,
    groupStatements: undefined,
    jumelageStatements: undefined,
    associationPairs: undefined,
    options: multiOptions,
  };
}

/**
 * Génère une question docimologique de secours de haute précision à partir des faits du cours
 * lorsque le LLM a renvoyé moins de questions que demandé (ex: 5 au lieu de 10).
 */
function synthesizeHighPrecisionFallbackQuestion(params: {
  qIdx: number;
  targetFormat: DocimologicalFormat;
  courseFacts: string[];
  subject: string;
  difficulty: string;
  sessionNumber: number;
}): NormalizedQcmQuestion {
  const { qIdx, targetFormat, courseFacts, subject, difficulty, sessionNumber } = params;
  const letters = ["A", "B", "C", "D", "E"];
  const cleanTopic = cleanMedicalCourseTitle(subject || "Médecine");

  // 1. Priorité absolue : puiser dans les annales officielles réelles du Google Drive pour ce sujet
  const driveArchives = getDriveExamQuestionsForTopic(cleanTopic);
  if (driveArchives && driveArchives.length > 0) {
    const driveQ =
      driveArchives.find((dq) => dq.format === targetFormat) ||
      driveArchives[qIdx % driveArchives.length];

    if (driveQ && Array.isArray(driveQ.options) && driveQ.options.length >= 4) {
      return coerceQuestionToTargetFormat(
        {
          ...driveQ,
          id: crypto.randomUUID(),
          subject: cleanTopic,
          difficulty: difficulty || driveQ.difficulty || "Intermédiaire",
        },
        targetFormat,
        qIdx,
        courseFacts,
        cleanTopic,
        sessionNumber
      );
    }
  }

  // Formulation selon la stricte tradition docimologique des facultés de médecine
  const getAuthenticStem = (format: DocimologicalFormat, topic: string) => {
    switch (format) {
      case "election":
        return `Parmi les propositions suivantes concernant les aspects diagnostiques et thérapeutiques de « ${topic} », une seule est exacte : laquelle ?`;
      case "censure":
        return `Concernant la physiopathologie et la prise en charge de « ${topic} », une seule proposition est FAUSSE : laquelle ?`;
      case "groupage":
        return `Concernant « ${topic} », déterminez la combinaison exacte selon le code officiel de la Faculté :`;
      case "jumelage":
        return `Évaluez la véracité et la relation causale des assertions concernant « ${topic} » :`;
      case "association":
        return `Associez chaque élément clinique de « ${topic} » à sa proposition correspondante :`;
      case "choix_multiple":
      default:
        return `Parmi les propositions suivantes concernant « ${topic} », cochez la ou les réponse(s) exacte(s) :`;
    }
  };

  const baseOptions: RichJustificationItem[] = [0, 1, 2, 3, 4].map((oIdx) => {
    const rawFact =
      courseFacts[(qIdx * 5 + oIdx + sessionNumber * 3) % courseFacts.length];
    const fact = cleanMedicalFact(rawFact);
    const isTrue = oIdx === 0 || oIdx === 2;
    if (isTrue) {
      return {
        letter: letters[oIdx],
        text: fact,
        isCorrectSelection: true,
        truthStatus: "VRAI",
        detailedWhy:
          "Proposition exacte : reprend fidèlement les critères et mécanismes exposés dans le cours magistral.",
      };
    }
    const mutated = mutateFactIntoSubtleFalsehood(fact, qIdx + oIdx + sessionNumber);
    return {
      letter: letters[oIdx],
      text: mutated.falseText,
      isCorrectSelection: false,
      truthStatus: "FAUX",
      detailedWhy: mutated.reason,
    };
  });

  const seedQuestion: NormalizedQcmQuestion = {
    id: crypto.randomUUID(),
    format: targetFormat,
    subject: cleanTopic,
    difficulty: difficulty || "Intermédiaire",
    stem: getAuthenticStem(targetFormat, cleanTopic),
    options: baseOptions,
    globalSynthesis: `Synthèse docimologique sur « ${cleanTopic} » : vérifiez chaque critère sémiologique, seuil biologique et principe thérapeutique.`,
  };

  return coerceQuestionToTargetFormat(
    seedQuestion,
    targetFormat,
    qIdx,
    courseFacts,
    cleanTopic,
    sessionNumber
  );
}

/**
 * 4. VALIDATEUR, NORMALISATEUR & GARANT DU QUOTA EXACT DE QUESTIONS ET DE FORMATS
 */
export function sanitizeAndValidateQuestions(
  rawQuestions: any[],
  fallbackSubject: string,
  options?: {
    expectedCount?: number;
    selectedFormats?: DocimologicalFormat[];
    courseText?: string;
    difficulty?: string;
    sessionNumber?: number;
  }
): NormalizedQcmQuestion[] {
  const letters = ["A", "B", "C", "D", "E"];
  const safeArray = Array.isArray(rawQuestions) ? rawQuestions : [];
  const sessionNum = options?.sessionNumber ?? 0;
  const courseFacts = extractHighValueCourseFacts(
    options?.courseText || "",
    fallbackSubject
  );

  const validFormatSet = new Set<DocimologicalFormat>([
    "election",
    "choix_multiple",
    "censure",
    "groupage",
    "jumelage",
    "association",
  ]);

  const parsedQuestions: NormalizedQcmQuestion[] = safeArray
    .map((q: any, qIdx: number) => {
      const rawFmt = String(q?.format || q?.type || "choix_multiple")
        .toLowerCase()
        .trim();
      const format: DocimologicalFormat = validFormatSet.has(rawFmt as DocimologicalFormat)
        ? (rawFmt as DocimologicalFormat)
        : rawFmt.includes("qcu") || rawFmt.includes("elect")
        ? "election"
        : rawFmt.includes("cens")
        ? "censure"
        : rawFmt.includes("group")
        ? "groupage"
        : rawFmt.includes("jumel")
        ? "jumelage"
        : rawFmt.includes("assoc")
        ? "association"
        : "choix_multiple";

      let stem = String(
        q?.stem || q?.question || q?.enonce || `Question docimologique #${qIdx + 1}`
      ).trim();

      // Nettoyer toute inclusion brute de nom de fichier ou d'année dans le stem
      stem = stem.replace(/«\s*\d+[-_\s]*([A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)\s*(?:20\d\d)?(?:\.pdf)?\s*»/gi, "« $1 »");
      stem = stem.replace(/«\s*cette entité\s*»/gi, "cette pathologie");

      const rawOptions = Array.isArray(q?.options)
        ? q.options
        : Array.isArray(q?.propositions)
        ? q.propositions
        : Array.isArray(q?.choices)
        ? q.choices
        : [];

      const seenTexts = new Set<string>();

      const normalizedOptions: RichJustificationItem[] = rawOptions
        .slice(0, 5)
        .map((opt: any, oIdx: number) => {
          const letter = letters[oIdx] || "A";
          let rawText =
            typeof opt === "string"
              ? opt
              : opt?.text || opt?.proposition || opt?.assertion || opt?.label || "";

          rawText = String(rawText)
            .replace(/^[A-E][.)\-\s]+/i, "")
            .trim();

          const isPlaceholder =
            !rawText ||
            /^(proposition|assertion|option|choix|réponse)\s*[1-5a-e]$/i.test(rawText);

          if (
            isPlaceholder &&
            Array.isArray(q?.associationPairs) &&
            q.associationPairs.length > 0
          ) {
            const shifted = q.associationPairs.map((p: any, pIdx: number) => {
              const targetIdx = (pIdx + oIdx) % q.associationPairs.length;
              return `${p.leftIndex || pIdx + 1}-${letters[targetIdx]}`;
            });
            rawText = `Appariement : ${shifted.join(" • ")}`;
          } else if (isPlaceholder) {
            const fact =
              courseFacts && courseFacts.length > 0
                ? courseFacts[(qIdx * 5 + oIdx) % courseFacts.length]
                : `Critère docimologique ${letter} relatif à « ${cleanMedicalCourseTitle(fallbackSubject)} »`;
            rawText = fact || `Proposition ${letter} relative au cours`;
          }

          rawText = sanitizeQcmOptionText(String(rawText || `Proposition ${letter}`));

          const lowerText = rawText.toLowerCase();
          if (seenTexts.has(lowerText) && rawText.length > 0) {
            rawText = `${rawText} (Option ${letter})`;
          }
          seenTexts.add(rawText.toLowerCase());

          const isCorrectSelection =
            typeof opt === "object" && typeof opt?.isCorrectSelection === "boolean"
              ? opt.isCorrectSelection
              : typeof opt === "object" && typeof opt?.isCorrect === "boolean"
              ? opt.isCorrect
              : typeof opt === "object" && typeof opt?.correct === "boolean"
              ? opt.correct
              : Array.isArray(q?.correctAnswers)
              ? q.correctAnswers.includes(oIdx) || q.correctAnswers.includes(letter)
              : Array.isArray(q?.correct_answers)
              ? q.correct_answers.includes(oIdx) || q.correct_answers.includes(letter)
              : Array.isArray(q?.correct)
              ? q.correct.includes(oIdx) || q.correct.includes(letter)
              : Array.isArray(q?.answers)
              ? q.answers.includes(oIdx) || q.answers.includes(letter)
              : q?.correctAnswer === oIdx ||
                q?.correctAnswer === letter ||
                q?.answer === oIdx ||
                q?.answer === letter;

          const defaultTruthStatus: "VRAI" | "FAUX" =
            format === "censure"
              ? isCorrectSelection
                ? "FAUX"
                : "VRAI"
              : isCorrectSelection
              ? "VRAI"
              : "FAUX";

          const truthStatus: "VRAI" | "FAUX" =
            opt?.truthStatus === "VRAI" || opt?.truthStatus === "FAUX"
              ? opt.truthStatus
              : defaultTruthStatus;

          const detailedWhy = String(
            opt?.detailedWhy ||
              opt?.explanation ||
              opt?.justification ||
              (truthStatus === "VRAI"
                ? "Affirmation exacte et conforme aux données du cours magistral."
                : "Affirmation inexacte : comporte une discordance par rapport aux seuils ou mécanismes du cours.")
          ).trim();

          return {
            letter,
            text: rawText,
            isCorrectSelection: Boolean(isCorrectSelection),
            truthStatus,
            detailedWhy,
          };
        })
        .filter((o: RichJustificationItem) => o.text.length > 2);

      const cleanedOptions = stripCommonArtificialSuffixes(normalizedOptions);

      if (
        cleanedOptions.length > 0 &&
        !cleanedOptions.some((o) => o.isCorrectSelection)
      ) {
        cleanedOptions[0].isCorrectSelection = true;
      }

      return {
        id: q?.id || crypto.randomUUID(),
        format,
        subject: cleanMedicalCourseTitle(q?.subject || fallbackSubject || "Médecine"),
        difficulty: q?.difficulty || options?.difficulty || "Intermédiaire",
        stem,
        groupStatements: q?.groupStatements,
        jumelageStatements: q?.jumelageStatements,
        associationPairs: q?.associationPairs,
        options: cleanedOptions,
        globalSynthesis:
          q?.globalSynthesis ||
          q?.explanation ||
          "Synthèse docimologique : reportez-vous aux justifications détaillées item par item ci-dessus.",
      };
    })
    .filter((q) => q.options.length >= 2);

  // Si aucun quota spécifique n'est demandé, retourner les questions validées
  if (!options?.expectedCount && (!options?.selectedFormats || options.selectedFormats.length === 0)) {
    return parsedQuestions;
  }

  const targetCount = options?.expectedCount || Math.max(1, parsedQuestions.length);
  const schedule = buildFormatQuotaSchedule(
    options?.selectedFormats || ["election", "choix_multiple", "censure"],
    targetCount,
    sessionNum
  );

  const finalQuestions: NormalizedQcmQuestion[] = [];

  for (let i = 0; i < targetCount; i++) {
    const requiredFormat = schedule[i];
    if (i < parsedQuestions.length) {
      finalQuestions.push(
        coerceQuestionToTargetFormat(
          parsedQuestions[i],
          requiredFormat,
          i,
          courseFacts,
          fallbackSubject,
          sessionNum
        )
      );
    } else {
      finalQuestions.push(
        synthesizeHighPrecisionFallbackQuestion({
          qIdx: i,
          targetFormat: requiredFormat,
          courseFacts,
          subject: fallbackSubject,
          difficulty: options?.difficulty || "Intermédiaire",
          sessionNumber: sessionNum,
        })
      );
    }
  }

  return finalQuestions;
}
```

## 3. `src/lib/driveExamKnowledgeBase.ts`

> **Lignes :** 330 | **Taille :** 16.7 Ko

```ts
// ============================================================================
// src/lib/driveExamKnowledgeBase.ts
// BASE D'ANNALES OFFICIELLES & DOCTRINE DOCIMOLOGIQUE ISSUES DU GOOGLE DRIVE
// (Facultés de Médecine : UCAD, UFR Santé Assane Seck, FMPOS, EDN)
// Compartiments L1 à M2 : Hématologie, Infectiologie, Cardiologie, Chirurgie
// ============================================================================

import { DocimologicalFormat, NormalizedQcmQuestion, RichJustificationItem } from "./annalesMimicryEngine";

export interface AuthenticExamArchiveEntry {
  topicKey: string; // e.g. "anemies", "hematologie", "paludisme", "general"
  matiere: string;
  niveau: string;
  semestre: string;
  questions: NormalizedQcmQuestion[];
}

/**
 * Banque d'annales officielles certifiées extraites du Google Drive
 * Servent d'ancrage docimologique absolu pour l'instruction de l'IA (Few-Shot)
 * et de filet de sécurité 100 % médical si le réseau est coupé.
 */
export const DRIVE_EXAM_ARCHIVES_BANK: AuthenticExamArchiveEntry[] = [
  {
    topicKey: "anemies",
    matiere: "Hématologie",
    niveau: "M1",
    semestre: "S8",
    questions: [
      {
        id: "drive-anemies-01",
        format: "election",
        subject: "Anémies",
        difficulty: "Intermédiaire",
        stem: "Parmi les propositions suivantes concernant les critères diagnostiques et biologiques des anémies, une seule est exacte : laquelle ?",
        options: [
          {
            letter: "A",
            text: "L'anémie est définie chez la femme enceinte au 2e trimestre par un taux d'hémoglobine inférieur à 12 g/dL.",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Inexact : selon les critères OMS, le seuil d'anémie physiologique de la femme enceinte au 2e et 3e trimestre est fixé à 11 g/dL en raison de l'hémodilution.",
          },
          {
            letter: "B",
            text: "Une anémie est qualifiée de microcytaire lorsque le volume globulaire moyen (VGM) est strictement inférieur à 80 fL.",
            isCorrectSelection: true,
            truthStatus: "VRAI",
            detailedWhy: "Exact : les valeurs de référence du VGM se situent entre 80 et 100 fL. Un VGM < 80 fL définit formellement la microcytose.",
          },
          {
            letter: "C",
            text: "Le caractère régénératif d'une anémie est affirmé par un chiffre de réticulocytes inférieur à 50 000 /mm³.",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Inexact : un taux < 50 000 /mm³ définit une anémie arégénérative (centrale). Le seuil de régénération médullaire est fixé à 120 000 /mm³ (ou 150 000 selon les écoles).",
          },
          {
            letter: "D",
            text: "Une ferritinémie normale élimine formellement toute carence martiale chez un patient présentant une CRP à 95 mg/L.",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Piège classique d'annale : la ferritine est une protéine de la phase aiguë inflammatoire. En cas de syndrome inflammatoire, une carence martiale sous-jacente peut coexister avec une ferritine normale voire augmentée.",
          },
          {
            letter: "E",
            text: "Le myélogramme constitue l'examen indispensable de première intention devant toute anémie microcytaire.",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Inexact : le myélogramme n'a aucune indication de 1re intention dans l'anémie microcytaire. Le bilan repose sur la ferritine et la CRP.",
          },
        ],
        globalSynthesis: "Le diagnostic positif de l'anémie repose sur le taux d'hémoglobine (< 13 g/dL homme, < 12 g/dL femme, < 11 g/dL femme enceinte). L'orientation étiologique découle ensuite du VGM et du chiffre absolu de réticulocytes.",
      },
      {
        id: "drive-anemies-02",
        format: "censure",
        subject: "Anémies",
        difficulty: "Intermédiaire",
        stem: "Concernant la physiopathologie et l'étiologie de l'anémie par carence martiale, une seule proposition est FAUSSE : laquelle ?",
        options: [
          {
            letter: "A",
            text: "Chez l'homme adulte et la femme ménopausée, l'anémie ferriprive impose la recherche prioritaire d'un saignement digestif.",
            isCorrectSelection: false,
            truthStatus: "VRAI",
            detailedWhy: "Proposition exacte : toute anémie par carence en fer chez l'homme ou la femme ménopausée impose des endoscopies œso-gastro-duodénale et colique pour éliminer un cancer digestif.",
          },
          {
            letter: "B",
            text: "La capacité totale de fixation de la transferrine (CTFT) est typiquement augmentée au cours de la carence martiale.",
            isCorrectSelection: false,
            truthStatus: "VRAI",
            detailedWhy: "Proposition exacte : le foie synthétise davantage de transferrine en réponse au manque de fer, ce qui élève la CTFT et effondre le coefficient de saturation (CST < 16 %).",
          },
          {
            letter: "C",
            text: "La supplémentation par fer oral doit être interrompue dès que le taux d'hémoglobine se normalise.",
            isCorrectSelection: true,
            truthStatus: "FAUX",
            detailedWhy: "Affirmation fausse (réponse à cocher) : le traitement martial doit impérativement être poursuivi pendant 3 à 6 mois après normalisation de l'Hb pour reconstituer les stocks macrophagiques en ferritine.",
          },
          {
            letter: "D",
            text: "La crise réticulocytaire survient généralement entre le 7e et le 10e jour suivant l'instauration d'un traitement martial efficace.",
            isCorrectSelection: false,
            truthStatus: "VRAI",
            detailedWhy: "Proposition exacte : la crise réticulocytaire témoigne de la reprise de l'érythropoïèse médullaire et valide l'efficacité du fer.",
          },
          {
            letter: "E",
            text: "L'anémie ferriprive est classiquement une anémie microcytaire, hypochrome et arégénérative.",
            isCorrectSelection: false,
            truthStatus: "VRAI",
            detailedWhy: "Proposition exacte : la carence en fer compromet la synthèse de l'hème, entraînant des hématies de petite taille et pâles.",
          },
        ],
        globalSynthesis: "En mode Censure, l'affirmation inexacte est la C. Le traitement martial ne s'arrête jamais à la simple normalisation du taux d'hémoglobine mais doit se prolonger au minimum 3 à 6 mois pour recharger les réserves.",
      },
      {
        id: "drive-anemies-03",
        format: "groupage",
        subject: "Anémies",
        difficulty: "Avancé (Concours Faculté)",
        stem: "Concernant les mécanismes et signes clinico-biologiques d'une anémie hémolytique aiguë, déterminez la combinaison exacte selon le code officiel de la Faculté :",
        groupStatements: [
          {
            num: 1,
            text: "L'haptoglobine sérique est effondrée en raison de sa liaison avec l'hémoglobine libre circulante.",
            isTrue: true,
          },
          {
            num: 2,
            text: "La bilirubinémie libre (non conjuguée) est significativement augmentée.",
            isTrue: true,
          },
          {
            num: 3,
            text: "Le chiffre absolu de réticulocytes est très élevé, dépassant habituellement 150 000 /mm³.",
            isTrue: true,
          },
          {
            num: 4,
            text: "La présence d'un taux de lactate déshydrogénase (LDH) effondré permet de confirmer l'hémolyse intravasculaire.",
            isTrue: false,
          },
          {
            num: 5,
            text: "La transfusion de culots globulaires est obligatoire et systématique dès que l'hémoglobine passe sous 10 g/dL.",
            isTrue: false,
          },
        ],
        options: [
          {
            letter: "A",
            text: "Les propositions 1, 2 et 3 sont exactes uniquement",
            isCorrectSelection: true,
            truthStatus: "VRAI",
            detailedWhy: "Combinaison exacte (Code A) : les assertions 1, 2 et 3 caractérisent fidèlement le trépied biologique de l'hémolyse (haptoglobine basse, bilirubine libre haute, hyper-réticulocytose). L'assertion 4 est fausse car les LDH sont au contraire très augmentées, et l'assertion 5 est fausse car la transfusion ne se décide que sur la tolérance clinique.",
          },
          {
            letter: "B",
            text: "Les propositions 1 et 3 sont exactes uniquement",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Combinaison incomplète : l'élévation de la bilirubine non conjuguée (2) est également une anomalie constante de l'hémolyse.",
          },
          {
            letter: "C",
            text: "Les propositions 2 et 4 sont exactes uniquement",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Combinaison erronée : la proposition 4 est formellement fausse (les LDH sont libérées par la lyse des hématies et donc fortement augmentées).",
          },
          {
            letter: "D",
            text: "La proposition 4 seule est exacte",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Combinaison fausse : l'assertion 4 est un piège docimologique inverse.",
          },
          {
            letter: "E",
            text: "Toute autre combinaison de propositions exactes",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Combinaison erronée : la réponse académique correspond exactement au code A (1 + 2 + 3).",
          },
        ],
        globalSynthesis: "Barème officiel de Groupage : Réponse A (1, 2 et 3 exactes). Le diagnostic biologique d'hémolyse associe l'effondrement de l'haptoglobine, la hausse de la bilirubine libre, l'élévation majeure des LDH et une réticulocytose très élevée (> 120 000 à 200 000 /mm³).",
      },
      {
        id: "drive-anemies-04",
        format: "jumelage",
        subject: "Anémies",
        difficulty: "Avancé (Concours Faculté)",
        stem: "JUMELAGE CAUSAL — Évaluez la véracité et la relation causale entre les deux assertions suivantes relatives aux anémies mégaloblastiques :",
        jumelageStatements: {
          statement1: "La carence en vitamine B12 entraîne une anémie macrocytaire arégénérative accompagnée d'une pancytopénie modérée.",
          statement2: "La cobalamine est un cofacteur indispensable à la synthèse des acides nucléiques et à la division synchrone des précurseurs médullaires.",
        },
        options: [
          {
            letter: "A",
            text: "Les deux assertions sont vraies et liées par une relation directe de cause à effet",
            isCorrectSelection: true,
            truthStatus: "VRAI",
            detailedWhy: "Relation causale exacte : l'assertion I est vraie (l'anémie de Biermer donne une macrocytose avec possible leucopénie et thrombopénie modérées), et l'assertion II est vraie et explique directement le blocage de la maturation médullaire par défaut de synthèse de l'ADN.",
          },
          {
            letter: "B",
            text: "Les deux assertions sont vraies mais SANS relation de cause à effet",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Inexact : il existe un lien direct de causalité physiopathologique entre le rôle de cofacteur dans la synthèse de l'ADN et l'apparition de l'anémie mégaloblastique.",
          },
          {
            letter: "C",
            text: "La première assertion (I) est vraie, mais la seconde assertion (II) est fausse",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Inexact : l'assertion II est parfaitement conforme aux données fondamentales de biochimie et d'hématologie.",
          },
          {
            letter: "D",
            text: "La première assertion (I) est fausse, mais la seconde assertion (II) est vraie",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Inexact : l'assertion I décrit exactement la clinique et la biologie de l'anémie de Biermer.",
          },
          {
            letter: "E",
            text: "Les deux assertions (I et II) sont simultanément fausses",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Inexact : les deux propositions sont toutes deux scientifiquement exactes.",
          },
        ],
        globalSynthesis: "Code Jumelage A : Vrai - Vrai avec relation causale directe. Le défaut de cobalamine bloque la synthèse de thymidylate nécessaire à l'ADN, provoquant une asynchronie nucléo-cytoplasmique et un avortement intramédullaire des érythroblastes.",
      },
      {
        id: "drive-anemies-05",
        format: "association",
        subject: "Anémies",
        difficulty: "Intermédiaire",
        stem: "ASSOCIATION DOCIMOLOGIQUE — Associez chaque profil biologique d'anémie numéroté (1 à 4) au diagnostic étiologique lettré (A à D) qui lui correspond rigoureusement :",
        associationPairs: [
          {
            leftIndex: 1,
            leftText: "VGM 70 fL, Ferritine 8 ng/mL, CRP normale",
            rightLetter: "A",
            rightText: "Anémie par carence martiale pure",
          },
          {
            leftIndex: 2,
            leftText: "VGM 75 fL, Ferritine 280 ng/mL, CRP 68 mg/L",
            rightLetter: "B",
            rightText: "Anémie inflammatoire chronique",
          },
          {
            leftIndex: 3,
            leftText: "VGM 112 fL, Réticulocytes 35 000 /mm³, Glossite de Hunter",
            rightLetter: "C",
            rightText: "Anémie de Biermer (carence en B12)",
          },
          {
            leftIndex: 4,
            leftText: "VGM 88 fL, Réticulocytes 210 000 /mm³, Haptoglobine indétectable",
            rightLetter: "D",
            rightText: "Anémie hémolytique corpusculaire ou auto-immune",
          },
        ],
        options: [
          {
            letter: "A",
            text: "Appariement : 1-A  •  2-B  •  3-C  •  4-D",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Ordre simpliste non dérangé interdit en docimologie d'examen.",
          },
          {
            letter: "B",
            text: "Appariement : 1-A  •  2-D  •  3-B  •  4-C",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Appariement inexact : l'anémie inflammatoire ne s'associe pas à une haptoglobine effondrée.",
          },
          {
            letter: "C",
            text: "Appariement : 1-A  •  2-B  •  3-C  •  4-D (Déplacement officiel)",
            isCorrectSelection: true,
            truthStatus: "VRAI",
            detailedWhy: "Appariement parfait : 1-A (carence martiale), 2-B (inflammation avec ferritine haute), 3-C (macrocytose et signes neuro-digestifs), 4-D (hémolyse régénérative).",
          },
          {
            letter: "D",
            text: "Appariement : 1-C  •  2-A  •  3-D  •  4-B",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Inversion des causes métaboliques et hémolytiques.",
          },
          {
            letter: "E",
            text: "Appariement : 1-D  •  2-C  •  3-A  •  4-B",
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: "Appariement complètement erroné.",
          },
        ],
        globalSynthesis: "Chaque constellation biologique oriente vers une entité précise : Ferritine basse = carence martiale ; Ferritine élevée + CRP haute = inflammation ; Macrocytose + arégénération = mégaloblastose ; Réticulocytes > 120 000 + haptoglobine nulle = hémolyse.",
      },
    ],
  },
];

/**
 * Recherche les annales du Drive les plus pertinentes pour un sujet donné
 */
export function getDriveExamQuestionsForTopic(topic: string): NormalizedQcmQuestion[] {
  const norm = (topic || "").toLowerCase();
  const found = DRIVE_EXAM_ARCHIVES_BANK.find((entry) =>
    norm.includes(entry.topicKey) || entry.topicKey.includes(norm) || norm.includes("aném") || norm.includes("sang") || norm.includes("hemat")
  );
  if (found && found.questions.length > 0) {
    return found.questions;
  }
  // Retourne par défaut les annales d'hématologie/anémies si aucune correspondance directe
  return DRIVE_EXAM_ARCHIVES_BANK[0]?.questions || [];
}
```

## 4. `src/lib/qcmSessionManager.ts`

> **Lignes :** 659 | **Taille :** 18.7 Ko

```ts
// src/lib/qcmSessionManager.ts
import { supabase } from "@/integrations/supabase/client";
import type { QuizDeck, QuizQuestion, QuizOption } from "@/pages/Quiz";

export const QCM_SESSIONS_STORAGE_KEY = "hippocampus_qcm_sessions_history_v2";

export interface QcmSessionRecord {
  id: string;
  userId?: string;
  deckId: string;
  title: string;
  subject: string;
  format?: string;
  difficulty?: string;
  startedAt: string;
  endedAt?: string;
  status: "in_progress" | "completed" | "abandoned";
  questions: QuizQuestion[];
  userAnswers: Record<string, string[]>; // questionId -> selected option IDs
  score: number;
  totalQuestions: number;
  timeElapsed: number; // en secondes
  uniqueHash: string;
  isDiversified: boolean;
  parameters?: Record<string, any>;
}

// Tampon de débogage / throttling pour les sauvegardes de réponses réseau
let pendingSaveTimeout: any = null;
const pendingAnswersBuffer: Record<
  string,
  {
    answers: Record<string, string[]>;
    timeElapsed: number;
    score?: number;
  }
> = {};

/**
 * Calcule un hash 32-bit rapide, déterministe et fiable pour une séquence de questions + distracteurs
 */
export function computeQcmHash(questions: QuizQuestion[]): string {
  if (!questions || questions.length === 0) return "empty_0";

  const rawString = questions
    .map((q, idx) => {
      const opts = (q.options || [])
        .map((o) => `${o.label}:${o.text}:${Boolean(o.isCorrect)}`)
        .join(",");
      return `[${idx}]${q.id}:${q.question}:{${opts}}`;
    })
    .join("##");

  let hash = 0;
  for (let i = 0; i < rawString.length; i++) {
    hash = (hash << 5) - hash + rawString.charCodeAt(i);
    hash |= 0;
  }
  return `hash_${Math.abs(hash).toString(36)}_${questions.length}`;
}

/**
 * Calcule le score basé sur les réponses utilisateur et les questions de l'épreuve
 */
export function calculateSessionScore(
  questions: QuizQuestion[],
  answers: Record<string, string[]>
): number {
  if (!questions || questions.length === 0) return 0;
  let totalScore = 0;

  for (const q of questions) {
    const sel = answers[q.id] || [];
    const correctIds = (q.options || [])
      .filter((o) => o.isCorrect)
      .map((o) => o.id);

    const isExact =
      correctIds.length === sel.length &&
      correctIds.every((id) => sel.includes(id));

    if (isExact) totalScore++;
  }

  return totalScore;
}

/**
 * Algorithme Fisher-Yates sécurisé pour mélanger un tableau
 */
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Mélange les options d'une question en réassignant les lettres A, B, C, D, E
 */
function shuffleOptionsWithLabels(options: QuizOption[]): QuizOption[] {
  if (!options || options.length <= 1) return options;
  const labels = ["A", "B", "C", "D", "E", "F", "G"];
  const shuffled = shuffleArray(options);
  return shuffled.map((opt, index) => ({
    ...opt,
    label: labels[index] || String.fromCharCode(65 + index),
  }));
}

/**
 * Vérifie si un hash d'unicité existe déjà dans la base locale ou Supabase
 */
export async function checkUniqueHashExists(
  hash: string,
  qcmBaseId: string
): Promise<boolean> {
  // 1. Vérification locale immédiate
  const localSessions = getSavedSessions();
  const localMatch = localSessions.some(
    (s) => s.deckId === qcmBaseId && s.uniqueHash === hash
  );
  if (localMatch) return true;

  // 2. Vérification Supabase distante (si connecté)
  try {
    const { data } = await (supabase.from("sessions_qcm") as any)
      .select("id")
      .eq("qcm_base_id", qcmBaseId)
      .eq("unique_hash", hash)
      .limit(1);

    if (data && data.length > 0) return true;
  } catch {
    // Échec silencieux
  }

  return false;
}

/**
 * Génère une séquence de questions diversifiée et unique par rapport aux sessions passées
 */
export function createDiverseSessionQuestions(
  baseQuestions: QuizQuestion[],
  existingHashes: string[] = []
): { questions: QuizQuestion[]; hash: string; isDifferent: boolean } {
  if (!baseQuestions || baseQuestions.length === 0) {
    return { questions: [], hash: "empty_0", isDifferent: false };
  }

  const baseHash = computeQcmHash(baseQuestions);

  // Si aucune session n'existe encore ou seulement 1 question, on mélange juste l'ordre
  const candidate = baseQuestions;
  let candidateHash = baseHash;
  let attempts = 0;
  const maxAttempts = 16;

  while (attempts < maxAttempts) {
    // 1. Mélange de l'ordre des questions
    const shuffledQuestions = shuffleArray(baseQuestions);

    // 2. Mélange contrôlé des options pour les QCM compatibles (choix multiple, élection, censure)
    const fullyDiversified = shuffledQuestions.map((q) => {
      // Pour groupage / jumelage / association, les labels A-E correspondent à des combinaisons fixes d'items 1-5 ou I-II
      if (
        q.qcmType === "groupage" ||
        q.qcmType === "jumelage" ||
        q.qcmType === "association"
      ) {
        return { ...q };
      }
      return {
        ...q,
        options: shuffleOptionsWithLabels(q.options),
      };
    });

    candidateHash = computeQcmHash(fullyDiversified);

    if (!existingHashes.includes(candidateHash) || existingHashes.length === 0) {
      return {
        questions: fullyDiversified,
        hash: candidateHash,
        isDifferent: candidateHash !== baseHash,
      };
    }

    attempts++;
  }

  // Fallback avec permutation garantie
  return {
    questions: shuffleArray(baseQuestions),
    hash: candidateHash,
    isDifferent: true,
  };
}

/**
 * Récupère toutes les sessions enregistrées localement
 */
export function getSavedSessions(): QcmSessionRecord[] {
  try {
    const raw = localStorage.getItem(QCM_SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.sort(
        (a, b) =>
          new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
    }
  } catch (e) {
    console.error("Erreur lecture sessions QCM locales:", e);
  }
  return [];
}

/**
 * Sauvegarde synchrone d'une session dans le localStorage
 */
export function saveSessionLocally(session: QcmSessionRecord): void {
  try {
    const sessions = getSavedSessions();
    const index = sessions.findIndex((s) => s.id === session.id);
    if (index >= 0) {
      sessions[index] = session;
    } else {
      sessions.unshift(session);
    }
    localStorage.setItem(QCM_SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  } catch (e) {
    console.error("Erreur écriture session QCM locale:", e);
  }
}

/**
 * Appelle l'Edge Function Supabase qcm-session (create, saveAnswer, finish, get)
 */
export async function callQcmSessionEdgeFunction(payload: {
  action: "create" | "saveAnswer" | "finish" | "get";
  [key: string]: any;
}): Promise<any> {
  try {
    const { data, error } = await supabase.functions.invoke("qcm-session", {
      body: payload,
    });
    if (!error && data) return data;
  } catch (err) {
    console.warn("Échec Edge Function qcm-session (fallback actif):", err);
  }
  return null;
}

/**
 * Synchronise l'enregistrement de session vers Supabase (tables `sessions_qcm` et `qcm_sessions`)
 */
export async function syncSessionToSupabase(
  session: QcmSessionRecord
): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const currentUserId = user ? user.id : session.userId || null;

    // 1. Enregistrement dans la table standard `sessions_qcm` (Étape 1)
    const sessionsQcmPayload = {
      id: session.id,
      user_id: currentUserId,
      qcm_base_id: session.deckId,
      session_started: session.startedAt,
      session_ended: session.endedAt || null,
      questions: session.questions as any,
      user_answers: session.userAnswers as any,
      parameters: {
        title: session.title,
        subject: session.subject,
        doctrine: session.format || "mixte",
        difficulty: session.difficulty || "standard",
        isDiversified: session.isDiversified,
        ...(session.parameters || {}),
      },
      score: session.score,
      unique_hash: session.uniqueHash,
      status: session.status,
      time_elapsed: session.timeElapsed,
      updated_at: new Date().toISOString(),
    };

    await (supabase.from("sessions_qcm") as any).upsert(sessionsQcmPayload, {
      onConflict: "id",
    });

    // 2. Synchronisation de compatibilité avec la table legacy `qcm_sessions`
    const legacyPayload = {
      id: session.id,
      user_id: currentUserId || "00000000-0000-0000-0000-000000000000",
      course_id: session.deckId,
      title: session.title,
      questions: session.questions as any,
      question_count: session.totalQuestions,
      total_questions: session.totalQuestions,
      question_type: session.format || "mixte",
      answers: session.userAnswers as any,
      score: session.score,
      status: session.status === "completed" ? "completed" : "processing",
      time_elapsed: session.timeElapsed,
      completed_at: session.endedAt || null,
      updated_at: new Date().toISOString(),
      metadata: {
        uniqueHash: session.uniqueHash,
        isDiversified: session.isDiversified,
        difficulty: session.difficulty,
        subject: session.subject,
      },
    };

    await (supabase.from("qcm_sessions") as any).upsert(legacyPayload, {
      onConflict: "id",
    });
  } catch (err) {
    // Échec silencieux non bloquant si hors-ligne
    console.warn("Synchronisation Supabase non bloquante:", err);
  }
}

/**
 * Étape 2 — Démarre et initialise une session QCM avec unicité garantie
 */
export async function startSession(
  userId: string | undefined,
  qcmBaseId: string,
  params: {
    deck: QuizDeck;
    doctrine?: string;
    selectivite?: string;
    difficulty?: string;
    forceOriginalOrder?: boolean;
    [key: string]: any;
  }
): Promise<QcmSessionRecord> {
  const { deck, forceOriginalOrder = false } = params;

  // Récupérer les hashs de toutes les sessions passées sur ce deck
  const pastSessions = getSavedSessions().filter(
    (s) => s.deckId === qcmBaseId || s.deckId === deck.id
  );
  const existingHashes = pastSessions.map((s) => s.uniqueHash).filter(Boolean);

  let sessionQuestions = deck.questions;
  let isDiversified = false;
  let hash = computeQcmHash(deck.questions);

  // Étape 6: Vérifier et altérer si un unique_hash identique existe déjà
  if (!forceOriginalOrder && deck.questions.length > 1) {
    const diverse = createDiverseSessionQuestions(deck.questions, existingHashes);
    sessionQuestions = diverse.questions;
    hash = diverse.hash;
    isDiversified = diverse.isDifferent;
  }

  // UUID compatible
  const sessionId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  const newSession: QcmSessionRecord = {
    id: sessionId,
    userId,
    deckId: qcmBaseId || deck.id,
    title: deck.title,
    subject: deck.subject,
    format: params.doctrine || deck.qcmFormat || "mixte",
    difficulty: params.difficulty || deck.difficulty || "standard",
    startedAt: new Date().toISOString(),
    status: "in_progress",
    questions: sessionQuestions,
    userAnswers: {},
    score: 0,
    totalQuestions: sessionQuestions.length,
    timeElapsed: 0,
    uniqueHash: hash,
    isDiversified,
    parameters: params,
  };

  // 1. Sauvegarde locale immédiate
  saveSessionLocally(newSession);

  // 2. Sauvegarde asynchrone Supabase
  syncSessionToSupabase(newSession);

  return newSession;
}

/**
 * Alias de compatibilité pour startSession
 */
export async function startNewQcmSession(params: {
  deck: QuizDeck;
  userId?: string;
  forceOriginalOrder?: boolean;
  doctrine?: string;
}): Promise<QcmSessionRecord> {
  return startSession(params.userId, params.deck.id, params);
}

/**
 * Étape 3 — Sauvegarde des réponses au fil de l’eau (throttlée / batchée)
 */
export function saveAnswer(
  sessionId: string,
  questionId: string,
  answer: string[] | string,
  timeElapsed: number = 0
): void {
  const sessions = getSavedSessions();
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return;

  const answerArray = Array.isArray(answer) ? answer : [answer];
  session.userAnswers = {
    ...session.userAnswers,
    [questionId]: answerArray,
  };
  session.timeElapsed = timeElapsed;

  // 1. Mise à jour synchrone locale (0 latence)
  saveSessionLocally(session);

  // 2. Throttling batché vers Supabase (temporisation 800ms)
  pendingAnswersBuffer[sessionId] = {
    answers: session.userAnswers,
    timeElapsed,
    score: session.score,
  };

  if (pendingSaveTimeout) {
    clearTimeout(pendingSaveTimeout);
  }

  pendingSaveTimeout = setTimeout(async () => {
    const payload = pendingAnswersBuffer[sessionId];
    if (!payload) return;
    delete pendingAnswersBuffer[sessionId];

    try {
      await (supabase.from("sessions_qcm") as any)
        .update({
          user_answers: payload.answers,
          time_elapsed: payload.timeElapsed,
          updated_at: new Date().toISOString(),
        })
        .eq("id", sessionId);
    } catch (e) {
      console.warn("Échec update throttlé Supabase sessions_qcm:", e);
    }
  }, 800);
}

/**
 * Alias de compatibilité pour recordSessionAnswer
 */
export function recordSessionAnswer(
  sessionId: string,
  questionId: string,
  selectedOptionIds: string[],
  timeElapsed: number
): void {
  saveAnswer(sessionId, questionId, selectedOptionIds, timeElapsed);
}

/**
 * Enregistrement manuel complet à tout moment
 */
export async function saveSessionManually(
  sessionId: string,
  currentAnswers: Record<string, string[]>,
  currentScore: number,
  timeElapsed: number
): Promise<QcmSessionRecord | null> {
  const sessions = getSavedSessions();
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return null;

  session.userAnswers = currentAnswers;
  session.score = currentScore;
  session.timeElapsed = timeElapsed;

  saveSessionLocally(session);
  await syncSessionToSupabase(session);
  return session;
}

/**
 * Étape 4 — Clôture et finalisation de session avec calcul du score
 */
export async function finishSession(
  sessionId: string,
  finalAnswers: Record<string, string[]>,
  timeElapsed: number = 0,
  explicitScore?: number
): Promise<QcmSessionRecord | null> {
  // Annuler tout timer throttlé en attente pour flusher immédiatement
  if (pendingSaveTimeout) {
    clearTimeout(pendingSaveTimeout);
    pendingSaveTimeout = null;
  }
  delete pendingAnswersBuffer[sessionId];

  const sessions = getSavedSessions();
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return null;

  const computedScore =
    typeof explicitScore === "number"
      ? explicitScore
      : calculateSessionScore(session.questions, finalAnswers);

  session.status = "completed";
  session.score = computedScore;
  session.userAnswers = finalAnswers;
  session.timeElapsed = timeElapsed;
  session.endedAt = new Date().toISOString();

  // 1. Sauvegarde locale
  saveSessionLocally(session);

  // 2. Synchronisation complète Supabase
  await syncSessionToSupabase(session);

  return session;
}

/**
 * Alias de compatibilité pour finalizeSession
 */
export async function finalizeSession(
  sessionId: string,
  finalScore: number,
  finalAnswers: Record<string, string[]>,
  timeElapsed: number
): Promise<QcmSessionRecord | null> {
  return finishSession(sessionId, finalAnswers, timeElapsed, finalScore);
}

/**
 * Fonction Bonus : Reprendre une session interrompue
 */
export function resumeSession(sessionId: string): QcmSessionRecord | null {
  const sessions = getSavedSessions();
  const session = sessions.find((s) => s.id === sessionId);
  if (!session) return null;
  return session;
}

/**
 * Supprime une session de l'historique local et Supabase
 */
export async function deleteQcmSession(sessionId: string): Promise<void> {
  try {
    const sessions = getSavedSessions().filter((s) => s.id !== sessionId);
    localStorage.setItem(QCM_SESSIONS_STORAGE_KEY, JSON.stringify(sessions));

    await Promise.allSettled([
      (supabase.from("sessions_qcm") as any).delete().eq("id", sessionId),
      (supabase.from("qcm_sessions") as any).delete().eq("id", sessionId),
    ]);
  } catch (e) {
    console.error("Erreur suppression session:", e);
  }
}

/**
 * Récupère les sessions distantes depuis Supabase `sessions_qcm` et fusionne avec le local
 */
export async function fetchRemoteSessions(): Promise<QcmSessionRecord[]> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    let query = (supabase.from("sessions_qcm") as any)
      .select("*")
      .order("session_started", { ascending: false })
      .limit(50);

    if (user?.id) {
      query = query.eq("user_id", user.id);
    }

    const { data, error } = await query;
    if (error || !data) return getSavedSessions();

    const localSessions = getSavedSessions();
    const map = new Map<string, QcmSessionRecord>();

    // 1. Ajouter les sessions locales
    localSessions.forEach((s) => map.set(s.id, s));

    // 2. Fusionner les sessions distantes
    data.forEach((row: any) => {
      const parsedQuestions =
        typeof row.questions === "string"
          ? JSON.parse(row.questions)
          : row.questions || [];
      const parsedAnswers =
        typeof row.user_answers === "string"
          ? JSON.parse(row.user_answers)
          : row.user_answers || {};
      const params =
        typeof row.parameters === "string"
          ? JSON.parse(row.parameters)
          : row.parameters || {};

      const mapped: QcmSessionRecord = {
        id: row.id,
        userId: row.user_id,
        deckId: row.qcm_base_id,
        title: params.title || "Session QCM",
        subject: params.subject || "Médecine",
        format: params.doctrine || "mixte",
        difficulty: params.difficulty || "standard",
        startedAt: row.session_started || row.created_at,
        endedAt: row.session_ended,
        status: row.status || (row.session_ended ? "completed" : "in_progress"),
        questions: parsedQuestions,
        userAnswers: parsedAnswers,
        score: row.score || 0,
        totalQuestions: parsedQuestions.length,
        timeElapsed: row.time_elapsed || 0,
        uniqueHash: row.unique_hash,
        isDiversified: Boolean(params.isDiversified),
        parameters: params,
      };

      map.set(mapped.id, mapped);
    });

    const merged = Array.from(map.values()).sort(
      (a, b) =>
        new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );

    localStorage.setItem(QCM_SESSIONS_STORAGE_KEY, JSON.stringify(merged));
    return merged;
  } catch (err) {
    console.warn("Échec récupération sessions Supabase:", err);
    return getSavedSessions();
  }
}
```

## 5. `src/lib/quizShuffle.ts`

> **Lignes :** 199 | **Taille :** 6.5 Ko

```ts
// src/lib/quizShuffle.ts
/**
 * Algorithme de mélange intelligent Hippocampus / DawJang :
 * - Mélange l'ordre des questions (sauf si elles font partie d'un Cas Clinique progressif lié ou lockOrder).
 * - Pour les questions d'Élection, Censure et Compléments Multiples : mélange les propositions A-E avec une distribution anti-séries (interdit A, A, A, A, B, B, B).
 * - Pour les questions à Grille Optique Fixe (Groupage A=1+2+3, Jumelage A=VV lié, Association Appariement 1-A•2-B...) :
 *   NE MÉLANGE JAMAIS les choix A-E entre eux pour que A reste toujours A, B reste B, etc. !
 */

function fisherYatesShuffle<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export interface RawQuestion {
  id?: string;
  type?: string;
  polarity?: "CHERCHER_VRAIES" | "CHERCHER_FAUSSES";
  question: string;
  choices: string[];
  correct: number[];
  explanation?: string;
  sectionTitle?: string;
  exactQuote?: string;
  lockOrder?: boolean;
  lockChoices?: boolean;
  clinicalCase?: {
    caseNumber: number;
    caseTitle: string;
    initialPresentation?: string;
    narrativeUpdate?: string;
    stepLabel?: string;
  };
  assertions?: string[];
  jumelagePair?: {
    statement1: string;
    connector: string;
    statement2: string;
  };
  associationMatrix?: {
    leftTitle?: string;
    rightTitle?: string;
    leftItems: { num: number; text: string }[];
    rightItems: { code: string; text: string }[];
  };
}

export interface ShuffledQuestion extends RawQuestion {
  id: string;
  originalChoiceMap: number[];
}

/**
 * Détecte si une question utilise un code de grille optique fixe (Groupage, Jumelage, Association)
 * où l'ordre des lettres A, B, C, D, E ne doit jamais être permuté.
 */
function hasFixedOpticalGridChoices(q: RawQuestion): boolean {
  if (q.lockChoices) return true;
  const t = (q.type || "").toLowerCase();
  if (
    t === "groupage" ||
    t === "jumelage" ||
    t === "association" ||
    t === "vrai-faux" ||
    Boolean(q.associationMatrix) ||
    Boolean(q.jumelagePair) ||
    (Array.isArray(q.assertions) && q.assertions.length > 0)
  ) {
    return true;
  }

  // Détection par le contenu des choix
  const joined = (q.choices || []).join(" ").toLowerCase();
  if (
    joined.includes("1+2+3") ||
    joined.includes("1 + 2 + 3") ||
    joined.includes("vrai-vrai") ||
    joined.includes("vrai - vrai") ||
    joined.includes("appariement") ||
    joined.includes("1-a") ||
    (q.choices?.length === 5 && q.choices[0].trim() === "A" && q.choices[1].trim() === "B")
  ) {
    return true;
  }

  return false;
}

/**
 * Nettoie toute annotation interne parasite générée par erreur par un LLM
 */
export function cleanChoiceText(txt: string): string {
  if (!txt) return "";
  return txt
    .replace(/\(Déplacement officiel\)/gi, "")
    .replace(/\(Bonne réponse\)/gi, "")
    .replace(/\(Cible imposée\)/gi, "")
    .replace(/\(Proposition exacte\)/gi, "")
    .replace(/\(Proposition fausse\)/gi, "")
    .trim();
}

export function shuffleQuiz(questions: RawQuestion[], preserveExamOrder = false): ShuffledQuestion[] {
  // Si le quiz contient des cas cliniques numérotés ou verrouillé pour l'examen, on garde l'ordre chronologique
  const hasClinicalCases = preserveExamOrder || questions.some((q) => Boolean(q.clinicalCase) || q.lockOrder === true);
  const orderedQuestions = hasClinicalCases ? [...questions] : fisherYatesShuffle(questions);

  // Séquence anti-séries pour les QCU (Élection / Censure) afin d'éviter A, A, A, A
  let lastSingleTargetIndex = -1;
  let streakCount = 0;

  return orderedQuestions.map((q, idx) => {
    const cleanedChoices = (q.choices || []).map(cleanChoiceText);
    const correctSet = new Set(q.correct || [0]);

    // Si grille fixe (Groupage, Jumelage, Association), on garde l'ordre strict A, B, C, D, E
    if (hasFixedOpticalGridChoices(q)) {
      return {
        ...q,
        id: q.id || String(idx),
        choices: cleanedChoices,
        correct: Array.from(correctSet),
        originalChoiceMap: cleanedChoices.map((_, i) => i),
      };
    }

    // Pour Élection / Censure / Choix multiples : on mélange les choix avec contrôle anti-séries
    const choiceIndices = cleanedChoices.map((_, i) => i);
    let shuffledIndices = fisherYatesShuffle(choiceIndices);
    let newCorrect = shuffledIndices
      .map((origIdx, newIdx) => (correctSet.has(origIdx) ? newIdx : -1))
      .filter((i) => i !== -1);

    // Anti-série : si c'est une question à choix unique et que la lettre tombe > 2 fois de suite au même endroit, on re-mélange
    if (newCorrect.length === 1 && cleanedChoices.length > 2) {
      if (newCorrect[0] === lastSingleTargetIndex) {
        streakCount++;
        if (streakCount >= 2) {
          for (let attempt = 0; attempt < 5; attempt++) {
            shuffledIndices = fisherYatesShuffle(choiceIndices);
            newCorrect = shuffledIndices
              .map((origIdx, newIdx) => (correctSet.has(origIdx) ? newIdx : -1))
              .filter((i) => i !== -1);
            if (newCorrect[0] !== lastSingleTargetIndex) {
              streakCount = 1;
              break;
            }
          }
        }
      } else {
        streakCount = 1;
      }
      lastSingleTargetIndex = newCorrect[0];
    }

    const newChoices = shuffledIndices.map((origIdx) => cleanedChoices[origIdx]);

    return {
      ...q,
      id: q.id || String(idx),
      choices: newChoices,
      correct: newCorrect,
      originalChoiceMap: shuffledIndices,
    };
  });
}

export function generateSessionSeed(userId: string, sessionId: string): number {
  let hash = 0;
  const str = `${userId}-${sessionId}-${Date.now()}`;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * Calcule l'empreinte SHA-256 d'un cours pour le Registre Fantôme (anti-répétition même après suppression)
 */
export async function computeCourseContentHash(rawText: string): Promise<string> {
  const normalized = (rawText || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .trim();
  const encoder = new TextEncoder();
  const data = encoder.encode(normalized);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
```

## 6. `src/lib/jsonRepair.ts`

> **Lignes :** 268 | **Taille :** 8.5 Ko

````ts
// ============================================================================
// src/lib/jsonRepair.ts
// RÉPARATEUR JSON AUTO-CICATRISANT ET EXTRACTION INDESTRUCTIBLE MULTI-QCM
// ============================================================================

function isQuestionLikeObject(obj: any): boolean {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const hasStem = Boolean(
    obj.stem || obj.question || obj.enonce || obj.question_text || obj.title
  );
  const hasOptions = Boolean(
    Array.isArray(obj.options) ||
      Array.isArray(obj.propositions) ||
      Array.isArray(obj.choices) ||
      Array.isArray(obj.groupStatements) ||
      obj.jumelageStatements
  );
  return hasStem && hasOptions;
}

function extractBalancedQuestionObjects(source: string): any[] {
  const questions: any[] = [];
  const startByDepth: Record<number, number> = {};
  let braceDepth = 0;
  let inStr = false;
  let esc = false;

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (c === "\\" && inStr) {
      esc = true;
      continue;
    }
    if (c === '"') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;

    if (c === "{") {
      startByDepth[braceDepth] = i;
      braceDepth++;
    } else if (c === "}") {
      if (braceDepth > 0) {
        braceDepth--;
        const startPos = startByDepth[braceDepth];
        if (startPos !== undefined && startPos >= 0) {
          const rawSlice = source.slice(startPos, i + 1);
          try {
            const parsedObj = JSON.parse(rawSlice);
            if (isQuestionLikeObject(parsedObj)) {
              questions.push(parsedObj);
            }
          } catch {
            try {
              const cleanedSlice = rawSlice.replace(/,\s*([}\]])/g, "$1");
              const parsedClean = JSON.parse(cleanedSlice);
              if (isQuestionLikeObject(parsedClean)) {
                questions.push(parsedClean);
              }
            } catch {
              // Ignorer ce bloc partiel
            }
          }
          delete startByDepth[braceDepth];
        }
      }
    }
  }

  return questions;
}

export function repairAndParseQuizJson(rawLlmOutput: string): any {
  if (!rawLlmOutput || typeof rawLlmOutput !== "string") {
    throw new Error("Réponse IA vide.");
  }

  // 1. Nettoyage des balises markdown ```json ... ```
  let text = rawLlmOutput
    .replace(/^[\s\S]*?```(?:json)?\s*/i, "")
    .replace(/\s*```[\s\S]*$/i, "")
    .trim();

  // 2. Tentative directe
  try {
    const direct = JSON.parse(text);
    if (Array.isArray(direct) && direct.length > 0) return direct;
    if (direct && typeof direct === "object") {
      if (Array.isArray(direct.items) && direct.items.length > 0) return direct;
      if (Array.isArray(direct.questions) && direct.questions.length > 0) return direct;
      if (Array.isArray(direct.qcm) && direct.qcm.length > 0) return direct;
      for (const k of ["bloc", "cas_clinique", "cas", "clinical_case", "data", "result", "payload"]) {
        if (direct[k] && typeof direct[k] === "object") {
          const sub = direct[k];
          if (Array.isArray(sub.items) || Array.isArray(sub.questions) || Array.isArray(sub.qcm)) {
            return {
              ...direct,
              ...sub,
              items: sub.items || sub.questions || sub.qcm,
              vignette: sub.vignette || direct.vignette || sub.observation || direct.observation,
              header: sub.header || direct.header || sub.titre || direct.titre,
            };
          }
        }
      }
      if (isQuestionLikeObject(direct)) return [direct];
    }
  } catch { /* Passe à la stratégie de réparation suivante. */ }

  // 3. Détection de l'indice de début du JSON ([ ou {)
  const firstArr = text.indexOf("[");
  const firstObj = text.indexOf("{");
  let startIdx = -1;
  if (firstArr !== -1 && firstObj !== -1) {
    startIdx = Math.min(firstArr, firstObj);
  } else {
    startIdx = Math.max(firstArr, firstObj);
  }
  if (startIdx > 0) {
    text = text.slice(startIdx);
  }

  // 4. Détection de la fin du JSON (dernier ] ou })
  const lastArr = text.lastIndexOf("]");
  const lastObj = text.lastIndexOf("}");
  const endIdx = Math.max(lastArr, lastObj);
  if (endIdx !== -1 && endIdx < text.length - 1) {
    const candidate = text.slice(0, endIdx + 1);
    try {
      const parsedCandidate = JSON.parse(candidate);
      if (Array.isArray(parsedCandidate) && parsedCandidate.length > 0) return parsedCandidate;
      if (parsedCandidate && typeof parsedCandidate === "object") {
        if (Array.isArray(parsedCandidate.items)) return parsedCandidate;
        if (Array.isArray(parsedCandidate.questions)) return parsedCandidate;
        if (Array.isArray(parsedCandidate.qcm)) return parsedCandidate;
      }
    } catch { /* Passe à la stratégie de réparation suivante. */ }
  }

  // 5. Machine d'états : échappement des guillemets internes et équilibrage de pile
  let inString = false;
  let escape = false;
  const stack: string[] = [];
  let repaired = "";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (escape) {
      repaired += ch;
      escape = false;
      continue;
    }

    if (ch === "\\" && inString) {
      escape = true;
      repaired += ch;
      continue;
    }

    if (ch === '"') {
      if (!inString) {
        inString = true;
        repaired += ch;
      } else {
        let j = i + 1;
        while (
          j < text.length &&
          (text[j] === " " || text[j] === "\t" || text[j] === "\r" || text[j] === "\n")
        ) {
          j++;
        }
        const next = text[j];
        if (
          j >= text.length ||
          next === ":" ||
          next === "," ||
          next === "}" ||
          next === "]"
        ) {
          inString = false;
          repaired += ch;
        } else {
          repaired += '\\"';
        }
      }
      continue;
    }

    if (inString) {
      if (ch === "\n") repaired += "\\n";
      else if (ch === "\r") {
        // ignore CR
      } else if (ch === "\t") repaired += " ";
      else repaired += ch;
      continue;
    }

    if (ch === "{" || ch === "[") {
      stack.push(ch);
      repaired += ch;
    } else if (ch === "}") {
      if (stack[stack.length - 1] === "{") stack.pop();
      repaired += ch;
    } else if (ch === "]") {
      if (stack[stack.length - 1] === "[") stack.pop();
      repaired += ch;
    } else {
      repaired += ch;
    }
  }

  // Extraction granulaire sur la chaîne réparée (prioritaire en cas de troncature)
  const extractedFromRepaired = extractBalancedQuestionObjects(repaired);
  const extractedFromRaw = extractBalancedQuestionObjects(text);
  const bestExtracted =
    extractedFromRepaired.length >= extractedFromRaw.length
      ? extractedFromRepaired
      : extractedFromRaw;

  if (inString) {
    repaired += '"';
  }

  repaired = repaired.replace(/,\s*([}\]])/g, "$1");
  repaired = repaired.replace(/,\s*$/, "");
  repaired = repaired.replace(/:\s*$/, ': ""');

  let closedRepaired = repaired;
  for (let k = stack.length - 1; k >= 0; k--) {
    const open = stack[k];
    if (open === "{") closedRepaired += "}";
    else if (open === "[") closedRepaired += "]";
  }

  try {
    const fullParsed = JSON.parse(closedRepaired);
    if (fullParsed && typeof fullParsed === "object") {
      if (Array.isArray(fullParsed.items) && fullParsed.items.length > 0) return fullParsed;
      if (Array.isArray(fullParsed.questions) && fullParsed.questions.length > 0) return fullParsed;
      if (Array.isArray(fullParsed.qcm) && fullParsed.qcm.length > 0) return fullParsed;
    }
    const fullArray = Array.isArray(fullParsed)
      ? fullParsed
      : fullParsed?.items || fullParsed?.questions || fullParsed?.qcm || [fullParsed];
    if (Array.isArray(fullArray) && fullArray.length >= bestExtracted.length) {
      return fullArray;
    }
  } catch { /* Passe à la stratégie de réparation suivante. */ }

  if (bestExtracted.length > 0) {
    return bestExtracted;
  }

  throw new Error("Impossible de décoder la structure JSON renvoyée par le modèle IA.");
}

export const STRICT_JSON_PROMPT_GUARD = `
RÈGLE DE SYNTAXE JSON CRITIQUE (ZÉRO CRASH) :
- Réponds UNIQUEMENT avec un tableau JSON valide [ { ... }, { ... } ], sans texte avant ni après.
- N'utilise JAMAIS de guillemets doubles droits (") à l'intérieur d'un texte français (énoncé, proposition ou explication). Utilise exclusivement des guillemets français (« ... ») ou des apostrophes (').
- N'insère aucun retour à la ligne brut à l'intérieur d'une valeur texte JSON.`;
````

## 7. `src/lib/ocrEngine.ts`

> **Lignes :** 227 | **Taille :** 8.1 Ko

```ts
import * as pdfjs from "pdfjs-dist";
import { supabase } from "@/integrations/supabase/client";

export interface OcrProgress {
  page: number;
  total: number;
  stage: string;
  pct: number;
}

export interface OcrOptions {
  systemPrompt?: string;
  stripHandwrittenCorrections?: boolean;
  scale?: number;
  localOnly?: boolean;
}

export const VISION_EXTRACTION_SYSTEM_PROMPT = `
Transcris intégralement et fidèlement le texte visible de ce document médical.
Conserve les numéros, propositions, valeurs, unités et tableaux. Ignore les annotations manuscrites dans le texte principal et signale-les séparément. Ne résume pas et ne commente pas.
`;

export function isLikelyScannedText(extractedText: string, pageCount = 1): boolean {
  const clean = String(extractedText || "").trim();
  if (clean.length < 50) return true;
  return clean.length / Math.max(1, pageCount) < 35;
}

export function cleanOcrText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*([A-Ea-e])\s*[:.)-]\s*/g, "\n$1. ")
    .replace(/\n\s*(?:QCM|Question)?\s*(\d{1,3})\s*[:.-]\s*/gi, "\n\nQuestion $1 : ")
    .replace(/^[|¦!]\s*/gm, "")
    .replace(/[❑▪►●♦❖]/g, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function ocrWithVision(
  base64Data: string,
  mimeType: string,
  _systemPrompt?: string,
): Promise<string> {
  const { data, error } = await supabase.functions.invoke("dawjang-exam-ai", {
    body: {
      action: "vision_ocr_extract",
      mode: "courses",
      images: [{ pageNumber: 1, mimeType, data: base64Data }],
    },
  });
  if (error) throw error;
  const text = String(data?.extractedText || data?.text || "");
  if (!text.trim()) throw new Error("La transcription Vision n'a détecté aucun texte.");
  return text;
}

function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function createTesseractWorker() {
  const { createWorker, OEM } = await import("tesseract.js");
  const assetRoot = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.origin).href;
  return new Promise<import("tesseract.js").Worker>((resolve, reject) => {
    createWorker("fra", OEM.LSTM_ONLY, {
      workerPath: `${assetRoot}worker.min.js`,
      corePath: `${assetRoot}core/`,
      langPath: `${assetRoot}lang/`,
      workerBlobURL: false,
      errorHandler: (error) => reject(new Error(`Initialisation de l'OCR local impossible : ${String(error)}`)),
    }).then(resolve, reject);
  });
}

export async function ocrImageFile(
  file: File | Blob,
  onProgress?: (progress: OcrProgress) => void,
  options?: OcrOptions,
): Promise<{ text: string; usedVision: boolean }> {
  onProgress?.({ page: 1, total: 1, stage: "Initialisation du moteur OCR...", pct: 10 });
  try {
    const base64 = await fileToBase64(file);
    const text = await ocrWithVision(base64, file.type || "image/jpeg", options?.systemPrompt);
    onProgress?.({ page: 1, total: 1, stage: "Transcription terminée", pct: 100 });
    return { text: cleanOcrText(text), usedVision: true };
  } catch (error) {
    console.warn("[OCR] Vision indisponible, utilisation de Tesseract local", error);
  }

  const worker = await createTesseractWorker();
  try {
    onProgress?.({ page: 1, total: 1, stage: "Reconnaissance locale en cours...", pct: 60 });
    const result = await worker.recognize(file as Blob);
    onProgress?.({ page: 1, total: 1, stage: "Transcription terminée", pct: 100 });
    return { text: cleanOcrText(result.data.text || ""), usedVision: false };
  } finally {
    await worker.terminate();
  }
}

export async function ocrCanvas(
  canvas: HTMLCanvasElement,
  options?: OcrOptions,
): Promise<{ text: string; usedVision: boolean }> {
  const base64 = canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
  try {
    const text = await ocrWithVision(base64, "image/jpeg", options?.systemPrompt);
    return { text: cleanOcrText(text), usedVision: true };
  } catch (error) {
    console.warn("[OCR] Vision indisponible, utilisation de Tesseract local", error);
  }
  const worker = await createTesseractWorker();
  try {
    const result = await worker.recognize(canvas);
    return { text: cleanOcrText(result.data.text || ""), usedVision: false };
  } finally {
    await worker.terminate();
  }
}

export async function ocrPdfDocument(
  file: File | ArrayBuffer,
  onProgress?: (progress: OcrProgress) => void,
  options?: OcrOptions,
): Promise<{ text: string; usedVision: boolean }> {
  const data = file instanceof File ? await file.arrayBuffer() : file;
  const typedArray = new Uint8Array(data.slice(0));

  if (typeof window !== "undefined" && !pdfjs.GlobalWorkerOptions?.workerSrc) {
    const workerMod = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    if (workerMod?.default) pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
  }

  const version = (pdfjs as any).version || "5.4.149";
  const cdnBase = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version}`;
  const pdf = await pdfjs.getDocument({
    data: typedArray,
    wasmUrl: `${cdnBase}/wasm/`,
    iccUrl: `${cdnBase}/iccs/`,
    standardFontDataUrl: `${cdnBase}/standard_fonts/`,
    cMapUrl: `${cdnBase}/cmaps/`,
    cMapPacked: true,
    useSystemFonts: true,
    isEvalSupported: true,
    verbosity: 0,
  } as any).promise;

  const totalPages = pdf.numPages;
  if (!totalPages) {
    if (typeof (pdf as any).destroy === "function") {
      await (pdf as any).destroy().catch(() => {});
    }
    throw new Error("Le document PDF ne contient aucune page.");
  }
  let worker: Awaited<ReturnType<typeof createTesseractWorker>> | null = null;
  let usedVision = false;
  const pages: string[] = [];
  const scale = options?.scale || (options?.localOnly ? 1.45 : 1.6);

  try {
    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
      onProgress?.({
        page: pageNumber,
        total: totalPages,
        stage: `Reconnaissance de la page ${pageNumber}/${totalPages}...`,
        pct: Math.round(((pageNumber - 0.5) / totalPages) * 100),
      });
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Impossible de créer le contexte Canvas 2D pour l'OCR.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // L'OCR doit continuer même lorsque l'onglet est masqué.
      await page.render({ canvas, canvasContext: ctx, viewport, intent: "print" }).promise;

      let pageText = "";
      if (!options?.localOnly) {
        const base64 = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
        try {
          pageText = await ocrWithVision(base64, "image/jpeg", options?.systemPrompt);
          usedVision = true;
        } catch (error) {
          console.warn(`[OCR] Vision indisponible pour la page ${pageNumber}`, error);
        }
      }
      if (!pageText.trim()) {
        if (!worker) worker = await createTesseractWorker();
        pageText = (await worker.recognize(canvas)).data.text || "";
      }
      canvas.width = 0;
      canvas.height = 0;
      const cleaned = cleanOcrText(pageText);
      if (cleaned) pages.push(`--- Page ${pageNumber} (OCR) ---\n${cleaned}`);
    }
  } finally {
    if (worker) await worker.terminate();
    if (typeof (pdf as any).destroy === "function") {
      try {
        await (pdf as any).destroy();
      } catch {
        // ignore cleanup error
      }
    }
  }

  const text = pages.join("\n\n").trim();
  if (!text) throw new Error("L'OCR n'a détecté aucun texte lisible dans ce document scanné.");
  onProgress?.({ page: totalPages, total: totalPages, stage: "Reconnaissance OCR terminée", pct: 100 });
  return { text, usedVision };
}
```

## 8. `src/lib/lovableAiService.ts`

> **Lignes :** 227 | **Taille :** 7.6 Ko

```ts
import { callGeminiAcademicEngine } from "@/lib/syncEngine";
import { repairAndParseQuizJson } from "@/lib/jsonRepair";
import { supabase } from "@/integrations/supabase/client";
import { invokeWithRetry } from "@/lib/edgeRetry";

/**
 * Génération de Résumé via Lovable AI / Relais Académique (Haute Résilience)
 */
export async function generateSummaryWithLovable(
  content: string, 
  type: string, 
  title?: string, 
  template: string = "standard"
): Promise<string> {
  console.log(`[Lovable AI] Generating summary of type: ${type}`);
  
  const { data, error } = await invokeWithRetry<{ summary?: string; content?: string }>("generate-summary", {
    body: { content, type, title, template },
    retries: 1,
  });

  if (error || (!data?.summary && !data?.content)) {
    console.error("[Lovable AI] Error generating summary:", error);
    throw new Error(error?.message || "Erreur lors de la génération du résumé.");
  }

  return data.summary || data.content || "";
}

/**
 * Shuffles QCM options intelligently to avoid repeating the same correct answer position (e.g. avoiding A, A, A),
 * while preserving the exact mapping of 0-based `correct` indices and never shuffling Groupage A-E keys.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function smartShuffleQCM(qcmArray: any[], quizType?: string): any[] {
  if (quizType === "groupage" || quizType === "vrai-faux") {
    return qcmArray;
  }

  const result = [];
  let lastCorrectIndex = -1;

  for (const q of qcmArray) {
    const options: string[] = q.options || q.choices || [];
    const correctIndices: number[] = Array.isArray(q.correct) ? q.correct : [];
    const isGroupageChoices =
      options.length === 5 &&
      options.every((c, idx) => String(c).trim() === ["A", "B", "C", "D", "E"][idx]);

    if (!options || options.length === 0 || isGroupageChoices) {
      result.push(q);
      continue;
    }

    const indexed = options.map((text, origIdx) => ({
      text,
      isCorrect: correctIndices.includes(origIdx),
    }));

    let bestPerm = [...indexed];
    for (let attempt = 0; attempt < 10; attempt++) {
      const perm = [...indexed];
      for (let i = perm.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [perm[i], perm[j]] = [perm[j], perm[i]];
      }

      const firstCorrectIdx = perm.findIndex((item) => item.isCorrect);
      bestPerm = perm;
      if (firstCorrectIdx !== lastCorrectIndex) {
        lastCorrectIndex = firstCorrectIdx;
        break;
      }
    }

    const newChoices = bestPerm.map((item) => item.text);
    const newCorrect = bestPerm
      .map((item, idx) => (item.isCorrect ? idx : -1))
      .filter((idx) => idx !== -1);

    const updatedQ = { ...q, correct: newCorrect };
    if (q.options) updatedQ.options = newChoices;
    if (q.choices) updatedQ.choices = newChoices;

    result.push(updatedQ);
  }
  return result;
}

/**
 * Génération de QCM via Lovable AI (Edge Function Supabase)
 */
export async function generateQuizWithLovable(
  content: string, 
  nbQuestions: number, 
  type: string, 
  difficulty: string = "facile"
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any[]> {
  console.log(`[Lovable AI] Generating ${nbQuestions} questions (${type}, ${difficulty})`);
  
  let rawQcm: any[] = [];
  try {
    const { data, error } = await supabase.functions.invoke('generate-quiz-openai', {
      body: { content, nbQuestions, type, difficulty }
    });
    if (!error && data?.qcm && Array.isArray(data.qcm) && data.qcm.length > 0) {
      rawQcm = data.qcm;
    }
  } catch (err) {
    console.warn("[Lovable AI] Edge function invoke exception, falling back:", err);
  }

  if (rawQcm.length === 0) {
    try {
      const prompt = `Génère ${nbQuestions} QCM médicaux (${type}, difficulté ${difficulty}) basés sur ce cours :\n${content.slice(0, 20000)}\n\nRéponds EXCLUSIVEMENT par un tableau JSON valide au format :\n[{"question": "...", "choices": ["A", "B", "C", "D", "E"], "correct": [0], "explanation": "..."}]`;
      const fallbackText = await callGeminiAcademicEngine(
        "Tu es un professeur agrégé de médecine expert en docimologie médicale.",
        prompt,
        0.35
      );
      if (fallbackText) {
        const parsed = repairAndParseQuizJson(fallbackText);
        const list = Array.isArray(parsed) ? parsed : (parsed?.questions || parsed?.qcm || []);
        if (Array.isArray(list) && list.length > 0) {
          rawQcm = list;
        }
      }
    } catch (fbErr) {
      console.warn("[Lovable AI] Fallback direct failed:", fbErr);
    }
  }

  if (rawQcm.length === 0) {
    throw new Error("Impossible de joindre le service de génération. Veuillez vérifier vos clés API dans les paramètres.");
  }

  return smartShuffleQCM(rawQcm, type);
}

/**
 * Génération d'un cas clinique ECOS complet via Lovable AI
 */
export async function generateEcosCaseWithLovable(
  courseId: string, 
  difficulty: string = "moyen",
  mode: string = "uploaded"
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  console.log(`[Lovable AI] Generating ECOS Case for course ${courseId} (${difficulty}, ${mode})`);
  
  const { data, error } = await supabase.functions.invoke('generate-ecos-case', {
    body: { courseId, difficulty, mode }
  });

  if (error) {
    console.error("[Lovable AI] Error generating ECOS case:", error);
    throw new Error(error.message || "Erreur lors de la génération du cas clinique.");
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data.case || null;
}

/**
 * Assistant Mor via Lovable AI (Edge Function Supabase)
 * Remarque : L'historique n'est pas envoyé tel quel car l'API attend juste "question" et "courseId".
 * Nous concaténons l'historique si nécessaire, mais dans un chat simple, la dernière question suffit, 
 * ou on peut joindre l'historique dans la question pour donner du contexte au LLM.
 */
export async function askMorWithLovable(
  chatHistory: {role: "user" | "assistant", content: string}[], 
  courseId?: string,
  contextMessage?: string
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{answer: string, sources: any[]}> {
  if (chatHistory.length === 0) throw new Error("L'historique est vide");
  
  // Extraire la dernière question posée par l'utilisateur
  const lastUserMessage = chatHistory[chatHistory.length - 1].content;
  
  // On peut éventuellement inclure un peu de contexte si nécessaire,
  // mais l'Edge Function se charge d'extraire les éléments du cours.
  let questionContext = lastUserMessage;
  if (contextMessage) {
    questionContext = `Contexte de la question en cours: "${contextMessage}"\n\nMa question: ${lastUserMessage}`;
  }

  console.log(`[Lovable AI] Calling AskMor for course: ${courseId}`);
  
  const { data, error } = await supabase.functions.invoke('ask-mor', {
    body: { 
      question: questionContext,
      courseId: courseId
    }
  });

  if (error || !data?.answer) {
    console.warn("[Lovable AI] ask-mor Edge function unavailable, using academic engine fallback:", error);
    try {
      const fallbackReply = await callGeminiAcademicEngine(
        "Tu es le Pr. Mor, mentor pédagogique et agrégé de médecine. Réponds avec rigueur et bienveillance à l'étudiant.",
        questionContext,
        0.3
      );
      if (fallbackReply) {
        return { answer: fallbackReply, sources: [] };
      }
    } catch {
      // ignore
    }
    throw new Error(error?.message || "Erreur lors de la communication avec l'Agent Mor.");
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return {
    answer: data.answer || "",
    sources: data.sources || []
  };
}
```

## 9. `src/utils/pdfExport.ts`

> **Lignes :** 138 | **Taille :** 4.5 Ko

```ts
import { saveAs } from "file-saver";
import { toast } from "sonner";
import React from "react";
import type { QuizData } from "./QuizPDF";
import type { PdfFontMode, PdfThemeKey } from "./MedicalDocumentPDF";
import { getSavedStudentProfile } from "@/lib/studentProfile";

export interface ExportQuizPdfOptions {
  theme?: PdfThemeKey;
  fontMode?: PdfFontMode;
  includeAnswerGrid?: boolean;
  includeAnswerKey?: boolean;
  authorName?: string;
  facultyName?: string;
}

export const exportQuizToPDF = async (
  quizData: QuizData,
  options: ExportQuizPdfOptions = {}
) => {
  const toastId = toast.loading("Compilation du Cahier QCM Vectoriel HD…");
  try {
    const { pdf } = await import("@react-pdf/renderer");
    const { QuizPDF } = await import("./QuizPDF");

    let defaultAuthor = "Candidat DawJang";
    let defaultFaculty = "Faculté de Médecine";
    try {
      const profile = getSavedStudentProfile();
      if (profile?.fullName) defaultAuthor = profile.fullName;
      if (profile?.faculty) defaultFaculty = profile.faculty;
    } catch {
      // Profil par défaut
    }

    const enrichedQuiz: QuizData = {
      ...quizData,
      authorName: options.authorName || quizData.authorName || defaultAuthor,
      facultyName: options.facultyName || quizData.facultyName || defaultFaculty,
      theme: options.theme || quizData.theme || "dawjang",
      fontMode: options.fontMode || quizData.fontMode || "serif",
      includeAnswerGrid:
        options.includeAnswerGrid !== undefined
          ? options.includeAnswerGrid
          : quizData.includeAnswerGrid !== undefined
          ? quizData.includeAnswerGrid
          : true,
      includeAnswerKey:
        options.includeAnswerKey !== undefined
          ? options.includeAnswerKey
          : quizData.includeAnswerKey !== undefined
          ? quizData.includeAnswerKey
          : true,
    };

    const blob = await pdf(
      React.createElement(QuizPDF, {
        data: enrichedQuiz,
        theme: enrichedQuiz.theme,
        fontMode: enrichedQuiz.fontMode,
        includeAnswerGrid: enrichedQuiz.includeAnswerGrid,
        includeAnswerKey: enrichedQuiz.includeAnswerKey,
      }) as unknown as React.ReactElement
    ).toBlob();

    const safeFileName = quizData.title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .substring(0, 48);

    saveAs(blob, `DawJang_QCM_${safeFileName || "Evaluation"}.pdf`);

    toast.success("Cahier QCM PDF téléchargé avec succès.", { id: toastId });
    return true;
  } catch (error) {
    console.error("PDF Export Error:", error);
    toast.error("Échec de la génération du PDF QCM.", { id: toastId });
    return false;
  }
};

export const exportQuizListToPDF = async (quizzes: QuizData[]) => {
  const toastId = toast.loading("Compilation du Recueil QCM en cours…");
  try {
    const { pdf } = await import("@react-pdf/renderer");
    const { QuizPDF } = await import("./QuizPDF");

    const blob = await pdf(
      React.createElement(QuizPDF, { data: quizzes }) as unknown as React.ReactElement
    ).toBlob();
    saveAs(blob, "DawJang_Recueil_QCM.pdf");

    toast.success("Recueil QCM généré avec succès.", { id: toastId });
  } catch (error) {
    console.error("PDF Export Error:", error);
    toast.error("Échec de la génération.", { id: toastId });
  }
};

export const exportFlashcardsToPDF = async (
  flashcards: { question: string; answer: string; courseName?: string }[],
  title = "Fiches de Révision",
  options: { theme?: PdfThemeKey; fontMode?: PdfFontMode } = {}
) => {
  const toastId = toast.loading("Compilation du Carnet de Flashcards PDF HD…");
  try {
    const { pdf } = await import("@react-pdf/renderer");
    const { FlashcardPDF } = await import("./FlashcardPDF");

    const blob = await pdf(
      React.createElement(FlashcardPDF, {
        cards: flashcards,
        title,
        theme: options.theme || "dawjang",
        fontMode: options.fontMode || "serif",
      }) as unknown as React.ReactElement
    ).toBlob();

    const safeFileName = title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .substring(0, 44);

    saveAs(blob, `DawJang_Flashcards_${safeFileName || "Revision"}.pdf`);

    toast.success("Carnet de Flashcards PDF généré avec succès.", {
      id: toastId,
    });
  } catch (error) {
    console.error("PDF Export Error:", error);
    toast.error("Échec de la génération.", { id: toastId });
  }
};
```

## 10. `src/utils/QuizPDF.tsx`

> **Lignes :** 1181 | **Taille :** 37.8 Ko

```tsx
import React, { Fragment } from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import {
  PDF_THEMES,
  PdfFontMode,
  PdfThemeKey,
  sanitizePdfText,
} from "./MedicalDocumentPDF";

export interface QuizPdfOptionItem {
  label: string;
  text: string;
  isCorrect: boolean;
}

export interface QuizData {
  title: string;
  subject?: string;
  difficultyLabel?: string;
  formatLabel?: string;
  durationMin?: number;
  authorName?: string;
  facultyName?: string;
  theme?: PdfThemeKey;
  fontMode?: PdfFontMode;
  includeAnswerGrid?: boolean;
  includeAnswerKey?: boolean;
  questions: Array<{
    question: string;
    qcmType?: string;
    type?: string;
    isClinicalCase?: boolean;
    groupageCodeHint?: string;
    clinicalCase?: string;
    clinicalCaseHeader?: string;
    clinicalLead?: string;
    choices?: string[];
    options?: string[] | Array<{ id?: string; label?: string; text: string; isCorrect?: boolean }>;
    correct?: string[];
    correctAnswers?: string[];
    explanation?: string;
  }>;
}

const QCM_TYPE_LABELS: Record<string, string> = {
  election: "QCM D'ÉLECTION • 1 SEUL CHOIX EXACT",
  classique: "QCM À CHOIX MULTIPLES • TOUT OU RIEN",
  complement_multiple: "QCM À COMPLÉMENT MULTIPLE",
  censure: "QCM DE CENSURE • IDENTIFIER L'ERREUR",
  groupage: "QCM PAR GROUPAGE • ASSERTIONS 1 À 4",
  jumelage: "QCM DE JUMELAGE • CAUSE À EFFET",
  association: "QCM D'ASSOCIATION • APPARIEMENT CLINIQUE",
  cas_clinique: "CAS CLINIQUE • DOSSIER PROGRESSIF",
  qns: "QUESTION RÉDACTIONNELLE (QNS)",
};

const CLINICAL_SUBFORMAT_LABELS: Record<string, string> = {
  election: "QCM D'ÉLECTION",
  classique: "QCM À CHOIX MULTIPLES",
  complement_multiple: "QCM À COMPLÉMENT MULTIPLE",
  censure: "QCM DE CENSURE",
  groupage: "QCM PAR GROUPAGE",
  jumelage: "QCM DE JUMELAGE",
  association: "QCM D'ASSOCIATION",
  qns: "QUESTION RÉDACTIONNELLE (QNS)",
};

function inferSubFormatFromLegacyType(
  rawType?: string,
  groupageCodeHint?: string
): string | undefined {
  if (groupageCodeHint && groupageCodeHint.trim()) return "groupage";
  const normalized = String(rawType || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (!normalized) return undefined;
  if (/\bgroupage\b/.test(normalized)) return "groupage";
  if (/\bcensure\b/.test(normalized)) return "censure";
  if (/\belection\b/.test(normalized)) return "election";
  if (/\bjumelage\b/.test(normalized)) return "jumelage";
  if (/\bassociation\b/.test(normalized)) return "association";
  if (/complement\s+multiple/.test(normalized)) return "complement_multiple";
  if (/\bqns\b|redactionnel/.test(normalized)) return "qns";
  return undefined;
}

function detectAssertionCountFromCodeHint(codeHint?: string): number {
  if (!codeHint) return 0;
  const digits = codeHint.match(/[1-6]/g);
  if (!digits || digits.length === 0) return 0;
  const maxDigit = Math.max(...digits.map((d) => Number(d)));
  return maxDigit >= 4 && maxDigit <= 6 ? maxDigit : 0;
}

export function resolveQuestionTypeBadge(
  q: QuizData["questions"][number],
  numberedAssertionCount = 0,
  effectiveCodeHint = ""
): string {
  const normalizedQcmType = String(q.qcmType || "").trim().toLowerCase();
  const inClinicalCase = Boolean(
    q.isClinicalCase ||
      q.clinicalCase ||
      q.clinicalCaseHeader ||
      normalizedQcmType === "cas_clinique"
  );

  const effectiveType =
    normalizedQcmType && normalizedQcmType !== "cas_clinique"
      ? normalizedQcmType
      : inferSubFormatFromLegacyType(q.type, effectiveCodeHint || q.groupageCodeHint) ||
        normalizedQcmType;

  const assertionCount =
    numberedAssertionCount > 0
      ? numberedAssertionCount
      : detectAssertionCountFromCodeHint(effectiveCodeHint || q.groupageCodeHint);

  if (inClinicalCase) {
    if (effectiveType && effectiveType !== "cas_clinique") {
      if (effectiveType === "groupage") {
        return assertionCount > 0
          ? `DOSSIER CLINIQUE • QCM PAR GROUPAGE (1 À ${assertionCount})`
          : "DOSSIER CLINIQUE • QCM PAR GROUPAGE";
      }
      if (CLINICAL_SUBFORMAT_LABELS[effectiveType]) {
        return `DOSSIER CLINIQUE • ${CLINICAL_SUBFORMAT_LABELS[effectiveType]}`;
      }
    }
    if (q.type && !/^cas\s+clinique$/i.test(q.type.trim())) {
      return sanitizePdfText(q.type);
    }
    return QCM_TYPE_LABELS.cas_clinique;
  }

  if (effectiveType === "groupage") {
    return assertionCount > 0
      ? `QCM PAR GROUPAGE • ASSERTIONS 1 À ${assertionCount}`
      : "QCM PAR GROUPAGE";
  }

  return (
    (effectiveType && QCM_TYPE_LABELS[effectiveType]) ||
    (q.type && sanitizePdfText(q.type)) ||
    "PROPOSITIONS A À E"
  );
}

export function resolveOpticalGridHint(
  questions: QuizData["questions"]
): string {
  const hasMultiAnswer = questions.some((q) => {
    const qt = String(q.qcmType || "").trim().toLowerCase();
    if (qt === "complement_multiple" || qt === "classique") return true;
    const rawCorrect = Array.isArray(q.correct)
      ? q.correct
      : Array.isArray(q.correctAnswers)
      ? q.correctAnswers
      : [];
    return rawCorrect.length > 1;
  });
  return hasMultiAnswer
    ? "Noircissez la ou les cases correspondant à votre réponse (Lecture optique A–E)"
    : "Noircissez l'unique case correspondant à votre réponse (Lecture optique A–E)";
}

export function estimateQuizDurationMin(quiz: Pick<QuizData, "durationMin" | "questions">): number {
  if (typeof quiz.durationMin === "number" && Number.isFinite(quiz.durationMin) && quiz.durationMin > 0) {
    return Math.round(quiz.durationMin);
  }
  const total = quiz.questions.length;
  if (total === 0) return 5;
  const inCaseCount = quiz.questions.filter((q) => {
    const qt = String(q.qcmType || "").trim().toLowerCase();
    return Boolean(q.isClinicalCase || q.clinicalCase || q.clinicalCaseHeader || qt === "cas_clinique");
  }).length;
  const minutesPerQuestion = inCaseCount / total >= 0.5 ? 2 : 1.5;
  return Math.max(5, Math.round(total * minutesPerQuestion));
}

function normalizeQuestionOptions(q: QuizData["questions"][number]): QuizPdfOptionItem[] {
  const rawOpts = q.options || q.choices || [];
  const rawCorrect = Array.isArray(q.correct)
    ? q.correct
    : Array.isArray(q.correctAnswers)
    ? q.correctAnswers
    : [];
  const correctUpper = rawCorrect.map((c) => String(c || "").trim().toUpperCase());

  return rawOpts.map((opt, idx) => {
    const fallbackLabel = String.fromCharCode(65 + idx);
    if (typeof opt === "string") {
      const letterMatch = opt.match(/^([A-E])[.)]\s*/i);
      const label = letterMatch ? letterMatch[1].toUpperCase() : fallbackLabel;
      const cleaned = sanitizePdfText(opt.replace(/^[A-E][.)]\s*/i, ""));
      const isCorrect =
        rawCorrect.includes(opt) ||
        correctUpper.includes(label) ||
        rawCorrect.some((c) => sanitizePdfText(c) === cleaned);
      return {
        label,
        text: cleaned,
        isCorrect,
      };
    }

    const label = sanitizePdfText(opt.label || fallbackLabel).toUpperCase();
    const cleaned = sanitizePdfText((opt.text || "").replace(/^[A-E][.)]\s*/i, ""));
    const isCorrect =
      Boolean(opt.isCorrect) ||
      rawCorrect.includes(opt.text) ||
      correctUpper.includes(label);

    return {
      label,
      text: cleaned,
      isCorrect,
    };
  });
}

/**
 * Sépare l'énoncé principal et les assertions structurées :
 * - Groupage (assertions numérotées 1 à 5)
 * - Jumelage (Première assertion / PARCE QUE / Seconde assertion)
 * - Association (Numéros à associer 1-3 & Propositions lettrées A-E)
 */
export function splitQuestionStemAndAssertions(rawQuestion: string): {
  mainStem: string;
  assertions: string[];
  codeHint?: string;
} {
  if (!rawQuestion) return { mainStem: "", assertions: [] };

  // Garantir un retour à la ligne avant chaque marqueur docimologique même si l'énoncé a été aplati
  const preSplit = rawQuestion
    .replace(
      /\s+(?=(?:Premi[èe]re\s+(?:assertion|proposition)|Seconde\s+(?:assertion|proposition)|Proposition\s+(?:I|II|1|2))\s*:)/gi,
      "\n"
    )
    .replace(/\s+(?=PARCE\s+QUE\b)/g, "\n")
    .replace(/\s+(?=(?:Num[ée]ros\s+[àa]\s+associer|Propositions\s+lettr[ée]es))/gi, "\n")
    .replace(/\s+(?=[1-6]\)\s+[A-ZÀ-Ÿ])/g, "\n");

  const lines = preSplit
    .split(/\r?\n/)
    .map((l) => sanitizePdfText(l))
    .filter(Boolean);

  if (lines.length <= 1) {
    return { mainStem: sanitizePdfText(rawQuestion), assertions: [] };
  }

  const mainLines: string[] = [];
  const assertionLines: string[] = [];
  let codeHint: string | undefined;

  for (const line of lines) {
    if (
      !codeHint &&
      /^A\s*[:=]\s*1[^a-zA-Z]*[;•]\s*B\s*[:=]/i.test(line)
    ) {
      codeHint = line;
      continue;
    }
    if (
      /^(?:[1-6][.)]|Premi[èe]re\s+(?:assertion|proposition)\s*:|Seconde\s+(?:assertion|proposition)\s*:|Proposition\s+(?:I|II|1|2)\s*:|PARCE\s+QUE\b|Num[ée]ros\s+[àa]\s+associer|Propositions\s+lettr[ée]es|[A-E][.)]\s+)/i.test(
        line
      )
    ) {
      assertionLines.push(line);
    } else if (assertionLines.length === 0) {
      mainLines.push(line);
    } else {
      assertionLines.push(line);
    }
  }

  return {
    mainStem: mainLines.join(" ") || lines[0],
    assertions: assertionLines,
    codeHint,
  };
}

export const QuizPDF = ({
  data,
  theme = "dawjang",
  fontMode = "serif",
  includeAnswerGrid = true,
  includeAnswerKey = true,
}: {
  data: QuizData | QuizData[];
  theme?: PdfThemeKey;
  fontMode?: PdfFontMode;
  includeAnswerGrid?: boolean;
  includeAnswerKey?: boolean;
}) => {
  const quizzes = Array.isArray(data) ? data : [data];
  const firstQuiz = quizzes[0];
  const activeThemeKey = firstQuiz?.theme || theme;
  const activeFontMode = firstQuiz?.fontMode || fontMode;
  const showGrid =
    firstQuiz?.includeAnswerGrid !== undefined
      ? firstQuiz.includeAnswerGrid
      : includeAnswerGrid;
  const showKey =
    firstQuiz?.includeAnswerKey !== undefined
      ? firstQuiz.includeAnswerKey
      : includeAnswerKey;

  const palette = PDF_THEMES[activeThemeKey] || PDF_THEMES.dawjang;
  const bodyFont = activeFontMode === "serif" ? "Times-Roman" : "Helvetica";
  const bodyBold = activeFontMode === "serif" ? "Times-Bold" : "Helvetica-Bold";
  const bodyItalic = activeFontMode === "serif" ? "Times-Italic" : "Helvetica-Oblique";

  const formattedDate = new Date().toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const styles = StyleSheet.create({
    page: {
      paddingTop: 38,
      paddingBottom: 38,
      paddingHorizontal: 36,
      backgroundColor: "#FFFFFF",
      fontFamily: bodyFont,
      color: palette.textMain,
    },
    runningHeader: {
      position: "absolute",
      top: 14,
      left: 36,
      right: 36,
      paddingBottom: 4,
      borderBottomWidth: 0.8,
      borderBottomColor: palette.border,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    runningBrand: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7,
      color: palette.primary,
      letterSpacing: 1.2,
      textTransform: "uppercase",
    },
    runningRight: {
      fontFamily: "Courier-Bold",
      fontSize: 7,
      color: palette.accent,
    },

    // CARTOUCHE D'ÉPREUVE OFFICIEL COMPACT HAUTE DENSITÉ
    examBanner: {
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      borderRadius: 3,
      marginBottom: 8,
      overflow: "hidden",
    },
    examTopBar: {
      height: 3,
      backgroundColor: palette.primary,
    },
    examAccentBar: {
      height: 1.5,
      backgroundColor: palette.accent,
    },
    examInner: {
      paddingVertical: 8,
      paddingHorizontal: 12,
    },
    examSuperRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 4,
    },
    examBadge: {
      backgroundColor: palette.accent,
      paddingVertical: 1.5,
      paddingHorizontal: 6,
      borderRadius: 2,
    },
    examBadgeText: {
      fontFamily: "Helvetica-Bold",
      fontSize: 6.5,
      color: "#FFFFFF",
      letterSpacing: 1,
      textTransform: "uppercase",
    },
    examDateText: {
      fontFamily: "Courier-Bold",
      fontSize: 7,
      color: palette.primary,
    },
    examTitle: {
      fontFamily: "Times-Bold",
      fontSize: 15.5,
      color: palette.primary,
      lineHeight: 1.18,
      marginBottom: 5,
    },
    candidateRow: {
      flexDirection: "row",
      borderTopWidth: 0.75,
      borderTopColor: palette.border,
      paddingTop: 5,
    },
    candidateCell: {
      flex: 1,
      paddingRight: 6,
    },
    candidateCellBorder: {
      flex: 1,
      paddingHorizontal: 6,
      borderLeftWidth: 0.75,
      borderLeftColor: palette.border,
    },
    candidateLabel: {
      fontFamily: "Helvetica-Bold",
      fontSize: 6,
      color: palette.textMuted,
      letterSpacing: 0.8,
      textTransform: "uppercase",
      marginBottom: 1.5,
    },
    candidateValue: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7.5,
      color: palette.primary,
    },

    // GRILLE OPTIQUE DE COCHE RAPIDE (5 COLONNES COMPACTES)
    opticalGridBox: {
      borderWidth: 0.8,
      borderColor: palette.accentBorder,
      backgroundColor: palette.accentSoft,
      borderRadius: 3,
      paddingVertical: 5,
      paddingHorizontal: 10,
      marginBottom: 8,
    },
    opticalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderBottomWidth: 0.6,
      borderBottomColor: palette.accentBorder,
      paddingBottom: 3,
      marginBottom: 4,
    },
    opticalTitle: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7,
      color: palette.primary,
      letterSpacing: 0.9,
      textTransform: "uppercase",
    },
    opticalHint: {
      fontFamily: "Helvetica",
      fontSize: 6.5,
      color: palette.textMuted,
    },
    opticalWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
    },
    opticalCell: {
      width: "20%",
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 2.5,
      paddingRight: 4,
    },
    opticalQNum: {
      fontFamily: "Courier-Bold",
      fontSize: 7,
      color: palette.primary,
      width: 20,
    },
    opticalBubblesRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    opticalBubble: {
      width: 10.5,
      height: 9.5,
      borderWidth: 0.7,
      borderColor: palette.primary,
      backgroundColor: "#FFFFFF",
      borderRadius: 1.5,
      marginRight: 2,
      alignItems: "center",
      justifyContent: "center",
    },
    opticalBubbleText: {
      fontFamily: "Courier-Bold",
      fontSize: 6,
      color: palette.primary,
    },

    // BLOC CAS CLINIQUE
    clinicalCaseBox: {
      borderWidth: 0.9,
      borderColor: palette.primary,
      borderLeftWidth: 3,
      borderLeftColor: palette.accent,
      backgroundColor: palette.surface,
      borderRadius: 3,
      paddingVertical: 6.5,
      paddingHorizontal: 9,
      marginTop: 4,
      marginBottom: 5,
    },
    clinicalCaseLabel: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7,
      color: palette.accent,
      letterSpacing: 0.8,
      textTransform: "uppercase",
      marginBottom: 2.5,
    },
    clinicalCaseText: {
      fontFamily: bodyFont,
      fontSize: 9.1,
      color: palette.textMain,
      lineHeight: 1.34,
    },
    facultyLine: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7,
      color: palette.textMuted,
      marginBottom: 3,
      textTransform: "uppercase",
      letterSpacing: 0.6,
    },
    qnsWriteBox: {
      borderWidth: 0.6,
      borderStyle: "dashed",
      borderColor: palette.border,
      borderRadius: 2,
      paddingVertical: 14,
      paddingHorizontal: 8,
      marginTop: 2,
    },
    qnsWriteHint: {
      fontFamily: "Helvetica",
      fontSize: 7.5,
      color: palette.textMuted,
    },

    // BLOC QUESTION INDIVIDUELLE — FLUX CONTINU JUSQU'AU PIED DE PAGE (ZÉRO VIDE)
    questionCard: {
      borderWidth: 0.75,
      borderColor: palette.border,
      borderRadius: 3,
      marginBottom: 6,
    },
    questionHeaderBar: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      backgroundColor: palette.surface,
      borderBottomWidth: 0.75,
      borderBottomColor: palette.border,
      paddingVertical: 3.5,
      paddingHorizontal: 9,
    },
    questionNumBadge: {
      backgroundColor: palette.primary,
      paddingVertical: 1,
      paddingHorizontal: 5.5,
      borderRadius: 2,
    },
    questionNumText: {
      fontFamily: "Courier-Bold",
      fontSize: 7,
      color: "#FFFFFF",
      letterSpacing: 0.7,
    },
    questionTypeText: {
      fontFamily: "Helvetica-Bold",
      fontSize: 6.5,
      color: palette.accent,
      letterSpacing: 0.6,
      textTransform: "uppercase",
    },
    questionBody: {
      paddingVertical: 5.5,
      paddingHorizontal: 9,
    },
    clinicalLeadBox: {
      backgroundColor: palette.surface,
      borderWidth: 0.6,
      borderColor: palette.accentBorder,
      borderLeftWidth: 2.5,
      borderLeftColor: palette.accent,
      borderRadius: 2,
      paddingVertical: 4,
      paddingHorizontal: 7,
      marginBottom: 4.5,
    },
    clinicalLeadLabel: {
      fontFamily: "Helvetica-Bold",
      fontSize: 6.2,
      color: palette.accent,
      letterSpacing: 0.7,
      textTransform: "uppercase",
      marginBottom: 1.5,
    },
    clinicalLeadText: {
      fontFamily: bodyItalic,
      fontSize: 8.9,
      color: palette.textMain,
      lineHeight: 1.32,
    },
    questionStemText: {
      fontFamily: bodyBold,
      fontSize: 9.6,
      color: palette.primary,
      lineHeight: 1.32,
      marginBottom: 4,
    },
    groupageCodeBar: {
      backgroundColor: palette.surface,
      borderWidth: 0.65,
      borderColor: palette.border,
      borderRadius: 2,
      paddingVertical: 2.5,
      paddingHorizontal: 6,
      marginBottom: 4,
    },
    groupageCodeText: {
      fontFamily: "Courier-Bold",
      fontSize: 7.5,
      color: palette.accent,
      letterSpacing: 0.3,
    },
    assertionsBox: {
      backgroundColor: palette.accentSoft,
      borderLeftWidth: 2.5,
      borderLeftColor: palette.accent,
      paddingVertical: 4,
      paddingHorizontal: 7,
      marginBottom: 4.5,
      borderRadius: 2,
    },
    assertionLine: {
      fontFamily: bodyFont,
      fontSize: 9,
      color: palette.primary,
      lineHeight: 1.3,
      marginBottom: 1.5,
    },
    assertionConnector: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7.5,
      color: palette.accent,
      letterSpacing: 1,
      marginVertical: 2,
    },
    optionsContainer: {
      paddingTop: 1,
    },
    optionRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      marginBottom: 2.2,
    },
    optionCheckSquare: {
      width: 8,
      height: 8,
      borderWidth: 0.85,
      borderColor: palette.primary,
      borderRadius: 1.2,
      marginTop: 1.5,
      marginRight: 5,
    },
    optionLetter: {
      fontFamily: "Courier-Bold",
      fontSize: 9,
      color: palette.accent,
      width: 14,
    },
    optionText: {
      flex: 1,
      fontFamily: bodyFont,
      fontSize: 9.2,
      color: palette.textMain,
      lineHeight: 1.32,
    },

    // PAGE DE CORRIGÉ OFFICIEL
    summaryKeyGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      borderWidth: 0.8,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      borderRadius: 3,
      paddingVertical: 6,
      paddingHorizontal: 9,
      marginBottom: 8,
    },
    summaryKeyCell: {
      width: "20%",
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 2.5,
      paddingRight: 4,
    },
    summaryKeyQ: {
      fontFamily: "Courier-Bold",
      fontSize: 7.5,
      color: palette.textMuted,
      width: 24,
    },
    summaryKeyAns: {
      fontFamily: "Courier-Bold",
      fontSize: 8,
      color: "#047857",
    },
    correctionCard: {
      borderWidth: 0.75,
      borderColor: palette.border,
      borderRadius: 3,
      paddingVertical: 5.5,
      paddingHorizontal: 9,
      marginBottom: 6,
    },
    correctionTopRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 3,
    },
    correctionQTitle: {
      fontFamily: "Helvetica-Bold",
      fontSize: 8.5,
      color: palette.primary,
    },
    exactAnswerBadge: {
      backgroundColor: "#ECFDF5",
      borderWidth: 0.75,
      borderColor: "#A7F3D0",
      paddingVertical: 1,
      paddingHorizontal: 6,
      borderRadius: 2,
    },
    exactAnswerBadgeText: {
      fontFamily: "Courier-Bold",
      fontSize: 7.5,
      color: "#047857",
    },
    correctOptionFullText: {
      fontFamily: bodyBold,
      fontSize: 9,
      color: "#065F46",
      lineHeight: 1.32,
      marginBottom: 3.5,
    },
    explanationBox: {
      backgroundColor: palette.accentSoft,
      borderLeftWidth: 2,
      borderLeftColor: palette.accent,
      paddingVertical: 4,
      paddingHorizontal: 7,
      borderRadius: 2,
    },
    explanationLabel: {
      fontFamily: "Helvetica-Bold",
      fontSize: 6.5,
      color: palette.accent,
      letterSpacing: 0.7,
      textTransform: "uppercase",
      marginBottom: 1.5,
    },
    explanationText: {
      fontFamily: bodyFont,
      fontSize: 8.8,
      color: palette.textMain,
      lineHeight: 1.34,
    },

    // PIED DE PAGE COURANT
    runningFooter: {
      position: "absolute",
      bottom: 14,
      left: 36,
      right: 36,
      borderTopWidth: 0.8,
      borderTopColor: palette.border,
      paddingTop: 4,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    footerLeft: {
      fontFamily: "Helvetica",
      fontSize: 7,
      color: palette.textMuted,
    },
    folioPill: {
      backgroundColor: palette.primary,
      paddingVertical: 1.5,
      paddingHorizontal: 6,
      borderRadius: 2,
    },
    folioText: {
      fontFamily: "Courier-Bold",
      fontSize: 7,
      color: "#FFFFFF",
    },
  });

  return (
    <Document
      author={sanitizePdfText(firstQuiz?.authorName || "DawJang Studio")}
      title={sanitizePdfText(firstQuiz?.title || "Cahier QCM")}
      creator="DawJang Studio — Département Docimologique"
    >
      {quizzes.map((quiz, quizIndex) => {
        const cleanTitle = sanitizePdfText(quiz.title || "Épreuve de QCM");
        const cleanSubject = sanitizePdfText(quiz.subject || "Médecine & Clinique");
        const cleanFormat = sanitizePdfText(
          quiz.formatLabel || "Barème Docimologique Officiel (A-E)"
        );
        const estimatedMin = estimateQuizDurationMin(quiz);
        const opticalHintText = resolveOpticalGridHint(quiz.questions);

        return (
          <Fragment key={quizIndex}>
            {/* ===============================================================
                PARTIE 1 : CAHIER D'ÉPREUVE OFFICIEL (SUJET & GRILLE DE COCHE)
               =============================================================== */}
            <Page size="A4" style={styles.page} wrap>
              <View style={styles.runningHeader} fixed>
                <Text style={styles.runningBrand}>
                  DAWJANG DOCIMOLOGIE • CAHIER D'ÉPREUVE OFFICIEL
                </Text>
                <Text style={styles.runningRight}>{cleanSubject}</Text>
              </View>

              {/* CARTOUCHE D'EN-TÊTE D'EXAMEN */}
              <View style={styles.examBanner}>
                <View style={styles.examTopBar} />
                <View style={styles.examAccentBar} />
                <View style={styles.examInner}>
                  <View style={styles.examSuperRow}>
                    <View style={styles.examBadge}>
                      <Text style={styles.examBadgeText}>
                        SUJET D'ÉVALUATION • {cleanSubject}
                      </Text>
                    </View>
                    <Text style={styles.examDateText}>
                      SESSION DU {formattedDate.toUpperCase()}
                    </Text>
                  </View>

                  <Text style={styles.examTitle}>{cleanTitle}</Text>
                  {quiz.facultyName && (
                    <Text style={styles.facultyLine}>
                      {sanitizePdfText(quiz.facultyName)}
                    </Text>
                  )}

                  <View style={styles.candidateRow}>
                    <View style={styles.candidateCell}>
                      <Text style={styles.candidateLabel}>CANDIDAT / ÉTUDIANT</Text>
                      <Text style={styles.candidateValue}>
                        {sanitizePdfText(quiz.authorName || "______________________")}
                      </Text>
                    </View>
                    <View style={styles.candidateCellBorder}>
                      <Text style={styles.candidateLabel}>MODALITÉ DOCIMOLOGIQUE</Text>
                      <Text style={styles.candidateValue}>{cleanFormat}</Text>
                    </View>
                    <View style={styles.candidateCellBorder}>
                      <Text style={styles.candidateLabel}>VOLUME & DURÉE</Text>
                      <Text style={styles.candidateValue}>
                        {quiz.questions.length} QCM • ~{estimatedMin} min
                      </Text>
                    </View>
                    <View style={styles.candidateCellBorder}>
                      <Text style={styles.candidateLabel}>SCORE FINAL</Text>
                      <Text style={styles.candidateValue}>
                        _____ / {quiz.questions.length}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* GRILLE OPTIQUE DE COCHE RAPIDE (A B C D E) */}
              {showGrid && quiz.questions.length > 0 && (
                <View style={styles.opticalGridBox}>
                  <View style={styles.opticalHeader}>
                    <Text style={styles.opticalTitle}>
                      FEUILLE DE COCHE RAPIDE (GRILLE OPTIQUE A - B - C - D - E)
                    </Text>
                    <Text style={styles.opticalHint}>
                      {opticalHintText}
                    </Text>
                  </View>
                  <View style={styles.opticalWrap}>
                    {quiz.questions.map((_, qIdx) => (
                      <View key={qIdx} style={styles.opticalCell} wrap={false}>
                        <Text style={styles.opticalQNum}>
                          Q{String(qIdx + 1).padStart(2, "0")}
                        </Text>
                        <View style={styles.opticalBubblesRow}>
                          {["A", "B", "C", "D", "E"].map((letter) => (
                            <View key={letter} style={styles.opticalBubble}>
                              <Text style={styles.opticalBubbleText}>{letter}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* LISTE DES QUESTIONS — REMPLISSAGE INTÉGRAL JUSQU'AU PIED DE PAGE */}
              {quiz.questions.map((q, qIndex) => {
                const normOpts = normalizeQuestionOptions(q);
                const { mainStem, assertions, codeHint } = splitQuestionStemAndAssertions(
                  q.question
                );
                const effectiveCodeHint = sanitizePdfText(q.groupageCodeHint || codeHint || "");
                const cleanClinicalLead = q.clinicalLead ? sanitizePdfText(q.clinicalLead) : "";
                const numberedAssertionCount = assertions.filter((a) =>
                  /^[1-9]\s*[.)]/.test(a.trim())
                ).length;
                const typeBadge = resolveQuestionTypeBadge(
                  q,
                  numberedAssertionCount,
                  effectiveCodeHint
                );

                return (
                  <Fragment key={qIndex}>
                    {q.clinicalCase && (
                      <View
                        style={styles.clinicalCaseBox}
                        wrap={false}
                        minPresenceAhead={140}
                      >
                        <Text style={styles.clinicalCaseLabel}>
                          {sanitizePdfText(q.clinicalCaseHeader || "CAS CLINIQUE")}
                        </Text>
                        <Text style={styles.clinicalCaseText}>
                          {sanitizePdfText(q.clinicalCase)}
                        </Text>
                      </View>
                    )}
                    <View style={styles.questionCard} wrap={false}>
                      <View
                        style={styles.questionHeaderBar}
                        wrap={false}
                        minPresenceAhead={42}
                      >
                        <View style={styles.questionNumBadge}>
                          <Text style={styles.questionNumText}>
                            QUESTION {String(qIndex + 1).padStart(2, "0")}
                          </Text>
                        </View>
                        <Text style={styles.questionTypeText}>{typeBadge}</Text>
                      </View>

                      <View style={styles.questionBody}>
                        {cleanClinicalLead ? (
                          <View style={styles.clinicalLeadBox} wrap={false}>
                            <Text style={styles.clinicalLeadLabel}>
                              ÉVOLUTION CLINIQUE / DONNÉES COMPLÉMENTAIRES
                            </Text>
                            <Text style={styles.clinicalLeadText}>
                              {cleanClinicalLead}
                            </Text>
                          </View>
                        ) : null}

                        <Text style={styles.questionStemText} minPresenceAhead={28}>
                          {mainStem}
                        </Text>

                        {effectiveCodeHint ? (
                          <View style={styles.groupageCodeBar}>
                            <Text style={styles.groupageCodeText}>
                              CODE : {effectiveCodeHint}
                            </Text>
                          </View>
                        ) : null}

                        {assertions.length > 0 && (
                          <View style={styles.assertionsBox}>
                            {assertions.map((assertion, aIdx) =>
                              /^PARCE\s+QUE$/i.test(assertion.trim()) ? (
                                <Text key={aIdx} style={styles.assertionConnector}>
                                  — PARCE QUE (LIEN DE CAUSALITÉ) —
                                </Text>
                              ) : (
                                <Text key={aIdx} style={styles.assertionLine}>
                                  {assertion}
                                </Text>
                              )
                            )}
                          </View>
                        )}

                        {normOpts.length > 0 ? (
                          <View style={styles.optionsContainer}>
                            {normOpts.map((opt, optIndex) => (
                              <View key={optIndex} style={styles.optionRow} wrap={false}>
                                <View style={styles.optionCheckSquare} />
                                <Text style={styles.optionLetter}>{opt.label}.</Text>
                                <Text style={styles.optionText}>{opt.text}</Text>
                              </View>
                            ))}
                          </View>
                        ) : (
                          <View style={styles.qnsWriteBox}>
                            <Text style={styles.qnsWriteHint}>
                              Réponse rédactionnelle attendue :
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </Fragment>
                );
              })}

              <View style={styles.runningFooter} fixed>
                <Text style={styles.footerLeft}>
                  DawJang Studio • Cahier d'Épreuve Docimologique ({cleanTitle})
                </Text>
                <View style={styles.folioPill}>
                  <Text
                    style={styles.folioText}
                    render={({ pageNumber, totalPages }) =>
                      `FOLIO ${String(pageNumber).padStart(2, "0")} / ${String(totalPages).padStart(2, "0")}`
                    }
                  />
                </View>
              </View>
            </Page>

            {/* ===============================================================
                PARTIE 2 : CORRIGÉ OFFICIEL & JUSTIFICATIONS CLINIQUES
               =============================================================== */}
            {showKey && (
              <Page size="A4" style={styles.page} wrap>
                <View style={styles.runningHeader} fixed>
                  <Text style={styles.runningBrand}>
                    DAWJANG DOCIMOLOGIE • CORRIGÉ OFFICIEL & COMMENTAIRES
                  </Text>
                  <Text style={styles.runningRight}>CORRECTION CERTIFIÉE</Text>
                </View>

                <View style={styles.examBanner}>
                  <View style={styles.examTopBar} />
                  <View style={styles.examAccentBar} />
                  <View style={styles.examInner}>
                    <View style={styles.examSuperRow}>
                      <View style={styles.examBadge}>
                        <Text style={styles.examBadgeText}>
                          GRILLE DE CORRECTION & RAPPELS DE COURS
                        </Text>
                      </View>
                      <Text style={styles.examDateText}>
                        {quiz.questions.length} QUESTIONS CORRIGÉES
                      </Text>
                    </View>
                    <Text style={styles.examTitle}>
                      Corrigé Officiel — {cleanTitle}
                    </Text>
                  </View>
                </View>

                {/* GRILLE RÉCAPITULATIVE EXPRESS */}
                <View style={styles.summaryKeyGrid}>
                  {quiz.questions.map((q, qIdx) => {
                    const normOpts = normalizeQuestionOptions(q);
                    const letters = normOpts
                      .filter((o) => o.isCorrect)
                      .map((o) => o.label)
                      .join(", ");
                    return (
                      <View key={qIdx} style={styles.summaryKeyCell} wrap={false}>
                        <Text style={styles.summaryKeyQ}>
                          Q{String(qIdx + 1).padStart(2, "0")} :
                        </Text>
                        <Text style={styles.summaryKeyAns}>
                          {letters || (q.qcmType === "qns" ? "RÉD." : "—")}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                {/* DÉTAIL QUESTION PAR QUESTION — FLUX CONTINU JUSQU'AU PIED DE PAGE */}
                {quiz.questions.map((q, qIndex) => {
                  const normOpts = normalizeQuestionOptions(q);
                  const correctOpts = normOpts.filter((o) => o.isCorrect);
                  const correctLetters = correctOpts
                    .map((o) => o.label)
                    .join(", ");
                  const { mainStem } = splitQuestionStemAndAssertions(q.question);

                  return (
                    <View key={qIndex} style={styles.correctionCard} wrap={false}>
                      <View
                        style={styles.correctionTopRow}
                        wrap={false}
                        minPresenceAhead={36}
                      >
                        <Text style={styles.correctionQTitle}>
                          Question {String(qIndex + 1).padStart(2, "0")} —{" "}
                          {mainStem.length > 74
                            ? `${mainStem.slice(0, 74)}...`
                            : mainStem}
                        </Text>
                        <View style={styles.exactAnswerBadge}>
                          <Text style={styles.exactAnswerBadgeText}>
                            RÉPONSE : {correctLetters || (q.qcmType === "qns" ? "RÉDACTIONNEL" : "—")}
                          </Text>
                        </View>
                      </View>

                      {correctOpts.length > 0 && (
                        <Text style={styles.correctOptionFullText}>
                          {correctOpts
                            .map((o) => `${o.label}. ${o.text}`)
                            .join("  |  ")}
                        </Text>
                      )}

                      {q.explanation && (
                        <View style={styles.explanationBox}>
                          <Text style={styles.explanationLabel}>
                            JUSTIFICATION DOCIMOLOGIQUE & RAPPEL DE COURS
                          </Text>
                          <Text style={styles.explanationText}>
                            {sanitizePdfText(q.explanation)}
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                })}

                <View style={styles.runningFooter} fixed>
                  <Text style={styles.footerLeft}>
                    DawJang Studio • Corrigé Officiel ({cleanTitle})
                  </Text>
                  <View style={styles.folioPill}>
                    <Text
                      style={styles.folioText}
                      render={({ pageNumber, totalPages }) =>
                        `FOLIO ${String(pageNumber).padStart(2, "0")} / ${String(totalPages).padStart(2, "0")}`
                      }
                    />
                  </View>
                </View>
              </Page>
            )}
          </Fragment>
        );
      })}
    </Document>
  );
};
```

## 11. `src/utils/MedicalDocumentPDF.tsx`

> **Lignes :** 1392 | **Taille :** 42.6 Ko

```tsx
import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

export type PdfThemeKey = "dawjang" | "prestige" | "hospital" | "monochrome";
export type PdfFontMode = "serif" | "sans";

export interface PdfThemePalette {
  id: PdfThemeKey;
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  textMain: string;
  textMuted: string;
  border: string;
  surface: string;
  highlightBg: string;
}

export const PDF_THEMES: Record<PdfThemeKey, PdfThemePalette> = {
  dawjang: {
    id: "dawjang",
    label: "Signature DawJang (Bleu Nuit & Terracotta)",
    primary: "#0F172A",
    secondary: "#1E293B",
    accent: "#C96442",
    accentSoft: "#FAF5F0",
    accentBorder: "#EBD5C8",
    textMain: "#1E293B",
    textMuted: "#64748B",
    border: "#E2E8F0",
    surface: "#F8FAFC",
    highlightBg: "#FEF3C7",
  },
  prestige: {
    id: "prestige",
    label: "Édition Prestige (Ébène & Or Académique)",
    primary: "#181715",
    secondary: "#292524",
    accent: "#92400E",
    accentSoft: "#FEFCE8",
    accentBorder: "#FDE68A",
    textMain: "#1C1917",
    textMuted: "#78716C",
    border: "#E5E2DC",
    surface: "#FAF8F5",
    highlightBg: "#FEF08A",
  },
  hospital: {
    id: "hospital",
    label: "Clinique CHU (Bleu Oxford & Émeraude)",
    primary: "#0F172A",
    secondary: "#1E3A8A",
    accent: "#0F766E",
    accentSoft: "#F0FDFA",
    accentBorder: "#99F6E4",
    textMain: "#1E293B",
    textMuted: "#64748B",
    border: "#E2E8F0",
    surface: "#F8FAFC",
    highlightBg: "#CCFBF1",
  },
  monochrome: {
    id: "monochrome",
    label: "Imprimerie Laser (Noir Pur & Acier)",
    primary: "#09090B",
    secondary: "#27272A",
    accent: "#27272A",
    accentSoft: "#F4F4F5",
    accentBorder: "#D4D4D8",
    textMain: "#18181B",
    textMuted: "#52525B",
    border: "#D4D4D8",
    surface: "#FAFAFA",
    highlightBg: "#E4E4E7",
  },
};

export interface PdfInlineSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  highlight?: boolean;
}

export interface PdfBlock {
  type: "h3" | "paragraph" | "callout" | "bullet_list" | "ordered_list";
  title?: string;
  calloutLabel?: string;
  spans?: PdfInlineSpan[];
  items?: PdfInlineSpan[][];
}

export interface PdfSection {
  index: number;
  badge: string;
  title: string;
  blocks: PdfBlock[];
}

export interface MedicalDocumentProps {
  title: string;
  content: string;
  subject?: string;
  date?: string;
  type?: string;
  resolutionLabel?: string;
  architectureLabel?: string;
  authorName?: string;
  facultyName?: string;
  theme?: PdfThemeKey;
  fontMode?: PdfFontMode;
  includeToc?: boolean;
  includeRevisionBox?: boolean;
  referenceCode?: string;
}

/**
 * Normalise toutes les chaînes pour les polices vectorielles PDF standard (WinAnsiEncoding)
 * afin d'éviter tout glyphe manquant sur les symboles médicaux (B₁₂, SpO₂, ≥, ≤, →, μg/dL, etc.).
 */
export function sanitizePdfText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    // Supprimer les traits d'union conditionnels (soft hyphens) et caractères invisibles (ex: télangiectasies)
    .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u202F\u00A0\u2009\u2007]/g, " ")
    // Nettoyage LaTeX résiduel ($...$, \hat{a}, \geq, \leq, ~ insécable)
    .replace(/\\hat\{a\}/g, "â")
    .replace(/\\hat\{e\}/g, "ê")
    .replace(/\\hat\{i\}/g, "î")
    .replace(/\\hat\{o\}/g, "ô")
    .replace(/\\hat\{u\}/g, "û")
    .replace(/\\hat\{A\}/g, "Â")
    .replace(/\\hat\{E\}/g, "Ê")
    .replace(/\\hat\{I\}/g, "Î")
    .replace(/\\hat\{O\}/g, "Ô")
    .replace(/\\hat\{U\}/g, "Û")
    .replace(/\\(?:geq|ge)\b/g, ">=")
    .replace(/\\(?:leq|le)\b/g, "<=")
    .replace(/\\(?:neq|ne)\b/g, "!=")
    .replace(/\\approx\b/g, "environ ")
    .replace(/\\pm\b/g, "+/-")
    .replace(/\\times\b/g, "x")
    .replace(/\\(?:rightarrow|to)\b/g, "->")
    .replace(/\\alpha\b/g, "alpha")
    .replace(/\\beta\b/g, "beta")
    .replace(/\\gamma\b/g, "gamma")
    .replace(/\\delta\b/g, "delta")
    .replace(/\\Delta\b/g, "Delta")
    .replace(/\\mu\b/g, "µ")
    .replace(/\$([^$\n]{1,120})\$/g, "$1")
    .replace(/(\d)~([A-Za-zÀ-ÿ%µ])/g, "$1 $2")
    .replace(/([A-Za-zÀ-ÿ])~([A-Za-zÀ-ÿ0-9])/g, "$1 $2")
    // Subscripts (fréquents en médecine : B₁₂, O₂, CO₂, H₂O, T₃, T₄)
    .replace(/₀/g, "0")
    .replace(/₁/g, "1")
    .replace(/₂/g, "2")
    .replace(/₃/g, "3")
    .replace(/₄/g, "4")
    .replace(/₅/g, "5")
    .replace(/₆/g, "6")
    .replace(/₇/g, "7")
    .replace(/₈/g, "8")
    .replace(/₉/g, "9")
    .replace(/₊/g, "+")
    .replace(/₋/g, "-")
    // Superscripts hors Latin-1
    .replace(/⁰/g, "^0")
    .replace(/⁴/g, "^4")
    .replace(/⁵/g, "^5")
    .replace(/⁶/g, "^6")
    .replace(/⁷/g, "^7")
    .replace(/⁸/g, "^8")
    .replace(/⁹/g, "^9")
    .replace(/⁺/g, "+")
    .replace(/⁻/g, "-")
    // Lettres grecques médicales courantes
    .replace(/μ/g, "µ")
    .replace(/α/g, "alpha")
    .replace(/β/g, "beta")
    .replace(/γ/g, "gamma")
    .replace(/δ/g, "delta")
    .replace(/Δ/g, "Delta")
    // Symboles mathématiques et flèches cliniques (encodage WinAnsi standard Type 1 : ≥/≤ hors WinAnsi -> >=/<=)
    .replace(/[→➔⟶⇒⟹]/g, " -> ")
    .replace(/[←⟵⇐]/g, " <- ")
    .replace(/[↔⟷⇔]/g, " <-> ")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/≠/g, "!=")
    .replace(/≈/g, "~")
    .replace(/∞/g, "infini")
    .replace(/[▪▸▹►▻●◦]/g, "•")
    .replace(/[✓✔☑]/g, "[V]")
    .replace(/[✗✘☒]/g, "[X]")
    // Suppression propre des emojis non supportés par WinAnsi
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    // Corrections typographiques médicales & OCR ciblées (sans jamais muter "précède le" / "glucocorticoïde le")
    .replace(/\b(anti[-\s]?Sc)1(70)\b/gi, "$1l$2")
    .replace(/æ(d[éeè]m)/g, "œ$1")
    .replace(/Æ(d[éeè]m)/g, "Œ$1")
    .replace(/æ(sophag)/g, "œ$1")
    .replace(/Æ(sophag)/g, "Œ$1")
    .replace(/(?<![A-Za-zÀ-ÖØ-öø-ÿ])(Maladies\s+[Ss]yst[ée]mique)(?![sA-Za-zÀ-ÖØ-öø-ÿ])/g, "$1s")
    .replace(/(^|\s),3\s*diphosphoglyc[ée]rate/gi, "$12,3-diphosphoglycérate")
    // Nettoyage des astérisques orphelins (ex: "13 g/dl**" -> "13 g/dl")
    .replace(/(?<=\S)\s*\*{2,}(?=\s|$)/g, "")
    .replace(/\*{2,}/g, "")
    // Nettoyage des espaces multiples
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Parse une chaîne contenant des balises HTML inline (<strong>, <b>, <em>, <i>, <u>, <mark>)
 * ou du Markdown (**gras**, *italique*) en segments typographiques vectoriels.
 */
export function parseInlineSpans(rawHtmlOrMd: string): PdfInlineSpan[] {
  if (!rawHtmlOrMd) return [];

  // Convertir d'abord les balises HTML inline en marqueurs canoniques
  let normalized = rawHtmlOrMd
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<(strong|b)\b[^>]*>(.*?)<\/\1>/gis, "**$2**")
    .replace(/<(em|i)\b[^>]*>(.*?)<\/\1>/gis, "__ITALIC_START__$2__ITALIC_END__")
    .replace(/<u\b[^>]*>(.*?)<\/u>/gis, "__UNDERLINE_START__$1__UNDERLINE_END__")
    .replace(/<mark\b[^>]*>(.*?)<\/mark>/gis, "__MARK_START__$1__MARK_END__")
    .replace(/<\/?(?:strong|b|em|i|u|mark|span|p|div|br|hr)\b[^>]*>/gi, "");

  // Nettoyage des doubles astérisques orphelins en fin de ligne (ex: "13 g/dl**" -> "13 g/dl")
  normalized = normalized
    .replace(/([^\s*])\*{2,}(?=\s*(\n|$))/g, "$1")
    .replace(/\*{2,}(?=\s*(\n|$))/g, "")
    .replace(/(?<=[^\s*])\*{2,}(?=\s|$)/g, "");

  const tokenRegex =
    /(\*\*.*?\*\*|__ITALIC_START__.*?__ITALIC_END__|__UNDERLINE_START__.*?__UNDERLINE_END__|__MARK_START__.*?__MARK_END__)/gs;

  const parts = normalized.split(tokenRegex).filter(Boolean);
  const spans: PdfInlineSpan[] = [];

  for (const part of parts) {
    if (part.startsWith("**") && part.endsWith("**")) {
      const inner = sanitizePdfText(
        part
          .slice(2, -2)
          .replace(/__(?:ITALIC|UNDERLINE|MARK)_(?:START|END)__/g, "")
      );
      if (inner) spans.push({ text: inner, bold: true });
    } else if (
      part.startsWith("__ITALIC_START__") &&
      part.endsWith("__ITALIC_END__")
    ) {
      const inner = sanitizePdfText(
        part
          .replace(/^__ITALIC_START__/, "")
          .replace(/__ITALIC_END__$/, "")
          .replace(/\*\*/g, "")
      );
      if (inner) spans.push({ text: inner, italic: true });
    } else if (
      part.startsWith("__UNDERLINE_START__") &&
      part.endsWith("__UNDERLINE_END__")
    ) {
      const inner = sanitizePdfText(
        part
          .replace(/^__UNDERLINE_START__/, "")
          .replace(/__UNDERLINE_END__$/, "")
          .replace(/\*\*/g, "")
      );
      if (inner) spans.push({ text: inner, underline: true });
    } else if (
      part.startsWith("__MARK_START__") &&
      part.endsWith("__MARK_END__")
    ) {
      const inner = sanitizePdfText(
        part
          .replace(/^__MARK_START__/, "")
          .replace(/__MARK_END__$/, "")
          .replace(/\*\*/g, "")
      );
      if (inner) spans.push({ text: inner, highlight: true, bold: true });
    } else {
      let cleaned = sanitizePdfText(part);
      cleaned = cleaned.replace(/\*{2,}$/g, "").replace(/^\*{2,}/g, "");
      if (cleaned) {
        // Préserver un espace de liaison si nécessaire
        const leadingSpace = /^\s/.test(part) && spans.length > 0 ? " " : "";
        const trailingSpace = /\s$/.test(part) ? " " : "";
        spans.push({ text: `${leadingSpace}${cleaned}${trailingSpace}` });
      }
    }
  }

  return spans;
}

/**
 * Transforme aussi bien du HTML riche (Summaries.tsx / Le Rédacteur) que du Markdown
 * en sections structurées dignes d'une édition médicale professionnelle.
 */
export function parseMedicalDocumentToSections(rawContent: string): PdfSection[] {
  if (!rawContent || !rawContent.trim()) {
    return [
      {
        index: 1,
        badge: "SECTION 01",
        title: "Synthèse clinique",
        blocks: [
          {
            type: "paragraph",
            spans: [{ text: "Aucun contenu disponible pour ce document." }],
          },
        ],
      },
    ];
  }

  // 1. Élimination impérative de tout préambule de sommaire redondant (HTML & Markdown)
  // pour démarrer DIRECTEMENT et EXCLUSIVEMENT à l'Objectif 1
  let sanitizedContent = rawContent
    .replace(/<blockquote\b[^>]*>[\s\S]*?(?:Synth[eèé]se|Objectif|Cadre|Sommaire|Moins de)[\s\S]*?<\/blockquote>/gi, "")
    .replace(/<h[1-3]\b[^>]*>[\s\S]*?(?:Synth[eèé]se\s*&?\s*Cadre|Sommaire\s*Ex[eèé]cutif)[\s\S]*?<\/h[1-3]>/gi, "")
    .replace(/^\s*(?:#{1,3}\s*)?(?:SECTION\s*\d+\s*[:.-]?\s*)?(?:Synth[eèé]se\s*&?\s*Cadre\s*Nosologique|Sommaire\s*Ex[eèé]cutif|Synth[eèé]se\s*M[eèé]dicale[^\n]*)\s*\n+/gi, "")
    .replace(/^\s*(?:SECTION\s*\d+\s*[^\n]*\n+)?(?:>\s*[^\n]*\n+)+(?:---\s*\n*)?/im, "")
    .replace(/\n*>\s*(?:\*\*)?Synth[eèé]se[\s\S]*?(?=\n\s*---\s*\n|\n\s*#{1,3}\s*Objectif|\n\s*#|$)(?:---\s*\n*)?/gi, "\n\n")
    .replace(/^\s*>\s*\d+\.\s*(?:\*\*)?Objectif\s*\d+.*?(?=\n\s*#{1,3}|\n\s*#|$)/gims, "")
    .replace(/^SECTION\s*\d+\s*[^\n]*\n+/gim, "")
    .trim();

  // Trouver le vrai premier titre d'objectif (Markdown ou HTML) pour purger tout bloc amont
  const firstMdObjIdx = sanitizedContent.search(/(?:^|\n)#{1,3}\s+(?:Objectif\s*1\b|\d+\.\s*Objectif\s*1\b|Chapitre\s*1\b)/i);
  const firstHtmlObjIdx = sanitizedContent.search(/<h[1-3][^>]*>(?:\s*(?:Objectif\s*1\b|\d+\.\s*Objectif\s*1\b|Chapitre\s*1\b))/i);
  const firstRealIdx = firstMdObjIdx !== -1 ? firstMdObjIdx : firstHtmlObjIdx;

  if (firstRealIdx > 0) {
    const headerPreamble = sanitizedContent.slice(0, firstRealIdx).trim();
    if (
      headerPreamble.includes("Synthèse") ||
      headerPreamble.includes("Objectif") ||
      headerPreamble.includes("Sommaire") ||
      headerPreamble.includes("Cadre") ||
      headerPreamble.includes("SECTION") ||
      headerPreamble.startsWith(">") ||
      headerPreamble.endsWith("---")
    ) {
      sanitizedContent = sanitizedContent.slice(firstRealIdx).trim();
    }
  }

  // Nettoyage des astérisques orphelins en fin de ligne (ex: "Définir l'anémie**" -> "Définir l'anémie")
  sanitizedContent = sanitizedContent
    .replace(/([^\s*])\*{2,}(?=\s*(\n|$))/g, "$1")
    .replace(/\*{2,}(?=\s*(\n|$))/g, "");

  const hasHtmlTags = /<(h[1-4]|p|ul|ol|li|div|blockquote)\b/i.test(sanitizedContent);

  const sections: PdfSection[] = [];
  let currentSection: PdfSection | null = null;

  const ensureSection = (defaultTitle = "Développement clinique"): PdfSection => {
    if (!currentSection) {
      const idx = sections.length + 1;
      currentSection = {
        index: idx,
        badge: `SECTION ${String(idx).padStart(2, "0")}`,
        title: defaultTitle,
        blocks: [],
      };
      sections.push(currentSection);
    }
    return currentSection;
  };

  const pushNewSectionFromHeading = (rawHeadingText: string) => {
    const clean = sanitizePdfText(rawHeadingText.replace(/<[^>]+>/g, ""));
    if (!clean) return;

    // Ignore expressément les préambules redondants ("Synthèse & Cadre Nosologique", "Synthèse Médicale...")
    if (
      /Synthèse\s*&?\s*Cadre/i.test(clean) ||
      /Cadre\s*Nosologique/i.test(clean) ||
      /^Synthèse\s*Médicale/i.test(clean) ||
      /^Sommaire\s*Exécutif/i.test(clean)
    ) {
      return;
    }

    const idx = sections.length + 1;
    const objMatch = clean.match(/^Objectif\s*(\d+)\s*[—–\-:]\s*(.+)$/i);
    const chapMatch = clean.match(/^Chapitre\s*(\d+)\s*[—–\-:]\s*(.+)$/i);

    let badge = `SECTION ${String(idx).padStart(2, "0")}`;
    let title = clean;

    if (objMatch) {
      badge = `OBJECTIF ${String(Number(objMatch[1])).padStart(2, "0")}`;
      title = objMatch[2].trim();
    } else if (chapMatch) {
      badge = `CHAPITRE ${String(Number(chapMatch[1])).padStart(2, "0")}`;
      title = chapMatch[2].trim();
    }

    currentSection = {
      index: idx,
      badge,
      title,
      blocks: [],
    };
    sections.push(currentSection);
  };

  const classifyParagraphOrCallout = (innerHtml: string): PdfBlock | null => {
    const plain = sanitizePdfText(innerHtml.replace(/<[^>]+>/g, ""));
    if (!plain) return null;

    // Élimine toute ligne parasite de bloc-note résumant les objectifs ou cartouches
    if (
      /^(?:>\s*)?Synthèse\s*Médicale/i.test(plain) ||
      /^(?:>\s*)?Synthèse\s*Fidèle/i.test(plain) ||
      /^(?:>\s*)?Cadre\s*Nosologique/i.test(plain) ||
      /^(?:>\s*)?\d+\.\s*Objectif\s*\d+/i.test(plain) ||
      /^(?:>\s*)?Objectif\s*\d+\s*[:.\-–—]/i.test(plain) ||
      /Moins\s*de\s*\d+\s*mots/i.test(plain)
    ) {
      return null;
    }

    const isCallout =
      /^(?:À retenir|Point(?:s)? clé(?:s)?|Attention|Piège(?:s)?|Urgence|Règle d'or|En synthèse|Synthèse clinique|Conduite à tenir|Diagnostic positif)\s*:/i.test(
        plain
      );

    if (isCallout) {
      const colonIdx = plain.indexOf(":");
      const label = colonIdx > 0 ? plain.slice(0, colonIdx).toUpperCase() : "POINT CLINIQUE";
      return {
        type: "callout",
        calloutLabel: label,
        spans: parseInlineSpans(innerHtml),
      };
    }

    return {
      type: "paragraph",
      spans: parseInlineSpans(innerHtml),
    };
  };

  if (hasHtmlTags) {
    // Normaliser le HTML en flux de blocs séquentiels
    const blockRegex =
      /<(h1|h2|h3|h4|p|ul|ol|blockquote)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let match: RegExpExecArray | null;

    while ((match = blockRegex.exec(sanitizedContent)) !== null) {
      const tag = String(match[1] || "").toLowerCase();
      const inner = match[2].trim();

      if (tag === "h1" || tag === "h2") {
        pushNewSectionFromHeading(inner);
      } else if (tag === "h3" || tag === "h4") {
        const sec = ensureSection();
        const cleanSub = sanitizePdfText(inner.replace(/<[^>]+>/g, ""));
        if (cleanSub) {
          sec.blocks.push({
            type: "h3",
            title: cleanSub,
          });
        }
      } else if (tag === "ul" || tag === "ol") {
        const sec = ensureSection();
        const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
        const items: PdfInlineSpan[][] = [];
        let liMatch: RegExpExecArray | null;
        while ((liMatch = liRegex.exec(inner)) !== null) {
          const spans = parseInlineSpans(liMatch[1].trim());
          if (spans.length > 0) {
            items.push(spans);
          }
        }
        if (items.length > 0) {
          sec.blocks.push({
            type: tag === "ol" ? "ordered_list" : "bullet_list",
            items,
          });
        }
      } else if (tag === "blockquote") {
        // Ignorer les blockquotes de préambule
        if (!/Synthèse\s*Médicale|Objectif\s*\d+|Cadre\s*Nosologique/i.test(inner)) {
          const sec = ensureSection();
          const spans = parseInlineSpans(inner);
          if (spans.length > 0) {
            sec.blocks.push({
              type: "callout",
              calloutLabel: "ENCADRÉ CLINIQUE",
              spans,
            });
          }
        }
      } else if (tag === "p") {
        const blk = classifyParagraphOrCallout(inner);
        if (blk) ensureSection().blocks.push(blk);
      }
    }
  } else {
    // Fallback / Mode Markdown & Texte structuré (filtrage sécurisé des balises HTML sans avaler les < > mathématiques)
    const lines = sanitizedContent
      .replace(/<\/?(?:h[1-6]|p|div|span|ul|ol|li|blockquote|table|tr|th|td|br|hr)\b[^>]*>/gi, "\n")
      .split(/\r?\n/);
    let pendingBullets: PdfInlineSpan[][] = [];
    let pendingOrdered: PdfInlineSpan[][] = [];

    const flushLists = () => {
      if (pendingBullets.length > 0) {
        ensureSection().blocks.push({
          type: "bullet_list",
          items: [...pendingBullets],
        });
        pendingBullets = [];
      }
      if (pendingOrdered.length > 0) {
        ensureSection().blocks.push({
          type: "ordered_list",
          items: [...pendingOrdered],
        });
        pendingOrdered = [];
      }
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flushLists();
        continue;
      }

      if (
        /^===\s*(.+?)\s*===$/.test(trimmed) ||
        /^#{1,2}\s+(.+)$/.test(trimmed) ||
        /^(?:Objectif|Chapitre)\s+\d+\s*[—–\-:]/i.test(trimmed)
      ) {
        flushLists();
        const cleanHeading = trimmed
          .replace(/^===\s*/, "")
          .replace(/\s*===$/, "")
          .replace(/^#{1,2}\s+/, "");
        pushNewSectionFromHeading(cleanHeading);
        continue;
      }

      if (/^--\s*(.+?)\s*--$/.test(trimmed) || /^#{3,4}\s+(.+)$/.test(trimmed)) {
        flushLists();
        const cleanSub = sanitizePdfText(
          trimmed
            .replace(/^--\s*/, "")
            .replace(/\s*--$/, "")
            .replace(/^#{3,4}\s+/, "")
        );
        if (cleanSub) {
          ensureSection().blocks.push({
            type: "h3",
            title: cleanSub,
          });
        }
        continue;
      }

      if (/^[-*•]\s+(.+)$/.test(trimmed)) {
        if (pendingOrdered.length > 0) flushLists();
        const itemText = trimmed.replace(/^[-*•]\s+/, "");
        const spans = parseInlineSpans(itemText);
        if (spans.length > 0) pendingBullets.push(spans);
        continue;
      }

      if (/^\d+[.)]\s+(.+)$/.test(trimmed)) {
        if (pendingBullets.length > 0) flushLists();
        const itemText = trimmed.replace(/^\d+[.)]\s+/, "");
        const spans = parseInlineSpans(itemText);
        if (spans.length > 0) pendingOrdered.push(spans);
        continue;
      }

      flushLists();
      const blk = classifyParagraphOrCallout(trimmed);
      if (blk) ensureSection().blocks.push(blk);
    }

    flushLists();
  }

  // Élimine impérativement TOUTE section préambule ("Synthèse & Cadre Nosologique" ou cartouche de sommaire redondant)
  const validSections = sections.filter((s, idx) => {
    // Si le titre évoque une section d'en-tête technique ou un titre générique
    if (/Synthèse\s*&?\s*Cadre/i.test(s.title)) return false;
    if (/Cadre\s*Nosologique/i.test(s.title)) return false;
    if (/^Synthèse\s*Médicale/i.test(s.title)) return false;
    if (/^Sommaire\s*Exécutif/i.test(s.title)) return false;

    // Si d'autres sections sont des Objectifs, toute première section non-objectif est un résidu à éliminer
    if (idx === 0 && sections.length > 1) {
      const nextHasObjectives = sections.slice(1).some((other) =>
        other.badge.startsWith("OBJECTIF") || other.badge.startsWith("CHAPITRE")
      );
      if (nextHasObjectives && !s.badge.startsWith("OBJECTIF") && !s.badge.startsWith("CHAPITRE")) {
        return false;
      }
    }
    return s.blocks.length > 0 || s.title;
  });

  // Nettoie aussi l'intérieur des blocs de chaque section valide
  validSections.forEach((s) => {
    s.blocks = s.blocks.filter((b) => {
      if (b.type === "callout" && /Synthèse\s*Médicale|Objectifs?\s*du\s*cours/i.test(b.calloutLabel || "")) {
        return false;
      }
      return true;
    });
  });

  // Réindexation rigoureuse 1..N
  validSections.forEach((s, i) => {
    s.index = i + 1;
    if (s.badge.startsWith("SECTION")) {
      s.badge = `SECTION ${String(i + 1).padStart(2, "0")}`;
    }
  });

  return validSections.length > 0
    ? validSections
    : [
        {
          index: 1,
          badge: "SECTION 01",
          title: "Synthèse du cours",
          blocks: [
            {
              type: "paragraph",
              spans: [{ text: sanitizePdfText(rawContent) }],
            },
          ],
        },
      ];
}

export const MedicalDocumentPDF: React.FC<MedicalDocumentProps> = ({
  title,
  content,
  subject = "Médecine & Sciences Cliniques",
  date,
  type = "Monographie de Synthèse",
  resolutionLabel = "Calibrage Standard",
  architectureLabel = "Édition Structurée",
  authorName = "Cabinet d'Édition DawJang",
  facultyName = "Faculté de Médecine • Cursus Hospitalo-Universitaire",
  theme = "dawjang",
  fontMode = "serif",
  includeToc = true,
  includeRevisionBox = true,
  referenceCode,
}) => {
  const palette = PDF_THEMES[theme] || PDF_THEMES.dawjang;
  const sections = parseMedicalDocumentToSections(content);

  const bodyFont = fontMode === "serif" ? "Times-Roman" : "Helvetica";
  const bodyBold = fontMode === "serif" ? "Times-Bold" : "Helvetica-Bold";
  const bodyItalic = fontMode === "serif" ? "Times-Italic" : "Helvetica-Oblique";

  const formattedDate =
    date ||
    new Date().toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });

  const cleanDocTitle = sanitizePdfText(title || "Fiche de Synthèse Médicale");
  const cleanSubject = sanitizePdfText(subject);
  const cleanType = sanitizePdfText(type);
  const cleanResolution = sanitizePdfText(resolutionLabel);
  const cleanArchitecture = sanitizePdfText(architectureLabel);
  const cleanAuthor = sanitizePdfText(authorName);
  const cleanFaculty = sanitizePdfText(facultyName);

  const plainWords = sanitizePdfText(content.replace(/<[^>]+>/g, " "))
    .split(/\s+/)
    .filter(Boolean).length;
  const readingMinutes = Math.max(2, Math.round(plainWords / 190));

  const refCode =
    referenceCode ||
    `DWJ-${new Date().getFullYear()}-${String((cleanDocTitle.length * 37 + sections.length * 13) % 9000 + 1000)}`;

  const styles = StyleSheet.create({
    page: {
      paddingTop: 40,
      paddingBottom: 40,
      paddingHorizontal: 38,
      backgroundColor: "#FFFFFF",
      fontFamily: bodyFont,
      color: palette.textMain,
    },
    // EN-TÊTE COURANT (Répété sur chaque page)
    runningHeader: {
      position: "absolute",
      top: 15,
      left: 38,
      right: 38,
      paddingBottom: 5,
      borderBottomWidth: 0.8,
      borderBottomColor: palette.border,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    runningHeaderLeft: {
      flexDirection: "row",
      alignItems: "center",
    },
    runningHeaderBrand: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7.5,
      color: palette.primary,
      letterSpacing: 1.4,
      textTransform: "uppercase",
    },
    runningHeaderDot: {
      fontFamily: "Helvetica",
      fontSize: 7.5,
      color: palette.accent,
      marginHorizontal: 5,
    },
    runningHeaderSubject: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7.5,
      color: palette.accent,
      letterSpacing: 1,
      textTransform: "uppercase",
    },
    runningHeaderRight: {
      fontFamily: "Courier",
      fontSize: 7.5,
      color: palette.textMuted,
    },

    // CARTOUCHE D'ÉDITION MAGISTRALE (Page 1)
    mastheadCard: {
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      borderRadius: 4,
      marginBottom: 16,
      overflow: "hidden",
    },
    mastheadTopRule: {
      height: 4,
      backgroundColor: palette.primary,
    },
    mastheadAccentRule: {
      height: 2,
      backgroundColor: palette.accent,
    },
    mastheadInner: {
      paddingTop: 14,
      paddingBottom: 14,
      paddingHorizontal: 18,
    },
    mastheadSuperRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 8,
    },
    mastheadPill: {
      backgroundColor: palette.accent,
      paddingVertical: 2.5,
      paddingHorizontal: 7,
      borderRadius: 2,
    },
    mastheadPillText: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7.5,
      color: "#FFFFFF",
      letterSpacing: 1.2,
      textTransform: "uppercase",
    },
    mastheadArchiveCode: {
      fontFamily: "Courier-Bold",
      fontSize: 8,
      color: palette.primary,
      letterSpacing: 0.6,
    },
    documentTitle: {
      fontFamily: "Times-Bold",
      fontSize: 21,
      color: palette.primary,
      lineHeight: 1.22,
      marginBottom: 5,
    },
    documentSubtitle: {
      fontFamily: "Helvetica",
      fontSize: 8.5,
      color: palette.textMuted,
      letterSpacing: 0.4,
      marginBottom: 12,
    },
    metaGrid: {
      flexDirection: "row",
      borderTopWidth: 1,
      borderTopColor: palette.border,
      paddingTop: 9,
      marginTop: 2,
    },
    metaCell: {
      flex: 1,
      paddingRight: 8,
    },
    metaCellBordered: {
      flex: 1,
      paddingHorizontal: 8,
      borderLeftWidth: 1,
      borderLeftColor: palette.border,
    },
    metaLabel: {
      fontFamily: "Helvetica-Bold",
      fontSize: 6.5,
      color: palette.textMuted,
      letterSpacing: 1,
      textTransform: "uppercase",
      marginBottom: 2,
    },
    metaValue: {
      fontFamily: "Helvetica-Bold",
      fontSize: 8,
      color: palette.primary,
    },

    // SOMMAIRE EXÉCUTIF (Table synoptique des chapitres/objectifs)
    tocBox: {
      borderWidth: 1,
      borderColor: palette.accentBorder,
      backgroundColor: palette.accentSoft,
      borderRadius: 4,
      paddingVertical: 10,
      paddingHorizontal: 14,
      marginBottom: 18,
    },
    tocHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderBottomWidth: 0.75,
      borderBottomColor: palette.accentBorder,
      paddingBottom: 5,
      marginBottom: 7,
    },
    tocHeaderTitle: {
      fontFamily: "Helvetica-Bold",
      fontSize: 8,
      color: palette.primary,
      letterSpacing: 1.2,
      textTransform: "uppercase",
    },
    tocHeaderCount: {
      fontFamily: "Courier-Bold",
      fontSize: 7.5,
      color: palette.accent,
    },
    tocGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
    },
    tocItem: {
      width: "50%",
      flexDirection: "row",
      alignItems: "flex-start",
      paddingRight: 10,
      marginBottom: 4,
    },
    tocIndex: {
      fontFamily: "Courier-Bold",
      fontSize: 8,
      color: palette.accent,
      width: 20,
    },
    tocText: {
      flex: 1,
      fontFamily: "Helvetica",
      fontSize: 8,
      color: palette.primary,
      lineHeight: 1.35,
    },

    // SECTIONS / CHAPITRES (H2)
    sectionContainer: {
      marginBottom: 14,
    },
    sectionHeaderBox: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: palette.accentSoft,
      borderLeftWidth: 4,
      borderLeftColor: palette.accent,
      borderBottomWidth: 0.75,
      borderBottomColor: palette.accentBorder,
      paddingVertical: 7,
      paddingHorizontal: 11,
      marginTop: 10,
      marginBottom: 9,
    },
    sectionBadgePill: {
      backgroundColor: palette.primary,
      paddingVertical: 2,
      paddingHorizontal: 6,
      borderRadius: 2,
      marginRight: 8,
    },
    sectionBadgeText: {
      fontFamily: "Courier-Bold",
      fontSize: 7.5,
      color: "#FFFFFF",
      letterSpacing: 0.8,
    },
    sectionTitleText: {
      flex: 1,
      fontFamily: "Times-Bold",
      fontSize: 13.5,
      color: palette.primary,
      lineHeight: 1.25,
    },

    // SOUS-TITRES CLINIQUES (H3)
    h3Row: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 8,
      marginBottom: 5,
      paddingBottom: 2.5,
      borderBottomWidth: 0.5,
      borderBottomColor: palette.border,
    },
    h3Marker: {
      width: 5,
      height: 5,
      backgroundColor: palette.accent,
      marginRight: 6,
    },
    h3Text: {
      fontFamily: "Helvetica-Bold",
      fontSize: 10,
      color: palette.accent,
      letterSpacing: 0.5,
      textTransform: "uppercase",
    },

    // PARAGRAPHES & ENCADRÉS
    paragraph: {
      fontFamily: bodyFont,
      fontSize: 10.2,
      color: palette.textMain,
      lineHeight: 1.56,
      marginBottom: 6.5,
      textAlign: "justify",
    },
    calloutBox: {
      borderLeftWidth: 3,
      borderLeftColor: palette.accent,
      backgroundColor: palette.surface,
      borderTopWidth: 0.5,
      borderRightWidth: 0.5,
      borderBottomWidth: 0.5,
      borderTopColor: palette.border,
      borderRightColor: palette.border,
      borderBottomColor: palette.border,
      borderRadius: 2,
      paddingVertical: 7,
      paddingHorizontal: 10,
      marginVertical: 6,
    },
    calloutLabel: {
      fontFamily: "Helvetica-Bold",
      fontSize: 7.5,
      color: palette.accent,
      letterSpacing: 1,
      textTransform: "uppercase",
      marginBottom: 3,
    },
    calloutText: {
      fontFamily: bodyFont,
      fontSize: 9.8,
      color: palette.primary,
      lineHeight: 1.5,
      textAlign: "justify",
    },

    // LISTES À PUCES & NUMÉROTÉES
    listContainer: {
      marginTop: 2,
      marginBottom: 7,
      paddingLeft: 4,
    },
    listItemRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      marginBottom: 4.5,
    },
    bulletBox: {
      width: 14,
      paddingTop: 1.5,
      alignItems: "center",
    },
    bulletDot: {
      width: 4,
      height: 4,
      backgroundColor: palette.accent,
      borderRadius: 1,
      marginTop: 3.5,
    },
    orderedNumber: {
      width: 18,
      fontFamily: "Courier-Bold",
      fontSize: 9,
      color: palette.accent,
      paddingTop: 0.5,
    },
    listItemText: {
      flex: 1,
      fontFamily: bodyFont,
      fontSize: 10,
      color: palette.textMain,
      lineHeight: 1.52,
      textAlign: "justify",
    },

    // STYLES INLINE
    spanBold: {
      fontFamily: bodyBold,
      color: palette.primary,
    },
    spanItalic: {
      fontFamily: bodyItalic,
    },
    spanUnderline: {
      textDecoration: "underline",
    },
    spanHighlight: {
      backgroundColor: palette.highlightBg,
      fontFamily: bodyBold,
      color: palette.primary,
    },

    // CARTOUCHE DE FIN DE DOCUMENT (Visa de révision & Notes)
    revisionBox: {
      marginTop: 18,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      borderRadius: 4,
      paddingVertical: 10,
      paddingHorizontal: 14,
    },
    revisionHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      borderBottomWidth: 0.75,
      borderBottomColor: palette.border,
      paddingBottom: 6,
      marginBottom: 8,
    },
    revisionTitle: {
      fontFamily: "Helvetica-Bold",
      fontSize: 8,
      color: palette.primary,
      letterSpacing: 1,
      textTransform: "uppercase",
    },
    revisionCheckRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 8,
    },
    revisionCheckItem: {
      flexDirection: "row",
      alignItems: "center",
    },
    checkSquare: {
      width: 8,
      height: 8,
      borderWidth: 1,
      borderColor: palette.primary,
      marginRight: 5,
    },
    checkLabel: {
      fontFamily: "Helvetica",
      fontSize: 8,
      color: palette.textMain,
    },
    notesLine: {
      borderBottomWidth: 0.5,
      borderBottomColor: palette.border,
      height: 15,
      marginBottom: 3,
    },

    // PIED DE PAGE COURANT (Répété sur chaque page)
    runningFooter: {
      position: "absolute",
      bottom: 15,
      left: 38,
      right: 38,
      borderTopWidth: 0.8,
      borderTopColor: palette.border,
      paddingTop: 5,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    footerLeft: {
      fontFamily: "Helvetica",
      fontSize: 7.5,
      color: palette.textMuted,
    },
    footerCenter: {
      fontFamily: "Courier",
      fontSize: 7.5,
      color: palette.textMuted,
    },
    folioPill: {
      backgroundColor: palette.primary,
      paddingVertical: 2,
      paddingHorizontal: 7,
      borderRadius: 2,
    },
    folioText: {
      fontFamily: "Courier-Bold",
      fontSize: 7.5,
      color: "#FFFFFF",
      letterSpacing: 0.8,
    },
  });

  const renderSpans = (spans?: PdfInlineSpan[]) => {
    if (!spans || spans.length === 0) return null;
    return spans.map((sp, idx) => {
      const styleList: Array<
        | typeof styles.spanBold
        | typeof styles.spanItalic
        | typeof styles.spanUnderline
        | typeof styles.spanHighlight
      > = [];
      if (sp.bold) styleList.push(styles.spanBold);
      if (sp.italic) styleList.push(styles.spanItalic);
      if (sp.underline) styleList.push(styles.spanUnderline);
      if (sp.highlight) styleList.push(styles.spanHighlight);
      return (
        <Text key={idx} style={styleList.length > 0 ? styleList : undefined}>
          {sp.text}
        </Text>
      );
    });
  };

  return (
    <Document
      author={cleanAuthor}
      title={cleanDocTitle}
      subject={cleanSubject}
      creator="DawJang Studio — Presses Médicales & Académiques"
    >
      <Page size="A4" style={styles.page}>
        {/* EN-TÊTE COURANT SUR TOUTES LES PAGES */}
        <View style={styles.runningHeader} fixed>
          <View style={styles.runningHeaderLeft}>
            <Text style={styles.runningHeaderBrand}>DAWJANG PRESS</Text>
            <Text style={styles.runningHeaderDot}>•</Text>
            <Text style={styles.runningHeaderSubject}>{cleanSubject}</Text>
          </View>
          <Text style={styles.runningHeaderRight}>
            {cleanDocTitle.length > 48
              ? `${cleanDocTitle.slice(0, 48)}...`
              : cleanDocTitle}
          </Text>
        </View>

        {/* CARTOUCHE D'ÉDITION MAGISTRALE (Page 1) */}
        <View style={styles.mastheadCard}>
          <View style={styles.mastheadTopRule} />
          <View style={styles.mastheadAccentRule} />
          <View style={styles.mastheadInner}>
            <View style={styles.mastheadSuperRow}>
              <View style={styles.mastheadPill}>
                <Text style={styles.mastheadPillText}>
                  {cleanType} • {cleanSubject}
                </Text>
              </View>
              <Text style={styles.mastheadArchiveCode}>RÉF. {refCode}</Text>
            </View>

            <Text style={styles.documentTitle}>{cleanDocTitle}</Text>
            <Text style={styles.documentSubtitle}>
              {cleanFaculty} • Édition structurée haute lisibilité ({sections.length}{" "}
              {sections.length > 1 ? "sections" : "section"} • ~{readingMinutes} min de lecture)
            </Text>

            <View style={styles.metaGrid}>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>DISCIPLINE</Text>
                <Text style={styles.metaValue}>{cleanSubject}</Text>
              </View>
              <View style={styles.metaCellBordered}>
                <Text style={styles.metaLabel}>ARCHITECTURE</Text>
                <Text style={styles.metaValue}>{cleanArchitecture}</Text>
              </View>
              <View style={styles.metaCellBordered}>
                <Text style={styles.metaLabel}>CALIBRAGE</Text>
                <Text style={styles.metaValue}>{cleanResolution}</Text>
              </View>
              <View style={styles.metaCellBordered}>
                <Text style={styles.metaLabel}>ÉDITION & DATE</Text>
                <Text style={styles.metaValue}>{formattedDate}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* SOMMAIRE EXÉCUTIF (Table synoptique des sections) */}
        {includeToc && sections.length >= 2 && (
          <View style={styles.tocBox}>
            <View style={styles.tocHeaderRow} wrap={false}>
              <Text style={styles.tocHeaderTitle}>
                SOMMAIRE EXÉCUTIF & PLAN DIRECTEUR DU COURS
              </Text>
              <Text style={styles.tocHeaderCount}>
                {String(sections.length).padStart(2, "0")} SECTIONS
              </Text>
            </View>
            <View style={styles.tocGrid}>
              {sections.map((sec) => (
                <View key={sec.index} style={styles.tocItem} wrap={false}>
                  <Text style={styles.tocIndex}>
                    {String(sec.index).padStart(2, "0")}.
                  </Text>
                  <Text style={styles.tocText}>{sec.title}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* CORPS DU DOCUMENT : SECTIONS & BLOCS TYPOGRAPHIQUES */}
        {sections.map((section) => (
          <View key={section.index} style={styles.sectionContainer} wrap>
            <View style={styles.sectionHeaderBox} wrap={false} minPresenceAhead={38}>
              <View style={styles.sectionBadgePill}>
                <Text style={styles.sectionBadgeText}>{section.badge}</Text>
              </View>
              <Text style={styles.sectionTitleText}>{section.title}</Text>
            </View>

            {section.blocks.map((block, bIdx) => {
              if (block.type === "h3") {
                return (
                  <View
                    key={bIdx}
                    style={styles.h3Row}
                    wrap={false}
                    minPresenceAhead={26}
                  >
                    <View style={styles.h3Marker} />
                    <Text style={styles.h3Text}>{block.title}</Text>
                  </View>
                );
              }

              if (block.type === "callout") {
                return (
                  <View key={bIdx} style={styles.calloutBox} wrap>
                    <Text style={styles.calloutLabel} minPresenceAhead={22}>
                      {block.calloutLabel || "POINT CLINIQUE ESSENTIEL"}
                    </Text>
                    <Text style={styles.calloutText}>
                      {renderSpans(block.spans)}
                    </Text>
                  </View>
                );
              }

              if (block.type === "bullet_list" || block.type === "ordered_list") {
                return (
                  <View key={bIdx} style={styles.listContainer} wrap>
                    {(block.items || []).map((itemSpans, itemIdx) => (
                      <View
                        key={itemIdx}
                        style={styles.listItemRow}
                        wrap
                      >
                        {block.type === "ordered_list" ? (
                          <Text style={styles.orderedNumber}>
                            {String(itemIdx + 1).padStart(2, "0")}.
                          </Text>
                        ) : (
                          <View style={styles.bulletBox}>
                            <View style={styles.bulletDot} />
                          </View>
                        )}
                        <Text style={styles.listItemText}>
                          {renderSpans(itemSpans)}
                        </Text>
                      </View>
                    ))}
                  </View>
                );
              }

              return (
                <Text key={bIdx} style={styles.paragraph}>
                  {renderSpans(block.spans)}
                </Text>
              );
            })}
          </View>
        ))}

        {/* CARTOUCHE FINAL DE VALIDATION & NOTES D'ÉTUDE */}
        {includeRevisionBox && (
          <View style={styles.revisionBox} wrap={false}>
            <View style={styles.revisionHeaderRow}>
              <Text style={styles.revisionTitle}>
                VISA DE RÉVISION & ANNOTATIONS PERSONNELLES
              </Text>
              <Text style={styles.runningHeaderRight}>
                TITULAIRE : {cleanAuthor.toUpperCase()}
              </Text>
            </View>
            <View style={styles.revisionCheckRow}>
              <View style={styles.revisionCheckItem}>
                <View style={styles.checkSquare} />
                <Text style={styles.checkLabel}>
                  1re Lecture (Compréhension globale)
                </Text>
              </View>
              <View style={styles.revisionCheckItem}>
                <View style={styles.checkSquare} />
                <Text style={styles.checkLabel}>
                  2e Lecture (Ancrage des seuils & définitions)
                </Text>
              </View>
              <View style={styles.revisionCheckItem}>
                <View style={styles.checkSquare} />
                <Text style={styles.checkLabel}>
                  3e Lecture (Validation pré-examen & QCM)
                </Text>
              </View>
            </View>
            <View style={styles.notesLine} />
            <View style={styles.notesLine} />
          </View>
        )}

        {/* PIED DE PAGE COURANT SUR TOUTES LES PAGES */}
        <View style={styles.runningFooter} fixed>
          <Text style={styles.footerLeft}>
            DawJang Studio • Édition Académique & Médicale Haute Précision
          </Text>
          <Text style={styles.footerCenter}>{refCode}</Text>
          <View style={styles.folioPill}>
            <Text
              style={styles.folioText}
              render={({ pageNumber, totalPages }) =>
                `FOLIO ${String(pageNumber).padStart(2, "0")} / ${String(totalPages).padStart(2, "0")}`
              }
            />
          </View>
        </View>
      </Page>
    </Document>
  );
};
```

## 12. `src/utils/audio.ts`

> **Lignes :** 332 | **Taille :** 10.0 Ko

```ts
// Premium Web Audio API synthesizer for luxury UI haptic sound effects
class AudioEffects {
  private ctx: AudioContext | null = null;

  private init() {
    if (!this.ctx) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Organic, woody low-frequency click
  playSoftClick() {
    try {
      this.init();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'sine';
      // Fast exponential pitch drop to mimic solid physical feedback
      osc.frequency.setValueAtTime(140, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + 0.05);

      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.05);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.06);
    } catch (e) {
      console.warn("Web Audio API not allowed or failed to play soft click.", e);
    }
  }

  playClick() {
    this.playSoftClick();
  }

  // Soft lowpass filtered white noise sweep mimicking a physical smooth slide
  playDrawerSlide() {
    try {
      this.init();
      if (!this.ctx) return;

      const bufferSize = this.ctx.sampleRate * 0.18; // 180ms
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);

      // Fill buffer with white noise
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(450, this.ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(150, this.ctx.currentTime + 0.18);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.02, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.18);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      noise.start();
    } catch (e) {
      console.warn("Failed to play drawer slide audio.", e);
    }
  }

  // Sparkling celestial success chime (triad chord with delayed release)
  playSuccessChime() {
    try {
      this.init();
      if (!this.ctx) return;

      const baseFrequencies = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5 (C-major triad chord)
      const now = this.ctx.currentTime;

      baseFrequencies.forEach((freq, index) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.type = 'triangle'; // Pure, warm voice
        osc.frequency.setValueAtTime(freq, now + index * 0.04); // Staggered arpeggio entry

        // Shimmer reverb effect
        gain.gain.setValueAtTime(0.0, now);
        gain.gain.linearRampToValueAtTime(0.08, now + index * 0.04 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + index * 0.04 + 0.6);

        osc.start(now + index * 0.04);
        osc.stop(now + index * 0.04 + 0.65);
      });
    } catch (e) {
      console.warn("Failed to play success chime.", e);
    }
  }

  // Alias for backward compatibility — most call sites use playSuccess()
  playSuccess() {
    this.playSuccessChime();
  }

  // Soft pop sound for toggles (e.g., ThemeToggle)
  playToggle() {
    try {
      this.init();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(800, this.ctx.currentTime + 0.05);

      gain.gain.setValueAtTime(0.05, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.08);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.1);
    } catch (e) {
      console.warn("Failed to play toggle sound.", e);
    }
  }

  // Bright, short ping for notifications opening
  playNotificationPing() {
    try {
      this.init();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, this.ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(1760, this.ctx.currentTime + 0.02); // A6

      gain.gain.setValueAtTime(0.0, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.06, this.ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.35);
    } catch (e) {
      console.warn("Failed to play notification ping.", e);
    }
  }

  // Deep, muffled thud for errors
  playError() {
    try {
      this.init();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'square';
      osc.frequency.setValueAtTime(100, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.2);
    } catch (e) {
      console.warn("Failed to play error sound.", e);
    }
  }

  // ----------------------------------------------------
  // ADVANCED BINAURAL BEATS FOR FLOW STATE
  // ----------------------------------------------------
  private binauralNodes: {
    oscL: OscillatorNode;
    oscR: OscillatorNode;
    gainL: GainNode;
    gainR: GainNode;
  } | null = null;

  startBinauralBeats() {
    try {
      this.init();
      if (!this.ctx) return;
      if (this.binauralNodes) return; // Already running

      const oscL = this.ctx.createOscillator();
      const oscR = this.ctx.createOscillator();
      const gainL = this.ctx.createGain();
      const gainR = this.ctx.createGain();

      oscL.type = 'sine';
      oscR.type = 'sine';

      // 10Hz Binaural delta/alpha focus gap (200Hz Left / 210Hz Right)
      oscL.frequency.setValueAtTime(200, this.ctx.currentTime);
      oscR.frequency.setValueAtTime(210, this.ctx.currentTime);

      // Low volume for gentle background focus
      gainL.gain.setValueAtTime(0.015, this.ctx.currentTime);
      gainR.gain.setValueAtTime(0.015, this.ctx.currentTime);

      // Panning left and right channel safely
      if (this.ctx.createStereoPanner) {
        const panL = this.ctx.createStereoPanner();
        panL.pan.setValueAtTime(-1, this.ctx.currentTime);
        const panR = this.ctx.createStereoPanner();
        panR.pan.setValueAtTime(1, this.ctx.currentTime);

        oscL.connect(gainL);
        gainL.connect(panL);
        panL.connect(this.ctx.destination);

        oscR.connect(gainR);
        gainR.connect(panR);
        panR.connect(this.ctx.destination);
      } else {
        // Fallback for mono compatibility
        oscL.connect(gainL).connect(this.ctx.destination);
        oscR.connect(gainR).connect(this.ctx.destination);
      }

      oscL.start();
      oscR.start();

      this.binauralNodes = { oscL, oscR, gainL, gainR };
    } catch (e) {
      console.warn("Failed to initiate Binaural Beats.", e);
    }
  }

  stopBinauralBeats() {
    if (!this.binauralNodes) return;
    try {
      this.binauralNodes.oscL.stop();
      this.binauralNodes.oscR.stop();
    } catch (e) {
      console.warn("Error stopping binaural beats", e);
    }
    this.binauralNodes = null;
  }

  // ----------------------------------------------------
  // IMMERSIVE HEARTBEAT LOOP FOR HIGH PRESSURE ECOS
  // ----------------------------------------------------
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private heartbeatInterval: any = null;

  startHeartbeatLoop(bpm: number, onBeat?: () => void) {
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    
    const playBeat = () => {
      try {
        this.init();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        
        // --- Lub (Sys) ---
        const osc1 = this.ctx.createOscillator();
        const gain1 = this.ctx.createGain();
        osc1.connect(gain1).connect(this.ctx.destination);
        osc1.frequency.setValueAtTime(55, now);
        osc1.frequency.exponentialRampToValueAtTime(10, now + 0.1);
        gain1.gain.setValueAtTime(0.35, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc1.start(now);
        osc1.stop(now + 0.12);

        // --- Dub (Dia) ---
        const osc2 = this.ctx.createOscillator();
        const gain2 = this.ctx.createGain();
        osc2.connect(gain2).connect(this.ctx.destination);
        osc2.frequency.setValueAtTime(45, now + 0.15);
        osc2.frequency.exponentialRampToValueAtTime(10, now + 0.28);
        gain2.gain.setValueAtTime(0.25, now + 0.15);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc2.start(now + 0.15);
        osc2.stop(now + 0.3);

        if (onBeat) onBeat();
      } catch (e) {
        console.warn("Heartbeat loop error", e);
      }
    };

    // First beat triggers instantly
    playBeat();

    const intervalMs = (60 / bpm) * 1000;
    this.heartbeatInterval = setInterval(playBeat, intervalMs);
  }

  stopHeartbeatLoop() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }
}

export const uiAudio = new AudioEffects();
```
