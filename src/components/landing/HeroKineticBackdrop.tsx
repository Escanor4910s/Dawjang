// src/components/landing/HeroKineticBackdrop.tsx
import React, { useEffect, useRef } from "react";

const SIM_W = 192;
const SIM_H = 108;
const DAMPING = 0.986;

const VERT_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D u_waveTex;
uniform vec2 u_resolution;
uniform float u_isDark;
uniform float u_time;

in vec2 v_uv;
out vec4 fragColor;

float draftingGrid(vec2 uv, float aspect) {
  vec2 p = vec2(uv.x * aspect, uv.y) * 14.0;
  vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
  float line = 1.0 - min(min(g.x, g.y), 1.0);

  vec2 pSub = vec2(uv.x * aspect, uv.y) * 42.0;
  vec2 dotCell = fract(pSub) - 0.5;
  float dotMask = smoothstep(0.085, 0.03, length(dotCell));

  return max(line * 0.48, dotMask * 0.35);
}

void main() {
  vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);

  vec4 wave = texture(u_waveTex, uv);
  float h = (wave.r - 0.5) * 3.0;
  float dx = (wave.g - 0.5) * 1.2;
  float dy = (wave.b - 0.5) * 1.2;
  float causticLap = wave.a * 0.8;

  // Reconstruction de la normale 3D de la surface liquide
  vec3 N = normalize(vec3(-dx * 3.6, -dy * 3.6, 1.0));
  vec3 V = vec3(0.0, 0.0, 1.0);

  // Lumière principale d'atelier (haut-droite) + contre-jour doux (bas-gauche)
  vec3 L1 = normalize(vec3(0.45, -0.55, 0.70));
  vec3 L2 = normalize(vec3(-0.62, 0.38, 0.68));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);

  float spec1 = pow(max(dot(N, H1), 0.0), 42.0);
  float spec2 = pow(max(dot(N, H2), 0.0), 22.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

  // Réfraction optique de la micro-trame architecturale sous l'eau
  vec2 refractedUv = clamp(uv + N.xy * 0.022, 0.002, 0.998);
  float gridVal = draftingGrid(refractedUv, aspect);

  // Déplacement lumineux caustique lié à la courbure des vagues
  float waveEnergy = clamp(length(vec2(dx, dy)) * 3.4, 0.0, 1.0);
  float caustic = clamp(causticLap * 2.2 + spec1 * 1.15, 0.0, 1.0);

  // Atténuation harmonieuse sur les bords bas et périphérie
  float edgeFade = smoothstep(0.0, 0.14, uv.x)
                 * smoothstep(1.0, 0.86, uv.x)
                 * smoothstep(1.0, 0.80, uv.y);

  // Palettes calibrées DawJang (contraste WCAG AAA >= 13,4:1 sur texte)
  vec3 lightBase = vec3(0.980, 0.976, 0.961);       // #FAF9F5
  vec3 lightTrough = vec3(0.925, 0.892, 0.858);     // Pierre chaude réfractée
  vec3 lightTerracotta = vec3(0.788, 0.392, 0.259); // #C96442
  vec3 lightGrid = vec3(0.788, 0.392, 0.259);

  vec3 darkBase = vec3(0.051, 0.051, 0.047);        // #0D0D0C
  vec3 darkTrough = vec3(0.095, 0.090, 0.085);      // Obsidienne profonde
  vec3 darkTerracotta = vec3(0.851, 0.467, 0.341);  // #D97757
  vec3 darkAmber = vec3(0.920, 0.675, 0.420);

  vec3 col;
  if (u_isDark < 0.5) {
    col = lightBase;
    col = mix(col, lightGrid, gridVal * (0.10 + waveEnergy * 0.14) * edgeFade);
    col = mix(col, lightTrough, clamp(-h * 0.24 + fresnel * 0.42, 0.0, 0.62) * edgeFade);
    col = mix(col, lightTerracotta, clamp(caustic * 0.28 + spec2 * 0.20, 0.0, 0.34) * edgeFade);
    col += vec3(1.0, 0.99, 0.97) * spec1 * 0.34 * edgeFade;
  } else {
    col = darkBase;
    col = mix(col, darkTerracotta, gridVal * (0.09 + waveEnergy * 0.16) * edgeFade);
    col = mix(col, darkTrough, clamp(abs(h) * 0.26 + fresnel * 0.35, 0.0, 0.55) * edgeFade);
    col += darkTerracotta * (caustic * 0.24 + spec2 * 0.18 + fresnel * 0.16) * edgeFade;
    col += darkAmber * spec1 * 0.28 * edgeFade;
  }

  // Très légère modulation de surface pour éviter tout aspect plastique
  float microGrain = fract(sin(dot(gl_FragCoord.xy + u_time * 0.01, vec2(12.9898, 78.233))) * 43758.5453);
  col += (microGrain - 0.5) * 0.008;

  fragColor = vec4(col, 1.0);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function HeroKineticBackdrop() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || typeof window === "undefined") return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let isDark = document.documentElement.classList.contains("dark");
    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains("dark");
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    // Tampons de l'équation d'onde 2D (hauteur courante, précédente, suivante)
    let curr = new Float32Array(SIM_W * SIM_H);
    let prev = new Float32Array(SIM_W * SIM_H);
    let next = new Float32Array(SIM_W * SIM_H);
    const packedRgba = new Uint8Array(SIM_W * SIM_H * 4);

    // Injecte une goutte gaussienne dans le champ de hauteur
    const dropRipple = (
      normX: number,
      normY: number,
      strength = 1.6,
      radius = 2.6
    ) => {
      const cx = Math.floor(normX * (SIM_W - 1));
      const cy = Math.floor(normY * (SIM_H - 1));
      const r = Math.ceil(radius * 2.5);
      const twoSigma2 = 2 * radius * radius;

      for (let dy = -r; dy <= r; dy++) {
        const py = cy + dy;
        if (py <= 1 || py >= SIM_H - 2) continue;
        for (let dx = -r; dx <= r; dx++) {
          const px = cx + dx;
          if (px <= 1 || px >= SIM_W - 2) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 > r * r) continue;
          prev[py * SIM_W + px] += strength * Math.exp(-d2 / twoSigma2);
        }
      }
    };

    // État initial sculpté : trois gouttes asymétriques dès l'ouverture
    dropRipple(0.74, 0.30, 1.9, 3.0);
    dropRipple(0.24, 0.66, 1.5, 2.8);
    dropRipple(0.56, 0.52, 1.3, 2.4);

    const stepWaveSimulation = () => {
      for (let y = 1; y < SIM_H - 1; y++) {
        const row = y * SIM_W;
        const rowUp = row - SIM_W;
        const rowDn = row + SIM_W;
        for (let x = 1; x < SIM_W - 1; x++) {
          const idx = row + x;
          const neighbors =
            prev[idx - 1] + prev[idx + 1] + prev[rowUp + x] + prev[rowDn + x];
          let val = (neighbors * 0.5 - curr[idx]) * DAMPING;
          if (val > 2.2) val = 2.2;
          else if (val < -2.2) val = -2.2;
          next[idx] = val;
        }
      }

      // Bords semi-absorbants (évite tout rebond sec sur les parois)
      for (let x = 0; x < SIM_W; x++) {
        next[x] = next[SIM_W + x] * 0.7;
        next[(SIM_H - 1) * SIM_W + x] = next[(SIM_H - 2) * SIM_W + x] * 0.7;
      }
      for (let y = 0; y < SIM_H; y++) {
        const row = y * SIM_W;
        next[row] = next[row + 1] * 0.7;
        next[row + SIM_W - 1] = next[row + SIM_W - 2] * 0.7;
      }

      const tmp = curr;
      curr = prev;
      prev = next;
      next = tmp;
    };

    const packHeightfieldToRgba8 = () => {
      for (let y = 0; y < SIM_H; y++) {
        const row = y * SIM_W;
        const ym = y > 0 ? y - 1 : 0;
        const yp = y < SIM_H - 1 ? y + 1 : SIM_H - 1;
        for (let x = 0; x < SIM_W; x++) {
          const xm = x > 0 ? x - 1 : 0;
          const xp = x < SIM_W - 1 ? x + 1 : SIM_W - 1;
          const idx = row + x;

          const h = prev[idx];
          const hl = prev[row + xm];
          const hr = prev[row + xp];
          const hu = prev[ym * SIM_W + x];
          const hd = prev[yp * SIM_W + x];

          const dx = (hr - hl) * 0.5;
          const dy = (hd - hu) * 0.5;
          const negLap = Math.max(0, 4.0 * h - (hl + hr + hu + hd));

          const p = idx * 4;
          packedRgba[p] = Math.max(0, Math.min(255, ((h + 1.5) / 3.0) * 255));
          packedRgba[p + 1] = Math.max(
            0,
            Math.min(255, ((dx + 0.6) / 1.2) * 255)
          );
          packedRgba[p + 2] = Math.max(
            0,
            Math.min(255, ((dy + 0.6) / 1.2) * 255)
          );
          packedRgba[p + 3] = Math.max(0, Math.min(255, (negLap / 0.8) * 255));
        }
      }
    };

    // Initialisation WebGL 2 (repli Canvas 2D garanti si indisponible)
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });

    let glProgram: WebGLProgram | null = null;
    let glTex: WebGLTexture | null = null;
    let glBuf: WebGLBuffer | null = null;
    let uWaveTexLoc: WebGLUniformLocation | null = null;
    let uResLoc: WebGLUniformLocation | null = null;
    let uDarkLoc: WebGLUniformLocation | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;

    const ctx2d = !gl ? canvas.getContext("2d") : null;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (vs && fs) {
        const prog = gl.createProgram();
        if (prog) {
          gl.attachShader(prog, vs);
          gl.attachShader(prog, fs);
          gl.linkProgram(prog);
          if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            glProgram = prog;
            gl.useProgram(prog);

            const quad = new Float32Array([
              -1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1,
            ]);
            glBuf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, glBuf);
            gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

            const posLoc = gl.getAttribLocation(prog, "a_pos");
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

            glTex = gl.createTexture();
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, glTex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(
              gl.TEXTURE_2D,
              gl.TEXTURE_WRAP_S,
              gl.CLAMP_TO_EDGE
            );
            gl.texParameteri(
              gl.TEXTURE_2D,
              gl.TEXTURE_WRAP_T,
              gl.CLAMP_TO_EDGE
            );
            gl.texImage2D(
              gl.TEXTURE_2D,
              0,
              gl.RGBA,
              SIM_W,
              SIM_H,
              0,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              packedRgba
            );

            uWaveTexLoc = gl.getUniformLocation(prog, "u_waveTex");
            uResLoc = gl.getUniformLocation(prog, "u_resolution");
            uDarkLoc = gl.getUniformLocation(prog, "u_isDark");
            uTimeLoc = gl.getUniformLocation(prog, "u_time");
            gl.uniform1i(uWaveTexLoc, 0);
          }
        }
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }
    }

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      if (gl) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Interaction fluide au curseur, clic et toucher sur toute la Hero
    let lastMoveTs = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveTs < 18) return;
      lastMoveTs = now;
      const rect = container.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      ) {
        return;
      }
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      dropRipple(nx, ny, 0.85, 2.0);
    };

    const handlePointerDown = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      ) {
        return;
      }
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      dropRipple(nx, ny, 2.05, 3.1);
    };

    window.addEventListener("pointermove", handlePointerMove, {
      passive: true,
    });
    window.addEventListener("pointerdown", handlePointerDown, {
      passive: true,
    });

    // Gestion visibilité (économie batterie et GPU hors viewport)
    let isInView = true;
    let isTabVisible = !document.hidden;
    const io = new IntersectionObserver(
      ([entry]) => {
        isInView = entry.isIntersecting;
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const handleVisibility = () => {
      isTabVisible = !document.hidden;
    };
    document.addEventListener("visibilitychange", handleVisibility);

    let rafId = 0;
    let nextRainTime = performance.now() + 900;
    let orbitPhase = 0;

    const renderFrame = (now: number) => {
      if (isInView && isTabVisible) {
        if (!prefersReducedMotion) {
          // Pluie perpétuelle organique + léger sillage orbital continu
          if (now >= nextRainTime) {
            const rx = 0.10 + Math.random() * 0.80;
            const ry = 0.14 + Math.random() * 0.72;
            dropRipple(
              rx,
              ry,
              1.15 + Math.random() * 0.75,
              2.3 + Math.random() * 0.9
            );
            nextRainTime = now + 1150 + Math.random() * 1400;
          }

          orbitPhase += 0.009;
          if (Math.floor(orbitPhase * 60) % 24 === 0) {
            const ox = 0.52 + Math.cos(orbitPhase) * 0.34;
            const oy = 0.48 + Math.sin(orbitPhase * 1.3) * 0.28;
            dropRipple(ox, oy, 0.42, 2.2);
          }

          stepWaveSimulation();
        }

        packHeightfieldToRgba8();

        if (gl && glProgram && glTex) {
          gl.useProgram(glProgram);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, glTex);
          gl.texSubImage2D(
            gl.TEXTURE_2D,
            0,
            0,
            0,
            SIM_W,
            SIM_H,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            packedRgba
          );
          gl.uniform2f(uResLoc, canvas.width, canvas.height);
          gl.uniform1f(uDarkLoc, isDark ? 1.0 : 0.0);
          gl.uniform1f(uTimeLoc, now * 0.001);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        } else if (ctx2d) {
          // Secours Canvas 2D propre si WebGL 2 absent
          ctx2d.fillStyle = isDark ? "#0D0D0C" : "#FAF9F5";
          ctx2d.fillRect(0, 0, canvas.width, canvas.height);
          const scaleX = canvas.width / SIM_W;
          const scaleY = canvas.height / SIM_H;
          ctx2d.fillStyle = isDark
            ? "rgba(217,119,87,0.18)"
            : "rgba(201,100,66,0.14)";
          for (let y = 2; y < SIM_H - 2; y += 2) {
            for (let x = 2; x < SIM_W - 2; x += 2) {
              const amp = Math.abs(prev[y * SIM_W + x]);
              if (amp > 0.08) {
                const r = Math.min(4.5, amp * 3.2);
                ctx2d.beginPath();
                ctx2d.arc(x * scaleX, y * scaleY, r, 0, Math.PI * 2);
                ctx2d.fill();
              }
            }
          }
        }
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    // En mode mouvement réduit, avance de 14 pas pour afficher une ondulation sculptée fixe
    if (prefersReducedMotion) {
      for (let i = 0; i < 14; i++) stepWaveSimulation();
      renderFrame(performance.now());
    } else {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      if (gl) {
        if (glTex) gl.deleteTexture(glTex);
        if (glBuf) gl.deleteBuffer(glBuf);
        if (glProgram) gl.deleteProgram(glProgram);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{ width: "100%", height: "100%" }}
      />
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#C96442]/30 to-transparent" />
    </div>
  );
}

export default HeroKineticBackdrop;
