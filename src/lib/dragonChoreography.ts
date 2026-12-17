// src/lib/dragonChoreography.ts
// Moteur chorégraphique GSAP 3.15 corps entier pour la marionnette Dragon DawJang :
// - Respiration organique asynchrone (torse, ailes déphasées, queue en follow-through, ombre sol)
// - 12 stances complètes (squash & stretch, anticipation, follow-through, clignements naturels)
// - 6 micro-comportements autonomes vivants (non répétitifs, désactivés sur miniatures xs/sm)
// - Réaction corporelle immédiate au tap + démontage strict (gsap.context().revert() + timers)

import gsap from "gsap";
import type { DragonStageNumber, DragonStance } from "@/lib/dragonEventBus";

export type NormalizedDragonStance = Exclude<DragonStance, "trumpetFanfare">;

export const DRAGON_AUTONOMOUS_BEHAVIORS = [
  "curiousTilt",
  "wingStretch",
  "playfulHop",
  "emberSneeze",
  "glanceAndDoubleBlink",
  "happyTailWag",
] as const;

export type AutonomousBehavior = (typeof DRAGON_AUTONOMOUS_BEHAVIORS)[number];

/** Envergure progressive des ailes du Dragon du Stade 1 (Dragonnet) au Stade 5 (Céleste) */
export const STAGE_WING_SCALES: Record<DragonStageNumber, number> = {
  1: 0.88,
  2: 0.98,
  3: 1.08,
  4: 1.16,
  5: 1.24,
};

export interface DragonRigRefs {
  root: SVGSVGElement | null;
  body: SVGGElement | null;
  head: SVGGElement | null;
  torso: SVGGElement | null;
  nearWing: SVGGElement | null;
  farWing: SVGGElement | null;
  nearArm: SVGGElement | null;
  farArm: SVGGElement | null;
  tail: SVGGElement | null;
  leftBrow: SVGGElement | null;
  rightBrow: SVGGElement | null;
  leftUpperLid: SVGGElement | null;
  rightUpperLid: SVGGElement | null;
  leftPupil: SVGGElement | null;
  rightPupil: SVGGElement | null;
  fireBreath: SVGGElement | null;
  halo: SVGGElement | null;
  aura: SVGGElement | null;
  shadow: SVGGElement | null;
  propFront: SVGGElement | null;
  scarf: SVGGElement | null;
  sparkGroup: SVGGElement | null;
  zzzGroup: SVGGElement | null;
}

export interface DragonChoreographyOptions {
  stage: DragonStageNumber;
  isSpeaking: boolean;
  allowMicroBehaviors: boolean;
  isTrumpetProp?: boolean;
}

/**
 * Sélectionne le prochain micro-comportement autonome en garantissant
 * qu'aucune mimique ne se répète deux fois d'affilée.
 */
export function pickNextAutonomousBehavior(
  last: AutonomousBehavior | null,
  rng: () => number = Math.random
): AutonomousBehavior {
  const candidates = DRAGON_AUTONOMOUS_BEHAVIORS.filter((b) => b !== last);
  const clamped = Math.max(0, Math.min(0.999999, rng()));
  const idx = Math.floor(clamped * candidates.length);
  return candidates[idx] ?? DRAGON_AUTONOMOUS_BEHAVIORS[0];
}

function hasUsableRigNodes(refs: DragonRigRefs): boolean {
  return Boolean(refs.body || refs.head || refs.torso);
}

/**
 * Impulsion corporelle joyeuse déclenchée au clic/tap direct sur la mascotte :
 * petite flexion d'anticipation -> bond élastique + battement d'ailes + éclat d'étincelles.
 */
