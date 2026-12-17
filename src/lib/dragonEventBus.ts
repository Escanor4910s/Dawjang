// src/lib/dragonEventBus.ts
// Bus d'événements temps réel anti-toast (4 modes) + contrat dual DragonState (V1) / DragonStateV2 (10 humeurs, 7 accessoires).

import type { DragonSoundCue } from "@/lib/dragonAudio";
import { getDragonPreferences } from "@/lib/dragonPreferences";

export type DragonTier = 1 | 2 | 3;

/** 11 humeurs théâtrales + alias V1 rétrocompatibles ("encourage" -> wrongWince, "streak" -> streakFire) */
export type DragonStance =
  | "idle"
  | "greeting"
  | "focus"
  | "forging"
  | "celebrate"
  | "wrongWince"
  | "skeptical"
  | "streakFire"
  | "proudCoach"
  | "resting"
  | "levelUp"
  | "trumpetFanfare";

export type ExamMention = "major" | "admis" | "consolider";
export type DuelOutcome = "victory" | "defeat" | "draw";

export type DragonMood = DragonStance | "encourage" | "streak";

export type DragonProp =
  | "none"
  | "trumpet"
  | "stethoscope"
  | "checklist"
  | "fireTorch"
  | "crown"
  | "trophy";

export type DragonPresentationMode =
  | "verdict"
  | "fanfare"
  | "celebration"
  | "micro";

export type DragonStageNumber = 1 | 2 | 3 | 4 | 5;

/**
 * Courbe d'évolution visuelle recalibrée (niveaux 1 / 3 / 7 / 12 / 18) :
 * - Dissocie l'évolution vivante du Dragon des 30 grades académiques honorifiques.
 * - Offre la première métamorphose dès la première semaine active (LV.3 = 800 XP).
 */
export const DRAGON_STAGE_LEVEL_THRESHOLDS: readonly [number, number, number, number, number] = [
  1, 3, 7, 12, 18,
];

export function resolveDragonStageNumber(level: number): DragonStageNumber {
  const safe = Math.max(1, Math.floor(Number(level) || 1));
  if (safe >= 18) return 5;
  if (safe >= 12) return 4;
  if (safe >= 7) return 3;
  if (safe >= 3) return 2;
  return 1;
}

/**
 * Évolution infinie : passé le stade 5 (niveau 18), un nouveau rang d'Ascension s'ouvre tous les
 * 6 niveaux, sans plafond. Chaque rang ajoute une gemme en orbite autour du dragon.
 */
export function resolveDragonAscension(level: number): number {
  const safe = Math.max(1, Math.floor(Number(level) || 1));
  return safe >= 18 ? Math.floor((safe - 18) / 6) + 1 : 0;
}

/** Normalise une humeur V1 ou V2 vers les 10 stances canoniques de DragonStateV2 */
export function normalizeDragonStance(mood: DragonMood): Exclude<DragonStance, "trumpetFanfare"> {
  switch (mood) {
    case "encourage":
      return "wrongWince";
    case "streak":
      return "streakFire";
    case "trumpetFanfare":
      return "celebrate";
    default:
      return mood;
  }
}

export type DragonEventKind =
  | "xp"
  | "combo"
  | "session"
  | "badge"
  | "streak"
  | "levelUp"
  | "evolution"
  | "perfectExam"
  | "examVerdict"
  | "duelVictory"
  | "duelVerdict"
  | "encourage"
  | "dailyGoal"
  | "dailyProtocolClear"
  | "studyBlock"
  | "weakSpot"
  | "courseMastered"
  | "summaryReviewed"
  | "communityHelp"
  | "skeptical";

