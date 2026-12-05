# Code Complet — Landing Page DawJang / Hippocampus

> **Export intégral, non tronqué (0 coupure, 0 omission).** Chaque fichier ci-dessous est copié mot pour mot depuis le projet `hipocampus2026-main`.
> Note : les 7 images binaires `.png` du dossier `src/assets/landing/` (`illust-ai-quiz.png`, `illust-flashcards.png`, `illust-hero.png`, `illust-mor.png`, `illust-stats.png`, `illust-success.png`, `illust-upload.png`) sont utilisées uniquement par les anciens composants de la Partie 3 (non utilisées par `src/pages/Landing.tsx`) et ne peuvent pas être incluses en texte brut dans un `.md`.

## Sommaire des fichiers inclus

### Partie 1 — Cœur de la Landing Page, Styles & Configuration

| Fichier | Lignes | Taille |
|---|---:|---:|
| `src/pages/Index.tsx` | 2 | 0.0 KB |
| `src/pages/Landing.tsx` | 2219 | 95.9 KB |
| `src/components/landing/HeroKineticBackdrop.tsx` | 288 | 14.1 KB |
| `src/components/landing/HippocampusLogo.tsx` | 214 | 6.3 KB |
| `src/components/ThemeToggle.tsx` | 37 | 1.3 KB |
| `src/components/ThemeProvider.tsx` | 73 | 1.6 KB |
| `src/components/SplashScreen.tsx` | 79 | 3.5 KB |
| `src/lib/utils.ts` | 7 | 0.2 KB |
| `src/main.tsx` | 8 | 0.2 KB |
| `index.html` | 51 | 3.7 KB |
| `src/index.css` | 474 | 14.5 KB |
| `src/App.css` | 43 | 0.6 KB |
| `tailwind.config.ts` | 167 | 4.8 KB |
| `postcss.config.js` | 7 | 0.1 KB |
| `package.json` | 129 | 3.9 KB |

### Partie 2 — Dépendances UI, Avatar, Notifications & Client Supabase (importées par Landing.tsx)

| Fichier | Lignes | Taille |
|---|---:|---:|
| `src/components/ui/button.tsx` | 58 | 2.0 KB |
| `src/components/ui/dialog.tsx` | 118 | 3.9 KB |
| `src/components/ui/dropdown-menu.tsx` | 199 | 7.1 KB |
| `src/components/ui/popover.tsx` | 30 | 1.2 KB |
| `src/components/ui/toast.tsx` | 135 | 4.7 KB |
| `src/components/ui/toaster.tsx` | 526 | 17.5 KB |
| `src/components/UserAvatar.tsx` | 739 | 22.5 KB |
| `src/components/NotificationsDropdown.tsx` | 365 | 15.4 KB |
| `src/hooks/use-toast.ts` | 199 | 5.5 KB |
| `src/hooks/useGamification.ts` | 924 | 32.5 KB |
| `src/hooks/useNotifications.ts` | 268 | 7.7 KB |
| `src/lib/studentProfile.ts` | 124 | 3.8 KB |
| `src/lib/notificationHub.ts` | 426 | 13.7 KB |
| `src/lib/notifications.ts` | 95 | 2.8 KB |
| `src/utils/audio.ts` | 332 | 10.0 KB |
| `src/integrations/supabase/client.ts` | 97 | 3.2 KB |
| `src/integrations/supabase/types.ts` | 1055 | 29.0 KB |
| `src/lib/untypedDb.ts` | 14 | 0.5 KB |

### Partie 3 — Annexe : Autres composants présents dans src/components/landing/ (non importés actuellement par Landing.tsx)

| Fichier | Lignes | Taille |
|---|---:|---:|
| `src/components/landing/LandingHeader.tsx` | 184 | 7.9 KB |
| `src/components/landing/HeroSection.tsx` | 97 | 3.8 KB |
| `src/components/landing/StatsSection.tsx` | 69 | 2.2 KB |
| `src/components/landing/FeaturesSection.tsx` | 95 | 3.5 KB |
| `src/components/landing/HowItWorksSection.tsx` | 62 | 2.6 KB |
| `src/components/landing/PricingSection.tsx` | 151 | 5.7 KB |
| `src/components/landing/TestimonialsSection.tsx` | 75 | 2.7 KB |
| `src/components/landing/FAQSection.tsx` | 85 | 3.3 KB |
| `src/components/landing/CTASection.tsx` | 42 | 1.4 KB |
| `src/components/landing/LandingFooter.tsx` | 33 | 1.4 KB |
| `src/config/pricingCatalog.ts` | 359 | 11.2 KB |

**Total : 44 fichiers · 10754 lignes de code.**

---

# Partie 1 — Cœur de la Landing Page, Styles & Configuration

## `src/pages/Index.tsx` (2 lignes)

```tsx
export { default } from "./Landing";
```

## `src/pages/Landing.tsx` (2219 lignes)

