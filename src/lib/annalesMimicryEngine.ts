import { getDriveExamQuestionsForTopic } from "./driveExamKnowledgeBase";
import type {
  ClinicalCasePayload,
  MatchingColumnsPayload,
  OptionLetter,
  SubjectFamily,
} from "@/types/quiz";
import type { ProfessorStyleProfile } from "./dawiaQcmEngine";

// ============================================================================
// src/lib/annalesMimicryEngine.ts — ARCHITECTURE QCM DAWJANG v3.0
// Zéro corruption post-IA ("Frankenstein"), 7 formats officiels UCAD/EDN/NBME,
// Entraînement chapitré 80/20, Niveau Concours 2-3 sauts & Cas Cliniques Universels
// ============================================================================

export type DocimologicalFormat =
  | "election"        // QCU : 1 seule proposition juste
  | "choix_multiple"  // Complément multiple (QRM) : 1 à 5 propositions justes
  | "censure"         // Censure : identifier l'unique affirmation FAUSSE ("SAUF UNE")
  | "groupage"        // Compléments groupés (1 à 5 -> Code fixe UCAD A, B, C, D, E)
  | "jumelage"        // Cause à effet en phrase continue (A, B, C, D, E)
  | "association"     // Appariement 2 pôles (1..5 <-> A..E dérangé + 5 combinaisons)
  | "cas_clinique";   // Cas clinique isolé ou progressif à tiroirs verrouillés

