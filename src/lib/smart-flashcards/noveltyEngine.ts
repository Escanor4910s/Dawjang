// src/lib/smart-flashcards/noveltyEngine.ts
// Moteur de Renouveau Perpétuel : garantit que chaque session #N sur un Grand Chapitre est inédite

import type { SmartDeckSection } from "./courseOutline";
import type { SmartCard, SmartCardProgress, SmartQuestionModality } from "./types";

export type CognitiveAngleId =
  | "fundamentals"
  | "traps_distinctions"
  | "applied_cases"
  | "expert_synthesis";

export interface CognitiveAngleSpec {
  id: CognitiveAngleId;
  label: string;
  shortDesc: string;
  targetDifficulty: 1 | 2 | 3;
  serverDirective: string;
  preferredModalities: SmartQuestionModality[];
}

export const COGNITIVE_ANGLES: readonly CognitiveAngleSpec[] = [
  {
    id: "fundamentals",
    label: "Fondamentaux & Mécanismes",
    shortDesc: "Définitions clés, repères chiffrés et mécanismes centraux du chapitre.",
    targetDifficulty: 1,
    serverDirective:
      "ANGLE SESSION — FONDAMENTAUX & MÉCANISMES : Priorise les définitions exactes, les classifications, les valeurs seuils et les mécanismes de base écrits par le professeur.",
    preferredModalities: ["multiple_choice", "word_bank", "categorize", "matching"],
  },
  {
    id: "traps_distinctions",
    label: "Pièges, Exceptions & Distinctions",
    shortDesc: "Nuances d'examen, contre-exemples, mode censure et oppositions fines.",
    targetDifficulty: 2,
    serverDirective:
      "ANGLE SESSION — PIÈGES & EXCEPTIONS : Interroge uniquement sur les exceptions, les pièges classiques d'examen, les confusions fréquentes entre deux notions proches et les affirmations fausses subtiles (mode censure et Vrai/Faux nuancé).",
    preferredModalities: ["true_false", "multiple_choice", "categorize", "fill_blank"],
  },
  {
    id: "applied_cases",
    label: "Mises en situation & Chaînes causales",
    shortDesc: "Cas pratiques, conséquences en cascade et liens cause → effet.",
    targetDifficulty: 2,
    serverDirective:
      "ANGLE SESSION — APPLICATIONS & CHAÎNES CAUSALES : Formule chaque carte sous forme de mini-situation pratique, de raisonnement cause → conséquence, ou d'étape manquante dans un processus du chapitre.",
    preferredModalities: ["multiple_choice", "open_question", "matching", "word_bank"],
  },
  {
    id: "expert_synthesis",
    label: "Synthèse transversale & Inversions",
    shortDesc: "Formulations inversées, liens entre sous-parties et niveau concours.",
    targetDifficulty: 3,
    serverDirective:
      "ANGLE SESSION — SYNTHÈSE EXPERT & INVERSIONS : Croise plusieurs sous-parties du chapitre dans une même question, inverse le sens d'interrogation (partir de la conséquence ou de l'indice pour retrouver la cause/notion) et cible les détails de haut niveau non encore testés.",
    preferredModalities: ["fill_blank", "open_question", "multiple_choice", "true_false"],
  },
] as const;

export interface PerpetualGenerationPlan {
  sessionNumber: number;
  angle: CognitiveAngleSpec;
  underCoveredSubSections: string[];
  excludedPrompts: string[];
  alreadyCoveredConcepts: string[];
  noveltyPromptDirective: string;
}

/**
 * Calcule le plan de renouveau exact pour la prochaine session (#N) d'un Grand Chapitre.
 */
export function buildPerpetualNoveltyPlan(params: {
  chapter: SmartDeckSection;
  existingChapterCards: SmartCard[];
  deckExcludedPrompts: string[];
  progressMap: Record<string, SmartCardProgress>;
  completedSessionsCount: number;
  overrideAngleId?: CognitiveAngleId;
}): PerpetualGenerationPlan {
  const sessionNumber = params.completedSessionsCount + 1;
  const angle =
    (params.overrideAngleId &&
      COGNITIVE_ANGLES.find((a) => a.id === params.overrideAngleId)) ||
    COGNITIVE_ANGLES[(sessionNumber - 1) % COGNITIVE_ANGLES.length];

  // 1. Repère les sous-parties internes du Grand Chapitre encore peu ou pas couvertes
  const corpusExisting = params.existingChapterCards
    .map((c) => `${c.prompt} ${c.answer} ${c.objectiveTitle}`.toLowerCase())
    .join(" ");

  const underCoveredSubSections = (params.chapter.subSections || [])
    .filter((sub) => {
      const tokens = sub.title
        .toLowerCase()
        .replace(/^\d+(?:\.\d+)?\s*[.\-)]\s*/, "")
        .split(/\s+/)
        .filter((w) => w.length >= 4);
      if (tokens.length === 0) return true;
      const hits = tokens.filter((tok) => corpusExisting.includes(tok)).length;
      return hits / tokens.length < 0.6;
    })
    .map((s) => s.title);

  // 2. Liste des prompts exclus (y compris les cartes supprimées par l'utilisateur)
  const excludedPrompts = Array.from(
    new Set([
      ...params.deckExcludedPrompts,
      ...params.existingChapterCards.map((c) => c.prompt.trim()),
    ])
  ).slice(-80);

  // 3. Empreinte des notions déjà testées et de leur dernière modalité (pour interdire le copier-coller)
  const conceptHistoryLines = params.existingChapterCards.slice(-30).map((c) => {
    const lastMod = params.progressMap[c.id]?.lastModality || "multiple_choice";
    const concept = c.keywords.slice(0, 2).join(", ") || c.objectiveTitle;
    return `- Notion [${concept}] déjà vue en (${lastMod})`;
  });

  const alreadyCoveredConcepts = Array.from(
    new Set(params.existingChapterCards.flatMap((c) => c.keywords).filter(Boolean))
  ).slice(0, 40);

  const subFocusBlock =
    underCoveredSubSections.length > 0
      ? `\nSOUS-PARTIES DU CHAPITRE À COUVRIR EN PRIORITÉ DANS CETTE SESSION :\n${underCoveredSubSections
          .map((t) => `- ${t}`)
          .join("\n")}\n`
      : "";

  const modalityRotationBlock =
    conceptHistoryLines.length > 0
      ? `\nHISTORIQUE DES NOTIONS DÉJÀ POSÉES (ne repose aucune question identique ; si une notion majeure doit être approfondie, change totalement d'angle et de formulation) :\n${conceptHistoryLines.join("\n")}\n`
      : "";

  const noveltyPromptDirective = [
    `SESSION #${sessionNumber} SUR LE GRAND CHAPITRE « ${params.chapter.title} ».`,
    angle.serverDirective,
    subFocusBlock,
    modalityRotationBlock,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    sessionNumber,
    angle,
    underCoveredSubSections,
    excludedPrompts,
    alreadyCoveredConcepts,
    noveltyPromptDirective,
  };
}