```tsx
// src/pages/Landing.tsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  CheckSquare,
  Layers,
  Target,
  Swords,
  FileText,
  Check,
  RotateCcw,
  ShieldCheck,
  Play,
  Pause,
  Film,
  Compass,
  FileUp,
  Mail,
  Phone,
  Award,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserAvatar, PlanTierIconBadge } from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { HeroKineticBackdrop } from "@/components/landing/HeroKineticBackdrop";
import { cn } from "@/lib/utils";

type HeroSandboxTab = "qcm" | "probabilities" | "flashcard" | "redacteur";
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
      {
        id: "g-a",
        label: "A",
        text: "Propositions 1 + 2 + 3",
        isCorrect: false,
      },
      {
        id: "g-b",
        label: "B",
        text: "Propositions 1 + 2 + 4",
        isCorrect: true,
      },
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
      "Combinaison B (1 + 2 + 4) : la proposition 3 est fausse car la capacité totale de fixation est augmentée.",
  },
  jumelage: {
    tag: "QCM DE JUMELAGE • CAUSE À EFFET",
    title:
      "Analysez le lien entre ces deux phrases concernant l'Embolie Pulmonaire :",
    stemBlocks: [
      "I : Des D-dimères négatifs (< 500 µg/L) permettent d'écarter une embolie pulmonaire de probabilité faible",
      "PARCE QUE",
      "II : Les D-dimères ont une valeur prédictive négative très élevée (> 99%).",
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
      {
        id: "j-c",
        label: "C",
        text: "I est vraie, mais II est fausse.",
        isCorrect: false,
      },
      {
        id: "j-d",
        label: "D",
        text: "I est fausse, mais II est vraie.",
        isCorrect: false,
      },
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

interface EcosystemCarouselItem {
  id: string;
  num: string;
  shortTitle: string;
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
  fanAngle: number;
  fanX: number;
  fanY: number;
}

const ECOSYSTEM_CAROUSEL_ITEMS: EcosystemCarouselItem[] = [
  {
    id: "eco-qcm",
    num: "01",
    shortTitle: "Constructeur QCM",
    badge: "4 MODES • 6 FORMATS DOCIMOLOGIQUES",
    metricValue: "A → E",
    metricLabel: "Distribution aléatoire",
    title: "Constructeur QCM & Clonage d'Annales",
    subtitle:
      "Importez votre leçon et vos anciens sujets : DawJang imite la façon exacte dont vos enseignants posent leurs pièges.",
    description:
      "Choisissez entre un cours enregistré, un fichier importé, un texte libre ou un upload de masse d'anciens examens. Révisez sur les 6 formats officiels : Classique, Censure, Groupage, Jumelage et Association.",
    highlights: [
      "Répartition aléatoire A–E garantie",
      "3 niveaux cliniques progressifs",
      "Mode Examen chronométré intégré",
    ],
    route: "/quiz",
    ctaLabel: "Ouvrir le Constructeur QCM",
    icon: CheckSquare,
    fanAngle: -38,
    fanX: -260,
    fanY: 65,
  },
  {
    id: "eco-prob",
    num: "02",
    shortTitle: "Probabilités & Cibles",
    badge: "CIBLAGE DE FIN DE SEMESTRE",
    metricValue: "80 %",
    metricLabel: "Sur le Noyau Vital",
    title: "Probabilités de Sortie & Ciblage",
    subtitle:
      "Il vous reste 10 jours et 60 leçons à apprendre ? Découvrez immédiatement les 12 leçons qui tombent presque chaque année.",
    description:
      "Importez d'un coup toutes les leçons de votre module et vos sujets d'examens passés. Le moteur calcule combien de fois chaque chapitre est tombé et isole le Noyau Vital.",
    highlights: [
      "Historique des sorties 2018–2026",
      "Filtre du Noyau Vital (> 75%)",
      "QCM ou résumé ciblé en 1 clic",
    ],
    route: "/predictions",
    ctaLabel: "Calculer mes Probabilités",
    icon: Target,
    fanAngle: -23,
    fanX: -155,
    fanY: 28,
  },
  {
    id: "eco-redac",
    num: "03",
    shortTitle: "Le Rédacteur IA",
    badge: "SYNTHÈSE PAR OBJECTIFS",
    metricValue: "3 Paliers",
    metricLabel: "Objectifs ou Synthèse",
    title: "Le Rédacteur & Fiches par Objectifs",
    subtitle:
      "Transformez des diapos interminables en une fiche structurée, éditable comme sur Word et téléchargeable.",
    description:
      "Sélectionnez le mode « À partir des objectifs du cours » pour que chaque objectif soit intégralement développé. Redimensionnez votre feuille, surlignez l'essentiel et téléchargez votre fiche.",
    highlights: [
      "Développement de chaque objectif",
      "Feuille redimensionnable & outils Word",
      "Copie et téléchargement direct",
    ],
    route: "/summaries",
    ctaLabel: "Ouvrir Le Rédacteur",
    icon: FileText,
    fanAngle: -8,
    fanX: -52,
    fanY: 6,
  },
  {
    id: "eco-flash",
    num: "04",
    shortTitle: "Flashcards",
    badge: "MÉMORISATION DURABLE",
    metricValue: "94,2 %",
    metricLabel: "Rétention aux partiels",
    title: "Flashcards Calibrées sur vos Erreurs",
    subtitle:
      "Ne révisez plus ce que vous savez déjà : concentrez-vous sur les points qui vous font perdre des points.",
    description:
      "Créez vos propres catégories (Nœuds), ou laissez DawJang transformer automatiquement vos erreurs de QCM et les objectifs de vos cours en cartes recto-verso.",
    highlights: [
      "Création libre de vos Nœuds",
      "Génération depuis vos erreurs QCM",
      "Ancrage mémoriel longue durée",
    ],
    route: "/flashcards",
    ctaLabel: "Explorer mes Flashcards",
    icon: Layers,
    fanAngle: 8,
    fanX: 52,
    fanY: 6,
  },
  {
    id: "eco-duels",
    num: "05",
    shortTitle: "Arène des Duels",
    badge: "TEMPS RÉEL ENTRE PAIRS",
    metricValue: "15s → 60s",
    metricLabel: "Cadence Blitz à Maître",
    title: "Duels en Ligne & Salons Privés",
    subtitle:
      "Affrontez vos camarades de promotion sur vos propres QCM avec un chronomètre de 15 à 60 secondes.",
    description:
      "Choisissez votre banque de QCM, réglez la cadence du compte à rebours (Blitz 15s, Turbo 30s, Tactique 45s ou Maître 60s), puis créez un salon privé par code.",
    highlights: [
      "Salons privés par code instantané",
      "Radar d'attente & lancement direct",
      "Podium final & classement ELO",
    ],
    route: "/duels",
    ctaLabel: "Rejoindre l'Arène",
    icon: Swords,
    fanAngle: 23,
    fanX: 155,
    fanY: 28,
  },
  {
    id: "eco-membre",
    num: "06",
    shortTitle: "Carte Membre",
    badge: "CARTE MEMBRE • 30 MÉDAILLES",
    metricValue: "30 Sceaux",
    metricLabel: "Décorations & Mentor MOR",
    title: "Carte Membre Officielle & Professeur MOR",
    subtitle:
      "Votre Carte Membre évolue à chaque session accomplie et porte votre sceau (Initié, Taoïste ou Napoléon).",
    description:
      "Gravissez les paliers d'expérience de 500 XP à 1 000 000 XP, épinglez vos décorations militaires sur votre Carte Membre et interrogez le Professeur MOR connecté au Web.",
    highlights: [
      "Carte Membre à médailles épinglées",
      "XP crédités en direct à chaque action",
      "Professeur MOR Web & Voix 24h/24",
    ],
    route: "/settings",
    ctaLabel: "Consulter ma Carte Membre",
    icon: Award,
    fanAngle: 38,
    fanX: 260,
    fanY: 65,
  },
];

function getCircularOffset(
  itemIndex: number,
  activeIndex: number,
  total: number
): number {
  let diff = (itemIndex - activeIndex) % total;
  if (diff > total / 2) diff -= total;
  if (diff <= -total / 2) diff += total;
  return diff;
}

/**
 * COMPOSANT DE TITRE EN ÉCHELLE AVEC VIREMENT 3D DU DÉBUT JUSQU'À LA FIN
 * Chaque mot descend comme un barreau d'échelle et effectue un virement 3D
 * séquencé de gauche à droite dès que la section entre dans le champ visuel.
 */
function LadderFlipHeading({
  words,
  active,
  className,
}: {
  words: Array<{ text: string; highlight?: boolean }>;
  active: boolean;
  className?: string;
}) {
  return (
    <h2
      style={{ perspective: "1100px" }}
      className={cn(
        "dawjang-editorial-serif flex flex-wrap items-center justify-center gap-x-[0.28em] gap-y-1",
        className
      )}
    >
      {words.map((w, idx) => (
        <span
          key={`${w.text}-${idx}`}
          style={{
            display: "inline-block",
            transformOrigin: "50% 100%",
            transition: `transform 0.78s cubic-bezier(0.16, 1, 0.3, 1) ${
              idx * 85
            }ms, opacity 0.6s ease ${idx * 85}ms, filter 0.6s ease ${
              idx * 85
            }ms`,
            transform: active
              ? "translate3d(0, 0px, 0px) rotateX(0deg) rotateZ(0deg) scale(1)"
              : `translate3d(0, ${28 + idx * 6}px, -65px) rotateX(-88deg) rotateZ(-7deg) scale(0.92)`,
            opacity: active ? 1 : 0,
            filter: active ? "blur(0px)" : "blur(4px)",
          }}
          className={cn(
            w.highlight
              ? "text-[#C96442] italic"
              : "text-[#141413] dark:text-white"
          )}
        >
          {w.text}
        </span>
      ))}
    </h2>
  );
}

export default function Landing() {
  const navigate = useNavigate();

  const [scrolled, setScrolled] = useState(false);
  const [heroExitRatio, setHeroExitRatio] = useState(0);

  // États Démonstrateur Hero
  const [sandboxTab, setSandboxTab] = useState<HeroSandboxTab>("qcm");
  const [docimologyMode, setDocimologyMode] =
    useState<DocimologyDemoMode>("censure");
  const [selectedOptId, setSelectedOptId] = useState<string>("c-b");
  const [qcmValidated, setQcmValidated] = useState<boolean>(false);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [xpPop, setXpPop] = useState<number | null>(null);
  const [daysRemainingSlider, setDaysRemainingSlider] = useState(10);

  // États Chorégraphie Section Vidéo (Phase 0: attente, Phase 1: bouton Play géant, Phase 2: tracé des lignes, Phase 3: complet)
  const videoSectionRef = useRef<HTMLElement | null>(null);
  const [videoStage, setVideoStage] = useState<0 | 1 | 2 | 3>(0);
  const [isVideoPreviewPlaying, setIsVideoPreviewPlaying] = useState(false);
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  // États Chorégraphie Section Écosystème (Phase 0: hors-champ, Phase 1: Éventail déployé, Phase 2: Encastré en Carrousel Konami)
  const carouselSectionRef = useRef<HTMLElement | null>(null);
  const [ecoStage, setEcoStage] = useState<"hidden" | "fan" | "locked">(
    "hidden"
  );
  const [carouselIdx, setCarouselIdx] = useState<number>(0);
  const [carouselPaused, setCarouselPaused] = useState<boolean>(false);
  const [isCarouselInViewport, setIsCarouselInViewport] =
    useState<boolean>(false);
  const touchStartXRef = useRef<number | null>(null);

  // État Chorégraphie Footer
  const footerRef = useRef<HTMLElement | null>(null);
  const [footerVisible, setFooterVisible] = useState(false);

  // Modal pour "Nous contacter / Support"
  const [contactModalOpen, setContactModalOpen] = useState(false);

  const totalItems = ECOSYSTEM_CAROUSEL_ITEMS.length;

  const handlePrevCarousel = useCallback(() => {
    setCarouselIdx((prev) => (prev - 1 + totalItems) % totalItems);
  }, [totalItems]);

  const handleNextCarousel = useCallback(() => {
    setCarouselIdx((prev) => (prev + 1) % totalItems);
  }, [totalItems]);

  // Suivi continu du défilement pour le rétrécissement 3D de la Hero Section
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 16);
      const ratio = Math.min(1, Math.max(0, y / 680));
      setHeroExitRatio(ratio);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Séquenceur de la Transition 2 : SECTION VIDÉO (Bouton Play -> Agrandissement -> Lignes -> Complet)
  useEffect(() => {
    const el = videoSectionRef.current;
    if (!el) return;
    let t1: ReturnType<typeof setTimeout>;
    let t2: ReturnType<typeof setTimeout>;

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVideoStage(1); // 1. Le bouton Play/Pause apparaît et le cadre s'agrandit
          t1 = setTimeout(() => setVideoStage(2), 340); // 2. Les lignes architecturales se tracent
          t2 = setTimeout(() => setVideoStage(3), 860); // 3. L'interface complète se verrouille
        } else {
          setVideoStage(0);
        }
      },
      { threshold: 0.22 }
    );

    obs.observe(el);
    return () => {
      obs.disconnect();
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // Séquenceur de la Transition 3 : SECTION ÉCOSYSTÈME (Éventail -> Encastrement Konami)
  useEffect(() => {
    const el = carouselSectionRef.current;
    if (!el) return;
    let fanTimer: ReturnType<typeof setTimeout>;

    const obs = new IntersectionObserver(
      ([entry]) => {
        setIsCarouselInViewport(entry.isIntersecting);
        if (entry.isIntersecting) {
          // Déploie d'abord les 6 piliers en Éventail, puis les encastre dans le Carrousel Konami !
          setEcoStage("fan");
          fanTimer = setTimeout(() => {
            setEcoStage("locked");
          }, 920);
        } else {
          setEcoStage("hidden");
        }
      },
      { threshold: 0.18 }
    );

    obs.observe(el);
    return () => {
      obs.disconnect();
      clearTimeout(fanTimer);
    };
  }, []);

  // Séquenceur de la Transition 4 : PIED DE PAGE
  useEffect(() => {
    const el = footerRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        setFooterVisible(entry.isIntersecting);
      },
      { threshold: 0.12 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Rotation automatique du carrousel uniquement une fois l'éventail encastré
  useEffect(() => {
    if (carouselPaused || !isCarouselInViewport || ecoStage !== "locked")
      return;
    const timer = setInterval(() => {
      handleNextCarousel();
    }, 6000);
    return () => clearInterval(timer);
  }, [carouselPaused, isCarouselInViewport, ecoStage, handleNextCarousel]);

  // Navigation clavier Gauche / Droite
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isCarouselInViewport) return;
      if (e.key === "ArrowLeft") handlePrevCarousel();
      if (e.key === "ArrowRight") handleNextCarousel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCarouselInViewport, handlePrevCarousel, handleNextCarousel]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    if (Math.abs(deltaX) > 40) {
      if (deltaX > 0) handlePrevCarousel();
      else handleNextCarousel();
    }
    touchStartXRef.current = null;
  };

  const handleVideoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCustomVideoUrl(url);
  };

  const activeQcm = HERO_QCM_DEMOS[docimologyMode];

  const handleSwitchDocimology = (nextMode: DocimologyDemoMode) => {
    setDocimologyMode(nextMode);
    setQcmValidated(false);
    setSelectedOptId(HERO_QCM_DEMOS[nextMode].options[0]?.id || "");
  };

  const triggerDemoXp = (amount: number) => {
    setXpPop(amount);
    setTimeout(() => setXpPop(null), 1800);
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF9F5] dark:bg-[#111110] text-[#141413] dark:text-[#F5F3EE] selection:bg-[#C96442]/20 selection:text-[#C96442] overflow-x-hidden relative">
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
          animation: dawjangTickerLTR 38s linear infinite;
        }
        .animate-ticker-rtl {
          display: flex;
          width: max-content;
          animation: dawjangTickerRTL 42s linear infinite;
        }
        .animate-ticker-ltr:hover,
        .animate-ticker-rtl:hover {
          animation-play-state: paused;
        }

        @keyframes dawjangWingFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        .dawjang-wing-float {
          animation: dawjangWingFloat 4.2s ease-in-out infinite;
        }

        .dawjang-konami-stage {
          --konami-near-x: 24%;
          --konami-far-x: 42%;
          --konami-near-z: -150px;
          --konami-far-z: -290px;
          --konami-near-rot: -18deg;
          --konami-far-rot: -28deg;
          --pill-step-1: 152px;
          --pill-step-2: 295px;
        }
        @media (min-width: 640px) {
          .dawjang-konami-stage {
            --konami-near-x: 42%;
            --konami-far-x: 72%;
            --konami-near-z: -135px;
            --konami-far-z: -265px;
            --konami-near-rot: -22deg;
            --konami-far-rot: -34deg;
            --pill-step-1: 195px;
            --pill-step-2: 380px;
          }
        }
        @media (min-width: 1024px) {
          .dawjang-konami-stage {
            --konami-near-x: 55%;
            --konami-far-x: 92%;
            --konami-near-z: -125px;
            --konami-far-z: -250px;
            --konami-near-rot: -24deg;
            --konami-far-rot: -36deg;
            --pill-step-1: 215px;
            --pill-step-2: 420px;
          }
        }

        @keyframes dawjangDrawUnderline {
          from { stroke-dashoffset: 320; }
          to { stroke-dashoffset: 0; }
        }
        .animate-draw-path {
          stroke-dasharray: 320;
          stroke-dashoffset: 320;
          animation: dawjangDrawUnderline 1.3s cubic-bezier(0.22, 1, 0.36, 1) 0.3s forwards;
        }
      `}</style>

      {/* =====================================================================
          1. HEADER 100% RESPONSIVE
         ===================================================================== */}
      <header
        className={cn(
          "dawjang-landing-font sticky top-0 z-50 w-full transition-all duration-300",
          scrolled
            ? "border-b border-[#E5E2DC]/90 dark:border-white/10 bg-[#FAF9F5]/92 dark:bg-[#111110]/92 backdrop-blur-xl py-2.5 sm:py-3 shadow-[0_8px_30px_rgba(20,20,19,0.05)]"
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

          <nav className="hidden lg:flex items-center gap-1 rounded-full border border-[#E5E2DC] dark:border-white/12 bg-white/85 dark:bg-[#1A1917]/85 backdrop-blur-md px-2 py-1 shadow-2xs">
            <a
              href="#hero-sandbox"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#5E5D59] dark:text-white/75 hover:text-[#141413] dark:hover:text-white hover:bg-[#F3F0E8] dark:hover:bg-white/10 transition-colors"
            >
              Démonstrateur
            </a>
            <a
              href="#video-demo"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#5E5D59] dark:text-white/75 hover:text-[#141413] dark:hover:text-white hover:bg-[#F3F0E8] dark:hover:bg-white/10 transition-colors"
            >
              Film de présentation
            </a>
            <a
              href="#ecosystem-carousel"
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[#5E5D59] dark:text-white/75 hover:text-[#141413] dark:hover:text-white hover:bg-[#F3F0E8] dark:hover:bg-white/10 transition-colors"
            >
              Écosystème (6 Piliers)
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
          2. HERO SECTION AVEC RECUL PERSPECTIF 3D AU DÉFILEMENT (TRANSITION 1)
         ===================================================================== */}
      <section
        style={{
          transform: `perspective(1400px) scale(${
            1 - heroExitRatio * 0.055
          }) translateY(${heroExitRatio * 24}px) rotateX(${
            heroExitRatio * 4.5
          }deg)`,
          opacity: 1 - heroExitRatio * 0.28,
          transformOrigin: "50% 85%",
          transition: "transform 0.12s ease-out, opacity 0.12s ease-out",
        }}
        className="dawjang-landing-font relative pt-4 pb-14 sm:pt-8 sm:pb-20 lg:pt-12 lg:pb-26 overflow-hidden"
      >
        <HeroKineticBackdrop />

        <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-8 items-start">
            <div className="lg:col-span-5 space-y-5 sm:space-y-6 pt-1 sm:pt-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#C96442]/35 bg-white/90 dark:bg-[#1B1A18]/90 backdrop-blur-md px-3 py-1.5 text-[11px] sm:text-[12px] font-semibold text-[#C96442] shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-[#C96442] animate-pulse shrink-0" />
                <span className="truncate">
                  De la Licence 1 au Doctorat — Tout votre semestre unifié
                </span>
              </div>

              <div className="space-y-3">
                <h1 className="dawjang-editorial-serif text-[34px] sm:text-[48px] lg:text-[52px] font-normal tracking-[-0.025em] leading-[1.06] text-[#141413] dark:text-[#FAF9F5]">
                  Révisez exactement{" "}
                  <span className="relative inline-block text-[#C96442] italic">
                    ce qui tombe
                    <svg
                      viewBox="0 0 320 18"
                      fill="none"
                      className="pointer-events-none absolute -bottom-1.5 left-0 w-full h-3 text-[#C96442]"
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

                <p className="text-[14.5px] sm:text-[16px] text-[#5E5D59] dark:text-white/75 leading-[1.62] pt-1">
                  Déposez vos cours et vos anciens sujets d'examens.{" "}
                  <strong className="font-semibold text-[#141413] dark:text-white">
                    DawJang
                  </strong>{" "}
                  rédige vos fiches de révision, repère les leçons les plus
                  fréquentes et crée des QCM identiques à ceux de vos
                  professeurs.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
                <Link
                  to="/dashboard"
                  className="group inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#C96442] hover:bg-[#b55535] text-white px-5 py-3.5 sm:px-6 sm:py-4 text-[14.5px] font-semibold shadow-[0_14px_34px_-8px_rgba(201,100,66,0.45)] transition-all duration-200 hover:-translate-y-0.5"
                >
                  <span>Entrer dans mon Studio</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>

                <Link
                  to="/tarifs"
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-[#D8D4CC] dark:border-white/15 bg-white/90 dark:bg-[#1A1917]/90 backdrop-blur-md hover:border-[#141413] dark:hover:border-white/40 px-5 py-3.5 sm:py-4 text-[14px] font-semibold text-[#141413] dark:text-white transition-all"
                >
                  <span>Découvrir les Plans</span>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-4 border-t border-[#E5E2DC]/90 dark:border-white/10">
                <div className="rounded-xl border border-[#E5E2DC]/90 dark:border-white/10 bg-white/85 dark:bg-[#181715]/85 backdrop-blur-md p-2.5 sm:p-3 shadow-2xs">
                  <span className="font-serif text-[15px] sm:text-lg font-semibold text-[#141413] dark:text-white block">
                    Fiches Claires
                  </span>
                  <span className="text-[10.5px] sm:text-[11.5px] text-[#6E6D68] dark:text-white/60 leading-snug block mt-0.5">
                    Résumés propres de vos cours
                  </span>
                </div>
                <div className="rounded-xl border border-[#C96442]/35 bg-white/90 dark:bg-[#181715]/90 backdrop-blur-md p-2.5 sm:p-3 shadow-2xs">
                  <span className="font-serif text-[15px] sm:text-lg font-semibold text-[#C96442] block">
                    Vrais QCM
                  </span>
                  <span className="text-[10.5px] sm:text-[11.5px] text-[#6E6D68] dark:text-white/60 leading-snug block mt-0.5">
                    Inspirés de vos examens
                  </span>
                </div>
                <div className="rounded-xl border border-[#E5E2DC]/90 dark:border-white/10 bg-white/85 dark:bg-[#181715]/85 backdrop-blur-md p-2.5 sm:p-3 shadow-2xs">
                  <span className="font-serif text-[15px] sm:text-lg font-semibold text-[#141413] dark:text-white block">
                    Gain de Temps
                  </span>
                  <span className="text-[10.5px] sm:text-[11.5px] text-[#6E6D68] dark:text-white/60 leading-snug block mt-0.5">
                    Cible les sujets fréquents
                  </span>
                </div>
              </div>
            </div>

            {/* COLONNE DROITE : STUDIO INTERACTIF EN DIRECT */}
            <div id="hero-sandbox" className="lg:col-span-7 relative w-full">
              {xpPop && (
                <div className="pointer-events-none absolute -top-3 right-3 sm:right-6 z-30 flex items-center gap-2 rounded-2xl border border-[#C96442] bg-[#141413] text-white px-3.5 py-1.5 shadow-xl animate-bounce">
                  <Sparkles className="h-3.5 w-3.5 text-[#C96442]" />
                  <span className="font-mono text-xs font-bold text-[#C96442]">
                    +{xpPop} XP
                  </span>
                </div>
              )}

              <div className="rounded-[22px] sm:rounded-[28px] border border-[#DEDAD0] dark:border-white/15 bg-white/95 dark:bg-[#181715]/95 backdrop-blur-xl shadow-[0_28px_70px_-20px_rgba(20,20,19,0.16)] overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[#EAE6DF] dark:border-white/10 bg-[#F6F4EE] dark:bg-[#141312] px-4 py-3 sm:px-5 sm:py-3.5">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#C96442]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
                    <span className="font-mono text-[10px] sm:text-[11px] font-semibold text-[#5E5D59] dark:text-white/70 pl-1 truncate">
                      STUDIO INTERACTIF — TESTEZ EN DIRECT
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:flex items-center gap-1 rounded-xl border border-[#E2DFD7] dark:border-white/10 bg-white dark:bg-[#1E1D1B] p-1">
                    {[
                      { id: "qcm" as const, label: "QCM", icon: CheckSquare },
                      {
                        id: "probabilities" as const,
                        label: "Probabilités",
                        icon: Target,
                      },
                      {
                        id: "flashcard" as const,
                        label: "Flashcards",
                        icon: Layers,
                      },
                      {
                        id: "redacteur" as const,
                        label: "Résumés",
                        icon: FileText,
                      },
                    ].map((tab) => {
                      const Icon = tab.icon;
                      const active = sandboxTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSandboxTab(tab.id)}
                          className={cn(
                            "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] sm:text-[12px] font-semibold transition-all",
                            active
                              ? "bg-[#141413] dark:bg-[#C96442] text-white shadow-2xs"
                              : "text-[#6E6D68] dark:text-white/60 hover:text-[#141413] dark:hover:text-white"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {sandboxTab === "qcm" && (
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE6DF] dark:border-white/10 pb-3">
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
                              "rounded-lg border px-2.5 py-1 text-[11px] sm:text-[11.5px] font-semibold transition-all",
                              docimologyMode === m.id
                                ? "border-[#C96442] bg-[#C96442]/12 text-[#C96442]"
                                : "border-[#E5E2DC] dark:border-white/15 bg-[#FAF9F5] dark:bg-white/5 text-[#5E5D59] dark:text-white/70"
                            )}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                      <span className="font-mono text-[10px] sm:text-[11px] font-semibold text-[#C96442]">
                        {activeQcm.tag}
                      </span>
                    </div>

                    <h3 className="dawjang-editorial-serif text-[16px] sm:text-[19px] text-[#141413] dark:text-white leading-snug">
                      {activeQcm.title}
                    </h3>

                    {activeQcm.stemBlocks && (
                      <div className="rounded-xl border border-[#E5E2DC] dark:border-white/10 bg-[#FAF9F5] dark:bg-white/[0.03] p-3.5 space-y-1.5">
                        {activeQcm.stemBlocks.map((b, idx) => (
                          <div
                            key={idx}
                            className={cn(
                              "text-[12.5px] leading-relaxed",
                              b === "PARCE QUE"
                                ? "font-mono text-[10.5px] font-bold uppercase tracking-widest text-[#C96442] text-center py-0.5"
                                : "text-[#141413] dark:text-white/90 font-medium"
                            )}
                          >
                            {b}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2">
                      {activeQcm.options.map((opt) => {
                        const isSelected = selectedOptId === opt.id;
                        const showRight = qcmValidated && opt.isCorrect;
                        const showWrong =
                          qcmValidated && isSelected && !opt.isCorrect;

                        return (
                          <div
                            key={opt.id}
                            onClick={() => {
                              if (!qcmValidated) setSelectedOptId(opt.id);
                            }}
                            className={cn(
                              "flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-all duration-150",
                              showRight
                                ? "border-emerald-600 bg-emerald-500/10"
                                : showWrong
                                ? "border-rose-600 bg-rose-500/10"
                                : isSelected
                                ? "border-[#C96442] bg-[#C96442]/[0.07]"
                                : "border-[#E5E2DC] dark:border-white/10 bg-[#FAF9F5]/60 dark:bg-white/[0.02]"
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
                                  : "border-[#D8D4CC] dark:border-white/20 bg-white dark:bg-[#1E1D1B]"
                              )}
                            >
                              {opt.label}
                            </span>
                            <span className="text-[12.5px] sm:text-[13.5px] text-[#141413] dark:text-white/90 leading-relaxed">
                              {opt.text}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {qcmValidated && (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.07] p-3.5 text-[12.5px] leading-relaxed">
                        <strong className="font-semibold text-emerald-700 dark:text-emerald-400 block mb-0.5">
                          Explication :
                        </strong>
                        {activeQcm.explanation}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAE6DF] dark:border-white/10">
                      <span className="text-[11.5px] text-[#6E6D68] dark:text-white/60">
                        Sélectionnez une réponse puis validez
                      </span>
                      {qcmValidated ? (
                        <button
                          type="button"
                          onClick={() => setQcmValidated(false)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8D4CC] dark:border-white/15 px-3 py-1.5 text-[12px] font-semibold"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Réessayer</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setQcmValidated(true);
                            triggerDemoXp(20);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C96442] text-white px-3.5 py-2 text-[12px] font-semibold shadow-sm hover:bg-[#b55535]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Valider (+20 XP)</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {sandboxTab === "probabilities" && (
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#C96442]/30 bg-[#C96442]/[0.06] p-3.5">
                      <div>
                        <span className="font-mono text-[10px] font-bold uppercase text-[#C96442] block">
                          CIBLAGE DE FIN DE SEMESTRE
                        </span>
                        <h4 className="dawjang-editorial-serif text-base sm:text-lg">
                          À{" "}
                          <strong className="text-[#C96442]">
                            {daysRemainingSlider} jours
                          </strong>{" "}
                          de l'examen : révisez les{" "}
                          <strong className="underline">
                            {Math.max(
                              6,
                              Math.round(daysRemainingSlider * 1.2)
                            )}{" "}
                            leçons vitales
                          </strong>
                          .
                        </h4>
                      </div>
                      <div className="w-full sm:w-36 shrink-0">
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

                    <div className="space-y-2">
                      {[
                        {
                          rank: 1,
                          title: "1-Anémies : Diagnostic et prise en charge",
                          freq: "Tombé 7 fois aux examens",
                          prob: "96%",
                        },
                        {
                          rank: 2,
                          title: "Thrombophlébite & Embolie pulmonaire",
                          freq: "Fréquent en 1re et 2e session",
                          prob: "93%",
                        },
                        {
                          rank: 3,
                          title: "Rétrécissement mitral & Valvulopathies",
                          freq: "Classique de Cardiologie",
                          prob: "89%",
                        },
                      ].map((item) => (
                        <div
                          key={item.rank}
                          className="rounded-xl border border-[#E5E2DC] dark:border-white/10 bg-[#FAF9F5] dark:bg-white/[0.02] p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-[11px] font-bold text-[#C96442] block">
                              Priorité #{item.rank} • {item.freq}
                            </span>
                            <h5 className="text-[13.5px] font-semibold truncate mt-0.5">
                              {item.title}
                            </h5>
                          </div>
                          <span className="font-mono text-xl font-bold text-[#C96442] shrink-0">
                            {item.prob}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {sandboxTab === "flashcard" && (
                  <div className="p-4 sm:p-6">
                    <div
                      onClick={() => {
                        setCardFlipped(!cardFlipped);
                        triggerDemoXp(15);
                      }}
                      className="cursor-pointer rounded-2xl border-2 border-[#E5E2DC] dark:border-white/15 bg-[#FAF9F5] dark:bg-[#1E1D1B] p-5 sm:p-6 min-h-[210px] flex flex-col justify-between transition-all hover:border-[#C96442]"
                    >
                      <div className="flex items-center justify-between border-b border-[#E5E2DC] dark:border-white/10 pb-2.5">
                        <span className="rounded-lg bg-[#C96442]/12 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#C96442]">
                          Carte Mémoire • Urgences
                        </span>
                        <span className="font-mono text-[10.5px] font-bold uppercase text-[#C96442]">
                          {cardFlipped ? "VERSO" : "RECTO • CLIQUEZ"}
                        </span>
                      </div>

                      {!cardFlipped ? (
                        <h4 className="dawjang-editorial-serif text-lg sm:text-xl my-auto py-4">
                          Quels sont les 3 signes cliniques rapides (qSOFA) qui
                          doivent faire suspecter un sepsis grave ?
                        </h4>
                      ) : (
                        <ul className="my-auto py-3 space-y-1.5 text-[13px] sm:text-[14px]">
                          <li>
                            • <strong>1. Pression artérielle systolique</strong>{" "}
                            ≤ 100 mmHg
                          </li>
                          <li>
                            • <strong>2. Fréquence respiratoire</strong> ≥ 22
                            cycles/min
                          </li>
                          <li>
                            • <strong>3. Confusion aiguë</strong> (Glasgow &lt;
                            15)
                          </li>
                        </ul>
                      )}

                      <span className="text-[11.5px] text-[#6E6D68] dark:text-white/60">
                        Cliquez sur la carte pour basculer Recto / Verso (+15
                        XP)
                      </span>
                    </div>
                  </div>
                )}

                {sandboxTab === "redacteur" && (
                  <div className="p-4 sm:p-6">
                    <div className="rounded-xl border border-[#E5E2DC] dark:border-white/10 bg-[#FAF9F5] dark:bg-[#141312] p-4 sm:p-5 space-y-2.5 text-[13px] leading-relaxed">
                      <span className="rounded-md bg-[#C96442]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#C96442] inline-block">
                        FICHE GÉNÉRÉE À PARTIR DES OBJECTIFS DU COURS
                      </span>
                      <h4 className="dawjang-editorial-serif text-lg sm:text-xl">
                        Objectif 1 : Seuils d'hémoglobine définissant une anémie
                      </h4>
                      <p className="text-[#5E5D59] dark:text-white/80">
                        Baisse de l'hémoglobine sous les seuils physiologiques :{" "}
                        <mark className="rounded bg-[#C96442]/20 px-1.5 py-0.5 font-semibold text-[#141413] dark:text-white">
                          &lt; 13 g/dL chez l'homme
                        </mark>{" "}
                        et{" "}
                        <mark className="rounded bg-[#C96442]/20 px-1.5 py-0.5 font-semibold text-[#141413] dark:text-white">
                          &lt; 12 g/dL chez la femme
                        </mark>
                        .
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. BANDEROLE SLIM SUR FOND NOIR PROFOND & BLEU NUIT (#0B0F19)
         ===================================================================== */}
      <section className="dawjang-landing-font relative bg-[#0B0F17] text-[#FAF9F5] border-y border-white/10 py-3.5 overflow-hidden select-none shadow-[0_14px_40px_rgba(11,15,23,0.22)]">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-24 bg-gradient-to-r from-[#0B0F17] to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-24 bg-gradient-to-l from-[#0B0F17] to-transparent z-10" />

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
                  <span className="h-1.5 w-1.5 rotate-45 bg-amber-400/80" />
                  <span className="font-mono text-[11px] font-semibold tracking-wider text-[#FF7A52]">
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
          4. TRANSITION 2 : SECTION VIDÉO CHORÉGRAPHIÉE EN 3 TEMPS
             - Temps 1 : Le bouton Lecture/Pause surgit et agrandit l'ouverture
             - Temps 2 : Les 4 lignes architecturales se tracent autour du cadre
             - Temps 3 : La vidéo complète et les textes en échelle s'encastrent
         ===================================================================== */}
      <section
        id="video-demo"
        ref={videoSectionRef}
        className="dawjang-landing-font py-20 sm:py-28 max-w-6xl mx-auto px-4 sm:px-8 space-y-10 relative"
      >
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div
            style={{
              opacity: videoStage >= 1 ? 1 : 0,
              transform:
                videoStage >= 1 ? "translateY(0)" : "translateY(18px)",
              transition: "all 0.6s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
            className="inline-flex items-center gap-2 rounded-full border border-[#C96442]/30 bg-white/80 dark:bg-white/5 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#C96442]"
          >
            <Film className="h-3.5 w-3.5" />
            <span>PRÉSENTATION VIDÉO COMPLÈTE DU STUDIO</span>
          </div>

          <LadderFlipHeading
            active={videoStage >= 1}
            className="text-2xl sm:text-4xl lg:text-5xl tracking-tight leading-[1.08]"
            words={[
              { text: "Immersion" },
              { text: "intégrale", highlight: true },
              { text: "au" },
              { text: "cœur" },
              { text: "de" },
              { text: "DawJang." },
            ]}
          />

          <p
            style={{
              opacity: videoStage >= 2 ? 1 : 0,
              transform:
                videoStage >= 2 ? "translateY(0)" : "translateY(14px)",
              transition: "all 0.65s cubic-bezier(0.16, 1, 0.3, 1) 0.15s",
            }}
            className="text-[14px] sm:text-[15.5px] text-[#5E5D59] dark:text-white/70"
          >
            Découvrez en conditions réelles l'ensemble des fonctionnalités de la
            plateforme à travers notre film de démonstration complet.
          </p>
        </div>

        {/* Châssis Vidéo à Expansion depuis le Bouton Play + Lignes Auto-tracées */}
        <div className="relative min-h-[360px] sm:min-h-[470px] flex items-center justify-center">
          {/* CALQUE SVG DES LIGNES ARCHITECTURALES QUI SE TRACENT AUTOUR DE LA VIDÉO */}
          <svg
            viewBox="0 0 1100 470"
            fill="none"
            preserveAspectRatio="none"
            className="pointer-events-none absolute -inset-2 w-[calc(100%+1rem)] h-[calc(100%+1rem)] z-30"
            aria-hidden="true"
          >
            <rect
              x="6"
              y="6"
              width="1088"
              height="458"
              rx="34"
              stroke="#C96442"
              strokeWidth="2.4"
              strokeDasharray="3200"
              strokeDashoffset={videoStage >= 2 ? "0" : "3200"}
              style={{
                transition:
                  "stroke-dashoffset 1.15s cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />
          </svg>

          {/* LE LECTEUR QUI S'AGRANDIT DEPUIS LE BOUTON PLAY CENTRAL */}
          <div
            style={{
              clipPath:
                videoStage === 0
                  ? "inset(38% 42% 38% 42% round 999px)"
                  : videoStage === 1
                  ? "inset(8% 10% 8% 10% round 40px)"
                  : "inset(0% 0% 0% 0% round 30px)",
              transform:
                videoStage === 0
                  ? "scale(0.84)"
                  : videoStage === 1
                  ? "scale(0.96)"
                  : "scale(1)",
              transition:
                "clip-path 0.85s cubic-bezier(0.16, 1, 0.3, 1), transform 0.85s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
            className="relative w-full min-h-[360px] sm:min-h-[470px] rounded-[30px] border border-white/15 bg-gradient-to-br from-[#0B1120] via-[#13151C] to-[#1E1917] text-white overflow-hidden shadow-[0_34px_85px_-20px_rgba(11,17,32,0.55)] flex flex-col justify-between"
          >
            {customVideoUrl ? (
              <video
                src={customVideoUrl}
                controls
                autoPlay
                className="w-full h-[360px] sm:h-[470px] object-contain bg-black"
              />
            ) : (
              <>
                <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#C96442]/30 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-blue-500/15 blur-3xl" />

                {/* Barre supérieure qui s'encastre au Temps 3 */}
                <div
                  style={{
                    opacity: videoStage >= 3 ? 1 : 0,
                    transform:
                      videoStage >= 3 ? "translateY(0)" : "translateY(-16px)",
                    transition: "all 0.55s cubic-bezier(0.16, 1, 0.3, 1)",
                  }}
                  className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4 border-b border-white/10 bg-white/[0.04] backdrop-blur-md"
                >
                  <div className="flex items-center gap-2">
                    <DawJangDragonIcon className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                    <span className="font-mono text-[10.5px] sm:text-xs font-semibold text-white/90 truncate">
                      FILM DE DÉMONSTRATION OFFICIEL • DAWJANG STUDIO
                    </span>
                  </div>
                  <span className="rounded-full border border-[#C96442]/50 bg-[#C96442]/20 px-2.5 py-0.5 font-mono text-[9.5px] sm:text-[10.5px] font-bold text-[#FF7A52]">
                    MISE EN LIGNE PROCHAINE
                  </span>
                </div>

                {/* Cœur du lecteur : Le Bouton Lecture/Pause qui amorce toute la transition */}
                <div className="relative z-10 my-auto p-6 sm:p-12 text-center space-y-5 max-w-2xl mx-auto">
                  <button
                    type="button"
                    onClick={() =>
                      setIsVideoPreviewPlaying(!isVideoPreviewPlaying)
                    }
                    style={{
                      transform:
                        videoStage === 1
                          ? "scale(1.32)"
                          : videoStage >= 2
                          ? "scale(1)"
                          : "scale(0.6)",
                      transition:
                        "transform 0.7s cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                    className="mx-auto relative flex h-18 w-18 sm:h-22 sm:w-22 items-center justify-center rounded-full border-2 border-[#FF7A52] bg-[#C96442] text-white shadow-[0_0_65px_rgba(201,100,66,0.75)] hover:scale-105"
                    aria-label="Lecture / Pause"
                  >
                    <span className="pointer-events-none absolute -inset-3 rounded-full border border-[#FF7A52]/40 animate-ping" />
                    {isVideoPreviewPlaying ? (
                      <Pause className="h-8 w-8 fill-current" />
                    ) : (
                      <Play className="h-8 w-8 fill-current ml-1" />
                    )}
                  </button>

                  <div
                    style={{
                      opacity: videoStage >= 2 ? 1 : 0,
                      transform:
                        videoStage >= 2 ? "translateY(0)" : "translateY(20px)",
                      transition: "all 0.65s cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                    className="space-y-2"
                  >
                    <h3 className="dawjang-editorial-serif text-xl sm:text-3xl lg:text-4xl text-white">
                      Démonstration vidéo intégrale de l'écosystème
                    </h3>
                    <p className="text-[13.5px] sm:text-[15px] text-white/75 leading-relaxed">
                      Ce lecteur accueillera la vidéo complète présentant chaque
                      recoin de l'application (Bibliothèque, Rédacteur, QCM IA,
                      Mimétisme d'Annales, Probabilités, Duels et Professeur
                      MOR).
                    </p>
                  </div>

                  <div
                    style={{
                      opacity: videoStage >= 3 ? 1 : 0,
                      transform:
                        videoStage >= 3 ? "translateY(0)" : "translateY(14px)",
                      transition: "all 0.55s cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                    className="pt-1 flex justify-center"
                  >
                    <button
                      type="button"
                      onClick={() => videoFileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 hover:bg-white/15 px-4 py-2.5 sm:px-5 sm:py-3 text-[12.5px] sm:text-[13px] font-semibold text-white transition-all"
                    >
                      <FileUp className="h-4 w-4 text-[#FF7A52]" />
                      <span>Charger un fichier vidéo</span>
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

                {/* Pied du lecteur qui s'encastre au Temps 3 */}
                <div
                  style={{
                    opacity: videoStage >= 3 ? 1 : 0,
                    transform:
                      videoStage >= 3 ? "translateY(0)" : "translateY(16px)",
                    transition: "all 0.55s cubic-bezier(0.16, 1, 0.3, 1)",
                  }}
                  className="relative z-10 px-4 py-3 sm:px-6 border-t border-white/10 bg-black/35 flex items-center justify-between font-mono text-[10.5px] sm:text-[11px] text-white/60"
                >
                  <span>Lecteur Haute Définition</span>
                  <span>Visite complète</span>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* =====================================================================
          5. TRANSITION 3 : ÉCOSYSTÈME COMPLET L1 → DOCTORAT
             - Titre en Échelle avec Virement 3D du début jusqu'à la fin
             - Ouverture initiale en ÉVENTAIL RADIAL ("fan")
             - Puis ENCASTREMENT ("locked") dans le Carrousel 3D Konami
         ===================================================================== */}
      <section
        id="ecosystem-carousel"
        ref={carouselSectionRef}
        style={{ overflowAnchor: "none" }}
        onMouseEnter={() => setCarouselPaused(true)}
        onMouseLeave={() => setCarouselPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="dawjang-konami-stage dawjang-landing-font py-16 sm:py-24 bg-[#F3EFE6]/85 dark:bg-[#10131A] border-t border-[#E5E2DC] dark:border-white/10 relative overflow-hidden"
      >
        {/* Halo profond bleu nuit & terracotta */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[460px] w-[720px] rounded-full opacity-40 dark:opacity-30 blur-[120px]"
          style={{
            background:
              "radial-gradient(circle, rgba(201,100,66,0.38) 0%, rgba(15,23,42,0.28) 55%, transparent 78%)",
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 space-y-8 sm:space-y-10">
          {/* 1. EN-TÊTE PRODUIT AVEC TEXTE EN ÉCHELLE & VIREMENT 3D */}
          <div className="text-center max-w-4xl mx-auto space-y-3">
            <div
              style={{
                opacity: ecoStage !== "hidden" ? 1 : 0,
                transform:
                  ecoStage !== "hidden" ? "translateY(0)" : "translateY(16px)",
                transition: "all 0.6s cubic-bezier(0.16, 1, 0.3, 1)",
              }}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-[#C96442]/30 bg-white/85 dark:bg-white/5 px-3.5 py-1 font-mono text-[10.5px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-[#C96442]"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>ÉCOSYSTÈME COMPLET L1 → DOCTORAT</span>
            </div>

            <LadderFlipHeading
              active={ecoStage !== "hidden"}
              className="text-2xl sm:text-4xl lg:text-[44px] tracking-tight leading-[1.08] lg:whitespace-nowrap"
              words={[
                { text: "Six" },
                { text: "instruments", highlight: true },
                { text: "conçus" },
                { text: "pour" },
                { text: "dominer" },
                { text: "vos" },
                { text: "examens." },
              ]}
            />

            <p
              style={{
                opacity: ecoStage !== "hidden" ? 1 : 0,
                transform:
                  ecoStage !== "hidden" ? "translateY(0)" : "translateY(16px)",
                transition: "all 0.7s cubic-bezier(0.16, 1, 0.3, 1) 0.35s",
              }}
              className="text-[14px] sm:text-[15.5px] text-[#5E5D59] dark:text-white/70 max-w-2xl mx-auto leading-relaxed"
            >
              De la synthèse de vos polycopiés jusqu'au ciblage des sujets les
              plus probables, chaque module travaille en synergie pour maximiser
              vos résultats.
            </p>
          </div>

          {/* 2. BARRE DE PILULES EN CARROUSEL KONAMI CENTRÉ */}
          <div
            className="relative h-14 w-full max-w-4xl mx-auto flex items-center justify-center overflow-hidden select-none"
            style={{
              maskImage:
                "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)",
              WebkitMaskImage:
                "linear-gradient(to right, transparent 0%, black 12%, black 88%, transparent 100%)",
            }}
          >
            {ECOSYSTEM_CAROUSEL_ITEMS.map((item, idx) => {
              const diff = getCircularOffset(idx, carouselIdx, totalItems);
              const isCenter = diff === 0;
              const isNear = Math.abs(diff) === 1;
              const isFar = Math.abs(diff) === 2;
              const isBack = Math.abs(diff) >= 3;

              // En phase "fan" (éventail), les pilules s'écartent en arc avant de s'encastrer
              const pillTranslateX =
                ecoStage === "fan"
                  ? `${(idx - 2.5) * 145}px`
                  : isCenter
                  ? "0px"
                  : isNear
                  ? `calc(${diff} * var(--pill-step-1))`
                  : isFar
                  ? `calc(${diff} * var(--pill-step-2))`
                  : "0px";

              const pillTranslateY =
                ecoStage === "fan" ? `${Math.abs(idx - 2.5) * 8}px` : "0px";

              const pillScale = isCenter
                ? 1.04
                : isNear
                ? 0.94
                : isFar
                ? 0.85
                : 0.7;

              const pillOpacity =
                ecoStage === "hidden"
                  ? 0
                  : isCenter
                  ? 1
                  : isNear
                  ? 0.88
                  : isFar
                  ? 0.45
                  : 0;

              return (
                <button
                  key={`pill-${item.id}`}
                  type="button"
                  onClick={() => {
                    setEcoStage("locked");
                    setCarouselIdx(idx);
                  }}
                  style={{
                    transform: `translate3d(${pillTranslateX}, ${pillTranslateY}, 0) scale(${pillScale})`,
                    opacity: pillOpacity,
                    zIndex: isCenter ? 30 : isNear ? 20 : isFar ? 10 : 0,
                    pointerEvents: isBack ? "none" : "auto",
                    transition: isBack
                      ? "opacity 0.25s ease"
                      : "transform 0.75s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.5s ease",
                  }}
                  className={cn(
                    "absolute inline-flex items-center gap-2.5 rounded-full px-4 sm:px-5 py-2.5 text-[12px] sm:text-[13px] font-semibold whitespace-nowrap",
                    isCenter
                      ? "bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] shadow-[0_10px_28px_-6px_rgba(201,100,66,0.45)] ring-1 ring-[#C96442]/50"
                      : "bg-white/95 dark:bg-[#1E1D1B]/95 text-[#6E6D68] dark:text-white/70 border border-[#DEDAD0] dark:border-white/10 hover:border-[#C96442]"
                  )}
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full shrink-0 transition-colors",
                      isCenter
                        ? "bg-[#C96442]"
                        : "bg-[#C8C4BC] dark:bg-white/30"
                    )}
                  />
                  <span>
                    {item.num}. {item.shortTitle}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 3. SCÈNE 3D : OUVERTURE EN ÉVENTAIL ("fan") PUIS ENCASTREMENT KONAMI ("locked") */}
          <div
            className="relative h-[495px] sm:h-[465px] w-full flex items-center justify-center select-none"
            style={{ perspective: "1500px" }}
          >
            <button
              type="button"
              onClick={() => {
                setEcoStage("locked");
                handlePrevCarousel();
              }}
              aria-label="Pilier précédent"
              className="absolute left-0 sm:left-2 z-40 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#DEDAD0] dark:border-white/15 bg-white/95 dark:bg-[#1E1D1B]/95 text-[#141413] dark:text-white shadow-xl hover:bg-[#C96442] hover:text-white hover:border-[#C96442] hover:scale-105 active:scale-95 transition-all"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setEcoStage("locked");
                handleNextCarousel();
              }}
              aria-label="Pilier suivant"
              className="absolute right-0 sm:right-2 z-40 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#DEDAD0] dark:border-white/15 bg-white/95 dark:bg-[#1E1D1B]/95 text-[#141413] dark:text-white shadow-xl hover:bg-[#C96442] hover:text-white hover:border-[#C96442] hover:scale-105 active:scale-95 transition-all"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            {ECOSYSTEM_CAROUSEL_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const diff = getCircularOffset(idx, carouselIdx, totalItems);

              const isCenter = diff === 0;
              const isNearWing = Math.abs(diff) === 1;
              const isFarWing = Math.abs(diff) === 2;
              const isHiddenBack = Math.abs(diff) >= 3;

              // Positionnement selon l'étape de la transition :
              // - "hidden" : cartes rassemblées en paquet fermé en bas
              // - "fan"    : les 6 cartes s'ouvrent en grand ÉVENTAIL radial
              // - "locked" : les 6 cartes s'encastrent dans le Carrousel 3D Konami
              let cardTransform = "";
              let cardOpacity = 0;
              let cardZIndex = 1;

              if (ecoStage === "hidden") {
                cardTransform =
                  "translate3d(0px, 120px, -320px) scale(0.55) rotateZ(0deg)";
                cardOpacity = 0;
                cardZIndex = 1;
              } else if (ecoStage === "fan") {
                cardTransform = `translate3d(${item.fanX * 0.72}px, ${
                  item.fanY * 0.65
                }px, ${-Math.abs(idx - 2.5) * 45}px) scale(0.76) rotateZ(${
                  item.fanAngle
                }deg) rotateY(${(idx - 2.5) * 8}deg)`;
                cardOpacity = 0.92;
                cardZIndex = 20 - Math.round(Math.abs(idx - 2.5));
              } else {
                const translateXExpr = isCenter
                  ? "0%"
                  : isNearWing
                  ? `calc(${diff} * var(--konami-near-x))`
                  : isFarWing
                  ? `calc(${diff} * var(--konami-far-x))`
                  : "0%";

                const translateZExpr = isCenter
                  ? "0px"
                  : isNearWing
                  ? "var(--konami-near-z)"
                  : isFarWing
                  ? "var(--konami-far-z)"
                  : "-380px";

                const rotateYExpr = isCenter
                  ? "0deg"
                  : isNearWing
                  ? `calc(${diff} * var(--konami-near-rot))`
                  : isFarWing
                  ? `calc(${diff} * var(--konami-far-rot))`
                  : "0deg";

                const scale = isCenter
                  ? 1
                  : isNearWing
                  ? 0.84
                  : isFarWing
                  ? 0.68
                  : 0.52;

                cardTransform = `translate3d(${translateXExpr}, 0px, ${translateZExpr}) scale(${scale}) rotateY(${rotateYExpr}) rotateZ(0deg)`;
                cardOpacity = isCenter
                  ? 1
                  : isNearWing
                  ? 0.78
                  : isFarWing
                  ? 0.38
                  : 0;
                cardZIndex = isCenter
                  ? 30
                  : isNearWing
                  ? 20
                  : isFarWing
                  ? 10
                  : 1;
              }

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    setEcoStage("locked");
                    if (!isCenter) setCarouselIdx(idx);
                  }}
                  style={{
                    transform: cardTransform,
                    transformOrigin:
                      ecoStage === "fan" ? "50% 135%" : "50% 50%",
                    zIndex: cardZIndex,
                    opacity: cardOpacity,
                    pointerEvents:
                      ecoStage === "locked" && isHiddenBack ? "none" : "auto",
                    transition:
                      ecoStage === "locked" && isHiddenBack
                        ? "opacity 0.25s ease"
                        : "transform 0.82s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1)",
                  }}
                  className={cn(
                    "absolute w-[calc(100%-3.25rem)] sm:w-full max-w-[520px]",
                    !isCenter && "cursor-pointer"
                  )}
                >
                  <div
                    style={{ animationDelay: `${idx * 0.45}s` }}
                    className={cn(
                      "rounded-[24px] sm:rounded-[28px] border p-5 sm:p-7 text-center transition-colors duration-300",
                      ecoStage === "locked" &&
                        !isCenter &&
                        "dawjang-wing-float",
                      isCenter && ecoStage === "locked"
                        ? "border-[#C96442]/55 bg-white dark:bg-[#1A1D26] text-[#141413] dark:text-white shadow-[0_32px_80px_-18px_rgba(15,23,42,0.28),0_0_0_1px_rgba(201,100,66,0.22)]"
                        : "border-[#DEDAD0] dark:border-white/15 bg-[#FAF8F5]/95 dark:bg-[#161922]/95 text-[#141413]/85 dark:text-white/80 shadow-xl hover:border-[#C96442]"
                    )}
                  >
                    <div className="flex flex-col items-center gap-2 border-b border-[#EAE6DF] dark:border-white/10 pb-3.5 mb-4">
                      <div className="flex items-center justify-center gap-2.5">
                        <div
                          className={cn(
                            "flex h-10 w-10 items-center justify-center rounded-2xl transition-colors",
                            isCenter
                              ? "bg-[#C96442] text-white shadow-sm"
                              : "bg-[#C96442]/12 text-[#C96442]"
                          )}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="rounded-full border border-[#C96442]/30 bg-[#C96442]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#C96442]">
                          {item.badge}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 max-w-md mx-auto">
                      <h3 className="dawjang-editorial-serif text-xl sm:text-2xl text-[#141413] dark:text-white leading-tight">
                        {item.title}
                      </h3>
                      <p className="text-[13px] sm:text-[13.5px] font-semibold text-[#C96442] leading-snug">
                        {item.subtitle}
                      </p>
                      <p className="text-[12.5px] sm:text-[13px] text-[#5E5D59] dark:text-white/80 leading-relaxed line-clamp-3">
                        {item.description}
                      </p>
                    </div>

                    {item.id === "eco-membre" ? (
                      <div className="mt-4 rounded-xl border border-amber-500/40 bg-gradient-to-r from-[#0F172A] via-[#1E1B18] to-[#141312] text-white p-3.5 flex items-center justify-between gap-3 text-left">
                        <div className="flex items-center gap-2.5">
                          <DawJangDragonIcon className="h-7 w-7 text-white" />
                          <div>
                            <span className="font-mono text-[9px] uppercase tracking-widest text-amber-400 block">
                              CARTE MEMBRE OFFICIELLE
                            </span>
                            <span className="font-serif text-sm text-white">
                              Sceau Napoléon • 30 Décorations
                            </span>
                          </div>
                        </div>
                        <PlanTierIconBadge tier="MAJOR" size="md" />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-4 text-left">
                        {item.highlights.map((h) => (
                          <div
                            key={h}
                            className="rounded-xl border border-[#EAE6DF] dark:border-white/10 bg-[#FAF9F5] dark:bg-white/[0.03] p-2.5 text-[11.5px] font-medium text-[#141413] dark:text-white/90 flex items-start gap-1.5"
                          >
                            <Check className="h-3.5 w-3.5 text-[#C96442] shrink-0 mt-0.5" />
                            <span className="leading-snug">{h}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-5 pt-3.5 border-t border-[#EAE6DF] dark:border-white/10 flex items-center justify-center">
                      {isCenter ? (
                        <button
                          type="button"
                          onClick={() => navigate(item.route)}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#C96442] hover:bg-[#b55535] text-white px-5 py-2.5 text-[13px] font-semibold shadow-sm transition-all hover:-translate-y-0.5"
                        >
                          <span>{item.ctaLabel}</span>
                          <ArrowUpRight className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] font-semibold text-[#C96442]">
                          {item.metricValue} • {item.metricLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          6. TRANSITION 4 : PIED DE PAGE ARCHITECTURAL À DÉPLOIEMENT D'HORIZON
         ===================================================================== */}
      <footer
        ref={footerRef}
        className="dawjang-landing-font border-t border-[#E5E2DC] dark:border-white/10 bg-[#FAF9F5] dark:bg-[#0B0F17] text-[#141413] dark:text-[#FAF9F5] pt-14 pb-10 relative overflow-hidden"
      >
        {/* Arche d'horizon lumineuse qui s'étire de 15% à 100% à l'entrée du pied de page */}
        <div
          style={{
            transform: footerVisible ? "scaleX(1)" : "scaleX(0.15)",
            opacity: footerVisible ? 1 : 0,
            transition:
              "transform 1.1s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.8s ease",
          }}
          className="pointer-events-none absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-transparent via-[#C96442] to-transparent"
        />

        <div
          style={{
            transform: footerVisible ? "translateY(0)" : "translateY(28px)",
            opacity: footerVisible ? 1 : 0,
            transition: "all 0.85s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
          className="max-w-7xl mx-auto px-4 sm:px-8 space-y-10"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 sm:gap-10 pb-10 border-b border-[#DEDAD0] dark:border-white/10">
            <div className="sm:col-span-2 lg:col-span-4 space-y-4">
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DEDAD0] dark:border-white/15 bg-white dark:bg-[#161B26] hover:border-emerald-600 hover:text-emerald-600 px-3 py-2 text-[12px] font-semibold transition-all shadow-2xs"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  <span>Canal WhatsApp</span>
                </a>

                <a
                  href="https://facebook.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook DawJang"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DEDAD0] dark:border-white/15 bg-white dark:bg-[#161B26] hover:border-[#C96442] hover:text-[#C96442] transition-all"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-4 w-4"
                  >
                    <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.5c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V22h3.4z" />
                  </svg>
                </a>

                <a
                  href="https://instagram.com"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram DawJang"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DEDAD0] dark:border-white/15 bg-white dark:bg-[#161B26] hover:border-[#C96442] hover:text-[#C96442] transition-all"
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#DEDAD0] dark:border-white/15 bg-white dark:bg-[#161B26] hover:border-[#C96442] hover:text-[#C96442] transition-all"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-4 w-4"
                  >
                    <path d="M6.9 8.5H3.8V20h3.1V8.5zM5.3 3.6c-1 0-1.8.8-1.8 1.8s.8 1.8 1.8 1.8 1.8-.8 1.8-1.8-.8-1.8-1.8-1.8zM20.2 13.4c0-3.1-1.7-4.6-3.9-4.6-1.8 0-2.6 1-3.1 1.7V8.5h-3.1V20h3.1v-6.1c0-1.6.3-3.1 2.3-3.1 1.9 0 2 1.8 2 3.2V20h3.1v-6.6z" />
                  </svg>
                </a>
              </div>
            </div>

            <div className="lg:col-span-3 space-y-2.5">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-foreground block">
                Instruments du Studio
              </span>
              <ul className="space-y-2 text-[13.5px] text-muted-foreground">
                <li>
                  <Link
                    to="/quiz"
                    className="hover:text-primary transition-colors"
                  >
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

            <div className="lg:col-span-2 space-y-2.5">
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

            <div className="lg:col-span-3 space-y-2.5">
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
              <span>
                Chiffrement de bout en bout • Sauvegarde Cloud & Locale
              </span>
            </span>
            <span className="font-mono text-[11px]">
              © 2026 DawJang — Studio Académique. Tous droits réservés.
            </span>
          </div>
        </div>
      </footer>

      {/* MODAL UNIQUE POUR "NOUS CONTACTER / SUPPORT" AVEC +221 76 821 91 39 ET tallathiam232@gmail.com */}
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
```

## `src/components/landing/HeroKineticBackdrop.tsx` (288 lignes)

```tsx
// src/components/landing/HeroKineticBackdrop.tsx
import React from "react";

/**
 * SCÈNE MOTION DESIGN ILLUSTRÉE EN PARALLAXE 3D (ZÉRO FILS / TRAITS ABSTRAITS)
 * Met en scène 3 véritables illustrations animées d'horlogerie académique :
 * 1. L'Extracteur Iso-3D de Cours & Annales (Feuilles en lévitation + Rayon de scan actif)
 * 2. Le Cardiographe & Radar de Probabilités (Onde systolique temps réel + Jauges animées)
 * 3. L'Arche Iso-3D de Cartes Mémoire & Sceaux en rotation spatiale autour du studio
 */
export function HeroKineticBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      <style>{`
        /* 1. Mouvement des volumes de lumière d'atelier */
        @keyframes djStudioLightA {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(4%, -4%, 0) scale(1.08); }
        }
        @keyframes djStudioLightB {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(-5%, 5%, 0) scale(1.1); }
        }

        /* 2. Animation de la pile isométrique de feuilles de cours & faisceau laser */
        @keyframes djSheetLevitateTop {
          0%, 100% { transform: translateY(0px) rotate(-6deg); }
          50% { transform: translateY(-14px) rotate(-4deg); }
        }
        @keyframes djSheetLevitateMid {
          0%, 100% { transform: translateY(0px) rotate(-6deg); }
          50% { transform: translateY(-7px) rotate(-5deg); }
        }
        @keyframes djLaserScanSweep {
          0%, 100% { transform: translateY(12px); opacity: 0.25; }
          50% { transform: translateY(118px); opacity: 0.95; }
        }
        @keyframes djExtractedBlockPop {
          0%, 20%, 100% { transform: translate3d(0, 0, 0) scale(0.96); opacity: 0.65; }
          50%, 80% { transform: translate3d(10px, -12px, 0) scale(1.04); opacity: 1; }
        }

        /* 3. Animation du Moniteur Systolique & Barres de Probabilités */
        @keyframes djSystolicWave {
          0% { stroke-dashoffset: 440; }
          50% { stroke-dashoffset: 0; }
          100% { stroke-dashoffset: -440; }
        }
        @keyframes djBarPulse1 {
          0%, 100% { height: 78%; }
          50% { height: 96%; }
        }
        @keyframes djBarPulse2 {
          0%, 100% { height: 88%; }
          50% { height: 68%; }
        }
        @keyframes djBarPulse3 {
          0%, 100% { height: 62%; }
          50% { height: 91%; }
        }

        /* 4. Bascule 3D des Flashcards et Sceaux en arrière-plan droit */
        @keyframes djCard3DFlip {
          0%, 100% {
            transform: perspective(900px) rotateY(-18deg) rotateX(8deg) translateY(0px);
          }
          50% {
            transform: perspective(900px) rotateY(16deg) rotateX(-6deg) translateY(-14px);
          }
        }
        @keyframes djOrbitFloat {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-12px) rotate(4deg); }
        }

        .dj-light-a { animation: djStudioLightA 16s ease-in-out infinite; }
        .dj-light-b { animation: djStudioLightB 20s ease-in-out infinite; }
        .dj-sheet-top { animation: djSheetLevitateTop 5.2s ease-in-out infinite; }
        .dj-sheet-mid { animation: djSheetLevitateMid 5.2s ease-in-out 0.35s infinite; }
        .dj-laser-scan { animation: djLaserScanSweep 4.4s cubic-bezier(0.4, 0, 0.2, 1) infinite; }
        .dj-extracted-pop { animation: djExtractedBlockPop 4.4s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        .dj-systolic-path {
          stroke-dasharray: 440;
          animation: djSystolicWave 6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        .dj-card-3d { animation: djCard3DFlip 7s ease-in-out infinite; }
        .dj-orbit-float { animation: djOrbitFloat 6s ease-in-out infinite; }
      `}</style>

      {/* =====================================================================
          1. ÉCLAIRAGE VOLUMÉTRIQUE D'ATELIER & DAMIER ARCHITECTURAL DOUX
         ===================================================================== */}
      <div
        className="dj-light-a absolute -top-24 right-[6%] h-[520px] w-[580px] rounded-full opacity-[0.22] dark:opacity-[0.16] blur-[110px]"
        style={{
          background:
            "radial-gradient(circle, #C96442 0%, #D99B52 50%, transparent 74%)",
        }}
      />
      <div
        className="dj-light-b absolute bottom-[-10%] left-[4%] h-[460px] w-[520px] rounded-full opacity-[0.16] dark:opacity-[0.12] blur-[105px]"
        style={{
          background:
            "radial-gradient(circle, #D99B52 0%, #C96442 45%, transparent 72%)",
        }}
      />

      {/* Grille de précision architecturale estompée sur les bords */}
      <div
        className="absolute inset-0 opacity-[0.36] dark:opacity-[0.14]"
        style={{
          backgroundImage:
            "radial-gradient(#C96442 1px, transparent 1px), radial-gradient(#141413 0.75px, transparent 0.75px)",
          backgroundSize: "48px 48px",
          backgroundPosition: "0 0, 24px 24px",
          maskImage:
            "radial-gradient(ellipse 85% 70% at 50% 45%, #000 20%, transparent 85%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 85% 70% at 50% 45%, #000 20%, transparent 85%)",
        }}
      />

      {/* =====================================================================
          2. SCÈNE MOTION DESIGN HAUT-GAUCHE :
             L'EXTRACTEUR ISOMÉTRIQUE 3D D'ANNALES & POLYCOPIÉS
         ===================================================================== */}
      <div className="hidden xl:block absolute left-[1.5%] top-[13%] w-[240px] h-[230px] opacity-90 dark:opacity-80">
        {/* Feuille d'archive inférieure (Annales 2024) */}
        <div
          style={{ transform: "rotate(-6deg)" }}
          className="absolute left-4 top-10 w-[175px] h-[145px] rounded-2xl border border-[#DEDAD0] dark:border-white/10 bg-[#F3EFE6] dark:bg-[#191816] shadow-md p-3.5"
        >
          <div className="h-2 w-16 rounded bg-[#D8D4CC] dark:bg-white/15 mb-2" />
          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded bg-[#E5E2DC] dark:bg-white/10" />
            <div className="h-1.5 w-4/5 rounded bg-[#E5E2DC] dark:bg-white/10" />
          </div>
        </div>

        {/* Feuille intermédiaire (Annales 2025) */}
        <div className="dj-sheet-mid absolute left-7 top-6 w-[175px] h-[145px] rounded-2xl border border-[#D8D4CC] dark:border-white/15 bg-[#FAF8F5] dark:bg-[#1E1D1B] shadow-lg p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-[8.5px] font-bold uppercase text-[#6E6D68] dark:text-white/50">
              ANNALES CARDIO
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          </div>
          <div className="space-y-1.5">
            <div className="h-1.5 w-full rounded bg-[#E5E2DC] dark:bg-white/10" />
            <div className="h-1.5 w-3/4 rounded bg-[#E5E2DC] dark:bg-white/10" />
          </div>
        </div>

        {/* Feuille supérieure en lévitation + Rayon Laser de Scan Terracotta */}
        <div className="dj-sheet-top absolute left-10 top-2 w-[182px] h-[152px] rounded-2xl border border-[#C96442]/45 bg-white dark:bg-[#22201E] shadow-[0_20px_45px_-12px_rgba(20,20,19,0.16)] p-4 overflow-hidden">
          <div className="flex items-center justify-between mb-2.5">
            <span className="rounded bg-[#C96442]/15 px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-[#C96442]">
              ANALYSE IA EN COURS
            </span>
            <span className="font-mono text-[9px] font-bold text-[#141413] dark:text-white">
              PDF
            </span>
          </div>

          {/* Lignes du polycopié dessiné */}
          <div className="space-y-2">
            <div className="h-2 w-5/6 rounded-full bg-[#141413]/15 dark:bg-white/20" />
            <div className="h-1.5 w-full rounded-full bg-[#141413]/10 dark:bg-white/10" />
            <div className="rounded-lg border border-[#C96442]/40 bg-[#C96442]/10 p-2 space-y-1">
              <div className="h-1.5 w-4/5 rounded-full bg-[#C96442]" />
              <div className="h-1.5 w-3/5 rounded-full bg-[#C96442]/70" />
            </div>
            <div className="h-1.5 w-4/5 rounded-full bg-[#141413]/10 dark:bg-white/10" />
          </div>

          {/* Barre laser de scan qui balaye la feuille de haut en bas */}
          <div className="dj-laser-scan absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-transparent via-[#C96442] to-transparent shadow-[0_0_12px_#C96442]" />
        </div>

        {/* Étiquette d'objectif extraite en 3D hors de la page */}
        <div className="dj-extracted-pop absolute -right-3 bottom-6 rounded-xl border border-[#C96442] bg-[#141413] text-white px-3 py-2 shadow-xl">
          <span className="font-mono text-[8.5px] uppercase tracking-wider text-[#FF7A52] block">
            OBJECTIF DÉTECTÉ
          </span>
          <span className="text-[11px] font-semibold">
            Piège de Censure isolé ✓
          </span>
        </div>
      </div>

      {/* =====================================================================
          3. SCÈNE MOTION DESIGN BAS-GAUCHE :
             MONITEUR SYSTOLIQUE & JAUGES DE PROBABILITÉS DYNAMIQUES
         ===================================================================== */}
      <div className="dj-orbit-float hidden xl:flex absolute left-[2%] bottom-[8%] w-[252px] flex-col gap-3 rounded-2xl border border-[#DEDAD0] dark:border-white/15 bg-white/90 dark:bg-[#1B1A18]/90 backdrop-blur-md p-4 shadow-[0_20px_50px_-15px_rgba(20,20,19,0.14)]">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider text-[#5E5D59] dark:text-white/70">
            Fréquence des sujets
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
            Calibré
          </span>
        </div>

        {/* Tracé ECG dessiné au trait pur */}
        <div className="rounded-xl border border-[#E5E2DC] dark:border-white/10 bg-[#FAF9F5] dark:bg-[#141312] px-3 py-2">
          <svg
            viewBox="0 0 220 42"
            fill="none"
            className="w-full h-8 overflow-visible"
          >
            <path
              d="M 2 24 L 38 24 L 46 16 L 54 24 L 68 24 L 75 33 L 84 5 L 93 37 L 102 20 L 114 24 L 152 24 L 162 12 L 172 24 L 218 24"
              stroke="rgba(201, 100, 66, 0.18)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 2 24 L 38 24 L 46 16 L 54 24 L 68 24 L 75 33 L 84 5 L 93 37 L 102 20 L 114 24 L 152 24 L 162 12 L 172 24 L 218 24"
              stroke="#C96442"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="dj-systolic-path"
            />
          </svg>
        </div>

        {/* 3 Barres de Probabilités qui pulsent en temps réel */}
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          {[
            { label: "Anémies", prob: "96%", anim: "djBarPulse1 4s ease-in-out infinite" },
            { label: "Embolie", prob: "93%", anim: "djBarPulse2 4.5s ease-in-out infinite" },
            { label: "Valvulo.", prob: "89%", anim: "djBarPulse3 3.8s ease-in-out infinite" },
          ].map((b) => (
            <div
              key={b.label}
              className="rounded-lg border border-[#E5E2DC] dark:border-white/10 bg-[#FAF9F5] dark:bg-white/[0.03] p-2 text-center"
            >
              <div className="h-10 w-2.5 mx-auto rounded-full bg-[#E5E2DC] dark:bg-white/10 flex items-end overflow-hidden mb-1">
                <div
                  style={{ animation: b.anim }}
                  className="w-full rounded-full bg-[#C96442]"
                />
              </div>
              <span className="font-mono text-[10px] font-bold text-[#C96442] block">
                {b.prob}
              </span>
              <span className="text-[9.5px] text-[#6E6D68] dark:text-white/60 truncate block">
                {b.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* =====================================================================
          4. SCÈNE MOTION DESIGN DROITE :
             CARTE MÉMOIRE 3D EN BASCULE SPATIALE & ÉPURE D'ARCHITECTURE
         ===================================================================== */}
      <div className="dj-card-3d hidden 2xl:flex absolute right-[1.2%] bottom-[12%] w-[210px] flex-col justify-between rounded-2xl border border-[#C96442]/40 bg-white/90 dark:bg-[#1E1D1B]/90 backdrop-blur-md p-4 shadow-[0_24px_50px_-12px_rgba(201,100,66,0.22)]">
        <div className="flex items-center justify-between border-b border-[#E5E2DC] dark:border-white/10 pb-2">
          <span className="font-mono text-[9px] font-bold uppercase text-[#C96442]">
            FLASHCARD 3D
          </span>
          <span className="rounded bg-[#C96442]/15 px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-[#C96442]">
            +15 XP
          </span>
        </div>
        <p className="font-serif text-[13.5px] text-[#141413] dark:text-white leading-snug my-2.5">
          Triade de Duroziez dans le Rétrécissement Mitral
        </p>
        <div className="flex items-center justify-between text-[10px] text-[#6E6D68] dark:text-white/60">
          <span>Ancrage actif</span>
          <span className="font-mono font-bold text-emerald-600">Maîtrisé</span>
        </div>
      </div>
    </div>
  );
}

export default HeroKineticBackdrop;
```

## `src/components/landing/HippocampusLogo.tsx` (214 lignes)

```tsx
// src/components/landing/HippocampusLogo.tsx
import React from "react";
import { cn } from "@/lib/utils";

export interface DawJangLogoProps {
  className?: string;
  iconClassName?: string;
  textClassName?: string;
  showText?: boolean;
  subtitle?: string;
  showSubtitle?: boolean;
  size?: "sm" | "md" | "lg";
  variant?: "default" | "white" | string;
}

/**
 * Extraction vectorielle pure du Dragon "D" noir
 * - 100% transparent (zéro fond blanc, zéro cadre, zéro filigrane)
 * - Identique à l'image source officielle
 */
export const DawJangDragonIcon = React.memo(function DawJangDragonIcon({
  className,
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="240 160 510 660"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0 select-none", className)}
      style={{ background: "transparent" }}
      aria-label="Logo DawJang"
    >
      {/* 1. Bloc supérieur gauche (Fût haut du D) */}
      <path
        d="M 278 268 L 446 268 L 394 344 L 394 378 C 365 424, 326 438, 278 426 Z"
        fill="currentColor"
      />

      {/* 2. Tête du Dragon, cornes, crête et encolure droite (avec découpe de l'œil) */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M 279 464 C 332 480, 386 456, 418 396 L 474 294 L 516 178 L 518 280 L 578 182 L 560 310 C 618 336, 666 372, 686 402 L 672 408 C 684 420, 692 430, 696 436 L 678 444 C 724 508, 728 594, 700 678 C 662 596, 616 536, 558 496 L 534 482 L 554 536 C 502 514, 448 514, 408 532 L 408 590 C 348 566, 296 520, 279 464 Z M 455 446 C 464 426, 482 408, 498 398 C 506 414, 504 432, 490 444 C 478 450, 464 450, 455 446 Z"
        fill="currentColor"
      />

      {/* 3. Écailles géométriques internes de la gorge */}
      <path
        d="M 490 546 L 560 568 L 555 596 L 512 584 L 502 612 L 473 602 Z"
        fill="currentColor"
      />
      <path
        d="M 472 624 L 545 650 L 536 678 L 494 662 L 484 690 L 454 678 Z"
        fill="currentColor"
      />

      {/* 4. Pilier inférieur gauche (Base verticale et angle droit du D) */}
      <path
        d="M 278 518 C 338 602, 418 676, 514 720 C 498 750, 482 774, 464 793 L 278 793 Z"
        fill="currentColor"
      />

      {/* 5. Courbe inférieure droite (Ventre arrondi du D) */}
      <path
        d="M 588 528 C 634 574, 672 642, 686 704 C 648 756, 580 788, 496 793 C 548 724, 582 636, 588 528 Z"
        fill="currentColor"
      />
    </svg>
  );
});

/**
 * Signature typographique "DawJang" :
 * - "Daw" : écriture griffonnée enfantine spontanée (Gloria Hallelujah) avec soulignement incurvé
 * - "Jang" : écriture artistique, sculpturale et ultra-propre (Cormorant Garamond / Instrument Serif)
 */
export const DawJangWordmark = React.memo(function DawJangWordmark({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const dawSize =
    size === "sm"
      ? "text-[16px]"
      : size === "lg"
      ? "text-[26px]"
      : "text-[19px]";

  const jangSize =
    size === "sm"
      ? "text-[18px]"
      : size === "lg"
      ? "text-[30px]"
      : "text-[22px]";

  return (
    <span
      className={cn(
        "inline-flex items-baseline gap-[2px] leading-none select-none",
        className
      )}
    >
      {/* "Daw" : Griffouillage d'enfant / Script spontané */}
      <span className="relative inline-block -rotate-[4deg] mr-[1px]">
        <span
          className={cn(
            "font-daw-scribble font-normal tracking-[-0.02em] text-foreground transition-transform duration-300 group-hover/brand:-rotate-2",
            dawSize
          )}
          style={{
            fontFamily: "'Gloria Hallelujah', 'Comic Sans MS', cursive",
          }}
        >
          Daw
        </span>
        {/* Petit trait griffonné à la main sous "Daw" */}
        <svg
          viewBox="0 0 60 10"
          fill="none"
          className="absolute -bottom-1 left-0 w-full h-[5px] text-[#C96442] opacity-85 pointer-events-none"
        >
          <path
            d="M 2 6 Q 18 2, 34 6 T 58 4"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </span>

      {/* "Jang" : Artistique, calligraphié et ultra-propre */}
      <span
        className={cn(
          "font-jang-artistic font-semibold tracking-[-0.025em] text-foreground group-hover/brand:text-[#C96442] transition-colors duration-200",
          jangSize
        )}
        style={{
          fontFamily: "'Cormorant Garamond', 'Instrument Serif', Georgia, serif",
          fontFeatureSettings: '"liga" 1, "dlig" 1',
        }}
      >
        Jang
      </span>
    </span>
  );
});

export const DawJangLogo = React.memo(function DawJangLogo({
  className,
  iconClassName,
  textClassName,
  showText = true,
  subtitle = "Studio Académique",
  showSubtitle = true,
  size = "md",
  variant = "default",
}: DawJangLogoProps) {
  const iconDimensions =
    size === "sm"
      ? "h-7 w-7"
      : size === "lg"
      ? "h-11 w-11"
      : "h-9 w-9";

  const textColor = variant === "white" ? "text-white" : "text-foreground";

  return (
    <div
      className={cn(
        "group/brand inline-flex items-center gap-2.5 select-none",
        textColor,
        className
      )}
    >
      {/* Le Dragon "D" extrait pur, sans boîte ni cercle autour */}
      <DawJangDragonIcon
        className={cn(
          iconDimensions,
          "transition-transform duration-300 ease-editorial group-hover/brand:scale-[1.06]",
          variant === "white" ? "text-white" : "text-current",
          iconClassName
        )}
      />

      {showText && (
        <div className="flex flex-col justify-center">
          <DawJangWordmark size={size} className={textClassName} />
          {showSubtitle && subtitle && (
            <span
              style={{
                fontFamily:
                  "'Instrument Sans', -apple-system, BlinkMacSystemFont, sans-serif",
              }}
              className={cn(
                "text-[10px] font-medium leading-none mt-1 pl-[1px]",
                variant === "white" ? "text-white/70" : "text-muted-foreground"
              )}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
});

export const HippocampusLogo = DawJangLogo;
export default DawJangLogo;
```

## `src/components/ThemeToggle.tsx` (37 lignes)

```tsx
import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);

  const toggleTheme = () => {
    setTheme(isDark ? "light" : "dark");
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Basculer le thème"
      title="Basculer le thème (Clair / Sombre)"
      className={cn(
        "group relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent hover:border-[#D5C9B3]/80 bg-transparent hover:bg-[#D5C9B3] dark:hover:bg-stone-800 text-stone-600 dark:text-stone-300 hover:text-[#D96B43] transition-all duration-200 ease-editorial",
        className
      )}
    >
      <Sun className="h-3.5 w-3.5 rotate-0 scale-100 transition-all duration-200 dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-3.5 w-3.5 rotate-90 scale-0 transition-all duration-200 dark:rotate-0 dark:scale-100" />
    </button>
  );
}

export default ThemeToggle;
```

## `src/components/ThemeProvider.tsx` (73 lignes)

```tsx
import { createContext, useContext, useEffect, useState } from "react";

type Theme = "dark" | "light" | "system";

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

const initialState: ThemeProviderState = {
  theme: "system",
  setTheme: () => null,
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = "vite-ui-theme",
  ...props
}: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(
    () => (localStorage.getItem(storageKey) as Theme) || defaultTheme
  );

  useEffect(() => {
    const root = window.document.documentElement;

    root.classList.remove("light", "dark");

    if (theme === "system") {
      const systemTheme = window.matchMedia("(prefers-color-scheme: dark)")
        .matches
        ? "dark"
        : "light";

      root.classList.add(systemTheme);
      return;
    }

    root.classList.add(theme);
  }, [theme]);

  const value = {
    theme,
    setTheme: (theme: Theme) => {
      localStorage.setItem(storageKey, theme);
      setTheme(theme);
    },
  };

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext);

  if (context === undefined)
    throw new Error("useTheme must be used within a ThemeProvider");

  return context;
};
```

## `src/components/SplashScreen.tsx` (79 lignes)

```tsx
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { DawJangDragonIcon, DawJangWordmark } from "@/components/landing/HippocampusLogo";

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen = ({ onFinish }: SplashScreenProps) => {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    // Le splash screen reste visible pendant 2 secondes
    const timer = setTimeout(() => {
      setIsVisible(false);
      // Attend la fin de l'animation de sortie (0.8s) avant de notifier App.tsx
      setTimeout(onFinish, 800);
    }, 2000);

    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, filter: "blur(10px)" }}
          transition={{ duration: 0.8, ease: "easeInOut" }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#FDFDFD] dark:bg-[#050505] overflow-hidden"
        >
          {/* Cercles lumineux en arrière-plan (Ambiance médicale/futuriste) */}
          <motion.div 
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: [1, 1.5, 1], opacity: [0.1, 0.3, 0.1] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            className="absolute w-[40vw] h-[40vw] rounded-full bg-gradient-to-tr from-indigo-500/20 to-pink-500/20 blur-[100px]"
          />

          <motion.div
            initial={{ scale: 0.8, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="relative z-10 flex flex-col items-center gap-6"
          >
            {/* Conteneur du Logo */}
            <div className="relative flex items-center justify-center w-24 h-24 rounded-[2rem] bg-white/50 dark:bg-black/50 backdrop-blur-xl border border-black/5 dark:border-white/10 shadow-[0_0_40px_rgba(0,0,0,0.1)] dark:shadow-[0_0_40px_rgba(255,255,255,0.05)]">
              <motion.div
                animate={{ 
                  boxShadow: ["0px 0px 0px rgba(236,72,153,0)", "0px 0px 30px rgba(236,72,153,0.4)", "0px 0px 0px rgba(236,72,153,0)"]
                }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                className="absolute inset-0 rounded-[2rem]"
              />
              <DawJangDragonIcon className="w-14 h-14 text-foreground" />
            </div>

            {/* Texte Typographique DawJang */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.8 }}
              className="flex flex-col items-center gap-2"
            >
              <DawJangWordmark size="lg" />
              <div className="flex gap-1.5 mt-1">
                <motion.div animate={{ opacity: [0, 1, 0] }} transition={{ duration: 1.5, repeat: Infinity, delay: 0 }} className="w-1.5 h-1.5 rounded-full bg-pink-500" />
                <motion.div animate={{ opacity: [0, 1, 0] }} transition={{ duration: 1.5, repeat: Infinity, delay: 0.2 }} className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                <motion.div animate={{ opacity: [0, 1, 0] }} transition={{ duration: 1.5, repeat: Infinity, delay: 0.4 }} className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
```

## `src/lib/utils.ts` (7 lignes)

```ts
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

## `src/main.tsx` (8 lignes)

```tsx
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

createRoot(document.getElementById("root")!).render(
  <App />
);
```

## `index.html` (51 lignes)

```html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.gstack.com https://www.paypal.com https://*.paypal.com https://js.puter.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.supabase.co https://images.unsplash.com https://*.paypal.com https://*.paypalobjects.com https://grainy-gradients.vercel.app; connect-src 'self' data: https://*.supabase.co wss://*.supabase.co https://paytech.sn https://fonts.googleapis.com https://*.paypal.com https://*.puter.com wss://*.puter.com; frame-src 'self' https://*.paypal.com; object-src 'none'; base-uri 'self';" />
    <title>DawJang — Studio d'Excellence Académique</title>
    <meta
      name="description"
      content="DawJang : Constructeur de QCM, Rédacteur de synthèses IA, Flashcards calibrées et Arène de Duels."
    />
    <meta name="author" content="DawJang" />

    <!-- PWA Meta Tags -->
    <meta name="theme-color" content="#141413" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="DawJang" />
    <link rel="manifest" href="/manifest.webmanifest" />

    <!-- Favicon SVG direct du Dragon "D" extrait pur -->
    <link
      rel="icon"
      type="image/svg+xml"
      href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='240 160 510 660' fill='%23141413'%3E%3Cpath d='M 278 268 L 446 268 L 394 344 L 394 378 C 365 424, 326 438, 278 426 Z'/%3E%3Cpath fill-rule='evenodd' clip-rule='evenodd' d='M 279 464 C 332 480, 386 456, 418 396 L 474 294 L 516 178 L 518 280 L 578 182 L 560 310 C 618 336, 666 372, 686 402 L 672 408 C 684 420, 692 430, 696 436 L 678 444 C 724 508, 728 594, 700 678 C 662 596, 616 536, 558 496 L 534 482 L 554 536 C 502 514, 448 514, 408 532 L 408 590 C 348 566, 296 520, 279 464 Z M 455 446 C 464 426, 482 408, 498 398 C 506 414, 504 432, 490 444 C 478 450, 464 450, 455 446 Z'/%3E%3Cpath d='M 490 546 L 560 568 L 555 596 L 512 584 L 502 612 L 473 602 Z'/%3E%3Cpath d='M 472 624 L 545 650 L 536 678 L 494 662 L 484 690 L 454 678 Z'/%3E%3Cpath d='M 278 518 C 338 602, 418 676, 514 720 C 498 750, 482 774, 464 793 L 278 793 Z'/%3E%3Cpath d='M 588 528 C 634 574, 672 642, 686 704 C 648 756, 580 788, 496 793 C 548 724, 582 636, 588 528 Z'/%3E%3C/svg%3E"
    />

    <!-- Google Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&family=Gloria+Hallelujah&family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">

    <!-- Open Graph -->
    <meta property="og:type" content="website" />
    <meta property="og:title" content="DawJang" />
    <meta
      property="og:description"
      content="DawJang — Studio intelligent de QCM, Résumés et Flashcards."
    />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="DawJang — Studio d'Excellence Académique" />
    <meta name="twitter:description" content="DawJang : Constructeur de QCM, Rédacteur de synthèses IA, Flashcards calibrées et Arène de Duels." />
  </head>

  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

## `src/index.css` (474 lignes)

```css
@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&family=Gloria+Hallelujah&family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');
@import './styles/editorBureautique.css';

@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    /* Palette inspirée de Claude (Anthropic) — Chaleur éditoriale, zéro aspect froid/IA */
    --background: 40 33% 97%;        /* #FAF8F5 - Fond de châssis & Sidebar */
    --foreground: 30 6% 9%;          /* #181715 - Encre principale */

    --card: 0 0% 100%;               /* #FFFFFF - Surface de travail pure */
    --card-foreground: 30 6% 9%;

    --popover: 0 0% 100%;
    --popover-foreground: 30 6% 9%;

    /* Accent Principal — Sobre, profond, institutionnel */
    --primary: 16 56% 52%;           /* #C96442 - Terracotta Claude authentique */
    --primary-foreground: 0 0% 100%;

    --secondary: 38 22% 93%;         /* #F1EFEA - Surface secondaire */
    --secondary-foreground: 30 6% 15%;

    --muted: 38 18% 93%;
    --muted-foreground: 30 5% 44%;   /* #75726B - Gris pierre qui s'illumine au survol */

    --accent: 38 25% 92%;
    --accent-foreground: 30 6% 9%;

    --destructive: 0 72% 51%;
    --destructive-foreground: 0 0% 98%;

    --border: 36 16% 88%;            /* #E5E2DC - Filet 1px ultra-propre */
    --input: 36 16% 88%;
    --ring: 16 56% 52%;

    --radius: 0.65rem;

    /* Tokens Sidebar — Légère nuance lin sablé (#F2EDE4) pour se détacher délicatement du châssis #FAF8F5 */
    --sidebar-background: 38 29% 92%;     /* #F2EDE4 - Ton légèrement plus soutenu que les pages #FAF8F5 */
    --sidebar-foreground: 30 6% 18%;
    --sidebar-primary: 30 6% 9%;
    --sidebar-primary-foreground: 0 0% 100%;
    --sidebar-accent: 38 24% 88%;        /* #E8E1D5 - Survol subtil */
    --sidebar-accent-foreground: 30 6% 9%;
    --sidebar-border: 38 24% 83%;        /* #DFD8CA - Filet de séparation net mais doux */
    --sidebar-ring: 16 56% 52%;

    /* Surfaces & Compatibilité */
    --surface: 0 0% 100%;
    --surface-hover: 38 22% 95%;
    --accent-warm: 16 56% 52%;
  }

  .dark {
    /* Mode Sombre — Inspiration Claude Dark / Linear (#141413 & #1C1B1A) */
    --background: 30 5% 8%;          /* #151413 - Châssis sombre chaud */
    --foreground: 40 20% 94%;        /* #F2F0EC - Encre claire douce */

    --card: 30 5% 11%;               /* #1D1C1A - Surface des cartes */
    --card-foreground: 40 20% 94%;

    --popover: 30 5% 11%;
    --popover-foreground: 40 20% 94%;

    --primary: 16 62% 58%;           /* #D97757 - Accent Claude Dark */
    --primary-foreground: 30 5% 8%;

    --secondary: 30 5% 15%;          /* #272624 */
    --secondary-foreground: 40 15% 88%;

    --muted: 30 5% 15%;
    --muted-foreground: 35 6% 58%;

    --accent: 30 5% 16%;
    --accent-foreground: 40 20% 94%;

    --destructive: 0 62% 54%;
    --destructive-foreground: 0 0% 98%;

    --border: 30 5% 17%;            /* #2E2C2A */
    --input: 30 5% 17%;
    --ring: 16 62% 58%;

    --sidebar-background: 30 6% 9%;       /* #171514 - Châssis sombre chaud rehaussé */
    --sidebar-foreground: 35 6% 68%;
    --sidebar-primary: 40 20% 94%;
    --sidebar-primary-foreground: 30 5% 8%;
    --sidebar-accent: 30 5% 15%;         /* #272624 - Micro-détails au survol sombre */
    --sidebar-accent-foreground: 40 20% 94%;
    --sidebar-border: 30 5% 18%;         /* #2F2D2A */
    --sidebar-ring: 16 62% 58%;

    --surface: 30 5% 11%;
    --surface-hover: 30 5% 14%;
    --accent-warm: 16 62% 58%;
  }
}

@layer base {
  * {
    @apply border-border;
  }

  body {
    @apply bg-background text-foreground antialiased selection:bg-primary/15 selection:text-primary;
    font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    letter-spacing: -0.011em;
  }

  :where(a, button, input, select, textarea, summary, [tabindex]):focus-visible {
    outline: 2px solid hsl(var(--ring));
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }

  /* Échange chromatique automatique des titres de sections au survol de leur conteneur */
  section:hover > h1,
  section:hover > h2,
  section:hover > div > h2,
  .group:hover .section-title-swap {
    color: hsl(var(--primary));
    transition: color 220ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  /* Typographie Éditoriale pour les titres majeurs (Style Claude) */
  .font-editorial {
    font-family: 'Instrument Serif', Georgia, serif;
    letter-spacing: -0.015em;
  }

  /* Typographie Technique pour les chiffres, raccourcis et scores */
  .font-mono-metric {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
  }

  /* "Daw" : Style script / griffouillage d'enfant authentique */
  .font-daw-scribble {
    font-family: 'Gloria Hallelujah', 'Comic Sans MS', cursive;
    letter-spacing: -0.01em;
  }

  /* "Jang" : Style artistique, éditorial et ultra-propre */
  .font-jang-artistic {
    font-family: 'Cormorant Garamond', 'Instrument Serif', Georgia, serif;
    font-feature-settings: "liga" 1, "dlig" 1;
  }
}

@layer components {
  /* Carte interactive */
  .surface-interactive {
    @apply bg-[hsl(var(--surface))] border border-border/80 rounded-xl transition-all duration-200;
  }
  .surface-interactive:hover {
    @apply border-foreground/20 bg-[hsl(var(--surface-hover))]/40 shadow-[0_2px_12px_-4px_rgba(0,0,0,0.05)];
  }

  /* Raccourci clavier discret (Kbd) */
  .kbd-badge {
    @apply font-mono-metric text-[10px] leading-none px-1.5 py-0.5 rounded border border-border bg-background/80 text-muted-foreground transition-colors duration-150;
  }
}

@layer utilities {
  /* Courbe physique Motion Design (départ vif, atterrissage amorti) */
  .motion-spring {
    transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
    transition-duration: 240ms;
  }

  /* Chiffres tabulaires pour les scores, chronos et statistiques */
  .tabular-nums {
    font-variant-numeric: tabular-nums;
  }
}

/* ============================================================================
   BARRE DE DÉFILEMENT DISCRÈTE, HARMONISÉE AU THÈME & AUTO-MASQUANTE
   (Disparaît au repos/statique, apparaît subtilement lors du défilement ou survol)
   ============================================================================ */

/* Support Firefox */
* {
  scrollbar-width: thin;
  scrollbar-color: transparent transparent;
  transition: scrollbar-color 260ms ease-out;
}

.is-scrolling,
main.is-scrolling,
*:hover {
  scrollbar-color: hsl(var(--primary) / 0.4) transparent;
}

/* Support WebKit (Chrome, Edge, Safari, Electron) */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

/* Par défaut statique : complètement invisible */
::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: 9999px;
  transition: background-color 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

/* Lors du défilement actif ou au survol direct */
.is-scrolling::-webkit-scrollbar-thumb,
main.is-scrolling::-webkit-scrollbar-thumb,
main:hover::-webkit-scrollbar-thumb,
body.is-scrolling::-webkit-scrollbar-thumb,
div.is-scrolling::-webkit-scrollbar-thumb {
  background: hsl(var(--primary) / 0.4);
}

/* Survol direct du curseur de scrollbar */
::-webkit-scrollbar-thumb:hover,
main::-webkit-scrollbar-thumb:hover {
  background: hsl(var(--primary) / 0.75) !important;
}

/* Utilitaires spécifiques d'exclusion et 3D */
.scrollbar-none::-webkit-scrollbar {
  display: none !important;
}
.scrollbar-none {
  -ms-overflow-style: none !important;
  scrollbar-width: none !important;
}

.perspective-2000 {
  perspective: 2000px;
}
.transform-style-3d {
  transform-style: preserve-3d;
}
.backface-hidden {
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}
.rotate-y-180 {
  transform: rotateY(180deg);
}

/* ============================================================================
   SURCHARGES ÉDITORIALES AUTOMATIQUES POUR LES PAGES INTERNES DU DASHBOARD
   (Constructeur QCM, Rédacteur de Résumés, Mode Infini, Duels, Statistiques)
   ============================================================================ */
@layer components {
  /* 1. Échange de couleur sur tous les blocs d'options QCM et éléments de liste cliquables */
  main label:has(input[type="checkbox"]),
  main label:has(input[type="radio"]),
  main [role="menuitem"],
  main [role="option"] {
    transition: all 200ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  main label:has(input[type="checkbox"]):hover,
  main label:has(input[type="radio"]):hover {
    border-color: hsl(var(--primary) / 0.45) !important;
    background-color: hsl(var(--secondary) / 0.5) !important;
    color: hsl(var(--foreground)) !important;
  }

  /* 3. Typographie et survol des titres de sections dans toutes les pages internes */
  main h1 {
    font-family: 'Instrument Serif', Georgia, serif;
    font-weight: 400 !important;
    letter-spacing: -0.02em !important;
    line-height: 1.15 !important;
  }

  main h2,
  main h3 {
    letter-spacing: -0.015em;
    transition: color 200ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  /* Lorsqu'on survole un bloc ou une section, son sous-titre s'illumine subtilement */
  main div:hover > h2,
  main article:hover > h2,
  main article:hover > h3 {
    color: hsl(var(--primary));
  }

  /* 4. Formatage éditorial façon Claude pour les résumés générés (.prose / markdown) */
  main .prose,
  main [class*="markdown"] {
    color: hsl(var(--foreground) / 0.9);
    line-height: 1.75;
    font-size: 0.9375rem;
  }

  main .prose strong {
    color: hsl(var(--foreground));
    font-weight: 600;
  }

  main .prose h1,
  main .prose h2,
  main .prose h3 {
    color: hsl(var(--foreground));
    margin-top: 1.5em;
    margin-bottom: 0.5em;
  }

  main .prose ul > li::marker {
    color: hsl(var(--primary));
  }
}


/* ============================================================================
   SYSTÈME GLOBAL 100% RESPONSIVE (MOBILE 320px • TABLETTE • DESKTOP)
   ============================================================================ */
html,
body {
  max-width: 100vw;
  overflow-x: clip;
  -webkit-tap-highlight-color: transparent;
}

/* Adaptation automatique des listes d'onglets (TabsList) sur mobile */
@media (max-width: 640px) {
  [role="tablist"] {
    display: flex !important;
    width: 100% !important;
    overflow-x: auto !important;
    justify-content: flex-start !important;
    scrollbar-width: none;
    -ms-overflow-style: none;
  }
  [role="tablist"]::-webkit-scrollbar {
    display: none;
  }
  [role="tab"] {
    flex-shrink: 0 !important;
    font-size: 12px !important;
    padding-left: 0.65rem !important;
    padding-right: 0.65rem !important;
  }

  /* Empêche toute modale classique de dépasser sur petit écran (sans altérer le tiroir latéral mobile de la Sidebar) */
  [role="dialog"]:not(.sidebar-mobile-drawer):not([data-sidebar="sidebar"]):not([data-mobile="true"]):not([data-slot="sheet-content"]):not([data-sheet="true"]) {
    width: calc(100vw - 1.25rem) !important;
    max-width: calc(100vw - 1.25rem) !important;
    max-height: 86dvh !important;
    padding: 1rem !important;
    border-radius: 1.25rem !important;
  }

  /* Garantit que la Sidebar mobile occupe 100% de la hauteur d'écran avec une largeur ergonomique ancrée à gauche */
  .sidebar-mobile-drawer,
  [data-sidebar="sidebar"][data-mobile="true"],
  [data-slot="sheet-content"][data-sidebar="sidebar"],
  [data-sheet="true"][data-sidebar="sidebar"] {
    position: fixed !important;
    inset: 0 auto 0 0 !important;
    top: 0 !important;
    bottom: 0 !important;
    left: 0 !important;
    right: auto !important;
    height: 100dvh !important;
    height: 100vh !important;
    max-height: 100dvh !important;
    width: min(86vw, 305px) !important;
    max-width: min(86vw, 305px) !important;
    padding: 0 !important;
    margin: 0 !important;
    border-radius: 0 1.25rem 1.25rem 0 !important;
    border-left: none !important;
    border-top: none !important;
    border-bottom: none !important;
    border-right: 1px solid #EAE4DC !important;
    box-shadow: 6px 0 28px rgba(0, 0, 0, 0.22) !important;
    z-index: 70 !important;
    transform: none !important;
    background-color: #F7F5F0 !important;
  }

  /* Empêche le zoom intempestif sur iOS Safari lors du focus d'un champ */
  input:not([type="checkbox"]):not([type="radio"]),
  textarea,
  select {
    font-size: 16px !important;
  }
}

/* Adaptation des grandes modales sur écrans portables 13 pouces (hors Sidebar) */
@media (min-width: 641px) and (max-width: 1024px) {
  [role="dialog"]:not(.sidebar-mobile-drawer):not([data-sidebar="sidebar"]):not([data-mobile="true"]):not([data-slot="sheet-content"]):not([data-sheet="true"]) {
    max-width: min(90vw, 680px) !important;
    max-height: 86vh !important;
  }

  /* Garantit la cohérence du tiroir mobile entre 641px et 768px (mode tablette) */
  .sidebar-mobile-drawer,
  [data-sidebar="sidebar"][data-mobile="true"],
  [data-slot="sheet-content"][data-sidebar="sidebar"],
  [data-sheet="true"][data-sidebar="sidebar"] {
    position: fixed !important;
    inset: 0 auto 0 0 !important;
    top: 0 !important;
    bottom: 0 !important;
    left: 0 !important;
    right: auto !important;
    height: 100dvh !important;
    height: 100vh !important;
    max-height: 100dvh !important;
    width: 305px !important;
    max-width: 305px !important;
    padding: 0 !important;
    margin: 0 !important;
    border-radius: 0 1.25rem 1.25rem 0 !important;
    border-left: none !important;
    border-top: none !important;
    border-bottom: none !important;
    border-right: 1px solid #EAE4DC !important;
    box-shadow: 6px 0 28px rgba(0, 0, 0, 0.22) !important;
    z-index: 70 !important;
    transform: none !important;
    background-color: #F7F5F0 !important;
  }
}

.dark .sidebar-mobile-drawer,
.dark [data-sidebar="sidebar"][data-mobile="true"],
.dark [data-slot="sheet-content"][data-sidebar="sidebar"] {
  background-color: #171514 !important;
  border-right-color: #2F2D2A !important;
}

/* Défilement horizontal automatique et fluide des tableaux médicaux sur mobile */
.prose table,
.markdown-body table,
.markdown-content table {
  display: block;
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  border-collapse: collapse;
}

@media (min-width: 768px) {
  .prose table,
  .markdown-body table,
  .markdown-content table {
    display: table;
  }
}


```

## `src/App.css` (43 lignes)

```css
#root {
  max-width: 1280px;
  margin: 0 auto;
  padding: 2rem;
  text-align: center;
}

.logo {
  height: 6em;
  padding: 1.5em;
  will-change: filter;
  transition: filter 300ms;
}
.logo:hover {
  filter: drop-shadow(0 0 2em #646cffaa);
}
.logo.react:hover {
  filter: drop-shadow(0 0 2em #61dafbaa);
}

@keyframes logo-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: no-preference) {
  a:nth-of-type(2) .logo {
    animation: logo-spin infinite 20s linear;
  }
}

.card {
  padding: 2em;
}

.read-the-docs {
  color: #888;
}
```

## `tailwind.config.ts` (167 lignes)

```ts
import type { Config } from "tailwindcss";

export default {
	darkMode: ["class"],
	content: [
		"./pages/**/*.{ts,tsx}",
		"./components/**/*.{ts,tsx}",
		"./app/**/*.{ts,tsx}",
		"./src/**/*.{ts,tsx}",
	],
	prefix: "",
	theme: {
		container: {
			center: true,
			// Smaller padding on very small screens to avoid horizontal squeeze/overflow
			padding: {
				DEFAULT: '1rem',
				sm: '1.5rem',
				lg: '2rem',
			},
			screens: {
				'2xl': '1400px'
			}
		},
		extend: {
			colors: {
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'hsl(var(--primary))',
					foreground: 'hsl(var(--primary-foreground))',
					hover: 'hsl(var(--primary-hover))'
				},
				secondary: {
					DEFAULT: 'hsl(var(--secondary))',
					foreground: 'hsl(var(--secondary-foreground))'
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))'
				},
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))'
				},
				accent: {
					DEFAULT: 'hsl(var(--accent))',
					foreground: 'hsl(var(--accent-foreground))'
				},
				success: {
					DEFAULT: 'hsl(var(--success))',
					foreground: 'hsl(var(--success-foreground))'
				},
				warning: {
					DEFAULT: 'hsl(var(--warning))',
					foreground: 'hsl(var(--warning-foreground))'
				},
				'accent-warm': {
					DEFAULT: 'hsl(var(--accent-warm))',
					foreground: 'hsl(var(--accent-warm-foreground))'
				},
				'section-dark': {
					DEFAULT: 'hsl(var(--section-dark))',
					foreground: 'hsl(var(--section-dark-foreground))'
				},
				'section-alt': {
					DEFAULT: 'hsl(var(--section-alt))'
				},
				star: 'hsl(var(--star))',
				heart: 'hsl(var(--heart))',
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))'
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))'
				},
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
					primary: 'hsl(var(--sidebar-primary))',
					'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
					accent: 'hsl(var(--sidebar-accent))',
					'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
					border: 'hsl(var(--sidebar-border))',
					ring: 'hsl(var(--sidebar-ring))'
				}
			},
			backgroundImage: {
				'gradient-primary': 'var(--gradient-primary)',
				'gradient-hero': 'var(--gradient-hero)',
				'gradient-hero-accent': 'var(--gradient-hero-accent)',
				'gradient-card': 'var(--gradient-card)',
				'gradient-text': 'var(--gradient-text)',
				'gradient-bg-pattern': 'var(--gradient-bg-pattern)',
				'gradient-radial': 'radial-gradient(circle, var(--tw-gradient-stops))'
			},
			boxShadow: {
				'medical': 'var(--shadow-medical)',
				'card': 'var(--shadow-card)',
				'glow': 'var(--shadow-glow)'
			},
			transitionTimingFunction: {
				'smooth': 'var(--transition-smooth)',
				'editorial': 'cubic-bezier(0.22, 1, 0.36, 1)'
			},
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)'
			},
			keyframes: {
				'accordion-down': {
					from: { height: '0' },
					to: { height: 'var(--radix-accordion-content-height)' }
				},
				'accordion-up': {
					from: { height: 'var(--radix-accordion-content-height)' },
					to: { height: '0' }
				},
				float: {
					'0%, 100%': { transform: 'translateY(0px)' },
					'50%': { transform: 'translateY(-20px)' }
				},
				shimmer: {
					'0%': { backgroundPosition: '-200% 0' },
					'100%': { backgroundPosition: '200% 0' }
				},
				'slide-up': {
					from: { opacity: '0', transform: 'translateY(20px)' },
					to: { opacity: '1', transform: 'translateY(0)' }
				},
				'scale-in': {
					from: { opacity: '0', transform: 'scale(0.9)' },
					to: { opacity: '1', transform: 'scale(1)' }
				},
				'bounce-subtle': {
					'0%, 100%': { transform: 'translateY(0)' },
					'50%': { transform: 'translateY(-3px)' }
				},
				marquee: {
					'0%': { transform: 'translateX(0%)' },
					'100%': { transform: 'translateX(-50%)' }
				}
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out',
				'float': 'float 6s ease-in-out infinite',
				'shimmer': 'shimmer 2s linear infinite',
				'slide-up': 'slide-up 0.5s ease-out forwards',
				'bounce-subtle': 'bounce-subtle 2s ease-in-out infinite',
				'marquee': 'marquee 25s linear infinite'
			},
			fontFamily: {
				sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
				serif: ['Playfair Display', 'ui-serif', 'Georgia', 'Cambria', 'serif'],
			}
		}
	},
	plugins: [require("tailwindcss-animate")],
} satisfies Config;
```

## `postcss.config.js` (7 lignes)

```js
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}
```

## `package.json` (129 lignes)

```json
{
  "name": "vite_react_shadcn_ts",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "build:dev": "vite build --mode development",
    "lint": "eslint .",
    "typecheck": "tsc -p tsconfig.app.json --noEmit",
    "test": "vitest run",
    "test:coverage": "vitest run --coverage",
    "preview": "vite preview"
  },
  "dependencies": {
    "@dnd-kit/core": "^6.3.1",
    "@dnd-kit/modifiers": "^9.0.0",
    "@dnd-kit/sortable": "^10.0.0",
    "@dnd-kit/utilities": "^3.2.2",
    "@heyputer/puter.js": "^2.5.0",
    "@hookform/resolvers": "^3.10.0",
    "@radix-ui/react-accordion": "^1.2.11",
    "@radix-ui/react-alert-dialog": "^1.1.14",
    "@radix-ui/react-aspect-ratio": "^1.1.7",
    "@radix-ui/react-avatar": "^1.1.10",
    "@radix-ui/react-checkbox": "^1.3.2",
    "@radix-ui/react-collapsible": "^1.1.11",
    "@radix-ui/react-context-menu": "^2.2.15",
    "@radix-ui/react-dialog": "^1.1.14",
    "@radix-ui/react-dropdown-menu": "^2.1.15",
    "@radix-ui/react-hover-card": "^1.1.14",
    "@radix-ui/react-label": "^2.1.7",
    "@radix-ui/react-menubar": "^1.1.15",
    "@radix-ui/react-navigation-menu": "^1.2.13",
    "@radix-ui/react-popover": "^1.1.14",
    "@radix-ui/react-progress": "^1.1.7",
    "@radix-ui/react-radio-group": "^1.3.7",
    "@radix-ui/react-scroll-area": "^1.2.9",
    "@radix-ui/react-select": "^2.2.5",
    "@radix-ui/react-separator": "^1.1.7",
    "@radix-ui/react-slider": "^1.3.5",
    "@radix-ui/react-slot": "^1.2.3",
    "@radix-ui/react-switch": "^1.2.5",
    "@radix-ui/react-tabs": "^1.1.12",
    "@radix-ui/react-toast": "^1.2.14",
    "@radix-ui/react-toggle": "^1.1.9",
    "@radix-ui/react-toggle-group": "^1.1.10",
    "@radix-ui/react-tooltip": "^1.2.7",
    "@react-pdf/renderer": "^4.5.1",
    "@supabase/supabase-js": "^2.56.1",
    "@tanstack/react-query": "^5.83.0",
    "@types/showdown": "^2.0.6",
    "@xyflow/react": "^12.10.2",
    "canvas-confetti": "^1.9.4",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "cmdk": "^1.1.1",
    "date-fns": "^3.6.0",
    "docx": "^9.7.1",
    "dompurify": "^3.4.6",
    "embla-carousel-react": "^8.6.0",
    "file-saver": "^2.0.5",
    "framer-motion": "^12.30.1",
    "gsap": "^3.15.0",
    "html2pdf.js": "^0.14.0",
    "i18next": "^25.8.13",
    "input-otp": "^1.4.2",
    "jszip": "^3.10.1",
    "lucide-react": "^0.462.0",
    "next-themes": "^0.3.0",
    "pdfjs-dist": "^5.4.149",
    "pptx2json": "^0.0.10",
    "react": "^18.3.1",
    "react-day-picker": "^8.10.1",
    "react-dom": "^18.3.1",
    "react-hook-form": "^7.61.1",
    "react-i18next": "^16.5.4",
    "react-markdown": "^10.1.0",
    "react-mde": "^11.5.0",
    "react-resizable-panels": "^2.1.9",
    "react-router-dom": "^6.30.1",
    "recharts": "^2.15.4",
    "remark": "^15.0.1",
    "remark-gfm": "^4.0.1",
    "remark-html": "^16.0.1",
    "showdown": "^2.1.0",
    "sonner": "^1.7.4",
    "tailwind-merge": "^2.6.0",
    "tailwindcss-animate": "^1.0.7",
    "tesseract.js": "^7.0.0",
    "vaul": "^0.9.9",
    "vite-plugin-pwa": "0.19.8",
    "zod": "^3.25.76"
  },
  "devDependencies": {
    "@eslint/js": "^9.32.0",
    "@tailwindcss/typography": "^0.5.16",
    "@types/dompurify": "^3.0.5",
    "@types/file-saver": "^2.0.7",
    "@types/node": "^22.16.5",
    "@types/react": "^18.3.23",
    "@types/react-dom": "^18.3.7",
    "@vitejs/plugin-react-swc": "^3.11.0",
    "@vitest/coverage-v8": "^2.1.9",
    "autoprefixer": "^10.4.21",
    "eslint": "^9.32.0",
    "eslint-plugin-react-hooks": "^5.2.0",
    "eslint-plugin-react-refresh": "^0.4.20",
    "globals": "^15.15.0",
    "lovable-tagger": "^1.1.9",
    "postcss": "^8.5.6",
    "tailwindcss": "^3.4.17",
    "typescript": "^5.8.3",
    "typescript-eslint": "^8.38.0",
    "vite": "^5.4.19",
    "vitest": "^2.1.9"
  },
  "optionalDependencies": {
    "puppeteer": "^25.16.0"
  },
  "overrides": {
    "react-mde": {
      "react": "$react",
      "react-dom": "$react-dom"
    }
  }
}
```

# Partie 2 — Dépendances UI, Avatar, Notifications & Client Supabase (importées par Landing.tsx)

## `src/components/ui/button.tsx` (58 lignes)

```tsx
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-[13.5px] font-medium ring-offset-background transition-all duration-200 ease-editorial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.985] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-foreground text-background shadow-sm hover:bg-primary hover:text-primary-foreground",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-border bg-card hover:bg-secondary/70 hover:border-foreground/25 text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80 hover:text-foreground",
        ghost:
          "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-lg px-3 text-[12.5px]",
        lg: "h-10 rounded-xl px-6 text-[14px]",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
```

## `src/components/ui/dialog.tsx` (118 lignes)

```tsx
// src/components/ui/dialog.tsx
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/60 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-[50%] top-[50%] z-50 grid w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-3rem)] max-w-[min(94vw,480px)] max-h-[85dvh] sm:max-h-[86vh] translate-x-[-50%] translate-y-[-50%] gap-3.5 overflow-y-auto overscroll-contain rounded-[22px] sm:rounded-[24px] border border-border/90 bg-card p-4 sm:p-6 text-foreground shadow-[0_24px_64px_-15px_rgba(0,0,0,0.28)] duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
        className
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close className="absolute right-3 top-3 sm:right-4 sm:top-4 flex h-8 w-8 items-center justify-center rounded-xl border border-border/70 bg-secondary/70 text-muted-foreground transition-all hover:bg-foreground hover:text-background focus:outline-none">
        <X className="h-4 w-4" />
        <span className="sr-only">Fermer</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 text-left pr-8",
      className
    )}
    {...props}
  />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 [&>button]:w-full sm:[&>button]:w-auto",
      className
    )}
    {...props}
  />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "font-serif text-lg sm:text-xl font-normal leading-snug tracking-tight text-foreground",
      className
    )}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-[12.5px] sm:text-[13.5px] text-muted-foreground leading-relaxed", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
```

## `src/components/ui/dropdown-menu.tsx` (199 lignes)

```tsx
import * as React from "react"
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu"
import { Check, ChevronRight, Circle } from "lucide-react"

import { cn } from "@/lib/utils"

const DropdownMenu = DropdownMenuPrimitive.Root

const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger

const DropdownMenuGroup = DropdownMenuPrimitive.Group

const DropdownMenuPortal = DropdownMenuPrimitive.Portal

const DropdownMenuSub = DropdownMenuPrimitive.Sub

const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup

const DropdownMenuSubTrigger = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.SubTrigger>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubTrigger> & {
    inset?: boolean
  }
>(({ className, inset, children, ...props }, ref) => (
  <DropdownMenuPrimitive.SubTrigger
    ref={ref}
    className={cn(
      "flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none focus:bg-accent data-[state=open]:bg-accent",
      inset && "pl-8",
      className
    )}
    {...props}
  >
    {children}
    <ChevronRight className="ml-auto h-4 w-4" />
  </DropdownMenuPrimitive.SubTrigger>
))
DropdownMenuSubTrigger.displayName =
  DropdownMenuPrimitive.SubTrigger.displayName

const DropdownMenuSubContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.SubContent>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubContent>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.SubContent
    ref={ref}
    className={cn(
      "z-50 min-w-[8rem] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
      className
    )}
    {...props}
  />
))
DropdownMenuSubContent.displayName =
  DropdownMenuPrimitive.SubContent.displayName

const DropdownMenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        "z-50 min-w-[8rem] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        className
      )}
      {...props}
    />
  </DropdownMenuPrimitive.Portal>
))
DropdownMenuContent.displayName = DropdownMenuPrimitive.Content.displayName

const DropdownMenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
    inset?: boolean
  }
>(({ className, inset, ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      inset && "pl-8",
      className
    )}
    {...props}
  />
))
DropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName

const DropdownMenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, checked, ...props }, ref) => (
  <DropdownMenuPrimitive.CheckboxItem
    ref={ref}
    className={cn(
      "relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className
    )}
    checked={checked}
    {...props}
  >
    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
      <DropdownMenuPrimitive.ItemIndicator>
        <Check className="h-4 w-4" />
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.CheckboxItem>
))
DropdownMenuCheckboxItem.displayName =
  DropdownMenuPrimitive.CheckboxItem.displayName

const DropdownMenuRadioItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.RadioItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem>
>(({ className, children, ...props }, ref) => (
  <DropdownMenuPrimitive.RadioItem
    ref={ref}
    className={cn(
      "relative flex cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className
    )}
    {...props}
  >
    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
      <DropdownMenuPrimitive.ItemIndicator>
        <Circle className="h-2 w-2 fill-current" />
      </DropdownMenuPrimitive.ItemIndicator>
    </span>
    {children}
  </DropdownMenuPrimitive.RadioItem>
))
DropdownMenuRadioItem.displayName = DropdownMenuPrimitive.RadioItem.displayName

const DropdownMenuLabel = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label> & {
    inset?: boolean
  }
>(({ className, inset, ...props }, ref) => (
  <DropdownMenuPrimitive.Label
    ref={ref}
    className={cn(
      "px-2 py-1.5 text-sm font-semibold",
      inset && "pl-8",
      className
    )}
    {...props}
  />
))
DropdownMenuLabel.displayName = DropdownMenuPrimitive.Label.displayName

const DropdownMenuSeparator = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <DropdownMenuPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-muted", className)}
    {...props}
  />
))
DropdownMenuSeparator.displayName = DropdownMenuPrimitive.Separator.displayName

const DropdownMenuShortcut = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) => {
  return (
    <span
      className={cn("ml-auto text-xs tracking-widest opacity-60", className)}
      {...props}
    />
  )
}
DropdownMenuShortcut.displayName = "DropdownMenuShortcut"

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuGroup,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuRadioGroup,
}
```

## `src/components/ui/popover.tsx` (30 lignes)

```tsx
import * as React from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"

import { cn } from "@/lib/utils"

const Popover = PopoverPrimitive.Root

const PopoverTrigger = PopoverPrimitive.Trigger

const PopoverContent = React.forwardRef<
  React.ElementRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "center", sideOffset = 4, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        className
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
))
PopoverContent.displayName = PopoverPrimitive.Content.displayName

export { Popover, PopoverTrigger, PopoverContent }
```

## `src/components/ui/toast.tsx` (135 lignes)

```tsx
// src/components/ui/toast.tsx
import * as React from "react";
import * as ToastPrimitives from "@radix-ui/react-toast";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const ToastProvider = ToastPrimitives.Provider;

const ToastViewport = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Viewport>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Viewport>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Viewport
    ref={ref}
    className={cn(
      "fixed bottom-5 right-5 z-[100] flex max-h-[85vh] w-[calc(100vw-2rem)] sm:w-[420px] flex-col gap-2.5 outline-none",
      className
    )}
    {...props}
  />
));
ToastViewport.displayName = ToastPrimitives.Viewport.displayName;

const toastVariants = cva(
  "group/toast pointer-events-auto relative flex w-full flex-col overflow-hidden rounded-2xl border p-3.5 shadow-[0_18px_44px_-10px_rgba(18,19,22,0.16),0_2px_10px_-2px_rgba(18,19,22,0.07)] dark:shadow-[0_22px_52px_-12px_rgba(0,0,0,0.72)] backdrop-blur-2xl transition-all duration-300 ease-out data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[swipe=end]:animate-out data-[state=closed]:fade-out-80 data-[state=closed]:slide-out-to-right-full data-[state=open]:slide-in-from-bottom-5",
  {
    variants: {
      variant: {
        default:
          "border-[#121316]/12 dark:border-white/12 bg-white/95 dark:bg-[#16171B]/95 text-foreground hover:border-[#121316]/25 dark:hover:border-white/25",
        destructive:
          "border-rose-500/40 bg-white/95 dark:bg-[#191416]/95 text-foreground hover:border-rose-500/65",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

const Toast = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Root> &
    VariantProps<typeof toastVariants>
>(({ className, variant, ...props }, ref) => {
  return (
    <ToastPrimitives.Root
      ref={ref}
      className={cn(toastVariants({ variant }), className)}
      {...props}
    />
  );
});
Toast.displayName = ToastPrimitives.Root.displayName;

const ToastAction = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Action>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Action>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Action
    ref={ref}
    className={cn(
      "inline-flex h-7 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary/80 px-2.5 text-[11.5px] font-semibold text-foreground transition-colors hover:bg-foreground hover:text-background focus:outline-none disabled:pointer-events-none disabled:opacity-50",
      className
    )}
    {...props}
  />
));
ToastAction.displayName = ToastPrimitives.Action.displayName;

const ToastClose = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Close>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Close>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Close
    ref={ref}
    className={cn(
      "inline-flex h-6 w-6 items-center justify-center rounded-lg text-muted-foreground/75 transition-colors hover:bg-secondary hover:text-foreground focus:outline-none cursor-pointer",
      className
    )}
    toast-close=""
    title="Fermer la notification"
    {...props}
  >
    <X className="h-3.5 w-3.5" />
  </ToastPrimitives.Close>
));
ToastClose.displayName = ToastPrimitives.Close.displayName;

const ToastTitle = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Title>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Title>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Title
    ref={ref}
    className={cn(
      "text-[13px] font-semibold tracking-[-0.01em] text-foreground leading-snug",
      className
    )}
    {...props}
  />
));
ToastTitle.displayName = ToastPrimitives.Title.displayName;

const ToastDescription = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Description>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Description>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Description
    ref={ref}
    className={cn(
      "text-[12px] text-muted-foreground leading-relaxed",
      className
    )}
    {...props}
  />
));
ToastDescription.displayName = ToastPrimitives.Description.displayName;

type ToastProps = React.ComponentPropsWithoutRef<typeof Toast>;
type ToastActionElement = React.ReactElement<typeof ToastAction>;

export {
  type ToastProps,
  type ToastActionElement,
  ToastProvider,
  ToastViewport,
  Toast,
  ToastTitle,
  ToastDescription,
  ToastClose,
  ToastAction,
};
```

## `src/components/ui/toaster.tsx` (526 lignes)

```tsx
// src/components/ui/toaster.tsx
import React, { useState } from "react";
import { createPortal } from "react-dom";
import {
  useToast,
  pauseToastTimeout,
  resumeToastTimeout,
  type ToasterToast,
} from "@/hooks/use-toast";
import { DawJangDragonIcon } from "@/components/landing/HippocampusLogo";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileUp,
  Info,
  Loader2,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { NotificationTone } from "@/lib/notificationHub";

export type SemanticToastKind =
  | "delete"
  | "level"
  | "exam"
  | "upload"
  | "copy"
  | "error"
  | "success"
  | "ai"
  | "loading"
  | "info";

/**
 * Conservé et exporté pour NotificationsDropdown.tsx et la cohérence des couleurs DawJang.
 */
export function resolveToastSemantics(
  titleText: string,
  descText: string,
  variant?: string | null,
  explicitTone?: NotificationTone
): {
  kind: SemanticToastKind;
  badgeLabel: string;
  icon: React.ReactNode;
  iconBoxClass: string;
  barClass: string;
  pillClass: string;
} {
  const combined = `${titleText} ${descText}`.toLowerCase();

  if (explicitTone === "loading") {
    return {
      kind: "loading",
      badgeLabel: "En cours",
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin stroke-[2.2]" />,
      iconBoxClass: "border-primary/30 bg-primary/10 text-primary",
      barClass: "bg-[#C96442]",
      pillClass: "border-primary/25 bg-primary/10 text-primary",
    };
  }

  if (
    variant === "destructive" ||
    explicitTone === "error" ||
    /erreur|impossible|invalide|échec|refusé|manquant|illisible/.test(combined)
  ) {
    return {
      kind: "error",
      badgeLabel: "Alerte",
      icon: <AlertTriangle className="h-3.5 w-3.5 stroke-[2.2]" />,
      iconBoxClass:
        "border-rose-600/30 bg-rose-500/[0.12] text-rose-700 dark:text-rose-400",
      barClass: "bg-rose-600",
      pillClass:
        "border-rose-600/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    };
  }

  if (/supprimé|retiré|vidé|purgé|effacé|réinitialisé/.test(combined)) {
    return {
      kind: "delete",
      badgeLabel: "Suppression",
      icon: <Trash2 className="h-3.5 w-3.5 stroke-[2.1]" />,
      iconBoxClass:
        "border-[#C96442]/35 bg-[#C96442]/[0.12] text-[#C96442] dark:text-orange-400",
      barClass: "bg-[#C96442]",
      pillClass: "border-[#C96442]/25 bg-[#C96442]/10 text-[#C96442]",
    };
  }

  if (
    explicitTone === "xp" ||
    /lv\.|palier|médaille|badge|victoire|arène|duel|xp|carte débloquée/.test(
      combined
    )
  ) {
    return {
      kind: "level",
      badgeLabel: "Progression",
      icon: <Trophy className="h-3.5 w-3.5 stroke-[2.1]" />,
      iconBoxClass:
        "border-amber-600/35 bg-amber-500/[0.12] text-amber-700 dark:text-amber-400",
      barClass: "bg-amber-500",
      pillClass:
        "border-amber-500/30 bg-amber-500/[0.12] text-amber-800 dark:text-amber-300",
    };
  }

  if (
    explicitTone === "ai" ||
    /examen blanc|synthèse|résumé|sonnet|gemini|généré|audit/.test(combined)
  ) {
    return {
      kind: "ai",
      badgeLabel: "Studio IA",
      icon: <Sparkles className="h-3.5 w-3.5 stroke-[2.1]" />,
      iconBoxClass: "border-[#C96442]/35 bg-[#C96442]/[0.12] text-[#C96442]",
      barClass: "bg-[#C96442]",
      pillClass: "border-[#C96442]/25 bg-[#C96442]/10 text-[#C96442]",
    };
  }

  if (/examen|chronomètre|épreuve|copie|qcm/.test(combined)) {
    return {
      kind: "exam",
      badgeLabel: "Épreuve",
      icon: <Timer className="h-3.5 w-3.5 stroke-[2.1]" />,
      iconBoxClass: "border-[#C96442]/35 bg-[#C96442]/[0.12] text-[#C96442]",
      barClass: "bg-[#C96442]",
      pillClass: "border-[#C96442]/25 bg-[#C96442]/10 text-[#C96442]",
    };
  }

  if (/copié|presse-papiers/.test(combined)) {
    return {
      kind: "copy",
      badgeLabel: "Copié",
      icon: <Copy className="h-3.5 w-3.5 stroke-[2.1]" />,
      iconBoxClass: "border-border bg-secondary text-foreground",
      barClass: "bg-[#18181B] dark:bg-stone-300",
      pillClass: "border-border bg-secondary text-foreground",
    };
  }

  if (/import|chargé|upload|bibliothèque|ajouté|indexé/.test(combined)) {
    return {
      kind: "upload",
      badgeLabel: "Bibliothèque",
      icon: <FileUp className="h-3.5 w-3.5 stroke-[2.1]" />,
      iconBoxClass:
        "border-emerald-600/30 bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-400",
      barClass: "bg-emerald-600",
      pillClass:
        "border-emerald-600/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
    };
  }

  if (
    explicitTone === "success" ||
    /enregistré|succès|prêt|créé|validé|activé|mis à jour|restauré|téléchargé|rejoint/.test(
      combined
    )
  ) {
    return {
      kind: "success",
      badgeLabel: "Confirmé",
      icon: <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.2]" />,
      iconBoxClass:
        "border-emerald-600/30 bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-400",
      barClass: "bg-emerald-600",
      pillClass:
        "border-emerald-600/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
    };
  }

  return {
    kind: "info",
    badgeLabel: "Information",
    icon: <Info className="h-3.5 w-3.5 stroke-[2.1]" />,
    iconBoxClass: "border-border bg-secondary text-foreground",
    barClass: "bg-[#18181B] dark:bg-stone-300",
    pillClass: "border-border bg-secondary text-foreground",
  };
}

async function copyTextRobust(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  }
}

function DawJangDesktopToastCard({
  item,
  index,
  isStackHovered,
  onDismiss,
}: {
  item: ToasterToast;
  index: number;
  isStackHovered: boolean;
  onDismiss: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const notif = item.notification;
  const titleStr = notif.title.trim();
  const descStr = (notif.message || "").trim();
  const meta = resolveToastSemantics(
    titleStr,
    descStr,
    item.variant,
    notif.tone
  );
  const durationSec = Math.max(3, (notif.durationMs || 5200) / 1000);

  const isOverflowing =
    descStr.length > 140 ||
    descStr.includes("\n") ||
    (descStr.match(/,/g) || []).length >= 4;

  const copyPayload =
    notif.copyText || `[DawJang] ${titleStr}${descStr ? `\n${descStr}` : ""}`;

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    pauseToastTimeout(item.id);
    const ok = await copyTextRobust(copyPayload);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleToggleExpand = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !expanded;
    setExpanded(next);
    if (next) pauseToastTimeout(item.id);
    else resumeToastTimeout(item.id, 3800);
  };

  const handleActionClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const act = notif.action;
    if (act?.onClick) {
      act.onClick();
      onDismiss(item.id);
      return;
    }
    const targetUrl = act?.to || notif.link;
    if (targetUrl) {
      onDismiss(item.id);
      if (targetUrl.startsWith("http")) {
        window.open(targetUrl, "_blank", "noopener,noreferrer");
      } else {
        window.history.pushState({}, "", targetUrl);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    }
  };

  const isStackedBehind = !isStackHovered && index > 0;
  const hasAction = Boolean(notif.action || item.action);

  return (
    <div
      role={meta.kind === "error" ? "alert" : "status"}
      onMouseEnter={() => pauseToastTimeout(item.id)}
      onMouseLeave={() => {
        if (!expanded && notif.tone !== "loading") {
          resumeToastTimeout(item.id, 3000);
        }
      }}
      style={{
        transform: isStackedBehind
          ? `translateY(-${index * 4}px) scale(${1 - index * 0.025})`
          : "translateY(0) scale(1)",
        opacity: isStackedBehind ? Math.max(0.74, 1 - index * 0.14) : 1,
        zIndex: 50 - index,
      }}
      className={cn(
        "group/toast pointer-events-auto relative w-full overflow-hidden rounded-[6px] border transition-all duration-200 ease-out",
        "bg-[#FFFFFF] dark:bg-[#1A1917] text-[#18181B] dark:text-[#F5F2EC]",
        meta.kind === "error"
          ? "border-rose-600/40 dark:border-rose-500/45"
          : "border-[#18181B]/[0.18] dark:border-white/[0.14]",
        "shadow-[0_20px_44px_-12px_rgba(18,17,15,0.24),0_6px_16px_-4px_rgba(18,17,15,0.12)] dark:shadow-[0_24px_50px_-12px_rgba(0,0,0,0.82),0_6px_16px_-4px_rgba(0,0,0,0.55)]",
        "animate-in fade-in slide-in-from-right-4 duration-200"
      )}
    >
      {/* UNIQUE TRAIT FIN (1.5px) EN HAUT : joue le rôle de minuteur (droite -> gauche) */}
      <div className="h-[1.5px] w-full bg-[#18181B]/[0.06] dark:bg-white/[0.06] overflow-hidden">
        <div
          style={
            notif.tone !== "loading"
              ? { animationDuration: `${durationSec}s` }
              : undefined
          }
          className={cn(
            "h-full w-full",
            meta.barClass,
            notif.tone === "loading"
              ? "animate-pulse opacity-85"
              : "dawjang-toast-progress",
            (expanded || isStackHovered) && "[animation-play-state:paused]"
          )}
        />
      </div>

      {/* 1. BANDEAU D'EN-TÊTE ÉPURÉ : Logo + DawJang uniquement | Icônes à opacité adoucie */}
      <div className="flex items-center justify-between gap-2 border-b border-[#18181B]/[0.08] dark:border-white/[0.08] bg-[#F4F0E9] dark:bg-[#23211E] px-3.5 py-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-[#18181B] text-[#FAF8F5] dark:bg-[#FAF8F5] dark:text-[#18181B] p-[1.5px]">
            <DawJangDragonIcon className="h-3 w-3" />
          </span>
          <span className="text-[12px] font-semibold tracking-[-0.015em] text-[#18181B] dark:text-[#F5F2EC] leading-none">
            DawJang
          </span>
        </div>

        {/* Bloc Copier / Déplier / Fermer : opacité diminuée au repos, pleine au survol */}
        <div
          className={cn(
            "flex items-center gap-0.5 shrink-0 transition-opacity duration-200",
            copied || expanded
              ? "opacity-100"
              : "opacity-50 group-hover/toast:opacity-75 hover:!opacity-100"
          )}
        >
          <button
            type="button"
            onClick={handleCopy}
            title="Copier le contenu de la notification"
            className={cn(
              "inline-flex h-6 items-center gap-1 rounded-[4px] px-1.5 font-mono text-[10px] font-medium transition-colors cursor-pointer",
              copied
                ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300"
                : "text-[#44403C] dark:text-stone-300 hover:bg-[#18181B]/[0.08] dark:hover:bg-white/10 hover:text-[#18181B] dark:hover:text-white"
            )}
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 stroke-[2.5]" />
                <span>Copié</span>
              </>
            ) : (
              <Copy className="h-3.5 w-3.5 stroke-[1.9]" />
            )}
          </button>

          {isOverflowing && (
            <button
              type="button"
              onClick={handleToggleExpand}
              title={expanded ? "Réduire" : "Afficher tout le message"}
              className={cn(
                "inline-flex h-6 w-6 items-center justify-center rounded-[4px] transition-colors cursor-pointer",
                expanded
                  ? "bg-[#C96442]/15 text-[#C96442]"
                  : "text-[#44403C] dark:text-stone-300 hover:bg-[#18181B]/[0.08] dark:hover:bg-white/10 hover:text-[#18181B] dark:hover:text-white"
              )}
            >
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            aria-label="Fermer la notification"
            title="Fermer"
            className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[#44403C] dark:text-stone-300 hover:bg-[#18181B]/[0.08] dark:hover:bg-white/10 hover:text-[#18181B] dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5 stroke-[1.9]" />
          </button>
        </div>
      </div>

      {/* 2. CORPS PLEINE LARGEUR (sans second logo) : hiérarchie nette + ergonomie maximale */}
      <div className="px-4 py-3.5 space-y-2">
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-3">
            <h4 className="text-[13.5px] font-semibold tracking-[-0.015em] text-[#18181B] dark:text-[#FAF8F5] leading-snug break-words">
              {titleStr}
            </h4>
            {!hasAction && notif.createdAt && (
              <span className="font-mono text-[10px] tabular-nums text-[#78716C]/80 dark:text-stone-400/75 shrink-0 pt-0.5">
                {notif.createdAt}
              </span>
            )}
          </div>

          {descStr && (
            <div className="space-y-1.5">
              {!expanded ? (
                <p
                  onClick={isOverflowing ? handleToggleExpand : undefined}
                  className={cn(
                    "text-[12.5px] text-[#57534E] dark:text-stone-300 leading-[1.48] line-clamp-3 break-words",
                    isOverflowing &&
                      "cursor-pointer hover:text-[#18181B] dark:hover:text-white transition-colors"
                  )}
                >
                  {descStr}
                </p>
              ) : (
                <div className="rounded-[4px] border border-[#18181B]/[0.12] dark:border-white/[0.12] bg-[#FAF8F5] dark:bg-[#121110] p-2.5 max-h-48 overflow-y-auto text-[11.5px] font-mono leading-relaxed text-[#18181B] dark:text-stone-200 whitespace-pre-wrap break-words select-all">
                  {descStr}
                </div>
              )}

              {isOverflowing && !expanded && (
                <button
                  type="button"
                  onClick={handleToggleExpand}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C96442] hover:underline cursor-pointer"
                >
                  <span>Afficher la suite</span>
                  <ChevronDown className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Ligne d'action ergonomique + horodatage aligné à droite (sans mention "via ...") */}
        {hasAction && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {notif.action && (
                <button
                  type="button"
                  onClick={handleActionClick}
                  className="group/cta inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[#18181B] dark:bg-[#FAF8F5] text-[#FAF8F5] dark:text-[#18181B] hover:bg-[#C96442] dark:hover:bg-[#C96442] dark:hover:text-white px-3 text-[12px] font-medium tracking-[-0.01em] shadow-[0_1px_2px_rgba(0,0,0,0.1)] transition-all duration-150 active:scale-[0.98] cursor-pointer"
                >
                  <span>{notif.action.label}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover/cta:translate-x-[1.5px] group-hover/cta:-translate-y-[1.5px]" />
                </button>
              )}
              {item.action}
            </div>

            {notif.createdAt && (
              <span className="font-mono text-[10.5px] tabular-nums text-[#78716C]/80 dark:text-stone-400/75 shrink-0">
                {notif.createdAt}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function Toaster() {
  const { toasts, dismiss } = useToast();
  const [isStackHovered, setIsStackHovered] = useState(false);

  if (toasts.length === 0 || typeof document === "undefined") return null;

  return createPortal(
    <>
      <style>{`
        @keyframes dawjangToastShrink {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
        .dawjang-toast-progress {
          transform-origin: left center;
          animation-name: dawjangToastShrink;
          animation-timing-function: linear;
          animation-fill-mode: forwards;
        }
      `}</style>

      <div
        aria-live="polite"
        onMouseEnter={() => setIsStackHovered(true)}
        onMouseLeave={() => setIsStackHovered(false)}
        className="pointer-events-none fixed bottom-5 right-5 z-[110] flex w-[calc(100vw-2rem)] sm:w-[384px] flex-col-reverse gap-2.5"
      >
        {toasts.map((t, index) => (
          <DawJangDesktopToastCard
            key={t.id}
            item={t}
            index={index}
            isStackHovered={isStackHovered}
            onDismiss={dismiss}
          />
        ))}
      </div>
    </>,
    document.body
  );
}
```

## `src/components/UserAvatar.tsx` (739 lignes)

```tsx
// src/components/UserAvatar.tsx
import React, { useEffect, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  LogOut,
  LogIn,
  CreditCard,
  Sparkles,
  Trophy,
  Award,
  Home,
  LayoutDashboard,
  Gem,
  Compass,
  User,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getSavedStudentProfile, type StudentProfileSN } from "@/lib/studentProfile";
import { NotificationsDropdown } from "@/components/NotificationsDropdown";
import {
  getStoredUserStats,
  USER_GAMIFICATION_KEY,
  UserStatsState,
  useGamification,
} from "@/hooks/useGamification";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export { getStoredUserStats, USER_GAMIFICATION_KEY };
export type { UserStatsState };

export type PlanBadgeTier = "STD" | "PRO" | "MAJOR";

export interface PlanBadgeInfo {
  label: string;
  tier: PlanBadgeTier;
  colorClass: string;
}

const PUBLIC_LANDING_PATHS = [
  "/",
  "/tarifs",
  "/confidentialite",
  "/conditions",
];

const AUTH_STATUS_STORAGE_KEY = "dawjang_is_authenticated";

/**
 * Sceau Impérial Ciselé sur mesure pour le Plan Napoléon
 */
function NapoleonImperialSealSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 1.5 L14.3 7.4 L20.2 3.8 L16.6 9.7 L22.5 12 L16.6 14.3 L20.2 20.2 L14.3 16.6 L12 22.5 L9.7 16.6 L3.8 20.2 L7.4 14.3 L1.5 12 L7.4 9.7 L3.8 3.8 L9.7 7.4 Z"
        fill="currentColor"
      />
      <circle cx="12" cy="12" r="3.4" fill="#141312" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    </svg>
  );
}

/**
 * Emblème par Icône pure représentant le Plan choisi :
 * - STD   (Plan Initié)   : Boussole d'Argent
 * - PRO   (Plan Taoïste)  : Diamant Terracotta
 * - MAJOR (Plan Napoléon) : Sceau Étoile Impériale d'Or & Obsidienne
 */
export function PlanTierIconBadge({
  tier,
  size = "sm",
  className,
}: {
  tier: PlanBadgeTier;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const boxSize =
    size === "xs"
      ? "h-4 w-4"
      : size === "md"
      ? "h-7 w-7"
      : size === "lg"
      ? "h-9 w-9"
      : "h-5 w-5";

  const iconSize =
    size === "xs"
      ? "h-2.5 w-2.5"
      : size === "md"
      ? "h-4 w-4"
      : size === "lg"
      ? "h-5 w-5"
      : "h-3 w-3";

  if (tier === "MAJOR") {
    return (
      <span
        title="Plan Napoléon (Sceau Impérial)"
        className={cn(
          "inline-flex items-center justify-center rounded-full border border-amber-300/60 bg-gradient-to-br from-[#1B1917] via-[#2A241E] to-[#C96442] text-amber-300 shadow-sm",
          boxSize,
          className
        )}
      >
        <NapoleonImperialSealSvg className={iconSize} />
      </span>
    );
  }

  if (tier === "PRO") {
    return (
      <span
        title="Plan Taoïste (Diamant)"
        className={cn(
          "inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm",
          boxSize,
          className
        )}
      >
        <Gem className={cn(iconSize, "stroke-[2.3]")} />
      </span>
    );
  }

  return (
    <span
      title="Plan Initié (Boussole)"
      className={cn(
        "inline-flex items-center justify-center rounded-full border border-border bg-secondary text-foreground shadow-2xs",
        boxSize,
        className
      )}
    >
      <Compass className={cn(iconSize, "stroke-[2.1]")} />
    </span>
  );
}

const STD_BADGE: PlanBadgeInfo = {
  label: "STD",
  tier: "STD",
  colorClass: "bg-secondary text-foreground border border-border",
};

const PRO_BADGE: PlanBadgeInfo = {
  label: "PRO",
  tier: "PRO",
  colorClass: "bg-primary text-primary-foreground",
};

const MAJOR_BADGE: PlanBadgeInfo = {
  label: "MAJOR",
  tier: "MAJOR",
  colorClass: "bg-gradient-to-r from-amber-500 to-[#C96442] text-white",
};

function isPlanExpired(expiresAt?: string | null): boolean {
  if (!expiresAt || typeof expiresAt !== "string" || expiresAt.trim() === "") {
    return false;
  }
  const ms = new Date(expiresAt).getTime();
  return !Number.isNaN(ms) && ms <= Date.now();
}

function tierToPlanName(tier: PlanBadgeTier): string {
  if (tier === "MAJOR") return "Plan Napoléon";
  if (tier === "PRO") return "Plan Taoïste";
  return "Plan Initié";
}

function parsePlanTier(rawValue?: string | null): PlanBadgeTier {
  const raw = String(rawValue ?? "").trim().toUpperCase();
  if (
    !raw ||
    raw === "GRATUIT" ||
    raw === "FREE" ||
    raw === "FREEMIUM" ||
    raw === "STD" ||
    raw === "STANDARD" ||
    raw === "INITIE" ||
    raw === "INITIÉ"
  ) {
    return "STD";
  }

  if (
    raw === "MAJOR" ||
    raw === "PROF" ||
    raw.includes("MAJOR") ||
    raw.includes("NAPOLEON") ||
    raw.includes("NAPOLÉON")
  ) {
    return "MAJOR";
  }

  if (
    raw === "PRO" ||
    raw === "PREMIUM" ||
    raw.includes("TAOISTE") ||
    raw.includes("TAOÏSTE")
  ) {
    return "PRO";
  }

  return "STD";
}

export function resolveUserPlanBadge(
  stats?: UserStatsState | null,
  dbPlan?: string | null,
  dbPlanExpiresAt?: string | null
): PlanBadgeInfo {
  // Priorité absolue à l'expiration serveur (profiles.plan_expires_at)
  if (isPlanExpired(dbPlanExpiresAt)) {
    return STD_BADGE;
  }

  // Si la valeur Supabase `profiles.plan` est fournie (même `null`), elle fait toujours foi
  // (aucune clé localStorage ne peut jamais surcharger le plan serveur)
  if (dbPlan !== undefined) {
    const tier = parsePlanTier(dbPlan);
    if (tier === "MAJOR") return MAJOR_BADGE;
    if (tier === "PRO") return PRO_BADGE;
    return STD_BADGE;
  }

  // Fallback uniquement sur l'objet stats synchronisé depuis Supabase (JAMAIS PRO par défaut)
  if (!stats || stats.isPremium !== true) {
    return STD_BADGE;
  }

  const tier = parsePlanTier(stats.planTier);
  if (tier === "MAJOR") return MAJOR_BADGE;
  if (tier === "PRO") return PRO_BADGE;
  return STD_BADGE;
}

export function getActivePlanBadge(
  dbPlan?: string | null,
  dbPlanExpiresAt?: string | null
): {
  tier: PlanBadgeTier;
  planName: string;
} {
  if (dbPlan !== undefined) {
    const badge = resolveUserPlanBadge(null, dbPlan, dbPlanExpiresAt);
    return { tier: badge.tier, planName: tierToPlanName(badge.tier) };
  }

  const stats = getStoredUserStats();
  const badge = resolveUserPlanBadge(stats);
  return { tier: badge.tier, planName: tierToPlanName(badge.tier) };
}

function resetLocalSubscriptionSnapshot() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("dawjang_active_plan_tier");
    const current = getStoredUserStats();
    const cleaned: UserStatsState = {
      ...current,
      planTier: "STD",
      isPremium: false,
      credits: 0,
      daysRemaining: 0,
    };
    localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(cleaned));
    window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));
  } catch {
    // Ignore storage error
  }
}

export async function syncUserProfileWithBackend(): Promise<{
  profile: StudentProfileSN;
  stats: UserStatsState;
  planBadge: PlanBadgeInfo;
} | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: dbProfile } = await supabase
      .from("profiles")
      .select(
        "id, name, first_name, university, year_of_study, avatar_url, credits, plan, plan_expires_at"
      )
      .eq("id", user.id)
      .maybeSingle();

    const saved = getSavedStudentProfile();
    const meta = user.user_metadata || {};
    const resolvedName =
      dbProfile?.first_name ||
      dbProfile?.name ||
      meta.name ||
      meta.full_name ||
      user.email?.split("@")[0] ||
      saved.fullName;

    const currentStats = getStoredUserStats();
    const badge = resolveUserPlanBadge(
      null,
      dbProfile?.plan ?? "gratuit",
      dbProfile?.plan_expires_at ?? null
    );

    const serverCredits = Math.max(0, Number(dbProfile?.credits ?? 0) || 0);
    let serverDaysRemaining = 0;
    if (badge.tier !== "STD" && dbProfile?.plan_expires_at) {
      const diffMs = new Date(dbProfile.plan_expires_at).getTime() - Date.now();
      serverDaysRemaining = diffMs > 0 ? Math.ceil(diffMs / 86_400_000) : 0;
    }

    const resolvedStudyLevel =
      dbProfile?.year_of_study || meta.study_level || saved.studyLevel;

    const resolvedUniversity =
      dbProfile?.university || meta.university || saved.university;

    const resolvedAvatar =
      dbProfile?.avatar_url ||
      saved.avatarUrl ||
      localStorage.getItem("hippocampus_user_avatar_url") ||
      undefined;

    const updatedProfile: StudentProfileSN = {
      ...saved,
      fullName: resolvedName,
      email: user.email || saved.email,
      phone: meta.phone || saved.phone,
      studyLevel: resolvedStudyLevel,
      university: resolvedUniversity,
      credits: serverCredits,
      avatarUrl: resolvedAvatar,
    };

    localStorage.removeItem("dawjang_active_plan_tier");
    localStorage.setItem(
      "hippocampus_user_profile_sn_v1",
      JSON.stringify(updatedProfile)
    );
    localStorage.setItem(
      "hippocampus_student_profile_sn",
      JSON.stringify(updatedProfile)
    );

    if (resolvedAvatar) {
      localStorage.setItem("hippocampus_user_avatar_url", resolvedAvatar);
    }

    const updatedStats: UserStatsState = {
      ...currentStats,
      planTier: badge.tier,
      isPremium: badge.tier !== "STD",
      credits: serverCredits,
      daysRemaining: serverDaysRemaining,
    };
    localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(updatedStats));

    window.dispatchEvent(new CustomEvent("hippocampus-profile-updated"));
    window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));

    return { profile: updatedProfile, stats: updatedStats, planBadge: badge };
  } catch (err) {
    console.error("Erreur syncUserProfileWithBackend:", err);
    return null;
  }
}

export interface UserAvatarProps {
  collapsed?: boolean;
  inHeader?: boolean;
  extraActions?: React.ReactNode;
}

export function UserAvatar({
  collapsed = false,
  inHeader = false,
  extraActions,
}: UserAvatarProps = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { stats, progress } = useGamification();

  const [profile, setProfile] = useState<StudentProfileSN>(getSavedStudentProfile);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => {
    const saved = getSavedStudentProfile();
    return (
      saved.avatarUrl ||
      localStorage.getItem("hippocampus_user_avatar_url") ||
      null
    );
  });
  const [planBadge, setPlanBadge] = useState(getActivePlanBadge);
  const [justGainedXp, setJustGainedXp] = useState(false);

  // État d'authentification basé uniquement sur la session Supabase réelle
  const [isLoggedOut, setIsLoggedOut] = useState<boolean>(() => {
    return localStorage.getItem(AUTH_STATUS_STORAGE_KEY) !== "true";
  });

  const isPublicLandingPage = PUBLIC_LANDING_PATHS.includes(location.pathname);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (session) {
        localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "true");
        setIsLoggedOut(false);
        void syncUserProfileWithBackend().then((synced) => {
          if (active && synced) {
            setPlanBadge({
              tier: synced.planBadge.tier,
              planName: tierToPlanName(synced.planBadge.tier),
            });
          }
        });
      } else {
        localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "false");
        setIsLoggedOut(true);
        resetLocalSubscriptionSnapshot();
        setPlanBadge({ tier: "STD", planName: "Plan Initié" });
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      if (event === "SIGNED_OUT" || !session) {
        localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "false");
        setIsLoggedOut(true);
        resetLocalSubscriptionSnapshot();
        setPlanBadge({ tier: "STD", planName: "Plan Initié" });
        return;
      }

      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "true");
        setIsLoggedOut(false);
        void syncUserProfileWithBackend().then((synced) => {
          if (active && synced) {
            setPlanBadge({
              tier: synced.planBadge.tier,
              planName: tierToPlanName(synced.planBadge.tier),
            });
          }
        });
      }
    });

    const syncAll = () => {
      const nextProfile = getSavedStudentProfile();
      setProfile(nextProfile);
      setAvatarUrl(
        nextProfile.avatarUrl ||
          localStorage.getItem("hippocampus_user_avatar_url") ||
          null
      );
      setPlanBadge(getActivePlanBadge());
      setIsLoggedOut(
        localStorage.getItem(AUTH_STATUS_STORAGE_KEY) !== "true"
      );
    };

    const pulseXp = () => {
      setJustGainedXp(true);
      setPlanBadge(getActivePlanBadge());
      setTimeout(() => setJustGainedXp(false), 1200);
    };

    window.addEventListener("hippocampus-profile-updated", syncAll);
    window.addEventListener("hippocampus-stats-updated", syncAll);
    window.addEventListener("dawjang-auth-changed", syncAll);
    window.addEventListener("dawjang-xp-earned", pulseXp);

    return () => {
      active = false;
      subscription.unsubscribe();
      window.removeEventListener("hippocampus-profile-updated", syncAll);
      window.removeEventListener("hippocampus-stats-updated", syncAll);
      window.removeEventListener("dawjang-auth-changed", syncAll);
      window.removeEventListener("dawjang-xp-earned", pulseXp);
    };
  }, []);

  /**
   * DÉCONNEXION INTELLIGENTE SELON LA PAGE ACTIVE :
   * - Si on est sur la Landing Page ("/") ou une page publique ("/tarifs", "/confidentialite", "/conditions") :
   *   on déconnecte la session mais ON RESTE SUR PLACE sans rediriger vers "/auth".
   * - Si on est dans le Dashboard ou l'une de ses pages internes :
   *   on déconnecte et ON REDIRIGE VERS "/auth".
   */
  const handleSignOut = async () => {
    localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "false");
    setIsLoggedOut(true);
    resetLocalSubscriptionSnapshot();
    setPlanBadge({ tier: "STD", planName: "Plan Initié" });
    window.dispatchEvent(new CustomEvent("dawjang-auth-changed"));

    try {
      await supabase.auth.signOut();
    } catch {
      // Poursuit proprement même hors-ligne
    }

    if (isPublicLandingPage) {
      toast({
        title: "Session déconnectée",
        description: "Vous êtes déconnecté et restez sur cette page.",
      });
      return;
    }

    navigate("/auth", { replace: true });
  };

  // Si l'utilisateur vient de se déconnecter sur la Landing Page, affiche un bouton "Se connecter" sobre
  if (isLoggedOut && isPublicLandingPage) {
    return (
      <Link
        to="/auth"
        className="inline-flex items-center gap-2 rounded-2xl border border-border/90 bg-card/90 hover:border-primary/50 hover:text-primary px-3.5 py-2 text-[12.5px] font-semibold text-foreground shadow-2xs transition-all"
      >
        <LogIn className="h-3.5 w-3.5 text-primary" />
        <span>Se connecter</span>
      </Link>
    );
  }

  const initials =
    profile.fullName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase() || "DJ";

  const isOnLanding = location.pathname === "/";

  return (
    <div
      className={cn(
        "flex items-center",
        collapsed && !inHeader
          ? "flex-col-reverse gap-1.5 w-full justify-center"
          : "justify-between w-full min-w-0 gap-1"
      )}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            title={`${profile.fullName} • LV.${stats.level} (${planBadge.planName})`}
            className={cn(
              "group relative flex items-center rounded-xl text-left transition-all duration-200 focus:outline-none",
              collapsed && !inHeader
                ? "h-9 w-9 justify-center mx-auto"
                : inHeader
                ? "gap-2.5 rounded-2xl border border-border/80 bg-card/90 hover:border-foreground/30 px-2.5 py-1.5 shadow-2xs"
                : "gap-1.5 p-0.5"
            )}
          >
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background font-semibold text-[12px] shadow-xs transition-transform duration-200 group-hover:scale-[1.03]">
              {profile.avatarUrl || avatarUrl ? (
                <img
                  src={(profile.avatarUrl || avatarUrl) as string}
                  alt={profile.fullName}
                  className="h-9 w-9 rounded-xl object-cover border border-border"
                />
              ) : (
                initials
              )}

              <span
                className={cn(
                  "absolute -top-1.5 -right-2 z-10 inline-flex items-center px-1.5 py-[1px] rounded-full border font-mono text-[8.5px] font-bold shadow-2xs transition-all duration-300",
                  justGainedXp
                    ? "bg-primary border-primary text-primary-foreground scale-110"
                    : "bg-secondary border-border text-foreground"
                )}
              >
                LV.{stats.level}
              </span>

              <PlanTierIconBadge
                tier={planBadge.tier}
                size="xs"
                className="absolute -bottom-1 -right-1.5 z-10 ring-2 ring-background"
              />
            </div>

            {(!collapsed || inHeader) && (
              <div
                className={cn(
                  "flex flex-col justify-center min-w-0 py-0.5",
                  inHeader ? "hidden sm:flex max-w-[85px]" : "max-w-[74px]"
                )}
              >
                <span className="text-[12px] font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                  {profile.fullName}
                </span>
                <span className="text-[10px] text-muted-foreground truncate">
                  {profile.studyLevel} •{" "}
                  <strong className="font-mono text-primary">
                    {stats.xp}
                  </strong>
                </span>
              </div>
            )}
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          side={collapsed && !inHeader ? "right" : "bottom"}
          align={inHeader ? "end" : "start"}
          sideOffset={10}
          className="w-68 rounded-2xl p-2 shadow-2xl border-border/90 bg-card/95 backdrop-blur-xl z-[80]"
        >
          <div className="rounded-xl bg-secondary/50 border border-border/70 p-3 mb-1.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-foreground truncate">
                  {profile.fullName}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {profile.studyLevel} • {planBadge.planName}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <PlanTierIconBadge tier={planBadge.tier} size="sm" />
                <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-primary/15 text-primary">
                  LV.{stats.level}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">{stats.rankTitle}</span>
                <span className="text-foreground font-medium tabular-nums">
                  {stats.xp} / {stats.nextLevelXp} XP
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-background overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>

          <DropdownMenuItem
            onClick={() => navigate("/")}
            className={cn(
              "cursor-pointer rounded-lg text-[13px] py-2 gap-2.5 font-medium",
              isOnLanding && "bg-primary/10 text-primary font-semibold"
            )}
          >
            <Home className="h-4 w-4 text-primary" />
            <span>Page d'accueil</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => navigate("/dashboard")}
            className={cn(
              "cursor-pointer rounded-lg text-[13px] py-2 gap-2.5 font-medium",
              location.pathname === "/dashboard" &&
                "bg-primary/10 text-primary font-semibold"
            )}
          >
            <LayoutDashboard className="h-4 w-4 text-primary" />
            <span>Tableau de bord (Studio)</span>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => navigate("/subscription")}
            className="cursor-pointer rounded-lg text-[13px] py-2 gap-2.5"
          >
            <CreditCard className="h-4 w-4 text-primary" />
            <span>Ma Souscription & Crédits ({stats.daysRemaining}j)</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => navigate("/settings")}
            className="cursor-pointer rounded-lg text-[13px] py-2 gap-2.5"
          >
            <Award className="h-4 w-4 text-primary" />
            <span>Paramètres & Carte Membre</span>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={handleSignOut}
            className="cursor-pointer rounded-lg text-[13px] py-2 gap-2.5 text-destructive focus:text-destructive"
          >
            <LogOut className="h-4 w-4" />
            <span>Se déconnecter</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="flex items-center gap-1 shrink-0 ml-auto">
        <NotificationsDropdown collapsed={collapsed} inHeader={inHeader} />
        {extraActions}
      </div>
    </div>
  );
}

