import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

interface TransformExample {
  id: string;
  tabLabel: string;
  rawSourceTitle: string;
  rawBefore: string;
  rawStrike: string;
  rawCore: string;
  rawStrike2: string;
  outputBadge: string;
  outputTitle: string;
  outputPoints: string[];
  outputFooter: string;
}

const TRANSFORM_EXAMPLES: TransformExample[] = [
  {
    id: "poly-to-qcm",
    tabLabel: "Polycopié -> QCM Faculté",
    rawSourceTitle: "Extrait brut · Polycopié Cardiologie p. 14",
    rawBefore: "Comme nous l'avons rappelé lors du cours introductif,",
    rawStrike: "il convient de noter en guise de transition générale que",
    rawCore:
      "le rétrécissement mitral est qualifié de serré dès que la surface mitrale devient inférieure à 1,5 cm², et la fibrillation atriale supprime le renforcement présystolique.",
    rawStrike2: "En conclusion, le pronostic dépendra du suivi global.",
    outputBadge: "Censure UCAD · Généré en 4 s",
    outputTitle:
      "Quelle proposition concernant le rétrécissement mitral serré est inexacte ?",
    outputPoints: [
      "A. Surface valvulaire mitrale inférieure à 1,5 cm² (Vrai)",
      "B. Disparition complète du roulement en fibrillation atriale (Faux - intrus ciblé)",
      "C. Disparition isolée du renforcement présystolique en FA (Vrai)",
    ],
    outputFooter: "Conclusion généraliste écartée automatiquement",
  },
  {
    id: "annale-to-style",
    tabLabel: "Annales -> Style du Professeur",
    rawSourceTitle: "Analyse de 3 sujets d'Hématologie FMPO",
    rawBefore: "Sujets 2023-2025 détectés :",
    rawStrike: "format générique QCU simple écarté,",
    rawCore:
      "signature extraite : 40 % Groupage optique (A=1,2,3 · B=1,3 · C=2,4 · D=4), 35 % Censure sur seuils d'hémogramme, 25 % Cas cliniques.",
    rawStrike2: "aucun hors-programme autorisé.",
    outputBadge: "Profil docimologique verrouillé",
    outputTitle:
      "Série calibrée sur votre cours de LLC avec la forme exacte de l'enseignant",
    outputPoints: [
      "Fond médical : 100 % issu de votre cours de Leucémie Lymphoïde Chronique",
      "Forme & pièges : proportions exactes des annales d'hématologie uploadées",
      "Barème optique UCAD respecté sans altération lors du mélange",
    ],
    outputFooter: "Séparation stricte Fond = Cours / Forme = Annales",
  },
  {
    id: "error-to-fsrs",
    tabLabel: "Erreur -> Ancrage FSRS-6",
    rawSourceTitle: "Session d'entraînement · Chapitre 2 terminé",
    rawBefore: "Résultat du bloc : 17 bonnes réponses,",
    rawStrike: "inutile de régénérer les 17 notions déjà acquises,",
    rawCore:
      "3 erreurs détectées sur la pentade de Reynolds, la CTFT et le seuil de VGM : planification immédiate dans la file FSRS-6.",
    rawStrike2: "zéro répétition stérile du chapitre 1.",
    outputBadge: "Mémoire long terme FSRS-6",
    outputTitle:
      "Seules vos 3 fragilités reviennent au moment précis avant l'oubli",
    outputPoints: [
      "Échec en révision : maintien immédiat dans le compteur du jour (J+0)",
      "Validation franche : sortie immédiate du compteur vers J+1 puis J+6",
      "Économie maximale de temps de révision et de crédits IA",
    ],
    outputFooter: "Synchronisation locale et cloud instantanée",
  },
];

/**
 * Section 3: Wispr Flow AI-inspired scroll-morphing chapter ([data-corners="72"]).
 * Combines:
 * 1) Dual-track SVG <textPath> velocity contrast (straight passive reading vs curved S-wave DawJang flow)
 * 2) Live real-time auto-editing transformation stage (raw messy polycopié -> crisp exam asset).
 */
