// src/pages/Landing.tsx
import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  Check,
  CheckSquare,
  FileText,
  FileUp,
  Film,
  Layers,
  Mail,
  MessageCircle,
  Pause,
  Phone,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserAvatar } from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { HeroKineticBackdrop } from "@/components/landing/HeroKineticBackdrop";
import { Ecosystem3DStage } from "@/components/landing/Ecosystem3DStage";
import { cn } from "@/lib/utils";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
}

type StudioWorkbenchTab = "qcm" | "probabilities" | "flashcard" | "redacteur";
type DocimologyDemoMode = "censure" | "groupage" | "jumelage";

interface DemoQcmPayload {
  tag: string;
  title: string;
  stemBlocks?: string[];
  options: Array<{ id: string; label: string; text: string; isCorrect: boolean }>;
  explanation: string;
}

const HERO_QCM_DEMOS: Record<DocimologyDemoMode, DemoQcmPayload> = {
  censure: {
    tag: "QCM DE CENSURE • TROUVER L'INTRUS",
    title:
      "Toutes les propositions suivantes concernant le Rétrécissement Mitral (RM) sont exactes, SAUF UNE. Indiquez laquelle :",
    options: [
      {
        id: "c-a",
        label: "A",
        text: "Le roulement diastolique disparaît lors du passage en fibrillation atriale.",
        isCorrect: false,
      },
      {
        id: "c-b",
        label: "B",
        text: "Un RM est considéré comme serré lorsque la surface mitrale est supérieure à 2,5 cm².",
        isCorrect: true,
      },
      {
        id: "c-c",
        label: "C",
        text: "L'œdème aigu du poumon d'effort traduit le retentissement pulmonaire en amont.",
        isCorrect: false,
      },
      {
        id: "c-d",
        label: "D",
        text: "La commissurotomie mitrale percutanée est le traitement de choix sur valves souples.",
        isCorrect: false,
      },
    ],
    explanation:
      "Exact (Réponse B) : un RM est serré lorsque la surface mitrale descend en dessous de 1,5 cm².",
  },
  groupage: {
    tag: "QCM PAR GROUPAGE • COMBINAISONS 1, 2, 3, 4",
    title:
      "Parmi les propositions suivantes sur l'Anémie par carence en fer, cochez la combinaison juste :",
    stemBlocks: [
      "1. C'est une anémie microcytaire (VGM < 80 fL) et arégénérative.",
      "2. La ferritinémie basse est le signe biologique le plus précoce.",
      "3. La capacité totale de fixation de la transferrine est diminuée.",
      "4. La recherche d'un saignement digestif ou gynécologique est systématique.",
    ],
    options: [
      { id: "g-a", label: "A", text: "Propositions 1 + 2 + 3", isCorrect: false },
      { id: "g-b", label: "B", text: "Propositions 1 + 2 + 4", isCorrect: true },
      {
        id: "g-c",
        label: "C",
        text: "Propositions 2 + 3 seulement",
        isCorrect: false,
      },
      {
        id: "g-d",
        label: "D",
        text: "Toutes les propositions (1 + 2 + 3 + 4)",
        isCorrect: false,
      },
    ],
    explanation:
      "Combinaison B (1 + 2 + 4) : la proposition 3 est fausse car la capacité totale de fixation de la transferrine est augmentée.",
  },
  jumelage: {
    tag: "QCM DE JUMELAGE • CAUSE À EFFET",
    title:
      "Analysez le lien entre ces deux phrases concernant l'Embolie Pulmonaire :",
    stemBlocks: [
      "I : Des D-dimères négatifs (< 500 µg/L) permettent d'écarter une embolie pulmonaire de probabilité faible",
      "PARCE QUE",
      "II : Les D-dimères ont une valeur prédictive négative très élevée (> 99 %).",
    ],
    options: [
      {
        id: "j-a",
        label: "A",
        text: "I et II sont vraies avec une relation directe de cause à effet.",
        isCorrect: true,
      },
      {
        id: "j-b",
        label: "B",
        text: "I et II sont vraies mais sans relation de cause à effet.",
        isCorrect: false,
      },
      { id: "j-c", label: "C", text: "I est vraie, mais II est fausse.", isCorrect: false },
      { id: "j-d", label: "D", text: "I est fausse, mais II est vraie.", isCorrect: false },
    ],
    explanation:
      "Réponse A : la très forte valeur prédictive négative (II) explique directement pourquoi un test négatif élimine le diagnostic (I).",
  },
};

const TICKER_TRACK_TOP = [
  { code: "UCAD • FMPOS", detail: "Médecine, Pharmacie & Odontologie — Dakar" },
  { code: "UGB • UFR 2S", detail: "Sciences de la Santé — Saint-Louis" },
  { code: "UIDT • UFR SANTÉ", detail: "Université Iba Der Thiam — Thiès" },
  { code: "UASZ • SANTÉ", detail: "Université Assane Seck — Ziguinchor" },
  { code: "UADB • SANTÉ", detail: "Université Alioune Diop — Bambey" },
  { code: "EMS • DAKAR", detail: "École Militaire de Santé" },
];

const TICKER_TRACK_BOTTOM = [
  { code: "LICENCE 1 → MASTER 2", detail: "Socle Fondamental & Sémiologie" },
  { code: "DOCTORAT 1 → 3", detail: "Clinique, Thèse & Gardes Hospitalières" },
  { code: "INTERNAT DES HÔPITAUX", detail: "CHU Fann • Le Dantec • Dalal Jamm" },
  { code: "BANQUES D'ANNALES", detail: "1re Session, 2e Session & Partiels" },
  {
    code: "DOCIMOLOGIE OFFICIELLE",
    detail: "Censure • Groupage • Jumelage • Association",
  },
];

const WORKBENCH_INSTRUMENTS: Array<{
  id: StudioWorkbenchTab;
  num: string;
  label: string;
  caption: string;
  icon: React.ElementType;
}> = [
  {
    id: "qcm",
    num: "01",
    label: "QCM Docimologiques",
    caption: "Censure, Groupage & Jumelage",
    icon: CheckSquare,
  },
  {
    id: "probabilities",
    num: "02",
    label: "Probabilités & Cibles",
    caption: "Extraction du Noyau Vital",
    icon: Target,
  },
  {
    id: "flashcard",
    num: "03",
    label: "Flashcards FSRS",
    caption: "Ancrage recto-verso 3D",
    icon: Layers,
  },
  {
    id: "redacteur",
    num: "04",
    label: "Le Rédacteur",
    caption: "Synthèses par objectifs",
    icon: FileText,
  },
];

const VIDEO_CHAPTERS = [
  { time: "00:00", label: "Importation & Bibliothèque" },
  { time: "00:48", label: "Rédacteur par Objectifs" },
  { time: "01:35", label: "Clonage d'Annales QCM" },
  { time: "02:20", label: "Noyau Vital & Probabilités" },
  { time: "03:05", label: "Arène des Duels & MOR" },
];

