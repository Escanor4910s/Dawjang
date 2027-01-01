import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Flag,
  GraduationCap,
  Highlighter,
  Home,
  Layers,
  Lightbulb,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import {
  MOTION_EASE,
  MaskedLineReveal,
  ScrollHandoffBridge,
} from "./LandingMotionPrimitives";

export type AuthenticViewId =
  | "dashboard"
  | "courses"
  | "qcm"
  | "summaries"
  | "smart-flashcards"
  | "exams";

type QcmMode = "entrainement" | "concours";
type DawiaEngine = "DAWIA 1" | "DAWIA 2";
type SummaryBranch = "objectives_verbatim" | "drive_objective_strategy";
type ConfidenceLevel = "hesitant" | "sur" | "certain";

interface RealQcmItem {
  id: string;
  courseId: string;
  subject: string;
  format: "Groupage" | "Censure" | "Jumelage" | "Élection";
  sourceSlide: string;
  stem: string;
  assertions?: string[];
  jumelagePair?: { a: string; b: string };
  options: Array<{ letter: string; text: string; isCorrect: boolean }>;
  explanation: string;
}

const REAL_QCM_SESSION: RealQcmItem[] = [
  {
    id: "q1-groupage",
    courseId: "anemies-ucad",
    subject: "Hématologie · Prof. S. Diop",
    format: "Groupage",
    sourceSlide: "DIAPO 5",
    stem: "Concernant le diagnostic biologique d'une anémie ferriprive pure non compliquée chez l'adulte, quelles propositions sont exactes ?",
    assertions: [
      "1. VGM < 80 fL (microcytose) avec TCMH < 27 pg (hypochromie)",
      "2. Taux de réticulocytes < 80 000/mm³ traduisant un caractère arégénératif",
      "3. Ferritinémie effondrée avec CTFT augmentée par synthèse compensatrice",
      "4. Coefficient de saturation de la transferrine supérieur à 45 %",
    ],
    options: [
      { letter: "A", text: "1 + 2 + 3 uniquement", isCorrect: true },
      { letter: "B", text: "1 + 3 uniquement", isCorrect: false },
      { letter: "C", text: "2 + 4 uniquement", isCorrect: false },
      { letter: "D", text: "4 uniquement", isCorrect: false },
      { letter: "E", text: "Toutes les propositions (1 + 2 + 3 + 4)", isCorrect: false },
    ],
    explanation:
      "La carence martiale pure associe microcytose (VGM < 80 fL), hypochromie (TCMH < 27 pg), arégénérativité (< 80 000/mm³), ferritinémie basse et CTFT augmentée. Le CST est abaissé (< 16 %) et non > 45 % (qui évoque une surcharge en fer).",
  },
  {
    id: "q2-censure",
    courseId: "anemies-ucad",
    subject: "Hématologie · Prof. S. Diop",
    format: "Censure",
    sourceSlide: "DIAPO 9",
    stem: "Toutes les affirmations suivantes sur les seuils d'hémoglobine définissant une anémie et sa prise en charge sont exactes, SAUF UNE. Laquelle ?",
    options: [
      { letter: "A", text: "Homme adulte : hémoglobine < 13 g/dL", isCorrect: false },
      { letter: "B", text: "Femme enceinte et enfant : hémoglobine < 11 g/dL", isCorrect: false },
      { letter: "C", text: "Nouveau-né à terme : hémoglobine < 14 g/dL", isCorrect: false },
      {
        letter: "D",
        text: "Le fer per os est indiqué en première intention dans l'anémie inflammatoire pure",
        isCorrect: true,
      },
      {
        letter: "E",
        text: "Dans la carence martiale, le traitement par sels ferreux est poursuivi après normalisation de l'Hb pour reconstituer les réserves",
        isCorrect: false,
      },
    ],
    explanation:
      "Le fer est formellement contre-indiqué dans l'anémie inflammatoire pure (fer séquestré par l'hepcidine, risque de surcharge et de prolifération bactérienne). Seul le traitement étiologique de l'inflammation corrige l'anémie.",
  },
  {
    id: "q3-jumelage",
    courseId: "drepano-ucad",
    subject: "Hémoglobinopathies · M1 UCAD",
    format: "Jumelage",
    sourceSlide: "DIAPO 12",
    stem: "Évaluez les deux assertions ci-dessous ainsi que leur lien de causalité :",
    jumelagePair: {
      a: "Dans la drépanocytose homozygote SS, l'hydroxyurée doit être suspendue provisoirement si les PNN chutent sous 1 G/L ou les plaquettes sous 100 G/L",
      b: "L'hydroxyurée exerce une myélotoxicité réversible dose-dépendante imposant une surveillance régulière de l'hémogramme",
    },
    options: [
      { letter: "A", text: "Vrai / Vrai — avec lien de causalité", isCorrect: true },
      { letter: "B", text: "Vrai / Vrai — sans lien de causalité", isCorrect: false },
      { letter: "C", text: "Vrai / Faux", isCorrect: false },
      { letter: "D", text: "Faux / Vrai", isCorrect: false },
      { letter: "E", text: "Faux / Faux", isCorrect: false },
    ],
    explanation:
      "Les deux assertions sont exactes et directement liées : la toxicité hématologique réversible de l'hydroxyurée (posologie initiale 15 mg/kg/j, max 35 mg/kg/j) justifie les seuils d'arrêt temporaire (PNN < 1 G/L, plaquettes < 100 G/L).",
  },
  {
    id: "q4-election",
    courseId: "cardio-rm",
    subject: "Cardiologie · Sémiologie",
    format: "Élection",
    sourceSlide: "DIAPO 7",
    stem: "Parmi ces signes auscultatoires, lequel disparaît spécifiquement lorsqu'un rétrécissement mitral pur passe en fibrillation atriale ?",
    options: [
      { letter: "A", text: "L'éclat du premier bruit (B1) à la pointe", isCorrect: false },
      { letter: "B", text: "Le claquement d'ouverture mitrale (COM)", isCorrect: false },
      { letter: "C", text: "Le renforcement présystolique du roulement diastolique", isCorrect: true },
      { letter: "D", text: "L'éclat du B2 au foyer pulmonaire en cas d'HTAP", isCorrect: false },
      { letter: "E", text: "Le roulement protodiastolique en décubitus latéral gauche", isCorrect: false },
    ],
    explanation:
      "Le renforcement présystolique est directement produit par la contraction atriale (systole auriculaire) en fin de diastole : il disparaît dès l'installation d'une fibrillation atriale.",
  },
];

const REAL_COURSES = [
  {
    id: "anemies-ucad",
    title: "Anémies : Diagnostic et prise en charge",
    author: "Prof. Saliou Diop · FMPO UCAD",
    subject: "Hématologie",
    slides: 24,
    updatedAt: "Il y a 2 h",
  },
  {
    id: "drepano-ucad",
    title: "Hémoglobinopathies : Drépanocytose & Thalassémies (M1)",
    author: "Service d'Hématologie Clinique · UCAD",
    subject: "Hématologie",
    slides: 31,
    updatedAt: "Hier",
  },
  {
    id: "cardio-rm",
    title: "Rétrécissement Mitral — Sémiologie & Complications",
    author: "Cardiologie · Semestre 8",
    subject: "Cardiologie",
    slides: 26,
    updatedAt: "Il y a 3 j",
  },
];

const REAL_QCM_FORMATS = [
  "Élection (QCU)",
  "Censure (SAUF UNE)",
  "Groupage",
  "Jumelage (PARCE QUE)",
  "Association",
  "Complément multiple",
  "Cas appliqués",
];

interface SmartDemoCard {
  id: string;
  modality: "cloze" | "true_false" | "mcq";
  modalityLabel: string;
  chapter: string;
  sourceSlide: string;
  prompt: string;
  hint: string;
  clozeBefore?: string;
  clozeTarget?: string;
  clozeAfter?: string;
  trueFalseAnswer?: boolean;
  mcqOptions?: Array<{ label: string; correct: boolean }>;
  explanation: string;
  isRemediation?: boolean;
}

const INITIAL_SMART_CARDS: SmartDemoCard[] = [
  {
    id: "sf-1",
    modality: "cloze",
    modalityLabel: "Texte à trous (Cloze)",
    chapter: "Hématologie · Réticulocytes",
    sourceSlide: "DIAPO 6",
    prompt: "Complétez le seuil décisionnel séparant une anémie centrale d'une anémie périphérique :",
    clozeBefore: "Une anémie est dite arégénérative (origine centrale) lorsque le taux de réticulocytes est inférieur à",
    clozeTarget: "80 000 / mm³ (ou < 120 G/L selon automate)",
    clozeAfter: "et régénérative (hémolyse ou hémorragie aiguë) au-dessus de ce seuil.",
    hint: "Seuil de référence enseigné dans le cours du Prof. Saliou Diop (UCAD).",
    explanation:
      "Le taux de réticulocytes distingue immédiatement une insuffisance de production médullaire (arégénérative) d'une perte/destruction périphérique (régénérative).",
  },
  {
    id: "sf-2",
    modality: "true_false",
    modalityLabel: "Vrai / Faux clinique",
    chapter: "Hémoglobinopathies · Drépanocytose",
    sourceSlide: "DIAPO 10",
    prompt: "La drépanocytose résulte d'une mutation ponctuelle GAG → GTG sur le codon 6 du gène de la chaîne β-globine (substitution acide glutamique → valine).",
    trueFalseAnswer: true,
    hint: "Vérifiez le numéro du codon et l'acide aminé substitué (Glu → Val).",
    explanation:
      "Vrai : la substitution hydrophobe Glu6Val sur la chaîne β provoque la polymérisation de l'HbS en hypoxie et la falciformation des hématies.",
  },
  {
    id: "sf-3",
    modality: "mcq",
    modalityLabel: "QCM rapide FSRS-6",
    chapter: "Cardiologie · Rétrécissement Mitral",
    sourceSlide: "DIAPO 14",
    prompt: "Quelle classe d'anticoagulants est strictement indiquée devant un rétrécissement mitral serré en fibrillation atriale ?",
    mcqOptions: [
      { label: "Antivitamines K (AVK) avec INR cible 2–3", correct: true },
      { label: "Anticoagulants oraux directs (AOD — apixaban)", correct: false },
      { label: "Aspirine 75 mg/j en monothérapie", correct: false },
    ],
    hint: "Les valvulopathies mitrales rhumatismales modérées à serrées contre-indiquent une classe récente.",
    explanation:
      "Les AVK restent le seul traitement anticoagulant oral validé dans le RM modéré à serré en FA ; les AOD y sont contre-indiqués.",
  },
];