export function playDragonTapReaction(refs: DragonRigRefs): void {
  if (!hasUsableRigNodes(refs)) return;

  const tl = gsap.timeline({ overwrite: "auto" });
  if (refs.body) {
    tl.to(refs.body, {
      y: 7,
      scaleX: 1.07,
      scaleY: 0.91,
      duration: 0.1,
      ease: "power2.out",
    })
      .to(refs.body, {
        y: -22,
        scaleX: 0.94,
        scaleY: 1.08,
        rotation: -3.5,
        duration: 0.2,
        ease: "back.out(2.2)",
      })
      .to(refs.body, {
        y: 3,
        scaleX: 1.04,
        scaleY: 0.96,
        rotation: 1.5,
        duration: 0.14,
        ease: "power2.in",
      })
      .to(refs.body, {
        y: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        duration: 0.26,
        ease: "elastic.out(1, 0.55)",
      });
  }

  if (refs.nearWing && refs.farWing) {
    gsap.fromTo(
      refs.nearWing,
      { rotation: -6 },
      { rotation: -26, duration: 0.16, yoyo: true, repeat: 3, ease: "sine.inOut" }
    );
    gsap.fromTo(
      refs.farWing,
      { rotation: 6 },
      { rotation: 24, duration: 0.16, yoyo: true, repeat: 3, ease: "sine.inOut" }
    );
  }

  if (refs.tail) {
    gsap.to(refs.tail, {
      rotation: 18,
      duration: 0.12,
      yoyo: true,
      repeat: 3,
      ease: "sine.inOut",
    });
  }

  if (refs.sparkGroup) {
    gsap.fromTo(
      refs.sparkGroup,
      { opacity: 0, scale: 0.72, y: 8 },
      {
        opacity: 1,
        scale: 1.12,
        y: -14,
        duration: 0.34,
        ease: "power2.out",
        onComplete: () => {
          if (refs.sparkGroup) {
            gsap.to(refs.sparkGroup, { opacity: 0, y: -26, duration: 0.28, ease: "power1.in" });
          }
        },
      }
    );
  }
}

/**
 * Construit et démarre le graphe d'animation GSAP complet pour une stance donnée.
 * Retourne une fonction de nettoyage idempotente qui arrête tous les timers et revert le contexte GSAP.
 */