export default UserAvatar;
```

## `src/components/NotificationsDropdown.tsx` (365 lignes)

```tsx
// src/components/NotificationsDropdown.tsx
import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useNotifications, type AppNotification } from "@/hooks/useNotifications";
import { formatRelativeNotificationTime } from "@/lib/notificationHub";
import { resolveToastSemantics } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";

type FilterTab = "all" | "unread" | "study_ai" | "system";

interface NotificationsDropdownProps {
  collapsed?: boolean;
  inHeader?: boolean;
}

export function NotificationsDropdown({
  collapsed = false,
  inHeader = false,
}: NotificationsDropdownProps = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    markAsRead,
    deleteNotification,
    markAllAsRead,
    clearNotifications,
  } = useNotifications();

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (activeTab === "unread") return !n.read;
      if (activeTab === "study_ai") return n.category === "ai" || n.category === "study" || n.category === "gamification";
      if (activeTab === "system") return n.category === "system" || n.category === "alert";
      return true;
    });
  }, [notifications, activeTab]);

  const resolveDestination = (n: AppNotification): string | null => {
    if (n.link) return n.link;
    const text = `${n.title} ${n.message}`.toLowerCase();
    if (/examen blanc/.test(text)) return "/examen-blanc";
    if (/synthèse|résumé/.test(text)) return "/summaries";
    if (/flashcard|révision/.test(text)) return "/flashcards";
    if (/qcm|quiz/.test(text)) return "/qcm";
    if (/cours|bibliothèque/.test(text)) return "/library";
    if (/lv\.|palier|médaille|badge/.test(text)) return "/settings";
    return null;
  };

  const handleOpenNotification = (n: AppNotification) => {
    markAsRead(n.id);
    const dest = resolveDestination(n);
    if (dest) {
      setIsOpen(false);
      if (dest.startsWith("http")) window.open(dest, "_blank", "noopener,noreferrer");
      else navigate(dest);
    }
  };

  const handleCopy = async (e: React.MouseEvent, n: AppNotification, badgeLabel: string) => {
    e.stopPropagation();
    markAsRead(n.id);
    const payload = n.copyText || `[${badgeLabel}] ${n.title}${n.message ? `\n${n.message}` : ""}`;
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = payload;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedId(n.id);
    setTimeout(() => setCopiedId((curr) => (curr === n.id ? null : curr)), 1800);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Boîte d'activité DawJang"
          title="Notifications DawJang"
          className={cn(
            "group/bell relative flex items-center justify-center rounded-xl text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white transition-all duration-200 shrink-0 outline-none cursor-pointer",
            collapsed && !inHeader
              ? "h-8 w-8 border border-border/70 bg-card/70 hover:bg-card"
              : inHeader
              ? "h-9 w-9 rounded-xl border border-border/80 bg-card/90 hover:border-foreground/30"
              : "h-7 w-7 rounded-lg hover:bg-[#D5C9B3] dark:hover:bg-stone-800"
          )}
        >
          <Bell className="h-3.5 w-3.5 transition-transform duration-200 group-hover/bell:scale-110" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 font-mono text-[9px] font-bold text-primary-foreground shadow-2xs ring-2 ring-background">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        side={collapsed && !inHeader ? "right" : "bottom"}
        align={inHeader ? "end" : "start"}
        sideOffset={10}
        className="w-[min(94vw,410px)] rounded-2xl border border-[#18181B]/12 dark:border-white/12 bg-[#FFFFFF]/98 dark:bg-[#141416]/98 backdrop-blur-2xl p-0 shadow-[0_24px_60px_-14px_rgba(15,15,18,0.28)] overflow-hidden z-[90]"
      >
        {/* En-tête éditorial */}
        <div className="border-b border-border/75 bg-[#FAF8F5]/80 dark:bg-white/[0.02] px-4 pt-3.5 pb-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="rounded-md border border-primary/25 bg-primary/10 px-1.5 py-[1px] font-mono text-[10px] font-bold text-primary">
                  {unreadCount}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
                >
                  <Check className="h-3 w-3" />
                  <span>Tout lire</span>
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={clearNotifications}
                  title="Vider l'historique"
                  className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-secondary rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Onglets de filtrage compacts */}
          <div className="flex items-center gap-1">
            {[
              { id: "all" as const, label: "Tout" },
              { id: "unread" as const, label: `Non lues${unreadCount > 0 ? ` (${unreadCount})` : ""}` },
              { id: "study_ai" as const, label: "IA & Étude" },
              { id: "system" as const, label: "Système" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  activeTab === tab.id
                    ? "bg-foreground text-background shadow-2xs"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Liste des notifications */}
        <div className="max-h-[390px] overflow-y-auto divide-y divide-border/60 scrollbar-none">
          {filtered.length === 0 ? (
            <div className="py-11 px-6 text-center space-y-1.5">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-secondary/50 text-muted-foreground">
                <Bell className="h-4 w-4" />
              </div>
              <p className="text-[13px] font-medium text-foreground">
                {activeTab === "unread" ? "Tout est à jour" : "Aucune notification"}
              </p>
              <p className="text-[11.5px] text-muted-foreground">
                Vos générations IA, rappels de flashcards et paliers LV. s'afficheront ici.
              </p>
            </div>
          ) : (
            filtered.map((n) => {
              const meta = resolveToastSemantics(n.title, n.message, n.tone === "error" ? "destructive" : "default", n.tone);
              const isExpanded = Boolean(expandedIds[n.id]);
              const isCopied = copiedId === n.id;
              const dest = resolveDestination(n);
              const isLong =
                n.message.length > 90 ||
                n.message.includes("\n") ||
                (n.message.match(/,/g) || []).length >= 3;

              return (
                <div
                  key={n.id}
                  onClick={() => handleOpenNotification(n)}
                  className={cn(
                    "group/row relative flex items-start gap-3 p-3.5 transition-colors hover:bg-secondary/45 cursor-pointer",
                    !n.read && "bg-primary/[0.035]"
                  )}
                >
                  <div
                    className={cn(
                      "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border",
                      meta.iconBoxClass
                    )}
                  >
                    {meta.icon}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                        {!n.read && (
                          <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                        )}
                        <span className="text-[12.5px] font-semibold text-foreground truncate max-w-[175px]">
                          {n.title}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md border px-1.5 py-[0.5px] font-mono text-[8.5px] font-semibold uppercase tracking-wider shrink-0",
                            meta.pillClass
                          )}
                        >
                          {meta.badgeLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleCopy(e, n, meta.badgeLabel)}
                          title="Copier cette notification"
                          className={cn(
                            "inline-flex h-5 items-center gap-1 rounded-md border px-1.5 font-mono text-[9.5px] font-medium transition-colors cursor-pointer",
                            isCopied
                              ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                              : "border-border/70 bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-2.5 w-2.5" />
                              <span>Copié</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-2.5 w-2.5" />
                              <span>Copier</span>
                            </>
                          )}
                        </button>

                        {isLong && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAsRead(n.id);
                              setExpandedIds((prev) => ({ ...prev, [n.id]: !prev[n.id] }));
                            }}
                            className="inline-flex h-5 items-center gap-0.5 rounded-md border border-border/70 bg-background px-1.5 font-mono text-[9.5px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                          >
                            {isExpanded ? <ChevronUp className="h-2.5 w-2.5" /> : <ChevronDown className="h-2.5 w-2.5" />}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteNotification(n.id);
                          }}
                          title="Supprimer"
                          className="opacity-0 group-hover/row:opacity-100 p-0.5 text-muted-foreground/70 hover:text-destructive rounded transition-all cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {n.message && (
                      !isExpanded ? (
                        <p className="text-[11.5px] text-muted-foreground leading-snug line-clamp-2 break-words">
                          {n.message}
                        </p>
                      ) : (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="rounded-lg border border-border/80 bg-[#FAF8F5] dark:bg-white/[0.04] p-2 max-h-40 overflow-y-auto text-[11px] font-mono leading-relaxed text-foreground whitespace-pre-wrap break-words select-all"
                        >
                          {n.message}
                        </div>
                      )
                    )}

                    <div className="flex items-center justify-between pt-0.5">
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {formatRelativeNotificationTime(n.timestamp, n.createdAt)}
                      </span>
                      {dest && (
                        <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-primary opacity-80 group-hover/row:opacity-100">
                          <span>{n.actionLabel || "Ouvrir"}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pied de panneau : accès rapide aux réglages */}
        <div className="flex items-center justify-between border-t border-border/75 bg-[#FAF8F5]/70 dark:bg-white/[0.02] px-4 py-2">
          <span className="font-mono text-[10px] text-muted-foreground">
            DawJang Notification Hub
          </span>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              navigate("/settings");
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <Settings2 className="h-3 w-3" />
            <span>Préférences</span>
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default NotificationsDropdown;
```

## `src/hooks/use-toast.ts` (199 lignes)

```ts
// src/hooks/use-toast.ts
import * as React from "react";
import type { ToastActionElement, ToastProps } from "@/components/ui/toast";
import {
  type DawJangNotification,
  HUB_DISMISS_EVENT,
  HUB_PUSH_EVENT,
  HUB_UPDATE_EVENT,
  dismissAppNotification,
  emitAppNotification,
  updateAppNotification,
} from "@/lib/notificationHub";

const TOAST_LIMIT = 4;

export interface ToasterToast {
  id: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: ToastActionElement;
  variant?: ToastProps["variant"];
  notification: DawJangNotification;
  open: boolean;
}

const toastTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

function extractPlainText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join(" ");
  if (React.isValidElement(node) && node.props?.children) {
    return extractPlainText(node.props.children);
  }
  return "";
}

