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
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  CheckSquare,
  Clock,
  Eye,
  EyeOff,
  FolderKanban,
  PanelLeft,
  RotateCcw,
  Timer,
  X,
} from "lucide-react";
import { DawJangDragonIcon } from "@/components/landing/HippocampusLogo";

type MacView = "qcm" | "series" | "fiches" | "exam" | "fsrs";
type CourseKey = "cardio" | "hemato" | "hepato";

interface DemoQuestion {
  id: string;
  formatLabel: string;
  modeTag: string;
  stem: string;
  assertions?: string[];
  associationColumns?: {
    left: string[];
    right: string[];
  };
  jumelage?: {
    first: string;
    connector: string;
    second: string;
  };
  options: Array<{ letter: string; text: string; isCorrect: boolean }>;
  explanation: string;
}

interface DemoCourseData {
  id: CourseKey;
  shortLabel: string;
  title: string;
  facultyTag: string;
  chapters: Array<{
    id: string;
    name: string;
    done: number;
    total: number;
    status: string;
  }>;
  questions: DemoQuestion[];
  summary: {
    heading: string;
    blocks: Array<{
      title: string;
      before: string;
      clozeId: string;
      clozeValue: string;
      after: string;
    }>;
    pitfall: string;
  };
  fsrsCards: Array<{
    id: string;
    front: string;
    back: string;
    topic: string;
  }>;
}