export function createDragonRigTimeline(
  refs: DragonRigRefs,
  stance: NormalizedDragonStance,
  options: DragonChoreographyOptions
): () => void {
  const timers: Array<ReturnType<typeof setTimeout>> = [];
  let disposed = false;

  const schedule = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      if (!disposed) fn();
    }, ms);
    timers.push(id);
  };

  if (!hasUsableRigNodes(refs)) {
    return () => {
      disposed = true;
      timers.forEach((t) => clearTimeout(t));
      timers.length = 0;
    };
  }

  const wingScale = STAGE_WING_SCALES[options.stage] ?? 0.88;
  const ctx = gsap.context(() => {
    // 1. Remise au neutre propre des pivots avant d'appliquer la stance
    if (refs.body) gsap.set(refs.body, { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, svgOrigin: "0 116" });
    if (refs.head) gsap.set(refs.head, { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, svgOrigin: "0 0" });
    if (refs.torso) gsap.set(refs.torso, { y: 0, scaleX: 1, scaleY: 1, svgOrigin: "0 14" });
    if (refs.nearWing) gsap.set(refs.nearWing, { rotation: 0, scaleX: wingScale, scaleY: wingScale, svgOrigin: "-36 -26" });
    if (refs.farWing) gsap.set(refs.farWing, { rotation: 0, scaleX: wingScale * 0.95, scaleY: wingScale * 0.95, svgOrigin: "46 -30" });
    if (refs.nearArm) gsap.set(refs.nearArm, { rotation: 0, y: 0, svgOrigin: "0 0" });
    if (refs.farArm) gsap.set(refs.farArm, { rotation: 0, y: 0, svgOrigin: "0 0" });
    if (refs.tail) gsap.set(refs.tail, { rotation: 0, svgOrigin: "-38 56" });
    if (refs.leftBrow) gsap.set(refs.leftBrow, { y: 0, rotation: -2, svgOrigin: "0 0" });
    if (refs.rightBrow) gsap.set(refs.rightBrow, { y: 0, rotation: 3, svgOrigin: "0 0" });
    if (refs.leftUpperLid) gsap.set(refs.leftUpperLid, { y: -46 });
    if (refs.rightUpperLid) gsap.set(refs.rightUpperLid, { y: -42 });
    if (refs.leftPupil) gsap.set(refs.leftPupil, { x: 0, y: 0 });
    if (refs.rightPupil) gsap.set(refs.rightPupil, { x: 0, y: 0 });
    if (refs.scarf) gsap.set(refs.scarf, { rotation: 0, svgOrigin: "4 -30" });
    if (refs.propFront) gsap.set(refs.propFront, { y: 0, rotation: 0, scale: 1 });
    if (refs.sparkGroup) gsap.set(refs.sparkGroup, { opacity: 0, y: 0, scale: 0.8 });
    if (refs.zzzGroup) gsap.set(refs.zzzGroup, { opacity: 0, y: 0 });

    // 2. Auréole Céleste flottante (Stade 5)
    if (refs.halo && options.stage >= 5) {
      gsap.to(refs.halo, {
        y: -7,
        rotation: 2.5,
        duration: 1.9,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }

    // 3. Aura d'arrière-plan subtile
    if (refs.aura) {
      const auraPeak =
        stance === "levelUp" || stance === "streakFire"
          ? 0.85
          : options.stage >= 4
          ? 0.42
          : 0.22;
      gsap.fromTo(
        refs.aura,
        { opacity: auraPeak * 0.55, scale: 0.94 },
        {
          opacity: auraPeak,
          scale: 1.05,
          duration: stance === "levelUp" ? 1.1 : 2.6,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          svgOrigin: "242 274",
        }
      );
    }

    // 4. Respiration organique asynchrone (adaptée au tempo de la stance)
    const breathDur =
      stance === "resting"
        ? 3.6
        : stance === "streakFire" || stance === "celebrate"
        ? 1.5
        : stance === "forging"
        ? 1.7
        : 2.6;

    if (refs.torso) {
      gsap.to(refs.torso, {
        scaleY: stance === "resting" ? 1.04 : 1.028,
        scaleX: stance === "resting" ? 0.985 : 0.99,
        y: stance === "resting" ? 2 : -2.5,
        duration: breathDur / 2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }

    if (refs.nearWing) {
      gsap.to(refs.nearWing, {
        rotation: stance === "resting" ? 4 : -8,
        duration: breathDur / 2,
        delay: 0.16,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }
    if (refs.farWing) {
      gsap.to(refs.farWing, {
        rotation: stance === "resting" ? -4 : 8,
        duration: breathDur / 2,
        delay: 0.18,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }
    if (refs.tail) {
      gsap.to(refs.tail, {
        rotation: stance === "resting" ? 4 : 10,
        duration: breathDur * 0.68,
        delay: 0.28,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }
    if (refs.scarf) {
      gsap.to(refs.scarf, {
        rotation: 3.5,
        duration: breathDur * 0.65,
        delay: 0.22,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }

    // 5. Chorégraphies corps entier par stance
    switch (stance) {
      case "greeting": {
        // Grand accueil vivant dès l'ouverture du Dashboard : petit bond + salut chaleureux du bras droit + clin d'œil de joie
        if (refs.body) {
          const tl = gsap.timeline();
          tl.fromTo(
            refs.body,
            { y: 14, scaleY: 0.9, scaleX: 1.07, rotation: -3 },
            { y: -22, scaleY: 1.07, scaleX: 0.95, rotation: 2.5, duration: 0.28, ease: "back.out(2)" }
          )
            .to(refs.body, { y: 2, scaleY: 0.96, scaleX: 1.03, rotation: -1, duration: 0.16, ease: "power2.in" })
            .to(refs.body, { y: 0, scaleY: 1, scaleX: 1, rotation: 0, duration: 0.35, ease: "elastic.out(1, 0.55)" })
            .to(refs.body, { y: -4, duration: 1.3, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.farArm) {
          gsap.timeline()
            .to(refs.farArm, { rotation: -44, y: -12, duration: 0.22, ease: "back.out(2)" })
            .to(refs.farArm, { rotation: -22, duration: 0.16, yoyo: true, repeat: 5, ease: "sine.inOut" })
            .to(refs.farArm, { rotation: -10, y: -3, duration: 0.4, ease: "power2.out" });
        }
        if (refs.head) {
          gsap.to(refs.head, { rotation: 6, y: -4, duration: 0.45, yoyo: true, repeat: 3, ease: "sine.inOut" });
        }
        if (refs.nearWing && refs.farWing) {
          gsap.to(refs.nearWing, { rotation: -20, duration: 0.24, yoyo: true, repeat: 3, ease: "sine.inOut" });
          gsap.to(refs.farWing, { rotation: 18, duration: 0.24, yoyo: true, repeat: 3, ease: "sine.inOut" });
        }
        if (refs.sparkGroup) {
          gsap.fromTo(
            refs.sparkGroup,
            { opacity: 0, scale: 0.7, y: 10 },
            { opacity: 0.95, scale: 1.08, y: -12, duration: 0.5, yoyo: true, repeat: 1, ease: "power2.out" }
          );
        }
        break;
      }

      case "celebrate": {
        if (options.isTrumpetProp && refs.propFront) {
          // Fanfare trompette : recul fier + souffle rythmé + étoiles
          if (refs.body) {
            gsap.timeline({ repeat: -1, repeatDelay: 0.65 })
              .to(refs.body, { y: 5, rotation: -5, scaleY: 0.95, duration: 0.2, ease: "power2.out" })
              .to(refs.body, { y: -12, rotation: 5, scaleY: 1.06, duration: 0.26, ease: "back.out(2.2)" })
              .to(refs.body, { y: 0, rotation: 0, scaleY: 1, duration: 0.36, ease: "elastic.out(1, 0.55)" });
          }
          gsap.to(refs.propFront, {
            rotation: -11,
            y: -6,
            scale: 1.08,
            duration: 0.28,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
          });
          if (refs.sparkGroup) {
            gsap.fromTo(
              refs.sparkGroup,
              { opacity: 0, scale: 0.65, x: 0, y: 0 },
              { opacity: 1, scale: 1.15, x: 18, y: -16, duration: 0.65, repeat: -1, repeatDelay: 0.35, ease: "power2.out" }
            );
          }
        } else {
          // Bond de victoire Duolingo : flexion -> saut aérien + battements d'ailes + bras levés
          if (refs.body) {
            gsap.timeline({ repeat: -1, repeatDelay: 0.75 })
              .to(refs.body, { y: 9, scaleX: 1.09, scaleY: 0.89, duration: 0.14, ease: "power2.out" })
              .to(refs.body, { y: -32, scaleX: 0.92, scaleY: 1.1, rotation: -3, duration: 0.26, ease: "power2.out" })
              .to(refs.body, { y: 4, scaleX: 1.05, scaleY: 0.94, rotation: 2, duration: 0.2, ease: "power2.in" })
              .to(refs.body, { y: 0, scaleX: 1, scaleY: 1, rotation: 0, duration: 0.34, ease: "elastic.out(1, 0.5)" });
          }
          if (refs.shadow) {
            gsap.timeline({ repeat: -1, repeatDelay: 0.75 })
              .to(refs.shadow, { scaleX: 1.12, opacity: 0.28, duration: 0.14, svgOrigin: "242 438" })
              .to(refs.shadow, { scaleX: 0.68, opacity: 0.11, duration: 0.26, svgOrigin: "242 438" })
              .to(refs.shadow, { scaleX: 1.04, opacity: 0.24, duration: 0.2, svgOrigin: "242 438" })
              .to(refs.shadow, { scaleX: 1, opacity: 0.22, duration: 0.34, svgOrigin: "242 438" });
          }
          if (refs.nearArm && refs.farArm) {
            gsap.to(refs.nearArm, { rotation: -34, y: -8, duration: 0.28, repeat: -1, yoyo: true, ease: "sine.inOut" });
            gsap.to(refs.farArm, { rotation: -36, y: -10, duration: 0.28, repeat: -1, yoyo: true, ease: "sine.inOut" });
          }
          if (refs.nearWing && refs.farWing) {
            gsap.to(refs.nearWing, { rotation: -26, duration: 0.2, repeat: -1, yoyo: true, ease: "sine.inOut" });
            gsap.to(refs.farWing, { rotation: 26, duration: 0.2, repeat: -1, yoyo: true, ease: "sine.inOut" });
          }
        }
        break;
      }

      case "levelUp": {
        // Métamorphose RPG en 3 temps : concentration -> lévitation héroïque -> déploiement triomphant
        if (refs.body) {
          const tl = gsap.timeline();
          tl.to(refs.body, { y: 12, scaleX: 1.12, scaleY: 0.86, duration: 0.26, ease: "power2.in" })
            .to(refs.body, { y: -34, scaleX: 0.94, scaleY: 1.09, duration: 0.42, ease: "back.out(1.8)" })
            .to(refs.body, { y: -16, scaleX: 1.03, scaleY: 1.03, duration: 0.28, ease: "power2.out" })
            .to(refs.body, { y: -26, duration: 1.35, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.shadow) {
          gsap.timeline()
            .to(refs.shadow, { scaleX: 1.15, opacity: 0.3, duration: 0.26, svgOrigin: "242 438" })
            .to(refs.shadow, { scaleX: 0.62, opacity: 0.1, duration: 0.42, svgOrigin: "242 438" })
            .to(refs.shadow, { scaleX: 0.74, opacity: 0.14, duration: 1.35, repeat: -1, yoyo: true, ease: "sine.inOut", svgOrigin: "242 438" });
        }
        if (refs.nearWing && refs.farWing) {
          gsap.to(refs.nearWing, { rotation: -30, scaleX: wingScale * 1.08, scaleY: wingScale * 1.08, duration: 0.45, repeat: -1, yoyo: true, ease: "sine.inOut" });
          gsap.to(refs.farWing, { rotation: 30, scaleX: wingScale * 1.04, scaleY: wingScale * 1.04, duration: 0.45, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.nearArm && refs.farArm) {
          gsap.to(refs.nearArm, { rotation: -28, y: -7, duration: 0.55, ease: "back.out(1.6)" });
          gsap.to(refs.farArm, { rotation: -32, y: -9, duration: 0.55, ease: "back.out(1.6)" });
        }
        if (refs.sparkGroup) {
          gsap.fromTo(
            refs.sparkGroup,
            { opacity: 0.2, scale: 0.8, rotation: -8 },
            { opacity: 1, scale: 1.18, rotation: 8, duration: 0.8, repeat: -1, yoyo: true, ease: "sine.inOut" }
          );
        }
        break;
      }

      case "streakFire": {
        // Posture héroïque enflammée : torse bombé, ailes déployées, flamme vive pulsée
        if (refs.body) {
          gsap.to(refs.body, { y: -7, rotation: -2.5, scaleY: 1.03, duration: 0.45, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.head) {
          gsap.to(refs.head, { rotation: -5, x: 4, duration: 0.45, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.nearWing && refs.farWing) {
          gsap.to(refs.nearWing, { rotation: -24, duration: 0.32, repeat: -1, yoyo: true, ease: "sine.inOut" });
          gsap.to(refs.farWing, { rotation: 24, duration: 0.32, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.fireBreath) {
          gsap.fromTo(
            refs.fireBreath,
            { opacity: 0.92, scaleX: 0.86, scaleY: 0.88, svgOrigin: "80 36" },
            { opacity: 1, scaleX: 1.14, scaleY: 1.08, duration: 0.22, repeat: -1, yoyo: true, ease: "sine.inOut", svgOrigin: "80 36" }
          );
        }
        if (refs.leftBrow && refs.rightBrow) {
          gsap.set(refs.leftBrow, { rotation: 10, y: 4 });
          gsap.set(refs.rightBrow, { rotation: -10, y: 4 });
        }
        break;
      }

      case "wrongWince": {
        // Réaction empathique douce : léger affaissement compatissant + hochement rassurant (zéro culpabilisation)
        if (refs.body) {
          gsap.timeline()
            .to(refs.body, { y: 7, scaleY: 0.94, scaleX: 1.04, rotation: -4, duration: 0.22, ease: "power2.out" })
            .to(refs.body, { y: 3, scaleY: 0.98, scaleX: 1.01, rotation: -1.5, duration: 0.55, ease: "sine.out" });
        }
        if (refs.head) {
          gsap.timeline()
            .to(refs.head, { rotation: -9, y: 4, duration: 0.24, ease: "power2.out" })
            .to(refs.head, { rotation: 3, y: 1, duration: 0.35, ease: "sine.inOut" })
            .to(refs.head, { rotation: -3, y: 2, duration: 0.4, ease: "sine.inOut" });
        }
        if (refs.nearWing && refs.farWing) {
          gsap.to(refs.nearWing, { rotation: 14, duration: 0.4, ease: "power2.out" });
          gsap.to(refs.farWing, { rotation: -12, duration: 0.4, ease: "power2.out" });
        }
        if (refs.leftBrow && refs.rightBrow) {
          gsap.set(refs.leftBrow, { rotation: -12, y: -3 });
          gsap.set(refs.rightBrow, { rotation: 12, y: -3 });
        }
        break;
      }

      case "skeptical": {
        // Sourcil haussé malicieux + tête penchée + tapotement rythmique de la queue
        if (refs.head) {
          gsap.to(refs.head, { rotation: -10, x: -3, duration: 0.4, ease: "back.out(1.6)" });
        }
        if (refs.leftBrow && refs.rightBrow) {
          gsap.to(refs.leftBrow, { y: -7, rotation: -10, duration: 0.3, ease: "back.out(2)" });
          gsap.to(refs.rightBrow, { y: 4, rotation: -6, duration: 0.3, ease: "power2.out" });
        }
        if (refs.tail) {
          gsap.to(refs.tail, { rotation: 16, duration: 0.38, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        break;
      }

      case "focus": {
        // Concentration chirurgicale : léger penchant en avant, regard fixe et posé
        if (refs.body) {
          gsap.to(refs.body, { rotation: 3, y: 2, duration: 0.4, ease: "power2.out" });
        }
        if (refs.head) {
          gsap.to(refs.head, { rotation: 3.5, x: 4, duration: 0.4, ease: "power2.out" });
        }
        if (refs.leftBrow && refs.rightBrow) {
          gsap.set(refs.leftBrow, { rotation: 7, y: 3 });
          gsap.set(refs.rightBrow, { rotation: -7, y: 3 });
        }
        break;
      }

      case "forging": {
        // Forge IA active : cadence énergique de travail + étincelles
        if (refs.body) {
          gsap.to(refs.body, { y: -6, scaleY: 1.03, duration: 0.42, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.nearArm && refs.farArm) {
          gsap.to(refs.nearArm, { rotation: -16, duration: 0.36, repeat: -1, yoyo: true, ease: "sine.inOut" });
          gsap.to(refs.farArm, { rotation: 14, duration: 0.36, delay: 0.18, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.sparkGroup) {
          gsap.fromTo(
            refs.sparkGroup,
            { opacity: 0.15, y: 8, scale: 0.78 },
            { opacity: 0.9, y: -14, scale: 1.06, duration: 0.85, repeat: -1, ease: "power1.out" }
          );
        }
        break;
      }

      case "proudCoach": {
        // Approbation confiante : hochement posé + petit applaudissement rythmé
        if (refs.head) {
          gsap.to(refs.head, { rotation: 4.5, y: 3, duration: 0.55, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.nearArm) {
          gsap.to(refs.nearArm, { rotation: -18, duration: 0.55, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        break;
      }

      case "resting": {
        // Silence clinique : paupières apaisées mi-closes, respiration lente, petits Zzz flottants
        if (refs.leftUpperLid) gsap.set(refs.leftUpperLid, { y: -14 });
        if (refs.rightUpperLid) gsap.set(refs.rightUpperLid, { y: -12 });
        if (refs.head) {
          gsap.to(refs.head, { rotation: -4, y: 4, duration: 1.8, repeat: -1, yoyo: true, ease: "sine.inOut" });
        }
        if (refs.zzzGroup) {
          gsap.fromTo(
            refs.zzzGroup,
            { opacity: 0, y: 6, x: 0, scale: 0.82 },
            { opacity: 0.9, y: -18, x: 10, scale: 1.06, duration: 2.4, repeat: -1, ease: "sine.inOut" }
          );
        }
        break;
      }

      case "idle":
      default: {
        // Vie calme organique : léger balancement de tête asynchrone
        if (refs.head) {
          gsap.to(refs.head, {
            rotation: 2.2,
            y: -2,
            duration: 2.1,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
          });
        }
        break;
      }
    }

    // 6. Clignements naturels randomisés (sauf yeux fermés/joyeux ou mode resting)
    const happyEyeStance = stance === "celebrate" || stance === "levelUp";
    if (!happyEyeStance && stance !== "resting" && refs.leftUpperLid && refs.rightUpperLid) {
      const triggerBlink = () => {
        if (disposed || !refs.leftUpperLid || !refs.rightUpperLid) return;
        const doubleBlink = Math.random() < 0.24;
        const blinkTl = gsap.timeline();
        blinkTl
          .to([refs.leftUpperLid, refs.rightUpperLid], { y: 0, duration: 0.065, ease: "power2.in" })
          .to(refs.leftUpperLid, { y: -46, duration: 0.085, ease: "power2.out" })
          .to(refs.rightUpperLid, { y: -42, duration: 0.085, ease: "power2.out" }, "<");

        if (doubleBlink) {
          blinkTl
            .to([refs.leftUpperLid, refs.rightUpperLid], { y: 0, duration: 0.06, delay: 0.08, ease: "power2.in" })
            .to(refs.leftUpperLid, { y: -46, duration: 0.08, ease: "power2.out" })
            .to(refs.rightUpperLid, { y: -42, duration: 0.08, ease: "power2.out" }, "<");
        }
        schedule(triggerBlink, 2400 + Math.random() * 3100);
      };
      schedule(triggerBlink, 1200 + Math.random() * 1800);
    }

    // 7. Planificateur de 6 micro-comportements autonomes vivants (uniquement si autorisé + stance calme)
    const supportsAutonomousLife =
      options.allowMicroBehaviors &&
      (stance === "idle" || stance === "proudCoach" || stance === "greeting");

    if (supportsAutonomousLife) {
      let lastBehavior: AutonomousBehavior | null = null;

      const runNextMicroBehavior = () => {
        if (disposed) return;
        const behavior = pickNextAutonomousBehavior(lastBehavior);
        lastBehavior = behavior;

        switch (behavior) {
          case "curiousTilt":
            if (refs.head) {
              gsap.timeline()
                .to(refs.head, { rotation: -12, y: -3, duration: 0.34, ease: "back.out(1.7)" })
                .to(refs.head, { rotation: 0, y: 0, duration: 0.45, delay: 0.85, ease: "sine.inOut" });
            }
            if (refs.leftBrow) {
              gsap.timeline()
                .to(refs.leftBrow, { y: -6, duration: 0.25, ease: "power2.out" })
                .to(refs.leftBrow, { y: 0, duration: 0.35, delay: 0.9, ease: "sine.inOut" });
            }
            break;

          case "wingStretch":
            if (refs.nearWing && refs.farWing) {
              gsap.timeline()
                .to(refs.nearWing, { rotation: -28, scaleX: wingScale * 1.07, duration: 0.36, ease: "back.out(1.4)" })
                .to(refs.farWing, { rotation: 26, scaleX: wingScale * 1.02, duration: 0.36, ease: "back.out(1.4)" }, "<")
                .to(refs.nearWing, { rotation: 0, scaleX: wingScale, duration: 0.48, delay: 0.32, ease: "sine.inOut" })
                .to(refs.farWing, { rotation: 0, scaleX: wingScale * 0.95, duration: 0.48, ease: "sine.inOut" }, "<");
            }
            if (refs.torso) {
              gsap.to(refs.torso, { scaleY: 1.06, y: -4, duration: 0.36, yoyo: true, repeat: 1, ease: "sine.inOut" });
            }
            break;

          case "playfulHop":
            if (refs.body) {
              gsap.timeline()
                .to(refs.body, { y: 6, scaleY: 0.92, scaleX: 1.06, duration: 0.12, ease: "power2.out" })
                .to(refs.body, { y: -16, scaleY: 1.06, scaleX: 0.95, duration: 0.2, ease: "power2.out" })
                .to(refs.body, { y: 0, scaleY: 1, scaleX: 1, duration: 0.32, ease: "elastic.out(1, 0.55)" });
            }
            break;

          case "emberSneeze":
            if (refs.head) {
              gsap.timeline()
                .to(refs.head, { rotation: -10, y: -6, duration: 0.26, ease: "power2.out" })
                .to(refs.head, { rotation: 11, y: 5, duration: 0.12, ease: "power3.in" })
                .to(refs.head, { rotation: 0, y: 0, duration: 0.4, ease: "elastic.out(1, 0.6)" });
            }
            if (refs.sparkGroup) {
              gsap.fromTo(
                refs.sparkGroup,
                { opacity: 0, scale: 0.65, x: 4, y: 6 },
                {
                  opacity: 1,
                  scale: 1.08,
                  x: 18,
                  y: -14,
                  duration: 0.38,
                  delay: 0.28,
                  ease: "power2.out",
                  onComplete: () => {
                    if (refs.sparkGroup) {
                      gsap.to(refs.sparkGroup, { opacity: 0, y: -26, duration: 0.3, ease: "power1.in" });
                    }
                  },
                }
              );
            }
            break;

          case "glanceAndDoubleBlink":
            if (refs.leftPupil && refs.rightPupil) {
              const dir = Math.random() < 0.5 ? -5 : 5;
              gsap.timeline()
                .to([refs.leftPupil, refs.rightPupil], { x: dir, y: -2, duration: 0.22, ease: "power2.out" })
                .to([refs.leftPupil, refs.rightPupil], { x: 0, y: 0, duration: 0.28, delay: 0.7, ease: "sine.inOut" });
            }
            break;

          case "happyTailWag":
            if (refs.tail) {
              gsap.to(refs.tail, { rotation: 22, duration: 0.13, yoyo: true, repeat: 5, ease: "sine.inOut" });
            }
            if (refs.body) {
              gsap.to(refs.body, { rotation: 2.4, duration: 0.16, yoyo: true, repeat: 3, ease: "sine.inOut" });
            }
            break;
        }

        schedule(runNextMicroBehavior, 3800 + Math.random() * 4400);
      };

      schedule(runNextMicroBehavior, 2600 + Math.random() * 2000);
    }
  });

  return () => {
    disposed = true;
    timers.forEach((t) => clearTimeout(t));
    timers.length = 0;
    ctx.revert();
  };
}