export interface DragonAnnouncementEvent {
  id: string;
  tier: DragonTier;
  kind: DragonEventKind;
  mood: DragonMood;
  prop?: DragonProp;
  presentationMode?: DragonPresentationMode;
  isSpeaking?: boolean;
  triggerType?: "react" | "fanfare" | "wrong";
  stage: DragonStageNumber;
  level: number;
  rankTitle: string;
  title: string;
  quip: string;
  xpDelta?: number;
  comboCount?: number;
  badgeId?: string;
  badgeName?: string;
  badgeRarity?: string;
  badgeCategory?: string;
  badgeTier?: number;
  previousStage?: DragonStageNumber;
  previousLevel?: number;
  scorePercent?: number;
  examScore20?: number;
  examMention?: ExamMention;
  duelOutcome?: DuelOutcome;
  duelMyScore?: number;
  duelOpponentScore?: number;
  duelOpponentName?: string;
  primaryActionLabel?: string;
  xpInCurrentLevel?: number;
  xpRequiredForNextLevel?: number;
  levelProgressPercent?: number;
  streakDays?: number;
  soundCue: DragonSoundCue;
  /** Autorise l'affichage même si la route courante est un Examen Blanc (ex: remise de copie ou aperçu Atelier) */
  bypassExamSilence?: boolean;
  isDemo?: boolean;
  timestamp: number;
}

export const DRAGON_ANNOUNCER_EVENT = "dawjang-dragon-announce";

type DragonListener = (event: DragonAnnouncementEvent) => void;
const listeners = new Set<DragonListener>();

let eventCounter = 0;
let quipCursor = 0;
let currentAnswerCombo = 0;
let lastWrongReactionAt = 0;
let pendingDemoTimer: ReturnType<typeof setTimeout> | null = null;

const WRONG_REACTION_COOLDOWN_MS = 5500;

/**
 * Voix de la mascotte : "Compagnon de garde malicieux & exigeant".
 * Phrases courtes (6 à 12 mots) calibrées pour des bulles de bouche lisibles.
 */
const QUIP_POOLS: Record<DragonEventKind, string[]> = {
  xp: [
    "Propre. Un réflexe clinique de plus ancré.",
    "Bien joué — on garde cette cadence.",
    "Item verrouillé. Tu avances net.",
  ],
  combo: [
    "Le réflexe clinique s'affûte — ne lâche rien.",
    "Même le chef de clinique valide cette série.",
    "Précision chirurgicale sur le polycopié.",
    "Enchaînement impeccable : mémoire active plein régime.",
  ],
  session: [
    "Série bouclée. FSRS-6 consolide tout ça.",
    "La régularité bat toujours le bachotage.",
    "C'est sur les annales que se forgent les majors.",
    "Solide session. Cap sur le prochain chapitre.",
  ],
  badge: [
    "Nouvelle distinction gravée au Panthéon.",
    "Zéro hasard, 100 % maîtrise clinique.",
    "Épingle-la sur ta Carte Académique.",
  ],
  streak: [
    "Flamme de garde vive. Rendez-vous demain.",
    "Cadence d'acier maintenue sans rupture.",
    "Un jour de plus — le Dragon approuve.",
  ],
  levelUp: [
    "Nouveau grade franchi ! Le niveau monte d'un cran.",
    "Palier débloqué — ta constance paie cash.",
    "Tu grimpes dans la hiérarchie hospitalière.",
  ],
  evolution: [
    "Métamorphose ! Ton Dragon grandit avec ta maîtrise.",
    "Nouvelle forme éveillée — bienvenue au stade supérieur.",
    "Évolution débloquée. Cap sur le prochain sommet.",
  ],
  perfectExam: [
    "Copie magistrale ! Niveau concours confirmé.",
    "Zéro panique face au chrono — prestation de major.",
    "Rigueur docimologique exemplaire de bout en bout.",
  ],
  examVerdict: [
    "Verdict du jury prononcé — chaque point compte pour le concours.",
    "Copie évaluée en conditions réelles. Analyse chaque item clé.",
  ],
  duelVictory: [
    "Victoire nette dans l'Arène !",
    "Rapidité et justesse : duel plié.",
  ],
  duelVerdict: [
    "Affrontement bouclé dans l'Arène — réflexes cliniques mis à l'épreuve.",
    "Un duel de plus dans les jambes, prêt pour la revanche.",
  ],
  encourage: [
    "Piège repéré : tu ne tomberas plus dedans au concours.",
    "Une erreur comprise aujourd'hui vaut +1 point demain.",
    "On note ce détail clinique et on repart propre.",
    "C'est exactement sur cet item que ta mémoire se renforce.",
  ],
  dailyGoal: [
    "Objectif coché ! Belle discipline de garde.",
    "Un cap validé dans ton protocole du jour.",
  ],
  dailyProtocolClear: [
    "Protocole du jour 100 % bouclé — fanfare méritée !",
    "Tous les objectifs cochés. Garde exemplaire.",
  ],
  studyBlock: [
    "Créneau verrouillé dans ton agenda de garde.",
    "Bloc d'étude bouclé avec méthode.",
  ],
  weakSpot: [
    "Point faible ciblé : meilleur levier de points.",
    "On attaque la lacune avant qu'elle ne tombe.",
  ],
  courseMastered: [
    "Cours maîtrisé ! Un pilier de plus au tableau.",
    "Chapitre validé — ta couverture progresse net.",
  ],
  summaryReviewed: [
    "Relecture active enregistrée. Ancrage solide.",
    "Synthèse revue : les réflexes restent frais.",
  ],
  communityHelp: [
    "Entraide validée : enseigner ancre encore mieux.",
    "Belle solidarité de promo !",
  ],
  skeptical: [
    "Ta file FSRS s'empile… 10 minutes suffisent pour la vider.",
    "Un chapitre prend la poussière — on le débloque ?",
  ],
};

