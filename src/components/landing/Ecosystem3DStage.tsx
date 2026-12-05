// src/components/landing/Ecosystem3DStage.tsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  Award,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Layers,
  Swords,
  Target,
} from "lucide-react";
import { DawJangDragonIcon } from "@/components/landing/HippocampusLogo";
import { PlanTierIconBadge } from "@/components/UserAvatar";
import { cn } from "@/lib/utils";

type Vec3 = [number, number, number];
type Edge = [number, number];

export interface EcosystemModule {
  id: string;
  num: string;
  shortTitle: string;
  sculptureName: string;
  badge: string;
  metricValue: string;
  metricLabel: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  route: string;
  ctaLabel: string;
  icon: React.ElementType;
}

const ECOSYSTEM_MODULES: EcosystemModule[] = [
  {
    id: "eco-qcm",
    num: "01",
    shortTitle: "Constructeur QCM",
    sculptureName: "MATRICE DOCIMOLOGIQUE 3×4×4",
    badge: "4 MODES • 6 FORMATS DOCIMOLOGIQUES",
    metricValue: "A → E",
    metricLabel: "Distribution aléatoire",
    title: "Constructeur QCM & Clonage d'Annales",
    subtitle:
      "Importez votre leçon et vos anciens sujets : DawJang reproduit la mécanique exacte des pièges de vos enseignants.",
    description:
      "Choisissez entre un cours enregistré, un polycopié importé, un texte libre ou un lot d'annales. Entraînez-vous sur les 6 formats officiels : Classique, Censure, Groupage, Jumelage et Association.",
    highlights: [
      "Répartition aléatoire A–E garantie",
      "3 paliers cliniques progressifs",
      "Mode Examen chronométré intégré",
    ],
    route: "/quiz",
    ctaLabel: "Ouvrir le Constructeur QCM",
    icon: CheckSquare,
  },
  {
    id: "eco-prob",
    num: "02",
    shortTitle: "Probabilités & Cibles",
    sculptureName: "GYROSCOPE DU NOYAU VITAL",
    badge: "CIBLAGE DE FIN DE SEMESTRE",
    metricValue: "80 %",
    metricLabel: "Sur le Noyau Vital",
    title: "Probabilités de Sortie & Ciblage",
    subtitle:
      "Dix jours restants et 60 leçons devant vous ? Isolez immédiatement les chapitres qui reviennent presque chaque année.",
    description:
      "Importez d'un bloc les cours du module et les sujets passés. Le moteur calcule la récurrence historique par notion et extrait le Noyau Vital prioritaire.",
    highlights: [
      "Historique des sorties 2018–2026",
      "Filtre du Noyau Vital (> 75 %)",
      "QCM ou synthèse ciblée en 1 clic",
    ],
    route: "/predictions",
    ctaLabel: "Calculer mes Probabilités",
    icon: Target,
  },
  {
    id: "eco-redac",
    num: "03",
    shortTitle: "Le Rédacteur",
    sculptureName: "CODEX MANUSCRIT EN STRATES",
    badge: "SYNTHÈSE PAR OBJECTIFS",
    metricValue: "3 Paliers",
    metricLabel: "Objectifs ou Synthèse",
    title: "Le Rédacteur & Fiches par Objectifs",
    subtitle:
      "Transformez des diaporamas interminables en une fiche éditoriale structurée, éditable et exportable.",
    description:
      "Activez le mode « À partir des objectifs du cours » pour développer intégralement chaque objectif pédagogique. Ajustez la mise en page, surlignez et exportez directement.",
    highlights: [
      "Développement objectif par objectif",
      "Feuille éditable & outils bureautiques",
      "Copie et téléchargement direct",
    ],
    route: "/summaries",
    ctaLabel: "Ouvrir Le Rédacteur",
    icon: FileText,
  },
  {
    id: "eco-flash",
    num: "04",
    shortTitle: "Flashcards FSRS",
    sculptureName: "RUBAN DE MÖBIUS MÉMORIEL",
    badge: "MÉMORISATION DURABLE",
    metricValue: "94,2 %",
    metricLabel: "Rétention aux partiels",
    title: "Flashcards Calibrées sur vos Erreurs",
    subtitle:
      "Cessez de relire ce que vous maîtrisez déjà : ancrez précisément les notions qui vous font perdre des points.",
    description:
      "Organisez vos Nœuds thématiques ou laissez DawJang convertir automatiquement vos erreurs de QCM et objectifs de cours en cartes recto-verso à répétition espacée.",
    highlights: [
      "Architecture libre de vos Nœuds",
      "Conversion directe des erreurs QCM",
      "Ancrage mémoriel longue durée",
    ],
    route: "/flashcards",
    ctaLabel: "Explorer mes Flashcards",
    icon: Layers,
  },
  {
    id: "eco-duels",
    num: "05",
    shortTitle: "Arène des Duels",
    sculptureName: "DOUBLE HÉLICE D'OPPOSITION",
    badge: "TEMPS RÉEL ENTRE PAIRS",
    metricValue: "15s → 60s",
    metricLabel: "Cadence Blitz à Maître",
    title: "Duels en Ligne & Salons Privés",
    subtitle:
      "Affrontez vos camarades de promotion sur vos propres banques de QCM sous pression chronométrique.",
    description:
      "Sélectionnez votre module, choisissez la cadence (Blitz 15s, Turbo 30s, Tactique 45s ou Maître 60s), puis ouvrez un salon privé par code d'invitation.",
    highlights: [
      "Salons privés par code instantané",
      "Synchronisation temps réel",
      "Podium final & suivi de progression",
    ],
    route: "/duels",
    ctaLabel: "Rejoindre l'Arène",
    icon: Swords,
  },
  {
    id: "eco-membre",
    num: "06",
    shortTitle: "Carte Membre & MOR",
    sculptureName: "ÉTOILE IMPÉRIALE À 8 BRANCHES",
    badge: "CARTE MEMBRE • 30 MÉDAILLES",
    metricValue: "30 Sceaux",
    metricLabel: "Distinctions & Professeur MOR",
    title: "Carte Membre Officielle & Professeur MOR",
    subtitle:
      "Votre Carte Membre évolue à chaque session accomplie et porte votre sceau (Initié, Taoïste ou Napoléon).",
    description:
      "Franchissez les rangs académiques, épinglez vos distinctions sur votre Carte Membre et interrogez le Professeur MOR connecté 24h/24.",
    highlights: [
      "Carte Membre à médailles épinglées",
      "Progression XP vérifiée par mérite",
      "Professeur MOR Web & Voix 24h/24",
    ],
    route: "/settings",
    ctaLabel: "Consulter ma Carte Membre",
    icon: Award,
  },
];

