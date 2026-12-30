// src/gamification/ui/GamificationRootStage.tsx
// Point de montage racine unique de toutes les surfaces de gamification :
// - GamificationToaster (Sonner v2 bas-centre)
// - XpOrbFlightLayer (orbes GPU vers le médaillon)
// - CelebrationStage (Dialog accessible + Stepper de lots Tier 3)
// - Déblocage Web Audio au premier geste + pont rétrocompatible des verdicts Duel/Examen

import React, { useEffect, useState } from "react";
import {
  enqueueTier3Celebration,
  subscribeCelebrationBatches,
} from "@/gamification/orchestrator/feedbackOrchestrator";
import { fireStudioConfetti } from "@/gamification/orchestrator/confettiWorker";
import {
  GamificationToaster,
  showGamificationVerdictToast,
} from "@/components/gamification/GamificationToastSystem";
import { CelebrationStage } from "@/components/gamification/CelebrationStage";
import { XpOrbFlightLayer } from "@/components/mascot/XpOrbFlightLayer";
import {
  DRAGON_SOUND_CHANGED_EVENT,
  isDragonSoundEnabled,
  playDragonSound,
  setDragonSoundEnabled,
  unlockDragonAudio,
} from "@/lib/dragonAudio";
import {
  subscribeDragonEvents,
  type DragonAnnouncementEvent,
} from "@/lib/dragonEventBus";

export const GamificationRootStage: React.FC = () => {
  const [batch, setBatch] = useState<DragonAnnouncementEvent[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(isDragonSoundEnabled);

  useEffect(() => {
    const unlockOnce = () => {
      unlockDragonAudio();
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
    };
    window.addEventListener("pointerdown", unlockOnce, { passive: true });
    window.addEventListener("keydown", unlockOnce, { passive: true });

    const syncSound = () => setSoundEnabled(isDragonSoundEnabled());
    window.addEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);

    const unsubBatches = subscribeCelebrationBatches((incoming) => {
      setBatch((prev) => (prev.length > 0 ? [...prev, ...incoming] : incoming));
    });

    // Pont propre pour les appels directs historiques (emitExamJuryVerdict, emitDuelArenaVerdict, démos)
    const unsubLegacy = subscribeDragonEvents((evt) => {
      if (evt.tier === 3) {
        enqueueTier3Celebration(evt);
      } else {
        playDragonSound(evt.soundCue, { comboStep: evt.comboCount });
        if (evt.kind === "combo" && (evt.comboCount || 0) >= 5) {
          fireStudioConfetti([
            {
              delayMs: 0,
              options: {
                particleCount: (evt.comboCount || 0) >= 8 ? 42 : 26,
                angle: 90,
                spread: 58,
                startVelocity: 50,
                origin: { x: 0.5, y: 0.88 },
                colors: ["#28BE80", "#F5BD41", "#E36B42"],
              },
            },
          ]);
        }
        showGamificationVerdictToast(evt);
      }
    });

    return () => {
      unsubBatches();
      unsubLegacy();
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
      window.removeEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);
    };
  }, []);

  return (
    <>
      <GamificationToaster />
      <XpOrbFlightLayer />
      <CelebrationStage
        batch={batch}
        soundEnabled={soundEnabled}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          setDragonSoundEnabled(next);
          if (next) playDragonSound("tap", { force: true });
        }}
        onComplete={() => setBatch([])}
      />
    </>
  );
};

export default GamificationRootStage;
