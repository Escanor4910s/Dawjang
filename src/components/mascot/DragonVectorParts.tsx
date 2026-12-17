// src/components/mascot/DragonVectorParts.tsx
// Pièces vectorielles du dragon DawJang : un seul langage graphique (aplats + contour
// vert très sombre, à la Duolingo) à la place des 13 bitmaps générés, qui ne s'emboîtaient pas.
// Toutes les coordonnées sont locales à l'articulation (épaule, hanche…) : GSAP pivote autour
// des mêmes points qu'avant, et les accessoires sont des ENFANTS de la main qui les tient.

import React from "react";

export const INK = "#0E3B28";
const GREEN = "#28BE80";
const GREEN_DARK = "#1F9A68";
const GREEN_LIGHT = "#52E5A8";
const BELLY = "#F6E7B4";
const BELLY_LINE = "#D8C27E";
const GOLD = "#F5BD41";
const GOLD_DARK = "#C98E1A";

/** Tube à contour : trait sombre large sous un trait de couleur (bras, queue). */
function Tube({ d, width, fill = GREEN }: { d: string; width: number; fill?: string }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={INK} strokeWidth={width + 8} />
      <path d={d} stroke={fill} strokeWidth={width} />
    </g>
  );
}

function Hand({ cx, cy, r = 14 }: { cx: number; cy: number; r?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={GREEN} stroke={INK} strokeWidth={4} />
      <path
        d={`M ${cx - 5} ${cy + r - 4} L ${cx - 5} ${cy + r + 3} M ${cx + 4} ${cy + r - 4} L ${cx + 4} ${cy + r + 3}`}
        stroke={INK}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <ellipse cx={cx - 4} cy={cy - 5} rx={4.5} ry={3} fill="#fff" opacity={0.35} />
    </g>
  );
}

const WING_PATH =
  "M 0 0 C 10 -50 40 -92 96 -112 C 84 -88 94 -74 112 -64 C 92 -62 84 -48 90 -30 C 70 -40 50 -34 40 -16 C 30 -22 14 -14 0 0 Z";

function Wing({ fill }: { fill: string }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d={WING_PATH} fill={fill} stroke={INK} strokeWidth={4} />
      <path
        d="M 0 0 L 96 -112 M 0 0 L 112 -64 M 0 0 L 90 -30"
        fill="none"
        stroke={INK}
        strokeWidth={2.6}
        opacity={0.5}
      />
    </g>
  );
}

/** Aile lointaine : origine = épaule droite. S'ouvre vers le haut-droite. */
export const FarWingShape: React.FC = () => <Wing fill={GREEN_DARK} />;

/** Aile avant : origine = épaule gauche. Miroir de l'aile lointaine, plus claire. */
export const NearWingShape: React.FC = () => (
  <g transform="scale(-1 1)">
    <Wing fill="#3BCB8F" />
  </g>
);

/** Queue : origine = base de la queue, s'enroule vers le haut à gauche, pointe en spatule dorée. */
export const TailShape: React.FC = () => (
  <g>
    <Tube d="M 4 -4 C -44 14 -92 0 -108 -48" width={22} />
    <path
      d="M -108 -50 L -128 -78 L -94 -76 Z"
      fill={GOLD}
      stroke={INK}
      strokeWidth={4}
      strokeLinejoin="round"
    />
  </g>
);

/** Torse + pattes + ventre. Origine = centre du torse (0,0). Plage y : -96 → 122. */
export const TorsoShape: React.FC = () => (
  <g strokeLinejoin="round" strokeLinecap="round">
    {/* pointes dorsales, derrière le corps */}
    {[-52, -8, 36].map((y) => (
      <path
        key={y}
        d={`M -58 ${y} L -86 ${y + 12} L -60 ${y + 28} Z`}
        fill={GOLD}
        stroke={INK}
        strokeWidth={3.6}
      />
    ))}
    {/* pieds */}
    <ellipse cx={-34} cy={112} rx={27} ry={13} fill={GREEN_DARK} stroke={INK} strokeWidth={4} />
    <ellipse cx={36} cy={112} rx={27} ry={13} fill={GREEN_DARK} stroke={INK} strokeWidth={4} />
    <path d="M -50 118 L -50 124 M -38 120 L -38 126 M 24 120 L 24 126 M 38 118 L 38 124 M 50 112 L 55 116" stroke={INK} strokeWidth={3} fill="none" />
    {/* corps */}
    <path
      d="M -62 -70 Q -80 20 -58 88 Q -40 116 0 116 Q 40 116 58 88 Q 80 20 62 -70 Q 0 -98 -62 -70 Z"
      fill={GREEN}
      stroke={INK}
      strokeWidth={4.4}
    />
    <path d="M -50 -54 Q -62 10 -46 70" fill="none" stroke="#fff" strokeWidth={5} opacity={0.2} />
    {/* ventre */}
    <ellipse cx={4} cy={26} rx={38} ry={66} fill={BELLY} stroke={INK} strokeWidth={3} />
    {[-22, 4, 30, 56].map((y) => (
      <path key={y} d={`M -26 ${y} Q 4 ${y + 9} 34 ${y}`} fill="none" stroke={BELLY_LINE} strokeWidth={2.6} />
    ))}
  </g>
);