interface State {
  toasts: ToasterToast[];
}

let memoryState: State = { toasts: [] };
const listeners = new Set<(state: State) => void>();

function broadcast(next: State) {
  memoryState = next;
  listeners.forEach((l) => l(memoryState));
}

export const pauseToastTimeout = (toastId: string) => {
  const existing = toastTimeouts.get(toastId);
  if (existing) {
    clearTimeout(existing);
    toastTimeouts.delete(toastId);
  }
};

export const resumeToastTimeout = (toastId: string, delayMs = 3200) => {
  pauseToastTimeout(toastId);
  const timer = setTimeout(() => {
    toastTimeouts.delete(toastId);
    dismissToastInternal(toastId);
  }, delayMs);
  toastTimeouts.set(toastId, timer);
};

function dismissToastInternal(toastId?: string) {
  if (toastId) {
    pauseToastTimeout(toastId);
    broadcast({
      toasts: memoryState.toasts.filter((t) => t.id !== toastId),
    });
  } else {
    toastTimeouts.forEach((t) => clearTimeout(t));
    toastTimeouts.clear();
    broadcast({ toasts: [] });
  }
}

let hubListenersInstalled = false;
function ensureHubBridge() {
  if (hubListenersInstalled || typeof window === "undefined") return;
  hubListenersInstalled = true;

  window.addEventListener(HUB_PUSH_EVENT, (e: Event) => {
    const notif = (e as CustomEvent<DawJangNotification>).detail;
    if (!notif) return;

    const entry: ToasterToast = {
      id: notif.id,
      title: notif.title,
      description: notif.message || undefined,
      variant: notif.tone === "error" ? "destructive" : "default",
      notification: notif,
      open: true,
    };

    const existingIdx = memoryState.toasts.findIndex((t) => t.id === notif.id);
    const nextList =
      existingIdx >= 0
        ? memoryState.toasts.map((t) => (t.id === notif.id ? entry : t))
        : [entry, ...memoryState.toasts].slice(0, TOAST_LIMIT);

    broadcast({ toasts: nextList });

    if (notif.durationMs && notif.durationMs > 0) {
      resumeToastTimeout(notif.id, notif.durationMs);
    }
  });

  window.addEventListener(HUB_UPDATE_EVENT, (e: Event) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { id, patch } = (e as CustomEvent<{ id: string; patch: any }>).detail || {};
    if (!id || !patch) return;
    broadcast({
      toasts: memoryState.toasts.map((t) => {
        if (t.id !== id) return t;
        const nextNotif: DawJangNotification = {
          ...t.notification,
          title: patch.title ?? t.notification.title,
          message: patch.description ?? t.notification.message,
          tone: patch.tone ?? t.notification.tone,
          action: patch.action ?? t.notification.action,
        };
        return {
          ...t,
          title: nextNotif.title,
          description: nextNotif.message,
          variant: nextNotif.tone === "error" ? "destructive" : "default",
          notification: nextNotif,
        };
      }),
    });
  });

  window.addEventListener(HUB_DISMISS_EVENT, (e: Event) => {
    const { id } = (e as CustomEvent<{ id?: string }>).detail || {};
    dismissToastInternal(id);
  });
}

