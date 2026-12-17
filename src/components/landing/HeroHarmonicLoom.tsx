import React, { useEffect, useRef } from "react";

interface HeroHarmonicLoomProps {
  heroRef: React.RefObject<HTMLElement | null>;
}

interface RibbonSpec {
  yRatio: number;
  amp: number;
  freq: number;
  speed: number;
  width: number;
  hue: "emerald" | "vermilion" | "amber" | "ink";
  alpha: number;
  pulseCount: number;
  pulseOffset: number;
}

const RIBBONS: RibbonSpec[] = [
  { yRatio: 0.24, amp: 58, freq: 1.15, speed: 0.42, width: 1.4, hue: "emerald", alpha: 0.26, pulseCount: 2, pulseOffset: 0.1 },
  { yRatio: 0.34, amp: 74, freq: 0.95, speed: -0.35, width: 2.1, hue: "vermilion", alpha: 0.24, pulseCount: 2, pulseOffset: 0.45 },
  { yRatio: 0.46, amp: 52, freq: 1.32, speed: 0.48, width: 1.2, hue: "ink", alpha: 0.15, pulseCount: 1, pulseOffset: 0.72 },
  { yRatio: 0.56, amp: 82, freq: 0.88, speed: 0.31, width: 2.3, hue: "emerald", alpha: 0.3, pulseCount: 3, pulseOffset: 0.22 },
  { yRatio: 0.66, amp: 64, freq: 1.18, speed: -0.44, width: 1.5, hue: "amber", alpha: 0.28, pulseCount: 2, pulseOffset: 0.6 },
  { yRatio: 0.76, amp: 48, freq: 1.42, speed: 0.38, width: 1.15, hue: "ink", alpha: 0.16, pulseCount: 1, pulseOffset: 0.35 },
  { yRatio: 0.84, amp: 68, freq: 1.04, speed: -0.29, width: 1.8, hue: "vermilion", alpha: 0.22, pulseCount: 2, pulseOffset: 0.85 },
];

/**
 * Original "Harmonic Knowledge Loom" Hero Backdrop.
 * Zero polygon dots, zero ObsMed birds/hills: draws an intentional architectural
 * sheaf of 7 harmonic Bézier wave ribbons with luminous travelling knowledge
 * capsules and silky elastic pointer wave-bending.
 */