/**
 * Tête 3/4 tournée vers la droite. Origine = pivot de la tête.
 * Yeux, bouche et sourcils sont posés par-dessus par le Puppet (mêmes coordonnées qu'avant).
 */
export const HeadShape: React.FC = () => (
  <g strokeLinejoin="round" strokeLinecap="round">
    {/* cornes */}
    <path d="M -58 -74 Q -82 -112 -64 -144 Q -44 -110 -30 -86 Z" fill={GOLD} stroke={INK} strokeWidth={4} />
    <path d="M 52 -80 Q 80 -114 70 -146 Q 46 -112 28 -86 Z" fill={GOLD} stroke={INK} strokeWidth={4} />
    {/* ouïe arrière */}
    <path d="M -80 -44 L -122 -28 L -86 -10 Z" fill={GOLD} stroke={INK} strokeWidth={4} />
    {/* crâne */}
    <ellipse cx={4} cy={-14} rx={88} ry={78} fill={GREEN} stroke={INK} strokeWidth={4.4} />
    <path d="M -56 -64 Q -26 -84 6 -80" fill="none" stroke="#fff" strokeWidth={6} opacity={0.22} />
    {/* museau */}
    <ellipse cx={62} cy={28} rx={40} ry={34} fill={GREEN_LIGHT} stroke={INK} strokeWidth={4} />
    <ellipse cx={90} cy={12} rx={3.4} ry={4.6} fill={INK} />
    <ellipse cx={76} cy={10} rx={3} ry={4.2} fill={INK} />
    {/* joue */}
    <ellipse cx={14} cy={30} rx={13} ry={8} fill="#F27D82" opacity={0.55} />
  </g>
);

/** Bras avant : origine = épaule. `held` = accessoire dessiné entre le bras et le poing. */
export const NearArmShape: React.FC<{ held?: React.ReactNode }> = ({ held }) => (
  <g>
    <Tube d="M 2 2 Q -10 30 4 52" width={22} />
    {held}
    <Hand cx={4} cy={58} />
  </g>
);

/** Bras lointain : origine = épaule droite. */
export const FarArmShape: React.FC = () => (
  <g>
    <Tube d="M 0 2 Q 20 16 28 40" width={20} fill={GREEN_DARK} />
    <Hand cx={30} cy={46} r={13} />
  </g>
);

/** Bras tendu vers l'embouchure de la trompette (remplace le bras lointain). */
export const TrumpetArm: React.FC = () => (
  <g>
    <Tube d="M 54 -18 Q 92 -20 96 -64" width={20} fill={GREEN_DARK} />
    <Hand cx={97} cy={-68} r={13} />
  </g>
);

export const ScarfShape: React.FC = () => (
  <g strokeLinejoin="round">
    <path d="M -66 -2 Q 0 26 66 -2 L 66 16 Q 0 44 -66 16 Z" fill="#C96442" stroke={INK} strokeWidth={4} />
    <path d="M 30 28 L 52 66 L 30 58 L 20 74 L 18 34 Z" fill="#C96442" stroke={INK} strokeWidth={4} />
    <path d="M -50 6 Q 0 28 50 6" fill="none" stroke="#fff" strokeWidth={3} opacity={0.35} />
  </g>
);

/** Médaillon de poitrail (stade 2+). */
export const ChestGem: React.FC = () => (
  <g>
    <circle cx={0} cy={0} r={13} fill={GOLD} stroke={INK} strokeWidth={2.4} />
    <polygon points="0,-11 8.5,0 0,11 -8.5,0" fill={GREEN_LIGHT} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
    <polygon points="-2,-6 2,-2 -2,1" fill="#fff" opacity={0.65} />
  </g>
);

