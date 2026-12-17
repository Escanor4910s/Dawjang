// src/components/mascot/DragonAnnouncerStage.tsx
// Mise en scène théâtrale Anti-Toast & Jeu Vidéo en 4 modes (100 % open-source, 0 filigrane) :
// 1. Barre de Verdict QCM & Fiches (bas-centre, émeraude succès / corail doux erreur, Dragon corps entier)
// 2. Sortie Fanfare Anti-Toast (combos avec geyser confettis sur 5×/8×/10×+ ; jalons avec bulle de bouche)
// 3. Scène Célébration Cinématique SANS MODALE (arrière-plan flouté pur backdrop-blur-xl,
//    rayonnement volumétrique, Dragon libre 290px, Geyser de confettis multi-salves,
//    Tampon Jury Examen Blanc / Tableau Duel / Médaillon Badge géant, garde anti-clic 450 ms)
// 4. Mode Veille Clinique visible uniquement pendant un Examen Blanc actif (pastille resting silencieuse)

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Award,
  Flame,
  Moon,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  DRAGON_SOUND_CHANGED_EVENT,
  isDragonSoundEnabled,
  playDragonSound,
  setDragonSoundEnabled,
} from "@/lib/dragonAudio";
import {
  cancelActiveConfettiGeysers,
  fireConfettiGeyser,
} from "@/lib/confettiGeyser";
import {
  EXAM_SILENT_CHANGED_EVENT,
  isExamSilentRoute,
  type DragonAnnouncementEvent,
  type ExamMention,
  subscribeDragonEvents,
} from "@/lib/dragonEventBus";
import {
  DRAGON_EVOLUTION_STAGES,
  getDragonStageForLevel,
} from "@/components/mascot/DawJangDragonMascot";
import { DawJangDragonRive } from "@/components/mascot/DawJangDragonRive";
import { BadgeMedallion } from "@/components/gamification/BadgeMedallion";
import { useGamification, type BadgeRarity } from "@/hooks/useGamification";
import { cn } from "@/lib/utils";

const VERDICT_SUCCESS_MS = 2600;
const VERDICT_ERROR_MS = 3400;
const COMBO_FANFARE_MS = 2500;
const TIER2_FANFARE_MS = 4800;
export const BACKDROP_DISMISS_GUARD_MS = 450;

/**
 * Empêche un clic rapide résiduel (ex: clic sur "Valider" ou "Remettre la copie")
 * de fermer instantanément une scène sans modale à peine apparue.
 */
export function shouldAllowBackdropDismiss(openedAtMs: number, nowMs: number = Date.now()): boolean {
  return nowMs - openedAtMs >= BACKDROP_DISMISS_GUARD_MS;
}

function getKindBadgeLabel(event: DragonAnnouncementEvent): string {
  switch (event.kind) {
    case "combo":
      return event.comboCount ? `Série ×${event.comboCount}` : "Enchaînement";
    case "badge":
      return "Distinction débloquée";
    case "streak":
      return "Flamme de garde";
    case "evolution":
      return "Métamorphose du Dragon";
    case "levelUp":
      return "Nouveau grade académique";
    case "perfectExam":
      return "Épreuve magistrale";
    case "examVerdict":
      return "Verdict du Jury";
    case "duelVictory":
    case "duelVerdict":
      return event.duelOutcome === "defeat"
        ? "Fin d'Affrontement"
        : event.duelOutcome === "draw"
        ? "Égalité en Arène"
        : "Victoire en Arène";
    case "dailyProtocolClear":
      return "Protocole du jour bouclé";
    case "courseMastered":
      return "Cours maîtrisé";
    case "studyBlock":
      return "Agenda validé";
    case "encourage":
      return "Piège clinique";
    case "session":
      return "Session validée";
    default:
      return "XP validé";
  }
}