const DEMO_COURSES: Record<CourseKey, DemoCourseData> = {
  cardio: {
    id: "cardio",
    shortLabel: "Cardiologie",
    title: "Rétrécissement Mitral (RM)",
    facultyTag: "Master 1 · S8 · Cardiologie",
    chapters: [
      { id: "c1", name: "Partie 1 : Définition & Hémodynamique", done: 10, total: 10, status: "Maîtrisé" },
      { id: "c2", name: "Partie 2 : Auscultation & Sémiologie", done: 8, total: 10, status: "En cours" },
      { id: "c3", name: "Partie 3 : Échocardiographie & Complications", done: 4, total: 10, status: "À poursuivre" },
      { id: "c4", name: "Partie 4 : Traitement (Conclusion exclue)", done: 0, total: 10, status: "Prêt" },
    ],
    questions: [
      {
        id: "cardio-q1",
        formatLabel: "Censure · 1 proposition fausse",
        modeTag: "Calibré FMPO",
        stem: "Toutes les propositions suivantes concernant le rétrécissement mitral (RM) sont exactes, sauf une. Laquelle ?",
        options: [
          { letter: "A", text: "Le roulement diastolique est maximal à l'apex en décubitus latéral gauche.", isCorrect: false },
          { letter: "B", text: "Un RM est jugé serré lorsque la surface mitrale dépasse 2,5 cm².", isCorrect: true },
          { letter: "C", text: "La fibrillation atriale efface le renforcement présystolique du roulement.", isCorrect: false },
          { letter: "D", text: "L'OAP d'effort traduit l'élévation de la pression capillaire pulmonaire.", isCorrect: false },
          { letter: "E", text: "La commissurotomie mitrale percutanée est indiquée sur valves souples.", isCorrect: false },
        ],
        explanation:
          "Réponse B. Un rétrécissement mitral est serré lorsque la surface mitrale est inférieure à 1,5 cm² (normale : 4 à 6 cm²).",
      },
      {
        id: "cardio-q2",
        formatLabel: "Association · 2 colonnes côte à côte",
        modeTag: "Niveau Concours",
        stem: "Associez chaque signe clinique ou paraclinique du RM (1 à 5) à son mécanisme exact (A à E) :",
        associationColumns: {
          left: [
            "1. Éclat de B1 à la pointe",
            "2. Renforcement présystolique",
            "3. Hémoptysie d'effort",
            "4. Souffle systolique xiphoïdien",
            "5. Embolie cérébrale",
          ],
          right: [
            "A. Stase et thrombose de l'auricule gauche",
            "B. Brusque fermeture de valves indurées",
            "C. Insuffisance tricuspide fonctionnelle",
            "D. Contraction atriale en fin de diastole",
            "E. Rupture de veines broncho-pulmonaires",
          ],
        },
        options: [
          { letter: "A", text: "1-B , 2-D , 3-E , 4-C , 5-A", isCorrect: true },
          { letter: "B", text: "1-D , 2-B , 3-E , 4-A , 5-C", isCorrect: false },
          { letter: "C", text: "1-B , 2-E , 3-D , 4-C , 5-A", isCorrect: false },
          { letter: "D", text: "1-C , 2-D , 3-A , 4-B , 5-E", isCorrect: false },
          { letter: "E", text: "1-A , 2-D , 3-E , 4-C , 5-B", isCorrect: false },
        ],
        explanation:
          "Réponse A (1-B, 2-D, 3-E, 4-C, 5-A). L'éclat de B1 reflète l'induration valvulaire et le renforcement présystolique dépend de la systole atriale.",
      },
    ],
    summary: {
      heading: "Synthèse par Objectifs : Rétrécissement Mitral",
      blocks: [
        {
          title: "Seuil hémodynamique critique",
          before: "Le rétrécissement mitral devient serré dès que la surface valvulaire passe sous",
          clozeId: "c-rm",
          clozeValue: "1,5 cm²",
          after: "avec un gradient transvalvulaire moyen supérieur à 10 mmHg.",
        },
        {
          title: "Triade auscultatoire d'Onimus-Duroziez",
          before: "À l'apex : éclat de B1, claquement d'ouverture mitrale et",
          clozeId: "c-roul",
          clozeValue: "roulement diastolique",
          after: "avec renforcement présystolique en rythme sinusal.",
        },
        {
          title: "Traitement de première intention",
          before: "Sur valves souples non calcifiées sans thrombus atrial :",
          clozeId: "c-cmp",
          clozeValue: "commissurotomie percutanée",
          after: "au ballon d'Inoue.",
        },
      ],
      pitfall:
        "Piège fréquent aux partiels : la fibrillation atriale fait disparaître uniquement le renforcement présystolique, jamais le roulement diastolique lui-même.",
    },
    fsrsCards: [
      {
        id: "f1",
        front: "Quel élément de la triade de Duroziez disparaît lors du passage en fibrillation atriale ?",
        back: "Le renforcement présystolique du roulement diastolique (lié à la perte de la systole atriale).",
        topic: "Cardiologie · Sémiologie",
      },
      {
        id: "f2",
        front: "En dessous de quelle surface valvulaire parle-t-on de rétrécissement mitral serré ?",
        back: "Surface mitrale inférieure à 1,5 cm² (surface normale comprise entre 4 et 6 cm²).",
        topic: "Cardiologie · Échographie",
      },
      {
        id: "f3",
        front: "Quelle est la contre-indication absolue immédiate à la commissurotomie mitrale percutanée ?",
        back: "La présence d'un thrombus dans l'oreillette ou l'auricule gauche (ou une fuite mitrale >= grade 2).",
        topic: "Cardiologie · Thérapeutique",
      },
      {
        id: "f4",
        front: "Quelle est l'étiologie très largement prédominante du rétrécissement mitral de l'adulte jeune ?",
        back: "Le rhumatisme articulaire aigu (RAA) post-streptococcique.",
        topic: "Cardiologie · Étiologie",
      },
    ],
  },
  hemato: {
    id: "hemato",
    shortLabel: "Hématologie",
    title: "Anémies & Carence Martiale",
    facultyTag: "Master 1 · S8 · Hématologie",
    chapters: [
      { id: "h1", name: "Partie 1 : Métabolisme du fer & Physiopathologie", done: 10, total: 10, status: "Maîtrisé" },
      { id: "h2", name: "Partie 2 : Syndrome anémique & Signes cutanéo-muqueux", done: 10, total: 10, status: "Maîtrisé" },
      { id: "h3", name: "Partie 3 : Hémogramme, Ferritine & Différentiels", done: 7, total: 10, status: "En cours" },
      { id: "h4", name: "Partie 4 : Traitement martial (Conclusion exclue)", done: 2, total: 10, status: "À poursuivre" },
    ],
    questions: [
      {
        id: "hem-q1",
        formatLabel: "Groupage · Barème optique UCAD",
        modeTag: "Calibré Annales",
        stem: "Concernant l'anémie par carence martiale non traitée, indiquez la combinaison exacte :",
        assertions: [
          "1. Elle est microcytaire et hypochrome (VGM < 80 fL).",
          "2. La ferritinémie basse est le premier paramètre biologique perturbé.",
          "3. Le taux de réticulocytes reste inférieur à 120 000/mm³.",
          "4. La capacité totale de fixation de la transferrine (CTFT) est abaissée.",
          "5. Une ferritinémie normale élimine formellement une carence en contexte inflammatoire.",
        ],
        options: [
          { letter: "A", text: "1 + 2 + 3", isCorrect: true },
          { letter: "B", text: "1 + 3", isCorrect: false },
          { letter: "C", text: "2 + 4", isCorrect: false },
          { letter: "D", text: "4 seule", isCorrect: false },
          { letter: "E", text: "Autre choix", isCorrect: false },
        ],
        explanation:
          "Réponse A (1 + 2 + 3). Dans la carence martiale, la CTFT est augmentée (4 fausse) et un syndrome inflammatoire élève la ferritine (5 fausse).",
      },
      {
        id: "hem-q2",
        formatLabel: "Jumelage · Lien causal",
        modeTag: "Entraînement",
        stem: "Évaluez les deux propositions suivantes et leur relation :",
        jumelage: {
          first: "La carence en vitamine B12 entraîne une anémie macrocytaire arégénérative",
          connector: "PARCE QUE",
          second: "la cobalamine est indispensable à la synthèse de l'ADN des érythroblastes.",
        },
        options: [
          { letter: "A", text: "Deux propositions vraies avec lien de cause à effet", isCorrect: true },
          { letter: "B", text: "Deux propositions vraies sans lien de cause à effet", isCorrect: false },
          { letter: "C", text: "Première vraie, deuxième fausse", isCorrect: false },
          { letter: "D", text: "Première fausse, deuxième vraie", isCorrect: false },
          { letter: "E", text: "Les deux propositions sont fausses", isCorrect: false },
        ],
        explanation:
          "Réponse A. Le défaut de synthèse de l'ADN provoque un asynchronisme nucléo-cytoplasmique et une hémolyse intramédullaire.",
      },
    ],
    summary: {
      heading: "Synthèse par Objectifs : Carence Martiale vs Inflammation",
      blocks: [
        {
          title: "Ordre d'apparition biologique",
          before: "La baisse isolée de la",
          clozeId: "h-ferr",
          clozeValue: "ferritinémie",
          after: "précède la microcytose (VGM < 80 fL), elle-même antérieure à la baisse de l'hémoglobine.",
        },
        {
          title: "Discrimination avec l'anémie inflammatoire",
          before: "La capacité totale de fixation de la transferrine est",
          clozeId: "h-ctft",
          clozeValue: "augmentée",
          after: "dans la carence martiale pure, mais diminuée dans l'inflammation.",
        },
        {
          title: "Durée de supplémentation orale",
          before: "Poursuivre le sel ferreux pendant au moins",
          clozeId: "h-dur",
          clozeValue: "3 à 6 mois",
          after: "jusqu'à normalisation de la ferritinémie, tout en traitant l'étiologie.",
        },
      ],
      pitfall:
        "Règle d'or en clinique : chez l'homme adulte ou la femme ménopausée, toute carence martiale impose l'exploration digestive à la recherche d'un saignement occulte.",
    },
    fsrsCards: [
      {
        id: "hf1",
        front: "Comment évolue la CTFT dans une anémie ferriprive pure par rapport à une anémie inflammatoire ?",
        back: "La CTFT augmente dans la carence martiale pure et diminue dans l'anémie inflammatoire.",
        topic: "Hématologie · Biologie",
      },
      {
        id: "hf2",
        front: "Quel est le critère biologique d'arrêt du traitement martial oral ?",
        back: "La normalisation de la ferritinémie (reconstitution des réserves), et non la seule correction de l'hémoglobine.",
        topic: "Hématologie · Traitement",
      },
    ],
  },
  hepato: {
    id: "hepato",
    shortLabel: "Hépato-Gastro",
    title: "Angiocholite Aiguë Lithiasique",
    facultyTag: "Master 2 · Urgences Viscérales",
    chapters: [
      { id: "g1", name: "Partie 1 : Obstruction biliaire & Bactériologie", done: 10, total: 10, status: "Maîtrisé" },
      { id: "g2", name: "Partie 2 : Triade de Charcot & Formes graves", done: 9, total: 10, status: "En cours" },
      { id: "g3", name: "Partie 3 : Biologie, Hémocultures & Imagerie", done: 5, total: 10, status: "À poursuivre" },
      { id: "g4", name: "Partie 4 : Antibiothérapie & CPRE (Conclusion exclue)", done: 0, total: 10, status: "Prêt" },
    ],
    questions: [
      {
        id: "hep-q1",
        formatLabel: "Censure · Chronologie clinique",
        modeTag: "Niveau Concours",
        stem: "À propos de l'angiocholite aiguë lithiasique typique, indiquez la proposition inexacte :",
        options: [
          { letter: "A", text: "La triade de Charcot évolue typiquement sur 24 à 72 heures.", isCorrect: false },
          { letter: "B", text: "L'ictère précède constamment la douleur biliaire et le pic fébrile.", isCorrect: true },
          { letter: "C", text: "Les hémocultures doivent être prélevées avant toute antibiothérapie.", isCorrect: false },
          { letter: "D", text: "L'association d'un choc et d'une confusion définit la pentade de Reynolds.", isCorrect: false },
          { letter: "E", text: "Le drainage biliaire endoscopique par CPRE est le geste clé des formes graves.", isCorrect: false },
        ],
        explanation:
          "Réponse B. L'ordre chronologique strict de la triade de Charcot est : 1. Douleur biliaire, 2. Fièvre élevée avec frissons, 3. Ictère cutanéo-muqueux.",
      },
    ],
    summary: {
      heading: "Synthèse par Objectifs : Angiocholite Aiguë",
      blocks: [
        {
          title: "Chronologie stricte de Charcot",
          before: "Succession en 24 à 72 h :",
          clozeId: "g-triade",
          clozeValue: "Douleur -> Fièvre -> Ictère",
          after: "traduisant l'enclavement lithiasique de la voie biliaire principale.",
        },
        {
          title: "Signes de gravité (Pentade de Reynolds)",
          before: "Triade de Charcot associée à un",
          clozeId: "g-choc",
          clozeValue: "choc septique + confusion",
          after: "imposant réanimation et décompression biliaire urgente.",
        },
      ],
      pitfall:
        "Ne jamais retarder les hémocultures ni l'antibiothérapie probabiliste active sur les bacilles Gram négatif et anaérobies.",
    },
    fsrsCards: [
      {
        id: "gf1",
        front: "Quel est l'ordre chronologique exact des 3 signes de la triade de Charcot ?",
        back: "1. Douleur de l'hypochondre droit, 2. Fièvre brutale avec frissons, 3. Ictère cholestatique.",
        topic: "Hépato-Gastro · Urgences",
      },
    ],
  },
};