export default function Landing() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  const [scrolled, setScrolled] = useState(false);
  const [workbenchTab, setWorkbenchTab] = useState<StudioWorkbenchTab>("qcm");
  const [docimologyMode, setDocimologyMode] =
    useState<DocimologyDemoMode>("censure");
  const [selectedOptId, setSelectedOptId] = useState<string>("c-b");
  const [qcmValidated, setQcmValidated] = useState(false);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [xpPop, setXpPop] = useState<number | null>(null);
  const [daysRemainingSlider, setDaysRemainingSlider] = useState(10);

  const [activeVideoChapter, setActiveVideoChapter] = useState(0);
  const [isVideoPreviewPlaying, setIsVideoPreviewPlaying] = useState(false);
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Libère l'URL blob si un fichier vidéo local a été chargé
  useEffect(() => {
    return () => {
      if (customVideoUrl) URL.revokeObjectURL(customVideoUrl);
    };
  }, [customVideoUrl]);

  // Chorégraphie des 4 Transitions Inter-Sections GSAP ScrollTrigger
  useEffect(() => {
    const root = pageRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // Entrée initiale ciselée du Hero
        gsap.from(".hero-stagger", {
          y: 26,
          opacity: 0,
          duration: 0.9,
          stagger: 0.09,
          ease: "power3.out",
          clearProps: "transform",
        });

        // TRANSITION 1 : Hero Liquide -> Rideau d'ouverture sur La Percée
        gsap.to(".hero-content-layer", {
          y: -48,
          scale: 0.96,
          opacity: 0.35,
          ease: "none",
          scrollTrigger: {
            trigger: "#hero-act",
            start: "top top",
            end: "bottom top",
            scrub: 0.85,
          },
        });

        gsap.fromTo(
          ".percee-aperture-shell",
          {
            clipPath: "inset(7% 4% 0% 4% round 28px)",
            y: 52,
          },
          {
            clipPath: "inset(0% 0% 0% 0% round 26px)",
            y: 0,
            ease: "none",
            scrollTrigger: {
              trigger: "#studio-percee",
              start: "top 92%",
              end: "top 32%",
              scrub: 0.9,
            },
          }
        );

        // TRANSITION 2 : La Percée -> Diaphragme Optique sur le Film de Présentation
        gsap.fromTo(
          ".percee-to-video-rail",
          { scaleY: 0 },
          {
            scaleY: 1,
            transformOrigin: "top center",
            ease: "none",
            scrollTrigger: {
              trigger: "#video-demo",
              start: "top 95%",
              end: "top 45%",
              scrub: 0.7,
            },
          }
        );

        gsap.fromTo(
          ".cinema-iris-frame",
          {
            clipPath: "inset(8% 6% 8% 6% round 34px)",
            scale: 0.91,
          },
          {
            clipPath: "inset(0% 0% 0% 0% round 26px)",
            scale: 1,
            ease: "none",
            scrollTrigger: {
              trigger: "#video-demo",
              start: "top 86%",
              end: "top 24%",
              scrub: 0.95,
            },
          }
        );

        // TRANSITION 3 : Film de Présentation -> Balayage Diagonal vers Écosystème 3D
        gsap.fromTo(
          ".dawjang-eco-section",
          {
            clipPath: "polygon(0% 5%, 100% 0%, 100% 100%, 0% 100%)",
          },
          {
            clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
            ease: "none",
            scrollTrigger: {
              trigger: "#ecosystem-carousel",
              start: "top 92%",
              end: "top 30%",
              scrub: 0.9,
            },
          }
        );

        gsap.fromTo(
          ".dawjang-eco-canvas",
          { scale: 0.84, opacity: 0.25 },
          {
            scale: 1,
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: "#ecosystem-carousel",
              start: "top 90%",
              end: "top 25%",
              scrub: 1.0,
            },
          }
        );

        // TRANSITION 4 : Écosystème 3D -> Déploiement d'Horizon sur le Pied de Page
        gsap.fromTo(
          ".footer-horizon-rule",
          { scaleX: 0.08, opacity: 0.2 },
          {
            scaleX: 1,
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: "#dawjang-footer",
              start: "top 94%",
              end: "top 58%",
              scrub: 0.8,
            },
          }
        );

        gsap.from(".footer-col-reveal", {
          y: 28,
          opacity: 0,
          stagger: 0.08,
          duration: 0.75,
          ease: "power3.out",
          scrollTrigger: {
            trigger: "#dawjang-footer",
            start: "top 86%",
            once: true,
          },
        });
      });
    }, root);

    return () => {
      mm.revert();
      ctx.revert();
    };
  }, []);

  const activeQcm = HERO_QCM_DEMOS[docimologyMode];

  const handleSwitchDocimology = (nextMode: DocimologyDemoMode) => {
    setDocimologyMode(nextMode);
    setQcmValidated(false);
    setSelectedOptId(HERO_QCM_DEMOS[nextMode].options[0]?.id || "");
  };

  const triggerDemoXp = (amount: number) => {
    setXpPop(amount);
    setTimeout(() => setXpPop(null), 1700);
  };

  const handleVideoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomVideoUrl(URL.createObjectURL(file));
    setIsVideoPreviewPlaying(true);
  };

  return (
    <div
      ref={pageRef}
      className="min-h-screen w-full bg-[#FAF9F5] dark:bg-[#0D0D0C] text-[#141413] dark:text-[#F4F2EC] selection:bg-[#C96442]/20 selection:text-[#C96442] overflow-x-clip relative"
    >
      <link
        href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400&family=Instrument+Sans:wght@400;500;600;700&display=swap"
        rel="stylesheet"
      />

      <style>{`
        .dawjang-landing-font {
          font-family: 'Instrument Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        }
        .dawjang-editorial-serif {
          font-family: 'Fraunces', Georgia, serif;
        }
        @keyframes dawjangTickerLTR {
          0% { transform: translate3d(-50%, 0, 0); }
          100% { transform: translate3d(0%, 0, 0); }
        }
        @keyframes dawjangTickerRTL {
          0% { transform: translate3d(0%, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        .animate-ticker-ltr {
          display: flex;
          width: max-content;
          animation: dawjangTickerLTR 40s linear infinite;
        }
        .animate-ticker-rtl {
          display: flex;
          width: max-content;
          animation: dawjangTickerRTL 44s linear infinite;
        }
        .animate-ticker-ltr:hover,
        .animate-ticker-rtl:hover {
          animation-play-state: paused;
        }
        @keyframes dawjangDrawUnderline {
          from { stroke-dashoffset: 320; }
          to { stroke-dashoffset: 0; }
        }
        .animate-draw-path {
          stroke-dasharray: 320;
          stroke-dashoffset: 320;
          animation: dawjangDrawUnderline 1.25s cubic-bezier(0.22, 1, 0.36, 1) 0.35s forwards;
        }
        .flashcard-3d-scene {
          perspective: 1200px;
        }
        .flashcard-3d-inner {
          position: relative;
          transform-style: preserve-3d;
          transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .flashcard-3d-inner.is-flipped {
          transform: rotateY(180deg);
        }
        .flashcard-3d-face {
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
        }
        .flashcard-3d-back {
          transform: rotateY(180deg);
        }
      `}</style>

      {/* =====================================================================
          HEADER RESPONSIVE
         ===================================================================== */}
      <header
        className={cn(
          "dawjang-landing-font sticky top-0 z-50 w-full transition-all duration-300",
          scrolled
            ? "border-b border-[#E5E2DC]/90 dark:border-white/10 bg-[#FAF9F5]/94 dark:bg-[#0D0D0C]/94 backdrop-blur-xl py-2.5 sm:py-3 shadow-[0_8px_30px_rgba(20,20,19,0.05)]"
            : "bg-transparent py-3.5 sm:py-5"
        )}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <Link
            to="/"
            className="group inline-flex items-center gap-2 sm:gap-2.5 focus:outline-none shrink-0"
          >
            <DawJangDragonIcon className="h-8 w-8 sm:h-9 sm:w-9 text-foreground transition-transform duration-300 group-hover:scale-105" />
            <div className="flex flex-col">
              <DawJangWordmark size="sm" className="sm:hidden" />
              <DawJangWordmark size="md" className="hidden sm:block" />
              <span className="text-[9.5px] sm:text-[10.5px] font-medium text-muted-foreground leading-none mt-0.5">
                Studio Académique
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1 rounded-full border border-[#E5E2DC] dark:border-white/12 bg-white/88 dark:bg-[#171614]/88 backdrop-blur-md px-2 py-1 shadow-2xs">
            <a
              href="#studio-percee"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#575550] dark:text-white/75 hover:text-[#141413] dark:hover:text-white hover:bg-[#F3F0E8] dark:hover:bg-white/10 transition-colors"
            >
              La Percée
            </a>
            <a
              href="#video-demo"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#575550] dark:text-white/75 hover:text-[#141413] dark:hover:text-white hover:bg-[#F3F0E8] dark:hover:bg-white/10 transition-colors"
            >
              Film de présentation
            </a>
            <a
              href="#ecosystem-carousel"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#575550] dark:text-white/75 hover:text-[#141413] dark:hover:text-white hover:bg-[#F3F0E8] dark:hover:bg-white/10 transition-colors"
            >
              Écosystème 3D
            </a>
            <Link
              to="/tarifs"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-[#C96442] hover:bg-[#C96442]/10 transition-colors"
            >
              Plans & Emblèmes
            </Link>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              to="/tarifs"
              className="lg:hidden rounded-xl border border-[#C96442]/35 bg-[#C96442]/10 px-2.5 py-1.5 text-[11.5px] font-semibold text-[#C96442]"
            >
              Plans
            </Link>
            <UserAvatar inHeader={true} />
            <ThemeToggle />
            <Link
              to="/dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#141413] dark:bg-[#C96442] text-white px-3.5 py-2 text-[12.5px] font-semibold shadow-sm hover:bg-[#C96442] dark:hover:bg-[#b55535] transition-all"
            >
              <span>Mon Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* =====================================================================
          ACTE I — HERO AÉRÉE SUR SURFACE LIQUIDE INTERACTIVE (WEBGL 2)
         ===================================================================== */}
      <section
        id="hero-act"
        className="dawjang-landing-font relative min-h-[82vh] flex items-center pt-10 pb-20 sm:pt-14 sm:pb-24 lg:pt-18 lg:pb-28 overflow-hidden"
      >
        <HeroKineticBackdrop />

        <div className="hero-content-layer relative z-20 max-w-5xl mx-auto px-4 sm:px-8 text-center space-y-8">
          <div className="hero-stagger inline-flex items-center gap-2.5 rounded-full border border-[#C96442]/40 bg-[#FAF9F5]/85 dark:bg-[#151412]/85 backdrop-blur-md px-4 py-1.5 text-[11.5px] sm:text-[12px] font-semibold text-[#C96442] shadow-2xs">
            <span className="h-2 w-2 rounded-full bg-[#C96442]" />
            <span>De la Licence 1 au Doctorat — Tout votre semestre unifié</span>
          </div>

          <div className="hero-stagger space-y-5 max-w-4xl mx-auto">
            <h1 className="dawjang-editorial-serif text-[38px] sm:text-[56px] lg:text-[68px] font-normal tracking-[-0.03em] leading-[1.04] text-[#141413] dark:text-[#F4F2EC]">
              Révisez exactement{" "}
              <span className="relative inline-block text-[#C96442] italic">
                ce qui tombe
                <svg
                  viewBox="0 0 320 18"
                  fill="none"
                  className="pointer-events-none absolute -bottom-1.5 left-0 w-full h-3.5 text-[#C96442]"
                  aria-hidden="true"
                >
                  <path
                    d="M4 13.5C78 4.5 215 2.5 316 11.5"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    className="animate-draw-path"
                  />
                </svg>
              </span>{" "}
              le jour de l'examen.
            </h1>

            <p className="text-[15.5px] sm:text-[18px] text-[#575550] dark:text-white/75 leading-[1.64] max-w-2xl mx-auto">
              Déposez vos cours et vos anciens sujets d'examens.{" "}
              <strong className="font-semibold text-[#141413] dark:text-white">
                DawJang
              </strong>{" "}
              rédige vos fiches par objectifs, isole les leçons les plus
              fréquentes et génère des QCM fidèles à la docimologie de vos
              professeurs.
            </p>
          </div>

          <div className="hero-stagger flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
            <Link
              to="/dashboard"
              className="group inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#141413] dark:bg-[#C96442] hover:bg-[#C96442] dark:hover:bg-[#b55535] text-white px-7 py-4 text-[15px] font-semibold shadow-[0_18px_40px_-12px_rgba(20,20,19,0.35)] transition-all duration-200 hover:-translate-y-0.5"
            >
              <span>Entrer dans mon Studio</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>

            <a
              href="#studio-percee"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#141413]/20 dark:border-white/20 bg-[#FAF9F5]/88 dark:bg-[#171614]/88 hover:border-[#C96442] px-6 py-4 text-[14.5px] font-semibold text-[#141413] dark:text-white transition-all"
            >
              <span>Tester la Percée du Studio</span>
            </a>
          </div>

          {/* Barre de repères aérée */}
          <div className="hero-stagger grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto pt-6">
            {[
              {
                title: "Fiches par Objectifs",
                desc: "Résumés structurés et exportables depuis vos polycopiés",
                accent: false,
              },
              {
                title: "Docimologie Authentique",
                desc: "Censure, Groupage, Jumelage et clones de vos annales",
                accent: true,
              },
              {
                title: "Ciblage Noyau Vital",
                desc: "Priorisez les chapitres à plus haute probabilité de sortie",
                accent: false,
              },
            ].map((pillar) => (
              <div
                key={pillar.title}
                className={cn(
                  "rounded-2xl border p-4 text-left transition-colors bg-[#FAF9F5]/90 dark:bg-[#141413]/88",
                  pillar.accent
                    ? "border-[#C96442]/45"
                    : "border-[#DEDAD0] dark:border-white/12"
                )}
              >
                <span
                  className={cn(
                    "dawjang-editorial-serif text-[17px] font-medium block",
                    pillar.accent
                      ? "text-[#C96442]"
                      : "text-[#141413] dark:text-white"
                  )}
                >
                  {pillar.title}
                </span>
                <span className="text-[12px] text-[#575550] dark:text-white/65 leading-snug block mt-1">
                  {pillar.desc}
                </span>
              </div>
            ))}
          </div>

          <div className="hero-stagger pt-2">
            <span className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#575550]/80 dark:text-white/45">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C96442]" />
              Surface liquide active — effleurez ou cliquez pour propager une onde
            </span>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BANDEROLE DES FACULTÉS (FOND OBSIDIENNE)
         ===================================================================== */}
      <section className="dawjang-landing-font relative bg-[#111214] text-[#FAF9F5] border-y border-white/10 py-3.5 overflow-hidden select-none">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-24 bg-gradient-to-r from-[#111214] to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-24 bg-gradient-to-l from-[#111214] to-transparent z-10" />

        <div className="space-y-1.5">
          <div className="overflow-hidden">
            <div className="animate-ticker-ltr items-center gap-5 py-0.5">
              {[
                ...TICKER_TRACK_TOP,
                ...TICKER_TRACK_TOP,
                ...TICKER_TRACK_TOP,
              ].map((item, idx) => (
                <div
                  key={`top-${idx}`}
                  className="inline-flex items-center gap-2.5 shrink-0"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#C96442]" />
                  <span className="font-mono text-[11.5px] font-bold tracking-wider text-white">
                    {item.code}
                  </span>
                  <span className="text-[11.5px] text-white/60">
                    {item.detail}
                  </span>
                  <span className="text-white/15 pl-2">/</span>
                </div>
              ))}
            </div>
          </div>

          <div className="h-px w-full bg-white/[0.07]" />

          <div className="overflow-hidden">
            <div className="animate-ticker-rtl items-center gap-5 py-0.5">
              {[
                ...TICKER_TRACK_BOTTOM,
                ...TICKER_TRACK_BOTTOM,
                ...TICKER_TRACK_BOTTOM,
              ].map((item, idx) => (
                <div
                  key={`bot-${idx}`}
                  className="inline-flex items-center gap-2.5 shrink-0"
                >
                  <span className="h-1.5 w-1.5 rotate-45 bg-[#D97757]" />
                  <span className="font-mono text-[11px] font-semibold tracking-wider text-[#D97757]">
                    {item.code}
                  </span>
                  <span className="text-[11.5px] text-white/65">
                    {item.detail}
                  </span>
                  <span className="text-white/15 pl-2">—</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          ACTE II — « LA PERCÉE » : PLANCHE D'ATELIER INTERACTIVE (ZÉRO FLOU)
         ===================================================================== */}
      <section
        id="studio-percee"
        className="dawjang-landing-font relative pt-20 pb-10 sm:pt-28 sm:pb-14 max-w-7xl mx-auto px-4 sm:px-8"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#C96442]">
              <span className="h-px w-6 bg-[#C96442]" />
              ACTE II — LA PERCÉE DU STUDIO
            </span>
            <h2 className="dawjang-editorial-serif text-3xl sm:text-5xl tracking-[-0.025em] leading-[1.06] text-[#141413] dark:text-[#F4F2EC]">
              Prenez les commandes de l'atelier{" "}
              <span className="italic text-[#C96442]">avant de vous inscrire.</span>
            </h2>
          </div>

          <p className="text-[14px] sm:text-[15px] text-[#575550] dark:text-white/70 max-w-md leading-relaxed">
            Aucune capture figée ni superposition floue : manipulez directement
            quatre instruments réels du studio avec une lisibilité chirurgicale.
          </p>
        </div>

        {/* Châssis opaque haute netteté avec transition Rideau d'Ouverture */}
        <div className="percee-aperture-shell relative rounded-[26px] border border-[#141413]/15 dark:border-white/15 bg-white dark:bg-[#141413] shadow-[0_32px_80px_-24px_rgba(20,20,19,0.16)] overflow-hidden">
          {xpPop && (
            <div className="pointer-events-none absolute top-4 right-4 z-30 flex items-center gap-2 rounded-xl border border-[#C96442] bg-[#141413] text-white px-3.5 py-1.5 shadow-xl">
              <Sparkles className="h-3.5 w-3.5 text-[#C96442]" />
              <span className="font-mono text-xs font-bold text-[#D97757]">
                +{xpPop} XP validés
              </span>
            </div>
          )}

          {/* Barre d'état d'atelier */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE5DC] dark:border-white/10 bg-[#F6F3EC] dark:bg-[#1A1917] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <DawJangDragonIcon className="h-5 w-5 text-[#141413] dark:text-white" />
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#141413] dark:text-white">
                PLANCHE D'ATELIER DAWJANG • BANC D'ESSAI DIRECT
              </span>
            </div>
            <span className="font-mono text-[10.5px] text-[#575550] dark:text-white/55">
              RENDU NATIF • CONTRASTE INTÉGRAL
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Rail gauche : sélecteur d'instruments */}
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#EAE5DC] dark:border-white/10 bg-[#FAF8F4] dark:bg-[#111110] p-4 sm:p-5 flex flex-row lg:flex-col gap-2 overflow-x-auto">
              {WORKBENCH_INSTRUMENTS.map((inst) => {
                const Icon = inst.icon;
                const active = workbenchTab === inst.id;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => setWorkbenchTab(inst.id)}
                    className={cn(
                      "group flex items-start gap-3.5 rounded-2xl border p-3.5 sm:p-4 text-left transition-all duration-200 shrink-0 lg:shrink lg:w-full",
                      active
                        ? "border-[#C96442] bg-white dark:bg-[#1B1A18] shadow-[0_10px_28px_-12px_rgba(201,100,66,0.35)]"
                        : "border-transparent hover:border-[#DEDAD0] dark:hover:border-white/12 hover:bg-white/70 dark:hover:bg-white/[0.03]"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors",
                        active
                          ? "border-[#C96442] bg-[#C96442] text-white"
                          : "border-[#DEDAD0] dark:border-white/12 bg-white dark:bg-[#191816] text-[#575550] dark:text-white/65"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold text-[#C96442]">
                          {inst.num}
                        </span>
                        <span className="text-[13.5px] font-semibold text-[#141413] dark:text-white truncate">
                          {inst.label}
                        </span>
                      </div>
                      <span className="text-[11.5px] text-[#575550] dark:text-white/60 block mt-0.5 truncate">
                        {inst.caption}
                      </span>
                    </div>
                  </button>
                );
              })}

              <div className="hidden lg:block mt-auto pt-4 border-t border-[#EAE5DC] dark:border-white/10">
                <div className="rounded-xl border border-[#EAE5DC] dark:border-white/10 bg-white dark:bg-[#171614] p-3.5 space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#C96442] block">
                    PRÊT POUR LE SEMESTRE
                  </span>
                  <p className="text-[12px] text-[#575550] dark:text-white/65 leading-relaxed">
                    Toutes vos réponses, fiches et annales se synchronisent dans
                    votre Studio dès la création du compte.
                  </p>
                </div>
              </div>
            </div>

            {/* Scène droite : instrument actif 100 % net */}
            <div className="lg:col-span-8 p-5 sm:p-8 bg-white dark:bg-[#141413]">
              {workbenchTab === "qcm" && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#EAE5DC] dark:border-white/10 pb-3.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(
                        [
                          { id: "censure", label: "Censure" },
                          { id: "groupage", label: "Groupage" },
                          { id: "jumelage", label: "Jumelage" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleSwitchDocimology(m.id)}
                          className={cn(
                            "rounded-lg border px-3 py-1.5 text-[12px] font-semibold transition-all",
                            docimologyMode === m.id
                              ? "border-[#C96442] bg-[#C96442] text-white"
                              : "border-[#DEDAD0] dark:border-white/15 bg-[#FAF8F4] dark:bg-[#1C1B19] text-[#575550] dark:text-white/75 hover:border-[#C96442]"
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <span className="font-mono text-[10.5px] font-bold text-[#C96442]">
                      {activeQcm.tag}
                    </span>
                  </div>

                  <h3 className="dawjang-editorial-serif text-[19px] sm:text-[22px] text-[#141413] dark:text-white leading-snug">
                    {activeQcm.title}
                  </h3>

                  {activeQcm.stemBlocks && (
                    <div className="rounded-xl border border-[#DEDAD0] dark:border-white/12 bg-[#FAF8F4] dark:bg-[#1A1917] p-4 space-y-1.5">
                      {activeQcm.stemBlocks.map((b, idx) => (
                        <div
                          key={idx}
                          className={cn(
                            "text-[13px] leading-relaxed",
                            b === "PARCE QUE"
                              ? "font-mono text-[10.5px] font-bold uppercase tracking-[0.2em] text-[#C96442] text-center py-0.5"
                              : "text-[#141413] dark:text-white font-medium"
                          )}
                        >
                          {b}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {activeQcm.options.map((opt) => {
                      const isSelected = selectedOptId === opt.id;
                      const showRight = qcmValidated && opt.isCorrect;
                      const showWrong =
                        qcmValidated && isSelected && !opt.isCorrect;

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (!qcmValidated) setSelectedOptId(opt.id);
                          }}
                          className={cn(
                            "w-full text-left flex items-start gap-3.5 rounded-xl border p-3.5 transition-all duration-150",
                            showRight
                              ? "border-emerald-600 bg-emerald-500/10"
                              : showWrong
                              ? "border-rose-600 bg-rose-500/10"
                              : isSelected
                              ? "border-[#C96442] bg-[#C96442]/[0.08]"
                              : "border-[#E5E0D7] dark:border-white/12 bg-[#FAF9F5] dark:bg-[#1A1917] hover:border-[#141413]/35 dark:hover:border-white/30"
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border font-mono text-[11px] font-bold mt-0.5",
                              showRight
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : showWrong
                                ? "border-rose-600 bg-rose-600 text-white"
                                : isSelected
                                ? "border-[#C96442] bg-[#C96442] text-white"
                                : "border-[#D5CFC4] dark:border-white/20 bg-white dark:bg-[#141413]"
                            )}
                          >
                            {opt.label}
                          </span>
                          <span className="text-[13.5px] sm:text-[14px] text-[#141413] dark:text-white leading-relaxed">
                            {opt.text}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {qcmValidated && (
                    <div className="rounded-xl border border-emerald-600/40 bg-emerald-500/[0.08] p-4 text-[13px] text-[#141413] dark:text-white leading-relaxed">
                      <strong className="font-semibold text-emerald-700 dark:text-emerald-400 block mb-0.5">
                        Correction commentée :
                      </strong>
                      {activeQcm.explanation}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EAE5DC] dark:border-white/10">
                    <span className="text-[12px] text-[#575550] dark:text-white/60">
                      Sélectionnez une proposition puis validez votre réponse
                    </span>
                    {qcmValidated ? (
                      <button
                        type="button"
                        onClick={() => setQcmValidated(false)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#DEDAD0] dark:border-white/15 px-4 py-2 text-[12.5px] font-semibold hover:border-[#141413] dark:hover:border-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Recommencer</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setQcmValidated(true);
                          triggerDemoXp(20);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#C96442] hover:bg-[#b55535] text-white px-4 py-2.5 text-[12.5px] font-semibold shadow-sm transition-colors"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Valider la réponse (+20 XP)</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {workbenchTab === "probabilities" && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#C96442]/40 bg-[#FAF8F4] dark:bg-[#1B1A18] p-4 sm:p-5">
                    <div className="space-y-1">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#C96442] block">
                        SIMULATEUR DE FIN DE SEMESTRE
                      </span>
                      <h3 className="dawjang-editorial-serif text-lg sm:text-xl text-[#141413] dark:text-white">
                        À{" "}
                        <strong className="text-[#C96442]">
                          {daysRemainingSlider} jours
                        </strong>{" "}
                        de l'épreuve : concentrez-vous sur les{" "}
                        <strong className="underline decoration-[#C96442]">
                          {Math.max(6, Math.round(daysRemainingSlider * 1.2))}{" "}
                          chapitres vitaux
                        </strong>
                        .
                      </h3>
                    </div>
                    <div className="w-full sm:w-44 shrink-0 space-y-1">
                      <div className="flex justify-between font-mono text-[10px] text-[#575550] dark:text-white/60">
                        <span>3 j</span>
                        <span className="font-bold text-[#C96442]">
                          {daysRemainingSlider} j
                        </span>
                        <span>25 j</span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={25}
                        value={daysRemainingSlider}
                        onChange={(e) =>
                          setDaysRemainingSlider(Number(e.target.value))
                        }
                        className="w-full accent-[#C96442] cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {[
                      {
                        rank: 1,
                        title: "Anémies : Diagnostic étiologique et conduite à tenir",
                        freq: "Tombé 7 fois sur 8 sessions",
                        prob: 96,
                      },
                      {
                        rank: 2,
                        title: "Thrombophlébite & Embolie pulmonaire",
                        freq: "Récurrent en 1re et 2e session",
                        prob: 93,
                      },
                      {
                        rank: 3,
                        title: "Rétrécissement mitral & Valvulopathies",
                        freq: "Incontournable de Cardiologie",
                        prob: 89,
                      },
                    ].map((item) => (
                      <div
                        key={item.rank}
                        className="rounded-xl border border-[#EAE5DC] dark:border-white/12 bg-[#FAF9F5] dark:bg-[#1A1917] p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="font-mono text-[10.5px] font-bold text-[#C96442] block">
                              PRIORITÉ #{item.rank} • {item.freq}
                            </span>
                            <h4 className="text-[14.5px] font-semibold text-[#141413] dark:text-white truncate mt-0.5">
                              {item.title}
                            </h4>
                          </div>
                          <span className="font-mono text-2xl font-bold text-[#C96442] shrink-0">
                            {item.prob} %
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#E5E0D7] dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#C96442]"
                            style={{ width: `${item.prob}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {workbenchTab === "flashcard" && (
                <div className="flashcard-3d-scene">
                  <div
                    onClick={() => {
                      setCardFlipped((f) => !f);
                      triggerDemoXp(15);
                    }}
                    className={cn(
                      "flashcard-3d-inner cursor-pointer min-h-[290px]",
                      cardFlipped && "is-flipped"
                    )}
                  >
                    {/* RECTO */}
                    <div className="flashcard-3d-face absolute inset-0 rounded-2xl border-2 border-[#DEDAD0] dark:border-white/15 bg-[#FAF8F4] dark:bg-[#1A1917] p-6 sm:p-8 flex flex-col justify-between hover:border-[#C96442] transition-colors">
                      <div className="flex items-center justify-between border-b border-[#EAE5DC] dark:border-white/10 pb-3">
                        <span className="rounded-lg bg-[#C96442]/12 px-2.5 py-1 font-mono text-[10.5px] font-bold text-[#C96442]">
                          NŒUD • URGENCES & RÉANIMATION
                        </span>
                        <span className="font-mono text-[10.5px] font-bold uppercase text-[#141413] dark:text-white">
                          RECTO • CLIQUER POUR RETOURNER
                        </span>
                      </div>

                      <h3 className="dawjang-editorial-serif text-xl sm:text-2xl text-[#141413] dark:text-white leading-snug my-auto py-4">
                        Quels sont les 3 signes cliniques rapides du score qSOFA
                        qui doivent faire suspecter un sepsis grave ?
                      </h3>

                      <span className="font-mono text-[11px] text-[#575550] dark:text-white/60">
                        Rotation 3D physique • +15 XP par consolidation
                      </span>
                    </div>

                    {/* VERSO */}
                    <div className="flashcard-3d-face flashcard-3d-back absolute inset-0 rounded-2xl border-2 border-[#C96442] bg-[#141413] text-[#FAF9F5] p-6 sm:p-8 flex flex-col justify-between">
                      <div className="flex items-center justify-between border-b border-white/12 pb-3">
                        <span className="rounded-lg bg-[#C96442] px-2.5 py-1 font-mono text-[10.5px] font-bold text-white">
                          RÉPONSE VALIDÉE • qSOFA
                        </span>
                        <span className="font-mono text-[10.5px] uppercase text-white/70">
                          VERSO • CLIQUER POUR REVENIR
                        </span>
                      </div>

                      <ul className="my-auto py-3 space-y-2.5 text-[14px] sm:text-[15px]">
                        <li className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold text-[#D97757]">
                            01
                          </span>
                          <span>
                            <strong>Pression artérielle systolique</strong> ≤ 100
                            mmHg
                          </span>
                        </li>
                        <li className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold text-[#D97757]">
                            02
                          </span>
                          <span>
                            <strong>Fréquence respiratoire</strong> ≥ 22
                            cycles/min
                          </span>
                        </li>
                        <li className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold text-[#D97757]">
                            03
                          </span>
                          <span>
                            <strong>Altération de la conscience</strong>{" "}
                            (Glasgow &lt; 15)
                          </span>
                        </li>
                      </ul>

                      <span className="font-mono text-[11px] text-[#D97757]">
                        Prochain rappel FSRS planifié dans 4 jours
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {workbenchTab === "redacteur" && (
                <div className="rounded-2xl border border-[#DEDAD0] dark:border-white/12 bg-[#FAF8F4] dark:bg-[#1A1917] p-5 sm:p-7 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE5DC] dark:border-white/10 pb-3">
                    <span className="rounded-md bg-[#C96442]/15 px-2.5 py-1 font-mono text-[10.5px] font-bold text-[#C96442]">
                      FICHE DÉVELOPPÉE PAR OBJECTIFS DU COURS
                    </span>
                    <span className="font-mono text-[10.5px] text-[#575550] dark:text-white/60">
                      HÉMATOLOGIE • LICENCE 3
                    </span>
                  </div>

                  <h3 className="dawjang-editorial-serif text-xl sm:text-2xl text-[#141413] dark:text-white">
                    Objectif 1 : Définir une anémie selon les seuils
                    physiologiques d'hémoglobine
                  </h3>

                  <p className="text-[14px] text-[#45433E] dark:text-white/85 leading-[1.72]">
                    L'anémie correspond à une diminution de la masse
                    hémoglobinique circulante sous les seuils de référence :{" "}
                    <mark className="rounded bg-[#C96442]/20 px-1.5 py-0.5 font-semibold text-[#141413] dark:text-white">
                      &lt; 13 g/dL chez l'homme
                    </mark>
                    ,{" "}
                    <mark className="rounded bg-[#C96442]/20 px-1.5 py-0.5 font-semibold text-[#141413] dark:text-white">
                      &lt; 12 g/dL chez la femme
                    </mark>{" "}
                    et{" "}
                    <mark className="rounded bg-[#C96442]/20 px-1.5 py-0.5 font-semibold text-[#141413] dark:text-white">
                      &lt; 10,5 g/dL chez la femme enceinte
                    </mark>{" "}
                    (à partir du 2e trimestre, en raison de l'hémodilution).
                  </p>

                  <div className="rounded-xl border border-[#EAE5DC] dark:border-white/10 bg-white dark:bg-[#141413] p-3.5 text-[12.5px] text-[#575550] dark:text-white/70">
                    <strong className="text-[#C96442]">Piège d'examen :</strong>{" "}
                    ne jamais utiliser l'hématocrite seul en présence d'une
                    hémodilution ou d'une déshydratation sévère.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Rail de liaison optique entre La Percée et le Film de Présentation */}
        <div className="flex flex-col items-center pt-10 pb-2">
          <div className="percee-to-video-rail h-14 w-px bg-gradient-to-b from-[#C96442] to-[#C96442]/20" />
          <span className="mt-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#C96442]">
            VOIR L'ATELIER EN MOUVEMENT
          </span>
        </div>
      </section>

      {/* =====================================================================
          ACTE III — FILM DE PRÉSENTATION (DIRECTEMENT SOUS LA PERCÉE)
         ===================================================================== */}
      <section
        id="video-demo"
        className="dawjang-landing-font pb-24 sm:pb-32 max-w-6xl mx-auto px-4 sm:px-8 space-y-8"
      >
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C96442]/35 bg-white dark:bg-[#171614] px-3.5 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#C96442]">
            <Film className="h-3.5 w-3.5" />
            <span>ACTE III — FILM DE PRÉSENTATION DU STUDIO</span>
          </div>

          <h2 className="dawjang-editorial-serif text-3xl sm:text-5xl tracking-[-0.025em] leading-[1.06] text-[#141413] dark:text-[#F4F2EC]">
            Immersion complète,{" "}
            <span className="italic text-[#C96442]">de vos cours à l'examen.</span>
          </h2>
        </div>

        {/* Châssis Cinéma à Diaphragme Optique */}
        <div className="cinema-iris-frame relative rounded-[26px] border border-[#141413]/20 dark:border-white/15 bg-[#101114] text-white overflow-hidden shadow-[0_40px_95px_-25px_rgba(10,12,18,0.55)]">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-white/10 bg-[#15171C]">
            <div className="flex items-center gap-2.5">
              <DawJangDragonIcon className="h-5 w-5 text-white" />
              <span className="font-mono text-[11px] font-semibold tracking-wider text-white/90">
                DAWJANG • VISITE GUIDÉE OFFICIELLE (16:9 HD)
              </span>
            </div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#D97757]">
              {customVideoUrl ? "LECTURE ACTIVE" : "PRÊT POUR DIFFUSION"}
            </span>
          </div>

          {customVideoUrl ? (
            <video
              src={customVideoUrl}
              controls
              autoPlay
              className="w-full aspect-video object-contain bg-black"
            />
          ) : (
            <div className="relative aspect-video min-h-[340px] flex flex-col items-center justify-center p-6 sm:p-12 text-center bg-[radial-gradient(circle_at_50%_40%,rgba(201,100,66,0.16),transparent_62%)]">
              <span className="pointer-events-none absolute top-5 left-5 h-5 w-5 border-t border-l border-white/25" />
              <span className="pointer-events-none absolute top-5 right-5 h-5 w-5 border-t border-r border-white/25" />
              <span className="pointer-events-none absolute bottom-5 left-5 h-5 w-5 border-b border-l border-white/25" />
              <span className="pointer-events-none absolute bottom-5 right-5 h-5 w-5 border-b border-r border-white/25" />

              <button
                type="button"
                onClick={() => setIsVideoPreviewPlaying((p) => !p)}
                aria-label="Lancer ou mettre en pause la présentation"
                className="group relative flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full border border-[#D97757] bg-[#C96442] text-white shadow-[0_0_55px_rgba(201,100,66,0.45)] transition-transform duration-300 hover:scale-105 active:scale-95"
              >
                <span className="pointer-events-none absolute -inset-3 rounded-full border border-[#D97757]/35 transition-transform duration-500 group-hover:scale-110" />
                {isVideoPreviewPlaying ? (
                  <Pause className="h-8 w-8 fill-current" />
                ) : (
                  <Play className="h-8 w-8 fill-current ml-1" />
                )}
              </button>

              <div className="mt-6 max-w-xl space-y-2">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#D97757] block">
                  CHAPITRE {activeVideoChapter + 1} •{" "}
                  {VIDEO_CHAPTERS[activeVideoChapter].time}
                </span>
                <h3 className="dawjang-editorial-serif text-2xl sm:text-3xl text-white">
                  {VIDEO_CHAPTERS[activeVideoChapter].label}
                </h3>
                <p className="text-[13.5px] sm:text-[14.5px] text-white/70 leading-relaxed">
                  Ce lecteur accueillera votre vidéo de présentation complète
                  parcourant la Bibliothèque, Le Rédacteur, les QCM clonés sur
                  annales, les Probabilités, l'Arène des Duels et le Professeur
                  MOR.
                </p>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => videoFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/18 px-4 py-2.5 text-[12.5px] font-semibold text-white transition-colors"
                >
                  <FileUp className="h-4 w-4 text-[#D97757]" />
                  <span>Tester avec un fichier vidéo local</span>
                </button>
                <input
                  ref={videoFileInputRef}
                  type="file"
                  accept="video/*"
                  onChange={handleVideoFileUpload}
                  className="hidden"
                />
              </div>
            </div>
          )}

          {/* Barre de chapitrage interactive en pied de lecteur */}
          <div className="grid grid-cols-2 sm:grid-cols-5 border-t border-white/10 bg-[#15171C]">
            {VIDEO_CHAPTERS.map((chap, idx) => {
              const active = idx === activeVideoChapter;
              return (
                <button
                  key={chap.time}
                  type="button"
                  onClick={() => setActiveVideoChapter(idx)}
                  className={cn(
                    "px-3.5 py-3 text-left border-r border-white/10 last:border-r-0 transition-colors",
                    active
                      ? "bg-[#C96442]/18 text-white"
                      : "text-white/55 hover:bg-white/[0.04] hover:text-white/85"
                  )}
                >
                  <span className="font-mono text-[10px] font-bold text-[#D97757] block">
                    {chap.time}
                  </span>
                  <span className="text-[11.5px] font-medium truncate block mt-0.5">
                    {chap.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          ACTE IV — ÉCOSYSTÈME 3D À SILHOUETTES MORPHIQUES (6 PILIERS)
         ===================================================================== */}
      <Ecosystem3DStage />

      {/* =====================================================================
          ACTE V — PIED DE PAGE ARCHITECTURAL À DÉPLOIEMENT D'HORIZON
         ===================================================================== */}
      <footer
        id="dawjang-footer"
        className="dawjang-landing-font border-t border-[#DEDAD0] dark:border-white/10 bg-[#FAF9F5] dark:bg-[#0B0C0F] text-[#141413] dark:text-[#F4F2EC] pt-16 pb-10 relative overflow-hidden"
      >
        <div className="footer-horizon-rule pointer-events-none absolute top-0 inset-x-0 h-[2.5px] bg-gradient-to-r from-transparent via-[#C96442] to-transparent" />

        <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 sm:gap-10 pb-10 border-b border-[#DEDAD0] dark:border-white/10">
            <div className="footer-col-reveal sm:col-span-2 lg:col-span-4 space-y-4">
              <Link
                to="/"
                className="group inline-flex items-center gap-3 focus:outline-none"
              >
                <DawJangDragonIcon className="h-9 w-9 text-foreground transition-transform duration-300 group-hover:scale-105" />
                <div className="flex flex-col">
                  <DawJangWordmark size="md" />
                  <span className="text-[10.5px] font-medium text-muted-foreground leading-none mt-1">
                    Studio Académique
                  </span>
                </div>
              </Link>

              <p className="text-[13.5px] text-muted-foreground leading-relaxed max-w-sm">
                L'environnement d'étude conçu pour transformer vos polycopiés et
                vos annales d'examen en maîtrise durable, de la Licence 1 au
                Doctorat.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href="https://whatsapp.com"
                  target="_blank"
                  rel="noreferrer"
                  title="Rejoindre le Canal WhatsApp DawJang"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DEDAD0] dark:border-white/15 bg-white dark:bg-[#16181F] hover:border-emerald-600 hover:text-emerald-600 px-3 py-2 text-[12px] font-semibold transition-all"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  <span>Canal WhatsApp</span>
                </a>

                <a
                  href="https://facebook.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook DawJang"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DEDAD0] dark:border-white/15 bg-white dark:bg-[#16181F] hover:border-[#C96442] hover:text-[#C96442] transition-all"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                    <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.5c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V22h3.4z" />
                  </svg>
                </a>

                <a
                  href="https://instagram.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram DawJang"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DEDAD0] dark:border-white/15 bg-white dark:bg-[#16181F] hover:border-[#C96442] hover:text-[#C96442] transition-all"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="h-4 w-4"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
                  </svg>
                </a>

                <a
                  href="https://linkedin.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="LinkedIn DawJang"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DEDAD0] dark:border-white/15 bg-white dark:bg-[#16181F] hover:border-[#C96442] hover:text-[#C96442] transition-all"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                    <path d="M6.9 8.5H3.8V20h3.1V8.5zM5.3 3.6c-1 0-1.8.8-1.8 1.8s.8 1.8 1.8 1.8 1.8-.8 1.8-1.8-.8-1.8-1.8-1.8zM20.2 13.4c0-3.1-1.7-4.6-3.9-4.6-1.8 0-2.6 1-3.1 1.7V8.5h-3.1V20h3.1v-6.1c0-1.6.3-3.1 2.3-3.1 1.9 0 2 1.8 2 3.2V20h3.1v-6.6z" />
                  </svg>
                </a>
              </div>
            </div>

            <div className="footer-col-reveal lg:col-span-3 space-y-2.5">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-foreground block">
                Instruments du Studio
              </span>
              <ul className="space-y-2 text-[13.5px] text-muted-foreground">
                <li>
                  <Link to="/quiz" className="hover:text-primary transition-colors">
                    Constructeur QCM & Annales
                  </Link>
                </li>
                <li>
                  <Link
                    to="/predictions"
                    className="hover:text-primary transition-colors"
                  >
                    Probabilités & Ciblage
                  </Link>
                </li>
                <li>
                  <Link
                    to="/summaries"
                    className="hover:text-primary transition-colors"
                  >
                    Le Rédacteur & Fiches
                  </Link>
                </li>
                <li>
                  <Link
                    to="/flashcards"
                    className="hover:text-primary transition-colors"
                  >
                    Flashcards & Nœuds
                  </Link>
                </li>
                <li>
                  <Link
                    to="/duels"
                    className="hover:text-primary transition-colors"
                  >
                    Arène des Duels en ligne
                  </Link>
                </li>
              </ul>
            </div>

            <div className="footer-col-reveal lg:col-span-2 space-y-2.5">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-foreground block">
                Plans & Carte Membre
              </span>
              <ul className="space-y-2 text-[13.5px] text-muted-foreground">
                <li>
                  <Link
                    to="/tarifs"
                    className="hover:text-primary transition-colors font-medium text-foreground"
                  >
                    Plan Napoléon / Taoïste
                  </Link>
                </li>
                <li>
                  <Link
                    to="/settings"
                    className="hover:text-primary transition-colors"
                  >
                    Ma Carte Membre
                  </Link>
                </li>
                <li>
                  <Link
                    to="/exams"
                    className="hover:text-primary transition-colors"
                  >
                    Simulateur d'Examen
                  </Link>
                </li>
                <li>
                  <Link
                    to="/stats"
                    className="hover:text-primary transition-colors"
                  >
                    Rapport des Lacunes
                  </Link>
                </li>
              </ul>
            </div>

            <div className="footer-col-reveal lg:col-span-3 space-y-2.5">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-foreground block">
                Légal & Support
              </span>
              <ul className="space-y-2 text-[13.5px] text-muted-foreground">
                <li>
                  <Link
                    to="/confidentialite"
                    className="hover:text-primary transition-colors block"
                  >
                    Politique de confidentialité
                  </Link>
                </li>
                <li>
                  <Link
                    to="/conditions"
                    className="hover:text-primary transition-colors block"
                  >
                    Conditions d'utilisation (CGU)
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setContactModalOpen(true)}
                    className="hover:text-primary transition-colors text-left flex items-center gap-1.5 font-medium text-foreground"
                  >
                    <Mail className="h-3.5 w-3.5 text-primary" />
                    <span>Nous contacter / Support</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-muted-foreground text-center sm:text-left">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
              <span>Chiffrement de bout en bout • Sauvegarde Cloud & Locale</span>
            </span>
            <span className="font-mono text-[11px]">
              © 2026 DawJang — Studio Académique. Tous droits réservés.
            </span>
          </div>
        </div>
      </footer>

      {/* Modale Support Officielle */}
      <Dialog open={contactModalOpen} onOpenChange={setContactModalOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl sm:text-2xl font-normal flex items-center gap-2">
              <Mail className="h-5 w-5 text-primary shrink-0" />
              <span>Nous contacter / Support</span>
            </DialogTitle>
            <DialogDescription>
              Assistance directe pour votre compte étudiant, vos souscriptions
              ou vos suggestions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-[13.5px]">
            <div className="rounded-2xl border border-border bg-secondary/40 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-muted-foreground flex items-center gap-2">
                  <Phone className="h-4 w-4 text-primary shrink-0" />
                  <span>Numéro à contacter :</span>
                </span>
                <a
                  href="tel:+221768219139"
                  className="font-mono font-bold text-foreground hover:text-primary transition-colors"
                >
                  +221 76 821 91 39
                </a>
              </div>

              <div className="h-px w-full bg-border/70" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-muted-foreground flex items-center gap-2">
                  <Mail className="h-4 w-4 text-primary shrink-0" />
                  <span>E-mail :</span>
                </span>
                <a
                  href="mailto:tallathiam232@gmail.com"
                  className="font-mono font-bold text-primary hover:underline break-all"
                >
                  tallathiam232@gmail.com
                </a>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setContactModalOpen(false)}>Fermer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