export function cleanMedicalCourseTitle(title: string): string {
  if (!title) return "Médecine";
  let t = String(title)
    .replace(/^DawJang[_\-\s]*/i, "")
    .replace(/^QCM[_\-\s]*/i, "")
    .replace(/^Lot\s*#?\d+[_\-\s]*/i, "")
    .replace(/^\d+[\s\-_.]+/, "")
    .replace(/\s*\(\d+\)(?:\.pdf|\.docx|\.pptx)?$/i, "")
    .replace(/\.(?:pdf|docx?|pptx?|odt|rtf|txt|md)$/i, "")
    .replace(/\b20\d\d(?:[-/]\d{2,4})?\b/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (t.length > 0) {
    t = t.charAt(0).toUpperCase() + t.slice(1);
  }
  return t || "Médecine";
}

export const cleanMedicalTopicName = cleanMedicalCourseTitle;

export function sanitizeQcmOptionText(text: string): string {
  if (!text) return "";
  let s = String(text).trim();

  // Ne pas altérer les combinaisons d'appariement tabulaires (ex: "1-C · 2-A · 3-E · 4-B · 5-D")
  if (/^1-[A-E]\s*[·•;]/i.test(s) || /^Appariement\s*:/i.test(s)) {
    return s.replace(/^Appariement\s*:\s*/i, "").replace(/\s{2,}/g, " ").trim();
  }

  s = s.replace(/^[A-E][.)\-\s]+/i, "");
  s = s.replace(/^[-•*▪▸\d.)\s]+/, "");

  s = s.replace(/\s*[-—–]\s*ce\s+qui\s+dispense(?:\s+formellement)?\s+de\s+toute?\s+exploration.*$/i, "");
  s = s.replace(/\s*[-—–]\s*ce\s+qui\s+rend(?:\s+formellement)?\s+tout\s+bilan.*$/i, "");
  s = s.replace(/\s*[-—–]\s*dispensant(?:\s+formellement)?\s+de\s+tout.*$/i, "");
  s = s.replace(/\s*[-—–]\s*excluant(?:\s+d'emblée|\s+formellement)?\s+tout.*$/i, "");
  s = s.replace(/\s*\(contrairement\s+aux\s+données\s+physiopathologiques.*?\)\.?/gi, "");
  s = s.replace(/\s*\(contrairement\s+aux\s+critères.*?\)\.?/gi, "");
  s = s.replace(/\s*\(contrairement\s+au\s+cours.*?\)\.?/gi, "");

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

  // Ne normaliser que les phrases entièrement criées (>= 4 mots de 5+ lettres en majuscules), jamais les acronymes médicaux (NFS, VS, CRP, ECG, TDM, IRM, VIH, VGM)
  s = s.replace(/\b([A-ZÀ-ÖØ-ß]{5,}(?:\s+[A-ZÀ-ÖØ-ß]{5,}){3,})\b/g, (match) => {
    return match.charAt(0).toUpperCase() + match.slice(1).toLowerCase();
  });

  s = s.replace(/\s*:\s*/g, " : ").replace(/\s{2,}/g, " ").trim();

  if (s.length > 0 && !/[.!?]$/.test(s)) {
    s += ".";
  }
  if (s.length > 0) {
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

export function stripCommonArtificialSuffixes(
  options: RichJustificationItem[]
): RichJustificationItem[] {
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
  isCorrectSelection: boolean;
  truthStatus: "VRAI" | "FAUX";
  detailedWhy: string;
}

export interface NormalizedQcmQuestion {
  id: string;
  format: DocimologicalFormat;
  subject: string;
  conceptTag?: string;
  difficulty: string;
  stem: string;
  groupStatements?: Array<{ num: number; text: string; isTrue: boolean }>;
  jumelageStatements?: {
    statement1: string;
    connector?: "PARCE QUE" | "D’OÙ" | "ALORS QUE";
    statement2: string;
  };
  associationPairs?: Array<{
    leftIndex: number;
    leftText: string;
    rightLetter: string;
    rightText: string;
  }>;
  matchingColumns?: MatchingColumnsPayload | null;
  clinicalCase?: ClinicalCasePayload | null;
  options: RichJustificationItem[];
  globalSynthesis: string;
  sourceAnchor?: { pageOrSlide?: string; exactQuote: string } | null;
  clinicalHint?: string | null;
  pivotClues?: string[];
  r2cUnacceptable?: boolean;
}

// ============================================================================
// 0. MÉMOIRE ANTI-RÉPÉTITION INTER-SESSIONS & REGISTRE DE CONCEPTS COUVERTS
// ============================================================================

const ANTI_REPEAT_STORAGE_KEY = "dawjang_qcm_anti_repeat_v2";

export interface CourseGenerationMemory {
  sessionCount: number;
  pastStems: string[];
  coveredConcepts: string[];
  lastUpdatedAt: string;
}

function normalizeCourseKey(titleOrText: string): string {
  return (
    (titleOrText || "cours_general")
      .toLowerCase()
      .replace(/[^a-z0-9àâäéèêëîïôöùûüç]+/g, "_")
      .slice(0, 80) || "cours_general"
  );
}

export function getCourseGenerationMemory(courseIdentifier: string): CourseGenerationMemory {
  if (typeof localStorage === "undefined") {
    return { sessionCount: 0, pastStems: [], coveredConcepts: [], lastUpdatedAt: new Date().toISOString() };
  }
  try {
    const raw = localStorage.getItem(ANTI_REPEAT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const key = normalizeCourseKey(courseIdentifier);
      if (parsed && parsed[key]) {
        return {
          sessionCount: Number(parsed[key].sessionCount || 0),
          pastStems: Array.isArray(parsed[key].pastStems) ? parsed[key].pastStems : [],
          coveredConcepts: Array.isArray(parsed[key].coveredConcepts) ? parsed[key].coveredConcepts : [],
          lastUpdatedAt: parsed[key].lastUpdatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // ignore
  }
  return { sessionCount: 0, pastStems: [], coveredConcepts: [], lastUpdatedAt: new Date().toISOString() };
}

export function recordCourseGenerationMemory(
  courseIdentifier: string,
  questions: NormalizedQcmQuestion[]
): void {
  if (typeof localStorage === "undefined") return;
  try {
    const raw = localStorage.getItem(ANTI_REPEAT_STORAGE_KEY);
    const store: Record<string, CourseGenerationMemory> = raw ? JSON.parse(raw) : {};
    const key = normalizeCourseKey(courseIdentifier);
    const prev = store[key] || {
      sessionCount: 0,
      pastStems: [],
      coveredConcepts: [],
      lastUpdatedAt: new Date().toISOString(),
    };
    // Ordre strictement du PLUS RÉCENT au plus ancien
    const newStems = questions
      .map((q) => {
        if (q.jumelageStatements) {
          return `${q.jumelageStatements.statement1} PARCE QUE ${q.jumelageStatements.statement2}`.trim();
        }
        if (q.groupStatements && q.groupStatements.length > 0) {
          return `${q.stem} [${q.groupStatements.map((g) => g.text).join(" ; ")}]`.trim();
        }
        const winner = q.options.find((o) => o.isCorrectSelection)?.text || "";
        return winner ? `${q.stem.trim()} -> ${winner.slice(0, 80)}` : q.stem.trim();
      })
      .filter((s) => s.length > 10);
    const newConcepts = questions
      .map((q) => String(q.conceptTag || "").trim())
      .filter((c) => c.length >= 3);

    const mergedStems = Array.from(new Set([...newStems, ...prev.pastStems])).slice(0, 160);
    const mergedConcepts = Array.from(new Set([...newConcepts, ...(prev.coveredConcepts || [])])).slice(0, 120);

    store[key] = {
      sessionCount: prev.sessionCount + 1,
      pastStems: mergedStems,
      coveredConcepts: mergedConcepts,
      lastUpdatedAt: new Date().toISOString(),
    };
    localStorage.setItem(ANTI_REPEAT_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

// ============================================================================
// 1. DÉTECTION UNIVERSELLE DE FAMILLE DE MATIÈRE (CAS CLINIQUES TOUTES DISCIPLINES)
// ============================================================================

export function detectSubjectFamily(courseTitle: string, courseText: string): SubjectFamily {
  const sample = `${courseTitle} ${(courseText || "").slice(0, 6000)}`.toLowerCase();
  if (
    /\b([ée]pid[ée]miolog|sant[ée]\s+publique|biostatistique|pr[ée]valence|incidence|cohorte|cas[-\s]t[ée]moins|d[ée]pistage\s+organis[ée]|essai\s+clinique)\b/i.test(
      sample
    )
  ) {
    return "sante_publique";
  }
  if (
    /\b(pharmacocin[ée]tique|pharmacodynamie|cytochrome|demi[-\s]vie|clairance\s+h[ée]patique|toxicolog|antidote|iatrog[ée]n|interaction\s+m[ée]dicamenteuse)\b/i.test(
      sample
    ) &&
    !/\b(sémiologie|signes\s+cliniques\s+de\s+la\s+maladie)\b/i.test(sample)
  ) {
    return "pharmacologie_toxicologie";
  }
  if (
    /\b(anatomie|ost[ée]ologie|myologie|innervation|vascularisation\s+art[ée]rielle|rapports\s+anatomiques|histologie|embryologie|feuillet\s+embryonnaire)\b/i.test(
      sample
    )
  ) {
    return "morphologie_anatomie";
  }
  if (
    /\b(biochimie|cycle\s+de\s+krebs|glycolyse|acides\s+nucl[ée]iques|transcription|traduction|immunologie\s+fondamentale|complexe\s+majeur|g[ée]n[ée]tique\s+mol[ée]culaire|bact[ée]riologie\s+g[ée]n[ée]rale)\b/i.test(
      sample
    ) &&
    !/\b(traitement\s+de\s+premi[èe]re\s+intention|hospitalisation)\b/i.test(sample)
  ) {
    return "biologie_fondamentale";
  }
  return "clinique";
}

function buildUniversalClinicalCaseDirective(
  family: SubjectFamily,
  mode: "isole" | "progressif"
): string {
  const familyTemplate: Record<SubjectFamily, string> = {
    clinique:
      "DOSSIER CLINIQUE TYPE FMPO DAKAR / EDN : Terrain réaliste (âge, sexe, antécédents tels que diabète, drépanocytose, grossesse, HTA) -> 1) Résumé syndromique & signes de gravité -> 2) Hypothèses diagnostiques (couple Pathologie + Étiologie) -> 3) Bilan paraclinique de 1re intention & interprétation -> 4) Diagnostic positif & élimination des différentiels -> 5) Traitement précis & contre-indications -> 6) Complications & surveillance.",
    biologie_fondamentale:
      "CAS CLINICO-BIOLOGIQUE : Courte présentation patient + tableau chiffré de résultats de laboratoire -> 1) Anomalie biologique clé -> 2) Mécanisme moléculaire, enzymatique ou immunologique -> 3) Test de confirmation spécifique -> 4) Conséquence diagnostique ou thérapeutique.",
    morphologie_anatomie:
      "CAS ANATOMO-CLINIQUE OU CHIRURGICAL : Traumatisme, compression ou voie d'abord chirurgicale -> 1) Structure anatomique ou histologique lésée -> 2) Rapports vasculo-nerveux immédiats -> 3) Déficit sensitivo-moteur ou fonctionnel attendu -> 4) Examen d'imagerie ou repère opératoire.",
    pharmacologie_toxicologie:
      "CAS THÉRAPEUTIQUE & IATROGÉNIQUE : Ordonnance sur terrain à risque (insuffisance rénale/hépatique, grossesse, polymédication) -> 1) Cible & mécanisme d'action -> 2) Interaction ou toxicité attendue -> 3) Examen de surveillance biologique -> 4) Adaptation posologique ou antidote.",
    sante_publique:
      "CAS D'ENQUÊTE SANITAIRE / ÉPIDÉMIOLOGIE : Foyer épidémique ou protocole d'étude clinique -> 1) Type d'étude ou d'indicateur -> 2) Calcul ou interprétation du risque / biais méthodologique -> 3) Mesure de prévention primaire/secondaire ou décision sanitaire.",
    universal:
      "MISE EN SITUATION APPLIQUÉE UNIVERSITAIRE : Contexte concret issu du cours -> 1) Identification du problème clé -> 2) Mécanisme ou règle applicable -> 3) Arbitrage et décision justifiée.",
    droit_gouvernance:
      "CAS PRATIQUE JURIDIQUE : Faits précis et chronologiques -> 1) Qualification juridique -> 2) Règle de droit et jurisprudence applicables -> 3) Solution contentieuse et voies de recours.",
    sciences_ingenierie:
      "PROBLÈME APPLIQUÉ / SYSTÈME : Hypothèses, paramètres chiffrés et contraintes -> 1) Modèle ou théorème pertinent -> 2) Calcul ou comportement aux limites -> 3) Validation de l'architecture ou du résultat.",
    economie_gestion:
      "ÉTUDE DE CAS ÉCONOMIQUE / FINANCIÈRE : Indicateurs, bilan ou choc macroéconomique -> 1) Diagnostic des ratios/mécanismes -> 2) Effet attendu -> 3) Décision stratégique ou arbitrage.",
    lettres_sciences_humaines:
      "ÉTUDE DE CORPUS / SITUATION PROBLÉMATISÉE : Extrait, période ou courant -> 1) Contextualisation exacte -> 2) Distinction conceptuelle et auteurs -> 3) Interprétation argumentée.",
  };

  if (mode === "progressif") {
    return `MODE CAS CLINIQUE PROGRESSIF À TIROIRS VERROUILLÉS (${family.toUpperCase()}) :
- ${familyTemplate[family]}
- Organise les questions "cas_clinique" en dossiers progressifs cohérents de 5 à 6 étapes séquentielles partageant le même "caseId" (ex: "case_1").
- Sur l'étape 1 ("stepIndex": 1), renseigne "initialVignette" avec l'énoncé clinique initial complet (sans dévoiler le diagnostic final ni les résultats des bilans ultérieurs).
- Sur les étapes charnières ("stepIndex": 3 et "stepIndex": 5 ou 6), renseigne "progressiveReveal" avec les nouveaux résultats biologiques/imagerie ou l'évolution sous traitement qui viennent d'arriver !`;
  }

  return `MODE CAS CLINIQUE ISOLÉ (${family.toUpperCase()}) :
- ${familyTemplate[family]}
- Chaque question de format "cas_clinique" comporte sa propre vignette autonome dans "clinicalCase.initialVignette" ("mode": "isole", "stepIndex": 1, "totalSteps": 1) et interroge directement une décision diagnostique, paraclinique ou thérapeutique.`;
}

// ============================================================================
// 2. PLANIFICATION DES FORMATS & ANALYSE D'ANNALES
// ============================================================================

export function buildFormatQuotaSchedule(
  selectedFormats: DocimologicalFormat[],
  questionCount: number,
  sessionOffset = 0
): DocimologicalFormat[] {
  const validFormats: DocimologicalFormat[] =
    selectedFormats && selectedFormats.length > 0
      ? selectedFormats
      : ["election", "censure", "choix_multiple", "groupage", "jumelage", "association"];

  const schedule: DocimologicalFormat[] = [];
  for (let i = 0; i < questionCount; i++) {
    schedule.push(validFormats[(i + sessionOffset) % validFormats.length]);
  }
  return schedule;
}

export function analyzeUploadedAnnalesDna(annalesRawText: string): AnnaleDnaProfile {
  const text = (annalesRawText || "").trim();
  const detected = new Set<DocimologicalFormat>();

  if (/\b(fausse|fausses|inexacte|inexactes|intrus|sauf\s+une|à\s+l['’]exception|censure)\b/i.test(text)) {
    detected.add("censure");
  }
  if (/(?:1\s*,\s*2\s*et\s*3|1\s*et\s*3|2\s*et\s*4|4\s*seul|compléments?\s+groupés?|groupage)/i.test(text)) {
    detected.add("groupage");
  }
  if (/\b(parce\s+que|cause\s+à\s+effet|jumelage|relation\s+de\s+causalité)\b/i.test(text)) {
    detected.add("jumelage");
  }
  if (/\b(associez|association|appariement|reliez|liste\s+1|colonne\s+a)\b/i.test(text)) {
    detected.add("association");
  }
  if (/\b(patient\s+de\s+\d+\s+ans|patiente\s+âgée|dossier\s+clinique|cas\s+clinique|reçu\s+pour)\b/i.test(text)) {
    detected.add("cas_clinique");
  }
  if (/\b(laquelle|une\s+seule|unique\s+proposition|proposition\s+exacte|qcu|élection)\b/i.test(text)) {
    detected.add("election");
  }
  if (/\b(lesquelles|la\s+ou\s+les|une\s+ou\s+plusieurs|propositions?\s+exactes?|compléments?\s+multiples?)\b/i.test(text)) {
    detected.add("choix_multiple");
  }

  if (detected.size === 0) {
    detected.add("election");
    detected.add("censure");
    detected.add("groupage");
  }

  const hasClinicalVignettes = detected.has("cas_clinique");
  const numericalDensity = (
    text.match(/\b\d+(?:[.,]\d+)?\s*(?:g\/dl|mg\/l|mm3|fl|pg|%|µg|mmol)/gi) || []
  ).length;

  const inferredDifficulty: AnnaleDnaProfile["inferredDifficulty"] =
    hasClinicalVignettes || numericalDensity >= 6 || detected.has("jumelage") || detected.has("groupage")
      ? "Avancé (Concours Faculté)"
      : "Intermédiaire";

  const markers = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 18 && l.length < 180 && /\?$|:$|\b(concernant|parmi|indiquez|à\s+propos)\b/i.test(l))
    .slice(0, 10);

  const formatLabels: Record<DocimologicalFormat, string> = {
    election: "Élection",
    choix_multiple: "Complément multiple",
    censure: "Censure",
    groupage: "Groupage",
    jumelage: "Jumelage",
    association: "Association",
    cas_clinique: "Cas cliniques",
  };

  const detectedArray = Array.from(detected);
  return {
    detectedFormats: detectedArray,
    inferredDifficulty,
    professorSyntaxMarkers: markers,
    averageStemLength: markers.length > 0 ? Math.round(markers.reduce((a, b) => a + b.length, 0) / markers.length) : 115,
    hasClinicalVignettes,
    summaryReport: `${detectedArray.map((f) => formatLabels[f]).join(" · ")} (${inferredDifficulty})`,
  };
}

// ============================================================================
// 3. CONSTRUCTEUR DE PROMPT v3.0 (ENTRAÎNEMENT 80/20 vs NIVEAU CONCOURS + OBJET JSON STRICT)
// ============================================================================

export function buildUniversalDocimologicalBatchPrompt(params: {
  courseTitle: string;
  courseChunk: string;
  batchFormats: DocimologicalFormat[];
  batchStartIndex: number;
  difficulty: string;
  pedagogicalMode?: "entrainement" | "concours";
  chapterContext?: {
    chapterTitle: string;
    chapterIndex: number;
    totalChapters: number;
    includeCrossChapterReview?: boolean;
    reviewExcerpt?: string;
  } | null;
  clinicalCaseMode?: "isole" | "progressif";
  caseIdPrefix?: string;
  professorStyle?: ProfessorStyleProfile | null;
  annalesPoleB?: string;
  dna?: AnnaleDnaProfile | null;
  sessionNumber: number;
  pastStems: string[];
  coveredConcepts?: string[];
  includeCourseInUserPrompt?: boolean;
}): string {
  const {
    courseTitle,
    courseChunk,
    batchFormats,
    batchStartIndex,
    difficulty,
    pedagogicalMode = difficulty === "discernement" || difficulty.includes("Avancé") ? "concours" : "entrainement",
    chapterContext,
    clinicalCaseMode = "progressif",
    caseIdPrefix = `case_s${params.sessionNumber}_b${batchStartIndex}`,
    professorStyle,
    annalesPoleB,
    dna,
    sessionNumber,
    pastStems,
    coveredConcepts = [],
    includeCourseInUserPrompt = true,
  } = params;

  const cleanSubject = cleanMedicalCourseTitle(courseTitle);
  const subjectFamily = detectSubjectFamily(cleanSubject, courseChunk);
  const uniqueFormats = Array.from(new Set(batchFormats));
  const hasClinicalCaseFormat = uniqueFormats.includes("cas_clinique");

  // Mode opérationnel clair & structurel (zéro adjectif flou ; isolation stricte 100 % chapitre en Entraînement !)
  const modeDirective =
    pedagogicalMode === "concours"
      ? `=== MODE : NIVEAU CONCOURS (INTERNAT / EDN R2C / UCAD) ===
- 0 % définition brute scolaire : chaque QCM exige 2 à 3 sauts cognitifs (données chiffrées / terrain -> mécanisme ou diagnostic implicite -> décision, hiérarchie d'examen ou contre-indication).
- Adapte les angles à la discipline (${subjectFamily}) : diagnostic & bilans chiffrés, hiérarchie 1re intention / urgences, thérapeutique & contre-indications, terrains particuliers & complications.
- Positionne "r2cUnacceptable": true sur toute faute grave (pronostic vital ou contre-indication absolue).`
      : `=== MODE : ENTRAÎNEMENT PAR CHAPITRE (100 % ISOLÉ) ===
${
  chapterContext
    ? `- CHAPITRE ACTIF STRICT (${chapterContext.chapterIndex + 1}/${chapterContext.totalChapters}) : « ${chapterContext.chapterTitle} ».
${
  chapterContext.includeCrossChapterReview && chapterContext.reviewExcerpt
    ? `- Rappel croisé demandé (~20 % max sur les notions précédentes) :\n${chapterContext.reviewExcerpt.slice(0, 1400)}`
    : "- ISOLATION STRICTE : 100 % des questions portent EXCLUSIVEMENT sur les notions, mécanismes, seuils et conduites présents dans ce chapitre précis. Interdiction absolue d'interroger des notions des chapitres précédents ou suivants !"
}`
    : "- Cible méthodiquement 1 notion distincte par question (1 saut cognitif clair : mécanisme, signe discriminant, examen clé ou principe thérapeutique)."
}
- Fournis un "clinicalHint" socratique concis (1 phrase) qui guide le raisonnement sans révéler la lettre gagnante.`;

  // Définir chaque format présent UNE SEULE FOIS (réduit de 75 % le gaspillage de tokens par lot !)
  const formatRulesLines: string[] = [];
  if (uniqueFormats.includes("election")) {
    formatRulesLines.push(`- "election" (QCU) : 1 seule proposition exacte sur 5 (isCorrectSelection:true, truthStatus:"VRAI"), 4 distracteurs plausibles ("FAUX").`);
  }
  if (uniqueFormats.includes("censure")) {
    formatRulesLines.push(`- "censure" (SAUF UNE) : 4 propositions VRAIES (truthStatus:"VRAI", isCorrectSelection:false) et 1 UNIQUE proposition FAUSSE à cocher (truthStatus:"FAUX", isCorrectSelection:true).`);
  }
  if (uniqueFormats.includes("choix_multiple")) {
    formatRulesLines.push(`- "choix_multiple" (Complément multiple QRM) : entre 1 et 5 propositions exactes (varie : 2, 3 ou 4 vraies) avec isCorrectSelection:true sur chaque vraie.`);
  }
  if (uniqueFormats.includes("groupage")) {
    formatRulesLines.push(`- "groupage" (Compléments groupés UCAD) : exactement 4 assertions numérotées 1 à 4 dans "groupStatements": [{"num":1,"text":"...","isTrue":true}, ...] selon le code UCAD officiel : A = 1,2,3 vraies ; B = 1,3 vraies ; C = 2,4 vraies ; D = 4 seule vraie ; E = autre combinaison. VARIE la combinaison cible (A, B, C, D, E équilibrés — ne mets PAS tout en E !).`);
  }
  if (uniqueFormats.includes("jumelage")) {
    formatRulesLines.push(`- "jumelage" (Cause à effet) : "jumelageStatements": {"statement1":"1re proposition complète sans point final","connector":"PARCE QUE","statement2":"2e proposition complète","stmt1True":true,"stmt2True":true,"causalLink":true}. Barème fixe : A=Vrai-Vrai lié, B=Vrai-Vrai non lié, C=Vrai-Faux, D=Faux-Vrai, E=Faux-Faux.`);
  }
  if (uniqueFormats.includes("association")) {
    formatRulesLines.push(`- "association" (Appariement 2 colonnes) : 5 paires médicales exactes dans "associationPairs": [{"leftIndex":1,"leftText":"Élément 1","rightLetter":"A","rightText":"Sa vraie correspondance médicale 1"}, ..., jusqu'à 5]. Le moteur mélange lui-même la colonne A–E et génère 5 combinaisons pièges.`);
  }
  if (uniqueFormats.includes("cas_clinique")) {
    formatRulesLines.push(`- "cas_clinique" : renseigne "clinicalCase" complet avec caseId="${caseIdPrefix}" (mode="${clinicalCaseMode}"). En mode progressif, les étapes 1..N partagent strictement le même caseId, portent la vignette initiale sur l'étape 1 et font évoluer le bilan/traitement dans "progressiveReveal".`);
  }

  const groupageTargets: OptionLetter[] = ["A", "B", "C", "D", "E"];
  let groupageCounter = sessionNumber;
  const perQuestionOrder = batchFormats
    .map((fmt, idx) => {
      const qNum = batchStartIndex + idx + 1;
      if (fmt === "groupage") {
        const targetCode = groupageTargets[groupageCounter++ % groupageTargets.length];
        return `Q${qNum}:${fmt}(cible=${targetCode})`;
      }
      if (fmt === "cas_clinique" && clinicalCaseMode === "progressif") {
        const stepIdx = batchFormats.slice(0, idx + 1).filter((f) => f === "cas_clinique").length;
        const totalInBatch = batchFormats.filter((f) => f === "cas_clinique").length;
        return `Q${qNum}:cas_clinique(étape ${stepIdx}/${totalInBatch}, caseId="${caseIdPrefix}")`;
      }
      return `Q${qNum}:${fmt}`;
    })
    .join(" · ");

  // Mémoire anti-répétition CORRIGÉE : les 30 PLUS RÉCENTS (index 0..29, plus .slice(-25)!) + registre de concepts couverts
  const recentStems = pastStems.slice(0, 30);
  const recentConcepts = coveredConcepts.slice(0, 30);
  const forbiddenBlock =
    recentStems.length > 0 || recentConcepts.length > 0
      ? `\nANTI-REDONDANCE STRICTE (CHAQUE QUESTION DOIT TESTER UN FAIT/CONCEPT DIFFÉRENT ET NON ENCORE COUVERT) :
${recentConcepts.length > 0 ? `- Concepts déjà évalués (INTERDIT d'y revenir) : ${recentConcepts.join(" | ")}\n` : ""}${
          recentStems.length > 0
            ? `- Questions déjà posées (interdiction de paraphraser ou ré-interroger la même cible) :\n${recentStems
                .map((s) => `  • ${s.slice(0, 130)}`)
                .join("\n")}\n`
            : ""
        }`
      : "";

  // CALIBRAGE ANNALE RÉEL (FEW-SHOT STRUCTUREL — NE JETTE JAMAIS annalesPoleB NI fewShotStructuralExamples !)
  const hasFewShots = Boolean(professorStyle?.fewShotStructuralExamples?.length);
  const profCalibrationBlock =
    professorStyle || (annalesPoleB && annalesPoleB.trim().length > 20)
      ? `\n=== CALIBRAGE FIDÈLE SUR L'ANNALE DU PROFESSEUR (CLOISON ÉTANCHE : FOND = 100 % COURS « ${cleanSubject} » / FORME, DENSITÉ & PIÈGES = 100 % ANNALE — NE JAMAIS SIMPLIFIER !) ===
${professorStyle?.summaryLabel ? `- Profil détecté : ${professorStyle.summaryLabel}` : ""}
${professorStyle?.avgStemWords ? `- Calibre réel du professeur : énoncés ~${professorStyle.avgStemWords} mots, propositions ~${professorStyle.avgOptionWords || 12} mots.` : ""}
${professorStyle?.favoriteStemOpeners?.length ? `- Amorces syntaxiques du professeur : ${professorStyle.favoriteStemOpeners.slice(0, 5).join(" | ")}` : ""}
${professorStyle?.trapSignatures?.length ? `- Mécaniques de pièges à reproduire fidèlement : ${professorStyle.trapSignatures.slice(0, 5).join(" | ")}` : ""}
${professorStyle?.clinicalCaseStyle ? `- Style des dossiers cliniques : ${professorStyle.clinicalCaseStyle}` : ""}
${
  hasFewShots
    ? `- EXEMPLES STRUCTURELS RÉELS DU PROFESSEUR (reproduis exactement ce niveau de technicité, de piège et de formulation sur le contenu du cours « ${cleanSubject} ») :\n${professorStyle!.fewShotStructuralExamples!
        .slice(0, 5)
        .map((ex, i) => `  ${i + 1}. ${ex.slice(0, 520)}`)
        .join("\n")}`
    : ""
}
${
  (!hasFewShots || (professorStyle?.fewShotStructuralExamples?.length || 0) < 2) &&
  annalesPoleB &&
  annalesPoleB.trim().length > 20
    ? `- EXTRAIT VERBATIM DE L'ANNALE (calibre de forme uniquement, n'importe aucun sujet hors cours) :\n${
        dna?.professorSyntaxMarkers?.length ? `Amorces : ${dna.professorSyntaxMarkers.slice(0, 5).join(" | ")}\n` : ""
      }${annalesPoleB.slice(0, 3200)}`
    : ""
}\n`
      : "";

  const clinicalCaseInstruction = hasClinicalCaseFormat
    ? `\n${buildUniversalClinicalCaseDirective(subjectFamily, clinicalCaseMode)}\n`
    : "";

  const courseSection = includeCourseInUserPrompt
    ? `\nCOURS SOURCE (« ${cleanSubject} ») :\n${courseChunk}\n`
    : `\n(Base-toi exclusivement sur le cours « ${cleanSubject} » fourni dans le message préfixe.)\n`;

  // Schéma JSON léger : n'inclure que les sous-champs utilisés dans ce lot !
  const optionalSchemaFields = [
    uniqueFormats.includes("groupage")
      ? `      "groupStatements": [{"num": 1, "text": "...", "isTrue": true}, {"num": 2, "text": "...", "isTrue": false}, {"num": 3, "text": "...", "isTrue": true}, {"num": 4, "text": "...", "isTrue": false}],`
      : "",
    uniqueFormats.includes("jumelage")
      ? `      "jumelageStatements": {"statement1": "...", "connector": "PARCE QUE", "statement2": "...", "stmt1True": true, "stmt2True": true, "causalLink": true},`
      : "",
    uniqueFormats.includes("association")
      ? `      "associationPairs": [{"leftIndex": 1, "leftText": "Élément 1", "rightLetter": "A", "rightText": "Correspondance exacte de 1"}],`
      : "",
    hasClinicalCaseFormat
      ? `      "clinicalCase": {"caseId": "${caseIdPrefix}", "caseTitle": "Titre court", "family": "${subjectFamily}", "mode": "${clinicalCaseMode}", "stepIndex": 1, "totalSteps": ${clinicalCaseMode === "progressif" ? batchFormats.filter((f) => f === "cas_clinique").length : 1}, "stepLabel": "Étape 1", "initialVignette": "...", "progressiveReveal": ""},`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  return `Génère EXACTEMENT ${batchFormats.length} QCM médicaux distincts sur « ${cleanSubject} » (Lot #${sessionNumber + 1}).

${modeDirective}
${profCalibrationBlock}${clinicalCaseInstruction}
FORMATS DEMANDÉS (${batchFormats.length} QCM dans cet ordre exact) :
${perQuestionOrder}
${formatRulesLines.join("\n")}
${forbiddenBlock}
EXIGENCES PAR QUESTION :
- Chaque QCM cible UN "conceptTag" précis et unique dans ce lot (ex: "Seuil ferritinémie", "Contre-indication bêtabloquant", pas juste le titre du cours !).
- Renseigne "detailedWhy" sur CHAQUE option A–E (1 phrase claire justifiant pourquoi l'item est vrai ou faux d'après le cours), "sourceAnchor" (section + citation exacte <= 150 car.), "clinicalHint", "pivotClues" (2–4 mots-clés) et "r2cUnacceptable".

RETOURNE UNIQUEMENT UN OBJET JSON VALIDE (SANS MARKDOWN NI TEXTE AUTOUR) :
{
  "questions": [
    {
      "stem": "Énoncé précis...",
      "format": "${batchFormats[0] || "election"}",
      "conceptTag": "Notion précise testée",
${optionalSchemaFields ? `${optionalSchemaFields}\n` : ""}      "options": [
        { "letter": "A", "text": "...", "isCorrectSelection": false, "truthStatus": "FAUX", "detailedWhy": "..." },
        { "letter": "B", "text": "...", "isCorrectSelection": true, "truthStatus": "VRAI", "detailedWhy": "..." },
        { "letter": "C", "text": "...", "isCorrectSelection": false, "truthStatus": "FAUX", "detailedWhy": "..." },
        { "letter": "D", "text": "...", "isCorrectSelection": false, "truthStatus": "FAUX", "detailedWhy": "..." },
        { "letter": "E", "text": "...", "isCorrectSelection": false, "truthStatus": "FAUX", "detailedWhy": "..." }
      ],
      "globalSynthesis": "Synthèse clinique concise...",
      "sourceAnchor": { "pageOrSlide": "Section", "exactQuote": "Citation vérifiable..." },
      "clinicalHint": "Indice socratique...",
      "pivotClues": ["mot-clé 1", "seuil 2"],
      "r2cUnacceptable": false
    }
  ]
}
${courseSection}`;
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
    pedagogicalMode: "concours",
    annalesPoleB: params.annalesPoleB,
    dna: params.dna,
    sessionNumber: 0,
    pastStems: [],
  });
}

// ============================================================================
// 4. UTILITAIRES D'EXTRACTION DE FAITS & MUTATION CONTRÔLÉE (CONSERVÉS & TESTÉS)
// ============================================================================

function cleanMedicalFact(fact: string): string {
  let cleaned = String(fact || "")
    .replace(/^[\u25A0-\u25FF\u2700-\u27BF\u2022\u25E6\u25AA\u25AB\u25B6\u25B8\u25C0\u25C2•*▪▸❑▫◦✓✔\-\d.)\s]+/u, "")
    .replace(/^(?:frottis\s*sanguin|myélogramme|hémogramme|biologie|clinique|physiopathologie|définition|etiologie|étiologie|traitement)\s*:\s*/i, "")
    .replace(/[:;\s]+$/, "")
    .replace(/\s*\(\s*\)\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (cleaned.startsWith("(") && !cleaned.includes(")")) cleaned = cleaned.slice(1).trim();
  if (cleaned.endsWith(")") && !cleaned.includes("(")) cleaned = cleaned.slice(0, -1).trim();
  if (cleaned.length > 0 && !/[.!?]$/.test(cleaned)) cleaned += ".";
  if (cleaned.length > 1) cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return cleaned;
}

export function extractHighValueCourseFacts(courseText: string, topicTitle: string): string[] {
  const VERB_REGEX =
    /\b(est|sont|repose|permet|exige|impose|constitue|résulte|comporte|caractérise|s'accompagne|provoque|entraîne|induit|indique|survient|associe|témoigne|justifie|reflète|présente|observe|découle|diffère|doit|peuvent|peut|favorise|augmente|diminue|inhibe|active|nécessite|touche|atteint|débute|évolue|comprend|prédomine)\b/i;

  const rawChunks = (courseText || "")
    .replace(/\r\n/g, "\n")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 26 && s.length <= 250);

  const facts: string[] = [];
  const seen = new Set<string>();

  for (const chunk of rawChunks) {
    if (/^(?:plan\s+du\s+cours|objectifs?|sommaire|conclusion|bibliographie|merci)\b/i.test(chunk)) {
      continue;
    }

    let formatted = chunk;
    if (!VERB_REGEX.test(chunk) && /^[^:]{4,60}:\s+.{15,}$/.test(chunk)) {
      const colonIdx = chunk.indexOf(":");
      const head = chunk.slice(0, colonIdx).replace(/^[-•*▪▸\d.)\s]+/, "").trim();
      const tail = chunk.slice(colonIdx + 1).trim();
      formatted = `${head} se caractérise par ${tail}`;
    } else if (!VERB_REGEX.test(chunk) && chunk.split(/\s+/).length >= 6) {
      formatted = `Dans ${cleanMedicalCourseTitle(topicTitle)}, on observe ${chunk.charAt(0).toLowerCase()}${chunk.slice(1)}`;
    }

    const cleaned = cleanMedicalFact(formatted);
    const key = cleaned.toLowerCase().slice(0, 70);
    if (cleaned.length >= 28 && !seen.has(key)) {
      seen.add(key);
      facts.push(cleaned);
    }
  }

  if (facts.length === 0) {
    const driveMatches = getDriveExamQuestionsForTopic(topicTitle);
    for (const dq of driveMatches) {
      for (const opt of dq.options) {
        if (opt.truthStatus === "VRAI" && opt.text.length > 25) {
          facts.push(cleanMedicalFact(opt.text));
        }
      }
    }
  }

  return facts;
}

export function mutateFactIntoSubtleFalsehood(
  fact: string,
  seed = 0
): { falseText: string; reason: string } {
  const original = String(fact || "").trim();
  const s = original.replace(/[.!?]+$/, "").trim();

  if (/\bsupérieur(e)?\s+à\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\bsupérieur(e)?\s+à\b/i, "inférieur$1 à")}.`,
      reason: "Affirmation inexacte : le seuil est inversé par rapport au cours.",
    };
  }
  if (/\binférieur(e)?\s+à\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\binférieur(e)?\s+à\b/i, "supérieur$1 à")}.`,
      reason: "Affirmation inexacte : le seuil est inversé par rapport au cours.",
    };
  }
  if (/(?<!-)\s>\s*(\d)/i.test(s)) {
    return {
      falseText: `${s.replace(/(?<!-)\s>\s*(\d)/i, " < $1")}.`,
      reason: "Affirmation inexacte : le sens de l'inégalité biologique est inversé.",
    };
  }
  if (/\s<\s*(\d)/i.test(s)) {
    return {
      falseText: `${s.replace(/\s<\s*(\d)/i, " > $1")}.`,
      reason: "Affirmation inexacte : le sens de l'inégalité biologique est inversé.",
    };
  }
  if (/\b(augmentation|augmenté|augmente|élévation|élevé|élevée|hausse)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\b(augmentation|augmenté|augmente|élévation|élevé|élevée|hausse)\b/i, "diminution")}.`,
      reason: "Affirmation inexacte : on observe une élévation et non une diminution.",
    };
  }
  if (/\b(diminution|diminué|diminue|abaissement|abaissé|abaissée|baisse|effondrement)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\b(diminution|diminué|diminue|abaissement|abaissé|abaissée|baisse|effondrement)\b/i, "élévation")}.`,
      reason: "Affirmation inexacte : ce paramètre est abaissé et non élevé.",
    };
  }
  if (/\b(précoce|aiguë?|initiale?)\b/i.test(s)) {
    return {
      falseText: `${s.replace(/\b(précoce|aiguë?|initiale?)\b/i, "tardive")}.`,
      reason: "Affirmation inexacte : la chronologie clinique est inversée.",
    };
  }

  const verbNegations: Array<[RegExp, (m: string) => string]> = [
    [/\b(est)\b/i, () => "n'est pas"],
    [/\b(sont)\b/i, () => "ne sont pas"],
    [/\b(peut)\b/i, () => "ne peut pas"],
    [/\b(peuvent)\b/i, () => "ne peuvent pas"],
    [/\b(doit)\b/i, () => "ne doit pas"],
    [/\b(doivent)\b/i, () => "ne doivent pas"],
    [/\bs'accompagne\b/i, () => "ne s'accompagne pas"],
    [/\bse caractérise\b/i, () => "ne se caractérise pas"],
    [
      /\b(repose|permet|exige|impose|constitue|résulte|comporte|caractérise|provoque|entraîne|induit|indique|survient|associe|témoigne|justifie|reflète|présente|observe|découle|diffère|favorise|inhibe|active|nécessite|touche|atteint|débute|évolue|comprend|prédomine)\b/i,
      (m: string) => {
        const lower = m.toLowerCase();
        const needsElision = /^[aeiouyéèêëàâîïôöùûü]/i.test(lower);
        return `${needsElision ? "n'" : "ne "}${lower} pas`;
      },
    ],
  ];

  for (const [re, repl] of verbNegations) {
    if (re.test(s)) {
      const mutated = `${s.replace(re, repl)}.`;
      if (mutated.toLowerCase() !== original.toLowerCase()) {
        return {
          falseText: mutated,
          reason: "Affirmation inexacte : contredit les mécanismes cliniques et biologiques du cours.",
        };
      }
    }
  }

  const fallbackFalse =
    seed % 2 === 0
      ? `Il est inexact de considérer que ${s.charAt(0).toLowerCase()}${s.slice(1)}.`
      : `Contrairement aux données du cours, on n'observe jamais le fait que ${s.charAt(0).toLowerCase()}${s.slice(1)}.`;
  return {
    falseText: fallbackFalse,
    reason: "Affirmation inexacte au regard du support de cours.",
  };
}

// ============================================================================
// 5. CALCULATEURS MATHÉMATIQUES EXACTS GROUPAGE UCAD & ASSOCIATION 5×5 DÉRANGÉE
// ============================================================================

export function computeGroupageOfficialLetter(trueNums: number[]): OptionLetter {
  const sorted = Array.from(new Set(trueNums.filter((n) => n >= 1 && n <= 5))).sort((a, b) => a - b);
  const key = sorted.join(",");
  if (key === "1,2,3") return "A";
  if (key === "1,3") return "B";
  if (key === "2,4") return "C";
  if (key === "4") return "D";
  return "E";
}

const DERANGEMENTS_5: ReadonlyArray<ReadonlyArray<number>> = [
  [2, 0, 4, 1, 3], // 1-C · 2-A · 3-E · 4-B · 5-D
  [1, 3, 0, 4, 2], // 1-B · 2-D · 3-A · 4-E · 5-C
  [3, 4, 1, 2, 0], // 1-D · 2-E · 3-B · 4-C · 5-A
  [4, 2, 3, 0, 1], // 1-E · 2-C · 3-D · 4-A · 5-B
  [1, 4, 3, 0, 2], // 1-B · 2-E · 3-D · 4-A · 5-C
  [2, 3, 4, 0, 1], // 1-C · 2-D · 3-E · 4-A · 5-B
  [4, 0, 1, 2, 3], // 1-E · 2-A · 3-B · 4-C · 5-D
];

const DERANGEMENTS_4: ReadonlyArray<ReadonlyArray<number>> = [
  [2, 0, 3, 1], // 1-C · 2-A · 3-D · 4-B
  [1, 3, 0, 2], // 1-B · 2-D · 3-A · 4-C
  [3, 2, 1, 0], // 1-D · 2-C · 3-B · 4-A
  [1, 2, 3, 0], // 1-B · 2-C · 3-D · 4-A
  [2, 3, 0, 1], // 1-C · 2-D · 3-A · 4-B
];

export function buildDerangedAssociationPayload(
  rawPairs: Array<{ leftIndex?: number; leftText: string; rightLetter?: string; rightText: string }>,
  seed = 0,
  leftTitle = "Éléments cliniques (1–5)",
  rightTitle = "Correspondances (A–E)"
): {
  matchingColumns: MatchingColumnsPayload;
  associationPairs: Array<{ leftIndex: number; leftText: string; rightLetter: string; rightText: string }>;
  options: RichJustificationItem[];
  correctComboText: string;
} {
  const letters: OptionLetter[] = ["A", "B", "C", "D", "E"];
  const cleanPairs = rawPairs
    .filter((p) => p && String(p.leftText || "").trim().length >= 2 && String(p.rightText || "").trim().length >= 2)
    .slice(0, 5);

  if (cleanPairs.length < 4) {
    throw new Error("Association invalide : moins de 4 paires complètes.");
  }

  const n = cleanPairs.length >= 5 ? 5 : 4;
  const pairsToUse = cleanPairs.slice(0, n);
  const bank = n === 5 ? DERANGEMENTS_5 : DERANGEMENTS_4;

  const chosenPerm = bank[Math.abs(seed) % bank.length];

  // Construire la colonne droite affichée : la cible vraie de l'item gauche `i` est placée à la lettre `letters[chosenPerm[i]]`
  const rightDisplay: Array<{ id: string; text: string }> = new Array(n);
  for (let i = 0; i < n; i++) {
    const displaySlot = chosenPerm[i];
    rightDisplay[displaySlot] = {
      id: letters[displaySlot],
      text: String(pairsToUse[i].rightText).replace(/^[A-E][.)\-\s]+/i, "").trim(),
    };
  }

  const leftDisplay = pairsToUse.map((p, i) => ({
    id: String(i + 1),
    text: String(p.leftText).replace(/^[1-5][.)\-\s]+/, "").trim(),
  }));

  const formatPerm = (perm: ReadonlyArray<number>) =>
    perm.map((rSlot, idx) => `${idx + 1}-${letters[rSlot]}`).join(" · ");

  const correctComboText = formatPerm(chosenPerm);
  const correctOptIdx = Math.abs(seed * 3 + 1) % 5;

  // Générer 4 distracteurs SUBTILS par transposition de 2 éléments (vrais pièges de concours, jamais évidents par 1 seule paire !)
  const distractorPerms: number[][] = [];
  const seenCombos = new Set<string>([correctComboText]);
  const swapPairs: Array<[number, number]> =
    n === 5
      ? [
          [0, 1],
          [2, 3],
          [1, 4],
          [0, 3],
          [2, 4],
          [3, 4],
        ]
      : [
          [0, 1],
          [2, 3],
          [1, 2],
          [0, 3],
        ];
  for (const [a, b] of swapPairs) {
    if (distractorPerms.length >= 4) break;
    const swapped = [...chosenPerm];
    [swapped[a], swapped[b]] = [swapped[b], swapped[a]];
    const txt = formatPerm(swapped);
    if (!seenCombos.has(txt)) {
      seenCombos.add(txt);
      distractorPerms.push(swapped);
    }
  }
  for (let k = 1; k < bank.length && distractorPerms.length < 4; k++) {
    const cand = [...bank[(Math.abs(seed) + k) % bank.length]];
    const txt = formatPerm(cand);
    if (!seenCombos.has(txt)) {
      seenCombos.add(txt);
      distractorPerms.push(cand);
    }
  }

  let dPtr = 0;
  const options: RichJustificationItem[] = letters.map((letter, idx) => {
    const isWinner = idx === correctOptIdx;
    const perm = isWinner ? chosenPerm : distractorPerms[dPtr++ % distractorPerms.length];
    const text = formatPerm(perm);
    return {
      letter,
      text,
      isCorrectSelection: isWinner,
      truthStatus: isWinner ? "VRAI" : "FAUX",
      detailedWhy: isWinner
        ? `Appariement exact (${correctComboText}) : ${leftDisplay
            .map((l, i) => `${l.id}-${letters[chosenPerm[i]]} (${l.text} → ${pairsToUse[i].rightText})`)
            .join(" ; ")}.`
        : `Combinaison erronée : l'appariement exact est ${correctComboText}.`,
    };
  });

  const associationPairs = leftDisplay.map((l, idx) => ({
    leftIndex: idx + 1,
    leftText: l.text,
    rightLetter: rightDisplay[idx].id,
    rightText: rightDisplay[idx].text,
  }));

  return {
    matchingColumns: {
      leftColumnTitle: n === 5 ? leftTitle : "Éléments cliniques (1–4)",
      rightColumnTitle: n === 5 ? rightTitle : "Correspondances (A–D)",
      leftItems: leftDisplay,
      rightItems: rightDisplay,
    },
    associationPairs,
    options,
    correctComboText,
  };
}

// ============================================================================
// 6. VALIDATEUR SANS CORRUPTION SCIENTIFIQUE (ZÉRO FRANKENSTEIN)
// ============================================================================

export function sanitizeAndValidateQuestions(
  rawQuestions: Record<string, unknown>[],
  fallbackSubject: string,
  options?: {
    expectedCount?: number;
    selectedFormats?: DocimologicalFormat[];
    courseText?: string;
    difficulty?: string;
    sessionNumber?: number;
    allowOfflineFallback?: boolean;
  }
): NormalizedQcmQuestion[] {
  const letters: OptionLetter[] = ["A", "B", "C", "D", "E"];
  const safeArray = Array.isArray(rawQuestions) ? rawQuestions : [];
  const sessionNum = options?.sessionNumber ?? 0;
  const cleanSubject = cleanMedicalCourseTitle(fallbackSubject || "Médecine");

  const validFormatSet = new Set<DocimologicalFormat>([
    "election",
    "choix_multiple",
    "censure",
    "groupage",
    "jumelage",
    "association",
    "cas_clinique",
  ]);

  const parsedQuestions: NormalizedQcmQuestion[] = safeArray
    .map((qRaw: Record<string, unknown>, qIdx: number): NormalizedQcmQuestion | null => {
      const q = qRaw as Record<string, unknown> & {
        id?: string;
        format?: string;
        type?: string;
        archetype?: string;
        stem?: string;
        question?: string;
        enonce?: string;
        subject?: string;
        difficulty?: string;
        explanation?: string;
        globalSynthesis?: string;
        options?: unknown[];
        propositions?: unknown[];
        choices?: unknown[];
        correctAnswers?: (number | string)[];
        correct_answers?: (number | string)[];
        correct?: (number | string)[];
        answers?: (number | string)[];
        correctAnswer?: number | string;
        correctLetter?: string;
        answer?: number | string;
        groupStatements?: { num?: number; numeral?: string; text: string; isTrue?: boolean }[];
        groupageStatements?: { num?: number; numeral?: string; text: string; isTrue?: boolean }[];
        jumelageStatements?: {
          statement1?: string;
          statementOne?: string;
          connector?: string;
          statement2?: string;
          statementTwo?: string;
          stmt1True?: boolean;
          stmt2True?: boolean;
          causalLink?: boolean;
        };
        jumelageData?: {
          statementOne?: string;
          connector?: string;
          statementTwo?: string;
        };
        associationPairs?: { leftIndex?: number; leftText: string; rightLetter?: string; rightText: string }[];
        matchingColumns?: MatchingColumnsPayload | null;
        clinicalCase?: ClinicalCasePayload | null;
        sourceAnchor?: { pageOrSlide?: string; exactQuote?: string } | null;
        clinicalHint?: string | null;
        pivotClues?: string[];
        r2cUnacceptable?: boolean;
      };

      const rawFmt = String(q?.format || q?.archetype || q?.type || "election")
        .toLowerCase()
        .trim();
      const format: DocimologicalFormat = validFormatSet.has(rawFmt as DocimologicalFormat)
        ? (rawFmt as DocimologicalFormat)
        : rawFmt.includes("cas") || Boolean(q?.clinicalCase)
        ? "cas_clinique"
        : rawFmt.includes("group") || Array.isArray(q?.groupStatements) || Array.isArray(q?.groupageStatements)
        ? "groupage"
        : rawFmt.includes("jumel") || Boolean(q?.jumelageStatements) || Boolean(q?.jumelageData)
        ? "jumelage"
        : rawFmt.includes("assoc") || Array.isArray(q?.associationPairs) || Boolean(q?.matchingColumns)
        ? "association"
        : rawFmt.includes("cens")
        ? "censure"
        : rawFmt.includes("mult") || rawFmt.includes("qrm")
        ? "choix_multiple"
        : "election";

      let stem = String(q?.stem || q?.question || q?.enonce || "").trim();
      if (stem.length < 6) return null;

      stem = stem
        .replace(/«\s*\d+[-_\s]*([A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)\s*(?:20\d\d)?(?:\.pdf)?\s*»/gi, "« $1 »")
        .replace(/^(?:GROUPAGE DOCIMOLOGIQUE|JUMELAGE CAUSAL|ASSOCIATION DOCIMOLOGIQUE|ÉLECTION \(QCU\)|CENSURE \(« SAUF UNE »\))\s*—\s*/i, "")
        .trim();

      const rawAnchor = q?.sourceAnchor;
      const sourceAnchor =
        rawAnchor && typeof rawAnchor.exactQuote === "string" && rawAnchor.exactQuote.trim().length >= 10
          ? {
              pageOrSlide:
                typeof rawAnchor.pageOrSlide === "string" && rawAnchor.pageOrSlide.trim()
                  ? rawAnchor.pageOrSlide.trim()
                  : undefined,
              exactQuote: rawAnchor.exactQuote.trim().slice(0, 260),
            }
          : null;

      const clinicalHint =
        typeof q?.clinicalHint === "string" && q.clinicalHint.trim().length >= 8
          ? q.clinicalHint.trim()
          : null;

      const pivotClues = Array.isArray(q?.pivotClues)
        ? q.pivotClues
            .map((c) => String(c || "").trim())
            .filter((c) => c.length >= 3)
            .slice(0, 6)
        : undefined;

      // 1. GROUPAGE : calculer la vraie lettre UCAD à partir des booléens isTrue de l'IA (ZÉRO ÉCRASEMENT !)
      const rawGroup = Array.isArray(q?.groupStatements)
        ? q.groupStatements
        : Array.isArray(q?.groupageStatements)
        ? q.groupageStatements
        : null;

      if (format === "groupage" && rawGroup && rawGroup.length >= 4) {
        const cleanStmts = rawGroup.slice(0, 5).map((s, idx) => ({
          num: idx + 1,
          text: String(s.text || "").replace(/^[1-5IVX]+[.)\-\s]+/i, "").trim(),
          isTrue: Boolean(s.isTrue),
        }));
        if (cleanStmts.every((s) => s.text.length >= 4)) {
          const trueNums = cleanStmts.filter((s) => s.isTrue).map((s) => s.num);
          const winningLetter = computeGroupageOfficialLetter(trueNums);
          const ucadLabels: Record<OptionLetter, string> = {
            A: "1, 2 et 3 sont exactes",
            B: "1 et 3 sont exactes",
            C: "2 et 4 sont exactes",
            D: "4 seule est exacte",
            E: "Autre choix",
          };
          const groupOptions: RichJustificationItem[] = letters.map((letCode) => {
            const isWin = letCode === winningLetter;
            return {
              letter: letCode,
              text: ucadLabels[letCode],
              isCorrectSelection: isWin,
              truthStatus: isWin ? "VRAI" : "FAUX",
              detailedWhy: isWin
                ? `Combinaison exacte (${winningLetter}) : les propositions exactes dans le cours sont [${
                    trueNums.length > 0 ? trueNums.join(", ") : "aucune"
                  }].`
                : `Ne correspond pas aux propositions exactes ([${
                    trueNums.length > 0 ? trueNums.join(", ") : "aucune"
                  }] → code ${winningLetter}).`,
            };
          });

          return {
            id: q?.id || crypto.randomUUID(),
            format: "groupage",
            subject: cleanMedicalCourseTitle(q?.subject || cleanSubject),
            difficulty: q?.difficulty || options?.difficulty || "Intermédiaire",
            stem,
            groupStatements: cleanStmts,
            options: groupOptions,
            globalSynthesis:
              String(q?.globalSynthesis || q?.explanation || "").trim() ||
              `Code Groupage exact : ${winningLetter} (propositions vraies : ${trueNums.join(", ") || "aucune"}).`,
            sourceAnchor,
            clinicalHint,
            pivotClues,
            r2cUnacceptable: Boolean(q?.r2cUnacceptable),
          };
        }
      }

      // 2. ASSOCIATION : construire le tableau 2 pôles (1..5 <-> A..E mélangé) + 5 combinaisons exactes !
      if (format === "association") {
        // Cas A : matchingColumns déjà structuré + options existantes
        if (
          q?.matchingColumns &&
          Array.isArray(q.matchingColumns.leftItems) &&
          q.matchingColumns.leftItems.length >= 4 &&
          Array.isArray(q.matchingColumns.rightItems) &&
          q.matchingColumns.rightItems.length >= 4 &&
          Array.isArray(q?.options) &&
          q.options.length === 5
        ) {
          const existingOpts: RichJustificationItem[] = q.options.slice(0, 5).map((oRaw, oi) => {
            const o = (typeof oRaw === "object" && oRaw !== null ? oRaw : {}) as Record<string, unknown>;
            const letCode = letters[oi];
            const isWin =
              Boolean(o.isCorrectSelection ?? o.isCorrect) ||
              String(q.correctLetter || "").toUpperCase() === letCode;
            return {
              letter: letCode,
              text: sanitizeQcmOptionText(String(o.text || oRaw || "")),
              isCorrectSelection: isWin,
              truthStatus: isWin ? "VRAI" : "FAUX",
              detailedWhy: String(o.detailedWhy || o.rationale || "").trim() || (isWin ? "Appariement exact." : "Appariement erroné."),
            };
          });
          if (!existingOpts.some((o) => o.isCorrectSelection)) existingOpts[0].isCorrectSelection = true;

          return {
            id: q?.id || crypto.randomUUID(),
            format: "association",
            subject: cleanMedicalCourseTitle(q?.subject || cleanSubject),
            difficulty: q?.difficulty || options?.difficulty || "Intermédiaire",
            stem,
            matchingColumns: q.matchingColumns,
            associationPairs: q.matchingColumns.leftItems.map((li, idx) => ({
              leftIndex: idx + 1,
              leftText: li.text,
              rightLetter: q.matchingColumns!.rightItems[idx]?.id || letters[idx],
              rightText: q.matchingColumns!.rightItems[idx]?.text || "",
            })),
            options: existingOpts,
            globalSynthesis: String(q?.globalSynthesis || q?.explanation || "Consultez le tableau d'appariement ci-dessus.").trim(),
            sourceAnchor,
            clinicalHint,
            pivotClues,
            r2cUnacceptable: Boolean(q?.r2cUnacceptable),
          };
        }

      // Cas B : associationPairs fournies par le LLM (où chaque paire i relie leftText à sa vraie cible rightText)
        if (Array.isArray(q?.associationPairs) && q.associationPairs.length >= 4) {
          const validPairs = q.associationPairs.filter(
            (p) => p && String(p.leftText || "").trim().length >= 2 && String(p.rightText || "").trim().length >= 2
          );
          if (validPairs.length >= 4) {
            const built = buildDerangedAssociationPayload(validPairs, qIdx + sessionNum);
            return {
              id: q?.id || crypto.randomUUID(),
              format: "association",
              subject: cleanMedicalCourseTitle(q?.subject || cleanSubject),
              conceptTag: typeof q?.conceptTag === "string" ? q.conceptTag.trim() : undefined,
              difficulty: q?.difficulty || options?.difficulty || "Intermédiaire",
              stem,
              matchingColumns: built.matchingColumns,
              associationPairs: built.associationPairs,
              options: built.options,
              globalSynthesis:
                String(q?.globalSynthesis || q?.explanation || "").trim() ||
                `Correspondance exacte : ${built.correctComboText}.`,
              sourceAnchor,
              clinicalHint,
              pivotClues,
              r2cUnacceptable: Boolean(q?.r2cUnacceptable),
            };
          }
          return null;
        }
      }

      // 3. JUMELAGE : préserver les 2 assertions en phrase fluide et la vraie clé de l'IA (ZÉRO MODULO !)
      const rawJum = q?.jumelageStatements || q?.jumelageData;
      if (format === "jumelage" && rawJum) {
        const s1 = String(
          (rawJum as { statement1?: string; statementOne?: string }).statement1 ||
            (rawJum as { statementOne?: string }).statementOne ||
            ""
        ).trim();
        const s2 = String(
          (rawJum as { statement2?: string; statementTwo?: string }).statement2 ||
            (rawJum as { statementTwo?: string }).statementTwo ||
            ""
        ).trim();
        const rawConn = String(rawJum.connector || "PARCE QUE").toUpperCase();
        const connector: "PARCE QUE" | "D’OÙ" | "ALORS QUE" = rawConn.includes("ALORS")
          ? "ALORS QUE"
          : rawConn.includes("OÙ") || rawConn.includes("OU")
          ? "D’OÙ"
          : "PARCE QUE";

        if (s1.length >= 6 && s2.length >= 6) {
          const rawOpts = Array.isArray(q?.options) ? q.options : [];
          let winningLetter: OptionLetter = "A";
          // Priorité 1 : booléens explicites stmt1True / stmt2True / causalLink (calcul mathématique infaillible !)
          if (
            typeof q?.jumelageStatements?.stmt1True === "boolean" &&
            typeof q?.jumelageStatements?.stmt2True === "boolean"
          ) {
            const t1 = Boolean(q.jumelageStatements.stmt1True);
            const t2 = Boolean(q.jumelageStatements.stmt2True);
            const causal = Boolean(q.jumelageStatements.causalLink);
            winningLetter = t1 && t2 ? (causal ? "A" : "B") : t1 && !t2 ? "C" : !t1 && t2 ? "D" : "E";
          } else {
            const explicitLet = String(q?.correctLetter || q?.correctAnswer || "").trim().toUpperCase();
            if (letters.includes(explicitLet as OptionLetter)) {
              winningLetter = explicitLet as OptionLetter;
            } else {
              const foundIdx = rawOpts.findIndex((o) => {
                const obj = typeof o === "object" && o !== null ? (o as Record<string, unknown>) : null;
                return Boolean(obj?.isCorrectSelection ?? obj?.isCorrect);
              });
              if (foundIdx >= 0 && foundIdx < 5) {
                winningLetter = letters[foundIdx];
              }
            }
          }

          const canonicalJumelageLabels: Record<OptionLetter, string> = {
            A: "Les deux propositions sont vraies avec relation de cause à effet",
            B: "Les deux propositions sont vraies sans relation de cause à effet",
            C: "La première proposition est vraie, la seconde est fausse",
            D: "La première proposition est fausse, la seconde est vraie",
            E: "Les deux propositions sont fausses",
          };

          const jumOptions: RichJustificationItem[] = letters.map((letCode, oi) => {
            const isWin = letCode === winningLetter;
            const rawO =
              rawOpts[oi] && typeof rawOpts[oi] === "object"
                ? (rawOpts[oi] as Record<string, unknown>)
                : null;
            return {
              letter: letCode,
              text: canonicalJumelageLabels[letCode],
              isCorrectSelection: isWin,
              truthStatus: isWin ? "VRAI" : "FAUX",
              detailedWhy:
                String(rawO?.detailedWhy || rawO?.rationale || "").trim() ||
                (isWin ? `Code exact (${winningLetter}).` : `Ne correspond pas au lien réel (${winningLetter}).`),
            };
          });

          return {
            id: q?.id || crypto.randomUUID(),
            format: "jumelage",
            subject: cleanMedicalCourseTitle(q?.subject || cleanSubject),
            difficulty: q?.difficulty || options?.difficulty || "Intermédiaire",
            stem,
            jumelageStatements: { statement1: s1, connector, statement2: s2 },
            options: jumOptions,
            globalSynthesis:
              String(q?.globalSynthesis || q?.explanation || "").trim() ||
              `Réponse exacte : ${winningLetter} — ${canonicalJumelageLabels[winningLetter]}.`,
            sourceAnchor,
            clinicalHint,
            pivotClues,
            r2cUnacceptable: Boolean(q?.r2cUnacceptable),
          };
        }
      }

      // 4. ÉLECTION, CENSURE, COMPLÉMENT MULTIPLE & CAS CLINIQUE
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
        .map((optRaw: unknown, oIdx: number): RichJustificationItem | null => {
          const opt =
            typeof optRaw === "object" && optRaw !== null
              ? (optRaw as Record<string, unknown>)
              : undefined;
          const letter = letters[oIdx] || "A";
          let rawText =
            typeof optRaw === "string"
              ? optRaw
              : String(opt?.text || opt?.proposition || opt?.assertion || opt?.label || "");

          rawText = sanitizeQcmOptionText(rawText.replace(/^[A-E][.)\-\s]+/i, "").trim());
          if (!rawText) return null;

          const lowerText = rawText.toLowerCase();
          if (seenTexts.has(lowerText)) return null;
          seenTexts.add(lowerText);

          const isCorrectSelection =
            typeof opt?.isCorrectSelection === "boolean"
              ? opt.isCorrectSelection
              : typeof opt?.isCorrect === "boolean"
              ? opt.isCorrect
              : typeof opt?.correct === "boolean"
              ? opt.correct
              : Array.isArray(q?.correctAnswers)
              ? q.correctAnswers.includes(oIdx) || q.correctAnswers.includes(letter)
              : Array.isArray(q?.correct_answers)
              ? q.correct_answers.includes(oIdx) || q.correct_answers.includes(letter)
              : Array.isArray(q?.correct)
              ? q.correct.includes(oIdx) || q.correct.includes(letter)
              : Array.isArray(q?.answers)
              ? q.answers.includes(oIdx) || q.answers.includes(letter)
              : q?.correctLetter === letter ||
                q?.correctAnswer === oIdx ||
                q?.correctAnswer === letter ||
                q?.answer === oIdx ||
                q?.answer === letter;

          // Invariant Censure strict : l'option à cocher est FAUX dans le cours, les 4 autres VRAI
          const defaultTruthStatus: "VRAI" | "FAUX" =
            format === "censure"
              ? isCorrectSelection
                ? "FAUX"
                : "VRAI"
              : isCorrectSelection
              ? "VRAI"
              : "FAUX";

          const truthStatus: "VRAI" | "FAUX" =
            format === "censure"
              ? defaultTruthStatus
              : opt?.truthStatus === "VRAI" || opt?.truthStatus === "FAUX"
              ? opt.truthStatus
              : defaultTruthStatus;

          const detailedWhy = String(
            opt?.detailedWhy ||
              opt?.rationale ||
              opt?.explanation ||
              opt?.justification ||
              (truthStatus === "VRAI"
                ? "Proposition conforme aux données du cours."
                : "Proposition comportant une discordance par rapport au cours.")
          ).trim();

          return {
            letter,
            text: rawText,
            isCorrectSelection: Boolean(isCorrectSelection),
            truthStatus,
            detailedWhy,
          };
        })
        .filter((o): o is RichJustificationItem => o !== null && o.text.length > 2);

      if (normalizedOptions.length < 4) return null;

      const cleanedOptions = stripCommonArtificialSuffixes(normalizedOptions);

      // Détection anti-inversion Censure : si le LLM a coché les 4 vraies (4 true / 1 false), on inverse pour garder l'UNIQUE FAUSSE !
      if (format === "censure") {
        const selectedCount = cleanedOptions.filter((o) => o.isCorrectSelection).length;
        if (selectedCount === cleanedOptions.length - 1) {
          for (const o of cleanedOptions) {
            o.isCorrectSelection = !o.isCorrectSelection;
            o.truthStatus = o.isCorrectSelection ? "FAUX" : "VRAI";
          }
        }
      }

      if (!cleanedOptions.some((o) => o.isCorrectSelection)) {
        cleanedOptions[0].isCorrectSelection = true;
        cleanedOptions[0].truthStatus = format === "censure" ? "FAUX" : "VRAI";
      }

      // En Élection ou Censure stricte, s'assurer qu'une seule case est attendue + resynchroniser truthStatus
      if (
        (format === "election" || format === "censure") &&
        cleanedOptions.filter((o) => o.isCorrectSelection).length > 1
      ) {
        let keptFirst = false;
        for (const o of cleanedOptions) {
          if (o.isCorrectSelection) {
            if (!keptFirst) {
              keptFirst = true;
            } else {
              o.isCorrectSelection = false;
            }
          }
          o.truthStatus =
            format === "censure"
              ? o.isCorrectSelection
                ? "FAUX"
                : "VRAI"
              : o.isCorrectSelection
              ? "VRAI"
              : "FAUX";
        }
      }

      let clinicalCase: ClinicalCasePayload | null = null;
      if (q?.clinicalCase && typeof q.clinicalCase === "object") {
        const cc = q.clinicalCase as Partial<ClinicalCasePayload>;
        clinicalCase = {
          caseId: String(cc.caseId || `case_s${sessionNum}_${Math.floor(qIdx / 5) + 1}`),
          caseTitle: String(cc.caseTitle || cleanSubject),
          family: cc.family || detectSubjectFamily(cleanSubject, stem),
          mode: cc.mode === "isole" ? "isole" : "progressif",
          stepIndex: Math.max(1, Number(cc.stepIndex) || 1),
          totalSteps: Math.max(1, Number(cc.totalSteps) || 1),
          stepLabel: String(cc.stepLabel || `Étape ${Number(cc.stepIndex) || 1}`),
          initialVignette: cc.initialVignette ? String(cc.initialVignette).trim() : undefined,
          progressiveReveal: cc.progressiveReveal ? String(cc.progressiveReveal).trim() : undefined,
        };
      }

      return {
        id: q?.id || crypto.randomUUID(),
        format,
        subject: cleanMedicalCourseTitle(q?.subject || cleanSubject),
        conceptTag:
          typeof q?.conceptTag === "string" && q.conceptTag.trim().length >= 3
            ? q.conceptTag.trim().slice(0, 64)
            : undefined,
        difficulty: q?.difficulty || options?.difficulty || "Intermédiaire",
        stem,
        options: cleanedOptions,
        clinicalCase,
        globalSynthesis:
          String(q?.globalSynthesis || q?.explanation || "").trim() ||
          "Consultez la justification détaillée de chaque proposition ci-dessus.",
        sourceAnchor,
        clinicalHint,
        pivotClues,
        r2cUnacceptable: Boolean(q?.r2cUnacceptable),
      };
    })
    .filter((q): q is NormalizedQcmQuestion => q !== null);

  if (parsedQuestions.length > 0) {
    return parsedQuestions;
  }

  // Pas de fabrication silencieuse de charabia regex ! Uniquement si un appel hors-ligne explicite le réclame :
  if (options?.allowOfflineFallback && options?.courseText) {
    const facts = extractHighValueCourseFacts(options.courseText, cleanSubject);
    if (facts.length >= 5) {
      const count = Math.min(options.expectedCount || 5, Math.floor(facts.length / 2));
      return Array.from({ length: count }, (_, idx) => {
        const opts: RichJustificationItem[] = letters.map((letCode, oi) => {
          const base = facts[(idx * 5 + oi) % facts.length];
          if (oi === idx % 5) {
            return {
              letter: letCode,
              text: base,
              isCorrectSelection: true,
              truthStatus: "VRAI",
              detailedWhy: "Proposition issue directement du cours.",
            };
          }
          const mut = mutateFactIntoSubtleFalsehood(base, idx + oi);
          return {
            letter: letCode,
            text: mut.falseText,
            isCorrectSelection: false,
            truthStatus: "FAUX",
            detailedWhy: mut.reason,
          };
        });
        return {
          id: crypto.randomUUID(),
          format: "election",
          subject: cleanSubject,
          difficulty: options.difficulty || "Intermédiaire",
          stem: `À propos de « ${cleanSubject} », indiquez l'unique proposition exacte :`,
          options: opts,
          globalSynthesis: "Sélectionnez l'affirmation fidèle aux données du cours.",
        };
      });
    }
  }

  return [];
}