// Normalise chaque sculpture de 48 sommets sur la sphère unité (r = 1.000)
function normalizePoints(pts: Vec3[]): Vec3[] {
  let maxR = 0.0001;
  for (const [x, y, z] of pts) {
    const r = Math.hypot(x, y, z);
    if (r > maxR) maxR = r;
  }
  return pts.map(([x, y, z]) => [x / maxR, y / maxR, z / maxR]);
}

interface SculptureBlueprint {
  points: Vec3[];
  edges: Edge[];
}

function buildAllSculptures(): SculptureBlueprint[] {
  // 1. QCM Lattice (3 x 4 x 4 = 48)
  const qcmPts: Vec3[] = [];
  const qcmEdges: Edge[] = [];
  const xs = [-1, 0, 1];
  const yz = [-1, -0.33, 0.33, 1];
  for (const x of xs) {
    for (const y of yz) {
      for (const z of yz) {
        qcmPts.push([x, y, z]);
      }
    }
  }
  for (let i = 0; i < 48; i++) {
    const ix = Math.floor(i / 16);
    const iy = Math.floor((i % 16) / 4);
    const iz = i % 4;
    if (ix < 2) qcmEdges.push([i, i + 16]);
    if (iy < 3) qcmEdges.push([i, i + 4]);
    if (iz < 3) qcmEdges.push([i, i + 1]);
  }

  // 2. Probabilités Gyroscope (3 anneaux cardan x 16 = 48)
  const gyroPts: Vec3[] = [];
  const gyroEdges: Edge[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    gyroPts.push([Math.cos(a), Math.sin(a), 0]);
    gyroEdges.push([i, (i + 1) % 16]);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    gyroPts.push([Math.cos(a) * 0.82, 0, Math.sin(a) * 0.82]);
    gyroEdges.push([16 + i, 16 + ((i + 1) % 16)]);
    if (i % 4 === 0) gyroEdges.push([i, 16 + i]);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    gyroPts.push([0, Math.cos(a) * 0.64, Math.sin(a) * 0.64]);
    gyroEdges.push([32 + i, 32 + ((i + 1) % 16)]);
    if (i % 4 === 0) gyroEdges.push([16 + i, 32 + i]);
  }

  // 3. Rédacteur Codex (3 feuillets courbes 4x4 = 48)
  const codexPts: Vec3[] = [];
  const codexEdges: Edge[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const z = (layer - 1) * 0.55;
    for (let u = 0; u < 4; u++) {
      const ux = -1 + (u / 3) * 2;
      for (let v = 0; v < 4; v++) {
        const vy = -0.8 + (v / 3) * 1.6 + 0.16 * Math.sin(ux * 2.1);
        const idx = layer * 16 + u * 4 + v;
        codexPts.push([ux, vy, z]);
        if (u < 3) codexEdges.push([idx, idx + 4]);
        if (v < 3) codexEdges.push([idx, idx + 1]);
        if (layer < 2 && (u === 0 || u === 3) && (v === 0 || v === 3)) {
          codexEdges.push([idx, idx + 16]);
        }
      }
    }
  }

  // 4. Flashcards Ruban de Möbius (24 internes + 24 externes = 48)
  const mobiusPts: Vec3[] = [];
  const mobiusEdges: Edge[] = [];
  for (let sIdx = 0; sIdx < 2; sIdx++) {
    const s = sIdx === 0 ? -0.36 : 0.36;
    for (let i = 0; i < 24; i++) {
      const u = (i / 24) * Math.PI * 2;
      const x = (1 + s * Math.cos(u * 0.5)) * Math.cos(u);
      const y = (1 + s * Math.cos(u * 0.5)) * Math.sin(u);
      const z = s * Math.sin(u * 0.5);
      mobiusPts.push([x, y, z]);
    }
  }
  for (let i = 0; i < 24; i++) {
    const nextInner = i === 23 ? 24 : i + 1;
    const nextOuter = i === 23 ? 0 : 24 + i + 1;
    mobiusEdges.push([i, nextInner]);
    mobiusEdges.push([24 + i, nextOuter]);
    mobiusEdges.push([i, 24 + i]);
  }

  // 5. Duels Double Hélice Opposée (2 x 24 = 48)
  const duelPts: Vec3[] = [];
  const duelEdges: Edge[] = [];
  for (let side = 0; side < 2; side++) {
    const dir = side === 0 ? -1 : 1;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rad = 0.55 + 0.35 * Math.sin(a * 2);
      const x = dir * 0.48 + rad * Math.cos(a) * 0.55;
      const y = rad * Math.sin(a);
      const z = (i / 23 - 0.5) * 1.4;
      const idx = side * 24 + i;
      duelPts.push([x, y, z]);
      if (i < 23) duelEdges.push([idx, idx + 1]);
      if (side === 0 && i % 3 === 0) duelEdges.push([idx, idx + 24]);
    }
  }

  // 6. Carte Membre Étoile Impériale Napoléon (3 strates x 16 = 48)
  const starPts: Vec3[] = [];
  const starEdges: Edge[] = [];
  const layers: Array<[number, number]> = [
    [-0.42, 0.72],
    [0.0, 1.0],
    [0.42, 0.72],
  ];
  layers.forEach(([lz, sc], lIdx) => {
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI) / 8;
      const rad = sc * (i % 2 === 0 ? 1.0 : 0.46);
      const idx = lIdx * 16 + i;
      starPts.push([rad * Math.cos(ang), rad * Math.sin(ang), lz]);
      starEdges.push([idx, lIdx * 16 + ((i + 1) % 16)]);
      if (lIdx < 2 && i % 2 === 0) starEdges.push([idx, idx + 16]);
    }
  });

  return [
    { points: normalizePoints(qcmPts), edges: qcmEdges },
    { points: normalizePoints(gyroPts), edges: gyroEdges },
    { points: normalizePoints(codexPts), edges: codexEdges },
    { points: normalizePoints(mobiusPts), edges: mobiusEdges },
    { points: normalizePoints(duelPts), edges: duelEdges },
    { points: normalizePoints(starPts), edges: starEdges },
  ];
}