type LegacyToastInput = Omit<ToastProps, "id"> & {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: ToastActionElement;
  duration?: number;
};

function toast({ title, description, variant, duration, action }: LegacyToastInput) {
  ensureHubBridge();
  const titleStr = extractPlainText(title).trim() || "Notification";
  const descStr = extractPlainText(description).trim();

  const id = emitAppNotification({
    title: titleStr,
    description: descStr,
    tone: variant === "destructive" ? "error" : undefined,
    durationMs: duration,
  });

  // Si un ReactElement `action` personnalisé a été fourni, on l'attache à la carte
  if (action) {
    broadcast({
      toasts: memoryState.toasts.map((t) => (t.id === id ? { ...t, action } : t)),
    });
  }

  return {
    id,
    dismiss: () => dismissAppNotification(id),
    update: (next: Partial<LegacyToastInput>) =>
      updateAppNotification(id, {
        title: next.title ? extractPlainText(next.title) : undefined,
        description: next.description ? extractPlainText(next.description) : undefined,
        tone: next.variant === "destructive" ? "error" : undefined,
      }),
  };
}

function useToast() {
  ensureHubBridge();
  const [state, setState] = React.useState<State>(memoryState);

  React.useEffect(() => {
    listeners.add(setState);
    setState(memoryState);
    return () => {
      listeners.delete(setState);
    };
  }, []);

  return {
    ...state,
    toast,
    dismiss: (toastId?: string) => dismissAppNotification(toastId),
  };
}

export { useToast, toast };
```

## `src/hooks/useGamification.ts` (924 lignes)

```ts
// src/hooks/useGamification.ts
import { useState, useEffect, useMemo, useCallback } from "react";
import { notify } from "@/lib/notificationHub";
import { getSavedStudentProfile } from "@/lib/studentProfile";

export type BadgeRarity = "bronze" | "argent" | "or" | "platine" | "obsidienne";

export type BadgeCategory =
  | "cadence"
  | "qcm"
  | "precision"
  | "synthese"
  | "memorisation"
  | "infini"
  | "duels"
  | "polyvalence"
  | "vitesse"
  | "pantheon";

export type StudyActionType =
  | "flashcard_review"
  | "flashcard_session_complete"
  | "smart_flashcard_mastered"
  | "qcm_answer"
  | "qcm_session_complete"
  | "examen_blanc_complete"
  | "duel_complete"
  | "summary_created"
  | "course_added";

export interface StudyActionPayload {
  type: StudyActionType;
  label?: string;
  correct?: boolean;
  rating?: "again" | "hard" | "good" | "easy";
  scorePercent?: number;
  questionCount?: number;
  cardsCount?: number;
  won?: boolean;
  responseTimeSec?: number;
  subjectKey?: string;
  isInfiniteMode?: boolean;
  /** Force l'affichage d'une carte DawJang en bas à droite (ex: fin de session) */
  notifyMilestone?: boolean;
}

export interface AcademicBadge {
  id: string;
  number: number;
  name: string;
  category: BadgeCategory;
  categoryLabel: string;
  tier: number;
  rarity: BadgeRarity;
  description: string;
  requirementText: string;
  xpBonus: number;
  unlocked: boolean;
  progress: number;
  currentValue: number;
  targetValue: number;
  unlockedAt?: string;
  pinnedOnCard?: boolean;
}

export interface AcademicRank {
  level: number;
  title: string;
  minXp: number;
  maxXp: number;
}

/**
 * Progression calibrée sur un budget réel de 650 XP/jour max :
 * - LV. 1 -> LV. 2 : ~1 session complète + 20 flashcards (250 XP)
 * - Montée régulière et valorisante sur tout le semestre, sans inflation artificielle.
 */
export const PRESTIGE_RANKS: AcademicRank[] = [
  { level: 1, title: "Auditeur Libre", minXp: 0, maxXp: 250 },
  { level: 2, title: "Étudiant Assidu", minXp: 250, maxXp: 650 },
  { level: 3, title: "Sémiologiste Junior", minXp: 650, maxXp: 1200 },
  { level: 4, title: "Analyste Clinique", minXp: 1200, maxXp: 1950 },
  { level: 5, title: "Praticien Méthodique", minXp: 1950, maxXp: 2900 },
  { level: 6, title: "Externe Confirmé", minXp: 2900, maxXp: 4100 },
  { level: 7, title: "Externe des Hôpitaux", minXp: 4100, maxXp: 5600 },
  { level: 8, title: "Major de Conférence", minXp: 5600, maxXp: 7500 },
  { level: 9, title: "Interne Admissible", minXp: 7500, maxXp: 9800 },
  { level: 10, title: "Interne Titulaire", minXp: 9800, maxXp: 12600 },
  { level: 11, title: "Interne Médaille d'Argent", minXp: 12600, maxXp: 16000 },
  { level: 12, title: "Interne Médaille d'Or", minXp: 16000, maxXp: 20200 },
  { level: 13, title: "Chef de Clinique Adjoint", minXp: 20200, maxXp: 25200 },
  { level: 14, title: "Chef de Clinique des Universités", minXp: 25200, maxXp: 31200 },
  { level: 15, title: "Praticien Hospitalier", minXp: 31200, maxXp: 38500 },
  { level: 16, title: "Maître de Conférences", minXp: 38500, maxXp: 47200 },
  { level: 17, title: "Agrégé de Faculté", minXp: 47200, maxXp: 57500 },
  { level: 18, title: "Professeur Titulaire", minXp: 57500, maxXp: 70000 },
  { level: 19, title: "Chef de Pôle Académique", minXp: 70000, maxXp: 85000 },
  { level: 20, title: "Doyen du Collège", minXp: 85000, maxXp: 105000 },
];

export const DAILY_XP_CAP = 650;

export const DAILY_ACTION_QUOTAS: Record<StudyActionType, { maxPerDay: number; label: string; rewardSummary: string }> = {
  flashcard_review: { maxPerDay: 60, label: "Flashcards révisées", rewardSummary: "+6 à +12 XP / carte" },
  smart_flashcard_mastered: { maxPerDay: 60, label: "Smart Flashcards maîtrisées", rewardSummary: "+10 à +14 XP / carte" },
  flashcard_session_complete: { maxPerDay: 3, label: "Sessions Flashcards complètes", rewardSummary: "+35 XP / session" },
  qcm_answer: { maxPerDay: 80, label: "Questions QCM & Infini", rewardSummary: "+8 XP juste · +2 XP relue" },
  qcm_session_complete: { maxPerDay: 4, label: "Sessions QCM conclues", rewardSummary: "+40 à +90 XP selon précision" },
  examen_blanc_complete: { maxPerDay: 2, label: "Examens Blancs complets", rewardSummary: "+120 à +220 XP selon score" },
  duel_complete: { maxPerDay: 5, label: "Duels en arène", rewardSummary: "+35 XP · +95 XP victoire" },
  summary_created: { maxPerDay: 2, label: "Nouvelles synthèses IA", rewardSummary: "+25 XP (création seule)" },
  course_added: { maxPerDay: 3, label: "Nouveaux cours indexés", rewardSummary: "+15 XP (ajout seul)" },
};

export interface DailyBudgetState {
  dateKey: string;
  xpEarnedToday: number;
  counts: Partial<Record<StudyActionType, number>>;
}

export interface RealStudyMetrics {
  streakDays: number;
  longestStreak: number;
  lastStudyDate: string | null;
  qcmSolved: number;
  qcmCorrect: number;
  perfectSeries: number;
  examensBlancsCompleted: number;
  summariesCreated: number;
  coursesAdded: number;
  flashcardsMastered: number;
  infiniteStreak: number;
  currentInfiniteStreak: number;
  duelsWon: number;
  duelsPlayed: number;
  subjectsExplored: string[];
  fastAnswers: number;
}