const VIGNETTE_SEGMENTS = [
  { id: "v1", text: "Patiente de 28 ans, consultée pour dyspnée d'effort et pâleur cutanéo-muqueuse.", highlightable: false },
  { id: "v2", text: "NFS : Hb = 8,4 g/dL, VGM = 68 fL, CCMH = 29 %,", highlightable: true },
  { id: "v3", text: "réticulocytes = 42 000/mm³.", highlightable: true },
  { id: "v4", text: "Bilan martial : ferritinémie = 9 µg/L, CTFT = 84 µmol/L, CRP = 2 mg/L.", highlightable: true },
];

const ACTIVITY_28_DAYS = [
  1, 2, 0, 2, 3, 2, 1,
  2, 3, 3, 1, 0, 2, 3,
  2, 2, 3, 3, 2, 1, 2,
  3, 2, 3, 3, 2, 3, 3,
];

interface AuthenticStudioPreviewProps {
  activeView: AuthenticViewId;
  onChangeView: (view: AuthenticViewId) => void;
}

export const AuthenticStudioPreview: React.FC<AuthenticStudioPreviewProps> = ({
  activeView,
  onChangeView,
}) => {
  const stageRef = useRef<HTMLElement | null>(null);
  const reduced = useReducedMotion();

  // Sidebar state mirroring AppSidebar.tsx
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [fichesExpanded, setFichesExpanded] = useState(true);

  // Dashboard goals
  const [goals, setGoals] = useState([
    { id: "g1", label: "Consolider mes notions à revoir du jour (FSRS-6)", done: true },
    { id: "g2", label: "Boucler la série Hématologie (DAWIA 2 · Mode Concours)", done: false },
    { id: "g3", label: "Réviser le Playbook Jour J — Anémies Microcytaires", done: false },
  ]);

  // QCM real engine state (docimologie-qcm-dawia.md)
  const [qcmIdx, setQcmIdx] = useState(0);
  const [qcmMode, setQcmMode] = useState<QcmMode>("concours");
  const [dawiaEngine, setDawiaEngine] = useState<DawiaEngine>("DAWIA 2");
  const [annaleCalibrated, setAnnaleCalibrated] = useState(true);
  const [qcmAnswers, setQcmAnswers] = useState<Record<string, string>>({});
  const [qcmSeconds, setQcmSeconds] = useState(74);

  // Summary real engine state (ENGINE_STRICT_RULES.md rem-v3-dual)
  const [summaryBranch, setSummaryBranch] = useState<SummaryBranch>("objectives_verbatim");
  const [maskThresholds, setMaskThresholds] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Smart Flashcards real arena state (SmartArenaView.tsx)
  const [smartQueue, setSmartQueue] = useState<SmartDemoCard[]>(INITIAL_SMART_CARDS);
  const [smartRevealed, setSmartRevealed] = useState(false);
  const [smartPicked, setSmartPicked] = useState<string | null>(null);
  const [hintRevealed, setHintRevealed] = useState(false);
  const [confidence, setConfidence] = useState<ConfidenceLevel>("sur");

  // Examen Blanc real state (ExamenBlanc.tsx)
  const [examSeconds, setExamSeconds] = useState(54 * 60 + 18);
  const [highlightedVignette, setHighlightedVignette] = useState<Record<string, boolean>>({
    v2: true,
    v4: true,
  });
  const [examPickedOption, setExamPickedOption] = useState<string | null>("A");
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [examGrid, setExamGrid] = useState<Record<number, "idle" | "done" | "flag">>({
    1: "done",
    2: "done",
    3: "done",
    4: "flag",
    5: "done",
    6: "done",
    7: "done",
    8: "done",
    9: "flag",
    10: "done",
    11: "idle",
    12: "idle",
  });

  // Scroll-linked 3D perspective lift-in transition into the Studio showcase
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start 94%", "start 30%"],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 130,
    damping: 26,
    mass: 0.65,
  });
  const rotateX = useTransform(smoothProgress, [0, 1], [6, 0]);
  const scale = useTransform(smoothProgress, [0, 1], [0.96, 1]);
  const translateY = useTransform(smoothProgress, [0, 1], [28, 0]);

  useEffect(() => {
    if (activeView !== "qcm" && activeView !== "exams") return;
    const id = window.setInterval(() => {
      if (activeView === "qcm") {
        setQcmSeconds((s) => s + 1);
      } else if (activeView === "exams" && !examSubmitted) {
        setExamSeconds((s) => (s > 0 ? s - 1 : 3600));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeView, examSubmitted]);

  const activeQcm = REAL_QCM_SESSION[qcmIdx];
  const activeQcmPicked = qcmAnswers[activeQcm.id] ?? null;
  const qcmScoreSummary = REAL_QCM_SESSION.reduce(
    (acc, q) => {
      const picked = qcmAnswers[q.id];
      if (!picked) return acc;
      const isRight = q.options.some((o) => o.letter === picked && o.isCorrect);
      if (isRight) acc.right += 1;
      else acc.wrong += 1;
      return acc;
    },
    { right: 0, wrong: 0 }
  );

  const currentSmartCard = smartQueue[0] ?? null;
  const completedGoals = goals.filter((g) => g.done).length;

  const formatTimer = (total: number) => {
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const handleRateSmartCard = (again: boolean) => {
    if (!currentSmartCard) return;
    setSmartRevealed(false);
    setSmartPicked(null);
    setHintRevealed(false);
    setSmartQueue((prev) => {
      const rest = prev.slice(1);
      return again
        ? [...rest, { ...currentSmartCard, isRemediation: true }]
        : rest;
    });
  };

  const toggleExamCell = (qNum: number) => {
    setExamGrid((prev) => {
      const curr = prev[qNum] ?? "idle";
      const next = curr === "idle" ? "done" : curr === "done" ? "flag" : "idle";
      return { ...prev, [qNum]: next };
    });
  };

  const NAV_ITEMS: Array<{
    id: AuthenticViewId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: "dashboard", label: "Accueil", icon: Home },
    { id: "courses", label: "Cours", icon: BookOpen },
    { id: "qcm", label: "QCM", icon: CheckCircle2 },
    { id: "summaries", label: "Résumés", icon: FileText },
    {
      id: "smart-flashcards",
      label: "Smart Flashcards",
      icon: Sparkles,
      badge: smartQueue.length > 0 ? String(smartQueue.length) : undefined,
    },
    { id: "exams", label: "Examens", icon: GraduationCap },
  ];

  const SECONDARY_PREVIEW_LINKS = [
    { label: "Agenda", to: "/planning", icon: CalendarDays },
    { label: "Progrès", to: "/stats", icon: TrendingUp },
    { label: "Ciblage", to: "/predictions", icon: Target },
    { label: "Duels", to: "/duels", icon: Swords },
    { label: "Communauté", to: "/community", icon: MessageSquare },
  ];

  return (
    <section
      id="studio-demo"
      ref={stageRef}
      aria-label="Aperçu interactif fidèle du studio DawJang"
      className="relative mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6 pb-16 sm:pt-10 sm:pb-24"
    >
      {/* Cross-Section Scroll Handoff Crest — peeks into the Hero/Marquee above and rides down to dock here */}
      <ScrollHandoffBridge
        startY={-88}
        startRotate={-3.5}
        startScale={0.9}
        className="mb-8 flex justify-start"
      >
        <div className="inline-flex flex-wrap items-center gap-3 px-4 py-2.5 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] shadow-[4px_4px_0px_var(--nb-lime)]">
          <span className="nb-mono text-[11px] font-extrabold text-[#D9FB52]">
            01 · DÉMONSTRATION MOTEURS RÉELS
          </span>
          <span aria-hidden="true" className="text-white/30">
            ·
          </span>
          <span className="nb-mono text-[11px] font-bold text-[#FAF6EC]/85">
            DAWIA 1/2 · rem-v3-dual · FSRS-6
          </span>
        </div>
      </ScrollHandoffBridge>

      {/* Editorial Header */}
      <div className="max-w-2xl mb-10 sm:mb-12 space-y-3">
        <h2 className="nb-display text-[32px] sm:text-[46px] text-[var(--nb-ink)]">
          <MaskedLineReveal inView>Le vrai studio DawJang,</MaskedLineReveal>
          <MaskedLineReveal inView delay={0.08}>
            avec ses règles{" "}
            <span className="text-[var(--nb-coral)]">exactes.</span>
          </MaskedLineReveal>
        </h2>
        <p className="text-[15.5px] sm:text-[17px] leading-[1.6] text-[var(--nb-ink-muted)]">
          Testez en direct le Constructeur QCM (DAWIA 2 · Groupage, Censure,
          Jumelage), le compilateur dual de synthèses, les Smart Flashcards
          multi-modalités et la salle d&apos;Examen Blanc.
        </p>
      </div>

      {/* Perspective container for smooth scroll-linked arrival */}
      <div style={{ perspective: "1500px" }}>
        <motion.div
          style={
            reduced
              ? undefined
              : {
                  rotateX,
                  scale,
                  y: translateY,
                  transformOrigin: "center top",
                }
          }
          className="rounded-[16px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] shadow-[6px_6px_0px_var(--nb-border)] dark:shadow-[6px_6px_0px_var(--nb-lime)] overflow-hidden"
        >
          {/* Mobile Horizontal Authentic Nav Rail (< md) */}
          <div className="md:hidden border-b-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] px-2.5 py-2 overflow-x-auto">
            <div
              className="flex items-center gap-1.5 w-max"
              role="tablist"
              aria-label="Vues du studio DawJang"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeView(item.id)}
                    className={`min-h-[40px] px-3 rounded-[9px] border-[1.5px] text-[12.5px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC]"
                        : "border-transparent bg-transparent text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.badge && (
                      <span
                        className={`nb-mono text-[10px] px-1.5 py-0.5 rounded-[5px] leading-none font-extrabold ${
                          active
                            ? "bg-[#D9FB52] text-[#17131F]"
                            : "bg-[var(--nb-surface-alt)] text-[var(--nb-ink)]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] min-h-[600px]">
            {/* Faithful Desktop AppSidebar mirroring src/components/AppSidebar.tsx */}
            <aside
              aria-label="Barre latérale du studio DawJang"
              className={`hidden md:flex flex-col justify-between border-r-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] transition-[width] duration-200 ease-out ${
                sidebarCollapsed ? "w-[74px]" : "w-[244px]"
              }`}
            >
              <div>
                {/* Brand Row — Locked DawJangDragonIcon + Wordmark */}
                <div className="h-16 px-3.5 border-b border-[var(--nb-border-soft)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <DawJangDragonIcon className="h-8 w-8 shrink-0" />
                    {!sidebarCollapsed && (
                      <div className="min-w-0 leading-tight">
                        <DawJangWordmark size="sm" />
                        <div className="text-[10.5px] font-semibold text-[var(--nb-ink-muted)] truncate">
                          Studio Académique
                        </div>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed((c) => !c)}
                    aria-label={
                      sidebarCollapsed
                        ? "Déplier le menu du studio"
                        : "Réduire le menu du studio"
                    }
                    className="h-8 w-8 shrink-0 rounded-[8px] inline-flex items-center justify-center text-[var(--nb-ink-muted)] hover:bg-[var(--nb-surface)] hover:text-[var(--nb-ink)] transition-colors cursor-pointer"
                  >
                    {sidebarCollapsed ? (
                      <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Primary Navigation matching real AppSidebar order */}
                <nav
                  className="p-2.5 space-y-1"
                  aria-label="Navigation interne du studio"
                >
                  {(
                    ["dashboard", "courses", "qcm", "summaries"] as AuthenticViewId[]
                  ).map((id) => {
                    const item = NAV_ITEMS.find((n) => n.id === id)!;
                    const Icon = item.icon;
                    const active = activeView === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChangeView(id)}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={`w-full min-h-[38px] px-2.5 rounded-[9px] flex items-center gap-2.5 text-[13px] font-bold transition-colors cursor-pointer border-[1.5px] ${
                          active
                            ? "border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] shadow-[2px_2px_0px_var(--nb-lime)]"
                            : "border-transparent text-[var(--nb-ink-muted)] hover:bg-[var(--nb-surface)] hover:text-[var(--nb-ink)]"
                        } ${sidebarCollapsed ? "justify-center" : ""}`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {!sidebarCollapsed && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </button>
                    );
                  })}

                  {/* Collapsible "Fiches" group matching real AppSidebar.tsx */}
                  <div className="pt-0.5">
                    {!sidebarCollapsed ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setFichesExpanded((e) => !e)}
                          aria-expanded={fichesExpanded}
                          className="w-full min-h-[36px] px-2.5 rounded-[9px] flex items-center justify-between text-[13px] font-bold text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Fiches</span>
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform duration-200 ${
                              fichesExpanded ? "rotate-180" : ""
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        {fichesExpanded && (
                          <div className="pl-3 mt-0.5 space-y-1">
                            <Link
                              to="/flashcards"
                              className="w-full min-h-[34px] px-2.5 rounded-[8px] flex items-center gap-2 text-[12.5px] font-semibold text-[var(--nb-ink-muted)] hover:bg-[var(--nb-surface)] hover:text-[var(--nb-ink)] transition-colors"
                            >
                              <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">Flashcards</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => onChangeView("smart-flashcards")}
                              className={`w-full min-h-[36px] px-2.5 rounded-[9px] flex items-center justify-between gap-2 text-[12.5px] font-bold transition-colors cursor-pointer border-[1.5px] ${
                                activeView === "smart-flashcards"
                                  ? "border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] shadow-[2px_2px_0px_var(--nb-lime)]"
                                  : "border-transparent text-[var(--nb-ink-muted)] hover:bg-[var(--nb-surface)] hover:text-[var(--nb-ink)]"
                              }`}
                            >
                              <span className="inline-flex items-center gap-2 truncate">
                                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">Smart Flashcards</span>
                              </span>
                              {smartQueue.length > 0 && (
                                <span
                                  className={`nb-mono text-[10px] px-1.5 py-0.5 rounded-[5px] font-extrabold ${
                                    activeView === "smart-flashcards"
                                      ? "bg-[#D9FB52] text-[#17131F]"
                                      : "bg-[var(--nb-surface-alt)] text-[var(--nb-ink)]"
                                  }`}
                                >
                                  {smartQueue.length}
                                </span>
                              )}
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onChangeView("smart-flashcards")}
                        title="Smart Flashcards"
                        className={`w-full min-h-[38px] rounded-[9px] flex items-center justify-center border-[1.5px] transition-colors cursor-pointer ${
                          activeView === "smart-flashcards"
                            ? "border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC]"
                            : "border-transparent text-[var(--nb-ink-muted)] hover:bg-[var(--nb-surface)]"
                        }`}
                      >
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {/* Examens */}
                  <button
                    type="button"
                    onClick={() => onChangeView("exams")}
                    title={sidebarCollapsed ? "Examens" : undefined}
                    className={`w-full min-h-[38px] px-2.5 rounded-[9px] flex items-center gap-2.5 text-[13px] font-bold transition-colors cursor-pointer border-[1.5px] ${
                      activeView === "exams"
                        ? "border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] shadow-[2px_2px_0px_var(--nb-lime)]"
                        : "border-transparent text-[var(--nb-ink-muted)] hover:bg-[var(--nb-surface)] hover:text-[var(--nb-ink)]"
                    } ${sidebarCollapsed ? "justify-center" : ""}`}
                  >
                    <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!sidebarCollapsed && <span className="truncate">Examens</span>}
                  </button>

                  {/* Secondary Nav Items mirroring AppSidebar.tsx */}
                  {!sidebarCollapsed && (
                    <div className="pt-2.5 mt-2.5 border-t border-[var(--nb-border-soft)] space-y-0.5">
                      <div className="px-2.5 pb-1 nb-mono text-[9.5px] font-bold uppercase tracking-[0.08em] text-[var(--nb-ink-muted)]">
                        Outils studio
                      </div>
                      {SECONDARY_PREVIEW_LINKS.map((sec) => {
                        const SecIcon = sec.icon;
                        return (
                          <Link
                            key={sec.label}
                            to={sec.to}
                            className="w-full min-h-[32px] px-2.5 rounded-[8px] flex items-center gap-2.5 text-[12px] font-semibold text-[var(--nb-ink-muted)] hover:bg-[var(--nb-surface)] hover:text-[var(--nb-ink)] transition-colors"
                          >
                            <SecIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{sec.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </nav>
              </div>

              {/* Bottom Companion + Profile Footer mirroring AppSidebar.tsx */}
              <div className="p-3 border-t border-[var(--nb-border-soft)] space-y-2.5">
                {!sidebarCollapsed && (
                  <div className="px-2.5 py-2 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-extrabold text-[var(--nb-ink)] truncate">
                          Dragon Gardien
                        </div>
                        <div className="nb-mono text-[10px] text-[var(--nb-ink-muted)]">
                          LV.4 · 14 jours · 1 840 XP
                        </div>
                      </div>
                      <span className="nb-mono text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-[5px] bg-[#D9FB52] text-[#17131F] border border-[var(--nb-border)]">
                        FSRS
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--nb-canvas)] overflow-hidden border border-[var(--nb-border-soft)]">
                      <div className="h-full w-[74%] bg-[var(--nb-violet)]" />
                    </div>
                  </div>
                )}

                <div
                  className={`flex items-center gap-2.5 ${
                    sidebarCollapsed ? "justify-center" : ""
                  }`}
                >
                  <img
                    src="/images/landing/student-awa.jpg"
                    alt="Profil étudiant Awa Ndiaye"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 shrink-0 rounded-[8px] object-cover object-top border-[1.5px] border-[var(--nb-border)]"
                  />
                  {!sidebarCollapsed && (
                    <div className="min-w-0 leading-tight">
                      <div className="text-[12px] font-extrabold text-[var(--nb-ink)] truncate">
                        Awa Ndiaye
                      </div>
                      <div className="text-[10.5px] text-[var(--nb-ink-muted)] truncate">
                        Master 1 · FMPO UCAD
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </aside>

            {/* Main Interactive Studio Viewport */}
            <div className="flex flex-col bg-[var(--nb-surface)] min-w-0">
              {/* Clean Inner Context Bar */}
              <div className="px-4 sm:px-6 py-3 border-b border-[var(--nb-border-soft)] bg-[var(--nb-surface)] flex flex-wrap items-center justify-between gap-3">
                <div className="text-[12.5px] font-semibold text-[var(--nb-ink-muted)] flex items-center gap-2 min-w-0">
                  <span className="nb-mono font-bold text-[var(--nb-ink)]">
                    DawJang
                  </span>
                  <span aria-hidden="true">/</span>
                  <span className="truncate font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)]">
                    {NAV_ITEMS.find((n) => n.id === activeView)?.label}
                  </span>
                </div>

                <Link
                  to={
                    activeView === "dashboard"
                      ? "/dashboard"
                      : activeView === "courses"
                      ? "/library"
                      : activeView === "qcm"
                      ? "/qcm"
                      : activeView === "summaries"
                      ? "/summaries"
                      : activeView === "smart-flashcards"
                      ? "/smart-flashcards"
                      : "/examen-blanc"
                  }
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[var(--nb-ink)] hover:text-[var(--nb-coral)] dark:hover:text-[var(--nb-lime)] transition-colors"
                >
                  Ouvrir en plein écran
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {/* Smooth Cross-View Animated Content */}
              <div className="flex-1 p-4 sm:p-6 lg:p-7">
                <AnimatePresence mode="wait">
                  {/* ====================================================
                      VIEW 1 — DASHBOARD (Accueil Studio)
                      ==================================================== */}
                  {activeView === "dashboard" && (
                    <motion.div
                      key="view-dashboard"
                      initial={reduced ? undefined : { opacity: 0, y: 14 }}
                      animate={reduced ? undefined : { opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: MOTION_EASE }}
                      className="space-y-6"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--nb-border-soft)]">
                        <div>
                          <div className="text-[12px] font-semibold text-[var(--nb-ink-muted)]">
                            Bonjour, Awa · FMPO UCAD
                          </div>
                          <h3 className="nb-heading text-[24px] sm:text-[28px] text-[var(--nb-ink)] mt-0.5">
                            Votre session du jour
                          </h3>
                        </div>

                        <div className="flex items-center gap-2.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onChangeView("qcm")}
                            className="nb-btn-plum nb-btn-sm"
                          >
                            Constructeur QCM
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeView("summaries")}
                            className="nb-btn-secondary nb-btn-sm"
                          >
                            Synthèses rem-v3
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3 sm:gap-4">
                        <div className="p-3.5 sm:p-4 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)]">
                          <div className="text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--nb-ink-muted)]">
                            Score moyen
                          </div>
                          <div className="nb-display nb-mono text-[22px] sm:text-[28px] text-[var(--nb-ink)] mt-1">
                            16,4/20
                          </div>
                        </div>
                        <div className="p-3.5 sm:p-4 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)]">
                          <div className="text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--nb-ink-muted)]">
                            File FSRS-6
                          </div>
                          <div className="nb-display nb-mono text-[22px] sm:text-[28px] text-[var(--nb-coral)] dark:text-[var(--nb-lime)] mt-1">
                            {smartQueue.length} dues
                          </div>
                        </div>
                        <div className="p-3.5 sm:p-4 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)]">
                          <div className="text-[11px] font-bold uppercase tracking-[0.04em] text-[var(--nb-ink-muted)]">
                            Cours UCAD
                          </div>
                          <div className="nb-display nb-mono text-[22px] sm:text-[28px] text-[var(--nb-ink)] mt-1">
                            {REAL_COURSES.length}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        <div className="lg:col-span-7 p-4 sm:p-5 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] space-y-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="nb-heading text-[16px] text-[var(--nb-ink)]">
                              Objectifs du jour
                            </h4>
                            <span className="nb-mono text-[12px] font-bold text-[var(--nb-violet)] dark:text-[var(--nb-lime)]">
                              {completedGoals}/{goals.length} terminés
                            </span>
                          </div>

                          <div className="space-y-2">
                            {goals.map((g) => (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() =>
                                  setGoals((prev) =>
                                    prev.map((item) =>
                                      item.id === g.id
                                        ? { ...item, done: !item.done }
                                        : item
                                    )
                                  )
                                }
                                className="w-full p-2.5 rounded-[9px] border-[1.5px] border-[var(--nb-border-soft)] hover:border-[var(--nb-border)] bg-[var(--nb-canvas)] flex items-center gap-3 text-left transition-colors cursor-pointer"
                              >
                                <span
                                  className={`h-5 w-5 shrink-0 rounded-[5px] border-[1.5px] border-[var(--nb-border)] flex items-center justify-center transition-colors ${
                                    g.done
                                      ? "bg-[#D9FB52] text-[#17131F]"
                                      : "bg-[var(--nb-surface)]"
                                  }`}
                                >
                                  {g.done && (
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                </span>
                                <span
                                  className={`text-[13.5px] font-semibold ${
                                    g.done
                                      ? "line-through text-[var(--nb-ink-muted)]"
                                      : "text-[var(--nb-ink)]"
                                  }`}
                                >
                                  {g.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="lg:col-span-5 p-4 sm:p-5 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] flex flex-col justify-between gap-4">
                          <div>
                            <h4 className="nb-heading text-[16px] text-[var(--nb-ink)]">
                              Régularité · 28 jours
                            </h4>
                            <p className="text-[12.5px] text-[var(--nb-ink-muted)] mt-1">
                              Série en cours : 14 jours consécutifs
                            </p>
                          </div>

                          <div
                            className="grid grid-cols-7 gap-1.5"
                            aria-label="Grille d'activité sur 28 jours"
                          >
                            {ACTIVITY_28_DAYS.map((level, i) => (
                              <span
                                key={i}
                                className={`aspect-square rounded-[4px] border border-[var(--nb-border)]/40 ${
                                  level === 0
                                    ? "bg-[var(--nb-canvas)]"
                                    : level === 1
                                    ? "bg-[var(--nb-violet)]/35"
                                    : level === 2
                                    ? "bg-[var(--nb-violet)]"
                                    : "bg-[#D9FB52]"
                                }`}
                              />
                            ))}
                          </div>

                          <div className="text-[11.5px] text-[var(--nb-ink-muted)] flex items-center justify-between">
                            <span>Moins actif</span>
                            <span>Pic de révision</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* ====================================================
                      VIEW 2 — COURS (Bibliothèque & Supports Source)
                      ==================================================== */}
                  {activeView === "courses" && (
                    <motion.div
                      key="view-courses"
                      initial={reduced ? undefined : { opacity: 0, y: 14 }}
                      animate={reduced ? undefined : { opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: MOTION_EASE }}
                      className="space-y-5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                        <div>
                          <h3 className="nb-heading text-[22px] sm:text-[26px] text-[var(--nb-ink)]">
                            Mes cours importés
                          </h3>
                          <p className="text-[13.5px] text-[var(--nb-ink-muted)] mt-0.5">
                            Découpés automatiquement en segments [DIAPO N] pour le
                            Constructeur QCM et le Compilateur rem-v3-dual.
                          </p>
                        </div>
                        <span className="nb-mono text-[11.5px] font-bold text-[var(--nb-ink-muted)]">
                          PDF ≤ 20 Mo · DOCX · PPTX
                        </span>
                      </div>

                      <div className="space-y-3">
                        {REAL_COURSES.map((course, idx) => (
                          <div
                            key={course.id}
                            className="p-4 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="nb-mono text-[11px] font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)]">
                                {course.subject} · {course.slides} diapos · {course.updatedAt}
                              </div>
                              <div className="nb-heading text-[16px] text-[var(--nb-ink)]">
                                {course.title}
                              </div>
                              <div className="text-[12px] text-[var(--nb-ink-muted)]">
                                {course.author}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setQcmIdx(idx === 1 ? 2 : idx === 2 ? 3 : 0);
                                  onChangeView("qcm");
                                }}
                                className="nb-btn-plum nb-btn-sm"
                              >
                                QCM DAWIA
                              </button>
                              <button
                                type="button"
                                onClick={() => onChangeView("summaries")}
                                className="nb-btn-secondary nb-btn-sm"
                              >
                                Synthèse v3
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {/* ====================================================
                      VIEW 3 — CONSTRUCTEUR QCM (100% Règle docimologie-qcm-dawia.md)
                      ==================================================== */}
                  {activeView === "qcm" && (
                    <motion.div
                      key="view-qcm"
                      initial={reduced ? undefined : { opacity: 0, y: 14 }}
                      animate={reduced ? undefined : { opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: MOTION_EASE }}
                      className="space-y-5"
                    >
                      {/* Top Control Bar: DAWIA 1/2 + Entraînement/Concours + Calibrage Annales */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-[var(--nb-border-soft)]">
                        <div className="flex flex-wrap items-center gap-2">
                          <div
                            className="inline-flex rounded-[9px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] overflow-hidden"
                            role="group"
                            aria-label="Moteur DAWIA"
                          >
                            {(["DAWIA 1", "DAWIA 2"] as DawiaEngine[]).map((eng) => (
                              <button
                                key={eng}
                                type="button"
                                onClick={() => setDawiaEngine(eng)}
                                className={`min-h-[34px] px-3 nb-mono text-[11.5px] font-extrabold transition-colors cursor-pointer ${
                                  dawiaEngine === eng
                                    ? "bg-[var(--nb-plum)] text-[#D9FB52]"
                                    : "text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                                }`}
                              >
                                {eng}
                              </button>
                            ))}
                          </div>

                          <div
                            className="inline-flex rounded-[9px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] overflow-hidden"
                            role="group"
                            aria-label="Mode de génération QCM"
                          >
                            {(
                              [
                                { id: "entrainement", label: "Entraînement" },
                                { id: "concours", label: "Concours" },
                              ] as const
                            ).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setQcmMode(m.id)}
                                className={`min-h-[34px] px-3 text-[12px] font-extrabold transition-colors cursor-pointer ${
                                  qcmMode === m.id
                                    ? "bg-[#D9FB52] text-[#17131F]"
                                    : "text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                                }`}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={() => setAnnaleCalibrated((v) => !v)}
                            className={`min-h-[34px] px-3 rounded-[9px] border-[1.5px] text-[11.5px] font-extrabold transition-colors cursor-pointer ${
                              annaleCalibrated
                                ? "border-[var(--nb-border)] bg-[#CFC2FF] text-[#17131F]"
                                : "border-[var(--nb-border-soft)] bg-[var(--nb-canvas)] text-[var(--nb-ink-muted)]"
                            }`}
                          >
                            Calibrage Annales : {annaleCalibrated ? "ACTIF" : "OFF"}
                          </button>
                        </div>

                        {/* Continuous Score & Chronometer (docimologie-qcm-dawia.md §3) */}
                        <div className="flex items-center gap-3 nb-mono text-[12px] font-extrabold">
                          <span className="text-[#15803D] dark:text-[#4ADE80]">
                            ✓ {qcmScoreSummary.right}
                          </span>
                          <span className="text-[#B91C1C] dark:text-[#F87171]">
                            ✗ {qcmScoreSummary.wrong}
                          </span>
                          <span className="px-2.5 py-1 rounded-[7px] border border-[var(--nb-border)] bg-[var(--nb-canvas)] inline-flex items-center gap-1.5 text-[var(--nb-ink)]">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {formatTimer(qcmSeconds)}
                          </span>
                        </div>
                      </div>

                      {/* Exact Color-Coded Progress Bar (Vert / Rouge / Terre cuite / Gris — docimologie-qcm-dawia.md §3) */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div
                          className="flex items-center gap-2"
                          role="tablist"
                          aria-label="Navigation des questions QCM"
                        >
                          {REAL_QCM_SESSION.map((q, idx) => {
                            const picked = qcmAnswers[q.id];
                            const isCurrent = idx === qcmIdx;
                            let pillStyle =
                              "bg-[var(--nb-canvas)] text-[var(--nb-ink-muted)] border-[var(--nb-border-soft)]";
                            if (picked) {
                              const correct = q.options.some(
                                (o) => o.letter === picked && o.isCorrect
                              );
                              pillStyle = correct
                                ? "bg-[#15803D] text-white border-[#14532D]"
                                : "bg-[#B91C1C] text-white border-[#7F1D1D]";
                            } else if (isCurrent) {
                              pillStyle =
                                "bg-[#F2644E] text-[#17131F] border-[var(--nb-border)] shadow-[2px_2px_0px_var(--nb-border)]";
                            }

                            return (
                              <button
                                key={q.id}
                                type="button"
                                role="tab"
                                aria-selected={isCurrent}
                                onClick={() => setQcmIdx(idx)}
                                className={`h-9 min-w-[38px] px-2.5 rounded-[8px] border-[1.5px] nb-mono text-[12px] font-extrabold transition-colors cursor-pointer ${pillStyle} ${
                                  isCurrent && picked
                                    ? "ring-2 ring-offset-1 ring-[#F2644E]"
                                    : ""
                                }`}
                              >
                                {idx + 1} · {q.format.slice(0, 4)}
                              </button>
                            );
                          })}
                        </div>

                        <span className="nb-mono text-[11px] font-bold text-[var(--nb-ink-muted)]">
                          {dawiaEngine === "DAWIA 2"
                            ? "Raisonnement clinique approfondi"
                            : "Génération haute vitesse"}{" "}
                          · [{activeQcm.sourceSlide}]
                        </span>
                      </div>

                      {/* Real Question Stage */}
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] nb-mono font-bold text-[var(--nb-ink-muted)]">
                          <span>
                            Format :{" "}
                            <strong className="text-[var(--nb-coral)] dark:text-[var(--nb-lime)]">
                              {activeQcm.format}
                            </strong>{" "}
                            · {activeQcm.subject}
                          </span>
                          <span>
                            Question {qcmIdx + 1} / {REAL_QCM_SESSION.length}
                          </span>
                        </div>

                        <p className="nb-heading text-[17px] sm:text-[19.5px] leading-[1.38] text-[var(--nb-ink)]">
                          {activeQcm.stem}
                        </p>

                        {/* Groupage Assertions */}
                        {activeQcm.assertions && (
                          <div className="p-3.5 rounded-[10px] border-[1.5px] border-[var(--nb-border-soft)] bg-[var(--nb-canvas)] space-y-1.5 text-[13.5px] font-medium text-[var(--nb-ink)]">
                            {activeQcm.assertions.map((line) => (
                              <div key={line}>{line}</div>
                            ))}
                          </div>
                        )}

                        {/* Jumelage "PARCE QUE" Pair */}
                        {activeQcm.jumelagePair && (
                          <div className="p-4 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] space-y-2.5 text-[13.5px] text-[var(--nb-ink)]">
                            <div>
                              <span className="nb-mono text-[10.5px] font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)] mr-2">
                                ASSERTION 1 :
                              </span>
                              <span className="font-semibold">
                                {activeQcm.jumelagePair.a}
                              </span>
                            </div>
                            <div className="inline-block px-2.5 py-0.5 rounded-[6px] bg-[#D9FB52] text-[#17131F] nb-mono text-[11px] font-extrabold border border-[var(--nb-border)]">
                              PARCE QUE
                            </div>
                            <div>
                              <span className="nb-mono text-[10.5px] font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)] mr-2">
                                ASSERTION 2 :
                              </span>
                              <span className="font-semibold">
                                {activeQcm.jumelagePair.b}
                              </span>
                            </div>
                          </div>
                        )}

                        {/* 5 Propositions A-E (Official Docimology) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {activeQcm.options.map((opt) => {
                            const isPicked = activeQcmPicked === opt.letter;
                            const showResult = activeQcmPicked !== null;
                            let stateClasses =
                              "border-[var(--nb-border)] bg-[var(--nb-surface)] hover:bg-[var(--nb-canvas)]";
                            if (showResult && opt.isCorrect) {
                              stateClasses =
                                "border-[#15803D] bg-[var(--nb-success-bg)] text-[var(--nb-success-ink)]";
                            } else if (showResult && isPicked && !opt.isCorrect) {
                              stateClasses =
                                "border-[#B91C1C] bg-[var(--nb-danger-bg)] text-[var(--nb-danger-ink)]";
                            }

                            return (
                              <button
                                key={opt.letter}
                                type="button"
                                onClick={() =>
                                  setQcmAnswers((prev) => ({
                                    ...prev,
                                    [activeQcm.id]: opt.letter,
                                  }))
                                }
                                className={`p-3 rounded-[10px] border-[1.5px] text-left flex items-start gap-2.5 transition-colors cursor-pointer ${stateClasses}`}
                              >
                                <span className="nb-mono h-6 w-6 shrink-0 rounded-[6px] border-[1.5px] border-current flex items-center justify-center text-[11px] font-extrabold">
                                  {opt.letter}
                                </span>
                                <span className="text-[13px] font-semibold leading-snug">
                                  {opt.text}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {activeQcmPicked && (
                          <motion.div
                            initial={reduced ? undefined : { opacity: 0, y: 8 }}
                            animate={reduced ? undefined : { opacity: 1, y: 0 }}
                            transition={{ duration: 0.22, ease: MOTION_EASE }}
                            className="p-4 rounded-[11px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="nb-mono text-[11px] font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)]">
                                CORRECTION ARGUMENTÉE · ANCRAGE [{activeQcm.sourceSlide}]
                              </span>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQcmAnswers((prev) => {
                                      const copy = { ...prev };
                                      delete copy[activeQcm.id];
                                      return copy;
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-[12px] font-bold text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)] cursor-pointer"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Réessayer
                                </button>
                                {qcmIdx < REAL_QCM_SESSION.length - 1 && (
                                  <button
                                    type="button"
                                    onClick={() => setQcmIdx((i) => i + 1)}
                                    className="inline-flex items-center gap-1 text-[12px] font-extrabold text-[var(--nb-coral)] dark:text-[var(--nb-lime)] cursor-pointer"
                                  >
                                    Question suivante
                                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-[13.5px] leading-relaxed text-[var(--nb-ink)]">
                              {activeQcm.explanation}
                            </p>
                          </motion.div>
                        )}

                        <div className="pt-3 border-t border-[var(--nb-border-soft)] text-[11.5px] text-[var(--nb-ink-muted)]">
                          <span className="font-bold text-[var(--nb-ink)]">
                            7 formats docimologiques :
                          </span>{" "}
                          {REAL_QCM_FORMATS.join(" · ")}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* ====================================================
                      VIEW 4 — SYNTHÈSES (100% Compilateur Dual rem-v3-dual)
                      ==================================================== */}
                  {activeView === "summaries" && (
                    <motion.div
                      key="view-summaries"
                      initial={reduced ? undefined : { opacity: 0, y: 14 }}
                      animate={reduced ? undefined : { opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: MOTION_EASE }}
                      className="space-y-5"
                    >
                      {/* Dual-Mode Strict Isolation Switch (ENGINE_STRICT_RULES.md) */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[var(--nb-border-soft)]">
                        <div>
                          <div className="nb-mono text-[11px] font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)]">
                            COMPILATEUR DUAL · rem-v3-dual · HÉMATOLOGIE UCAD
                          </div>
                          <h3 className="nb-heading text-[21px] text-[var(--nb-ink)] mt-0.5">
                            Anémies : Diagnostic et prise en charge
                          </h3>
                        </div>

                        <div
                          className="inline-flex rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] p-1 gap-1 self-start"
                          role="tablist"
                          aria-label="Branche du compilateur rem-v3-dual"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={summaryBranch === "objectives_verbatim"}
                            onClick={() => setSummaryBranch("objectives_verbatim")}
                            className={`px-3 py-1.5 rounded-[7px] text-[12px] font-extrabold cursor-pointer transition-colors ${
                              summaryBranch === "objectives_verbatim"
                                ? "bg-[var(--nb-plum)] text-[#FAF6EC]"
                                : "text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                            }`}
                          >
                            Mode 1 · Objectifs Verbatim
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={summaryBranch === "drive_objective_strategy"}
                            onClick={() =>
                              setSummaryBranch("drive_objective_strategy")
                            }
                            className={`px-3 py-1.5 rounded-[7px] text-[12px] font-extrabold cursor-pointer transition-colors ${
                              summaryBranch === "drive_objective_strategy"
                                ? "bg-[#F2644E] text-[#17131F]"
                                : "text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                            }`}
                          >
                            Mode 2 · Stratégie Annales
                          </button>
                        </div>
                      </div>

                      {summaryBranch === "objectives_verbatim" ? (
                        <div className="space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="nb-mono text-[11px] font-bold text-[var(--nb-ink-muted)]">
                              Calibrage Bloom : Évaluer &amp; Appliquer · Formules
                              Unicode · Zéro jargon d&apos;examen
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setMaskThresholds((m) => !m);
                                setRevealedIds({});
                              }}
                              className="nb-btn-secondary nb-btn-sm"
                            >
                              {maskThresholds ? (
                                <>
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  Tout révéler
                                </>
                              ) : (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                  Masquer les seuils
                                </>
                              )}
                            </button>
                          </div>

                          {[
                            {
                              id: "m1-1",
                              scope: "Définir",
                              slide: "DIAPO 3",
                              heading: "Objectif 1 · Constantes érythrocytaires (Unicode)",
                              before:
                                "VGM = Ht × 10 ÷ GR (normale 80–90 fL), TCMH = Hb × 10 ÷ GR (27–31 pg), CCMH = Hb × 100 ÷ Ht (32–36 %). Une anémie chez la femme adulte est définie par Hb",
                              cloze: "< 12 g/dL (< 13 g/dL chez l'homme)",
                              after: "et < 11 g/dL chez la femme enceinte.",
                            },
                            {
                              id: "m1-2",
                              scope: "Appliquer",
                              slide: "DIAPO 14",
                              heading: "Objectif 3 · Conduite du traitement martial",
                              before:
                                "Sels ferreux 100–200 mg/j chez l'adulte (10 mg/kg chez l'enfant) pendant 2 à 3 mois, puis poursuite pour recharger les réserves jusqu'à",
                              cloze: "normalisation de la ferritinémie",
                              after: "et non au seul retour de l'hémoglobine.",
                            },
                          ].map((pt) => {
                            const isHidden = maskThresholds && !revealedIds[pt.id];
                            return (
                              <div
                                key={pt.id}
                                className="p-4 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] space-y-2"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="nb-heading text-[15px] text-[var(--nb-ink)]">
                                    {pt.heading}
                                  </span>
                                  <span className="nb-mono text-[10.5px] font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)]">
                                    Bloom : {pt.scope} · [{pt.slide}]
                                  </span>
                                </div>
                                <p className="text-[14px] leading-[1.72] text-[var(--nb-ink)]">
                                  {pt.before}{" "}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedIds((prev) => ({
                                        ...prev,
                                        [pt.id]: !prev[pt.id],
                                      }))
                                    }
                                    className={`inline px-2 py-0.5 rounded-[6px] font-extrabold border-[1.5px] border-[var(--nb-border)] transition-colors cursor-pointer ${
                                      isHidden
                                        ? "bg-[var(--nb-plum)] text-[#D9FB52] hover:bg-[var(--nb-violet)] hover:text-white"
                                        : "bg-[#D9FB52] text-[#17131F]"
                                    }`}
                                  >
                                    {isHidden ? "Cliquer pour révéler" : pt.cloze}
                                  </button>{" "}
                                  {pt.after}
                                </p>
                              </div>
                            );
                          })}

                          {/* Mode 1 Nuances du cours (zero exam jargon!) */}
                          <div className="p-4 rounded-[12px] border-[1.5px] border-[var(--nb-border-soft)] bg-[var(--nb-surface)] space-y-1.5">
                            <div className="nb-mono text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-[var(--nb-coral)] dark:text-[var(--nb-lime)]">
                              Nuances du cours (courseNuances) · [DIAPO 8]
                            </div>
                            <p className="text-[13.5px] leading-relaxed text-[var(--nb-ink-muted)]">
                              Un RET-He &lt; 28 pg indique un fer fonctionnellement
                              indisponible pour l&apos;érythropoïèse avant même la baisse
                              franche du VGM.
                            </p>
                          </div>
                        </div>
                      ) : (
                        /* Mode 2: Forensics + 2-Column Confrontation Matrix + Operational Playbook */
                        <div className="space-y-4">
                          <div className="p-3.5 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                            <span className="nb-mono font-extrabold text-[#D9FB52]">
                              AUDIT FORENSIQUE : MATCHED · 2 ANNALES FMPO CONCORDANTES
                            </span>
                            <span className="nb-mono text-[#BEB4D2]">
                              FMPO 2023 Q14 · FMPO 2024 Q07
                            </span>
                          </div>

                          {/* 2-Column Confrontation Matrix */}
                          <div className="rounded-[12px] border-[1.5px] border-[var(--nb-border)] overflow-hidden">
                            <table className="w-full text-left border-collapse text-[13px]">
                              <thead>
                                <tr className="bg-[var(--nb-canvas)] border-b border-[var(--nb-border)]">
                                  <th className="py-2.5 px-3.5 nb-mono text-[10.5px] font-extrabold uppercase text-[var(--nb-ink-muted)]">
                                    Paramètre
                                  </th>
                                  <th className="py-2.5 px-3.5 font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)]">
                                    Carence Martiale Pure
                                  </th>
                                  <th className="py-2.5 px-3.5 font-extrabold text-[var(--nb-coral)]">
                                    Anémie Inflammatoire
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--nb-border-soft)] bg-[var(--nb-surface)]">
                                {[
                                  ["Ferritinémie", "Effondrée (< 15 µg/L)", "Normale ou ↑"],
                                  ["CTFT", "Augmentée (> 70 µmol/L)", "Diminuée ou normale"],
                                  ["Fer per os", "Indiqué 4–6 mois", "Contre-indiqué"],
                                ].map(([param, col1, col2]) => (
                                  <tr key={param}>
                                    <td className="py-2.5 px-3.5 font-bold text-[var(--nb-ink)]">
                                      {param}
                                    </td>
                                    <td className="py-2.5 px-3.5 nb-mono text-[12px] text-[var(--nb-ink)]">
                                      {col1}
                                    </td>
                                    <td className="py-2.5 px-3.5 nb-mono text-[12px] text-[var(--nb-ink)]">
                                      {col2}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* Operational Playbook Jour J (≥ 3 étapes sourcées) */}
                          <div className="p-4 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] space-y-2.5">
                            <div className="nb-mono text-[11px] font-extrabold uppercase tracking-[0.06em] text-[var(--nb-ink)]">
                              Playbook Opérationnel Jour J (3 étapes · [DIAPO 4–14])
                            </div>
                            <ol className="space-y-1.5 text-[13px] font-semibold text-[var(--nb-ink)]">
                              <li>
                                <span className="nb-mono font-extrabold text-[var(--nb-coral)] mr-2">
                                  01.
                                </span>
                                Vérifier le VGM (&lt; 80 vs &gt; 100 fL) et les réticulocytes
                                (&lt; ou &gt; 80 000/mm³) avant toute hypothèse.
                              </li>
                              <li>
                                <span className="nb-mono font-extrabold text-[var(--nb-coral)] mr-2">
                                  02.
                                </span>
                                Croiser Ferritine + CTFT + CRP pour trancher carence
                                martiale pure vs syndrome inflammatoire.
                              </li>
                              <li>
                                <span className="nb-mono font-extrabold text-[var(--nb-coral)] mr-2">
                                  03.
                                </span>
                                Éliminer toute prescription de fer en contexte
                                inflammatoire pur et vérifier la durée de recharge martiale.
                              </li>
                            </ol>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* ====================================================
                      VIEW 5 — SMART FLASHCARDS FSRS-6 (Multi-Modalities + Mastery Loop)
                      ==================================================== */}
                  {activeView === "smart-flashcards" && (
                    <motion.div
                      key="view-fsrs"
                      initial={reduced ? undefined : { opacity: 0, y: 14 }}
                      animate={reduced ? undefined : { opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: MOTION_EASE }}
                      className="space-y-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="nb-mono text-[11px] font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)]">
                            ARÈNE FSRS-6 · MULTI-MODALITÉS &amp; BOUCLE DE MAÎTRISE
                          </div>
                          <h3 className="nb-heading text-[22px] text-[var(--nb-ink)]">
                            Smart Flashcards du jour
                          </h3>
                        </div>
                        <span className="nb-mono text-[12px] font-extrabold px-2.5 py-1 rounded-[8px] border border-[var(--nb-border)] bg-[var(--nb-canvas)] text-[var(--nb-ink)]">
                          {smartQueue.length} carte{smartQueue.length > 1 ? "s" : ""} en file
                        </span>
                      </div>

                      {currentSmartCard ? (
                        <div className="space-y-4">
                          <div className="p-5 sm:p-6 rounded-[14px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] shadow-[4px_4px_0px_var(--nb-border)] dark:shadow-[4px_4px_0px_var(--nb-lime)] space-y-4">
                            {/* Top Meta: Modality + Slide Anchor + Remediation indicator */}
                            <div className="flex flex-wrap items-center justify-between gap-2 nb-mono text-[11px] font-extrabold">
                              <span className="text-[var(--nb-coral)] dark:text-[var(--nb-lime)]">
                                {currentSmartCard.modalityLabel} · {currentSmartCard.chapter}
                              </span>
                              <span className="text-[var(--nb-ink-muted)]">
                                {currentSmartCard.isRemediation
                                  ? "BOUCLE DE MAÎTRISE · "
                                  : ""}
                                [{currentSmartCard.sourceSlide}]
                              </span>
                            </div>

                            {/* Modality 1: Cloze */}
                            {currentSmartCard.modality === "cloze" && (
                              <div className="space-y-3">
                                <p className="text-[13.5px] font-bold text-[var(--nb-ink-muted)]">
                                  {currentSmartCard.prompt}
                                </p>
                                <p className="nb-heading text-[17px] sm:text-[19px] leading-[1.6] text-[var(--nb-ink)]">
                                  {currentSmartCard.clozeBefore}{" "}
                                  <button
                                    type="button"
                                    onClick={() => setSmartRevealed(true)}
                                    className={`inline px-2.5 py-0.5 rounded-[7px] border-[1.5px] border-[var(--nb-border)] cursor-pointer transition-colors ${
                                      smartRevealed
                                        ? "bg-[#D9FB52] text-[#17131F]"
                                        : "bg-[var(--nb-plum)] text-[#D9FB52]"
                                    }`}
                                  >
                                    {smartRevealed
                                      ? currentSmartCard.clozeTarget
                                      : "[ Cliquer pour dévoiler le seuil ]"}
                                  </button>{" "}
                                  {currentSmartCard.clozeAfter}
                                </p>
                              </div>
                            )}

                            {/* Modality 2: True / False */}
                            {currentSmartCard.modality === "true_false" && (
                              <div className="space-y-4">
                                <p className="nb-heading text-[17px] sm:text-[19px] leading-[1.45] text-[var(--nb-ink)]">
                                  {currentSmartCard.prompt}
                                </p>
                                <div className="grid grid-cols-2 gap-3">
                                  {[
                                    { id: "true", label: "VRAI", val: true },
                                    { id: "false", label: "FAUX", val: false },
                                  ].map((btn) => {
                                    const picked = smartPicked === btn.id;
                                    const isRight =
                                      btn.val === currentSmartCard.trueFalseAnswer;
                                    return (
                                      <button
                                        key={btn.id}
                                        type="button"
                                        onClick={() => {
                                          setSmartPicked(btn.id);
                                          setSmartRevealed(true);
                                        }}
                                        className={`min-h-[46px] rounded-[10px] border-[1.5px] font-extrabold text-[14px] cursor-pointer transition-colors ${
                                          smartRevealed && isRight
                                            ? "bg-[var(--nb-success-bg)] text-[var(--nb-success-ink)] border-[#15803D]"
                                            : smartRevealed && picked && !isRight
                                            ? "bg-[var(--nb-danger-bg)] text-[var(--nb-danger-ink)] border-[#B91C1C]"
                                            : "bg-[var(--nb-surface)] text-[var(--nb-ink)] border-[var(--nb-border)] hover:bg-[#D9FB52] hover:text-[#17131F]"
                                        }`}
                                      >
                                        {btn.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Modality 3: Quick MCQ */}
                            {currentSmartCard.modality === "mcq" &&
                              currentSmartCard.mcqOptions && (
                                <div className="space-y-3">
                                  <p className="nb-heading text-[17px] sm:text-[19px] leading-[1.4] text-[var(--nb-ink)]">
                                    {currentSmartCard.prompt}
                                  </p>
                                  <div className="space-y-2">
                                    {currentSmartCard.mcqOptions.map((opt) => {
                                      const picked = smartPicked === opt.label;
                                      return (
                                        <button
                                          key={opt.label}
                                          type="button"
                                          onClick={() => {
                                            setSmartPicked(opt.label);
                                            setSmartRevealed(true);
                                          }}
                                          className={`w-full p-3 rounded-[10px] border-[1.5px] text-left text-[13.5px] font-bold cursor-pointer transition-colors ${
                                            smartRevealed && opt.correct
                                              ? "bg-[var(--nb-success-bg)] text-[var(--nb-success-ink)] border-[#15803D]"
                                              : smartRevealed && picked && !opt.correct
                                              ? "bg-[var(--nb-danger-bg)] text-[var(--nb-danger-ink)] border-[#B91C1C]"
                                              : "bg-[var(--nb-surface)] text-[var(--nb-ink)] border-[var(--nb-border)] hover:bg-[var(--nb-lavender)]"
                                          }`}
                                        >
                                          {opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                            {/* Conviction + Hint Controls */}
                            <div className="pt-3 border-t border-[var(--nb-border-soft)] flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-1.5 text-[11.5px]">
                                <span className="nb-mono font-bold text-[var(--nb-ink-muted)] mr-1">
                                  Conviction :
                                </span>
                                {(
                                  [
                                    { id: "hesitant", label: "Hésitant" },
                                    { id: "sur", label: "Sûr" },
                                    { id: "certain", label: "Certain" },
                                  ] as const
                                ).map((c) => (
                                  <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setConfidence(c.id)}
                                    className={`px-2.5 py-1 rounded-[7px] border text-[11px] font-extrabold cursor-pointer transition-colors ${
                                      confidence === c.id
                                        ? "border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#D9FB52]"
                                        : "border-[var(--nb-border-soft)] bg-[var(--nb-surface)] text-[var(--nb-ink-muted)]"
                                    }`}
                                  >
                                    {c.label}
                                  </button>
                                ))}
                              </div>

                              <button
                                type="button"
                                onClick={() => setHintRevealed((h) => !h)}
                                className="inline-flex items-center gap-1.5 text-[12px] font-extrabold text-[var(--nb-violet)] dark:text-[var(--nb-lime)] cursor-pointer"
                              >
                                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                                {hintRevealed ? "Masquer l'indice" : "Indice progressif"}
                              </button>
                            </div>

                            {hintRevealed && (
                              <div className="p-3 rounded-[9px] bg-[#CFC2FF]/35 border border-[var(--nb-violet)]/35 text-[12.5px] font-semibold text-[var(--nb-ink)]">
                                Indice : {currentSmartCard.hint}
                              </div>
                            )}

                            {smartRevealed && (
                              <div className="p-3.5 rounded-[9px] bg-[var(--nb-surface)] border border-[var(--nb-border-soft)] text-[13px] leading-relaxed text-[var(--nb-ink)]">
                                <strong className="text-[var(--nb-violet)] dark:text-[var(--nb-lime)]">
                                  Ancrage [{currentSmartCard.sourceSlide}] :{" "}
                                </strong>
                                {currentSmartCard.explanation}
                              </div>
                            )}
                          </div>

                          {/* 4 FSRS-6 Ratings */}
                          {smartRevealed && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              {[
                                { label: "À revoir", hint: "10 min · Boucle", again: true },
                                { label: "Difficile", hint: "2 jours", again: false },
                                { label: "Bien", hint: "6 jours", again: false },
                                { label: "Facile", hint: "14 jours", again: false },
                              ].map((btn) => (
                                <button
                                  key={btn.label}
                                  type="button"
                                  onClick={() => handleRateSmartCard(btn.again)}
                                  className="p-2.5 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] hover:bg-[#D9FB52] hover:text-[#17131F] transition-colors cursor-pointer text-center"
                                >
                                  <div className="font-extrabold text-[13px]">
                                    {btn.label}
                                  </div>
                                  <div className="nb-mono text-[10.5px] opacity-75">
                                    {btn.hint}
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="p-7 rounded-[14px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] text-center space-y-3">
                          <div className="nb-heading text-[20px] text-[var(--nb-ink)]">
                            Session Smart Flashcards FSRS-6 validée.
                          </div>
                          <p className="text-[14px] text-[var(--nb-ink-muted)]">
                            Stabilité et rétention recalculées automatiquement pour
                            chaque carte.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setSmartQueue(INITIAL_SMART_CARDS);
                              setSmartRevealed(false);
                              setSmartPicked(null);
                            }}
                            className="nb-btn-secondary nb-btn-sm"
                          >
                            Recharger la file de démo
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* ====================================================
                      VIEW 6 — EXAMEN BLANC (Vignette Surlignable + Grille + Débrief)
                      ==================================================== */}
                  {activeView === "exams" && (
                    <motion.div
                      key="view-exams"
                      initial={reduced ? undefined : { opacity: 0, y: 14 }}
                      animate={reduced ? undefined : { opacity: 1, y: 0 }}
                      exit={reduced ? undefined : { opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: MOTION_EASE }}
                      className="space-y-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--nb-border-soft)]">
                        <div>
                          <div className="nb-mono text-[11px] font-extrabold text-[var(--nb-coral)] dark:text-[var(--nb-lime)]">
                            {examSubmitted
                              ? "DÉBRIEFING ANALYTIQUE DE COPIE"
                              : "SALLE D'ÉPREUVE · CHRONO RÉEL"}
                          </div>
                          <h3 className="nb-heading text-[21px] text-[var(--nb-ink)]">
                            Examen Blanc · Hématologie Semestre 8
                          </h3>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className="px-3.5 py-2 rounded-[9px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] nb-mono text-[14px] font-extrabold inline-flex items-center gap-2">
                            <Clock
                              className="h-4 w-4 text-[#D9FB52]"
                              aria-hidden="true"
                            />
                            {formatTimer(examSeconds)}
                          </div>
                          <button
                            type="button"
                            onClick={() => setExamSubmitted((s) => !s)}
                            className="nb-btn-lime nb-btn-sm"
                          >
                            {examSubmitted ? "Retour à la copie" : "Soumettre la copie"}
                          </button>
                        </div>
                      </div>

                      {!examSubmitted ? (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                          {/* Highlightable Clinical Vignette (HighlightableVignette.tsx) */}
                          <div className="lg:col-span-7 space-y-4">
                            <div className="p-4 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] space-y-2.5">
                              <div className="flex items-center justify-between gap-2 nb-mono text-[10.5px] font-extrabold text-[var(--nb-ink-muted)]">
                                <span className="inline-flex items-center gap-1.5 text-[var(--nb-ink)]">
                                  <Highlighter
                                    className="h-3.5 w-3.5 text-[var(--nb-coral)]"
                                    aria-hidden="true"
                                  />
                                  VIGNETTE SURLIGNABLE (CLIQUEZ UN INDICE)
                                </span>
                                <span>CAS CLINIQUE Q04</span>
                              </div>
                              <p className="text-[13.5px] leading-[1.7] text-[var(--nb-ink)]">
                                {VIGNETTE_SEGMENTS.map((seg) =>
                                  seg.highlightable ? (
                                    <button
                                      key={seg.id}
                                      type="button"
                                      onClick={() =>
                                        setHighlightedVignette((prev) => ({
                                          ...prev,
                                          [seg.id]: !prev[seg.id],
                                        }))
                                      }
                                      className={`inline mx-0.5 px-1 rounded-[4px] transition-colors cursor-pointer font-semibold ${
                                        highlightedVignette[seg.id]
                                          ? "bg-[#D9FB52] text-[#17131F]"
                                          : "underline decoration-dashed decoration-[var(--nb-coral)] hover:bg-[#D9FB52]/40"
                                      }`}
                                    >
                                      {seg.text}
                                    </button>
                                  ) : (
                                    <span key={seg.id}>{seg.text} </span>
                                  )
                                )}
                              </p>
                            </div>

                            <div className="space-y-2">
                              <div className="text-[13px] font-extrabold text-[var(--nb-ink)]">
                                Quel diagnostic étiologique retenez-vous en priorité ?
                              </div>
                              {[
                                { letter: "A", label: "Anémie ferriprive pure arégénérative" },
                                { letter: "B", label: "Anémie inflammatoire chronique" },
                                { letter: "C", label: "Anémie hémolytique auto-immune" },
                              ].map((opt) => (
                                <button
                                  key={opt.letter}
                                  type="button"
                                  onClick={() => setExamPickedOption(opt.letter)}
                                  className={`w-full p-2.5 rounded-[9px] border-[1.5px] text-left flex items-center gap-2.5 text-[13px] font-bold cursor-pointer transition-colors ${
                                    examPickedOption === opt.letter
                                      ? "border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC]"
                                      : "border-[var(--nb-border-soft)] bg-[var(--nb-surface)] text-[var(--nb-ink)] hover:border-[var(--nb-border)]"
                                  }`}
                                >
                                  <span className="nb-mono h-5 w-5 rounded-[5px] border border-current inline-flex items-center justify-center text-[10.5px]">
                                    {opt.letter}
                                  </span>
                                  <span>{opt.label}</span>
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Optical Grid Q1..Q12 */}
                          <div className="lg:col-span-5 p-4 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] space-y-3">
                            <div className="nb-mono text-[11px] font-extrabold text-[var(--nb-ink)]">
                              GRILLE OPTIQUE INTERACTIVE (Q1–Q12)
                            </div>
                            <div className="grid grid-cols-4 gap-2">
                              {Array.from({ length: 12 }, (_, idx) => idx + 1).map(
                                (qNum) => {
                                  const status = examGrid[qNum] ?? "idle";
                                  return (
                                    <button
                                      key={qNum}
                                      type="button"
                                      onClick={() => toggleExamCell(qNum)}
                                      className={`h-10 rounded-[8px] border-[1.5px] border-[var(--nb-border)] nb-mono text-[12px] font-extrabold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                        status === "done"
                                          ? "bg-[var(--nb-plum)] text-[#FAF6EC]"
                                          : status === "flag"
                                          ? "bg-[#D9FB52] text-[#17131F]"
                                          : "bg-[var(--nb-canvas)] text-[var(--nb-ink)]"
                                      }`}
                                    >
                                      <span>Q{qNum}</span>
                                      {status === "done" && (
                                        <Check className="h-3 w-3" aria-hidden="true" />
                                      )}
                                      {status === "flag" && (
                                        <Flag className="h-3 w-3" aria-hidden="true" />
                                      )}
                                    </button>
                                  );
                                }
                              )}
                            </div>

                            <div className="pt-2 flex flex-wrap items-center gap-4 text-[11.5px] font-semibold text-[var(--nb-ink-muted)]">
                              <span className="inline-flex items-center gap-1.5">
                                <span className="h-3 w-3 rounded-[3px] bg-[var(--nb-plum)]" />
                                Répondue
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="h-3 w-3 rounded-[3px] bg-[#D9FB52] border border-[var(--nb-border)]" />
                                Marquée
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <span className="h-3 w-3 rounded-[3px] bg-[var(--nb-canvas)] border border-[var(--nb-border)]" />
                                Vide
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        /* DebriefAnalytics View */
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div className="p-5 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] space-y-1">
                            <div className="nb-mono text-[10.5px] font-extrabold text-[#D9FB52]">
                              NOTE ESTIMÉE BARÈME CONCOURS
                            </div>
                            <div className="nb-display nb-mono text-[38px] leading-none">
                              {examPickedOption === "A" ? "16,8 / 20" : "14,2 / 20"}
                            </div>
                            <p className="text-[12.5px] text-[#BEB4D2] pt-1">
                              Temps utilisé : 05 min 42 s · Mention Très Bien
                            </p>
                          </div>

                          <div className="sm:col-span-2 p-5 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] space-y-3">
                            <div className="flex items-center gap-2 nb-heading text-[15px] text-[var(--nb-ink)]">
                              <AlertTriangle
                                className="h-4 w-4 text-[var(--nb-coral)]"
                                aria-hidden="true"
                              />
                              Points de fragilité détectés par le moteur
                            </div>
                            <p className="text-[13.5px] text-[var(--nb-ink-muted)] leading-relaxed">
                              2 items marqués (Q4, Q9) portent sur la cinétique de la
                              CTFT et les seuils d&apos;arrêt de l&apos;hydroxyurée.
                              Réinjectez-les en un clic dans votre file Smart Flashcards
                              FSRS-6.
                            </p>
                            <button
                              type="button"
                              onClick={() => onChangeView("smart-flashcards")}
                              className="nb-btn-plum nb-btn-sm"
                            >
                              Réinjecter dans FSRS-6
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