export function pickDragonQuip(kind: DragonEventKind, comboCount?: number): string {
  if (kind === "combo" && comboCount && comboCount >= 10) {
    return `×${comboCount} d'affilée sans trembler ! Niveau major.`;
  }
  const pool = QUIP_POOLS[kind] || QUIP_POOLS.xp;
  const line = pool[quipCursor % pool.length];
  quipCursor += 1;
  return line;
}

export const EXAM_SILENT_CHANGED_EVENT = "dawjang-exam-silent-changed";

function matchesExamRoutePrefix(pathname: string): boolean {
  return (
    pathname.startsWith("/examen-blanc") ||
    pathname.startsWith("/examens-blancs") ||
    pathname.startsWith("/exams") ||
    pathname === "/exam" ||
    pathname.startsWith("/exam/")
  );
}

/**
 * Détecte si l'étudiant est en situation d'Examen Blanc / Concours actif :
 * - Si `pathname` est passé explicitement (tests / vérifications de route), évalue le préfixe URL.
 * - En exécution live, `setExamSilentMode(true | false)` permet d'activer le silence
 *   UNIQUEMENT pendant l'épreuve active (et non dans le compositeur ou les archives).
 */
export function isExamSilentRoute(pathname?: string): boolean {
  if (typeof pathname === "string") {
    return matchesExamRoutePrefix(pathname);
  }
  if (typeof document !== "undefined") {
    const flag = document.body?.dataset?.examSilentMode;
    if (flag === "true") return true;
    if (flag === "false") return false;
  }
  if (typeof window === "undefined") {
    return false;
  }
  return matchesExamRoutePrefix(window.location.pathname || "");
}

export function setExamSilentMode(active: boolean | null): void {
  if (typeof document === "undefined" || !document.body) return;
  if (active === null) {
    delete document.body.dataset.examSilentMode;
  } else {
    document.body.dataset.examSilentMode = active ? "true" : "false";
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(EXAM_SILENT_CHANGED_EVENT, { detail: { active } })
    );
  }
}

export function registerAnswerCombo(correct: boolean): {
  comboCount: number;
  milestoneReached: boolean;
} {
  if (!correct) {
    currentAnswerCombo = 0;
    return { comboCount: 0, milestoneReached: false };
  }
  currentAnswerCombo += 1;
  const milestoneReached =
    currentAnswerCombo === 3 ||
    currentAnswerCombo === 5 ||
    currentAnswerCombo === 8 ||
    (currentAnswerCombo >= 10 && currentAnswerCombo % 5 === 0);
  return { comboCount: currentAnswerCombo, milestoneReached };
}

export function resetAnswerCombo(): void {
  currentAnswerCombo = 0;
  lastWrongReactionAt = 0;
}

export function getCurrentAnswerCombo(): number {
  return currentAnswerCombo;
}

export function canEmitWrongReaction(now = Date.now()): boolean {
  if (now - lastWrongReactionAt < WRONG_REACTION_COOLDOWN_MS) {
    return false;
  }
  lastWrongReactionAt = now;
  return true;
}

