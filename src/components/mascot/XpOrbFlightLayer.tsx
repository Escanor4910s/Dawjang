// src/components/mascot/XpOrbFlightLayer.tsx
// Couche portail GPU d'orbes XP volants : dès qu'un gain d'XP est validé dans le Studio,
// 3 à 6 orbes lumineuses émeraude/or s'élancent vers [data-dragon-xp-target="true"]
// et déclenchent une pulsation d'absorption sur le médaillon Dragon.

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

export const XP_ORB_LANDED_EVENT = "dawjang-xp-orb-landed";

export interface XpOrbFlightInput {
  amount: number;
  originX?: number;
  originY?: number;
  tone?: "emerald" | "gold";
}

export interface XpOrbFlightPayload extends XpOrbFlightInput {
  id: string;
  orbCount: number;
  timestamp: number;
}

type XpOrbListener = (payload: XpOrbFlightPayload) => void;
const listeners = new Set<XpOrbListener>();
let flightSeq = 0;

export function resolveXpOrbCount(amount: number): number {
  const safe = Math.max(1, Math.round(amount || 1));
  if (safe >= 60) return 6;
  if (safe >= 30) return 5;
  if (safe >= 15) return 4;
  return 3;
}

export function subscribeXpOrbFlight(listener: XpOrbListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitXpOrbFlight(input: XpOrbFlightInput): XpOrbFlightPayload | null {
  if (!input || input.amount <= 0) return null;
  flightSeq += 1;
  const payload: XpOrbFlightPayload = {
    ...input,
    id: `xp-orb-${Date.now()}-${flightSeq}`,
    orbCount: resolveXpOrbCount(input.amount),
    tone: input.tone ?? (input.amount >= 40 ? "gold" : "emerald"),
    timestamp: Date.now(),
  };

  listeners.forEach((fn) => {
    try {
      fn(payload);
    } catch {
      // Ignore les erreurs d'un abonné isolé
    }
  });

  return payload;
}

interface ActiveOrb {
  key: string;
  startX: number;
  startY: number;
  midX: number;
  midY: number;
  endX: number;
  endY: number;
  delay: number;
  tone: "emerald" | "gold";
}

export function findXpTargetCenter(): { x: number; y: number } {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return { x: 60, y: 80 };
  }
  const heroCandidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[data-dragon-xp-target="true"][data-dragon-xp-priority="hero"]'
    )
  );
  const fallbackCandidates = Array.from(
    document.querySelectorAll<HTMLElement>('[data-dragon-xp-target="true"]')
  );
  const ordered = [...heroCandidates, ...fallbackCandidates];
  for (const el of ordered) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }
  return { x: 48, y: window.innerHeight - 56 };
}

export const XpOrbFlightLayer: React.FC = () => {
  const reducedMotion = Boolean(useReducedMotion());
  const [orbs, setOrbs] = useState<ActiveOrb[]>([]);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    if (reducedMotion) return;

    const unsub = subscribeXpOrbFlight((payload) => {
      if (typeof window === "undefined") return;
      const target = findXpTargetCenter();
      const baseX = payload.originX ?? window.innerWidth * 0.5;
      const baseY = payload.originY ?? window.innerHeight * 0.62;

      const batch: ActiveOrb[] = Array.from({ length: payload.orbCount }, (_, idx) => {
        const spreadX = (idx - (payload.orbCount - 1) / 2) * 26;
        const spreadY = ((idx % 2 === 0 ? -1 : 1) * 18) - 10;
        const startX = baseX + spreadX;
        const startY = baseY + spreadY;
        const midX = (startX + target.x) / 2 + (idx % 2 === 0 ? -42 : 42);
        const midY = Math.min(startY, target.y) - 68 - idx * 8;
        return {
          key: `${payload.id}-${idx}`,
          startX,
          startY,
          midX,
          midY,
          endX: target.x,
          endY: target.y,
          delay: idx * 0.055,
          tone: payload.tone ?? "emerald",
        };
      });

      setOrbs((prev) => [...prev.slice(-18), ...batch]);

      // Chaque orbe déclenche SON impact : la jauge secoue et se remplit orbe par orbe,
      // la dernière annonce le total gagné. 0.68 s de vol * 0.88 = instant d'arrivée.
      batch.forEach((orb, idx) => {
        const isLast = idx === batch.length - 1;
        const landTimer = setTimeout(() => {
          timersRef.current.delete(landTimer);
          window.dispatchEvent(
            new CustomEvent(XP_ORB_LANDED_EVENT, {
              detail: { amount: payload.amount, last: isLast, index: idx, count: batch.length },
            })
          );
        }, Math.round((orb.delay + 0.6) * 1000));
        timersRef.current.add(landTimer);
      });

      const cleanupTimer = setTimeout(() => {
        timersRef.current.delete(cleanupTimer);
        const ids = new Set(batch.map((b) => b.key));
        setOrbs((prev) => prev.filter((item) => !ids.has(item.key)));
      }, 1050);
      timersRef.current.add(cleanupTimer);
    });

    const timers = timersRef.current;
    return () => {
      unsub();
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, [reducedMotion]);

  if (reducedMotion || typeof document === "undefined" || orbs.length === 0) {
    return null;
  }

  return createPortal(
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[72] overflow-hidden"
    >
      <AnimatePresence>
        {orbs.map((orb) => (
          <motion.span
            key={orb.key}
            initial={{
              opacity: 0,
              scale: 0.85,
              transform: `translate3d(${orb.startX}px, ${orb.startY}px, 0) scale(0.85)`,
            }}
            animate={{
              opacity: [0, 1, 1, 0],
              transform: [
                `translate3d(${orb.startX}px, ${orb.startY}px, 0) scale(0.85)`,
                `translate3d(${orb.midX}px, ${orb.midY}px, 0) scale(1.18)`,
                `translate3d(${orb.endX}px, ${orb.endY}px, 0) scale(0.75)`,
                `translate3d(${orb.endX}px, ${orb.endY}px, 0) scale(0.45)`,
              ],
            }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 0.68,
              delay: orb.delay,
              times: [0, 0.42, 0.88, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="fixed left-0 top-0 -ml-2 -mt-2 h-4 w-4 rounded-full"
            style={{
              background:
                orb.tone === "gold"
                  ? "radial-gradient(circle at 35% 35%, #FFF7D6 0%, #F5BD41 55%, #D97706 100%)"
                  : "radial-gradient(circle at 35% 35%, #D1FAE5 0%, #28BE80 58%, #047857 100%)",
              boxShadow:
                orb.tone === "gold"
                  ? "0 0 14px rgba(245, 189, 65, 0.78)"
                  : "0 0 14px rgba(40, 190, 128, 0.78)",
            }}
          />
        ))}
      </AnimatePresence>
    </div>,
    document.body
  );
};

export default XpOrbFlightLayer;