export const StethoscopeShape: React.FC = () => (
  <g fill="none" strokeLinecap="round">
    <path d="M -40 0 Q -46 62 6 66 Q 58 62 52 0" stroke={INK} strokeWidth={8} />
    <path d="M -40 0 Q -46 62 6 66 Q 58 62 52 0" stroke="#64748B" strokeWidth={4} />
    <circle cx={6} cy={70} r={10} fill="#CBD5E1" stroke={INK} strokeWidth={3.4} />
    <circle cx={6} cy={70} r={4} fill="#64748B" />
  </g>
);

export const CrownShape: React.FC = () => (
  <g strokeLinejoin="round">
    <path d="M -46 30 L -50 -22 L -24 2 L 0 -34 L 24 2 L 50 -22 L 46 30 Z" fill={GOLD} stroke={INK} strokeWidth={4} />
    <rect x={-46} y={20} width={92} height={10} fill={GOLD_DARK} stroke={INK} strokeWidth={3} />
    <circle cx={0} cy={8} r={6} fill="#E5484D" stroke={INK} strokeWidth={2.4} />
    <circle cx={-26} cy={12} r={4} fill={GREEN_LIGHT} stroke={INK} strokeWidth={2} />
    <circle cx={26} cy={12} r={4} fill={GREEN_LIGHT} stroke={INK} strokeWidth={2} />
  </g>
);

/** Trophée tenu : centré sur le poing (0,0 = main du bras avant, voir NearArmShape). */
export const HeldTrophy: React.FC = () => (
  <g transform="translate(4 12) scale(1.15)" strokeLinejoin="round" strokeLinecap="round">
    <path d="M -22 -16 Q -38 -16 -32 -2 Q -27 8 -17 8" fill="none" stroke={INK} strokeWidth={8} />
    <path d="M -22 -16 Q -38 -16 -32 -2 Q -27 8 -17 8" fill="none" stroke={GOLD} strokeWidth={4} />
    <path d="M 22 -16 Q 38 -16 32 -2 Q 27 8 17 8" fill="none" stroke={INK} strokeWidth={8} />
    <path d="M 22 -16 Q 38 -16 32 -2 Q 27 8 17 8" fill="none" stroke={GOLD} strokeWidth={4} />
    <path d="M -22 -28 L 22 -28 Q 22 12 0 18 Q -22 12 -22 -28 Z" fill={GOLD} stroke={INK} strokeWidth={4} />
    <path d="M -14 -22 Q -15 4 -4 12" fill="none" stroke="#fff" strokeWidth={4} opacity={0.55} />
    <rect x={-5} y={18} width={10} height={14} fill={GOLD_DARK} stroke={INK} strokeWidth={3.4} />
    <rect x={-16} y={32} width={32} height={9} rx={2} fill={GOLD} stroke={INK} strokeWidth={3.6} />
  </g>
);

export const HeldChecklist: React.FC = () => (
  <g transform="translate(4 14) rotate(-6) scale(1.1)" strokeLinejoin="round" strokeLinecap="round">
    <rect x={-24} y={-36} width={48} height={62} rx={6} fill="#FFFBEF" stroke={INK} strokeWidth={4} />
    <rect x={-10} y={-42} width={20} height={11} rx={3} fill={GOLD} stroke={INK} strokeWidth={3.4} />
    {[-18, -4, 10].map((y) => (
      <g key={y}>
        <path d={`M -17 ${y} L -13 ${y + 4} L -6 ${y - 4}`} fill="none" stroke={GREEN} strokeWidth={3} />
        <path d={`M 0 ${y} L 16 ${y}`} stroke="#94A3B8" strokeWidth={3} />
      </g>
    ))}
  </g>
);

/** Trompette portée à la bouche (coordonnées corps, embouchure ≈ (56,-64)). */
export const TrumpetShape: React.FC = () => (
  <g strokeLinejoin="round" strokeLinecap="round">
    <path d="M 56 -64 L 112 -72" stroke={INK} strokeWidth={14} />
    <path d="M 56 -64 L 112 -72" stroke={GOLD} strokeWidth={7} />
    <path d="M 108 -78 L 138 -100 Q 152 -72 138 -44 L 108 -66 Z" fill={GOLD} stroke={INK} strokeWidth={4} />
    <path d="M 118 -80 L 134 -90" stroke="#fff" strokeWidth={3} opacity={0.6} />
    {[72, 84, 96].map((x) => (
      <circle key={x} cx={x} cy={-64 - (x - 56) * 0.14 - 8} r={4} fill={GOLD_DARK} stroke={INK} strokeWidth={2.4} />
    ))}
  </g>
);