export const WisprFlowSpeedSection: React.FC = () => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % TRANSFORM_EXAMPLES.length);
    }, 6200);
    return () => window.clearInterval(timer);
  }, [paused]);

  const current = TRANSFORM_EXAMPLES[activeIdx];

  return (
    <section
      id="flux-wispr"
      className="py-6 sm:py-10"
      aria-label="Comparaison de vitesse et transformation en direct"
    >
      <div
        data-corners="72"
        className="dj-wispr-stage mx-auto w-full px-5 sm:px-10 py-20 sm:py-28 overflow-hidden"
      >
        <div className="mx-auto max-w-6xl space-y-16">
          {/* Header inspired by Wispr Flow's "4x faster than typing" contrast */}
          <div className="text-center max-w-2xl mx-auto space-y-4">
            <h2 className="dj-display text-[40px] sm:text-[58px] leading-[1.03] text-[var(--dj-forest-cream)]">
              4x plus ciblé{" "}
              <span className="dj-display-italic text-[#8CE9BE]">
                que la relecture passive.
              </span>
            </h2>
            <p className="text-[16.5px] leading-[1.65] text-[var(--dj-forest-cream)]/80">
              Ne passez plus vos nuits à relire 90 pages linéaires. DawJang
              isole chaque fait testable, écarte le remplissage et vous met
              immédiatement face aux questions qui tombent.
            </p>
          </div>

          {/* Part A: Wispr Flow Dual SVG <textPath> Stream Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Passive Reading Track (Slow straight path) */}
            <div className="dj-wispr-track-card p-5 sm:p-7 flex flex-col justify-between gap-5 sm:gap-6">
              <div className="flex items-start sm:items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] sm:text-[14px] font-medium text-[var(--dj-forest-cream)]/65">
                    Polycopié relu sans filtre
                  </div>
                  <div className="text-[20px] sm:text-[24px] font-semibold text-[var(--dj-forest-cream)]/85">
                    Lecture linéaire
                  </div>
                </div>
                <span className="font-mono-metric text-[12.5px] sm:text-[14px] font-semibold text-[var(--dj-forest-cream)]/60 whitespace-nowrap shrink-0">
                  Rétention ~22 %
                </span>
              </div>

              <div className="w-full overflow-hidden py-2 sm:py-3">
                {/* Desktop/Tablet SVG */}
                <svg
                  viewBox="0 0 920 68"
                  className="hidden sm:block w-full h-[56px]"
                  aria-hidden="true"
                >
                  <path
                    id="dj-straight-path"
                    d="M 0 38 H 2200"
                    fill="none"
                    stroke="rgba(250, 248, 236, 0.12)"
                    strokeWidth="1"
                  />
                  <text
                    fill="rgba(250, 248, 236, 0.45)"
                    fontSize="15"
                    fontWeight="500"
                  >
                    <textPath href="#dj-straight-path" startOffset="0%">
                      Relire 90 pages à 1 h du matin · Surligner tout le chapitre sans hiérarchie · Oublier les seuils biologiques la veille du partiel · Relire 90 pages à 1 h du matin · Surligner tout le chapitre ·
                      <animate
                        attributeName="startOffset"
                        from="0%"
                        to="-45%"
                        dur="38s"
                        repeatCount="indefinite"
                      />
                    </textPath>
                  </text>
                </svg>

                {/* Mobile SVG calibrated viewBox so text stays crisp 13.5px on 320px-375px phones */}
                <svg
                  viewBox="0 0 420 56"
                  className="block sm:hidden w-full h-[46px]"
                  aria-hidden="true"
                >
                  <path
                    id="dj-straight-path-mob"
                    d="M 0 32 H 1600"
                    fill="none"
                    stroke="rgba(250, 248, 236, 0.14)"
                    strokeWidth="1"
                  />
                  <text
                    fill="rgba(250, 248, 236, 0.5)"
                    fontSize="14"
                    fontWeight="500"
                  >
                    <textPath href="#dj-straight-path-mob" startOffset="0%">
                      Relire 90 pages sans filtre · Surligner tout le cours · Oublier les seuils la veille · Relire 90 pages sans filtre ·
                      <animate
                        attributeName="startOffset"
                        from="0%"
                        to="-50%"
                        dur="24s"
                        repeatCount="indefinite"
                      />
                    </textPath>
                  </text>
                </svg>
              </div>
            </div>

            {/* Active DawJang Flow Track (Fast luminous S-curve <textPath>) */}
            <div className="dj-wispr-track-card is-fast p-5 sm:p-7 flex flex-col justify-between gap-5 sm:gap-6">
              <div className="flex items-start sm:items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] sm:text-[14px] font-medium text-[#8CE9BE]">
                    Rappel actif calibré faculté
                  </div>
                  <div className="text-[20px] sm:text-[24px] font-semibold text-[var(--dj-forest-cream)]">
                    Flux DawJang
                  </div>
                </div>
                <span className="rounded-full bg-[#8CE9BE]/20 border border-[#8CE9BE]/40 px-3 py-1 font-mono-metric text-[12px] sm:text-[13px] font-semibold text-[#8CE9BE] whitespace-nowrap shrink-0">
                  4x plus rapide
                </span>
              </div>

              <div className="w-full overflow-hidden py-1">
                {/* Desktop/Tablet S-curve */}
                <svg
                  viewBox="0 0 928 84"
                  className="hidden sm:block w-full h-[68px]"
                  aria-hidden="true"
                >
                  <path
                    id="dj-scurve-path"
                    d="M 0 68 C 216 68, 284 12, 466 12 C 648 12, 652 68, 928 68 C 1144 68, 1212 12, 1394 12 C 1576 12, 1580 68, 1856 68"
                    fill="none"
                    stroke="rgba(140, 233, 190, 0.25)"
                    strokeWidth="2"
                  />
                  <text
                    fill="#FAF8EC"
                    fontSize="15.5"
                    fontWeight="600"
                  >
                    <textPath href="#dj-scurve-path" startOffset="0%">
                      Censure A-E · Groupage optique UCAD · Fiches par objectifs · Clonage du style d&apos;annales · Reprise ciblée FSRS-6 · Censure A-E · Groupage optique UCAD · Fiches par objectifs · Clonage du style d&apos;annales ·
                      <animate
                        attributeName="startOffset"
                        from="0%"
                        to="-50%"
                        dur="15s"
                        repeatCount="indefinite"
                      />
                    </textPath>
                  </text>
                </svg>

                {/* Mobile S-curve calibrated viewBox so text stays crisp 14px on phones */}
                <svg
                  viewBox="0 0 420 72"
                  className="block sm:hidden w-full h-[58px]"
                  aria-hidden="true"
                >
                  <path
                    id="dj-scurve-path-mob"
                    d="M 0 56 C 95 56, 130 12, 210 12 C 290 12, 315 56, 420 56 C 515 56, 550 12, 630 12 C 710 12, 735 56, 840 56"
                    fill="none"
                    stroke="rgba(140, 233, 190, 0.28)"
                    strokeWidth="2"
                  />
                  <text
                    fill="#FAF8EC"
                    fontSize="14.5"
                    fontWeight="600"
                  >
                    <textPath href="#dj-scurve-path-mob" startOffset="0%">
                      Censure A-E · Groupage UCAD · Fiches objectifs · Clonage annales · FSRS-6 · Censure A-E · Groupage UCAD ·
                      <animate
                        attributeName="startOffset"
                        from="0%"
                        to="-50%"
                        dur="12s"
                        repeatCount="indefinite"
                      />
                    </textPath>
                  </text>
                </svg>
              </div>
            </div>
          </div>

          {/* Part B: Wispr Flow Real-Time Auto-Editing & Structuring Stage */}
          <div
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            className="rounded-3xl border border-white/15 bg-black/20 p-5 sm:p-8 space-y-7"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 text-[14px] font-medium text-[#8CE9BE]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Transmutation automatique du cours en direct</span>
              </div>

              <div className="flex flex-wrap gap-2">
                {TRANSFORM_EXAMPLES.map((ex, idx) => {
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      className={`h-9 px-3.5 rounded-full text-[13px] font-semibold transition-colors ${
                        active
                          ? "bg-[#FAF8EC] text-[#0D382B]"
                          : "bg-white/10 text-[#FAF8EC]/75 hover:bg-white/15 hover:text-[#FAF8EC]"
                      }`}
                    >
                      {ex.tabLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
              >
                {/* Left: Raw Source with automatic strikethrough of filler & highlight of medical core */}
                <div className="lg:col-span-5 rounded-2xl border border-white/12 bg-white/[0.04] p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <span className="font-mono-metric text-[12px] text-[#FAF8EC]/60">
                    {current.rawSourceTitle}
                  </span>
                  <p className="text-[15px] leading-[1.7] text-[#FAF8EC]/80">
                    <span>{current.rawBefore} </span>
                    <span className="line-through decoration-[#F87171]/80 text-[#FAF8EC]/35">
                      {current.rawStrike}
                    </span>{" "}
                    <span className="rounded bg-[#8CE9BE]/20 px-1.5 py-0.5 text-[#FAF8EC] font-medium">
                      {current.rawCore}
                    </span>{" "}
                    <span className="line-through decoration-[#F87171]/80 text-[#FAF8EC]/35">
                      {current.rawStrike2}
                    </span>
                  </p>
                  <span className="text-[12.5px] text-[#FAF8EC]/55">
                    Bruit rédactionnel filtré · Noyau médical conservé à 100 %
                  </span>
                </div>

                {/* Center animated vector bridge */}
                <div className="lg:col-span-1 flex items-center justify-center">
                  <div className="h-10 w-10 rounded-full bg-[#8CE9BE]/20 border border-[#8CE9BE]/45 flex items-center justify-center text-[#8CE9BE]">
                    <ArrowRight className="h-5 w-5 rotate-90 lg:rotate-0" aria-hidden="true" />
                  </div>
                </div>

                {/* Right: Polished DawJang Studio Output */}
                <div className="lg:col-span-6 rounded-2xl bg-[#FAF8EC] text-[#121615] p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-[#E6F0EB] px-3 py-1 font-mono-metric text-[11.5px] sm:text-[12px] font-semibold text-[#0D382B] whitespace-nowrap">
                      {current.outputBadge}
                    </span>
                    <Link
                      to="/qcm"
                      className="text-[13px] font-semibold text-[#14533E] whitespace-nowrap hover:underline"
                    >
                      Tester sur mon cours
                    </Link>
                  </div>

                  <h3 className="text-[17px] sm:text-[18.5px] font-semibold leading-[1.4] text-[#121615]">
                    {current.outputTitle}
                  </h3>

                  <ul className="space-y-2 text-[14px] text-[#2A312E]">
                    {current.outputPoints.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5">
                        <Check
                          className="h-4 w-4 text-[#14533E] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-3 border-t border-black/10 text-[12.5px] font-medium text-[#505754]">
                    {current.outputFooter}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
};

export default WisprFlowSpeedSection;
