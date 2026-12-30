import type { GenerationJobKind } from "@/contexts/GenerationTrackerContext";

export interface OrbEnginePreset {
  kind: GenerationJobKind;
  shortLabel: string;
  doneCtaLabel: string;
  earlyCtaLabel?: string;
  /** Couleur du tracé SVG et du favicon (lisible sur clair et sombre) */
  accentHex: string;
  /** Fond du CTA actif calibré WCAG AA (>= 4.5:1 avec texte blanc) */
  ctaBgHex: string;
  /** Couleur de validation sur les tracés SVG */
  completedHex: string;
  /** Fond du CTA terminé calibré WCAG AA (>= 4.5:1 avec texte blanc) */
  completedCtaHex: string;
  /** Classe Tailwind du libellé moteur dans le micro-dock */
  badgeTextClass: string;
  /** Bordure de l'orbe au survol */
  hoverBorderClass: string;
  /** Jalons affichés en micro-frise dans le dock (ex. Résumé) */
  milestones?: [string, string, string];
}

export const ORB_ENGINE_PRESETS: Record<GenerationJobKind, OrbEnginePreset> = {
  qcm: {
    kind: "qcm",
    shortLabel: "QCM",
    doneCtaLabel: "Ouvrir la série",
    earlyCtaLabel: "Commencer",
    accentHex: "#D96B43",
    ctaBgHex: "#B54B27",
    completedHex: "#10B981",
    completedCtaHex: "#047857",
    badgeTextClass: "text-[#C25731] dark:text-[#F08C67]",
    hoverBorderClass: "hover:border-[#D96B43]/50",
  },
  summary: {
    kind: "summary",
    shortLabel: "Résumé",
    doneCtaLabel: "Lire la synthèse",
    accentHex: "#157355",
    ctaBgHex: "#157355",
    completedHex: "#10B981",
    completedCtaHex: "#047857",
    badgeTextClass: "text-[#14533E] dark:text-[#34D399]",
    hoverBorderClass: "hover:border-[#157355]/50",
    milestones: ["Source", "Plan", "Synthèse"],
  },
  exam: {
    kind: "exam",
    shortLabel: "Examen Blanc",
    doneCtaLabel: "Entrer en salle",
    accentHex: "#B48A3E",
    ctaBgHex: "#8A6218",
    completedHex: "#10B981",
    completedCtaHex: "#047857",
    badgeTextClass: "text-[#9A7126] dark:text-[#E5B95C]",
    hoverBorderClass: "hover:border-[#B48A3E]/55",
  },
  flashcards: {
    kind: "flashcards",
    shortLabel: "Flashcards",
    doneCtaLabel: "Valider les fiches",
    accentHex: "#2563EB",
    ctaBgHex: "#1D4ED8",
    completedHex: "#10B981",
    completedCtaHex: "#047857",
    badgeTextClass: "text-[#1D4ED8] dark:text-[#60A5FA]",
    hoverBorderClass: "hover:border-[#2563EB]/50",
  },
  smart_flashcards: {
    kind: "smart_flashcards",
    shortLabel: "Smart Cards",
    doneCtaLabel: "Lancer la session",
    accentHex: "#EA580C",
    ctaBgHex: "#C2410C",
    completedHex: "#10B981",
    completedCtaHex: "#047857",
    badgeTextClass: "text-[#C2410C] dark:text-[#FB923C]",
    hoverBorderClass: "hover:border-[#EA580C]/50",
  },
};