export interface UserStatsState {
  level: number;
  xp: number;
  nextLevelXp: number;
  totalXp: number;
  currentStreak: number;
  streak: number;
  longestStreak: number;
  totalQuizzesCompleted: number;
  quizzesCompleted: number;
  flashcardsReviewed: number;
  perfectQuizzes: number;
  credits: number;
  isPremium?: boolean;
  planTier?: string;
  daysRemaining: number;
  rankTitle?: string;
  metrics: RealStudyMetrics;
  dailyBudget: DailyBudgetState;
  unlockedBadgeIds: string[];
  unlockedBadgeDates: Record<string, string>;
  pinnedBadgeIds: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export const USER_GAMIFICATION_KEY = "dawjang_gamification_v3_merit";
const LEGACY_GAMIFICATION_KEY = "hippocampus_gamification_v2";

function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function resolveRankForXp(xp: number): AcademicRank {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  for (let i = PRESTIGE_RANKS.length - 1; i >= 0; i--) {
    if (safeXp >= PRESTIGE_RANKS[i].minXp) return PRESTIGE_RANKS[i];
  }
  return PRESTIGE_RANKS[0];
}

const DEFAULT_METRICS: RealStudyMetrics = {
  streakDays: 0,
  longestStreak: 0,
  lastStudyDate: null,
  qcmSolved: 0,
  qcmCorrect: 0,
  perfectSeries: 0,
  examensBlancsCompleted: 0,
  summariesCreated: 0,
  coursesAdded: 0,
  flashcardsMastered: 0,
  infiniteStreak: 0,
  currentInfiniteStreak: 0,
  duelsWon: 0,
  duelsPlayed: 0,
  subjectsExplored: [],
  fastAnswers: 0,
};

const createFreshDailyBudget = (): DailyBudgetState => ({
  dateKey: getTodayKey(),
  xpEarnedToday: 0,
  counts: {},
});

export const DEFAULT_USER_STATS: UserStatsState = {
  level: 1,
  xp: 0,
  nextLevelXp: PRESTIGE_RANKS[0].maxXp,
  totalXp: 0,
  currentStreak: 0,
  streak: 0,
  longestStreak: 0,
  totalQuizzesCompleted: 0,
  quizzesCompleted: 0,
  flashcardsReviewed: 0,
  perfectQuizzes: 0,
  credits: 0,
  isPremium: false,
  planTier: "STD",
  daysRemaining: 0,
  rankTitle: PRESTIGE_RANKS[0].title,
  metrics: { ...DEFAULT_METRICS },
  dailyBudget: createFreshDailyBudget(),
  unlockedBadgeIds: [],
  unlockedBadgeDates: {},
  pinnedBadgeIds: [],
};

/**
 * Catalogue exigeant et cohérent de 30 distinctions (6 piliers × 5 paliers)
 * 100 % calculé depuis les vrais compteurs d'effort de l'étudiant.
 */
interface PillarBlueprint {
  category: BadgeCategory;
  categoryLabel: string;
  tiers: Array<{
    name: string;
    target: number;
    rarity: BadgeRarity;
    xpBonus: number;
    desc: string;
  }>;
  unitLabel: string;
  getValue: (m: RealStudyMetrics, totalXp: number) => number;
}

const BADGE_PILLARS: PillarBlueprint[] = [
  {
    category: "memorisation",
    categoryLabel: "Mémoire & Flashcards",
    unitLabel: "cartes maîtrisées",
    getValue: (m) => m.flashcardsMastered,
    tiers: [
      { name: "Première Empreinte", target: 15, rarity: "bronze", xpBonus: 30, desc: "Initier l'ancrage actif sur 15 flashcards." },
      { name: "Synapse Stable", target: 75, rarity: "argent", xpBonus: 60, desc: "Consolider 75 cartes en rappel actif." },
      { name: "Discipline FSRS", target: 250, rarity: "or", xpBonus: 120, desc: "Maintenir une mémoire durable sur 250 notions." },
      { name: "Cortex Structuré", target: 750, rarity: "platine", xpBonus: 220, desc: "Maîtriser 750 cartes sur plusieurs modules." },
      { name: "Mémoire Eidétique", target: 2000, rarity: "obsidienne", xpBonus: 400, desc: "Atteindre 2 000 rappels actifs validés." },
    ],
  },
  {
    category: "qcm",
    categoryLabel: "QCM & Examens Blancs",
    unitLabel: "bonnes réponses QCM",
    getValue: (m) => m.qcmCorrect,
    tiers: [
      { name: "Lecture Sémiologique", target: 20, rarity: "bronze", xpBonus: 35, desc: "Valider 20 bonnes réponses en QCM." },
      { name: "Praticien des Annales", target: 100, rarity: "argent", xpBonus: 75, desc: "Franchir le cap des 100 QCM justes." },
      { name: "Analyste Différentiel", target: 350, rarity: "or", xpBonus: 140, desc: "Accumuler 350 réponses justes vérifiées." },
      { name: "Stratège des Concours", target: 1000, rarity: "platine", xpBonus: 260, desc: "Résoudre 1 000 QCM avec exactitude." },
      { name: "Souverain Docimologique", target: 2500, rarity: "obsidienne", xpBonus: 450, desc: "Maîtriser 2 500 questions de niveau faculté." },
    ],
  },
  {
    category: "precision",
    categoryLabel: "Précision & Examens Blancs",
    unitLabel: "sessions ≥ 85 % ou Examens blancs",
    getValue: (m) => m.perfectSeries + m.examensBlancsCompleted,
    tiers: [
      { name: "Main Ferme", target: 1, rarity: "bronze", xpBonus: 40, desc: "Conclure un 1er Examen Blanc ou une session ≥ 85 %." },
      { name: "Diagnostic Pur", target: 5, rarity: "argent", xpBonus: 85, desc: "Répéter l'excellence sur 5 épreuves." },
      { name: "Rigueur de Garde", target: 15, rarity: "or", xpBonus: 160, desc: "Maintenir la précision sur 15 épreuves complètes." },
      { name: "Scalpel d'Or", target: 35, rarity: "platine", xpBonus: 280, desc: "Dominer 35 examens blancs ou séries majeures." },
      { name: "Précision Major", target: 75, rarity: "obsidienne", xpBonus: 500, desc: "75 épreuves conclues au niveau concours." },
    ],
  },
  {
    category: "cadence",
    categoryLabel: "Assiduité & Régularité",
    unitLabel: "jours consécutifs d'étude",
    getValue: (m) => Math.max(m.streakDays, m.longestStreak),
    tiers: [
      { name: "Première Garde", target: 3, rarity: "bronze", xpBonus: 30, desc: "Étudier 3 jours de suite sans rupture." },
      { name: "Semaine Intégrale", target: 7, rarity: "argent", xpBonus: 70, desc: "Tenir le rythme sur 7 jours consécutifs." },
      { name: "Quinzaine d'Acier", target: 14, rarity: "or", xpBonus: 130, desc: "Conserver une cadence active pendant 14 jours." },
      { name: "Mois Académique", target: 30, rarity: "platine", xpBonus: 250, desc: "30 jours d'étude continue." },
      { name: "Constance de Semestre", target: 90, rarity: "obsidienne", xpBonus: 500, desc: "90 jours d'assiduité exemplaire." },
    ],
  },
  {
    category: "duels",
    categoryLabel: "Arène & Mode Infini",
    unitLabel: "duels gagnés + séries Infini",
    getValue: (m) => m.duelsWon + Math.floor(m.infiniteStreak / 10),
    tiers: [
      { name: "Premier Gant", target: 1, rarity: "bronze", xpBonus: 35, desc: "Gagner 1 duel ou réussir une série de 10 en Mode Infini." },
      { name: "Duelliste d'Amphi", target: 5, rarity: "argent", xpBonus: 75, desc: "Cumuler 5 exploits en Duel ou Mode Infini." },
      { name: "Tacticien Rapide", target: 15, rarity: "or", xpBonus: 140, desc: "15 victoires ou séries de 10 sans faute." },
      { name: "Champion de Conférence", target: 35, rarity: "platine", xpBonus: 260, desc: "Dominer l'Arène sur 35 confrontations." },
      { name: "Maître de l'Arène", target: 75, rarity: "obsidienne", xpBonus: 450, desc: "Statut d'élite sur 75 victoires et séries." },
    ],
  },
  {
    category: "synthese",
    categoryLabel: "Synthèses & Corpus",
    unitLabel: "fiches de synthèse créées",
    getValue: (m) => m.summariesCreated,
    tiers: [
      { name: "Première Fiche", target: 1, rarity: "bronze", xpBonus: 25, desc: "Produire votre première fiche de synthèse structurée." },
      { name: "Greffier des Objectifs", target: 5, rarity: "argent", xpBonus: 55, desc: "Assembler 5 synthèses de cours." },
      { name: "Architecte de Polycopiés", target: 15, rarity: "or", xpBonus: 110, desc: "Constituer un corpus de 15 synthèses." },
      { name: "Conservateur Clinique", target: 35, rarity: "platine", xpBonus: 200, desc: "Bâtir 35 fiches de référence." },
      { name: "Encyclopédiste DawJang", target: 75, rarity: "obsidienne", xpBonus: 360, desc: "Édifier une bibliothèque de 75 synthèses." },
    ],
  },
];

const ROMAN = ["I", "II", "III", "IV", "V"];

export function buildAcademicBadges(
  metrics: RealStudyMetrics,
  totalXp: number,
  unlockedDates: Record<string, string> = {},
  pinnedIds: string[] = []
): AcademicBadge[] {
  const badges: AcademicBadge[] = [];
  let num = 1;

  for (const pillar of BADGE_PILLARS) {
    const current = pillar.getValue(metrics, totalXp);
    pillar.tiers.forEach((t, idx) => {
      const id = `${pillar.category}-tier-${idx + 1}`;
      const unlocked = current >= t.target;
      const progress = Math.min(100, Math.round((current / Math.max(1, t.target)) * 100));
      badges.push({
        id,
        number: num++,
        name: `${t.name} ${ROMAN[idx]}`,
        category: pillar.category,
        categoryLabel: pillar.categoryLabel,
        tier: idx + 1,
        rarity: t.rarity,
        description: t.desc,
        requirementText: `${Math.min(current, t.target).toLocaleString("fr-FR")} / ${t.target.toLocaleString("fr-FR")} ${pillar.unitLabel}`,
        xpBonus: t.xpBonus,
        unlocked,
        progress,
        currentValue: current,
        targetValue: t.target,
        unlockedAt: unlocked ? unlockedDates[id] || "Débloqué" : undefined,
        pinnedOnCard: pinnedIds.includes(id),
      });
    });
  }
  return badges;
}

// Rétrocompatibilité si un ancien écran appelle buildHundredBadgesCatalog
export function buildHundredBadgesCatalog(legacyMetrics?: Partial<RealStudyMetrics> & { totalXp?: number }): AcademicBadge[] {
  const m: RealStudyMetrics = {
    ...DEFAULT_METRICS,
    ...(legacyMetrics || {}),
    subjectsExplored: Array.isArray(legacyMetrics?.subjectsExplored) ? legacyMetrics!.subjectsExplored : [],
  };
  return buildAcademicBadges(m, legacyMetrics?.totalXp ?? 0);
}

const toFiniteNumber = (value: unknown, fallback: number): number => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
};

export const normalizeUserStats = (raw?: Partial<UserStatsState> | null): UserStatsState => {
  const src = raw && typeof raw === "object" ? raw : {};
  const xp = Math.max(0, toFiniteNumber(src.xp ?? src.totalXp, 0));
  const rank = resolveRankForXp(xp);
  const todayKey = getTodayKey();

  const rawMetrics = (src.metrics && typeof src.metrics === "object" ? src.metrics : {}) as Partial<RealStudyMetrics>;
  const metrics: RealStudyMetrics = {
    ...DEFAULT_METRICS,
    ...rawMetrics,
    subjectsExplored: Array.isArray(rawMetrics.subjectsExplored) ? rawMetrics.subjectsExplored : [],
  };

  // Réinitialise le budget journalier si la date a changé
  const rawBudget = src.dailyBudget as DailyBudgetState | undefined;
  const dailyBudget: DailyBudgetState =
    rawBudget && rawBudget.dateKey === todayKey
      ? {
          dateKey: todayKey,
          xpEarnedToday: Math.max(0, toFiniteNumber(rawBudget.xpEarnedToday, 0)),
          counts: rawBudget.counts && typeof rawBudget.counts === "object" ? rawBudget.counts : {},
        }
      : createFreshDailyBudget();

  // Met à jour la série courante si l'utilisateur n'a pas étudié depuis avant-hier
  if (metrics.lastStudyDate && metrics.lastStudyDate !== todayKey && metrics.lastStudyDate !== getYesterdayKey()) {
    metrics.streakDays = 0;
  }

  return {
    ...DEFAULT_USER_STATS,
    ...src,
    level: rank.level,
    rankTitle: rank.title,
    xp,
    totalXp: xp,
    nextLevelXp: rank.maxXp,
    currentStreak: metrics.streakDays,
    streak: metrics.streakDays,
    longestStreak: Math.max(metrics.streakDays, metrics.longestStreak),
    totalQuizzesCompleted: metrics.qcmSolved,
    quizzesCompleted: metrics.qcmSolved,
    flashcardsReviewed: metrics.flashcardsMastered,
    perfectQuizzes: metrics.perfectSeries,
    credits: Math.max(0, toFiniteNumber(src.credits, DEFAULT_USER_STATS.credits)),
    daysRemaining: Math.max(0, toFiniteNumber(src.daysRemaining, DEFAULT_USER_STATS.daysRemaining)),
    metrics,
    dailyBudget,
    unlockedBadgeIds: Array.isArray(src.unlockedBadgeIds) ? src.unlockedBadgeIds : [],
    unlockedBadgeDates:
      src.unlockedBadgeDates && typeof src.unlockedBadgeDates === "object" ? src.unlockedBadgeDates : {},
    pinnedBadgeIds: Array.isArray(src.pinnedBadgeIds) ? src.pinnedBadgeIds.slice(0, 5) : [],
  };
};

export const getStoredUserStats = (): UserStatsState => {
  if (typeof window === "undefined") return normalizeUserStats(DEFAULT_USER_STATS);
  try {
    const raw = localStorage.getItem(USER_GAMIFICATION_KEY);
    if (raw) return normalizeUserStats(JSON.parse(raw));

    // Migration douce depuis l'ancienne clé : repart strictement en plan gratuit jusqu'à synchronisation Supabase
    const legacyRaw = localStorage.getItem(LEGACY_GAMIFICATION_KEY);
    if (legacyRaw) {
      const fresh = normalizeUserStats({
        credits: DEFAULT_USER_STATS.credits,
        isPremium: false,
        planTier: "STD",
        daysRemaining: 0,
      });
      localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(fresh));
      return fresh;
    }
  } catch {
    // Ignore stockage corrompu
  }
  return normalizeUserStats(DEFAULT_USER_STATS);
};

function persistUserStats(next: UserStatsState) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota
  }
}

export interface XpGainEventDetail {
  amount: number;
  reason?: string;
  source?: string;
  timestamp?: number;
  leveledUp?: boolean;
  newStats: UserStatsState;
  cappedByBudget?: boolean;
}

export const DAWJANG_XP_REWARDS = {
  SUMMARY_SAVED: 25,
  SUMMARY_GENERATED: 25,
  COURSE_UPLOADED: 15,
  QCM_CREATED: 15,
  FLASHCARD_REVIEWED: 10,
  QCM_QUESTION_ANSWERED: 8,
  QCM_SESSION_COMPLETED: 60,
  EXAM_COMPLETED: 160,
  DUEL_VICTORY: 95,
  DUEL_ROUND_HIT: 10,
};

// Anti-spam temporel par type d'action (ms)
const lastActionTimestamps = new Map<string, number>();
const ACTION_COOLDOWN_MS: Partial<Record<StudyActionType, number>> = {
  flashcard_review: 1500,
  smart_flashcard_mastered: 1500,
  qcm_answer: 1200,
  summary_created: 5000,
  course_added: 2000,
};

function touchStudyStreak(metrics: RealStudyMetrics): RealStudyMetrics {
  const today = getTodayKey();
  if (metrics.lastStudyDate === today) return metrics;
  const continued = metrics.lastStudyDate === getYesterdayKey();
  const nextStreak = continued ? metrics.streakDays + 1 : 1;
  return {
    ...metrics,
    streakDays: nextStreak,
    longestStreak: Math.max(metrics.longestStreak, nextStreak),
    lastStudyDate: today,
  };
}

/**
 * Point d'entrée UNIQUE et vérifié pour attribuer de l'XP et faire progresser les distinctions.
 * Applique : anti-spam, quotas par activité, plafond journalier (650 XP/j) et notifications unifiées DawJang.
 */
export function recordStudyAction(payload: StudyActionPayload): {
  xpAwarded: number;
  capped: boolean;
  leveledUp: boolean;
  newlyUnlocked: AcademicBadge[];
  stats: UserStatsState;
} {
  const current = getStoredUserStats();
  if (typeof window === "undefined") {
    return { xpAwarded: 0, capped: false, leveledUp: false, newlyUnlocked: [], stats: current };
  }

  // 1. Anti-spam cooldown
  const now = Date.now();
  const cooldown = ACTION_COOLDOWN_MS[payload.type] || 0;
  const lastTs = lastActionTimestamps.get(payload.type) || 0;
  if (cooldown > 0 && now - lastTs < cooldown) {
    return { xpAwarded: 0, capped: true, leveledUp: false, newlyUnlocked: [], stats: current };
  }
  lastActionTimestamps.set(payload.type, now);

  // 2. Mise à jour des vrais compteurs d'effort (toujours comptés même si le quota XP du jour est atteint)
  let metrics: RealStudyMetrics = touchStudyStreak({ ...current.metrics });
  let baseXp = 0;
  let reason = payload.label || "Activité validée";
  let shouldNotify = Boolean(payload.notifyMilestone);

  switch (payload.type) {
    case "flashcard_review": {
      const r = payload.rating || "good";
      if (r === "again") baseXp = 4;
      else if (r === "hard") baseXp = 7;
      else if (r === "easy") baseXp = 12;
      else baseXp = 10;
      if (r !== "again") metrics.flashcardsMastered += 1;
      reason = "Flashcard consolidée";
      break;
    }
    case "smart_flashcard_mastered": {
      baseXp = payload.correct === false ? 4 : 12;
      if (payload.correct !== false) metrics.flashcardsMastered += 1;
      reason = "Smart Flashcard maîtrisée";
      break;
    }
    case "flashcard_session_complete": {
      const count = Math.max(0, payload.cardsCount || 0);
      baseXp = count >= 10 ? 35 : count >= 5 ? 18 : 0;
      reason = `Session Flashcards (${count} cartes)`;
      shouldNotify = baseXp > 0;
      break;
    }
    case "qcm_answer": {
      metrics.qcmSolved += 1;
      if (payload.correct) {
        metrics.qcmCorrect += 1;
        baseXp = 8;
        if (payload.responseTimeSec && payload.responseTimeSec <= 8) {
          metrics.fastAnswers += 1;
        }
        if (payload.isInfiniteMode) {
          metrics.currentInfiniteStreak += 1;
          metrics.infiniteStreak = Math.max(metrics.infiniteStreak, metrics.currentInfiniteStreak);
          if (metrics.currentInfiniteStreak % 10 === 0) {
            baseXp += 15;
            shouldNotify = true;
            reason = `Série Mode Infini : ${metrics.currentInfiniteStreak} justes d'affilée`;
          }
        }
      } else {
        baseXp = 2; // Effort de révision d'une erreur uniquement
        if (payload.isInfiniteMode) metrics.currentInfiniteStreak = 0;
      }
      break;
    }
    case "qcm_session_complete": {
      const pct = Math.max(0, Math.min(100, Math.round(payload.scorePercent || 0)));
      const qCount = Math.max(1, payload.questionCount || 5);
      if (qCount >= 5) {
        baseXp = 40 + (pct >= 90 ? 50 : pct >= 75 ? 25 : 0);
        if (pct >= 85) metrics.perfectSeries += 1;
      } else {
        baseXp = 15;
      }
      reason = `Session QCM terminée (${pct} %)`;
      shouldNotify = true;
      break;
    }
    case "examen_blanc_complete": {
      const pct = Math.max(0, Math.min(100, Math.round(payload.scorePercent || 0)));
      const qCount = Math.max(1, payload.questionCount || 10);
      metrics.examensBlancsCompleted += 1;
      if (pct >= 85) metrics.perfectSeries += 1;
      baseXp = qCount >= 10 ? 120 + (pct >= 80 ? 100 : pct >= 60 ? 50 : 0) : 60;
      reason = `Examen Blanc remis (${pct} %)`;
      shouldNotify = true;
      break;
    }
    case "duel_complete": {
      metrics.duelsPlayed += 1;
      if (payload.won) {
        metrics.duelsWon += 1;
        baseXp = 95;
        reason = "Victoire en Duel académique";
      } else {
        baseXp = 35;
        reason = "Duel académique terminé";
      }
      shouldNotify = true;
      break;
    }
    case "summary_created": {
      metrics.summariesCreated += 1;
      baseXp = 25;
      reason = "Nouvelle synthèse structurée";
      break;
    }
    case "course_added": {
      metrics.coursesAdded += 1;
      baseXp = 15;
      reason = "Nouveau cours indexé";
      break;
    }
  }

  if (payload.subjectKey) {
    const cleanSubj = payload.subjectKey.trim().toLowerCase();
    if (cleanSubj && !metrics.subjectsExplored.includes(cleanSubj)) {
      metrics.subjectsExplored = [...metrics.subjectsExplored, cleanSubj];
    }
  }

  // 3. Application stricte des quotas par activité et du plafond journalier (650 XP/j)
  const quotaConfig = DAILY_ACTION_QUOTAS[payload.type];
  const usedCount = current.dailyBudget.counts[payload.type] || 0;
  const remainingGlobalXp = Math.max(0, DAILY_XP_CAP - current.dailyBudget.xpEarnedToday);

  let xpAwarded = 0;
  let capped = false;
  if (usedCount < quotaConfig.maxPerDay && remainingGlobalXp > 0) {
    xpAwarded = Math.min(baseXp, remainingGlobalXp);
  } else if (baseXp > 0) {
    capped = true;
  }

  const nextCounts = {
    ...current.dailyBudget.counts,
    [payload.type]: usedCount + 1,
  };

  // 4. Évaluation des distinctions nouvellement débloquées (avec bonus XP)
  const provisionalXp = current.xp + xpAwarded;
  const evaluatedBadges = buildAcademicBadges(
    metrics,
    provisionalXp,
    current.unlockedBadgeDates,
    current.pinnedBadgeIds
  );

  const prevUnlockedSet = new Set(current.unlockedBadgeIds);
  const newlyUnlocked = evaluatedBadges.filter((b) => b.unlocked && !prevUnlockedSet.has(b.id));
  const badgeBonusXp = newlyUnlocked.reduce((sum, b) => sum + b.xpBonus, 0);

  const nextTotalXp = provisionalXp + badgeBonusXp;
  const prevRank = resolveRankForXp(current.xp);
  const nextRank = resolveRankForXp(nextTotalXp);
  const leveledUp = nextRank.level > prevRank.level;

  const todayFormatted = new Date().toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const nextUnlockedDates = { ...current.unlockedBadgeDates };
  const nextUnlockedIds = [...current.unlockedBadgeIds];
  const nextPinnedIds = [...current.pinnedBadgeIds];

  for (const b of newlyUnlocked) {
    nextUnlockedIds.push(b.id);
    nextUnlockedDates[b.id] = todayFormatted;
    if (nextPinnedIds.length < 5) nextPinnedIds.push(b.id);
  }

  const nextStats = normalizeUserStats({
    ...current,
    xp: nextTotalXp,
    totalXp: nextTotalXp,
    metrics,
    dailyBudget: {
      dateKey: current.dailyBudget.dateKey,
      xpEarnedToday: current.dailyBudget.xpEarnedToday + xpAwarded,
      counts: nextCounts,
    },
    unlockedBadgeIds: nextUnlockedIds,
    unlockedBadgeDates: nextUnlockedDates,
    pinnedBadgeIds: nextPinnedIds,
  });

  persistUserStats(nextStats);

  // 5. Diffusion interne (pulse discret sur l'avatar, zéro pilule en haut à droite)
  const detail: XpGainEventDetail = {
    amount: xpAwarded + badgeBonusXp,
    reason,
    source: payload.type,
    timestamp: now,
    leveledUp,
    newStats: nextStats,
    cappedByBudget: capped,
  };
  window.dispatchEvent(new CustomEvent("dawjang-xp-earned", { detail }));
  window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));

  // 6. Notifications unifiées dans le rectangle DawJang en bas à droite (jalons uniquement)
  const alertsEnabled = getSavedStudentProfile().levelUpAlerts !== false;

  if (alertsEnabled) {
    if (leveledUp) {
      notify.xp(
        `Palier LV.${nextStats.level} — ${nextStats.rankTitle}`,
        `Vous franchissez un nouveau rang académique (${nextStats.xp.toLocaleString("fr-FR")} XP · ${reason}).`,
        { action: { label: "Voir mes distinctions", to: "/settings" } }
      );
    } else if (newlyUnlocked.length > 0) {
      const first = newlyUnlocked[0];
      notify.xp(
        `Distinction débloquée : ${first.name}`,
        `${first.description} (+${first.xpBonus} XP bonus).`,
        { action: { label: "Ouvrir mes récompenses", to: "/settings" } }
      );
    } else if (shouldNotify && xpAwarded > 0) {
      notify.xp(
        `+${xpAwarded} XP — ${reason}`,
        `Progression : ${nextStats.xp.toLocaleString("fr-FR")} / ${nextStats.nextLevelXp.toLocaleString("fr-FR")} XP (LV.${nextStats.level} · Budget du jour ${nextStats.dailyBudget.xpEarnedToday}/${DAILY_XP_CAP} XP).`
      );
    }
  }

  return { xpAwarded: xpAwarded + badgeBonusXp, capped, leveledUp, newlyUnlocked, stats: nextStats };
}

export function togglePinnedBadge(badgeId: string): { ok: boolean; pinnedIds: string[]; reason?: string } {
  const current = getStoredUserStats();
  const isPinned = current.pinnedBadgeIds.includes(badgeId);
  let nextPinned: string[];

  if (isPinned) {
    nextPinned = current.pinnedBadgeIds.filter((id) => id !== badgeId);
  } else {
    if (current.pinnedBadgeIds.length >= 5) {
      return {
        ok: false,
        pinnedIds: current.pinnedBadgeIds,
        reason: "Vous pouvez épingler jusqu'à 5 distinctions sur votre carte académique.",
      };
    }
    nextPinned = [...current.pinnedBadgeIds, badgeId];
  }

  const next = normalizeUserStats({ ...current, pinnedBadgeIds: nextPinned });
  persistUserStats(next);
  window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));
  return { ok: true, pinnedIds: nextPinned };
}

/**
 * Rétrocompatibilité conservée pour les anciens appels directs :
 * redirige proprement vers recordStudyAction avec quota & plafond.
 */
export const grantDawJangXP = (
  amount: number,
  reason = "Action académique",
  source = "general"
) => {
  if (!amount || amount <= 0) return;
  const mapSource: Record<string, StudyActionType> = {
    summary: "summary_created",
    course: "course_added",
    qcm: "qcm_answer",
    flashcard: "flashcard_review",
    exam: "examen_blanc_complete",
    duel: "duel_complete",
  };
  const actionType = mapSource[source] || "qcm_answer";
  recordStudyAction({
    type: actionType,
    label: reason,
    correct: true,
  });
};

export const useGamification = () => {
  const [stats, setStats] = useState<UserStatsState>(getStoredUserStats);

  const refetch = useCallback(() => {
    setStats(getStoredUserStats());
  }, []);

  useEffect(() => {
    const sync = () => setStats(getStoredUserStats());
    window.addEventListener("hippocampus-stats-updated", sync);
    window.addEventListener("dawjang-xp-earned", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("hippocampus-stats-updated", sync);
      window.removeEventListener("dawjang-xp-earned", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const currentRank = useMemo(() => resolveRankForXp(stats.xp), [stats.xp]);
  const xpInCurrentLevel = Math.max(0, stats.xp - currentRank.minXp);
  const xpRequiredForNextLevel = Math.max(1, currentRank.maxXp - currentRank.minXp);
  const xpRemainingToLevelUp = Math.max(0, currentRank.maxXp - stats.xp);
  const levelProgressPercent = Math.min(
    100,
    Math.round((xpInCurrentLevel / xpRequiredForNextLevel) * 100)
  );

  const badges = useMemo(
    () =>
      buildAcademicBadges(
        stats.metrics,
        stats.xp,
        stats.unlockedBadgeDates,
        stats.pinnedBadgeIds
      ),
    [stats]
  );

  const unlockedBadges = useMemo(() => badges.filter((b) => b.unlocked), [badges]);
  const nextClosestBadges = useMemo(
    () =>
      badges
        .filter((b) => !b.unlocked)
        .sort((a, b) => b.progress - a.progress)
        .slice(0, 6),
    [badges]
  );

  const addXp = useCallback((amount: number) => {
    grantDawJangXP(amount);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return Promise.resolve([] as any[]);
  }, []);

  const recordQuizCompletion = useCallback(async (score?: number, total?: number) => {
    const t = Math.max(1, Number(total) || 10);
    const s = Math.max(0, Math.min(t, Number(score) || 0));
    recordStudyAction({
      type: "qcm_session_complete",
      scorePercent: Math.round((s / t) * 100),
      questionCount: t,
      notifyMilestone: true,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return [] as any[];
  }, []);

  return {
    level: currentRank.level,
    rankTitle: currentRank.title,
    totalXp: stats.xp,
    xpInCurrentLevel,
    xpRequiredForNextLevel,
    xpRemainingToLevelUp,
    levelProgressPercent,
    streakDays: stats.streak,
    badges,
    unlockedBadges,
    nextClosestBadges,
    totalBadgesCount: badges.length,
    dailyBudget: stats.dailyBudget,
    dailyCap: DAILY_XP_CAP,
    recordAction: recordStudyAction,
    addXp,
    addXP: addXp,
    recordQuizCompletion,
    stats,
    progress: levelProgressPercent,
    lastXpGain: null as { reason: string; amount: number } | null,
    data: stats,
    loading: false,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    events: [] as any[],
    clearEvents: () => {},
    refetch,
  };
};

export default useGamification;
```

## `src/hooks/useNotifications.ts` (268 lignes)

```ts
// src/hooks/useNotifications.ts
import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import {
  type DawJangNotification,
  type NotificationCategory,
  type NotificationTone,
  HUB_STORE_SYNC_EVENT,
  emitAppNotification,
  inferCategoryAndTone,
  notify,
  readCachedNotificationPrefs,
  readStoredNotifications,
  writeStoredNotifications,
} from "@/lib/notificationHub";

export interface AppNotification {
  id: string;
  type: "level_up" | "badge" | "course" | "quiz" | "system";
  category: NotificationCategory;
  tone: NotificationTone;
  title: string;
  message: string;
  createdAt: string;
  timestamp: number;
  read: boolean;
  link?: string;
  actionLabel?: string;
  copyText?: string;
}

function toLegacyCompatible(n: DawJangNotification): AppNotification {
  const type: AppNotification["type"] =
    n.category === "gamification"
      ? "level_up"
      : n.category === "ai"
      ? "quiz"
      : n.category === "study"
      ? "course"
      : "system";
  return {
    id: n.id,
    type,
    category: n.category,
    tone: n.tone,
    title: n.title,
    message: n.message,
    createdAt: n.createdAt,
    timestamp: n.timestamp,
    read: n.read,
    link: n.link,
    actionLabel: n.actionLabel,
    copyText: n.copyText,
  };
}

export function pushAppNotification(
  notif: {
    type?: "level_up" | "badge" | "course" | "quiz" | "system";
    title: string;
    message: string;
    link?: string;
    actionLabel?: string;
  },
  silent = false
) {
  const mappedCategory: NotificationCategory | undefined =
    notif.type === "level_up" || notif.type === "badge"
      ? "gamification"
      : notif.type === "course"
      ? "study"
      : notif.type === "quiz"
      ? "ai"
      : undefined;

  emitAppNotification({
    title: notif.title,
    description: notif.message,
    category: mappedCategory,
    link: notif.link,
    action:
      notif.link && notif.actionLabel
        ? { label: notif.actionLabel, to: notif.link }
        : undefined,
    silentToast: silent,
  });
}

export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    readStoredNotifications().map(toLegacyCompatible)
  );

  const reload = useCallback(() => {
    setNotifications(readStoredNotifications().map(toLegacyCompatible));
  }, []);

  useEffect(() => {
    reload();
    window.addEventListener(HUB_STORE_SYNC_EVENT, reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener(HUB_STORE_SYNC_EVENT, reload);
      window.removeEventListener("storage", reload);
    };
  }, [reload]);

  // Synchronisation Supabase Realtime sur public.notifications (notifications serveur / multi-appareils)
  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const connectRealtime = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !active) return;

      channel = supabase
        .channel(`dawjang-notifications-${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${user.id}`,
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (payload: any) => {
            const row = payload?.new;
            if (!row?.title) return;
            const existing = readStoredNotifications();
            if (existing.some((n) => n.id === row.id)) return;
            const inferred = inferCategoryAndTone(row.title, row.message || "");
            emitAppNotification({
              id: row.id,
              title: row.title,
              description: row.message || "",
              category: (row.category as NotificationCategory) || inferred.category,
              tone: (row.type as NotificationTone) || inferred.tone,
              link: row.link || undefined,
              action: row.link
                ? { label: row.action_label || "Ouvrir", to: row.link }
                : undefined,
              playSound: true,
            });
          }
        )
        .subscribe();
    };

    void connectRealtime();
    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  const markAsRead = useCallback((id: string) => {
    const next = readStoredNotifications().map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    writeStoredNotifications(next);
    setNotifications(next.map(toLegacyCompatible));
    // Synchronise aussi en BDD si UUID Supabase
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      void untypedTable("notifications").update({ read: true }).eq("id", id);
    }
  }, []);

  const deleteNotification = useCallback((id: string) => {
    const next = readStoredNotifications().filter((n) => n.id !== id);
    writeStoredNotifications(next);
    setNotifications(next.map(toLegacyCompatible));
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      void untypedTable("notifications").delete().eq("id", id);
    }
  }, []);

  const markAllAsRead = useCallback(() => {
    const next = readStoredNotifications().map((n) => ({ ...n, read: true }));
    writeStoredNotifications(next);
    setNotifications(next.map(toLegacyCompatible));
  }, []);

  const clearNotifications = useCallback(() => {
    writeStoredNotifications([]);
    setNotifications([]);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return {
    notifications,
    unreadCount,
    markAsRead,
    deleteNotification,
    markAllAsRead,
    clearNotifications,
    pushNotification: pushAppNotification,
  };
}

/**
 * Service de rappel de révision quotidien :
 * - Affiche d'abord une notification native DawJang dans l'application (avec action directe)
 * - N'utilise la notification système OS que si l'onglet est en arrière-plan (document.hidden)
 */
export function useRevisionReminder(enabled = true) {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const checkFlashcards = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        const userCacheKey = `dawjang_revision_reminder_${user.id}`;
        const today = new Date().toISOString().split("T")[0];
        if (localStorage.getItem(userCacheKey) === today) return;

        const endOfDay = `${today}T23:59:59.999Z`;
        const { count, error } = await supabase
          .from("flashcards")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .lte("next_review", endOfDay);

        if (error || !count || count === 0) return;

        const prefs = readCachedNotificationPrefs();
        if (!prefs.notify_flashcard_alerts && !prefs.notify_revision_reminders) {
          return;
        }

        const title = "Révision du jour prête";
        const message = `Vous avez ${count} flashcard${count > 1 ? "s" : ""} à consolider aujourd'hui pour maintenir votre courbe de rétention.`;

        notify.reminder(
          title,
          message,
          { label: "Réviser maintenant", to: "/flashcards" },
          { persistToDb: true }
        );

        localStorage.setItem(userCacheKey, today);
      } catch (err) {
        console.warn("[useRevisionReminder]", err);
      }
    };

    void checkFlashcards();
    intervalRef.current = setInterval(checkFlashcards, 2 * 60 * 60 * 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [enabled]);
}

export default useNotifications;
```

## `src/lib/studentProfile.ts` (124 lignes)

```ts
export interface StudentProfileSN {
  fullName: string;
  email: string;
  phone: string;
  studyLevel: string;
  university: string;
  faculty?: string;
  credits?: number;
  specialty?: string;
  avatarUrl?: string;
  targetRetention: number;
  dailyCap: number;
  defaultFlashcardMode?: "objectives" | "relevance" | "qcm_error";
  defaultDuelTimer?: number;
  readerFontSize?: "normal" | "confort" | "grand";
  focusMode?: boolean;
  soundEffects?: boolean;
  levelUpAlerts?: boolean;
  dailyReminderTime?: string;
}

export const STUDENT_PROFILE_STORAGE_KEY = "hippocampus_user_profile_sn_v1";
export const STUDENT_AVATAR_STORAGE_KEY = "hippocampus_user_avatar_url";

export const SENEGAL_STUDY_LEVELS: string[] = [
  "Licence 1",
  "Licence 2",
  "Licence 3",
  "Master 1",
  "Master 2",
  "Doctorat 1",
  "Doctorat 2",
  "Doctorat 3",
  "Interne des Hôpitaux",
];

export const SENEGAL_UNIVERSITIES: string[] = [
  "UCAD — Université Cheikh Anta Diop (Dakar)",
  "UGB — Université Gaston Berger (Saint-Louis)",
  "UIDT — Université Iba Der Thiam (Thiès)",
  "UASZ — Université Assane Seck (Ziguinchor)",
  "UADB — Université Alioune Diop (Bambey)",
  "Autre établissement de santé",
];

export const DEFAULT_STUDENT_PROFILE: StudentProfileSN = {
  fullName: "Étudiant Hippocampus",
  email: "",
  phone: "",
  studyLevel: "Licence 3",
  university: SENEGAL_UNIVERSITIES[0],
  specialty: "Médecine Générale",
  targetRetention: 90,
  dailyCap: 50,
  defaultFlashcardMode: "objectives",
  defaultDuelTimer: 30,
  readerFontSize: "confort",
  focusMode: false,
  soundEffects: true,
  levelUpAlerts: true,
  dailyReminderTime: "19:30",
};

function getAvatarStorageValue(): string | undefined {
  if (typeof localStorage === "undefined") return undefined;
  return localStorage.getItem(STUDENT_AVATAR_STORAGE_KEY) || undefined;
}

export function formatFullStudyLevel(rawLevel?: string | null): string {
  if (!rawLevel) return "Licence 3";
  const s = String(rawLevel).trim();
  const lower = s.toLowerCase();
  if (/^l\s*1\b/i.test(s) || lower === "l1") return "Licence 1";
  if (/^l\s*2\b/i.test(s) || lower === "l2") return "Licence 2";
  if (/^l\s*3\b/i.test(s) || lower === "l3" || /dfasm/i.test(s)) return "Licence 3";
  if (/^m\s*1\b/i.test(s) || lower === "m1") return "Master 1";
  if (/^m\s*2\b/i.test(s) || lower === "m2") return "Master 2";
  if (/^d\s*1\b/i.test(s) || lower === "d1") return "Doctorat 1";
  if (/^d\s*2\b/i.test(s) || lower === "d2") return "Doctorat 2";
  if (/^d\s*3\b/i.test(s) || lower === "d3") return "Doctorat 3";
  if (/interne/i.test(s)) return "Interne des Hôpitaux";
  return s;
}

export function getSavedStudentProfile(): StudentProfileSN {
  const avatarUrl = getAvatarStorageValue();
  if (typeof localStorage === "undefined") {
    return { ...DEFAULT_STUDENT_PROFILE, avatarUrl };
  }

  try {
    const raw = localStorage.getItem(STUDENT_PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.studyLevel) {
        parsed.studyLevel = formatFullStudyLevel(parsed.studyLevel);
      }
      return {
        ...DEFAULT_STUDENT_PROFILE,
        avatarUrl,
        ...parsed,
      };
    }
  } catch {
    // Un profil local corrompu ne doit pas empêcher l’ouverture des paramètres.
  }

  return { ...DEFAULT_STUDENT_PROFILE, avatarUrl };
}