export const MacStudioSandbox: React.FC = () => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useReducedMotion();

  const [courseKey, setCourseKey] = useState<CourseKey>("cardio");
  const [activeView, setActiveView] = useState<MacView>("qcm");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [expandedHeight, setExpandedHeight] = useState(false);

  const [questionIdx, setQuestionIdx] = useState(0);
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [maskClozes, setMaskClozes] = useState(true);
  const [revealedClozes, setRevealedClozes] = useState<Record<string, boolean>>({});

  // FSRS live queue state (proves counter decrements 4 -> 3 -> 2 -> 1 -> 0 live!)
  const [fsrsDueIds, setFsrsDueIds] = useState<string[]>(["f1", "f2", "f3", "f4"]);
  const [fsrsFlipped, setFsrsFlipped] = useState(false);

  // Live exam timer & interactive optical grid
  const [examSeconds, setExamSeconds] = useState(58 * 60 + 42);
  const [examGrid, setExamGrid] = useState<Record<number, "done" | "flag" | "idle">>({
    1: "done",
    2: "done",
    3: "done",
    4: "flag",
    5: "done",
    6: "done",
    7: "done",
    8: "idle",
    9: "flag",
    10: "done",
    11: "idle",
    12: "idle",
    13: "idle",
    14: "idle",
    15: "idle",
  });

  // Scroll-linked 3D perspective elevation from Hero into Section 2
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start 92%", "start 32%"],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 26,
    mass: 0.6,
  });
  const rotateX = useTransform(smoothProgress, [0, 1], [11, 0]);
  const scale = useTransform(smoothProgress, [0, 1], [0.93, 1]);
  const translateY = useTransform(smoothProgress, [0, 1], [34, 0]);

  useEffect(() => {
    if (activeView !== "exam") return;
    const id = window.setInterval(() => {
      setExamSeconds((s) => (s > 0 ? s - 1 : 3600));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeView]);

  const course = DEMO_COURSES[courseKey];
  const activeQuestion =
    course.questions[Math.min(questionIdx, course.questions.length - 1)];

  const allCards = DEMO_COURSES.cardio.fsrsCards;
  const currentFsrsCard =
    allCards.find((c) => fsrsDueIds.includes(c.id)) || null;

  const selectCourse = (next: CourseKey) => {
    setCourseKey(next);
    setQuestionIdx(0);
    setPickedOption(null);
    setRevealedClozes({});
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const handleFsrsGrade = (mastered: boolean) => {
    if (!currentFsrsCard) return;
    if (mastered) {
      setFsrsDueIds((prev) => prev.filter((id) => id !== currentFsrsCard.id));
    } else {
      setFsrsDueIds((prev) => [
        ...prev.filter((id) => id !== currentFsrsCard.id),
        currentFsrsCard.id,
      ]);
    }
    setFsrsFlipped(false);
  };

  const navItems: Array<{
    id: MacView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "qcm", label: "Constructeur QCM", icon: CheckSquare },
    { id: "series", label: "Mes séries", icon: FolderKanban },
    { id: "fiches", label: "Fiches & Résumés", icon: BookOpen },
    { id: "exam", label: "Examen blanc", icon: Timer },
    { id: "fsrs", label: "Révision FSRS-6", icon: Brain, badge: fsrsDueIds.length },
  ];

  return (
    <section
      id="studio-mac"
      ref={stageRef}
      className="relative mx-auto max-w-6xl px-4 sm:px-8 pt-6 pb-24 sm:pb-32"
    >
      <div className="text-center max-w-2xl mx-auto mb-10">
        <h2 className="dj-display text-[36px] sm:text-[48px] leading-[1.06] text-[var(--dj-ink)] mb-3">
          Explorez le studio en direct sur un{" "}
          <span className="dj-display-italic text-[var(--dj-brand)]">
            compte étudiant pré-chargé.
          </span>
        </h2>
        <p className="text-[16px] leading-[1.6] text-[var(--dj-ink-muted)]">
          Cliquez dans la barre latérale, changez de polycopié, répondez aux QCM
          et videz la file FSRS-6 exactement comme dans l&apos;application.
        </p>
      </div>

      {/* Perspective wrapper for the 3D macOS elevation reveal */}
      <div style={{ perspective: "1600px" }}>
        <motion.div
          style={
            reducedMotion
              ? undefined
              : {
                  rotateX,
                  scale,
                  y: translateY,
                  transformOrigin: "center top",
                }
          }
          className="dj-mac-window"
        >
          {/* Authentic macOS Window Titlebar */}
          <div className="dj-mac-titlebar">
            <div className="flex items-center gap-3">
              <div className="dj-mac-dots" aria-label="Contrôles fenêtre macOS">
                <button
                  type="button"
                  onClick={() => setPickedOption(null)}
                  title="Réinitialiser la sélection"
                  aria-label="Bouton rouge macOS"
                  className="dj-mac-dot dj-mac-dot-red"
                />
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed((p) => !p)}
                  title="Replier la barre latérale"
                  aria-label="Bouton jaune macOS"
                  className="dj-mac-dot dj-mac-dot-yellow"
                />
                <button
                  type="button"
                  onClick={() => setExpandedHeight((p) => !p)}
                  title="Agrandir l'aperçu"
                  aria-label="Bouton vert macOS"
                  className="dj-mac-dot dj-mac-dot-green"
                />
              </div>

              <button
                type="button"
                onClick={() => setSidebarCollapsed((p) => !p)}
                aria-label="Basculer la barre latérale du studio"
                className="hidden md:inline-flex items-center justify-center h-7 w-7 rounded-md text-[var(--dj-ink-muted)] hover:bg-[var(--dj-surface)] hover:text-[var(--dj-ink)] transition-colors"
              >
                <PanelLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="hidden md:inline-flex items-center gap-2 rounded-lg bg-[var(--dj-surface)] border border-[var(--dj-line)] px-3 py-1 text-[12px] font-mono-metric text-[var(--dj-ink-muted)]">
                <span>dawjang.app/studio/{course.id}</span>
              </div>
            </div>

            {/* Course Switcher Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(["cardio", "hemato", "hepato"] as const).map((ck) => {
                const selected = courseKey === ck;
                return (
                  <button
                    key={ck}
                    type="button"
                    onClick={() => selectCourse(ck)}
                    className={`h-7 px-3 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors ${
                      selected
                        ? "bg-[var(--dj-brand)] text-[#FFFFFF]"
                        : "bg-[var(--dj-surface)] text-[var(--dj-ink-muted)] border border-[var(--dj-line)] hover:text-[var(--dj-ink)]"
                    }`}
                  >
                    {DEMO_COURSES[ck].shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Demo Student Account Badge */}
            <div className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[var(--dj-surface)] border border-[var(--dj-line)] pl-1 pr-3 py-0.5 shrink-0">
              <img
                src="/images/landing/student-awa.jpg"
                alt="Compte démo Awa Ndiaye"
                className="h-6 w-6 rounded-full object-cover"
              />
              <span className="text-[12px] font-medium text-[var(--dj-ink)] whitespace-nowrap">
                Awa N. · Démo M1
              </span>
            </div>
          </div>

          {/* App Workspace Body: Collapsible Gemini-style Sidebar + Main Studio Canvas */}
          <div
            className={`grid grid-cols-1 ${
              sidebarCollapsed
                ? "md:grid-cols-[64px_minmax(0,1fr)]"
                : "md:grid-cols-[232px_minmax(0,1fr)]"
            } transition-[grid-template-columns] duration-300 ${
              expandedHeight ? "min-h-[600px]" : "min-h-[510px]"
            }`}
          >
            {/* App Sidebar */}
            <aside className="min-w-0 border-b md:border-b-0 md:border-r border-[var(--dj-line)] bg-[var(--dj-bg)] p-2.5 flex md:flex-col justify-between gap-2 overflow-x-auto">
              <div className="flex md:flex-col gap-1 w-full">
                <div
                  className={`hidden md:flex items-center gap-2.5 px-2.5 py-2 mb-1 ${
                    sidebarCollapsed ? "justify-center" : ""
                  }`}
                >
                  <DawJangDragonIcon className="h-6 w-6 text-[var(--dj-brand)] shrink-0" />
                  {!sidebarCollapsed && (
                    <span className="text-[13.5px] font-semibold text-[var(--dj-ink)] truncate">
                      DawJang Studio
                    </span>
                  )}
                </div>

                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveView(item.id)}
                      title={item.label}
                      className={`relative flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? "bg-[var(--dj-surface)] text-[var(--dj-brand)] shadow-sm border border-[var(--dj-line)]"
                          : "text-[var(--dj-ink-muted)] hover:bg-[var(--dj-surface-soft)] hover:text-[var(--dj-ink)]"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {!sidebarCollapsed && <span>{item.label}</span>}
                      </span>
                      {typeof item.badge === "number" && (
                        <span
                          className={`font-mono-metric text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${
                            item.badge > 0
                              ? "bg-[var(--dj-vermilion-soft)] text-[var(--dj-vermilion)]"
                              : "bg-[var(--dj-success-bg)] text-[var(--dj-success-ink)]"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {!sidebarCollapsed && (
                <div className="hidden md:block rounded-xl border border-[var(--dj-line)] bg-[var(--dj-surface)] p-3 space-y-2">
                  <div className="text-[11.5px] font-mono-metric text-[var(--dj-ink-muted)]">
                    Cours actif
                  </div>
                  <div className="text-[13px] font-semibold text-[var(--dj-ink)] leading-snug">
                    {course.title}
                  </div>
                  <Link
                    to="/qcm"
                    className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--dj-brand)] hover:underline"
                  >
                    <span>Importer mon cours</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </aside>

            {/* Main Studio Canvas */}
            <div className="min-w-0 p-4 sm:p-8 bg-[var(--dj-surface)] flex flex-col justify-between">
              <AnimatePresence mode="wait">
                {activeView === "qcm" && (
                  <motion.div
                    key={`qcm-${course.id}-${activeQuestion.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--dj-line)]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[var(--dj-surface-sage)] px-3 py-1 text-[12px] font-semibold text-[var(--dj-brand)]">
                          {activeQuestion.formatLabel}
                        </span>
                        <span className="rounded-full bg-[var(--dj-surface-soft)] px-3 py-1 font-mono-metric text-[12px] text-[var(--dj-ink-muted)]">
                          {activeQuestion.modeTag}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {course.questions.map((q, idx) => (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => {
                              setQuestionIdx(idx);
                              setPickedOption(null);
                            }}
                            className={`h-8 px-3 rounded-lg font-mono-metric text-[12.5px] font-semibold border transition-colors ${
                              idx === questionIdx
                                ? "bg-[var(--dj-ink)] border-[var(--dj-ink)] text-[var(--dj-bg)]"
                                : "bg-transparent border-[var(--dj-line-strong)] text-[var(--dj-ink-muted)] hover:text-[var(--dj-ink)]"
                            }`}
                          >
                            QCM {idx + 1}
                          </button>
                        ))}
                        {pickedOption && (
                          <button
                            type="button"
                            onClick={() => setPickedOption(null)}
                            className="inline-flex items-center gap-1 h-8 px-2.5 text-[12.5px] font-semibold text-[var(--dj-brand)] hover:underline"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[16px] sm:text-[17px] font-semibold leading-[1.5] text-[var(--dj-ink)]">
                      {activeQuestion.stem}
                    </p>

                    {activeQuestion.assertions && (
                      <ol className="rounded-xl bg-[var(--dj-bg)] border border-[var(--dj-line)] p-4 space-y-1.5 text-[14px] leading-[1.55] text-[var(--dj-ink)]">
                        {activeQuestion.assertions.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ol>
                    )}

                    {/* Association 2-column side-by-side table (preserved side-by-side even on 320px mobile) */}
                    {activeQuestion.associationColumns && (
                      <div className="grid grid-cols-2 gap-2 sm:gap-3 rounded-xl bg-[var(--dj-bg)] border border-[var(--dj-line)] p-3 sm:p-4 text-[12px] sm:text-[13.5px] leading-snug">
                        <div className="space-y-1.5 pr-2 sm:pr-3 border-r border-[var(--dj-line)] break-words">
                          {activeQuestion.associationColumns.left.map((item) => (
                            <div key={item} className="font-medium text-[var(--dj-ink)]">
                              {item}
                            </div>
                          ))}
                        </div>
                        <div className="space-y-1.5 pl-0.5 sm:pl-1 break-words">
                          {activeQuestion.associationColumns.right.map((item) => (
                            <div key={item} className="text-[var(--dj-ink-muted)]">
                              {item}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeQuestion.jumelage && (
                      <p className="rounded-xl bg-[var(--dj-bg)] border-l-4 border-[var(--dj-brand)] p-4 text-[15px] leading-[1.65] text-[var(--dj-ink)]">
                        {activeQuestion.jumelage.first}{" "}
                        <strong className="font-bold text-[var(--dj-brand)]">
                          {activeQuestion.jumelage.connector}
                        </strong>{" "}
                        {activeQuestion.jumelage.second}
                      </p>
                    )}

                    <div className="space-y-2">
                      {activeQuestion.options.map((opt) => {
                        const isPicked = pickedOption === opt.letter;
                        const revealed = pickedOption !== null;
                        let style =
                          "border-[var(--dj-line)] bg-[var(--dj-bg)] text-[var(--dj-ink)] hover:border-[var(--dj-brand)]";
                        if (revealed && opt.isCorrect) {
                          style =
                            "border-[var(--dj-success-border)] bg-[var(--dj-success-bg)] text-[var(--dj-success-ink)]";
                        } else if (revealed && isPicked && !opt.isCorrect) {
                          style =
                            "border-[var(--dj-danger-border)] bg-[var(--dj-danger-bg)] text-[var(--dj-danger-ink)]";
                        }

                        return (
                          <button
                            key={opt.letter}
                            type="button"
                            onClick={() => setPickedOption(opt.letter)}
                            className={`w-full min-h-[44px] rounded-xl border px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${style}`}
                          >
                            <span className="flex items-start gap-3 text-[14px] leading-[1.45]">
                              <span className="font-mono-metric font-semibold pt-0.5 shrink-0">
                                {opt.letter}.
                              </span>
                              <span>{opt.text}</span>
                            </span>
                            {revealed && opt.isCorrect && (
                              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                            )}
                            {revealed && isPicked && !opt.isCorrect && (
                              <X className="h-4 w-4 shrink-0" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {pickedOption && (
                      <motion.div
                        role="status"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-xl bg-[var(--dj-surface-sage)] border border-[var(--dj-line)] p-4 text-[13.5px] leading-[1.6] text-[var(--dj-ink)]"
                      >
                        {activeQuestion.explanation}
                      </motion.div>
                    )}
                  </motion.div>
                )}

                {activeView === "series" && (
                  <motion.div
                    key={`series-${course.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--dj-line)]">
                      <div>
                        <span className="font-mono-metric text-[12px] text-[var(--dj-brand)]">
                          {course.facultyTag}
                        </span>
                        <h3 className="text-[19px] font-semibold text-[var(--dj-ink)]">
                          {course.title} (groupé par chapitres)
                        </h3>
                      </div>
                      <span className="rounded-full bg-[var(--dj-surface-soft)] px-3 py-1 text-[12px] font-medium text-[var(--dj-ink-muted)]">
                        Entraînement · 4 parties
                      </span>
                    </div>

                    <div className="space-y-3">
                      {course.chapters.map((ch, idx) => {
                        const pct = Math.round((ch.done / ch.total) * 100);
                        return (
                          <div
                            key={ch.id}
                            className="rounded-xl border border-[var(--dj-line)] bg-[var(--dj-bg)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1.5 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[14.5px] font-semibold text-[var(--dj-ink)]">
                                  {ch.name}
                                </span>
                                <span className="font-mono-metric text-[12px] text-[var(--dj-ink-muted)]">
                                  {ch.done}/{ch.total} QCM ({pct}%)
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-[var(--dj-surface-soft)] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[var(--dj-brand)] transition-[width] duration-500"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setQuestionIdx(idx % course.questions.length);
                                setPickedOption(null);
                                setActiveView("qcm");
                              }}
                              className="dj-btn-secondary dj-btn-sm shrink-0"
                            >
                              <span>Ouvrir en passation</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}

                {activeView === "fiches" && (
                  <motion.div
                    key={`fiches-${course.id}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--dj-line)]">
                      <div>
                        <h3 className="text-[19px] font-semibold text-[var(--dj-ink)]">
                          {course.summary.heading}
                        </h3>
                        <p className="text-[13.5px] text-[var(--dj-ink-muted)]">
                          Cliquez sur un terme masqué pour vérifier votre mémoire
                          active.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMaskClozes((m) => !m);
                          setRevealedClozes({});
                        }}
                        className="dj-btn-secondary dj-btn-sm"
                      >
                        {maskClozes ? (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {maskClozes ? "Révéler les seuils" : "Masquer les seuils"}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {course.summary.blocks.map((blk) => {
                        const isMasked = maskClozes && !revealedClozes[blk.clozeId];
                        return (
                          <div
                            key={blk.clozeId}
                            className="rounded-xl border border-[var(--dj-line)] bg-[var(--dj-bg)] p-4 space-y-2"
                          >
                            <h4 className="text-[14px] font-semibold text-[var(--dj-brand)]">
                              {blk.title}
                            </h4>
                            <p className="text-[14px] leading-[1.65] text-[var(--dj-ink)]">
                              {blk.before}{" "}
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedClozes((prev) => ({
                                    ...prev,
                                    [blk.clozeId]: !prev[blk.clozeId],
                                  }))
                                }
                                className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono-metric text-[12.5px] font-semibold border border-[var(--dj-brand)]/30 bg-[var(--dj-surface-sage)] text-[var(--dj-brand)] transition-[color,background-color,border-color,box-shadow,transform,opacity] ${
                                  isMasked ? "blur-[4px] select-none" : ""
                                }`}
                              >
                                {blk.clozeValue}
                              </button>{" "}
                              {blk.after}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    <div className="rounded-xl border border-[var(--dj-vermilion)]/25 bg-[var(--dj-vermilion-soft)] p-4 text-[13.5px] leading-[1.6] text-[var(--dj-ink)]">
                      <strong className="font-semibold text-[var(--dj-vermilion)]">
                        Vigilance examen :{" "}
                      </strong>
                      {course.summary.pitfall}
                    </div>
                  </motion.div>
                )}

                {activeView === "exam" && (
                  <motion.div
                    key="exam-view"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--dj-line)]">
                      <div>
                        <h3 className="text-[19px] font-semibold text-[var(--dj-ink)]">
                          Épreuve Faculté : 45 QCM / 60 minutes
                        </h3>
                        <p className="text-[13.5px] text-[var(--dj-ink-muted)]">
                          Cliquez sur la grille optique pour marquer ou valider
                          un numéro en conditions d&apos;examen.
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-2 rounded-full bg-[var(--dj-surface-sage)] px-4 py-1.5 font-mono-metric text-[14px] font-semibold text-[var(--dj-brand)]">
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        <span>{formatTimer(examSeconds)}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5 max-w-lg">
                      {Array.from({ length: 15 }, (_, i) => {
                        const n = i + 1;
                        const st = examGrid[n] || "idle";
                        const cls =
                          st === "done"
                            ? "bg-[var(--dj-brand)] border-[var(--dj-brand)] text-[#FFFFFF]"
                            : st === "flag"
                            ? "bg-[var(--dj-vermilion-soft)] border-[var(--dj-vermilion)] text-[var(--dj-vermilion)]"
                            : "bg-[var(--dj-bg)] border-[var(--dj-line-strong)] text-[var(--dj-ink)] hover:border-[var(--dj-brand)]";
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() =>
                              setExamGrid((prev) => ({
                                ...prev,
                                [n]:
                                  prev[n] === "idle"
                                    ? "done"
                                    : prev[n] === "done"
                                    ? "flag"
                                    : "idle",
                              }))
                            }
                            className={`h-11 rounded-xl border font-mono-metric text-[13.5px] font-semibold transition-colors ${cls}`}
                          >
                            {String(n).padStart(2, "0")}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <span className="text-[13px] text-[var(--dj-ink-muted)]">
                        Vert = validée · Corail = marquée à relire · Neutre = libre
                      </span>
                      <Link to="/examen-blanc" className="dj-btn-primary dj-btn-sm w-full sm:w-auto">
                        <span>Lancer l&apos;épreuve (45 QCM)</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </motion.div>
                )}

                {activeView === "fsrs" && (
                  <motion.div
                    key="fsrs-view"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--dj-line)]">
                      <div>
                        <h3 className="text-[19px] font-semibold text-[var(--dj-ink)]">
                          File de révision intelligente FSRS-6
                        </h3>
                        <p className="text-[13.5px] text-[var(--dj-ink-muted)]">
                          Observez le compteur dans la barre latérale descendre
                          dès qu&apos;une carte est maîtrisée.
                        </p>
                      </div>
                      <span className="font-mono-metric text-[13px] font-semibold text-[var(--dj-brand)]">
                        {fsrsDueIds.length} carte(s) échue(s)
                      </span>
                    </div>

                    {currentFsrsCard ? (
                      <div className="space-y-4">
                        <button
                          type="button"
                          onClick={() => setFsrsFlipped((f) => !f)}
                          className="w-full text-left rounded-2xl border border-[var(--dj-line-strong)] bg-[var(--dj-bg)] p-6 hover:border-[var(--dj-brand)] transition-colors space-y-3"
                        >
                          <div className="flex items-center justify-between text-[12px] font-mono-metric text-[var(--dj-brand)]">
                            <span>{currentFsrsCard.topic}</span>
                            <span>
                              {fsrsFlipped
                                ? "Verso · Réponse"
                                : "Recto · Cliquer pour révéler"}
                            </span>
                          </div>
                          <p className="text-[17px] sm:text-[18px] font-semibold leading-[1.5] text-[var(--dj-ink)]">
                            {fsrsFlipped
                              ? currentFsrsCard.back
                              : currentFsrsCard.front}
                          </p>
                        </button>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                          <button
                            type="button"
                            onClick={() => handleFsrsGrade(false)}
                            className="dj-btn-secondary dj-btn-sm w-full sm:w-auto"
                          >
                            <span>Raté (garder à J+0)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFsrsGrade(true)}
                            className="dj-btn-primary dj-btn-sm w-full sm:w-auto"
                          >
                            <span>Maîtrisé (planifier J+6)</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-[var(--dj-success-border)] bg-[var(--dj-success-bg)] p-6 text-center space-y-3">
                        <p className="text-[17px] font-semibold text-[var(--dj-success-ink)]">
                          Toutes vos révisions du jour sont terminées (0 carte en
                          attente).
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setFsrsDueIds(["f1", "f2", "f3", "f4"])
                          }
                          className="dj-btn-secondary dj-btn-sm"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Recharger les 4 cartes démo</span>
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Bottom Studio Status Footer */}
              <div className="mt-6 pt-4 border-t border-[var(--dj-line)] flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[var(--dj-ink-muted)]">
                <span>
                  Mode démo interactif : testez librement les 5 onglets du studio
                </span>
                <Link
                  to="/dashboard"
                  className="font-semibold text-[var(--dj-brand)] hover:underline inline-flex items-center gap-1"
                >
                  <span>Créer mon espace personnel</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default MacStudioSandbox;