export function emitDragonEvent(
  input: Omit<DragonAnnouncementEvent, "id" | "timestamp"> & {
    id?: string;
    timestamp?: number;
  }
): DragonAnnouncementEvent | null {
  // Respect des préférences granulaires de l'étudiant (sauf aperçu démo volontaire)
  if (!input.isDemo) {
    const prefs = getDragonPreferences();
    if (input.kind === "encourage" && !prefs.errorReactions) {
      return null;
    }
    if (prefs.intensity === "exams_only" && input.tier < 3 && !input.bypassExamSilence) {
      return null;
    }
    if (prefs.intensity === "discrete" && input.tier === 1) {
      return null;
    }
  }

  // Respect absolu du silence en Examen Blanc (sauf remise de copie / démo volontaire)
  if (!input.bypassExamSilence && input.tier < 3 && isExamSilentRoute()) {
    return null;
  }

  eventCounter += 1;
  const event: DragonAnnouncementEvent = {
    ...input,
    id: input.id || `dragon-evt-${Date.now()}-${eventCounter}`,
    timestamp: input.timestamp || Date.now(),
  };

  listeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // Un abonné défaillant ne doit jamais casser les autres
    }
  });

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DRAGON_ANNOUNCER_EVENT, { detail: event }));
  }

  return event;
}

