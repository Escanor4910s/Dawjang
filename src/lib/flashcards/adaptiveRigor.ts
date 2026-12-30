// src/lib/flashcards/adaptiveRigor.ts
// Moteur d'escalade cognitive inhérent (0 bouton UI, 100 % piloté par FSRS-6).

import type { Fsrs6State } from "./fsrs";

const DAY_MS = 86_400_000;

export type RetrievalStage = "encoding" | "consolidation" | "mastery";

export interface InherentRigorProfile {
  stage: RetrievalStage;
  /** Palier d'effacement progressif dans cloze_type (1 -> 2 -> 3 trous actifs) */
  clozeTier: 1 | 2 | 3;
  /** true = l'étudiant saisit sa réponse librement avant de pouvoir révéler les choix A-D */
  freeRecallFirst: boolean;
  /** true = le bouton discret "Indice (H)" est autorisé */
  allowHint: boolean;
}

export function resolveInherentRigor(
  fsrs: Fsrs6State | undefined,
  now = Date.now()
): InherentRigorProfile {
  // 1. Carte neuve ou en réapprentissage après échec -> Encodage solide sans mur
  if (!fsrs || fsrs.phase === "new" || fsrs.phase === "relearning" || fsrs.reps === 0) {
    return {
      stage: "encoding",
      clozeTier: 1,
      freeRecallFirst: false,
      allowHint: true,
    };
  }

  const examImminent =
    typeof fsrs.examDeadlineAt === "number" &&
    fsrs.examDeadlineAt > now &&
    fsrs.examDeadlineAt - now <= 7 * DAY_MS;

  // 2. Carte consolidée ou examen dans <= 7 jours -> Exigence maximale sans béquilles
  if (fsrs.reps >= 3 || fsrs.stability >= 7 || examImminent) {
    return {
      stage: "mastery",
      clozeTier: 3,
      freeRecallFirst: true,
      allowHint: false,
    };
  }

  // 3. Entre les deux -> Consolidation active (rappel libre d'abord, 2 trous)
  return {
    stage: "consolidation",
    clozeTier: 2,
    freeRecallFirst: true,
    allowHint: true,
  };
}