export function saveStudentProfile(profile: StudentProfileSN): void {
  const normalized: StudentProfileSN = {
    ...profile,
    studyLevel: formatFullStudyLevel(profile.studyLevel),
  };
  localStorage.setItem(STUDENT_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
  if (normalized.avatarUrl) {
    localStorage.setItem(STUDENT_AVATAR_STORAGE_KEY, normalized.avatarUrl);
  } else {
    localStorage.removeItem(STUDENT_AVATAR_STORAGE_KEY);
  }
  window.dispatchEvent(new Event("hippocampus-profile-updated"));
}
```

## `src/lib/notificationHub.ts` (426 lignes)

```ts
// src/lib/notificationHub.ts
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { getSavedStudentProfile } from "@/lib/studentProfile";
import { uiAudio } from "@/utils/audio";
import { notifyBackgroundIfHidden } from "@/lib/notifications";

export type NotificationCategory = "ai" | "study" | "gamification" | "system" | "alert";
export type NotificationTone = "default" | "success" | "info" | "warning" | "error" | "ai" | "xp" | "loading";

export interface NotificationAction {
  label: string;
  to?: string;
  onClick?: () => void;
}

export interface DawJangNotification {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  tone: NotificationTone;
  createdAt: string;
  timestamp: number;
  read: boolean;
  link?: string;
  actionLabel?: string;
  action?: NotificationAction;
  copyText?: string;
  durationMs?: number;
  source?: string;
}

export interface NotifyOptions {
  id?: string;
  title: string;
  description?: string;
  category?: NotificationCategory;
  tone?: NotificationTone;
  link?: string;
  action?: NotificationAction;
  copyText?: string;
  durationMs?: number;
  silentToast?: boolean; // Archive uniquement dans la cloche sans afficher le toast
  skipCenter?: boolean; // Affiche le toast sans archiver (ex: toast de chargement)
  persistToDb?: boolean;
  playSound?: boolean;
  notifyIfHidden?: boolean;
  bypassPrefs?: boolean;
  deduplicateMs?: number;
  source?: string;
}

export const HUB_STORAGE_KEY = "dawjang_notifications_hub_v3";
export const NOTIFICATION_PREFS_CACHE_KEY = "dawjang_notification_prefs_v1";

export interface NotificationPrefsSnapshot {
  notify_revision_reminders: boolean;
  notify_new_qcm: boolean;
  notify_flashcard_alerts: boolean;
  notify_weekly_results: boolean;
  notify_subscription_alerts: boolean;
}

export function cacheNotificationPrefs(prefs: Partial<NotificationPrefsSnapshot>) {
  try {
    const prev = readCachedNotificationPrefs();
    localStorage.setItem(
      NOTIFICATION_PREFS_CACHE_KEY,
      JSON.stringify({ ...prev, ...prefs })
    );
  } catch {
    // ignore
  }
}

export function readCachedNotificationPrefs(): NotificationPrefsSnapshot {
  const defaults: NotificationPrefsSnapshot = {
    notify_revision_reminders: true,
    notify_new_qcm: true,
    notify_flashcard_alerts: true,
    notify_weekly_results: true,
    notify_subscription_alerts: true,
  };
  try {
    const raw = localStorage.getItem(NOTIFICATION_PREFS_CACHE_KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
}
const LEGACY_STORAGE_KEY = "hippocampus_notifications_center_v2";
const MAX_STORED_NOTIFICATIONS = 60;

export const HUB_PUSH_EVENT = "dawjang:notification-pushed";
export const HUB_UPDATE_EVENT = "dawjang:notification-updated";
export const HUB_DISMISS_EVENT = "dawjang:notification-dismissed";
export const HUB_STORE_SYNC_EVENT = "dawjang:notification-store-sync";

const recentSignatures = new Map<string, number>();

export function inferCategoryAndTone(
  title: string,
  message: string,
  explicitTone?: NotificationTone,
  explicitCategory?: NotificationCategory
): { category: NotificationCategory; tone: NotificationTone } {
  const combined = `${title} ${message}`.toLowerCase();

  let tone: NotificationTone = explicitTone || "default";
  if (!explicitTone) {
    if (/erreur|impossible|invalide|échec|refusé|manquant|illisible|alerte|hors-ligne|interromp/.test(combined)) {
      tone = "error";
    } else if (/lv\.|palier|médaille|badge|xp|victoire|carte débloquée|rang/.test(combined)) {
      tone = "xp";
    } else if (/synthèse|résumé|génér|examen blanc|ia |sonnet|gemini|audit|flashcard/.test(combined)) {
      tone = "ai";
    } else if (/attention|avertissement|doublon|limite|supprimé|retiré|purgé|réinitialisé/.test(combined)) {
      tone = "warning";
    } else if (/enregistré|succès|prêt|créé|validé|activé|mis à jour|restauré|téléchargé|copié|rejoint/.test(combined)) {
      tone = "success";
    } else {
      tone = "info";
    }
  }

  let category: NotificationCategory = explicitCategory || "system";
  if (!explicitCategory) {
    if (tone === "error") {
      category = "alert";
    } else if (tone === "xp" || /lv\.|palier|médaille|badge|xp|duel|arène|carte/.test(combined)) {
      category = "gamification";
    } else if (/synthèse|résumé|examen blanc|génér|ia |audit/.test(combined)) {
      category = "ai";
    } else if (/qcm|flashcard|révision|cours|bibliothèque|rappel|épreuve|ecos/.test(combined)) {
      category = "study";
    } else {
      category = "system";
    }
  }

  return { category, tone };
}

export function formatRelativeNotificationTime(timestamp?: number, fallback?: string): string {
  if (!timestamp || !Number.isFinite(timestamp)) return fallback || "Aujourd'hui";
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "À l'instant";
  if (diffSec < 3600) return `Il y a ${Math.floor(diffSec / 60)} min`;
  if (diffSec < 86400) {
    return new Date(timestamp).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  if (diffSec < 172800) return "Hier";
  return new Date(timestamp).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
  });
}

function migrateLegacyIfNeeded(): DawJangNotification[] {
  try {
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacyRaw) return [];
    const parsed = JSON.parse(legacyRaw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return parsed.slice(0, 40).map((item: any, idx: number) => {
      const title = String(item?.title || "Notification DawJang");
      const message = String(item?.message || "");
      const inferred = inferCategoryAndTone(title, message);
      return {
        id: String(item?.id || `migrated-${now}-${idx}`),
        title,
        message,
        category: inferred.category,
        tone: inferred.tone,
        createdAt: String(item?.createdAt || "Récent"),
        timestamp: now - idx * 60000,
        read: Boolean(item?.read),
        link: item?.link,
      };
    });
  } catch {
    return [];
  }
}

export function readStoredNotifications(): DawJangNotification[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HUB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    const migrated = migrateLegacyIfNeeded();
    if (migrated.length > 0) {
      localStorage.setItem(HUB_STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
    const welcome: DawJangNotification[] = [
      {
        id: "dawjang-welcome-hub",
        title: "Centre d'activité DawJang actif",
        message:
          "Vos synthèses, examens blancs, rappels de flashcards et paliers LV. apparaissent ici en temps réel.",
        category: "system",
        tone: "info",
        createdAt: "Aujourd'hui",
        timestamp: Date.now(),
        read: false,
      },
    ];
    localStorage.setItem(HUB_STORAGE_KEY, JSON.stringify(welcome));
    return welcome;
  } catch {
    return [];
  }
}

export function writeStoredNotifications(list: DawJangNotification[]) {
  if (typeof window === "undefined") return;
  try {
    const compact = list.slice(0, MAX_STORED_NOTIFICATIONS).map(({ action: _fn, ...serializable }) => serializable);
    localStorage.setItem(HUB_STORAGE_KEY, JSON.stringify(compact));
    window.dispatchEvent(new CustomEvent(HUB_STORE_SYNC_EVENT));
  } catch {
    // Ignore quota localStorage
  }
}

function playSubtleFeedbackSound(tone: NotificationTone) {
  try {
    const profile = getSavedStudentProfile();
    if (profile.soundEffects === false) return;
    if (tone === "error") uiAudio.playError();
    else if (tone === "xp" || tone === "ai") uiAudio.playSuccessChime();
    else if (tone === "success" || tone === "warning") uiAudio.playNotificationPing();
  } catch {
    // Ignore Web Audio restriction avant interaction utilisateur
  }
}

async function persistNotificationToSupabase(notif: DawJangNotification) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await untypedTable("notifications").insert({
      user_id: user.id,
      title: notif.title,
      message: notif.message,
      type: notif.tone,
      category: notif.category,
      link: notif.link || null,
      action_label: notif.actionLabel || null,
      read: false,
    });
  } catch {
    // Échec silencieux si hors-ligne ou colonne non migrée
  }
}

export function emitAppNotification(opts: NotifyOptions): string {
  const title = String(opts.title || "").trim() || "Notification DawJang";
  const message = String(opts.description || "").trim();
  const { category, tone } = inferCategoryAndTone(title, message, opts.tone, opts.category);

  const dedupWindow = opts.deduplicateMs ?? 2400;
  const sig = `${tone}::${title}::${message}`;
  const now = Date.now();
  const prevTs = recentSignatures.get(sig);
  if (!opts.id && dedupWindow > 0 && prevTs && now - prevTs < dedupWindow) {
    return `dedup-${prevTs}`;
  }
  recentSignatures.set(sig, now);
  if (recentSignatures.size > 40) {
    const oldestKey = recentSignatures.keys().next().value;
    if (oldestKey) recentSignatures.delete(oldestKey);
  }

  const id = opts.id || `dj-notif-${now}-${Math.random().toString(36).slice(2, 6)}`;
  const link = opts.link || opts.action?.to;
  const actionLabel = opts.action?.label;

  const isLongOrError = tone === "error" || message.length > 110;
  const durationMs =
    opts.durationMs ?? (tone === "loading" ? 15000 : isLongOrError ? 7200 : 4800);

  const item: DawJangNotification = {
    id,
    title,
    message,
    category,
    tone,
    createdAt: new Date(now).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    timestamp: now,
    read: false,
    link,
    actionLabel,
    action: opts.action,
    copyText: opts.copyText,
    durationMs,
    source: opts.source,
  };

  // 1. Archive dans le Centre de notifications (cloche)
  if (!opts.skipCenter && tone !== "loading") {
    const current = readStoredNotifications();
    const withoutDup = current.filter((n) => n.id !== id);
    writeStoredNotifications([item, ...withoutDup]);
  }

  // 2. Diffuse vers le DawJangToaster flottant
  if (typeof window !== "undefined" && !opts.silentToast) {
    window.dispatchEvent(new CustomEvent(HUB_PUSH_EVENT, { detail: item }));
  }

  // 3. Feedback audio subtil si activé
  if (opts.playSound && !opts.silentToast) {
    playSubtleFeedbackSound(tone);
  }

  // 4. Persistance optionnelle dans Supabase
  if (opts.persistToDb) {
    void persistNotificationToSupabase(item);
  }

  // 5. Relais discret vers l'OS/PWA uniquement si l'onglet est masqué
  if (opts.notifyIfHidden) {
    notifyBackgroundIfHidden(item.title, item.message, item.link);
  }

  return id;
}

export function updateAppNotification(id: string, patch: Partial<NotifyOptions>) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(HUB_UPDATE_EVENT, { detail: { id, patch } }));
}

export function dismissAppNotification(id?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(HUB_DISMISS_EVENT, { detail: { id } }));
}

/**
 * API sémantique concise à utiliser dans toute l'application DawJang :
 *   notify.aiReady("Examen blanc prêt", "15 QCM vérifiés par Sonnet 4.6", { label: "Ouvrir", to: "/examen-blanc" })
 */
export const notify = {
  push: emitAppNotification,
  update: updateAppNotification,
  dismiss: dismissAppNotification,
  success: (title: string, description?: string, extra?: Partial<NotifyOptions>) =>
    emitAppNotification({ title, description, tone: "success", ...extra }),
  info: (title: string, description?: string, extra?: Partial<NotifyOptions>) =>
    emitAppNotification({ title, description, tone: "info", ...extra }),
  warning: (title: string, description?: string, extra?: Partial<NotifyOptions>) =>
    emitAppNotification({ title, description, tone: "warning", ...extra }),
  error: (title: string, description?: string, extra?: Partial<NotifyOptions>) =>
    emitAppNotification({ title, description, tone: "error", category: "alert", ...extra }),
  loading: (title: string, description?: string, extra?: Partial<NotifyOptions>) =>
    emitAppNotification({ title, description, tone: "loading", skipCenter: true, ...extra }),
  aiReady: (
    title: string,
    description: string,
    action?: NotificationAction,
    extra?: Partial<NotifyOptions>
  ) => {
    const prefs = readCachedNotificationPrefs();
    if (!extra?.bypassPrefs && prefs.notify_new_qcm === false) return "";
    return emitAppNotification({
      title,
      description,
      category: "ai",
      tone: "ai",
      action,
      playSound: true,
      persistToDb: true,
      notifyIfHidden: true,
      ...extra,
    });
  },
  reminder: (
    title: string,
    description: string,
    action?: NotificationAction,
    extra?: Partial<NotifyOptions>
  ) => {
    const prefs = readCachedNotificationPrefs();
    if (
      !extra?.bypassPrefs &&
      prefs.notify_revision_reminders === false &&
      prefs.notify_flashcard_alerts === false
    ) {
      return "";
    }
    return emitAppNotification({
      title,
      description,
      category: "study",
      tone: "info",
      action,
      playSound: true,
      notifyIfHidden: true,
      ...extra,
    });
  },
  xp: (title: string, description: string, extra?: Partial<NotifyOptions>) =>
    emitAppNotification({
      title,
      description,
      category: "gamification",
      tone: "xp",
      playSound: true,
      ...extra,
    }),
};
```

## `src/lib/notifications.ts` (95 lignes)

```ts
// src/lib/notifications.ts
// Relais système / PWA DawJang (utilisé uniquement en arrière-plan quand l'onglet n'est pas visible)

export type SystemNotificationPermission =
  | "granted"
  | "denied"
  | "default"
  | "unsupported";

export function getNotificationPermissionStatus(): SystemNotificationPermission {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;

  try {
    const result = await Notification.requestPermission();
    return result === "granted";
  } catch {
    return false;
  }
}

export async function sendLocalNotification(
  title: string,
  body: string,
  icon?: string,
  url?: string
): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const targetUrl = url || "/dashboard";
  const resolvedIcon = icon || "/pwa-192x192.png";
  const options: NotificationOptions = {
    body,
    icon: resolvedIcon,
    badge: "/pwa-192x192.png",
    tag: `dawjang-${Date.now()}`,
    data: { url: targetUrl },
  };

  // 1. Priorité au Service Worker (obligatoire sur mobile/PWA et affiche l'app DawJang)
  if ("serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && "showNotification" in reg) {
        await reg.showNotification(title, options);
        return;
      }
    } catch {
      // Poursuit sur le repli desktop ci-dessous
    }
  }

  // 2. Repli desktop (notamment en dev local sans Service Worker actif)
  try {
    const notif = new Notification(title, options);
    notif.onclick = () => {
      try {
        window.focus();
        if (targetUrl.startsWith("http")) {
          window.open(targetUrl, "_blank", "noopener,noreferrer");
        } else {
          window.location.href = targetUrl;
        }
      } finally {
        notif.close();
      }
    };
  } catch (err) {
    console.warn("[DawJang Notifications] Relais système indisponible:", err);
  }
}

/**
 * Déclenche une bannière OS/PWA DawJang UNIQUEMENT si l'utilisateur a changé d'onglet
 * ou réduit l'application (évite le doublon avec la carte flottante DawJang à l'écran).
 */
export function notifyBackgroundIfHidden(
  title: string,
  body: string,
  url?: string
): void {
  if (typeof document === "undefined" || !document.hidden) return;
  if (getNotificationPermissionStatus() !== "granted") return;
  void sendLocalNotification(title, body, undefined, url);
}
```

## `src/utils/audio.ts` (332 lignes)

```ts
// Premium Web Audio API synthesizer for luxury UI haptic sound effects
class AudioEffects {
  private ctx: AudioContext | null = null;

  private init() {
    if (!this.ctx) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // Organic, woody low-frequency click
  playSoftClick() {
    try {
      this.init();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'sine';
      // Fast exponential pitch drop to mimic solid physical feedback
      osc.frequency.setValueAtTime(140, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + 0.05);

      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.05);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.06);
    } catch (e) {
      console.warn("Web Audio API not allowed or failed to play soft click.", e);
    }
  }

  playClick() {
    this.playSoftClick();
  }

  // Soft lowpass filtered white noise sweep mimicking a physical smooth slide
  playDrawerSlide() {
    try {
      this.init();
      if (!this.ctx) return;

      const bufferSize = this.ctx.sampleRate * 0.18; // 180ms
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);

      // Fill buffer with white noise
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(450, this.ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(150, this.ctx.currentTime + 0.18);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.02, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.18);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      noise.start();
    } catch (e) {
      console.warn("Failed to play drawer slide audio.", e);
    }
  }

  // Sparkling celestial success chime (triad chord with delayed release)
  playSuccessChime() {
    try {
      this.init();
      if (!this.ctx) return;

      const baseFrequencies = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5 (C-major triad chord)
      const now = this.ctx.currentTime;

      baseFrequencies.forEach((freq, index) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.type = 'triangle'; // Pure, warm voice
        osc.frequency.setValueAtTime(freq, now + index * 0.04); // Staggered arpeggio entry

        // Shimmer reverb effect
        gain.gain.setValueAtTime(0.0, now);
        gain.gain.linearRampToValueAtTime(0.08, now + index * 0.04 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + index * 0.04 + 0.6);

        osc.start(now + index * 0.04);
        osc.stop(now + index * 0.04 + 0.65);
      });
    } catch (e) {
      console.warn("Failed to play success chime.", e);
    }
  }

  // Alias for backward compatibility — most call sites use playSuccess()
  playSuccess() {
    this.playSuccessChime();
  }

  // Soft pop sound for toggles (e.g., ThemeToggle)
  playToggle() {
    try {
      this.init();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(800, this.ctx.currentTime + 0.05);

      gain.gain.setValueAtTime(0.05, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.08);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.1);
    } catch (e) {
      console.warn("Failed to play toggle sound.", e);
    }
  }

  // Bright, short ping for notifications opening
  playNotificationPing() {
    try {
      this.init();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, this.ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(1760, this.ctx.currentTime + 0.02); // A6

      gain.gain.setValueAtTime(0.0, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.06, this.ctx.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.35);
    } catch (e) {
      console.warn("Failed to play notification ping.", e);
    }
  }

  // Deep, muffled thud for errors
  playError() {
    try {
      this.init();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'square';
      osc.frequency.setValueAtTime(100, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.2);
    } catch (e) {
      console.warn("Failed to play error sound.", e);
    }
  }

  // ----------------------------------------------------
  // ADVANCED BINAURAL BEATS FOR FLOW STATE
  // ----------------------------------------------------
  private binauralNodes: {
    oscL: OscillatorNode;
    oscR: OscillatorNode;
    gainL: GainNode;
    gainR: GainNode;
  } | null = null;

  startBinauralBeats() {
    try {
      this.init();
      if (!this.ctx) return;
      if (this.binauralNodes) return; // Already running

      const oscL = this.ctx.createOscillator();
      const oscR = this.ctx.createOscillator();
      const gainL = this.ctx.createGain();
      const gainR = this.ctx.createGain();

      oscL.type = 'sine';
      oscR.type = 'sine';

      // 10Hz Binaural delta/alpha focus gap (200Hz Left / 210Hz Right)
      oscL.frequency.setValueAtTime(200, this.ctx.currentTime);
      oscR.frequency.setValueAtTime(210, this.ctx.currentTime);

      // Low volume for gentle background focus
      gainL.gain.setValueAtTime(0.015, this.ctx.currentTime);
      gainR.gain.setValueAtTime(0.015, this.ctx.currentTime);

      // Panning left and right channel safely
      if (this.ctx.createStereoPanner) {
        const panL = this.ctx.createStereoPanner();
        panL.pan.setValueAtTime(-1, this.ctx.currentTime);
        const panR = this.ctx.createStereoPanner();
        panR.pan.setValueAtTime(1, this.ctx.currentTime);

        oscL.connect(gainL);
        gainL.connect(panL);
        panL.connect(this.ctx.destination);

        oscR.connect(gainR);
        gainR.connect(panR);
        panR.connect(this.ctx.destination);
      } else {
        // Fallback for mono compatibility
        oscL.connect(gainL).connect(this.ctx.destination);
        oscR.connect(gainR).connect(this.ctx.destination);
      }

      oscL.start();
      oscR.start();

      this.binauralNodes = { oscL, oscR, gainL, gainR };
    } catch (e) {
      console.warn("Failed to initiate Binaural Beats.", e);
    }
  }

  stopBinauralBeats() {
    if (!this.binauralNodes) return;
    try {
      this.binauralNodes.oscL.stop();
      this.binauralNodes.oscR.stop();
    } catch (e) {
      console.warn("Error stopping binaural beats", e);
    }
    this.binauralNodes = null;
  }

  // ----------------------------------------------------
  // IMMERSIVE HEARTBEAT LOOP FOR HIGH PRESSURE ECOS
  // ----------------------------------------------------
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private heartbeatInterval: any = null;

  startHeartbeatLoop(bpm: number, onBeat?: () => void) {
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    
    const playBeat = () => {
      try {
        this.init();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        
        // --- Lub (Sys) ---
        const osc1 = this.ctx.createOscillator();
        const gain1 = this.ctx.createGain();
        osc1.connect(gain1).connect(this.ctx.destination);
        osc1.frequency.setValueAtTime(55, now);
        osc1.frequency.exponentialRampToValueAtTime(10, now + 0.1);
        gain1.gain.setValueAtTime(0.35, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc1.start(now);
        osc1.stop(now + 0.12);

        // --- Dub (Dia) ---
        const osc2 = this.ctx.createOscillator();
        const gain2 = this.ctx.createGain();
        osc2.connect(gain2).connect(this.ctx.destination);
        osc2.frequency.setValueAtTime(45, now + 0.15);
        osc2.frequency.exponentialRampToValueAtTime(10, now + 0.28);
        gain2.gain.setValueAtTime(0.25, now + 0.15);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc2.start(now + 0.15);
        osc2.stop(now + 0.3);

        if (onBeat) onBeat();
      } catch (e) {
        console.warn("Heartbeat loop error", e);
      }
    };

    // First beat triggers instantly
    playBeat();

    const intervalMs = (60 / bpm) * 1000;
    this.heartbeatInterval = setInterval(playBeat, intervalMs);
  }

  stopHeartbeatLoop() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }
}

export const uiAudio = new AudioEffects();
```

## `src/integrations/supabase/client.ts` (97 lignes)

```ts
// This file is automatically generated. Do not edit it directly.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Fail fast if required env vars are missing (prevents silent runtime errors)
if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  throw new Error(
    "Missing Supabase environment variables. " +
    "Ensure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are set in your .env file."
  );
}

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

const EFFECTIVE_SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? `${window.location.origin}/supabase-proxy`
    : SUPABASE_URL;

export const supabase = createClient<Database>(EFFECTIVE_SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: localStorage,
    storageKey: "sb-vhzdbhdyytvaipkbcsvs-auth-token",
    persistSession: true,
    autoRefreshToken: true,
  },
  ...(import.meta.env.DEV
    ? {
        global: {
          fetch: (input: RequestInfo | URL, init?: RequestInit) =>
            fetch(input, { ...init, credentials: "omit" }),
        },
      }
    : {}),
});

// Sécurité et Résilience Globale des Edge Functions
// Prévient les erreurs "Failed to send a request to the Edge Function"
// et assure la continuité de service en mode hors-ligne / fallback local.
const originalInvoke = supabase.functions.invoke.bind(supabase.functions);