function getMentionStampSpec(mention?: ExamMention): {
  label: string;
  ringClass: string;
  textClass: string;
} {
  if (mention === "major") {
    return {
      label: "MENTION MAJOR",
      ringClass: "border-amber-300/90 bg-emerald-950/65 shadow-[0_0_28px_rgba(245,189,65,0.45)]",
      textClass: "text-amber-200",
    };
  }
  if (mention === "admis") {
    return {
      label: "ADMIS CONCOURS",
      ringClass: "border-emerald-300/85 bg-emerald-950/60 shadow-[0_0_24px_rgba(40,190,128,0.35)]",
      textClass: "text-emerald-200",
    };
  }
  return {
    label: "À CONSOLIDER",
    ringClass: "border-white/50 bg-slate-900/65",
    textClass: "text-slate-100",
  };
}

function resolveBadgeRarity(raw?: string): BadgeRarity {
  if (
    raw === "bronze" ||
    raw === "argent" ||
    raw === "or" ||
    raw === "platine" ||
    raw === "obsidienne" ||
    raw === "celeste"
  ) {
    return raw;
  }
  return "or";
}

/** Compteur animé de note /20 pour la cérémonie de verdict Examen Blanc */
const AnimatedExamScore: React.FC<{ score20: number; reducedMotion: boolean }> = ({
  score20,
  reducedMotion,
}) => {
  const [displayed, setDisplayed] = useState(reducedMotion ? score20 : 0);

  useEffect(() => {
    if (reducedMotion) {
      setDisplayed(score20);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = 900;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayed(score20 * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [score20, reducedMotion]);

  return (
    <span className="font-mono text-[44px] sm:text-[52px] font-bold leading-none tracking-tight text-white tabular-nums drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
      {displayed.toFixed(1)}
      <span className="ml-1 text-[22px] sm:text-[26px] font-medium text-white/75">/ 20</span>
    </span>
  );
};

export const DragonAnnouncerStage: React.FC = () => {
  const location = useLocation();
  const { level } = useGamification();
  const reducedMotion = Boolean(useReducedMotion());

  const [verdict, setVerdict] = useState<DragonAnnouncementEvent | null>(null);
  const [comboBurst, setComboBurst] = useState<DragonAnnouncementEvent | null>(null);
  const [tier2, setTier2] = useState<DragonAnnouncementEvent | null>(null);
  const [tier3, setTier3] = useState<DragonAnnouncementEvent | null>(null);
  const [tier2Hovered, setTier2Hovered] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(isDragonSoundEnabled);
  const [tier3Burst, setTier3Burst] = useState(1);
  const [examSilentActive, setExamSilentActive] = useState<boolean>(() => isExamSilentRoute());

  const activeTier2Ref = useRef<DragonAnnouncementEvent | null>(null);
  const activeTier3Ref = useRef<DragonAnnouncementEvent | null>(null);
  const tier3OpenedAtRef = useRef<number>(0);
  const cancelGeyserRef = useRef<(() => void) | null>(null);
  const tier2QueueRef = useRef<DragonAnnouncementEvent[]>([]);
  const tier3QueueRef = useRef<DragonAnnouncementEvent[]>([]);
  const verdictTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comboTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tier2TimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentStage = getDragonStageForLevel(level).stage;

  // Synchronise le mode silence clinique dynamique (route + setExamSilentMode)
  useEffect(() => {
    setExamSilentActive(isExamSilentRoute());
    const onSilentSync = () => setExamSilentActive(isExamSilentRoute());
    window.addEventListener(EXAM_SILENT_CHANGED_EVENT, onSilentSync);
    return () => window.removeEventListener(EXAM_SILENT_CHANGED_EVENT, onSilentSync);
  }, [location.pathname]);

  // Synchronise le bouton Mute avec l'Atelier du Dragon ou Paramètres
  useEffect(() => {
    const onSoundSync = () => setSoundEnabled(isDragonSoundEnabled());
    window.addEventListener(DRAGON_SOUND_CHANGED_EVENT, onSoundSync);
    window.addEventListener("storage", onSoundSync);
    return () => {
      window.removeEventListener(DRAGON_SOUND_CHANGED_EVENT, onSoundSync);
      window.removeEventListener("storage", onSoundSync);
    };
  }, []);

  // Annule les salves de confettis planifiées au démontage
  useEffect(() => {
    return () => {
      cancelGeyserRef.current?.();
      cancelActiveConfettiGeysers();
    };
  }, []);

  const handleToggleSound = useCallback(() => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setDragonSoundEnabled(next);
    if (next) {
      playDragonSound("tap", { force: true });
    }
  }, [soundEnabled]);

  const showTier2Event = useCallback((evt: DragonAnnouncementEvent) => {
    activeTier2Ref.current = evt;
    setTier2(evt);
    playDragonSound(evt.soundCue, { comboStep: evt.comboCount });
  }, []);

  const showTier3Event = useCallback(
    (evt: DragonAnnouncementEvent) => {
      setVerdict(null);
      setComboBurst(null);
      cancelGeyserRef.current?.();
      activeTier3Ref.current = evt;
      tier3OpenedAtRef.current = Date.now();
      setTier3(evt);
      setTier3Burst((n) => n + 1);
      playDragonSound(evt.soundCue, { comboStep: evt.comboCount });

      if (!reducedMotion) {
        if (evt.kind === "evolution") {
          cancelGeyserRef.current = fireConfettiGeyser("evolution");
        } else if (evt.kind === "levelUp" || evt.kind === "perfectExam") {
          cancelGeyserRef.current = fireConfettiGeyser("levelUp");
        } else if (evt.kind === "duelVictory" || (evt.kind === "duelVerdict" && evt.duelOutcome === "victory")) {
          cancelGeyserRef.current = fireConfettiGeyser("duelVictory");
        } else if (evt.kind === "examVerdict") {
          if (evt.examMention === "major") {
            cancelGeyserRef.current = fireConfettiGeyser("examHonors");
          } else if (evt.examMention === "admis") {
            cancelGeyserRef.current = fireConfettiGeyser("examAdmis");
          }
        } else if (evt.kind === "badge") {
          const rarity = resolveBadgeRarity(evt.badgeRarity);
          const isHighRarity =
            rarity === "or" || rarity === "platine" || rarity === "obsidienne" || rarity === "celeste";
          cancelGeyserRef.current = fireConfettiGeyser(isHighRarity ? "badgeRare" : "badgeUnlock");
        }
      }
    },
    [reducedMotion]
  );

  // Abonnement au bus d'événements temps réel (file ordonnée jusqu'à 3 scènes Niveau 3)
  useEffect(() => {
    return subscribeDragonEvents((evt) => {
      if (evt.tier === 3) {
        if (activeTier3Ref.current) {
          if (tier3QueueRef.current.length < 3) {
            tier3QueueRef.current.push(evt);
          }
          return;
        }
        showTier3Event(evt);
        return;
      }

      if (evt.tier === 2) {
        if (activeTier2Ref.current) {
          if (tier2QueueRef.current.length < 3) {
            tier2QueueRef.current.push(evt);
          }
          return;
        }
        showTier2Event(evt);
        return;
      }

      // Niveau 1 : ignoré si une célébration Niveau 3 est ouverte
      if (activeTier3Ref.current) return;

      if (evt.kind === "combo" || evt.presentationMode === "fanfare") {
        setComboBurst(evt);
        playDragonSound(evt.soundCue, { comboStep: evt.comboCount });
        if (!reducedMotion && (evt.comboCount ?? 0) >= 8) {
          fireConfettiGeyser("comboMajor");
        } else if (!reducedMotion && (evt.comboCount ?? 0) >= 5) {
          fireConfettiGeyser("combo");
        }
      } else {
        setVerdict(evt);
        playDragonSound(evt.soundCue, { comboStep: evt.comboCount });
      }
    });
  }, [showTier2Event, showTier3Event, reducedMotion]);

  // Minuterie Mode 1 — Barre de Verdict
  useEffect(() => {
    if (!verdict) return;
    if (verdictTimerRef.current) clearTimeout(verdictTimerRef.current);
    const delay = verdict.kind === "encourage" ? VERDICT_ERROR_MS : VERDICT_SUCCESS_MS;
    verdictTimerRef.current = setTimeout(() => {
      setVerdict(null);
    }, delay);
    return () => {
      if (verdictTimerRef.current) clearTimeout(verdictTimerRef.current);
    };
  }, [verdict]);

  // Minuterie Mode 2a — Sortie Combo Anti-Toast
  useEffect(() => {
    if (!comboBurst) return;
    if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
    comboTimerRef.current = setTimeout(() => {
      setComboBurst(null);
    }, COMBO_FANFARE_MS);
    return () => {
      if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
    };
  }, [comboBurst]);

  // Minuterie Mode 2b — Fanfare Jalon (pause au survol ou pendant Niveau 3)
  useEffect(() => {
    if (!tier2 || tier2Hovered || tier3) return;
    if (tier2TimerRef.current) clearTimeout(tier2TimerRef.current);
    tier2TimerRef.current = setTimeout(() => {
      const next = tier2QueueRef.current.shift() || null;
      if (next) {
        showTier2Event(next);
      } else {
        activeTier2Ref.current = null;
        setTier2(null);
      }
    }, TIER2_FANFARE_MS);
    return () => {
      if (tier2TimerRef.current) clearTimeout(tier2TimerRef.current);
    };
  }, [tier2, tier2Hovered, tier3, showTier2Event]);

  const dismissTier2 = useCallback(() => {
    const next = tier2QueueRef.current.shift() || null;
    if (next) {
      showTier2Event(next);
    } else {
      activeTier2Ref.current = null;
      setTier2(null);
    }
  }, [showTier2Event]);

  const dismissTier3 = useCallback(() => {
    playDragonSound("click");
    cancelGeyserRef.current?.();
    cancelGeyserRef.current = null;
    const next = tier3QueueRef.current.shift() || null;
    if (next) {
      showTier3Event(next);
    } else {
      activeTier3Ref.current = null;
      setTier3(null);
    }
  }, [showTier3Event]);

  const handleBackdropClick = useCallback(() => {
    if (!shouldAllowBackdropDismiss(tier3OpenedAtRef.current)) return;
    dismissTier3();
  }, [dismissTier3]);

  // Fermeture clavier Échap
  useEffect(() => {
    if (!tier3) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dismissTier3();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tier3, dismissTier3]);

  const stageInfo3 = tier3
    ? DRAGON_EVOLUTION_STAGES[tier3.stage - 1] || DRAGON_EVOLUTION_STAGES[0]
    : null;
  const prevStageInfo3 =
    tier3?.previousStage && tier3.previousStage !== tier3.stage
      ? DRAGON_EVOLUTION_STAGES[tier3.previousStage - 1]
      : null;

  const isErrorVerdict = verdict?.kind === "encourage";
  const examStamp = tier3?.kind === "examVerdict" ? getMentionStampSpec(tier3.examMention) : null;

  const stageContent = (
    <>
      {/* =================================================================
          MODE 4 : PASTILLE VEILLE CLINIQUE VISIBLE UNIQUEMENT PENDANT UN EXAMEN ACTIF
         ================================================================= */}
      <AnimatePresence>
        {examSilentActive && !tier3 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2 }}
            role="status"
            aria-label="Mode silence clinique actif pendant l'examen blanc"
            className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/90 py-1 pl-1.5 pr-3 shadow-sm backdrop-blur-md"
          >
            <div className="h-7 w-7 shrink-0">
              <DawJangDragonRive stage={currentStage} mood="resting" compact />
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <Moon className="h-3 w-3 text-primary" aria-hidden="true" />
              <span>Silence clinique actif</span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =================================================================
          MODE 1 : BARRE DE VERDICT QCM & FICHES (DRAGON DÉPASSANT + BULLE DE BOUCHE)
         ================================================================= */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-[64] w-[min(92vw,470px)]"
      >
        <AnimatePresence mode="wait">
          {verdict && !tier3 && (
            <motion.div
              key={verdict.id}
              data-dragon-announcer="true"
              role="status"
              onClick={() => setVerdict(null)}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "pointer-events-auto relative flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 shadow-[0_18px_40px_-14px_rgba(12,18,16,0.30)] backdrop-blur-md",
                isErrorVerdict
                  ? "border-rose-400/55 bg-rose-50/95 text-rose-950 dark:border-rose-500/45 dark:bg-rose-950/95 dark:text-rose-50"
                  : "border-emerald-500/50 bg-emerald-50/95 text-emerald-950 dark:border-emerald-500/45 dark:bg-emerald-950/95 dark:text-emerald-50"
              )}
            >
              <div className="-my-4 -ml-1.5 h-[68px] w-[68px] shrink-0">
                <DawJangDragonRive
                  stage={verdict.stage}
                  mood={verdict.mood}
                  prop={verdict.prop}
                  isSpeaking={true}
                  triggerType={verdict.triggerType}
                  burstNonce={1}
                />
              </div>

              <div className="relative min-w-0 flex-1 rounded-xl border border-black/10 bg-white/90 px-3 py-1.5 dark:border-white/10 dark:bg-black/30">
                <span
                  aria-hidden="true"
                  className="absolute -left-[6px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-b border-l border-black/10 bg-white dark:border-white/10 dark:bg-zinc-900"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[12px] font-semibold">
                    {verdict.title}
                  </span>
                  {verdict.xpDelta && verdict.xpDelta > 0 && (
                    <span
                      className={cn(
                        "shrink-0 rounded-md px-1.5 py-[1px] font-mono text-[10.5px] font-bold tabular-nums",
                        isErrorVerdict
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-200"
                          : "bg-emerald-500/20 text-emerald-800 dark:text-emerald-200"
                      )}
                    >
                      +{verdict.xpDelta} XP
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11.5px] leading-snug opacity-85 line-clamp-2">
                  {verdict.quip}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* =================================================================
          MODE 2A : SORTIE COMBO ANTI-TOAST (ZÉRO BOÎTE SAAS — DRAGON + TYPO CINÉTIQUE)
         ================================================================= */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed top-14 right-4 md:top-5 md:right-6 z-[68] flex flex-col items-end"
      >
        <AnimatePresence mode="wait">
          {comboBurst && !tier3 && (
            <motion.div
              key={comboBurst.id}
              data-dragon-announcer="true"
              role="status"
              onClick={() => setComboBurst(null)}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 26, scale: 0.9 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 18, scale: 0.94 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto flex cursor-pointer items-center gap-1.5 select-none"
            >
              <div className="flex flex-col items-end text-right">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1 text-background shadow-md">
                  <Flame className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span className="font-mono text-[13px] font-bold tracking-tight tabular-nums">
                    {comboBurst.title}
                  </span>
                </div>
                {comboBurst.xpDelta && comboBurst.xpDelta > 0 && (
                  <span className="mt-1 mr-1 rounded-full bg-emerald-600 px-2 py-0.5 font-mono text-[10.5px] font-bold text-white shadow-sm tabular-nums">
                    +{comboBurst.xpDelta} XP
                  </span>
                )}
              </div>

              <div className="h-[74px] w-[74px] shrink-0 drop-shadow-[0_10px_18px_rgba(12,24,18,0.28)]">
                <DawJangDragonRive
                  stage={comboBurst.stage}
                  mood={comboBurst.mood}
                  prop={comboBurst.prop || "fireTorch"}
                  isSpeaking={false}
                  triggerType="react"
                  burstNonce={1}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* =================================================================
          MODE 2B : SORTIE FANFARE JALON ANTI-TOAST (DRAGON HORS CADRE + BULLE DE BOUCHE)
         ================================================================= */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed top-14 md:top-5 left-1/2 -translate-x-1/2 z-[68] w-[min(94vw,470px)]"
      >
        <AnimatePresence mode="wait">
          {tier2 && !tier3 && (
            <motion.div
              key={tier2.id}
              data-dragon-announcer="true"
              role="status"
              onMouseEnter={() => setTier2Hovered(true)}
              onMouseLeave={() => setTier2Hovered(false)}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -22, scale: 0.94 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.95 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto flex items-end gap-2.5"
            >
              <div className="h-[92px] w-[92px] shrink-0 drop-shadow-[0_14px_24px_rgba(10,20,16,0.32)]">
                <DawJangDragonRive
                  stage={tier2.stage}
                  mood={tier2.mood}
                  prop={tier2.prop || "trumpet"}
                  isSpeaking={true}
                  triggerType={tier2.triggerType || "fanfare"}
                  burstNonce={1}
                  interactive
                />
              </div>

              <div className="relative min-w-0 flex-1 rounded-2xl border border-border/90 bg-card/95 p-3.5 shadow-[0_22px_54px_-18px_rgba(12,18,16,0.36)] backdrop-blur-xl">
                <span
                  aria-hidden="true"
                  className="absolute -left-[7px] bottom-7 h-3.5 w-3.5 rotate-45 border-b border-l border-border/90 bg-card"
                />

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground">
                      {tier2.kind === "badge" ? (
                        <Award className="h-2.5 w-2.5 text-primary" aria-hidden="true" />
                      ) : tier2.kind === "streak" ? (
                        <Flame className="h-2.5 w-2.5 text-primary" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-2.5 w-2.5 text-primary" aria-hidden="true" />
                      )}
                      {getKindBadgeLabel(tier2)}
                    </span>
                    {tier2.xpDelta && tier2.xpDelta > 0 && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        +{tier2.xpDelta} XP
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleToggleSound}
                      aria-label={soundEnabled ? "Couper les sons du Dragon" : "Activer les sons du Dragon"}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={dismissTier2}
                      aria-label="Fermer l'annonce"
                      className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <p className="mt-1 text-[14px] font-semibold leading-tight text-foreground truncate">
                  {tier2.title}
                </p>
                <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground line-clamp-2">
                  {tier2.quip}
                </p>

                {typeof tier2.levelProgressPercent === "number" && (
                  <div className="mt-2 space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <motion.div
                        initial={{ scaleX: Math.max(0.05, (tier2.levelProgressPercent - 12) / 100) }}
                        animate={{ scaleX: Math.max(0.04, Math.min(1, tier2.levelProgressPercent / 100)) }}
                        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full w-full origin-left rounded-full bg-primary"
                      />
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                      <span>
                        LV.{tier2.level} · {tier2.rankTitle}
                      </span>
                      <span>{tier2.levelProgressPercent}%</span>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* =================================================================
          MODE 3 : SCÈNE CÉLÉBRATION CINÉMATIQUE SANS MODALE (ARRIÈRE-PLAN FLOUTÉ JEU VIDÉO)
          Zéro boîte blanche/grise SaaS — Dragon flottant librement + Geyser Confettis
         ================================================================= */}
      <AnimatePresence>
        {tier3 && stageInfo3 && (
          <motion.div
            key={tier3.id}
            data-dragon-announcer="true"
            data-celebration-mode="modal-less"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dragon-celebration-title"
            data-dialog-custom="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={handleBackdropClick}
            className="fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-slate-950/50 px-5 py-8 backdrop-blur-xl dark:bg-black/65"
          >
            {/* Bouton son discret en coin supérieur droit */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleSound();
              }}
              aria-label={soundEnabled ? "Couper les sons du Dragon" : "Activer les sons du Dragon"}
              className="fixed top-5 right-5 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-md transition-[background-color,transform] duration-150 hover:bg-white/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {/* Contenu libre centré — AUCUNE CARTE MODALE NI BORDURE DE BOÎTE */}
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 22 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex w-full max-w-[520px] flex-col items-center text-center"
            >
              {/* Rayonnement volumétrique doux derrière le Dragon (sans aucun cadre) */}
              <div
                aria-hidden="true"
                className="dragon-volumetric-rays pointer-events-none absolute left-1/2 top-[38%] h-[420px] w-[420px] sm:h-[520px] sm:w-[520px] opacity-40"
                style={{
                  background:
                    tier3.kind === "duelVerdict" || tier3.kind === "duelVictory"
                      ? "conic-gradient(from 0deg, transparent 0deg, rgba(245,189,65,0.42) 22deg, transparent 50deg, rgba(227,107,66,0.34) 95deg, transparent 140deg, rgba(40,190,128,0.36) 205deg, transparent 250deg, rgba(245,189,65,0.38) 310deg, transparent 360deg)"
                      : "conic-gradient(from 0deg, transparent 0deg, rgba(40,190,128,0.44) 24deg, transparent 58deg, rgba(245,189,65,0.42) 115deg, transparent 160deg, rgba(82,218,159,0.38) 225deg, transparent 270deg, rgba(245,189,65,0.4) 325deg, transparent 360deg)",
                  maskImage: "radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 45%, transparent 72%)",
                  WebkitMaskImage:
                    "radial-gradient(circle, rgba(0,0,0,1) 0%, rgba(0,0,0,0.45) 45%, transparent 72%)",
                }}
              />

              {/* Onde d'énergie radiale à l'apparition */}
              {!reducedMotion && (
                <motion.div
                  aria-hidden="true"
                  initial={{ opacity: 0.7, scale: 0.72 }}
                  animate={{ opacity: 0, scale: 1.85 }}
                  transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute left-1/2 top-[38%] -ml-28 -mt-28 h-56 w-56 rounded-full border-2 border-amber-300/75"
                />
              )}

              {/* Pilule de catégorie translucide flottante */}
              <motion.span
                initial={reducedMotion ? undefined : { opacity: 0, y: -10 }}
                animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: 0.05 }}
                className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-3.5 py-1 font-mono text-[11px] font-semibold tracking-wide text-white backdrop-blur-md"
              >
                {tier3.kind === "duelVerdict" || tier3.kind === "duelVictory" ? (
                  <Swords className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                ) : tier3.kind === "examVerdict" ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                ) : tier3.kind === "badge" ? (
                  <Award className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                ) : (
                  <Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                )}
                <span>{getKindBadgeLabel(tier3)}</span>
              </motion.span>

              {/* Tampon Jury animé (exclusif Examen Blanc) */}
              {examStamp && (
                <motion.div
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.55, rotate: -14 }}
                  animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, rotate: -4 }}
                  transition={{ duration: 0.34, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "relative z-20 mt-3 inline-flex items-center gap-2 rounded-xl border-2 px-4 py-1.5 font-mono text-[12px] font-extrabold tracking-[0.16em] backdrop-blur-md",
                    examStamp.ringClass,
                    examStamp.textClass
                  )}
                >
                  <span>{examStamp.label}</span>
                </motion.div>
              )}

              {/* Personnage géant flottant directement dans l'espace (+ Médaillon géant si Badge) */}
              <div className="relative z-10 my-2 flex items-center justify-center gap-3">
                <div className="h-[232px] w-[232px] sm:h-[280px] sm:w-[280px] drop-shadow-[0_24px_40px_rgba(0,0,0,0.45)]">
                  <DawJangDragonRive
                    stage={tier3.stage}
                    mood={tier3.mood}
                    prop={tier3.prop || (tier3.kind === "evolution" ? "crown" : "trumpet")}
                    isSpeaking={true}
                    triggerType="fanfare"
                    burstNonce={tier3Burst}
                    interactive
                  />
                </div>

                {tier3.kind === "badge" && (
                  <motion.div
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8, rotate: -12 }}
                    animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.12 }}
                    className="-ml-6 shrink-0 drop-shadow-[0_20px_34px_rgba(0,0,0,0.5)]"
                  >
                    <BadgeMedallion
                      rarity={resolveBadgeRarity(tier3.badgeRarity)}
                      category={tier3.badgeCategory || "qcm"}
                      tier={tier3.badgeTier || 1}
                      unlocked={true}
                      size="xl"
                      interactiveTilt
                      sheen
                    />
                  </motion.div>
                )}
              </div>

              {/* Compteur de note /20 (Examen Blanc) ou Tableau Duel (Duel) */}
              {tier3.kind === "examVerdict" && typeof tier3.examScore20 === "number" && (
                <div className="relative z-10 mb-1">
                  <AnimatedExamScore score20={tier3.examScore20} reducedMotion={reducedMotion} />
                </div>
              )}

              {tier3.kind === "duelVerdict" &&
                typeof tier3.duelMyScore === "number" &&
                typeof tier3.duelOpponentScore === "number" && (
                  <div className="relative z-10 mb-2 inline-flex items-center gap-4 rounded-full border border-white/20 bg-white/10 px-5 py-1.5 backdrop-blur-md">
                    <span className="font-mono text-[13px] font-semibold text-emerald-300">
                      VOUS <strong className="ml-1 text-[20px] text-white tabular-nums">{tier3.duelMyScore}</strong>
                    </span>
                    <span className="font-mono text-[12px] text-white/50">VS</span>
                    <span className="font-mono text-[13px] font-semibold text-amber-200">
                      <strong className="mr-1 text-[20px] text-white tabular-nums">{tier3.duelOpponentScore}</strong>{" "}
                      {tier3.duelOpponentName || "ADVERSAIRE"}
                    </span>
                  </div>
                )}

              {/* Typographie cinétique flottante lisible sur tout fond flouté */}
              <div className="relative z-10 space-y-1.5">
                <h2
                  id="dragon-celebration-title"
                  className="font-serif text-[30px] sm:text-[36px] font-normal leading-tight tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.55)]"
                >
                  {tier3.title}
                </h2>
                <p className="mx-auto max-w-[38ch] text-[14px] leading-relaxed text-white/85 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
                  {tier3.quip}
                </p>
              </div>

              {/* Ruban de progression flottant translucide (aucune boîte opaque) */}
              <div className="relative z-10 mt-4 w-full max-w-[360px] space-y-2">
                {prevStageInfo3 ? (
                  <div className="inline-flex items-center gap-3 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[12px] text-white backdrop-blur-md">
                    <span className="text-white/70">
                      Stade {prevStageInfo3.stage} · {prevStageInfo3.shortName}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-emerald-200">
                      Stade {stageInfo3.stage} · {stageInfo3.name}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2.5">
                    <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono text-[11px] font-medium text-white/90 backdrop-blur-md">
                      LV.{tier3.level} · {tier3.rankTitle}
                    </span>
                    {tier3.xpDelta && tier3.xpDelta > 0 && (
                      <span className="rounded-full bg-emerald-500/90 px-3 py-1 font-mono text-[12px] font-bold text-white shadow-sm tabular-nums">
                        +{tier3.xpDelta} XP
                      </span>
                    )}
                  </div>
                )}

                {typeof tier3.levelProgressPercent === "number" && (
                  <div className="space-y-1 px-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                      <motion.div
                        initial={{ scaleX: 0.08 }}
                        animate={{
                          scaleX: Math.max(0.05, Math.min(1, tier3.levelProgressPercent / 100)),
                        }}
                        transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full w-full origin-left rounded-full bg-gradient-to-r from-emerald-400 to-amber-300"
                      />
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10.5px] text-white/75 tabular-nums">
                      <span>{stageInfo3.tagline}</span>
                      <span>{tier3.levelProgressPercent}%</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Bouton flottant tactile 3D */}
              <div className="relative z-10 mt-6 w-full max-w-[280px]">
                <button
                  type="button"
                  onClick={dismissTier3}
                  autoFocus
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-b-[4px] border-emerald-900/50 bg-emerald-500 px-6 text-[14.5px] font-semibold text-white shadow-[0_14px_30px_-8px_rgba(16,185,129,0.55)] transition-[background-color,transform] duration-150 hover:bg-emerald-400 active:translate-y-[2px] active:scale-[0.98] active:border-b-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                >
                  <span>{tier3.primaryActionLabel || "Continuer"}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );

  if (typeof document === "undefined") return stageContent;
  return createPortal(stageContent, document.body);
};

export default DragonAnnouncerStage;