const SCULPTURES = buildAllSculptures();

function getCircularOffset(index: number, active: number, total: number) {
  let diff = (index - active) % total;
  if (diff > total / 2) diff -= total;
  if (diff <= -total / 2) diff += total;
  return diff;
}

export function Ecosystem3DStage() {
  const navigate = useNavigate();
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const activeIdxRef = useRef(0);
  const burstRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });
  const touchStartXRef = useRef<number | null>(null);
  const redrawStaticRef = useRef<(() => void) | null>(null);

  const total = ECOSYSTEM_MODULES.length;

  const selectIndex = useCallback(
    (next: number) => {
      const wrapped = ((next % total) + total) % total;
      if (wrapped !== activeIdxRef.current) {
        activeIdxRef.current = wrapped;
        burstRef.current = 1.0;
        setActiveIdx(wrapped);
        redrawStaticRef.current?.();
      }
    },
    [total]
  );

  const handlePrev = useCallback(() => {
    selectIndex(activeIdxRef.current - 1);
  }, [selectIndex]);

  const handleNext = useCallback(() => {
    selectIndex(activeIdxRef.current + 1);
  }, [selectIndex]);

  // Suivi de visibilité + navigation clavier
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.14 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!inView) return;
      if (e.key === "ArrowLeft") handlePrev();
      if (e.key === "ArrowRight") handleNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inView, handlePrev, handleNext]);

  // Rotation automatique calme lorsque la section est visible et non survolée
  useEffect(() => {
    if (paused || !inView) return;
    const timer = setInterval(handleNext, 6400);
    return () => clearInterval(timer);
  }, [paused, inView, handleNext]);

  // Moteur 3D d'arrière-plan : Silhouettes morphiques de 48 sommets
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = sectionRef.current;
    if (!canvas || !host || typeof window === "undefined") return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let isDark = document.documentElement.classList.contains("dark");
    const currentPts: Vec3[] = SCULPTURES[0].points.map((p) => [...p] as Vec3);

    // Directions d'éclatement déterministes par sommet
    const scatterDirs: Vec3[] = Array.from({ length: 48 }, (_, i) => {
      const a = i * 2.399963;
      const z = ((i / 47) * 2 - 1) * 0.85;
      const r = Math.sqrt(Math.max(0.05, 1 - z * z));
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    });

    let rotY = 0;
    let rotX = 0.24;
    let rafId = 0;
    let visible = true;

    const renderScene = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const targetIdx = activeIdxRef.current;
      const target = SCULPTURES[targetIdx];

      if (prefersReduced) {
        burstRef.current = 0;
      } else {
        burstRef.current *= 0.9;
        rotY += 0.0052 + burstRef.current * 0.042;
        rotX += (0.24 + pointerRef.current.y * 0.35 - rotX) * 0.06;
      }
      const burst = burstRef.current;

      const effectiveRotY = prefersReduced
        ? 0.45
        : rotY + pointerRef.current.x * 0.55;
      const cosY = Math.cos(effectiveRotY);
      const sinY = Math.sin(effectiveRotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const cx = w * 0.5;
      const cy = h * 0.56;
      const radiusScale = Math.min(w, h) * (w < 640 ? 0.34 : 0.4);
      const fov = 3.2;

      // 1. Anneaux de coordonnées orbitales gravés en arrière-plan
      ctx.save();
      ctx.strokeStyle = isDark
        ? "rgba(255,255,255,0.05)"
        : "rgba(20,20,19,0.06)";
      ctx.lineWidth = 1;
      for (const mult of [0.68, 1.04, 1.38]) {
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy,
          radiusScale * mult,
          radiusScale * mult * 0.38,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
      ctx.restore();

      // 2. Morphing 3D + projection perspective des 48 sommets
      const projected: Array<{ x: number; y: number; z: number; s: number }> =
        [];
      const lerpSpeed = prefersReduced ? 1 : 0.11;
      for (let i = 0; i < 48; i++) {
        const tp = target.points[i];
        const cp = currentPts[i];
        cp[0] += (tp[0] - cp[0]) * lerpSpeed;
        cp[1] += (tp[1] - cp[1]) * lerpSpeed;
        cp[2] += (tp[2] - cp[2]) * lerpSpeed;

        const sx = cp[0] + scatterDirs[i][0] * burst * 0.55;
        const sy = cp[1] + scatterDirs[i][1] * burst * 0.55;
        const sz = cp[2] + scatterDirs[i][2] * burst * 0.55;

        const rx = sx * cosY - sz * sinY;
        const rz1 = sx * sinY + sz * cosY;
        const ry = sy * cosX - rz1 * sinX;
        const rz = sy * sinX + rz1 * cosX;

        const persp = fov / (fov + rz + 1.4);
        projected.push({
          x: cx + rx * radiusScale * persp,
          y: cy + ry * radiusScale * persp,
          z: rz,
          s: persp,
        });
      }

      // 3. Arêtes architecturales à transparence modulée par la profondeur Z
      const edgeOpacityBase = Math.max(0.14, 1 - burst * 0.65);
      for (const [aIdx, bIdx] of target.edges) {
        const a = projected[aIdx];
        const b = projected[bIdx];
        const avgZ = (a.z + b.z) * 0.5;
        const depthAlpha = Math.max(
          0.08,
          Math.min(0.62, (0.52 - avgZ * 0.25) * edgeOpacityBase)
        );
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = isDark
          ? `rgba(217, 119, 87, ${depthAlpha.toFixed(3)})`
          : `rgba(201, 100, 66, ${(depthAlpha * 0.92).toFixed(3)})`;
        ctx.lineWidth = avgZ < 0 ? 1.35 : 0.75;
        ctx.stroke();
      }

      // 4. Nœuds lumineux aux sommets de la sculpture
      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        const nodeAlpha = Math.max(0.16, Math.min(0.95, 0.72 - p.z * 0.28));
        const dotR = Math.max(1.5, p.s * 3.1 + burst * 1.4);

        ctx.beginPath();
        ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
        ctx.fillStyle = isDark
          ? `rgba(244, 242, 236, ${nodeAlpha.toFixed(3)})`
          : `rgba(20, 20, 19, ${(nodeAlpha * 0.78).toFixed(3)})`;
        ctx.fill();

        if (i % 4 === 0) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, dotR * 2.4, 0, Math.PI * 2);
          ctx.strokeStyle = isDark
            ? `rgba(217, 119, 87, ${(nodeAlpha * 0.42).toFixed(3)})`
            : `rgba(201, 100, 66, ${(nodeAlpha * 0.36).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (prefersReduced) renderScene();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const themeObs = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains("dark");
      if (prefersReduced) renderScene();
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
      },
      { threshold: 0.02 }
    );
    io.observe(host);

    redrawStaticRef.current = prefersReduced ? renderScene : null;

    const tick = () => {
      if (visible) renderScene();
      rafId = requestAnimationFrame(tick);
    };

    if (prefersReduced) {
      renderScene();
    } else {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      redrawStaticRef.current = null;
      ro.disconnect();
      io.disconnect();
      themeObs.disconnect();
    };
  }, []);

  const handleStageMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current = { x: nx, y: ny };
    setCardTilt({
      rx: -ny * 5.5,
      ry: nx * 6.5,
      gx: (nx + 1) * 50,
      gy: (ny + 1) * 50,
    });
  };

  const handleStageMouseLeave = () => {
    setPaused(false);
    pointerRef.current = { x: 0, y: 0 };
    setCardTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  };

  const activeModule = ECOSYSTEM_MODULES[activeIdx];

  return (
    <section
      id="ecosystem-carousel"
      ref={sectionRef}
      onMouseEnter={() => setPaused(true)}
      onMouseMove={handleStageMouseMove}
      onMouseLeave={handleStageMouseLeave}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null) return;
        const delta =
          (e.changedTouches[0]?.clientX ?? touchStartXRef.current) -
          touchStartXRef.current;
        if (Math.abs(delta) > 38) {
          if (delta > 0) handlePrev();
          else handleNext();
        }
        touchStartXRef.current = null;
      }}
      className="dawjang-eco-section dawjang-landing-font relative overflow-hidden border-t border-[#DEDAD0] dark:border-white/10 bg-[#F4F0E8] dark:bg-[#0D0E12] py-20 sm:py-28 select-none"
    >
      {/* Arrière-plan 3D morphique en temps réel */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="dawjang-eco-canvas pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Repères de coordonnées architecturales */}
      <div className="pointer-events-none absolute inset-x-6 top-6 hidden lg:flex items-center justify-between font-mono text-[10px] tracking-[0.18em] text-[#141413]/40 dark:text-white/35">
        <span>SCÈNE 3D • {activeModule.sculptureName}</span>
        <span>INDEX {activeModule.num} / 06 • MORPHING 48 SOMMETS</span>
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 space-y-10">
        {/* En-tête éditorial */}
        <div className="text-center max-w-3xl mx-auto space-y-3.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C96442]/40 bg-[#FAF9F5]/90 dark:bg-[#14151A]/90 px-3.5 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#C96442]">
            <Compass className="h-3.5 w-3.5" />
            <span>ÉCOSYSTÈME COMPLET L1 → DOCTORAT</span>
          </div>

          <h2 className="dawjang-editorial-serif text-3xl sm:text-5xl tracking-[-0.025em] leading-[1.06] text-[#141413] dark:text-[#FAF9F5]">
            Six instruments sculptés pour{" "}
            <span className="italic text-[#C96442]">dominer</span> vos examens.
          </h2>

          <p className="text-[14px] sm:text-[15.5px] text-[#575550] dark:text-white/70 max-w-2xl mx-auto leading-relaxed">
            Chaque module de l'atelier possède sa propre géométrie de travail et
            s'enchaîne en profondeur 3D : naviguez au clic, au clavier ou au
            geste pour révéler l'architecture complète.
          </p>
        </div>

        {/* Rail d'indexation tactique des 6 piliers */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {ECOSYSTEM_MODULES.map((mod, idx) => {
            const isCurrent = idx === activeIdx;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => selectIndex(idx)}
                className={cn(
                  "group relative inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-[12px] font-semibold transition-all duration-300",
                  isCurrent
                    ? "border-[#C96442] bg-[#141413] text-[#FAF9F5] dark:bg-[#FAF9F5] dark:text-[#141413] shadow-[0_12px_28px_-10px_rgba(201,100,66,0.55)] scale-[1.03]"
                    : "border-[#D8D3C8] dark:border-white/15 bg-white/85 dark:bg-[#16181F]/85 text-[#575550] dark:text-white/70 hover:border-[#C96442] hover:text-[#141413] dark:hover:text-white"
                )}
              >
                <span
                  className={cn(
                    "font-mono text-[10px] font-bold",
                    isCurrent ? "text-[#C96442]" : "text-[#8A867E]"
                  )}
                >
                  {mod.num}
                </span>
                <span>{mod.shortTitle}</span>
              </button>
            );
          })}
        </div>

        {/* Scène Orbitale 3D à Profondeur & Apparitions / Disparitions */}
        <div
          className="relative h-[520px] sm:h-[470px] w-full flex items-center justify-center"
          style={{ perspective: "1650px" }}
        >
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Pilier précédent"
            className="absolute left-0 sm:left-2 z-40 flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#141413]/20 dark:border-white/20 bg-[#FAF9F5]/95 dark:bg-[#16181F]/95 text-[#141413] dark:text-white shadow-xl hover:bg-[#C96442] hover:text-white hover:border-[#C96442] transition-all active:scale-95"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={handleNext}
            aria-label="Pilier suivant"
            className="absolute right-0 sm:right-2 z-40 flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#141413]/20 dark:border-white/20 bg-[#FAF9F5]/95 dark:bg-[#16181F]/95 text-[#141413] dark:text-white shadow-xl hover:bg-[#C96442] hover:text-white hover:border-[#C96442] transition-all active:scale-95"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {ECOSYSTEM_MODULES.map((item, idx) => {
            const Icon = item.icon;
            const diff = getCircularOffset(idx, activeIdx, total);
            const absDiff = Math.abs(diff);

            const isCenter = diff === 0;
            const isNear = absDiff === 1;
            const isFar = absDiff === 2;
            const isHidden = absDiff >= 3;

            const tx = isCenter
              ? "0%"
              : isNear
              ? `${diff * 62}%`
              : isFar
              ? `${diff * 98}%`
              : "0%";
            const ty = isCenter ? "0px" : isNear ? "14px" : "30px";
            const tz = isCenter
              ? "36px"
              : isNear
              ? "-165px"
              : isFar
              ? "-340px"
              : "-480px";
            const ry = isCenter
              ? `${cardTilt.ry}deg`
              : isNear
              ? `${diff * -26}deg`
              : isFar
              ? `${diff * -42}deg`
              : "0deg";
            const rx = isCenter ? `${cardTilt.rx}deg` : "4deg";
            const scale = isCenter ? 1 : isNear ? 0.82 : isFar ? 0.64 : 0.45;
            const opacity = isCenter ? 1 : isNear ? 0.72 : isFar ? 0.28 : 0;

            return (
              <article
                key={item.id}
                onClick={() => {
                  if (!isCenter) selectIndex(idx);
                }}
                style={{
                  transform: `translate3d(${tx}, ${ty}, ${tz}) scale(${scale}) rotateY(${ry}) rotateX(${rx})`,
                  opacity,
                  zIndex: isCenter ? 30 : isNear ? 20 : isFar ? 10 : 0,
                  pointerEvents: isHidden ? "none" : "auto",
                  clipPath: isHidden
                    ? "inset(18% 18% 18% 18% round 24px)"
                    : "inset(0% 0% 0% 0% round 24px)",
                  transition: isCenter
                    ? "transform 0.22s ease-out, opacity 0.55s cubic-bezier(0.16, 1, 0.3, 1), clip-path 0.6s cubic-bezier(0.16, 1, 0.3, 1)"
                    : "transform 0.85s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.65s ease, clip-path 0.65s ease",
                }}
                className={cn(
                  "absolute w-[calc(100%-3.5rem)] sm:w-full max-w-[560px]",
                  !isCenter && "cursor-pointer"
                )}
              >
                <div
                  className={cn(
                    "relative overflow-hidden rounded-[24px] border p-6 sm:p-7 transition-colors duration-300",
                    isCenter
                      ? "border-[#141413]/20 dark:border-white/20 bg-white/96 dark:bg-[#15171E]/96 shadow-[0_38px_90px_-24px_rgba(15,18,28,0.34),0_0_0_1px_rgba(201,100,66,0.28)]"
                      : "border-[#D8D3C8] dark:border-white/12 bg-[#FAF8F4]/90 dark:bg-[#12141A]/90 shadow-xl hover:border-[#C96442]/60"
                  )}
                >
                  {isCenter && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-50 dark:opacity-35"
                      style={{
                        background: `radial-gradient(420px circle at ${cardTilt.gx}% ${cardTilt.gy}%, rgba(201,100,66,0.12), transparent 62%)`,
                      }}
                    />
                  )}

                  {/* Bandeau technique supérieur */}
                  <div className="relative z-10 flex items-center justify-between gap-3 border-b border-[#EAE5DC] dark:border-white/10 pb-4 mb-5">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-xl border transition-colors",
                          isCenter
                            ? "border-[#C96442] bg-[#C96442] text-white"
                            : "border-[#C96442]/35 bg-[#C96442]/10 text-[#C96442]"
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="text-left">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#C96442] block">
                          {item.badge}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#6E6B64] dark:text-white/55">
                          PILIER {item.num} • {item.metricValue} —{" "}
                          {item.metricLabel}
                        </span>
                      </div>
                    </div>

                    <span className="hidden sm:inline-flex font-mono text-2xl font-light text-[#141413]/18 dark:text-white/18">
                      {item.num}
                    </span>
                  </div>

                  {/* Corps éditorial */}
                  <div className="relative z-10 space-y-2.5 text-left">
                    <h3 className="dawjang-editorial-serif text-2xl sm:text-[27px] text-[#141413] dark:text-[#FAF9F5] leading-[1.12]">
                      {item.title}
                    </h3>
                    <p className="text-[13.5px] font-semibold text-[#C96442] leading-snug">
                      {item.subtitle}
                    </p>
                    <p className="text-[13px] text-[#575550] dark:text-white/75 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  {/* Bandeau de preuve ou Carte Membre */}
                  {item.id === "eco-membre" ? (
                    <div className="relative z-10 mt-5 rounded-xl border border-amber-500/40 bg-[#141312] text-white p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <DawJangDragonIcon className="h-7 w-7 text-white" />
                        <div>
                          <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-amber-400 block">
                            CARTE MEMBRE OFFICIELLE
                          </span>
                          <span className="dawjang-editorial-serif text-[15px] text-white">
                            Sceau Napoléon • 30 Distinctions
                          </span>
                        </div>
                      </div>
                      <PlanTierIconBadge tier="MAJOR" size="md" />
                    </div>
                  ) : (
                    <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-2 mt-5">
                      {item.highlights.map((h, hIdx) => (
                        <div
                          key={h}
                          style={{
                            opacity: isCenter ? 1 : 0.65,
                            transform: isCenter
                              ? "translateY(0)"
                              : "translateY(6px)",
                            transition: `all 0.45s cubic-bezier(0.16, 1, 0.3, 1) ${
                              hIdx * 60
                            }ms`,
                          }}
                          className="rounded-xl border border-[#EAE5DC] dark:border-white/10 bg-[#FAF9F5] dark:bg-white/[0.03] p-2.5 text-[11.5px] font-medium text-[#141413] dark:text-white/90 flex items-start gap-1.5"
                        >
                          <Check className="h-3.5 w-3.5 text-[#C96442] shrink-0 mt-0.5" />
                          <span className="leading-snug">{h}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Pied d'action */}
                  <div className="relative z-10 mt-6 pt-4 border-t border-[#EAE5DC] dark:border-white/10 flex items-center justify-between gap-3">
                    <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#6E6B64] dark:text-white/50 truncate">
                      {item.sculptureName}
                    </span>

                    {isCenter ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(item.route);
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#141413] dark:bg-[#C96442] hover:bg-[#C96442] dark:hover:bg-[#b55535] text-white px-4 py-2.5 text-[12.5px] font-semibold transition-all hover:-translate-y-0.5 shrink-0"
                      >
                        <span>{item.ctaLabel}</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] font-semibold text-[#C96442] shrink-0">
                        Sélectionner →
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Ecosystem3DStage;