export const HeroHarmonicLoom: React.FC<HeroHarmonicLoomProps> = ({
  heroRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const hero = heroRef.current;
    const canvas = canvasRef.current;
    if (!hero || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let visible = true;
    let rafId = 0;
    let lastNow = performance.now();
    let time = 1.6;

    const pointer = {
      x: -999,
      y: -999,
      smoothX: -999,
      smoothY: -999,
      active: false,
      strength: 0,
    };

    const evaluateY = (
      r: RibbonSpec,
      x: number,
      t: number,
      w: number,
      h: number
    ) => {
      const nx = x / Math.max(1, w);
      // Intentional architectural pinch-and-swell envelope (wider on wings, calm around center text)
      const centerCalm = 0.52 + 0.48 * Math.pow(Math.abs(nx - 0.5) * 2, 1.35);
      const base = h * r.yRatio;
      const sCurve = Math.sin((nx - 0.5) * Math.PI * r.freq + t * r.speed) * r.amp * centerCalm;
      const overtone =
        Math.cos(nx * Math.PI * 2.4 - t * r.speed * 1.35) * (r.amp * 0.28) * centerCalm;

      let bend = 0;
      if (pointer.strength > 0.01) {
        const dx = x - pointer.smoothX;
        const dy = base + sCurve - pointer.smoothY;
        const dist2 = dx * dx + dy * dy;
        const falloff = Math.exp(-dist2 / 34000);
        bend =
          falloff *
          pointer.strength *
          38 *
          Math.sin(dx * 0.018 - t * 2.2);
      }

      return base + sCurve + overtone + bend;
    };

    const draw = (dt: number) => {
      if (width < 60 || height < 60) return;
      if (!reducedMotion) {
        time += dt;
      }

      const targetStrength = pointer.active ? 1 : 0;
      pointer.strength += (targetStrength - pointer.strength) * Math.min(1, dt * 5);
      if (pointer.active) {
        if (pointer.smoothX < -500) {
          pointer.smoothX = pointer.x;
          pointer.smoothY = pointer.y;
        } else {
          pointer.smoothX += (pointer.x - pointer.smoothX) * 0.16;
          pointer.smoothY += (pointer.y - pointer.smoothY) * 0.16;
        }
      }

      const isDark = document.documentElement.classList.contains("dark");
      const palette: Record<RibbonSpec["hue"], string> = isDark
        ? {
            emerald: "52, 184, 137",
            vermilion: "235, 128, 96",
            amber: "232, 178, 84",
            ink: "228, 234, 230",
          }
        : {
            emerald: "20, 83, 62",
            vermilion: "184, 67, 34",
            amber: "197, 134, 36",
            ink: "24, 30, 28",
          };

      ctx.clearRect(0, 0, width, height);

      // Draw subtle architectural vertical stave hairlines on outer thirds
      const guides = [0.12, 0.24, 0.76, 0.88];
      ctx.lineWidth = 1;
      for (const gx of guides) {
        const xPos = Math.round(width * gx) + 0.5;
        const grad = ctx.createLinearGradient(0, height * 0.12, 0, height * 0.88);
        const guideRgb = palette.ink;
        grad.addColorStop(0, `rgba(${guideRgb}, 0)`);
        grad.addColorStop(0.5, `rgba(${guideRgb}, ${isDark ? 0.07 : 0.055})`);
        grad.addColorStop(1, `rgba(${guideRgb}, 0)`);
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(xPos, height * 0.12);
        ctx.lineTo(xPos, height * 0.88);
        ctx.stroke();
      }

      const stepX = width < 640 ? 14 : 18;

      for (let idx = 0; idx < RIBBONS.length; idx++) {
        const r = RIBBONS[idx];
        const rgb = palette[r.hue];

        // Edge-faded stroke gradient for clean architectural framing
        const strokeGrad = ctx.createLinearGradient(0, 0, width, 0);
        strokeGrad.addColorStop(0, `rgba(${rgb}, 0.03)`);
        strokeGrad.addColorStop(0.16, `rgba(${rgb}, ${r.alpha})`);
        strokeGrad.addColorStop(0.5, `rgba(${rgb}, ${(r.alpha * 0.48).toFixed(3)})`);
        strokeGrad.addColorStop(0.84, `rgba(${rgb}, ${r.alpha})`);
        strokeGrad.addColorStop(1, `rgba(${rgb}, 0.03)`);

        ctx.strokeStyle = strokeGrad;
        ctx.lineWidth = r.width;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        ctx.beginPath();
        let prevX = 0;
        let prevY = evaluateY(r, 0, time, width, height);
        ctx.moveTo(prevX, prevY);

        for (let x = stepX; x <= width + stepX; x += stepX) {
          const clampedX = Math.min(width, x);
          const y = evaluateY(r, clampedX, time, width, height);
          const midX = (prevX + clampedX) * 0.5;
          const midY = (prevY + y) * 0.5;
          ctx.quadraticCurveTo(prevX, prevY, midX, midY);
          prevX = clampedX;
          prevY = y;
        }
        ctx.lineTo(prevX, prevY);
        ctx.stroke();

        // Draw luminous travelling knowledge capsules oriented along the ribbon tangent
        for (let p = 0; p < r.pulseCount; p++) {
          const rawProgress =
            (time * (0.055 + idx * 0.006) * (r.speed >= 0 ? 1 : -1) +
              r.pulseOffset +
              p / r.pulseCount) %
            1;
          const prog = rawProgress < 0 ? rawProgress + 1 : rawProgress;
          const px = prog * width;
          const py = evaluateY(r, px, time, width, height);
          const pyNext = evaluateY(r, px + 6, time, width, height);
          const angle = Math.atan2(pyNext - py, 6);

          // Fade softly across central headline zone so typography stays razor-sharp
          const distFromCenter = Math.abs(prog - 0.5) * 2;
          const visibility = 0.25 + 0.75 * Math.pow(distFromCenter, 1.2);

          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(angle);

          // Outer soft halo
          ctx.fillStyle = `rgba(${rgb}, ${(0.18 * visibility).toFixed(3)})`;
          ctx.beginPath();
          ctx.roundRect(-13, -4.5, 26, 9, 99);
          ctx.fill();

          // Inner crisp capsule bead
          ctx.fillStyle = `rgba(${rgb}, ${(0.82 * visibility).toFixed(3)})`;
          ctx.beginPath();
          ctx.roundRect(-7, -2.1, 14, 4.2, 99);
          ctx.fill();

          ctx.restore();
        }
      }
    };

    const resize = (repaint = false) => {
      const rect = hero.getBoundingClientRect();
      width = Math.max(rect.width, hero.clientWidth, window.innerWidth);
      height = Math.max(rect.height, hero.clientHeight, 560);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (repaint) draw(0);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = hero.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const handleResize = () => resize(true);
    window.addEventListener("resize", handleResize);
    hero.addEventListener("pointermove", onPointerMove, { passive: true });
    hero.addEventListener("pointerleave", onPointerLeave);

    const resizeObs =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => resize(true))
        : null;
    resizeObs?.observe(hero);

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      { threshold: 0 }
    );
    io.observe(hero);

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (!visible) return;
      const dt = Math.min(0.033, Math.max(0.008, (now - lastNow) / 1000));
      lastNow = now;
      draw(dt);
    };

    resize(true);
    if (!reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs?.disconnect();
      io.disconnect();
      window.removeEventListener("resize", handleResize);
      hero.removeEventListener("pointermove", onPointerMove);
      hero.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [heroRef]);

  return (
    <canvas
      ref={canvasRef}
      className="dj-loom-canvas"
      aria-hidden="true"
    />
  );
};

export default HeroHarmonicLoom;