export function subscribeDragonEvents(listener: DragonListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export type DragonDemoVariant =
  | "combo"
  | "wrong"
  | "evolution"
  | "duelVictory"
  | "examMajor"
  | "badgeUnlock";

export interface DragonDemoOptions {
  progressPercent?: number;
  streakDays?: number;
  demoVariant?: DragonDemoVariant;
}

/**
 * Déclenche un scénario de démonstration temps réel (utilisé dans l'Atelier du Dragon du Panthéon)
 * sans jamais polluer les vrais compteurs XP/mérite de l'étudiant.
 */
export function triggerDragonDemo(
  tier: DragonTier,
  stage: DragonStageNumber,
  level: number,
  rankTitle: string,
  options?: DragonDemoOptions
): DragonAnnouncementEvent | null {
  const pct = options?.progressPercent ?? 72;
  const streak = Math.max(3, options?.streakDays ?? 5);

  if (tier === 1) {
    if (options?.demoVariant === "wrong") {
      return emitDragonEvent({
        tier: 1,
        kind: "encourage",
        mood: "wrongWince",
        prop: "none",
        presentationMode: "verdict",
        isSpeaking: true,
        triggerType: "wrong",
        stage,
        level,
        rankTitle,
        title: "Piège repéré",
        quip: pickDragonQuip("encourage"),
        xpDelta: 2,
        soundCue: "encourage",
        bypassExamSilence: true,
        isDemo: true,
      });
    }

    return emitDragonEvent({
      tier: 1,
      kind: "combo",
      mood: "streakFire",
      prop: "fireTorch",
      presentationMode: "fanfare",
      isSpeaking: false,
      triggerType: "react",
      stage,
      level,
      rankTitle,
      title: "Combo ×5",
      quip: pickDragonQuip("combo", 5),
      xpDelta: 24,
      comboCount: 5,
      soundCue: "combo",
      bypassExamSilence: true,
      isDemo: true,
    });
  }

  if (tier === 2) {
    return emitDragonEvent({
      tier: 2,
      kind: "session",
      mood: "celebrate",
      prop: "trumpet",
      presentationMode: "fanfare",
      isSpeaking: true,
      triggerType: "fanfare",
      stage,
      level,
      rankTitle,
      title: "Série QCM conclue · 90 %",
      quip: pickDragonQuip("session"),
      xpDelta: 90,
      scorePercent: 90,
      xpInCurrentLevel: Math.round(pct * 10),
      xpRequiredForNextLevel: 1000,
      levelProgressPercent: pct,
      streakDays: streak,
      soundCue: "session",
      bypassExamSilence: true,
      isDemo: true,
    });
  }

  if (options?.demoVariant === "examMajor") {
    return emitDragonEvent({
      tier: 3,
      kind: "examVerdict",
      mood: "trumpetFanfare",
      prop: "trumpet",
      presentationMode: "celebration",
      isSpeaking: true,
      triggerType: "fanfare",
      stage,
      level,
      rankTitle,
      title: "Verdict du Jury · Mention Major",
      quip: "Copie magistrale ! Rigueur docimologique et maîtrise de concours confirmées.",
      xpDelta: 220,
      scorePercent: 87.5,
      examScore20: 17.5,
      examMention: "major",
      primaryActionLabel: "Consulter le corrigé détaillé",
      levelProgressPercent: pct,
      soundCue: "juryStamp",
      bypassExamSilence: true,
      isDemo: true,
    });
  }

  if (options?.demoVariant === "duelVictory") {
    return emitDragonEvent({
      tier: 3,
      kind: "duelVerdict",
      mood: "celebrate",
      prop: "trophy",
      presentationMode: "celebration",
      isSpeaking: true,
      triggerType: "fanfare",
      stage,
      level,
      rankTitle,
      title: "Victoire en Arène !",
      quip: "Précision et sang-froid chirurgical : tu domines l'arène du premier au dernier item.",
      xpDelta: 95,
      duelOutcome: "victory",
      duelMyScore: 8,
      duelOpponentScore: 5,
      duelOpponentName: "Interne Rival",
      primaryActionLabel: "Continuer",
      levelProgressPercent: pct,
      soundCue: "clash",
      bypassExamSilence: true,
      isDemo: true,
    });
  }

  if (options?.demoVariant === "badgeUnlock") {
    return emitDragonEvent({
      tier: 3,
      kind: "badge",
      mood: "celebrate",
      prop: "trophy",
      presentationMode: "celebration",
      isSpeaking: true,
      triggerType: "fanfare",
      stage,
      level,
      rankTitle,
      title: "Chirurgien du QCM",
      quip: "Nouvelle distinction gravée au Panthéon — épingle-la sur ta Carte Académique.",
      xpDelta: 120,
      badgeId: "demo-gold-badge",
      badgeName: "Chirurgien du QCM",
      badgeRarity: "or",
      badgeCategory: "precision",
      badgeTier: 3,
      levelProgressPercent: pct,
      soundCue: "badge",
      bypassExamSilence: true,
      isDemo: true,
    });
  }

  // Pour la démo Niveau 3 par défaut ("evolution"), montre une vraie transition de stade (1->2, 2->3, ..., 4->5)
  const targetStage = (stage === 1 ? 2 : stage) as DragonStageNumber;
  const prevStage = Math.max(1, targetStage - 1) as DragonStageNumber;
  const targetMinLevel = DRAGON_STAGE_LEVEL_THRESHOLDS[targetStage - 1];
  const demoLevel = Math.max(level, targetMinLevel);
  return emitDragonEvent({
    tier: 3,
    kind: "evolution",
    mood: "levelUp",
    prop: "crown",
    presentationMode: "celebration",
    isSpeaking: true,
    triggerType: "fanfare",
    stage: targetStage,
    previousStage: prevStage,
    level: demoLevel,
    previousLevel: Math.max(1, demoLevel - 1),
    rankTitle,
    title: `Évolution · Stade ${targetStage}/5 débloqué`,
    quip: pickDragonQuip("evolution"),
    xpDelta: 250,
    xpInCurrentLevel: Math.round(pct * 10),
    xpRequiredForNextLevel: 1000,
    levelProgressPercent: pct,
    streakDays: streak,
    soundCue: "evolution",
    bypassExamSilence: true,
    isDemo: true,
  });
}

/**
 * Programme une démo Dragon au niveau du module (survit à la fermeture/démontage
 * immédiat de la modale Panthéon via BadgeDisplayModal, contrairement à un ref local).
 */
export function scheduleDragonDemo(
  delayMs: number,
  tier: DragonTier,
  stage: DragonStageNumber,
  level: number,
  rankTitle: string,
  options?: DragonDemoOptions
): void {
  if (pendingDemoTimer !== null) {
    clearTimeout(pendingDemoTimer);
    pendingDemoTimer = null;
  }
  const safeDelay = Math.max(0, delayMs);
  if (safeDelay === 0) {
    triggerDragonDemo(tier, stage, level, rankTitle, options);
    return;
  }
  pendingDemoTimer = setTimeout(() => {
    pendingDemoTimer = null;
    triggerDragonDemo(tier, stage, level, rankTitle, options);
  }, safeDelay);
}

export function cancelScheduledDragonDemo(): void {
  if (pendingDemoTimer !== null) {
    clearTimeout(pendingDemoTimer);
    pendingDemoTimer = null;
  }
}
