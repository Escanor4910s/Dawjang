// src/components/mascot/CelebrationHalo.tsx
// Halo coloré de célébration : remplace les cartes/toasts. Une lumière teintée qui respire derrière le
// dragon, deux ondes qui s'étendent, des rayons lents et des étincelles qui montent. Aucune boîte.

import React, { useMemo } from "react";
import { motion } from "framer-motion";

export type HaloTone = "emerald" | "gold" | "duel" | "royal";

const TONES: Record<HaloTone, { core: string; accent: string }> = {
  emerald: { core: "40,190,128", accent: "245,189,65" },
  gold: { core: "245,189,65", accent: "227,107,66" },
  duel: { core: "227,107,66", accent: "245,189,65" },
  royal: { core: "139,92,246", accent: "245,189,65" },
};

export function haloRgb(tone: HaloTone): string {
  return TONES[tone].core;
}

interface Props {
  tone: HaloTone;
  /** "screen" : couvre tout le parent ; "spot" : bulle de 460px centrée sur le parent */
  variant?: "screen" | "spot";
  reducedMotion?: boolean;
}

const SPARK_COUNT = 14;

export const CelebrationHalo: React.FC<Props> = ({ tone, variant = "screen", reducedMotion = false }) => {
  const { core, accent } = TONES[tone];
  // Positions stables (pas de Math.random au rendu : le halo ne doit pas sauter à chaque re-render)
  const sparks = useMemo(
    () =>
      Array.from({ length: SPARK_COUNT }, (_, i) => ({
        left: 8 + ((i * 53) % 84),
        delay: (i % 7) * 0.22,
        dur: 2.4 + (i % 5) * 0.45,
        size: 3 + (i % 3) * 2,
        gold: i % 2 === 0,
      })),
    []
  );

  const box =
    variant === "screen"
      ? "pointer-events-none absolute inset-0 overflow-hidden"
      : "pointer-events-none absolute left-1/2 top-1/2 h-[460px] w-[460px] -translate-x-1/2 -translate-y-1/2";

  return (
    <div aria-hidden="true" className={box}>
      {/* Lueur principale qui respire */}
      <motion.div
        initial={{ opacity: 0, scale: 0.6 }}
        animate={reducedMotion ? { opacity: 1, scale: 1 } : { opacity: [0.75, 1, 0.75], scale: [0.96, 1.06, 0.96] }}
        transition={reducedMotion ? { duration: 0.2 } : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% ${variant === "screen" ? "42%" : "50%"}, rgba(${core},0.55) 0%, rgba(${core},0.26) 28%, rgba(${accent},0.12) 48%, transparent 70%)`,
        }}
      />

      {!reducedMotion && (
        <>
          {/* Rayons lents */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5, rotate: 360 }}
            transition={{ opacity: { duration: 0.6 }, rotate: { duration: 38, repeat: Infinity, ease: "linear" } }}
            className="absolute left-1/2 top-1/2 h-[140%] w-[140%] -translate-x-1/2 -translate-y-1/2"
            style={{
              background: `repeating-conic-gradient(from 0deg, rgba(${core},0.22) 0deg 9deg, transparent 9deg 30deg)`,
              maskImage: "radial-gradient(circle, #000 0%, rgba(0,0,0,0.5) 35%, transparent 62%)",
              WebkitMaskImage: "radial-gradient(circle, #000 0%, rgba(0,0,0,0.5) 35%, transparent 62%)",
            }}
          />

          {/* Deux ondes de choc successives */}
          {[0, 0.45].map((d) => (
            <motion.div
              key={d}
              initial={{ opacity: 0.8, scale: 0.3 }}
              animate={{ opacity: 0, scale: 1.5 }}
              transition={{ duration: 1.5, delay: d, ease: [0.22, 1, 0.36, 1] }}
              className="absolute left-1/2 top-1/2 h-[46%] w-[46%] -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ border: `3px solid rgba(${accent},0.85)`, boxShadow: `0 0 40px rgba(${core},0.6)` }}
            />
          ))}

          {/* Étincelles qui montent */}
          {sparks.map((s, i) => (
            <motion.span
              key={i}
              initial={{ y: "70%", opacity: 0 }}
              animate={{ y: "-10%", opacity: [0, 1, 0] }}
              transition={{ duration: s.dur, delay: s.delay, repeat: Infinity, ease: "easeOut" }}
              className="absolute rounded-full"
              style={{
                left: `${s.left}%`,
                top: "30%",
                width: s.size,
                height: s.size,
                background: s.gold ? `rgb(${accent})` : `rgb(${core})`,
                boxShadow: `0 0 10px rgba(${s.gold ? accent : core},0.9)`,
              }}
            />
          ))}
        </>
      )}
    </div>
  );
};

export default CelebrationHalo;