supabase.functions.invoke = async function (functionName: string, options?: any) {
  // 1. Fonctions d'orchestration non déployées sur le backend distant
  if (functionName === "qcm-session") {
    const action = options?.body?.action;
    try {
      if (action === "getQuizzes" || action === "list") {
        const { data } = await supabase
          .from("qcm_sessions" as any)
          .select("*")
          .order("created_at", { ascending: false });
        return { data: data || [], error: null };
      }
      if (action === "getQuizById") {
        const { data, error } = await supabase
          .from("qcm_sessions" as any)
          .select("*")
          .eq("id", options?.body?.quizId)
          .single();
        return { data, error };
      }
      return {
        data: null,
        error: new Error(`Action qcm-session non prise en charge : ${String(action)}`),
      };
    } catch (error) {
      return { data: null, error };
    }
  }

  // 2. Exécution avec interception des rejets réseau (FunctionsFetchError)
  try {
    const response = await originalInvoke(functionName, options);
    return response;
  } catch (err: any) {
    console.warn(
      `[Supabase Edge Resilience] Interception sécurisée pour "${functionName}":`,
      err?.message || err
    );
    return {
      data: null,
      error: {
        name: "FunctionsFetchError",
        message:
          "Le service Edge Function est momentanément inaccessible. Le moteur autonome local prend le relais.",
        context: err?.context || null,
      },
    };
  }
};
```

## `src/integrations/supabase/types.ts` (1055 lignes)

```ts
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      community_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_cases: {
        Row: {
          id: string
          date_for: string
          title: string
          content: string
          questions: Json
          created_at: string
        }
        Insert: {
          id?: string
          date_for: string
          title: string
          content: string
          questions: Json
          created_at?: string
        }
        Update: {
          id?: string
          date_for?: string
          title?: string
          content?: string
          questions?: Json
          created_at?: string
        }
        Relationships: []
      }
      daily_case_results: {
        Row: {
          id: string
          user_id: string
          case_id: string
          score: number
          time_taken_seconds: number
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          case_id: string
          score: number
          time_taken_seconds: number
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          case_id?: string
          score?: number
          time_taken_seconds?: number
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_case_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_case_results_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "daily_cases"
            referencedColumns: ["id"]
          }
        ]
      }
      courses: {
        Row: {
          content: string
          created_at: string
          file_name: string | null
          id: string
          title: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          file_name?: string | null
          id?: string
          title: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          file_name?: string | null
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      duel_answers: {
        Row: {
          answer: string
          created_at: string
          duel_id: string
          id: string
          is_correct: boolean
          question_index: number
          time_taken_ms: number
          user_id: string
        }
        Insert: {
          answer: string
          created_at?: string
          duel_id: string
          id?: string
          is_correct?: boolean
          question_index: number
          time_taken_ms?: number
          user_id: string
        }
        Update: {
          answer?: string
          created_at?: string
          duel_id?: string
          id?: string
          is_correct?: boolean
          question_index?: number
          time_taken_ms?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "duel_answers_duel_id_fkey"
            columns: ["duel_id"]
            isOneToOne: false
            referencedRelation: "duels"
            referencedColumns: ["id"]
          },
        ]
      }
      duels: {
        Row: {
          completed_at: string | null
          created_at: string
          creator_id: string
          creator_score: number | null
          current_question_index: number | null
          id: string
          invite_code: string
          opponent_id: string | null
          opponent_score: number | null
          qcm_session_id: string | null
          question_count: number
          questions: Json
          source_type: string
          started_at: string | null
          status: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          creator_id: string
          creator_score?: number | null
          current_question_index?: number | null
          id?: string
          invite_code: string
          opponent_id?: string | null
          opponent_score?: number | null
          qcm_session_id?: string | null
          question_count?: number
          questions?: Json
          source_type?: string
          started_at?: string | null
          status?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          creator_id?: string
          creator_score?: number | null
          current_question_index?: number | null
          id?: string
          invite_code?: string
          opponent_id?: string | null
          opponent_score?: number | null
          qcm_session_id?: string | null
          question_count?: number
          questions?: Json
          source_type?: string
          started_at?: string | null
          status?: string
        }
        Relationships: []
      }
      edge_diagnostics: {
        Row: {
          created_at: string
          duration_ms: number | null
          error: string | null
          function_name: string
          id: string
          request_payload: Json | null
          response_payload: Json | null
          status: number | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          duration_ms?: number | null
          error?: string | null
          function_name: string
          id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          status?: number | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          error?: string | null
          function_name?: string
          id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          status?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      flashcards: {
        Row: {
          answer: string
          course_id: string
          created_at: string
          ease_factor: number
          id: string
          interval: number
          next_review: string
          question: string
          repetitions: number
          user_id: string
        }
        Insert: {
          answer: string
          course_id: string
          created_at?: string
          ease_factor?: number
          id?: string
          interval?: number
          next_review?: string
          question: string
          repetitions?: number
          user_id: string
        }
        Update: {
          answer?: string
          course_id?: string
          created_at?: string
          ease_factor?: number
          id?: string
          interval?: number
          next_review?: string
          question?: string
          repetitions?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcards_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          credits: number | null
          first_name: string | null
          id: string
          name: string | null
          plan: string | null
          plan_expires_at: string | null
          plan_updated_at: string | null
          student_number: string | null
          university: string | null
          year_of_study: string | null
        }
        Insert: {
          avatar_url?: string | null
          credits?: number | null
          first_name?: string | null
          id: string
          name?: string | null
          plan?: string | null
          plan_expires_at?: string | null
          plan_updated_at?: string | null
          student_number?: string | null
          university?: string | null
          year_of_study?: string | null
        }
        Update: {
          avatar_url?: string | null
          credits?: number | null
          first_name?: string | null
          id?: string
          name?: string | null
          plan?: string | null
          plan_expires_at?: string | null
          plan_updated_at?: string | null
          student_number?: string | null
          university?: string | null
          year_of_study?: string | null
        }
        Relationships: []
      }
      sessions_qcm: {
        Row: {
          created_at: string
          id: string
          parameters: Json
          qcm_base_id: string
          questions: Json
          score: number | null
          session_ended: string | null
          session_started: string
          status: string
          time_elapsed: number | null
          unique_hash: string
          updated_at: string
          user_answers: Json | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          parameters?: Json
          qcm_base_id: string
          questions: Json
          score?: number | null
          session_ended?: string | null
          session_started?: string
          status?: string
          time_elapsed?: number | null
          unique_hash: string
          updated_at?: string
          user_answers?: Json | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          parameters?: Json
          qcm_base_id?: string
          questions?: Json
          score?: number | null
          session_ended?: string | null
          session_started?: string
          status?: string
          time_elapsed?: number | null
          unique_hash?: string
          updated_at?: string
          user_answers?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      qcm_sessions: {
        Row: {
          ai_model: string | null
          answers: Json | null
          completed_at: string | null
          course_id: string
          created_at: string
          id: string
          metadata: Json | null
          question_count: number
          question_type: string | null
          questions: Json
          score: number | null
          status: string
          time_elapsed: number | null
          title: string
          total_questions: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          ai_model?: string | null
          answers?: Json | null
          completed_at?: string | null
          course_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          question_count?: number
          question_type?: string | null
          questions?: Json
          score?: number | null
          status?: string
          time_elapsed?: number | null
          title: string
          total_questions?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_model?: string | null
          answers?: Json | null
          completed_at?: string | null
          course_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          question_count?: number
          question_type?: string | null
          questions?: Json
          score?: number | null
          status?: string
          time_elapsed?: number | null
          title?: string
          total_questions?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "qcm_sessions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_likes: {
        Row: {
          created_at: string
          id: string
          shared_quiz_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          shared_quiz_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          shared_quiz_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_likes_shared_quiz_id_fkey"
            columns: ["shared_quiz_id"]
            isOneToOne: false
            referencedRelation: "shared_quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_results: {
        Row: {
          answers: Json
          course_id: string
          created_at: string
          id: string
          score: number
          total_questions: number
          user_id: string
        }
        Insert: {
          answers: Json
          course_id: string
          created_at?: string
          id?: string
          score: number
          total_questions: number
          user_id: string
        }
        Update: {
          answers?: Json
          course_id?: string
          created_at?: string
          id?: string
          score?: number
          total_questions?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_results_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_quizzes: {
        Row: {
          category: string | null
          created_at: string
          id: string
          likes_count: number
          qcm_session_id: string
          question_count: number
          title: string
          user_id: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          id?: string
          likes_count?: number
          qcm_session_id: string
          question_count?: number
          title: string
          user_id: string
        }
        Update: {
          category?: string | null
          created_at?: string
          id?: string
          likes_count?: number
          qcm_session_id?: string
          question_count?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_quizzes_qcm_session_id_fkey"
            columns: ["qcm_session_id"]
            isOneToOne: false
            referencedRelation: "qcm_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      summaries: {
        Row: {
          content: string
          course_id: string | null
          created_at: string
          id: string
          metadata: Json | null
          summary_type: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          content: string
          course_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          summary_type?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          course_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          summary_type?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "summaries_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_id: string
          earned_at: string
          id: string
          user_id: string
        }
        Insert: {
          badge_id: string
          earned_at?: string
          id?: string
          user_id: string
        }
        Update: {
          badge_id?: string
          earned_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_exams: {
        Row: {
          color: string | null
          created_at: string
          exam_date: string
          id: string
          target_score: number | null
          title: string
          user_id: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          exam_date: string
          id?: string
          target_score?: number | null
          title: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          exam_date?: string
          id?: string
          target_score?: number | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      user_gamification: {
        Row: {
          created_at: string
          current_streak: number
          id: string
          last_activity_date: string | null
          level: number
          longest_streak: number
          total_flashcards_reviewed: number
          total_quizzes_completed: number
          updated_at: string
          user_id: string
          xp: number
        }
        Insert: {
          created_at?: string
          current_streak?: number
          id?: string
          last_activity_date?: string | null
          level?: number
          longest_streak?: number
          total_flashcards_reviewed?: number
          total_quizzes_completed?: number
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          created_at?: string
          current_streak?: number
          id?: string
          last_activity_date?: string | null
          level?: number
          longest_streak?: number
          total_flashcards_reviewed?: number
          total_quizzes_completed?: number
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          created_at: string
          font_family: string | null
          id: string
          language: string | null
          notify_flashcard_alerts: boolean | null
          notify_new_qcm: boolean | null
          notify_revision_reminders: boolean | null
          notify_subscription_alerts: boolean | null
          notify_weekly_results: boolean | null
          summary_display: string | null
          text_size: string | null
          theme: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          font_family?: string | null
          id?: string
          language?: string | null
          notify_flashcard_alerts?: boolean | null
          notify_new_qcm?: boolean | null
          notify_revision_reminders?: boolean | null
          notify_subscription_alerts?: boolean | null
          notify_weekly_results?: boolean | null
          summary_display?: string | null
          text_size?: string | null
          theme?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          font_family?: string | null
          id?: string
          language?: string | null
          notify_flashcard_alerts?: boolean | null
          notify_new_qcm?: boolean | null
          notify_revision_reminders?: boolean | null
          notify_subscription_alerts?: boolean | null
          notify_weekly_results?: boolean | null
          summary_display?: string | null
          text_size?: string | null
          theme?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_update_profile: {
        Args: {
          p_credits?: number
          p_first_name?: string
          p_name?: string
          p_plan?: string
          p_student_number?: string
          p_university?: string
          p_user_id: string
          p_year_of_study?: string
        }
        Returns: {
          avatar_url: string | null
          credits: number | null
          first_name: string | null
          id: string
          name: string | null
          plan: string | null
          plan_expires_at: string | null
          plan_updated_at: string | null
          student_number: string | null
          university: string | null
          year_of_study: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      advance_duel_question: { Args: { p_duel_id: string }; Returns: undefined }
      award_badge: { Args: { p_badge_id: string }; Returns: boolean }
      get_duel_by_invite_code: {
        Args: { p_code: string }
        Returns: {
          completed_at: string | null
          created_at: string
          creator_id: string
          creator_score: number | null
          current_question_index: number | null
          id: string
          invite_code: string
          opponent_id: string | null
          opponent_score: number | null
          qcm_session_id: string | null
          question_count: number
          questions: Json
          source_type: string
          started_at: string | null
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "duels"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_leaderboard: {
        Args: { limit_count?: number }
        Returns: {
          avatar_url: string
          current_streak: number
          display_name: string
          level: number
          total_quizzes_completed: number
          user_id: string
          xp: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_user_xp: {
        Args: { p_action_type: string; p_xp_amount: number }
        Returns: undefined
      }
      is_admin: { Args: never; Returns: boolean }
      join_duel_by_invite_code: {
        Args: { p_code: string }
        Returns: {
          completed_at: string | null
          created_at: string
          creator_id: string
          creator_score: number | null
          current_question_index: number | null
          id: string
          invite_code: string
          opponent_id: string | null
          opponent_score: number | null
          qcm_session_id: string | null
          question_count: number
          questions: Json
          source_type: string
          started_at: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "duels"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      log_duel_question_integrity_error: {
        Args: { p_duel_id: string; p_error: string; p_payload?: Json }
        Returns: undefined
      }
      record_gamification_activity: {
        Args: { p_action_type: string }
        Returns: undefined
      }
      submit_duel_answer: {
        Args: {
          p_answer: string
          p_duel_id: string
          p_question_index: number
          p_time_taken_ms: number
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
```

## `src/lib/untypedDb.ts` (14 lignes)

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * Client Supabase non typé : à utiliser uniquement pour les tables absentes du schéma
 * généré (types.ts) ou résolues dynamiquement par nom. Centralise l'unique conversion
 * de type au lieu de la disperser dans le code applicatif.
 */
const untypedClient = supabase as unknown as SupabaseClient;

export function untypedTable(name: string) {
  return untypedClient.from(name);
}
```

# Partie 3 — Annexe : Autres composants présents dans src/components/landing/ (non importés actuellement par Landing.tsx)

## `src/components/landing/LandingHeader.tsx` (184 lignes)

```tsx
import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Menu, X, LogIn, LayoutDashboard, LogOut } from "lucide-react";
import HippocampusLogo from "./HippocampusLogo";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";

// ─── LIENS DE NAVIGATION (Alignés sur la Landing Page Index.tsx) ───
const navLinks = [
  { label: "Produit", href: "/#features" },
  { label: "Agent MOR", href: "/#mor" },
  { label: "Tarifs", href: "/pricing", route: true },
];

const LandingHeader = ({ forceSolid = false }: { forceSolid?: boolean }) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => setUser(session?.user ?? null)
    );
    return () => subscription.unsubscribe();
  }, []);

  const handleNavClick = (href: string, route?: boolean) => {
    setIsMobileMenuOpen(false);
    if (route) {
      navigate(href);
      return;
    }
    // Pour les liens d'ancrage (ex: /#features)
    // Si on est déjà sur la landing page, on scrolle directement
    // Sinon, on navigue vers la landing page avec le hash
    if (href.startsWith("/#")) {
      const hash = href.substring(1); // "#features"
      if (location.pathname === "/") {
        const element = document.querySelector(hash);
        if (element) {
          element.scrollIntoView({ behavior: "smooth" });
          return;
        }
      }
      // On n'est pas sur la landing page, on navigue
      navigate(href);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  const solid = isScrolled || forceSolid;

  return (
    <>
      <motion.header
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ type: "spring", stiffness: 100, damping: 20 }}
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
          solid
            ? "bg-[#1A1A1A]/95 backdrop-blur-2xl border-b border-white/10 shadow-[0_4px_30px_rgba(0,0,0,0.15)]"
            : "bg-transparent"
        }`}
      >
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex items-center justify-between h-16 md:h-[4.5rem]">
            
            {/* Logo */}
            <Link to="/" className="flex items-center gap-3 group flex-shrink-0">
              <img src="/favicon.png" alt="Hippocampus Logo" className="w-6 h-6 md:w-7 md:h-7 object-contain transition-transform duration-500 group-hover:rotate-12" />
              <span className={`font-serif font-bold text-lg md:text-xl tracking-tight transition-colors duration-300 ${solid ? 'text-white' : 'text-white'}`}>Hippocampus</span>
            </Link>

            {/* Desktop Nav — Fidèle à la Landing Page */}
            <nav className="hidden md:flex items-center gap-1.5 text-[13px] font-semibold tracking-wide">
              {navLinks.map((link) => (
                <button
                  key={link.href}
                  onClick={() => handleNavClick(link.href, link.route)}
                  className={`px-5 py-2.5 rounded-full transition-all duration-300 ${
                    solid 
                      ? 'text-white/50 hover:text-white hover:bg-white/5' 
                      : 'text-white/50 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {link.label}
                </button>
              ))}
            </nav>

            {/* Desktop Auth Buttons — Fidèles à la Landing Page */}
            <div className="hidden md:flex items-center gap-4 flex-shrink-0">
              {user ? (
                <div className="flex items-center gap-4">
                  <Link to="/dashboard" className="text-sm font-semibold bg-white text-[#1A1A1A] px-5 py-2 rounded-full hover:bg-emerald-50 hover:shadow-[0_0_15px_rgba(255,255,255,0.3)] transition-all duration-300 flex items-center gap-2">
                    <LayoutDashboard className="w-4 h-4" /> Dashboard
                  </Link>
                  <button onClick={handleLogout} className="text-white/40 hover:text-red-400 transition-colors p-2">
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <Link to="/auth" className="text-sm font-medium text-white/50 hover:text-white px-4 py-2 transition-colors duration-300">Connexion</Link>
                  <Link to="/auth" className="text-[13px] font-bold bg-white text-[#1A1A1A] px-6 py-2.5 rounded-full hover:scale-105 transition-transform duration-300 shadow-[0_4px_14px_rgba(255,255,255,0.15)]">
                    Démarrer
                  </Link>
                </>
              )}
            </div>

            {/* Hamburger Mobile */}
            <button
              className="md:hidden p-2 text-white/70 hover:text-white transition-colors outline-none"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            >
              {isMobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>
      </motion.header>

      {/* Menu Mobile — Fidèle à la Landing Page */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="fixed inset-0 z-40 bg-[#1A1A1A]/98 backdrop-blur-2xl pt-32 px-8 flex flex-col md:hidden overflow-y-auto"
          >
            <div className="flex flex-col gap-6 text-center">
              {navLinks.map((link) => (
                <button
                  key={link.href}
                  onClick={() => handleNavClick(link.href, link.route)}
                  className="text-2xl font-serif text-white/80 hover:text-white border-b border-white/10 pb-6 transition-colors"
                >
                  {link.label}
                </button>
              ))}
              {!user ? (
                <div className="mt-8 flex flex-col gap-4">
                  <Link to="/auth" onClick={() => setIsMobileMenuOpen(false)} className="py-4 px-6 rounded-full bg-white/5 text-white flex justify-center items-center font-medium border border-white/10">Se connecter</Link>
                  <Link to="/auth" onClick={() => setIsMobileMenuOpen(false)} className="py-4 px-6 rounded-full bg-white text-[#1A1A1A] flex justify-center items-center font-semibold">Commencer gratuitement</Link>
                </div>
              ) : (
                <div className="mt-8 flex flex-col gap-4">
                  <Link to="/dashboard" onClick={() => setIsMobileMenuOpen(false)} className="py-4 px-6 rounded-full bg-white text-[#1A1A1A] flex justify-center items-center font-semibold">Mon Dashboard</Link>
                  <button onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }} className="py-4 px-6 rounded-full border border-red-500/20 text-red-400 font-medium bg-red-500/5">Déconnexion</button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default LandingHeader;
```

## `src/components/landing/HeroSection.tsx` (97 lignes)

```tsx
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight, Sparkles } from "lucide-react";
import illustHero from "@/assets/landing/illust-hero.png";

const HeroSection = () => {
  return (
    <section className="relative min-h-[85vh] flex items-center justify-center overflow-hidden pt-16 bg-gradient-to-b from-background to-section-alt">
      {/* Subtle warm pattern */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage: `radial-gradient(circle at 1px 1px, hsl(var(--foreground)) 1px, transparent 0)`,
          backgroundSize: "40px 40px",
        }}
      />

      <div className="container relative z-10 px-4 py-12 lg:py-20">
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-center">
          {/* Text */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="text-center lg:text-left space-y-6"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 }}
              className="inline-flex items-center gap-2 bg-accent-warm/10 text-accent-warm px-3 py-1.5 rounded-full text-sm font-medium"
            >
              <Sparkles className="h-4 w-4" />
              Propulsé par l'IA
            </motion.div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground leading-tight">
              Révisez vos cours de médecine{" "}
              <span className="text-accent-warm">intelligemment</span>
            </h1>

            <p className="text-lg text-muted-foreground max-w-lg mx-auto lg:mx-0">
              Uploadez vos cours, notre IA génère des QCM personnalisés.
              Flashcards, révision espacée, assistant IA — tout pour réussir.
            </p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start"
            >
              <Button
                asChild
                size="lg"
                className="bg-foreground text-background hover:bg-foreground/90 h-12 px-6 text-base group"
              >
                <Link to="/auth" className="flex items-center gap-2">
                  Commencer gratuitement
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </Button>
            </motion.div>

            <div className="flex items-center justify-center lg:justify-start gap-6 text-sm text-muted-foreground">
              <span>✓ 100% Gratuit</span>
              <span>✓ +12K Étudiants</span>
              <span>✓ IA avancée</span>
            </div>
          </motion.div>

          {/* Hero illustration */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="flex justify-center"
          >
            <motion.img
              src={illustHero}
              alt="Étudiant en médecine révisant avec Hippocampus"
              width={500}
              height={500}
              className="w-full max-w-[340px] sm:max-w-[420px] lg:max-w-[480px] drop-shadow-xl"
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            />
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
```

## `src/components/landing/StatsSection.tsx` (69 lignes)

```tsx
import { motion, useInView } from "framer-motion";
import { useRef, useState, useEffect } from "react";

const stats = [
  { number: 50000, suffix: "+", label: "QCM Générés" },
  { number: 12000, suffix: "+", label: "Étudiants Actifs" },
  { number: 95, suffix: "%", label: "Taux de Réussite" },
  { number: 4.9, suffix: "/5", label: "Satisfaction" },
];

const AnimatedNumber = ({ value, suffix, inView }: { value: number; suffix: string; inView: boolean }) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const steps = 60;
    const increment = value / steps;
    let current = 0;
    const timer = setInterval(() => {
      current += increment;
      if (current >= value) {
        setDisplayValue(value);
        clearInterval(timer);
      } else {
        setDisplayValue(Math.floor(current * 10) / 10);
      }
    }, 2000 / steps);
    return () => clearInterval(timer);
  }, [value, inView]);

  const formatted = value >= 1000
    ? `${Math.floor(displayValue / 1000)}K`
    : value < 10
      ? displayValue.toFixed(1)
      : Math.floor(displayValue);

  return <span>{formatted}{suffix}</span>;
};

const StatsSection = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-100px" });

  return (
    <section className="py-12 bg-section-dark" ref={ref}>
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 max-w-4xl mx-auto">
          {stats.map((stat, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.5, delay: i * 0.1 }}
              className="text-center"
            >
              <div className="text-3xl lg:text-4xl font-bold text-accent-warm">
                <AnimatedNumber value={stat.number} suffix={stat.suffix} inView={isInView} />
              </div>
              <div className="text-section-dark-foreground/60 text-sm mt-1">{stat.label}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default StatsSection;
```

## `src/components/landing/FeaturesSection.tsx` (95 lignes)

```tsx
import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import illustUpload from "@/assets/landing/illust-upload.png";
import illustAiQuiz from "@/assets/landing/illust-ai-quiz.png";
import illustFlashcards from "@/assets/landing/illust-flashcards.png";
import illustStats from "@/assets/landing/illust-stats.png";
import illustMor from "@/assets/landing/illust-mor.png";
import illustSuccess from "@/assets/landing/illust-success.png";

const features = [
  {
    image: illustUpload,
    title: "Importez vos cours",
    description: "Uploadez vos PDF ou collez votre texte. L'IA extrait automatiquement le contenu pertinent.",
  },
  {
    image: illustAiQuiz,
    title: "QCM générés par IA",
    description: "Des questions variées : QCM classiques, élection, censure, cas cliniques, Vrai/Faux.",
  },
  {
    image: illustFlashcards,
    title: "Flashcards intelligentes",
    description: "Des cartes de révision générées à partir de vos erreurs pour une mémorisation efficace.",
  },
  {
    image: illustMor,
    title: "Assistant MOR",
    description: "Un tuteur IA disponible 24/7 pour expliquer vos erreurs et approfondir les concepts.",
  },
  {
    image: illustStats,
    title: "Suivi de progression",
    description: "Statistiques détaillées pour visualiser votre évolution et cibler vos lacunes.",
  },
  {
    image: illustSuccess,
    title: "Résumés de cours",
    description: "L'IA génère des résumés structurés de vos cours pour réviser l'essentiel rapidement.",
  },
];

const FeaturesSection = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section id="features" className="py-20 relative overflow-hidden" ref={ref}>
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.5 }}
          className="text-center mb-14"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-3">
            Tout pour <span className="text-accent-warm">réussir</span>
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto">
            Des outils conçus pour les étudiants en médecine et sciences de la santé
          </p>
        </motion.div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {features.map((f, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 25 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              whileHover={{ y: -5, transition: { duration: 0.2 } }}
              className="group"
            >
              <div className="bg-card rounded-2xl p-6 border border-border hover:border-accent-warm/40 shadow-sm hover:shadow-md transition-all duration-300 text-center h-full">
                <img
                  src={f.image}
                  alt={f.title}
                  loading="lazy"
                  width={120}
                  height={120}
                  className="w-24 h-24 mx-auto mb-4 object-contain"
                />
                <h3 className="text-lg font-bold text-foreground mb-2">{f.title}</h3>
                <p className="text-muted-foreground text-sm leading-relaxed">{f.description}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FeaturesSection;
```

## `src/components/landing/HowItWorksSection.tsx` (62 lignes)

```tsx
import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { Upload, Sparkles, CheckCircle, TrendingUp } from "lucide-react";

const steps = [
  { number: "1", icon: Upload, title: "Uploadez", desc: "Importez votre cours (PDF, texte)" },
  { number: "2", icon: Sparkles, title: "L'IA génère", desc: "Des QCM adaptés à votre contenu" },
  { number: "3", icon: CheckCircle, title: "Révisez", desc: "Testez-vous et comprenez vos erreurs" },
  { number: "4", icon: TrendingUp, title: "Progressez", desc: "Suivez vos stats et améliorez-vous" },
];

const HowItWorksSection = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section id="how-it-works" className="py-20 bg-section-alt" ref={ref}>
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          className="text-center mb-14"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-3">
            Comment ça <span className="text-accent-warm">marche ?</span>
          </h2>
          <p className="text-muted-foreground">4 étapes simples pour réussir vos révisions</p>
        </motion.div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 max-w-4xl mx-auto relative">
          {/* Connection line desktop */}
          <div className="hidden lg:block absolute top-10 left-[15%] right-[15%] h-0.5 bg-border" />

          {steps.map((step, i) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: 0.1 + i * 0.1 }}
                className="text-center relative"
              >
                <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-section-dark flex items-center justify-center relative">
                  <Icon className="h-8 w-8 text-accent-warm" />
                  <span className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-accent-warm text-accent-warm-foreground text-xs font-bold flex items-center justify-center">
                    {step.number}
                  </span>
                </div>
                <h3 className="font-bold text-foreground mb-1">{step.title}</h3>
                <p className="text-muted-foreground text-sm">{step.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default HowItWorksSection;
```

## `src/components/landing/PricingSection.tsx` (151 lignes)

```tsx
// src/components/landing/PricingSection.tsx
// Section tarifaire Landing synchronisée sur la source de vérité unique src/config/pricingCatalog.ts.

import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PlanTierIconBadge } from "@/components/UserAvatar";
import {
  PRICING_CATALOG,
  PRICING_PLAN_CARDS,
  computeSemesterSavings,
  formatXof,
} from "@/config/pricingCatalog";
import { cn } from "@/lib/utils";

const PricingSection = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section
      id="pricing"
      ref={ref}
      className="py-20 bg-[#FAF8F5] dark:bg-[#111110] border-t border-[#E6E1D9] dark:border-white/10"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          className="text-center mb-12 max-w-2xl mx-auto space-y-2.5"
        >
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C96442]">
            GRILLE OFFICIELLE DAWJANG
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#141312] dark:text-[#FAF8F5]">
            Des tarifs clairs, sans surprise.
          </h2>
          <p className="text-[14.5px] text-[#5E5B55] dark:text-white/65">
            Démarrez gratuitement avec le Plan Initié, puis passez à Taoïste ou
            Napoléon via paiement sécurisé Chariow (Wave, Orange Money, Carte).
          </p>
        </motion.div>

        <div className="grid sm:grid-cols-3 gap-5 mb-10">
          {PRICING_PLAN_CARDS.map((card, i) => {
            const monthlyOffer = PRICING_CATALOG[card.monthlySku];
            const semesterSavings =
              card.planCode === "taoiste" || card.planCode === "napoleon"
                ? computeSemesterSavings(card.planCode)
                : null;

            return (
              <motion.div
                key={card.planCode}
                initial={{ opacity: 0, y: 18 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.38, delay: i * 0.07 }}
                className={cn(
                  "rounded-2xl p-6 border flex flex-col justify-between text-left transition-colors",
                  card.imperialDark
                    ? "bg-[#141312] text-[#FAF8F5] border-white/15"
                    : card.featured
                    ? "bg-white dark:bg-[#191816] border-[#C96442] shadow-sm"
                    : "bg-white dark:bg-[#171614] border-[#E6E1D9] dark:border-white/10"
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <PlanTierIconBadge tier={card.tier} size="md" />
                    <span
                      className={cn(
                        "font-mono text-[10px] font-semibold uppercase tracking-wider",
                        card.imperialDark ? "text-amber-300" : "text-[#C96442]"
                      )}
                    >
                      {card.tier}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-serif text-xl font-normal">{card.name}</h3>
                    <p
                      className={cn(
                        "text-[12.5px] mt-0.5",
                        card.imperialDark
                          ? "text-white/65"
                          : "text-[#5E5B55] dark:text-white/65"
                      )}
                    >
                      {card.tagline}
                    </p>
                  </div>

                  <div
                    className={cn(
                      "pt-3 border-t",
                      card.imperialDark
                        ? "border-white/10"
                        : "border-[#ECE7DF] dark:border-white/10"
                    )}
                  >
                    <p className="font-mono text-2xl font-semibold tabular-nums">
                      {monthlyOffer.amountXof === 0
                        ? "0 FCFA"
                        : formatXof(monthlyOffer.amountXof)}
                    </p>
                    <p
                      className={cn(
                        "font-mono text-[11px] mt-0.5",
                        card.imperialDark
                          ? "text-white/60"
                          : "text-muted-foreground"
                      )}
                    >
                      {semesterSavings
                        ? `/ mois · ou ${formatXof(semesterSavings.semesterPriceXof)} / sem. (-${semesterSavings.discountPercent}%)`
                        : "Gratuit · Quotas découverte"}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ delay: 0.25 }}
          className="text-center"
        >
          <Button
            asChild
            size="lg"
            className="rounded-xl bg-[#141312] hover:bg-[#C96442] dark:bg-[#C96442] dark:hover:bg-[#b55535] text-white group"
          >
            <Link to="/tarifs" className="inline-flex items-center gap-2">
              Comparer les formules & tarifs
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </Button>
        </motion.div>
      </div>
    </section>
  );
};

export default PricingSection;
```

## `src/components/landing/TestimonialsSection.tsx` (75 lignes)

```tsx
import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { Star, Quote } from "lucide-react";

const testimonials = [
  {
    name: "Sarah M.",
    role: "4ème année Médecine",
    content: "Hippocampus a révolutionné ma façon d'étudier. Les QCM sont d'une précision incroyable !",
    avatar: "👩‍⚕️",
  },
  {
    name: "Thomas D.",
    role: "Interne en Chirurgie",
    content: "Entre deux gardes, je révise avec les flashcards. L'IA comprend vraiment le contenu médical.",
    avatar: "👨‍⚕️",
  },
  {
    name: "Emma R.",
    role: "5ème année Pharmacie",
    content: "J'ai amélioré mes notes de 15% depuis que j'utilise la plateforme. L'assistant MOR est top !",
    avatar: "👩‍🎓",
  },
];

const TestimonialsSection = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section id="testimonials" className="py-20" ref={ref}>
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          className="text-center mb-12"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-3">
            Ce qu'ils en <span className="text-accent-warm">disent</span>
          </h2>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto">
          {testimonials.map((t, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.5, delay: i * 0.1 }}
              className="bg-card rounded-2xl p-6 border border-border shadow-sm relative"
            >
              <Quote className="absolute top-4 right-4 h-6 w-6 text-muted-foreground/20" />
              <div className="flex gap-1 mb-3">
                {[...Array(5)].map((_, j) => (
                  <Star key={j} className="h-4 w-4 text-star fill-star" />
                ))}
              </div>
              <p className="text-foreground text-sm leading-relaxed mb-4">"{t.content}"</p>
              <div className="flex items-center gap-3 pt-3 border-t border-border">
                <span className="text-2xl">{t.avatar}</span>
                <div>
                  <div className="font-semibold text-foreground text-sm">{t.name}</div>
                  <div className="text-muted-foreground text-xs">{t.role}</div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default TestimonialsSection;
```

## `src/components/landing/FAQSection.tsx` (85 lignes)

```tsx
import { motion, useInView } from "framer-motion";
import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const faqs = [
  {
    q: "Comment fonctionne la génération de QCM par IA ?",
    a: "Notre IA analyse vos documents (PDF, Word, texte) et génère des questions de différents types : QCM classiques, élection, censure et Vrai/Faux, adaptées au niveau d'études en médecine.",
  },
  {
    q: "L'abonnement gratuit a-t-il des limitations ?",
    a: "Le plan gratuit permet 5 QCM par jour avec les fonctionnalités de base. Pour un accès illimité, passez au plan Premium ou Pro.",
  },
  {
    q: "Comment fonctionne l'assistant MOR ?",
    a: "MOR est un tuteur IA 24/7 (plan Premium). Il explique vos erreurs, approfondit les concepts et s'adapte à votre niveau.",
  },
  {
    q: "Puis-je utiliser Hippocampus sur mobile ?",
    a: "Oui ! La plateforme est entièrement responsive et optimisée pour mobile et tablette.",
  },
  {
    q: "Puis-je annuler mon abonnement ?",
    a: "Oui, annulez à tout moment depuis votre espace personnel. Vous conservez l'accès jusqu'à la fin de la période payée.",
  },
];

const FAQSection = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="py-20" ref={ref}>
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          className="text-center mb-12"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-3">
            Questions <span className="text-accent-warm">fréquentes</span>
          </h2>
        </motion.div>

        <div className="max-w-2xl mx-auto">
          <div className="bg-card rounded-2xl border border-border p-2 sm:p-4">
            {faqs.map((faq, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ delay: i * 0.05 }}
                className="border-b border-border last:border-0"
              >
                <button
                  onClick={() => setOpenIndex(openIndex === i ? null : i)}
                  className="w-full py-4 flex items-start justify-between gap-3 text-left"
                >
                  <span className="text-foreground font-medium text-sm">{faq.q}</span>
                  <ChevronDown className={cn(
                    "h-4 w-4 flex-shrink-0 mt-0.5 transition-transform",
                    openIndex === i ? "rotate-180 text-accent-warm" : "text-muted-foreground"
                  )} />
                </button>
                <motion.div
                  initial={false}
                  animate={{ height: openIndex === i ? "auto" : 0, opacity: openIndex === i ? 1 : 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden"
                >
                  <p className="pb-4 text-muted-foreground text-sm leading-relaxed">{faq.a}</p>
                </motion.div>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default FAQSection;
```

## `src/components/landing/CTASection.tsx` (42 lignes)

```tsx
import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

const CTASection = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section className="py-20 bg-section-dark" ref={ref}>
      <div className="container mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          className="text-center max-w-2xl mx-auto"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-section-dark-foreground mb-4">
            Prêt à transformer vos révisions ?
          </h2>
          <p className="text-section-dark-foreground/60 mb-8">
            Rejoignez +12 000 étudiants qui réussissent avec Hippocampus.
          </p>
          <Button
            asChild
            size="lg"
            className="bg-accent-warm text-accent-warm-foreground hover:bg-accent-warm/90 h-12 px-8 text-base group"
          >
            <Link to="/auth" className="flex items-center gap-2">
              Créer mon compte gratuit
              <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </Button>
        </motion.div>
      </div>
    </section>
  );
};

export default CTASection;
```

## `src/components/landing/LandingFooter.tsx` (33 lignes)

```tsx
import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import HippocampusLogo from "./HippocampusLogo";

const LandingFooter = () => {
  return (
    <footer className="bg-section-dark text-section-dark-foreground/70">
      <div className="container mx-auto px-4 py-10">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          {/* Logo */}
          <HippocampusLogo size="sm" variant="white" />

          {/* Links */}
          <nav className="flex flex-wrap items-center justify-center gap-4 text-sm">
            <Link to="/about" className="hover:text-section-dark-foreground transition-colors">À propos</Link>
            <Link to="/terms" className="hover:text-section-dark-foreground transition-colors">CGU</Link>
            <Link to="/privacy" className="hover:text-section-dark-foreground transition-colors">Confidentialité</Link>
            <a href="#faq" className="hover:text-section-dark-foreground transition-colors">FAQ</a>
          </nav>
        </div>

        <div className="mt-6 pt-6 border-t border-section-dark-foreground/10 text-center text-xs text-section-dark-foreground/40">
          <span className="flex items-center justify-center gap-1">
            © 2024 Hippocampus — Fait avec <Heart className="h-3 w-3 text-heart fill-heart" /> pour les étudiants
          </span>
        </div>
      </div>
    </footer>
  );
};

export default LandingFooter;
```

## `src/config/pricingCatalog.ts` (359 lignes)

```ts
// src/config/pricingCatalog.ts
// Source de vérité UNIQUE des tarifs DawJang côté frontend.
// Miroir strict de supabase/functions/_shared/pricing-catalog.ts.
// Aucune donnée de prix n'est jamais envoyée ou décidée par le client lors du paiement.

export type CatalogPlanCode = "gratuit" | "taoiste" | "napoleon" | "credits";
export type CatalogBillingCycle = "free" | "monthly" | "semester" | "one_time";
export type PaidSku =
  | "taoiste_monthly"
  | "taoiste_semester"
  | "napoleon_monthly"
  | "napoleon_semester"
  | "credits_500";
export type CatalogSku = "gratuit" | PaidSku;
export type CatalogBadgeTier = "STD" | "PRO" | "MAJOR";

export interface CatalogOffer {
  sku: CatalogSku;
  planCode: CatalogPlanCode;
  tier: CatalogBadgeTier | "CREDITS";
  name: string;
  shortName: string;
  billingCycle: CatalogBillingCycle;
  cycleLabel: string;
  amountXof: number;
  currency: "XOF";
  durationDays: number;
  creditsGranted: number;
  chariowProductId: string | null;
  chariowProductEnvKey: string | null;
  chariowCheckoutUrl: string | null;
  description: string;
}

export interface PlanDisplayCard {
  planCode: "gratuit" | "taoiste" | "napoleon";
  tier: CatalogBadgeTier;
  name: string;
  badgeTag: string;
  tagline: string;
  description: string;
  featured?: boolean;
  imperialDark?: boolean;
  monthlySku: CatalogSku;
  semesterSku: CatalogSku;
  perks: string[];
}

export interface ComparisonMatrixRow {
  feature: string;
  initie: string;
  taoiste: string;
  napoleon: string;
}

export const CHARIOW_STORE_CONFIG = {
  storeId: "store_fq7gcedrdjgf",
  storeName: "Dawjang - Chariow",
  storeUrl: "https://yausknmu.mychariow.online",
  webhookUrl: "https://vhzdbhdyytvaipkbcsvs.supabase.co/functions/v1/chariow-webhook",
} as const;

export const PRICING_CATALOG: Record<CatalogSku, CatalogOffer> = {
  gratuit: {
    sku: "gratuit",
    planCode: "gratuit",
    tier: "STD",
    name: "Plan Initié",
    shortName: "Initié",
    billingCycle: "free",
    cycleLabel: "Accès découverte",
    amountXof: 0,
    currency: "XOF",
    durationDays: 0,
    creditsGranted: 0,
    chariowProductId: null,
    chariowProductEnvKey: null,
    chariowCheckoutUrl: null,
    description:
      "Plan par défaut à l'inscription avec quotas découverte stricts pour tester l'atelier.",
  },
  taoiste_monthly: {
    sku: "taoiste_monthly",
    planCode: "taoiste",
    tier: "PRO",
    name: "DawJang Taoïste — Mensuel",
    shortName: "Plan Taoïste",
    billingCycle: "monthly",
    cycleLabel: "30 jours",
    amountXof: 3500,
    currency: "XOF",
    durationDays: 30,
    creditsGranted: 600,
    chariowProductId: "prd_vdwby29b",
    chariowProductEnvKey: "CHARIOW_PRODUCT_TAOISTE_MONTHLY",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_vdwby29b",
    description: "Abonnement principal 30 jours avec +600 crédits IA et outils QCM complets.",
  },
  taoiste_semester: {
    sku: "taoiste_semester",
    planCode: "taoiste",
    tier: "PRO",
    name: "DawJang Taoïste — Semestriel",
    shortName: "Plan Taoïste",
    billingCycle: "semester",
    cycleLabel: "180 jours (6 mois)",
    amountXof: 16500,
    currency: "XOF",
    durationDays: 180,
    creditsGranted: 4000,
    chariowProductId: "prd_gwn1d6oh",
    chariowProductEnvKey: "CHARIOW_PRODUCT_TAOISTE_SEMESTER",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_gwn1d6oh",
    description: "Engagement semestre complet (180 jours) avec +4 000 crédits IA et tarif remisé.",
  },
  napoleon_monthly: {
    sku: "napoleon_monthly",
    planCode: "napoleon",
    tier: "MAJOR",
    name: "DawJang Napoléon — Mensuel",
    shortName: "Plan Napoléon",
    billingCycle: "monthly",
    cycleLabel: "30 jours",
    amountXof: 6000,
    currency: "XOF",
    durationDays: 30,
    creditsGranted: 1800,
    chariowProductId: "prd_gwsig6zk",
    chariowProductEnvKey: "CHARIOW_PRODUCT_NAPOLEON_MONTHLY",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_gwsig6zk",
    description:
      "Offre concours supérieure 30 jours : +1 800 crédits IA et priorité Sonnet 4.6 / Examen Blanc.",
  },
  napoleon_semester: {
    sku: "napoleon_semester",
    planCode: "napoleon",
    tier: "MAJOR",
    name: "DawJang Napoléon — Semestriel",
    shortName: "Plan Napoléon",
    billingCycle: "semester",
    cycleLabel: "180 jours (6 mois)",
    amountXof: 28000,
    currency: "XOF",
    durationDays: 180,
    creditsGranted: 12000,
    chariowProductId: "prd_4buggqun",
    chariowProductEnvKey: "CHARIOW_PRODUCT_NAPOLEON_SEMESTER",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_4buggqun",
    description:
      "Offre concours semestre complet : 180 jours, +12 000 crédits IA et priorité Sonnet 4.6.",
  },
  credits_500: {
    sku: "credits_500",
    planCode: "credits",
    tier: "CREDITS",
    name: "Pack +500 Crédits DawJang",
    shortName: "Recharge +500 Crédits",
    billingCycle: "one_time",
    cycleLabel: "Recharge ponctuelle",
    amountXof: 2000,
    currency: "XOF",
    durationDays: 0,
    creditsGranted: 500,
    chariowProductId: "prd_b4nniyad",
    chariowProductEnvKey: "CHARIOW_PRODUCT_CREDITS_500",
    chariowCheckoutUrl: "https://yausknmu.mychariow.online/prd_b4nniyad",
    description: "Recharge ponctuelle de +500 crédits IA sans modifier votre plan ni votre échéance.",
  },
};

export const PRICING_PLAN_CARDS: PlanDisplayCard[] = [
  {
    planCode: "gratuit",
    tier: "STD",
    name: "Plan Initié",
    badgeTag: "STD · DÉCOUVERTE",
    tagline: "Pour découvrir le studio",
    description:
      "Plan par défaut à l'inscription : structurez vos premiers cours et testez le studio sans carte bancaire.",
    monthlySku: "gratuit",
    semesterSku: "gratuit",
    perks: [
      "Emblème Boussole (STD) sur votre profil",
      "Quotas découverte quotidiens (5 QCM IA / jour · 1 synthèse / jour)",
      "Importation unitaire de polycopiés dans la Bibliothèque",
      "Constructeur manuel de QCM et suivi d'expérience LV.",
      "Sans engagement et sans frais cachés",
    ],
  },
  {
    planCode: "taoiste",
    tier: "PRO",
    name: "Plan Taoïste",
    badgeTag: "PRO · ABONNEMENT PRINCIPAL",
    tagline: "Maîtrise complète du semestre",
    description:
      "L'équilibre idéal pour réviser chaque module avec l'IA, les flashcards FSRS, l'arène des duels et les annales.",
    featured: true,
    monthlySku: "taoiste_monthly",
    semesterSku: "taoiste_semester",
    perks: [
      "Emblème Diamant Terracotta (PRO) sur votre profil",
      "+600 crédits IA / mois ou +4 000 crédits sur le forfait semestriel",
      "Constructeur QCM IA sur les 6 formats docimologiques officiels",
      "Flashcards FSRS, Mode Examen, ECOS, Planning & Duels débloqués",
      "Synthèses structurées par objectifs & Professeur MOR 24h/24",
    ],
  },
  {
    planCode: "napoleon",
    tier: "MAJOR",
    name: "Plan Napoléon",
    badgeTag: "MAJOR · CONCOURS & INTERNAT",
    tagline: "Capacité maximale & priorité Sonnet 4.6",
    description:
      "Conçu pour les préparations intensives d'examens blancs, d'annales multi-années et de concours d'Internat.",
    imperialDark: true,
    monthlySku: "napoleon_monthly",
    semesterSku: "napoleon_semester",
    perks: [
      "Sceau Étoile Impériale (MAJOR) sur profil et Carte Membre",
      "+1 800 crédits IA / mois ou +12 000 crédits sur le forfait semestriel",
      "Priorité sur le moteur Sonnet 4.6 & Examens Blancs complets",
      "OCR Vision multi-pages & audit d'annales haute capacité",
      "Toutes les fonctionnalités du Plan Taoïste incluses sans restriction",
    ],
  },
];

export const CREDIT_PACK_OFFER: CatalogOffer = PRICING_CATALOG.credits_500;

export const COMPARISON_MATRIX_ROWS: ComparisonMatrixRow[] = [
  {
    feature: "Emblème de profil & Carte Membre",
    initie: "Boussole (STD)",
    taoiste: "Diamant (PRO)",
    napoleon: "Étoile Impériale (MAJOR)",
  },
  {
    feature: "Tarif Mensuel (30 jours)",
    initie: "0 FCFA",
    taoiste: "3 500 FCFA",
    napoleon: "6 000 FCFA",
  },
  {
    feature: "Tarif Semestriel (180 jours)",
    initie: "0 FCFA",
    taoiste: "16 500 FCFA",
    napoleon: "28 000 FCFA",
  },
  {
    feature: "Crédits IA inclus (Mensuel / Semestriel)",
    initie: "Quotas découverte",
    taoiste: "600 / 4 000 crédits",
    napoleon: "1 800 / 12 000 crédits",
  },
  {
    feature: "Flashcards FSRS, Mode Examen, Duels & ECOS",
    initie: "Verrouillé",
    taoiste: "Accès complet",
    napoleon: "Accès complet",
  },
  {
    feature: "Priorité Sonnet 4.6 & Examen Blanc intensif",
    initie: "—",
    taoiste: "Standard",
    napoleon: "Prioritaire",
  },
  {
    feature: "Paiement sécurisé Wave / Orange Money / Carte",
    initie: "Aucun paiement",
    taoiste: "Via Chariow (PCI-DSS)",
    napoleon: "Via Chariow (PCI-DSS)",
  },
];

export function formatXof(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return `${safe.toLocaleString("fr-FR").replace(/\u202f/g, " ")} FCFA`;
}

export function isPaidSku(value: string | null | undefined): value is PaidSku {
  if (!value) return false;
  return (
    value === "taoiste_monthly" ||
    value === "taoiste_semester" ||
    value === "napoleon_monthly" ||
    value === "napoleon_semester" ||
    value === "credits_500"
  );
}

export function getCatalogOfferBySku(sku: string | null | undefined): CatalogOffer | null {
  if (!sku) return null;
  if (sku in PRICING_CATALOG) {
    return PRICING_CATALOG[sku as CatalogSku];
  }
  return null;
}

export function getPaidCatalogOffers(): CatalogOffer[] {
  return [
    PRICING_CATALOG.taoiste_monthly,
    PRICING_CATALOG.taoiste_semester,
    PRICING_CATALOG.napoleon_monthly,
    PRICING_CATALOG.napoleon_semester,
    PRICING_CATALOG.credits_500,
  ];
}

export function computeSemesterSavings(planCode: "taoiste" | "napoleon"): {
  sixMonthsAtMonthlyXof: number;
  semesterPriceXof: number;
  savedXof: number;
  discountPercent: number;
  monthlyEquivalentXof: number;
} {
  const monthly =
    planCode === "taoiste"
      ? PRICING_CATALOG.taoiste_monthly
      : PRICING_CATALOG.napoleon_monthly;
  const semester =
    planCode === "taoiste"
      ? PRICING_CATALOG.taoiste_semester
      : PRICING_CATALOG.napoleon_semester;

  const sixMonthsAtMonthlyXof = monthly.amountXof * 6;
  const savedXof = Math.max(0, sixMonthsAtMonthlyXof - semester.amountXof);
  const discountPercent =
    sixMonthsAtMonthlyXof > 0
      ? Math.round((savedXof / sixMonthsAtMonthlyXof) * 100)
      : 0;

  return {
    sixMonthsAtMonthlyXof,
    semesterPriceXof: semester.amountXof,
    savedXof,
    discountPercent,
    monthlyEquivalentXof: Math.round(semester.amountXof / 6),
  };
}

export function getMaxSemesterDiscountPercent(): number {
  return Math.max(
    computeSemesterSavings("taoiste").discountPercent,
    computeSemesterSavings("napoleon").discountPercent
  );
}

export function formatPlanDisplayName(planCode: string | null | undefined): string {
  const normalized = String(planCode ?? "").trim().toLowerCase();
  if (normalized === "napoleon" || normalized === "major") return "Plan Napoléon";
  if (normalized === "taoiste" || normalized === "pro" || normalized === "premium") {
    return "Plan Taoïste";
  }
  if (normalized === "credits") return "Recharge Crédits IA";
  return "Plan Initié";
}
```
