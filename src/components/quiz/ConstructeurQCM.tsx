import { exportQuizToPDF } from "@/utils/pdfExport";
import type { QuizData } from "@/utils/QuizPDF";
import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  QuestionArchetype,
  CognitiveTier,
  CognitiveErrorCause,
  OptionLetter,
  QuizQuestion,
  QuizSeriesSession,
  CourseSourceItem,
  UserQuestionAnswerState,
} from "@/types/quiz";
import {
  COGNITIVE_ERROR_CAUSES,
  deduplicateQuestionsSemantically,
  downloadAnkiCsv,
  getDueFsrs6QcmCards,
  loadFsrs6QcmQueue,
  recordQcmFsrs6Outcome,
  type QcmFsrs6Card,
} from "@/lib/qcmPedagogyEngine";
import { supabase } from "@/integrations/supabase/client";
import {
  sanitizeAndValidateQuestions,
  buildUniversalDocimologicalBatchPrompt,
  getCourseGenerationMemory,
  recordCourseGenerationMemory,
  type DocimologicalFormat,
  type NormalizedQcmQuestion,
} from "@/lib/annalesMimicryEngine";
import { callDawiaEngine } from "@/lib/dawiaQcmEngine";
import { repairAndParseQuizJson } from "@/lib/jsonRepair";
import { COURSES_STORAGE_KEY, getSavedCourses, type StoredCourse } from "@/pages/Library";
import { useFileReader } from "@/hooks/useFileReader";
import { filterOutTombstoned } from "@/lib/syncEngine";
import { notify } from "@/lib/notificationHub";
import {
  Search,
  LayoutGrid,
  List,
  Check,
  BookOpen,
  X,
  MoreHorizontal,
  SlidersHorizontal,
  GraduationCap,
  PenTool,
  ChevronDown,
  Keyboard,
  ListChecks,
  Trash2,
  Plus,
  Lightbulb,
  Quote,
  AlertTriangle,
  Timer,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";

const LETTERS: OptionLetter[] = ["A", "B", "C", "D", "E"];
const STORAGE_SERIES_KEY = "dawjang_qcm_series_v2";

type ConstructeurStage = "studio" | "library" | "reading";

const QCM_FORMAT_CATALOG: {
  id: QuestionArchetype;
  name: string;
  rule: string;
}[] = [
  { id: "complement_multiple", name: "Élection", rule: "1 seule proposition exacte (A–E)" },
  { id: "censure", name: "Censure", rule: "Identifier la proposition fausse" },
  { id: "election_censure", name: "Élection-Censure", rule: "Combinaison codée A, B, C, D, E" },
  { id: "groupage", name: "Groupage", rule: "Regroupement I, II, III, IV" },
  { id: "jumelage", name: "Jumelage", rule: "Lien de causalité entre 2 énoncés" },
  { id: "association", name: "Association (ACM)", rule: "Appariement entités cliniques" },
];

const INITIAL_DEMO_QUESTIONS: QuizQuestion[] = [
  {
    id: "q_init_1",
    index: 1,
    archetype: "complement_multiple",
    cognitiveTier: "mecanismes",
    stem: "Concernant la définition biologique de l'anémie et les fausses anémies par hémodilution, quelle est la proposition exacte ?",
    conceptTag: "Seuils OMS & Hémodilution",
    options: [
      { letter: "A", text: "Chez la femme adulte non enceinte, le diagnostic d'anémie est posé dès que le taux d'hémoglobine est inférieur à 13 g/dl." },
      { letter: "B", text: "Chez la femme enceinte et chez l'enfant, on parle d'anémie lorsque le taux d'hémoglobine est inférieur à 11 g/dl à volume plasmatique normal." },
      { letter: "C", text: "Chez le nouveau-né, la limite inférieure normale du taux d'hémoglobine est fixée à 10 g/dl." },
      { letter: "D", text: "Une splénomégalie volumineuse ou une hyperhydratation entraîne une fausse polyglobulie par hémoconcentration." },
      { letter: "E", text: "L'interprétation du taux d'hémoglobine est totalement indépendante des variations du volume plasmatique." },
    ],
    correctLetter: "B",
    globalExplanation:
      "Les seuils d'Hb définissant l'anémie (à volume plasmatique normal) sont : Homme adulte < 13 g/dl, Femme adulte < 12 g/dl, Femme enceinte et enfant < 11 g/dl, et Nouveau-né < 14 g/dl. L'hyperhydratation et la splénomégalie provoquent de fausses anémies par hémodilution.",
  },
  {
    id: "q_init_2",
    index: 2,
    archetype: "complement_multiple",
    cognitiveTier: "mecanismes",
    stem: "Un patient présente à l'hémogramme : Globules rouges = 4,0 millions/mm³, Hémoglobine = 10 g/dl, Hématocrite = 30 %. Quelle est la proposition exacte concernant ses constantes érythrocytaires ?",
    conceptTag: "Constantes érythrocytaires",
    options: [
      { letter: "A", text: "Le volume globulaire moyen (VGM) se calcule par la formule Hémoglobine × 10 / Globules rouges et vaut ici 25 fl." },
      { letter: "B", text: "La concentration corpusculaire moyenne en hémoglobine (CCMH) normale est comprise entre 27 et 31 %." },
      { letter: "C", text: "La teneur corpusculaire moyenne en hémoglobine (TCMH) se calcule par la formule Hb × 100 / Hématocrite." },
      { letter: "D", text: "Son volume globulaire moyen (VGM = Ht × 10 / GR) est égal à 75 fl et sa TCMH (Hb × 10 / GR) est égale à 25 pg, caractérisant une anémie microcytaire hypochrome." },
      { letter: "E", text: "Son indice de distribution cellulaire (IDR) normal est compris entre 32 et 36 %." },
    ],
    correctLetter: "D",
    globalExplanation:
      "VGM = Ht (%) × 10 / GR (en millions) = (30 × 10) / 4 = 75 fl (normale 80–90 fl → microcytose) ; TCMH = Hb (g/dl) × 10 / GR (en millions) = 100 / 4 = 25 pg (normale 27–31 pg → hypochromie) ; CCMH = Hb × 100 / Ht = 33,3 % (normale 32–36 %).",
  },
  {
    id: "q_init_3",
    index: 3,
    archetype: "complement_multiple",
    cognitiveTier: "discernement",
    stem: "À propos des tests d'exploration du métabolisme du fer devant une anémie hypochrome microcytaire, quelle est la proposition exacte ?",
    conceptTag: "Bilan martial & sTfR",
    options: [
      { letter: "A", text: "Le récepteur soluble de la transferrine (sTfR) n'augmente pas avec l'inflammation, mais s'élève franchement en cas de déficit en fer." },
      { letter: "B", text: "La ferritinémie est systématiquement effondrée au cours d'une anémie inflammatoire pure." },
      { letter: "C", text: "Le coefficient de saturation de la transferrine normal est compris entre 80 et 90 %." },
      { letter: "D", text: "Le dosage du fer sérique isolé est le test le plus sensible et le plus spécifique du stock martial." },
      { letter: "E", text: "Dans la thalassémie, le fer sérique et la ferritinémie sont toujours effondrés." },
    ],
    correctLetter: "A",
    globalExplanation:
      "Le récepteur soluble de la transferrine (sTfR) ne s'élève pas lors des états inflammatoires : il demeure normal dans l'anémie inflammatoire pure mais augmente dans le déficit en fer (ou l'association déficit + inflammation).",
  },
  {
    id: "q_init_4",
    index: 4,
    archetype: "complement_multiple",
    cognitiveTier: "discernement",
    stem: "Concernant l'étude des réticulocytes et la teneur en hémoglobine des réticulocytes (RET-He), quelle est la proposition exacte ?",
    conceptTag: "Réticulocytes & RET-He",
    options: [
      { letter: "A", text: "Le réticulocyte séjourne normalement 10 jours dans le sang périphérique après sa sortie de la moelle osseuse." },
      { letter: "B", text: "La coloration supravitale des réticulocytes se fait exclusivement par le May-Grünwald Giemsa standard." },
      { letter: "C", text: "Une valeur de RET-He inférieure à 28 pg traduit une carence en fer ou une indisponibilité actuelle du fer pour l'érythropoïèse au cours des 1 à 2 derniers jours." },
      { letter: "D", text: "Une anémie normochrome normocytaire est dite régénérative lorsque le taux de réticulocytes est inférieur à 20 000/mm³." },
      { letter: "E", text: "La fraction LFR correspond aux réticulocytes les plus immatures à très haute fluorescence." },
    ],
    correctLetter: "C",
    globalExplanation:
      "Le réticulocyte (coloré au bleu de crésyl brillant ou bleu de méthylène) reste 3 jours dans la moelle et 1 jour dans le sang périphérique. Le paramètre RET-He reflète l'hémoglobinisation des érythrocytes produits au cours des 1 à 2 derniers jours : une valeur < 28 pg signe l'indisponibilité actuelle du fer pour l'érythropoïèse.",
  },
  {
    id: "q_init_5",
    index: 5,
    archetype: "complement_multiple",
    cognitiveTier: "discernement",
    stem: "Concernant le traitement des anémies par carence martiale, inflammatoires ou mégaloblastiques, quelle est la proposition exacte ?",
    conceptTag: "Traitement & Contre-indications",
    options: [
      { letter: "A", text: "Dans l'anémie inflammatoire pure, l'administration parentérale ou orale de sels ferreux constitue le traitement de première intention." },
      { letter: "B", text: "Le déficit en vitamine B12 se traite exclusivement par acide folique à la dose de 5 mg/jour per os." },
      { letter: "C", text: "Le traitement curatif de la carence en fer chez l'adulte ne doit jamais dépasser 7 jours de sels ferreux." },
      { letter: "D", text: "Dans la carence en fer de l'enfant, la posologie des sels ferreux est de 100 mg/kg/jour pendant 1 an." },
      { letter: "E", text: "Dans la carence en fer, on prescrit des sels ferreux à raison de 100 à 200 mg/jour chez l'adulte (10 mg/kg chez l'enfant) pendant 2 à 3 mois jusqu'à correction de l'anémie puis à demi-dose, tandis que le fer est contre-indiqué dans l'anémie inflammatoire." },
    ],
    correctLetter: "E",
    globalExplanation:
      "La carence en fer se traite par sels ferreux (100–200 mg/j chez l'adulte, 10 mg/kg chez l'enfant) pendant 2 à 3 mois puis demi-dose pour recharger les réserves, associé au traitement de la cause. Dans l'anémie inflammatoire, l'administration de fer est contre-indiquée.",
  },
];

function formatMinuteTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} à ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function formatSeriesDate(rawDate?: string): string {
  if (!rawDate) return "Aujourd'hui";
  const str = String(rawDate).trim();
  // Si déjà formaté court en français
  if (str.includes(" à ") && str.length <= 25) return str;
  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const pad = (n: number) => String(n).padStart(2, "0");
      const day = pad(d.getDate());
      const month = d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
      const hours = pad(d.getHours());
      const mins = pad(d.getMinutes());
      return `${day} ${month} à ${hours}h${mins}`;
    }
  } catch {
    // fallback
  }
  // Si format JJ/MM/AAAA ou JJ-MM-AAAA
  const match = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s*à\s*(\d{1,2})[h:](\d{1,2}))?/);
  if (match) {
    const [, d, m, , h, min] = match;
    const months = ["janv", "févr", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"];
    const mName = months[parseInt(m, 10) - 1] || m;
    const timeStr = h && min ? ` à ${h}h${min}` : "";
    return `${d.padStart(2, "0")} ${mName}${timeStr}`;
  }
  return str.length > 20 ? str.slice(0, 16) : str;
}

function extractCleanRootName(rawTitle: string): string {
  if (!rawTitle) return "Cours";
  const withoutExt = rawTitle.replace(/\.[^/.]+$/, "");
  const withoutParen = withoutExt.replace(/\([^)]*\)/g, "");
  const withoutLeadingNums = withoutParen.replace(/^[0-9]+[\s._-]+/, "");
  const withoutYears = withoutLeadingNums.replace(/\b(202[0-9]|19[0-9]{2})\b/g, "");
  const cleaned = withoutYears.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  const words = cleaned.split(" ").slice(0, 4).join(" ");
  return words || "Cours";
}

function detectSpecialtyFromText(title: string, content: string): string {
  const combined = `${title} ${content}`.toLowerCase();
  if (/cardio|coronaire|ecg|infarctus|péricardite|insuffisance cardiaque|hta|troponine|valvulopath/i.test(combined)) {
    return "Cardiologie";
  }
  if (/anémie|hémato|drépanocytose|thalassémie|leucémie|lymphome|plaquette|ferriprive|hémolyse|hemostase|coagulation/i.test(combined)) {
    return "Hématologie";
  }
  if (/pneumo|bpco|asthme|poumon|respiratoire|dyspnée|pleurésie|tuberculose|pneumonie/i.test(combined)) {
    return "Pneumologie";
  }
  if (/infectio|bactérie|paludisme|méningite|sepsis|antibiotique|vih|fièvre|parasit/i.test(combined)) {
    return "Maladies Infectieuses";
  }
  if (/néphro|rein|glomérul|créatinine|insuffisance rénale|protéinurie|dialyse|lithiase/i.test(combined)) {
    return "Néphrologie";
  }
  if (/neuro|avc|céphalée|épilepsie|coma|méningé|paralysie|neuropathie|parkinson|alzh/i.test(combined)) {
    return "Neurologie";
  }
  if (/gastro|hépato|foie|ulcère|cirrhose|ictère|diarrhée|pancréas|digestif/i.test(combined)) {
    return "Gastro-Entérologie";
  }
  if (/pédiatr|enfant|nourrisson|néonat|vaccination/i.test(combined)) {
    return "Pédiatrie";
  }
  if (/gynéco|obstétri|grossesse|accouchement|hémorragie de la délivrance/i.test(combined)) {
    return "Gynécologie-Obstétrique";
  }
  if (/endocrino|diabète|thyroïde|surrénale|hypophyse/i.test(combined)) {
    return "Endocrinologie";
  }
  return "Médecine Générale";
}

function getSpecialtyBadgeStyle(subject?: string): {
  badgeClass: string;
  dotColor: string;
} {
  const s = (subject || "").toLowerCase();
  if (s.includes("cardio")) {
    return {
      badgeClass:
        "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50",
      dotColor: "bg-rose-500",
    };
  }
  if (s.includes("hèm") || s.includes("hem")) {
    return {
      badgeClass:
        "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50",
      dotColor: "bg-amber-600",
    };
  }
  if (s.includes("pneumo")) {
    return {
      badgeClass:
        "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-900/50",
      dotColor: "bg-sky-500",
    };
  }
  if (s.includes("infect")) {
    return {
      badgeClass:
        "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50",
      dotColor: "bg-emerald-500",
    };
  }
  if (s.includes("néphro") || s.includes("nephro") || s.includes("uro")) {
    return {
      badgeClass:
        "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-900/50",
      dotColor: "bg-violet-500",
    };
  }
  if (s.includes("neuro")) {
    return {
      badgeClass:
        "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900/50",
      dotColor: "bg-indigo-500",
    };
  }
  if (s.includes("gastro") || s.includes("hépato")) {
    return {
      badgeClass:
        "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-900/50",
      dotColor: "bg-orange-500",
    };
  }
  return {
    badgeClass: "bg-secondary text-secondary-foreground border-border",
    dotColor: "bg-foreground/60",
  };
}

function getClinicalExcerpt(content: string, maxChars = 135): string {
  const cleaned = (content || "")
    .replace(/---.*?---/g, "")
    .replace(/^#+.*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, maxChars).trim() + "...";
}

const FIXED_OPTICAL_ARCHETYPES = new Set<QuestionArchetype>([
  "groupage",
  "jumelage",
  "association",
  "election_censure",
]);

/**
 * Découpe le polycopié complet en fenêtres équilibrées pour les lots > 10 QCM
 * afin d'exploiter tout le support au-delà de 24 000 caractères sans troncature.
 */
function sliceCourseWindow(
  content: string,
  batchIndex: number,
  totalBatches: number,
  windowSize = 24000
): string {
  const text = (content || "").trim();
  if (text.length <= windowSize || totalBatches <= 1) {
    return text.slice(0, windowSize);
  }
  const maxStart = Math.max(0, text.length - windowSize);
  const start = Math.round((maxStart * batchIndex) / Math.max(1, totalBatches - 1));
  return text.slice(start, start + windowSize);
}

/**
 * Anti-suite monotone : interdit 3 lettres identiques consécutives sur les formats permutables,
 * tout en VERROUILLANT strictement les grilles optiques fixes (Groupage, Jumelage, Association).
 */
function enforceEquismeOnQuestions(questions: QuizQuestion[]): QuizQuestion[] {
  const copy: QuizQuestion[] = JSON.parse(JSON.stringify(questions));
  for (let i = 2; i < copy.length; i++) {
    const q = copy[i];
    if (FIXED_OPTICAL_ARCHETYPES.has(q.archetype)) continue;
    const prev2 = copy[i - 2].correctLetter;
    const prev1 = copy[i - 1].correctLetter;
    const curr = q.correctLetter;
    if (curr === prev1 && curr === prev2 && q.options.length >= 3) {
      const currentIdx = LETTERS.indexOf(curr);
      if (currentIdx < 0 || currentIdx >= q.options.length) continue;
      const targetIdx = (currentIdx + 2) % q.options.length;
      const tempText = q.options[currentIdx].text;
      const tempRat = q.options[currentIdx].rationale;
      q.options[currentIdx].text = q.options[targetIdx].text;
      q.options[currentIdx].rationale = q.options[targetIdx].rationale;
      q.options[targetIdx].text = tempText;
      q.options[targetIdx].rationale = tempRat;
      q.correctLetter = LETTERS[targetIdx];
    }
  }
  return copy;
}

function mapNormalizedToQuizQuestions(
  validated: NormalizedQcmQuestion[],
  idPrefix: string,
  startIndex: number,
  selectedFormats: QuestionArchetype[],
  tier: CognitiveTier,
  fallbackConcept: string
): QuizQuestion[] {
  return validated.map((vq, idx) => {
    const opts = vq.options.map((o, oi) => ({
      letter: (o.letter || LETTERS[oi]) as OptionLetter,
      text: o.text,
      rationale: o.detailedWhy,
    }));
    const correctOpt = vq.options.find((o) => o.isCorrectSelection) || vq.options[0];
    return {
      id: `${idPrefix}_q_${startIndex + idx + 1}`,
      index: startIndex + idx + 1,
      archetype: selectedFormats[(startIndex + idx) % selectedFormats.length] || "complement_multiple",
      cognitiveTier: tier,
      stem: vq.stem,
      conceptTag: vq.subject || fallbackConcept,
      options: opts,
      correctLetter: (correctOpt?.letter || "B") as OptionLetter,
      globalExplanation:
        vq.globalSynthesis ||
        vq.options.map((o) => `${o.letter} : ${o.detailedWhy || ""}`).join(" "),
      sourceAnchor: vq.sourceAnchor ?? null,
      clinicalHint: vq.clinicalHint ?? null,
      pivotClues: vq.pivotClues,
      r2cUnacceptable: Boolean(vq.r2cUnacceptable),
    };
  });
}

function renderStemWithPivots(
  stem: string,
  pivotClues: string[] | undefined,
  enabled: boolean
): React.ReactNode {
  if (!enabled || !pivotClues || pivotClues.length === 0) return stem;
  const escaped = pivotClues
    .map((c) => c.trim())
    .filter((c) => c.length >= 3)
    .sort((a, b) => b.length - a.length)
    .map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (escaped.length === 0) return stem;
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = stem.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="px-1 py-0.5 rounded bg-amber-500/20 text-foreground font-semibold"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const CONSTRUCTEUR_SCOPED_CSS = `
  .font-mono-metric {
    font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
    font-variant-numeric: tabular-nums;
  }
  .craft-surface {
    background-color: hsl(var(--card));
    border: 1px solid hsl(var(--border));
    box-shadow: 0 1px 2px rgba(24, 22, 19, 0.035),
                0 6px 20px -4px rgba(24, 22, 19, 0.045),
                inset 0 1px 0 0 rgba(255, 255, 255, 0.85);
    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
                box-shadow 0.24s cubic-bezier(0.22, 1, 0.36, 1),
                border-color 0.2s ease,
                background-color 0.2s ease;
  }
  .craft-card-interactive:hover {
    transform: translateY(-2px);
    box-shadow: 0 3px 8px rgba(24, 22, 19, 0.05),
                0 16px 34px -6px rgba(24, 22, 19, 0.085),
                inset 0 1px 0 0 rgba(255, 255, 255, 0.95);
    border-color: hsl(var(--foreground) / 0.18);
  }
  .craft-card-interactive:active {
    transform: translateY(0px) scale(0.996);
  }
  @keyframes popoverSpring {
    0% { opacity: 0; transform: scale(0.94) translateY(-6px); }
    100% { opacity: 1; transform: scale(1) translateY(0); }
  }
  .craft-popover {
    background-color: hsl(var(--popover, var(--card)) / 0.97);
    backdrop-filter: blur(20px) saturate(180%);
    -webkit-backdrop-filter: blur(20px) saturate(180%);
    box-shadow: 0 18px 42px -8px rgba(18, 16, 14, 0.18),
                0 4px 12px -2px rgba(18, 16, 14, 0.08),
                0 0 0 1px rgba(18, 16, 14, 0.07);
    border: 1px solid hsl(var(--border));
    transform-origin: top right;
    animation: popoverSpring 0.18s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
  .qcm-option-card {
    transition: transform 0.16s cubic-bezier(0.22, 1, 0.36, 1),
                background-color 0.16s ease,
                border-color 0.16s ease,
                box-shadow 0.16s ease;
  }
  .qcm-option-card:hover:not(.qcm-option-locked) {
    background-color: hsl(var(--secondary) / 0.65);
    border-color: hsl(var(--foreground) / 0.22);
    transform: translateX(2px);
  }
  .qcm-option-picked {
    background-color: hsl(var(--primary) / 0.075) !important;
    border-color: hsl(var(--primary)) !important;
    box-shadow: 0 0 0 1px hsl(var(--primary) / 0.22);
  }
  .qcm-option-correct {
    background-color: rgba(16, 185, 129, 0.08) !important;
    border-color: rgba(16, 185, 129, 0.55) !important;
  }
  .qcm-option-wrong {
    background-color: rgba(244, 63, 94, 0.08) !important;
    border-color: rgba(244, 63, 94, 0.55) !important;
  }
  .glass-arrow-tab {
    background: hsl(var(--card) / 0.9);
    backdrop-filter: blur(18px) saturate(160%);
    -webkit-backdrop-filter: blur(18px) saturate(160%);
    border: 1px solid hsl(var(--border));
    border-right: none;
    box-shadow: -6px 10px 28px -4px rgba(20, 18, 15, 0.1);
    transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .glass-arrow-tab:hover {
    padding-right: 12px;
    background: hsl(var(--card) / 0.98);
  }
  @keyframes drawerSlideLeft {
    from { opacity: 0; transform: translateX(18px) scale(0.98); }
    to { opacity: 1; transform: translateX(0) scale(1); }
  }
  .glass-expanded-drawer {
    background: hsl(var(--card) / 0.86);
    backdrop-filter: blur(24px) saturate(180%);
    -webkit-backdrop-filter: blur(24px) saturate(180%);
    border: 1px solid hsl(var(--border));
    border-right: none;
    box-shadow: -16px 24px 56px -12px rgba(18, 16, 14, 0.22),
                0 0 0 1px rgba(255, 255, 255, 0.25) inset;
    animation: drawerSlideLeft 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
`;

export const ConstructeurQCM: React.FC = () => {
  // Navigation interne du Constructeur de QCM (Studio | Librairie | Lecture — SANS "Voir le cours")
  const [activeStage, setActiveStage] = useState<ConstructeurStage>("library");
  const [sourceTab, setSourceTab] = useState<"import" | "biblio">("import");
  const [libraryCourses, setLibraryCourses] = useState<CourseSourceItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("anemies_2026_ucad");
  const [biblioSearch, setBiblioSearch] = useState<string>("");
  const [biblioLayout, setBiblioLayout] = useState<"mosaic" | "list">("mosaic");
  const [selectedBiblioSubject, setSelectedBiblioSubject] = useState<string>("Tous");

  // Paramètres de génération & Divulgation progressive (Options •••)
  const [selectedStyle, setSelectedStyle] = useState<"professeurs" | "ia_progressif">("professeurs");
  const [selectedFormats, setSelectedFormats] = useState<QuestionArchetype[]>(["complement_multiple"]);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [infiniteMode, setInfiniteMode] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isAppendingInfinite, setIsAppendingInfinite] = useState<boolean>(false);
  const [showAdvancedOptions, setShowAdvancedOptions] = useState<boolean>(false);
  const [activeExpander, setActiveExpander] = useState<"formats" | "annales" | "manual" | null>("formats");
  const [annaleFiles, setAnnaleFiles] = useState<{ id: string; name: string; excerpt: string }[]>([]);
  const [manualStem, setManualStem] = useState<string>("");
  const [manualOptions, setManualOptions] = useState<[string, string, string, string, string]>([
    "",
    "",
    "",
    "",
    "",
  ]);
  const [manualCorrect, setManualCorrect] = useState<OptionLetter>("A");
  const [manualExplanation, setManualExplanation] = useState<string>("");
  const { readFile } = useFileReader();

  // Passation : raccourcis clavier, rayure de distracteurs, palette Cmd+K et Bottom Sheet mobile
  const [focusedQuestionIndex, setFocusedQuestionIndex] = useState<number>(0);
  const [struckOptions, setStruckOptions] = useState<Record<string, OptionLetter[]>>({});
  const [hoveredOption, setHoveredOption] = useState<{ qId: string; letter: OptionLetter } | null>(null);
  const [commandOpen, setCommandOpen] = useState<boolean>(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);

  // Sprint 4 — Accélération Pédagogique 2026 : FSRS-6, Indice (I), Mots-clés pivots, Épreuve Faculté 45/60
  const [fsrsQueue, setFsrsQueue] = useState<QcmFsrs6Card[]>(() => loadFsrs6QcmQueue());
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [showPivotClues, setShowPivotClues] = useState<boolean>(true);
  const [facultyExamPreset, setFacultyExamPreset] = useState<boolean>(false);
  const [examSecondsLeft, setExamSecondsLeft] = useState<number | null>(null);
  const dueFsrsCards = useMemo(() => getDueFsrs6QcmCards(fsrsQueue), [fsrsQueue]);

  // Librairie (Mosaïque / Alignement + Menu •••)
  const [libraryViewMode, setLibraryViewMode] = useState<"mosaic" | "alignment">("mosaic");
  const [librarySearch, setLibrarySearch] = useState<string>("");
  const [openDropdownSeriesId, setOpenDropdownSeriesId] = useState<string | null>(null);

  // Séries & Lecture en défilement
  const [seriesList, setSeriesList] = useState<QuizSeriesSession[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SERIES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [
      {
        id: "serie_1_initiale",
        courseRootTitle: "Anémies : Diagnostic et prise en charge",
        seriesNumber: 1,
        displayTitle: "Série 1",
        createdAt: "09/11/2026 à 14:50",
        archetypes: ["complement_multiple"],
        cognitiveTier: "mecanismes",
        questions: INITIAL_DEMO_QUESTIONS,
        userAnswers: {
          q_init_1: { picked: "B", validated: true, isCorrect: true },
          q_init_2: { picked: "A", validated: true, isCorrect: false },
          q_init_3: { picked: "A", validated: true, isCorrect: true },
        },
      },
    ];
  });

  const [activeSeriesId, setActiveSeriesId] = useState<string>(() => seriesList[0]?.id || "serie_1_initiale");
  const [examMode, setExamMode] = useState<boolean>(false);
  const [widgetExpanded, setWidgetExpanded] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const annaleInputRef = useRef<HTMLInputElement | null>(null);
  const widgetRootRef = useRef<HTMLDivElement | null>(null);

  const triggerToast = (msg: string) => {
    notify.info("Constructeur QCM", msg);
  };

  // Synchronisation localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SERIES_KEY, JSON.stringify(seriesList));
    } catch {
      // ignore
    }
  }, [seriesList]);

  // Hydratation cloud depuis Supabase (user_quizzes via qcm-session) pour unifier /qcm et /quiz-library
  useEffect(() => {
    let cancelled = false;
    async function hydrateCloudSeries() {
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (!authData?.user || cancelled) return;
        const { data, error } = await supabase.functions.invoke("qcm-session", {
          body: { action: "getQuizzes" },
        });
        if (error || !Array.isArray(data) || cancelled) return;
        const remoteSeries: QuizSeriesSession[] = [];
        for (const row of data) {
          const payload = row?.quiz as Partial<QuizSeriesSession> | undefined;
          if (!payload || !Array.isArray(payload.questions) || payload.questions.length === 0) continue;
          const validQuestions = payload.questions.filter(
            (q) => q && typeof q.stem === "string" && Array.isArray(q.options) && q.options.length >= 2
          );
          if (validQuestions.length === 0) continue;
          remoteSeries.push({
            id: String(row.id || payload.id || `cloud_${Date.now()}`),
            courseRootTitle: String(payload.courseRootTitle || row.title || "Série QCM"),
            seriesNumber: Number(payload.seriesNumber) || 1,
            displayTitle: String(payload.displayTitle || row.title || "Série cloud"),
            createdAt: String(
              payload.createdAt ||
                (row.created_at ? new Date(row.created_at).toLocaleDateString("fr-FR") : "")
            ),
            archetypes: Array.isArray(payload.archetypes) ? payload.archetypes : ["complement_multiple"],
            cognitiveTier: payload.cognitiveTier || "mecanismes",
            questions: validQuestions,
            userAnswers: payload.userAnswers || {},
          });
        }
        if (remoteSeries.length > 0 && !cancelled) {
          setSeriesList((prev) => {
            const byId = new Map<string, QuizSeriesSession>();
            for (const s of prev) byId.set(s.id, s);
            for (const rs of remoteSeries) {
              if (!byId.has(rs.id)) byId.set(rs.id, rs);
            }
            return Array.from(byId.values());
          });
        }
      } catch {
        // Mode hors-ligne : localStorage reste la source active
      }
    }
    hydrateCloudSeries();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistSeriesToCloud = async (series: QuizSeriesSession, subject?: string) => {
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) return;
      await supabase.functions.invoke("qcm-session", {
        body: {
          action: "saveQuiz",
          quizId: series.id,
          title: `${series.displayTitle} — ${series.courseRootTitle}`,
          subject: subject || series.courseRootTitle,
          quizData: series,
        },
      });
    } catch {
      // Sauvegarde locale déjà persistée
    }
  };

  // Chargement exhaustif des cours depuis la Bibliothèque (LocalStorage + Supabase) sans collision
  useEffect(() => {
    async function loadCourses() {
      const seenIds = new Set<string>();
      const seenTitles = new Set<string>();
      const list: CourseSourceItem[] = [];

      const addCourse = (item: CourseSourceItem) => {
        const normTitle = (item.cleanRootName || item.title).toLowerCase().trim();
        if (seenIds.has(item.id) || seenTitles.has(normTitle)) return;
        seenIds.add(item.id);
        seenTitles.add(normTitle);
        list.push(item);
      };

      // 1. Cours enregistrés dans la bibliothèque de l'étudiant (LocalStorage)
      try {
        const saved = getSavedCourses();
        if (Array.isArray(saved)) {
          for (const c of saved) {
            if (c && c.title && c.content) {
              addCourse({
                id: c.id,
                title: c.title,
                cleanRootName: extractCleanRootName(c.title),
                content: c.content,
                sourceType: "library",
                wordCount: c.wordCount || c.content.split(/\s+/).filter(Boolean).length,
                subject: c.subject || detectSpecialtyFromText(c.title, c.content),
                updatedAt: c.updatedAt || "Enregistré",
                code: c.code,
              });
            }
          }
        }
      } catch (err) {
        console.warn("[ConstructeurQCM] Erreur lecture getSavedCourses:", err);
      }

      // 2. Cours de référence officiels (Gold Standard UCAD)
      const demoCourses: CourseSourceItem[] = [
        {
          id: "anemies_2026_ucad",
          title: "Anémies : Diagnostic et prise en charge",
          cleanRootName: "Anémies : Diagnostic et prise en charge",
          sourceType: "library",
          wordCount: 1850,
          subject: "Hématologie",
          updatedAt: "Aujourd'hui",
          content:
            "Anémies : Diagnostic et prise en charge (Prof. Saliou Diop, Service d'Hématologie UCAD). Seuils Hb : Homme < 13 g/dl, Femme < 12 g/dl, Femme enceinte et enfant < 11 g/dl, Nouveau-né < 14 g/dl. VGM = Ht x 10 / GR (80-90 fl), TCMH = Hb x 10 / GR (27-31 pg), CCMH = Hb x 100 / Ht (32-36 %). Réticulocytes < 80 000/mm3 = arégénérative (centrale) ; > 80 000/mm3 = régénérative (périphérique). RET-He < 28 pg = carence martiale / fer indisponible. Sels ferreux 100-200 mg/j adulte et 10 mg/kg enfant pendant 2 à 3 mois puis demi-dose.",
        },
        {
          id: "hemoglobinopathies_m1_ucad",
          title: "Hémoglobinopathies : Drépanocytose & Thalassémies (M1)",
          cleanRootName: "Hémoglobinopathies : Drépanocytose & Thalassémies",
          sourceType: "library",
          wordCount: 2640,
          subject: "Hématologie",
          updatedAt: "Aujourd'hui",
          content:
            "Hémoglobinopathies (Prof. Saliou Diop, Master 1 Hématologie Clinique). Drépanocytose : mutation GAG -> GTG du codon 6 du gène bêta (Glu -> Val). Sénégal : 8-10 % de porteurs AS, 0,2-0,5 % de formes majeures. Électrophorèse SS : HbS > 80 %, HbA2 2-3 %, HbF < 15 %. Hydroxyurée : dose initiale 15 mg/kg/j (-50 % si clairance < 60 ml/min), max 35 mg/kg/j, arrêt provisoire si PNN < 1 G/L ou Plaquettes < 100 G/L. Oracilline : 100 000 UI/kg/j si <= 10 kg, 50 000 UI/kg/j si > 10 kg jusqu'à 10 ans.",
        },
      ];
      demoCourses.forEach(addCourse);

      // 3. Récupération distante sécurisée depuis Supabase
      try {
        const { data } = await supabase
          .from("courses")
          .select("id, title, content, created_at")
          .order("created_at", { ascending: false })
          .limit(40);

        if (Array.isArray(data)) {
          for (const row of data) {
            if (row && row.title && row.content) {
              addCourse({
                id: String(row.id),
                title: String(row.title),
                cleanRootName: extractCleanRootName(String(row.title)),
                content: String(row.content),
                sourceType: "library",
                wordCount: String(row.content).split(/\s+/).filter(Boolean).length,
                subject: detectSpecialtyFromText(String(row.title), String(row.content)),
                updatedAt: row.created_at
                  ? new Date(row.created_at).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "short",
                    })
                  : "Récemment",
              });
            }
          }
        }
      } catch {
        // Mode hors-ligne
      }

      const filteredList = filterOutTombstoned("course", list);
      setLibraryCourses(filteredList);

      // Conserver ou initialiser le cours sélectionné
      setSelectedCourseId((prev) => {
        if (prev && filteredList.some((c) => c.id === prev)) return prev;
        return filteredList[0]?.id || "anemies_2026_ucad";
      });
    }
    loadCourses();
  }, []);

  // Fermeture automatique du widget flèche (‹) et du menu ••• au clic extérieur
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (widgetExpanded && widgetRootRef.current && !widgetRootRef.current.contains(target)) {
        setWidgetExpanded(false);
      }
      if (openDropdownSeriesId !== null && !target.closest("[data-dropdown-container]")) {
        setOpenDropdownSeriesId(null);
      }
    };
    document.addEventListener("click", handleOutsideClick);
    return () => document.removeEventListener("click", handleOutsideClick);
  }, [widgetExpanded, openDropdownSeriesId]);

  const selectedCourse = useMemo(
    () => libraryCourses.find((c) => c.id === selectedCourseId) || libraryCourses[0],
    [libraryCourses, selectedCourseId]
  );

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    set.add("Tous");
    libraryCourses.forEach((c) => {
      const s = c.subject?.trim();
      if (s) set.add(s);
    });
    return Array.from(set);
  }, [libraryCourses]);

  const filteredLibraryCourses = useMemo(() => {
    return libraryCourses.filter((c) => {
      const query = biblioSearch.trim().toLowerCase();
      const matchesSearch =
        !query ||
        c.title.toLowerCase().includes(query) ||
        c.cleanRootName.toLowerCase().includes(query) ||
        (c.subject && c.subject.toLowerCase().includes(query)) ||
        c.content.toLowerCase().includes(query);

      const matchesSubject =
        selectedBiblioSubject === "Tous" ||
        (c.subject && c.subject.toLowerCase() === selectedBiblioSubject.toLowerCase());

      return matchesSearch && matchesSubject;
    });
  }, [libraryCourses, biblioSearch, selectedBiblioSubject]);

  const activeSeries = useMemo(
    () => seriesList.find((s) => s.id === activeSeriesId) || seriesList[0],
    [seriesList, activeSeriesId]
  );

  const computeSeriesStats = (series?: QuizSeriesSession) => {
    if (!series) return { total: 0, found: 0, missed: 0, answered: 0, pct: 0 };
    const total = series.questions.length;
    let found = 0;
    let missed = 0;
    const ansMap = series.userAnswers || {};
    for (const q of series.questions) {
      const a = ansMap[q.id];
      if (a && a.validated) {
        if (a.isCorrect) found++;
        else missed++;
      }
    }
    const answered = found + missed;
    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;
    return { total, found, missed, answered, pct };
  };

  // Upload d'un fichier local via useFileReader (PDF, DOCX, PPTX, ODT, RTF, OCR hybride) + persistance localStorage & Supabase
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      triggerToast(`Lecture de ${file.name} en cours…`);
      const readRes = await readFile(file, { mode: "courses" });
      if (!readRes.success || !readRes.content || readRes.content.trim().length < 30) {
        triggerToast(readRes.error || `Impossible de lire le fichier ${file.name}`);
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }

      const text = readRes.content.trim();
      const cleanTitle = file.name.replace(/\.[^/.]+$/, "");
      const detectedSubject = detectSpecialtyFromText(file.name, text);
      const localId = `upload_${Date.now()}`;
      const newCourse: CourseSourceItem = {
        id: localId,
        title: cleanTitle,
        cleanRootName: extractCleanRootName(file.name),
        content: text,
        sourceType: "upload",
        wordCount: Math.max(1, text.split(/\s+/).filter(Boolean).length),
        subject: detectedSubject,
        updatedAt: "Aujourd'hui",
      };

      setLibraryCourses((prev) => [newCourse, ...prev]);
      setSelectedCourseId(newCourse.id);

      // Persistance locale dans la bibliothèque pour survivre au rafraîchissement
      try {
        const existing = getSavedCourses();
        const stored: StoredCourse = {
          id: newCourse.id,
          code: detectedSubject.slice(0, 4).toUpperCase(),
          title: newCourse.title,
          content: newCourse.content,
          subject: detectedSubject,
          wordCount: newCourse.wordCount,
          updatedAt: new Date().toISOString(),
          fileName: file.name,
        };
        const merged = [stored, ...existing.filter((c) => c.id !== stored.id)].slice(0, 60);
        localStorage.setItem(COURSES_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // Quota localStorage plein
      }

      // Persistance cloud Supabase courses (si connecté)
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user) {
          const { data: inserted } = await supabase
            .from("courses")
            .insert({
              user_id: authData.user.id,
              title: newCourse.title,
              content: newCourse.content.slice(0, 250000),
            })
            .select("id")
            .single();
          if (inserted?.id) {
            const remoteId = String(inserted.id);
            setLibraryCourses((prev) =>
              prev.map((c) => (c.id === localId ? { ...c, id: remoteId } : c))
            );
            setSelectedCourseId((curr) => (curr === localId ? remoteId : curr));
          }
        }
      } catch {
        // Mode hors-ligne
      }

      triggerToast(`Fichier importé et enregistré : ${newCourse.title}`);
    } catch {
      triggerToast(`Impossible de lire le fichier ${file.name}`);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleToggleFormat = (fmtId: QuestionArchetype) => {
    setSelectedFormats((prev) => {
      if (prev.includes(fmtId)) {
        return prev.length > 1 ? prev.filter((x) => x !== fmtId) : prev;
      }
      return [...prev, fmtId];
    });
  };

  // Import d'annales pour calibrer le style du professeur (Options ••• → Calibrer sur une annale)
  const handleAnnaleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      try {
        const res = await readFile(file, { mode: "annales" });
        if (res.success && res.content && res.content.trim().length > 20) {
          setAnnaleFiles((prev) => [
            ...prev,
            {
              id: `annale_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              excerpt: res.content.trim().slice(0, 2800),
            },
          ]);
          triggerToast(`Annale calibrée : ${file.name}`);
        } else {
          triggerToast(res.error || `Impossible d'extraire l'annale ${file.name}`);
        }
      } catch {
        triggerToast(`Erreur de lecture sur ${file.name}`);
      }
    }
    if (annaleInputRef.current) annaleInputRef.current.value = "";
  };

  // Création manuelle d'une question (Options ••• → Créer manuellement)
  const handleAddManualQuestion = () => {
    const cleanStem = manualStem.trim();
    const cleanedOpts = manualOptions.map((o) => o.trim());
    if (cleanStem.length < 10 || cleanedOpts.filter(Boolean).length < 2) {
      triggerToast("Renseignez un énoncé (≥ 10 caractères) et au moins 2 propositions.");
      return;
    }

    const newQ: QuizQuestion = {
      id: `manual_${Date.now()}`,
      index: 1,
      archetype: "complement_multiple",
      cognitiveTier: selectedStyle === "professeurs" ? "discernement" : "mecanismes",
      conceptTag: selectedCourse?.subject || "Création manuelle",
      stem: cleanStem,
      options: LETTERS.map((letter, idx) => ({
        letter,
        text: cleanedOpts[idx] || `Proposition ${letter}`,
        rationale:
          letter === manualCorrect
            ? manualExplanation.trim() || "Proposition exacte."
            : "Proposition inexacte.",
      })),
      correctLetter: manualCorrect,
      globalExplanation:
        manualExplanation.trim() ||
        `La réponse exacte est la proposition ${manualCorrect}.`,
    };

    const nextNum = seriesList.length + 1;
    const manualSeriesId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `serie_manual_${Date.now()}`;

    const manualSeries: QuizSeriesSession = {
      id: manualSeriesId,
      courseRootTitle: selectedCourse?.title || "Série personnalisée",
      seriesNumber: nextNum,
      displayTitle: `Série ${nextNum}`,
      createdAt: formatMinuteTimestamp(),
      archetypes: ["complement_multiple"],
      cognitiveTier: newQ.cognitiveTier,
      questions: [newQ],
      userAnswers: {},
    };

    setSeriesList((prev) => [manualSeries, ...prev]);
    setActiveSeriesId(manualSeries.id);
    setExamMode(false);
    setActiveStage("reading");
    setManualStem("");
    setManualOptions(["", "", "", "", ""]);
    setManualCorrect("A");
    setManualExplanation("");
    void persistSeriesToCloud(manualSeries, selectedCourse?.subject);
    triggerToast("Question manuelle ajoutée — passation prête.");
  };

  // Rayure de distracteurs (clic droit ou touche X)
  const handleToggleStrike = (questionId: string, letter: OptionLetter) => {
    setStruckOptions((prev) => {
      const current = prev[questionId] || [];
      const exists = current.includes(letter);
      return {
        ...prev,
        [questionId]: exists ? current.filter((l) => l !== letter) : [...current, letter],
      };
    });
  };

  // Génération par lots (max 10 QCM/lot) avec fenêtre glissante sur tout le cours, mémoire anti-répétition & synchro cloud
  const handleGenerateSeries = async () => {
    if (!selectedCourse || isGenerating) return;
    setIsGenerating(true);

    const nextNum = seriesList.length + 1;
    const newSeriesId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `serie_${Date.now()}`;
    const tier: CognitiveTier = selectedStyle === "professeurs" ? "discernement" : "mecanismes";
    const engine = selectedStyle === "professeurs" ? "dawia2" : "dawia1";

    try {
      const formatMap: Record<QuestionArchetype, DocimologicalFormat> = {
        complement_multiple: "election",
        censure: "censure",
        election_censure: "choix_multiple",
        groupage: "groupage",
        jumelage: "jumelage",
        association: "association",
      };
      const scheduledFormats = selectedFormats.map((f) => formatMap[f] || "election");
      const BATCH_SIZE = 10;
      const totalBatches = Math.max(1, Math.ceil(questionCount / BATCH_SIZE));

      // Mémoire anti-répétition persistée (plus de pastStems: [] codé en dur)
      const courseMemory = getCourseGenerationMemory(selectedCourse.cleanRootName);
      const accumulatedPastStems = [...courseMemory.pastStems];
      let accumulatedQuestions: QuizQuestion[] = [];
      const accumulatedValidated: NormalizedQcmQuestion[] = [];
      let seriesInserted = false;

      for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
        const batchStartIndex = batchIdx * BATCH_SIZE;
        const batchTargetCount = Math.min(BATCH_SIZE, questionCount - batchStartIndex);
        const courseWindow = sliceCourseWindow(selectedCourse.content, batchIdx, totalBatches, 24000);

        let batchRaw: Record<string, unknown>[] = [];
        try {
          const annaleCalibrationDirective =
            annaleFiles.length > 0
              ? `\n\nCALIBRAGE ANNALES FACULTÉ (${annaleFiles.length} sujet(s)) — Imite fidèlement le style rédactionnel, le niveau de précision et les tournures de ces annales :\n${annaleFiles
                  .map((a) => `[${a.name}]\n${a.excerpt.slice(0, 1200)}`)
                  .join("\n---\n")}`
              : "";
          const systemPrompt = `Tu es un Professeur Agrégé de Médecine. Génère exactement ${batchTargetCount} QCM médicaux rigoureux sur le cours "${selectedCourse.title}" conformes aux règles NBME.${annaleCalibrationDirective}`;
          const batchPrompt = buildUniversalDocimologicalBatchPrompt({
            courseTitle: selectedCourse.cleanRootName,
            courseChunk: courseWindow,
            batchFormats: Array.from(
              { length: batchTargetCount },
              (_, k) => scheduledFormats[(batchStartIndex + k) % scheduledFormats.length]
            ),
            batchStartIndex,
            difficulty: tier,
            sessionNumber: nextNum,
            pastStems: accumulatedPastStems.slice(-50),
          });
          const dawiaRaw = await callDawiaEngine(engine, systemPrompt, batchPrompt, 0.3);
          if (dawiaRaw) {
            const parsed = repairAndParseQuizJson(dawiaRaw);
            const arr = Array.isArray(parsed) ? parsed : parsed?.questions || [];
            if (Array.isArray(arr) && arr.length > 0) batchRaw = arr as Record<string, unknown>[];
          }
        } catch (err) {
          if (batchIdx === 0 && err instanceof Error && /quota|authentif|abonnement/i.test(err.message)) {
            triggerToast(err.message);
            return;
          }
        }

        const validatedBatch = sanitizeAndValidateQuestions(
          batchRaw,
          selectedCourse.cleanRootName,
          {
            expectedCount: batchTargetCount,
            selectedFormats: scheduledFormats,
            courseText: courseWindow,
            difficulty: tier,
            sessionNumber: nextNum + batchIdx,
          }
        );
        accumulatedValidated.push(...validatedBatch);

        const mappedBatchRaw = mapNormalizedToQuizQuestions(
          validatedBatch,
          newSeriesId,
          accumulatedQuestions.length,
          selectedFormats,
          tier,
          selectedCourse.cleanRootName
        );
        const mappedBatch = deduplicateQuestionsSemantically(
          mappedBatchRaw,
          accumulatedQuestions.map((q) => q.stem),
          0.74
        );

        for (const q of mappedBatch) {
          accumulatedPastStems.push(q.stem);
        }

        accumulatedQuestions = enforceEquismeOnQuestions([
          ...accumulatedQuestions,
          ...mappedBatch,
        ]);

        const snapshotSeries: QuizSeriesSession = {
          id: newSeriesId,
          courseRootTitle: selectedCourse.title,
          seriesNumber: nextNum,
          displayTitle: facultyExamPreset ? `Épreuve Faculté ${nextNum}` : `Série ${nextNum}`,
          createdAt: formatMinuteTimestamp(),
          archetypes: selectedFormats,
          cognitiveTier: tier,
          questions: accumulatedQuestions,
          userAnswers: {},
          examTimeLimitSec: facultyExamPreset ? 3600 : null,
          isFacultyExamPreset: facultyExamPreset,
        };

        if (!seriesInserted) {
          seriesInserted = true;
          setSeriesList((prev) => [snapshotSeries, ...prev]);
          setActiveSeriesId(snapshotSeries.id);
          setExamMode(facultyExamPreset);
          if (facultyExamPreset) setExamSecondsLeft(3600);
          setActiveStage("reading");
        } else {
          setSeriesList((prev) =>
            prev.map((s) =>
              s.id === snapshotSeries.id ? { ...s, questions: accumulatedQuestions } : s
            )
          );
        }
      }

      if (accumulatedQuestions.length > 0) {
        recordCourseGenerationMemory(
          selectedCourse.cleanRootName,
          accumulatedValidated
        );
        const finalSeries: QuizSeriesSession = {
          id: newSeriesId,
          courseRootTitle: selectedCourse.title,
          seriesNumber: nextNum,
          displayTitle: `Série ${nextNum}`,
          createdAt: formatMinuteTimestamp(),
          archetypes: selectedFormats,
          cognitiveTier: tier,
          questions: accumulatedQuestions,
          userAnswers: {},
        };
        void persistSeriesToCloud(finalSeries, selectedCourse.subject);
        triggerToast(
          `${finalSeries.displayTitle} générée (${accumulatedQuestions.length} QCM • ${finalSeries.createdAt})`
        );
      }
    } finally {
      setIsGenerating(false);
    }
  };

  // Téléchargement vectoriel HD au format PDF
  const handleDownloadSeriesPDF = async (series: QuizSeriesSession) => {
    try {
      const quizData: QuizData = {
        title: `${series.displayTitle} — ${series.courseRootTitle}`,
        subject: series.courseRootTitle,
        difficultyLabel: series.cognitiveTier === "discernement" ? "Haute Docimologie (Sélectif)" : "Standard Faculté",
        formatLabel: "Série Docimologique Multiformats",
        includeAnswerGrid: true,
        includeAnswerKey: true,
        questions: series.questions.map((q) => ({
          question: q.stem,
          qcmType: q.archetype,
          options: q.options.map((o) => ({
            label: o.letter,
            text: o.text,
            isCorrect: o.letter === q.correctLetter,
          })),
          choices: q.options.map((o) => `${o.letter}. ${o.text}`),
          correct: [q.correctLetter],
          explanation: q.globalExplanation,
        })),
      };
      await exportQuizToPDF(quizData);
      triggerToast(`PDF vectoriel généré pour ${series.displayTitle}`);
    } catch (err) {
      console.error("PDF export fallback to TXT:", err);
      handleDownloadSeries(series);
    }
  };

  // Téléchargement d'une série depuis le menu •••
  const handleDownloadSeries = (series: QuizSeriesSession) => {
    const lines: string[] = [];
    lines.push("====================================================================");
    lines.push(`DAWJANG — ${series.displayTitle.toUpperCase()} (${series.courseRootTitle})`);
    lines.push(`Date : ${series.createdAt} • ${series.questions.length} questions`);
    lines.push("====================================================================\n");

    series.questions.forEach((q, idx) => {
      lines.push(`Question ${idx + 1} — ${q.stem}`);
      q.options.forEach((opt) => {
        lines.push(`   ${opt.letter}. ${opt.text}`);
      });
      lines.push(`   Réponse exacte : ${q.correctLetter}`);
      lines.push(`   Justification : ${q.globalExplanation}\n`);
    });

    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${series.displayTitle}_${series.courseRootTitle}`
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .concat(".txt");
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    triggerToast(`Questionnaire téléchargé (${series.displayTitle})`);
  };

  // Sélection et validation des propositions A–E
  const handlePickOption = (questionId: string, letter: OptionLetter) => {
    if (!activeSeries) return;
    const currentAns = activeSeries.userAnswers?.[questionId];
    if (currentAns?.validated) return;

    setSeriesList((prev) =>
      prev.map((s) =>
        s.id === activeSeries.id
          ? {
              ...s,
              userAnswers: {
                ...(s.userAnswers || {}),
                [questionId]: { picked: letter, validated: false, isCorrect: false },
              },
            }
          : s
      )
    );
  };

  const syncFsrsCardToCloud = async (card: QcmFsrs6Card) => {
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) return;
      await supabase
        .from("qcm_fsrs_reviews" as never)
        .upsert(
          {
            user_id: authData.user.id,
            question_fingerprint: card.fingerprint,
            series_id: card.seriesId,
            course_title: card.courseTitle,
            stem: card.stem,
            correct_letter: card.correctLetter,
            global_explanation: card.globalExplanation,
            question_snapshot: card.questionSnapshot,
            stability: card.stability,
            difficulty: card.difficulty,
            decay: card.decay,
            due_at: new Date(card.dueAt).toISOString(),
            last_review_at: new Date(card.lastReviewAt).toISOString(),
            reps: card.reps,
            lapses: card.lapses,
            last_error_cause: card.lastErrorCause || null,
            updated_at: new Date().toISOString(),
          } as never,
          { onConflict: "user_id,question_fingerprint" } as never
        );
    } catch {
      // Sauvegarde locale FSRS-6 déjà persistée
    }
  };

  const handleValidateQuestion = (question: QuizQuestion) => {
    if (!activeSeries) return;
    const currentAns = activeSeries.userAnswers?.[question.id];
    if (!currentAns?.picked) return;

    const isCorrect = currentAns.picked === question.correctLetter;
    const hintUsed = Boolean(revealedHints[question.id]);

    setSeriesList((prev) =>
      prev.map((s) =>
        s.id === activeSeries.id
          ? {
              ...s,
              userAnswers: {
                ...(s.userAnswers || {}),
                [question.id]: {
                  picked: currentAns.picked,
                  validated: true,
                  isCorrect,
                  hintUsed,
                },
              },
            }
          : s
      )
    );

    // Planification FSRS-6 automatique si la question est ratée ou résolue avec indice
    if (!isCorrect || hintUsed) {
      const { card, allCards } = recordQcmFsrs6Outcome({
        seriesId: activeSeries.id,
        courseTitle: activeSeries.courseRootTitle,
        question,
        isCorrect,
        hintUsed,
      });
      setFsrsQueue(allCards);
      void syncFsrsCardToCloud(card);
    }
  };

  const handleLogErrorCause = (question: QuizQuestion, cause: CognitiveErrorCause) => {
    if (!activeSeries) return;
    const currentAns = activeSeries.userAnswers?.[question.id];
    setSeriesList((prev) =>
      prev.map((s) =>
        s.id === activeSeries.id
          ? {
              ...s,
              userAnswers: {
                ...(s.userAnswers || {}),
                [question.id]: {
                  picked: currentAns?.picked ?? null,
                  validated: true,
                  isCorrect: Boolean(currentAns?.isCorrect),
                  hintUsed: currentAns?.hintUsed,
                  errorCause: cause,
                },
              },
            }
          : s
      )
    );
    const { card, allCards } = recordQcmFsrs6Outcome({
      seriesId: activeSeries.id,
      courseTitle: activeSeries.courseRootTitle,
      question,
      isCorrect: Boolean(currentAns?.isCorrect),
      hintUsed: currentAns?.hintUsed,
      errorCause: cause,
    });
    setFsrsQueue(allCards);
    void syncFsrsCardToCloud(card);
    triggerToast("Cause enregistrée — question planifiée dans FSRS-6.");
  };

  const handleStartFsrsReviewSession = () => {
    if (dueFsrsCards.length === 0) {
      triggerToast("Aucun QCM en attente de révision FSRS-6 aujourd'hui.");
      return;
    }
    const reviewQuestions = dueFsrsCards.slice(0, 20).map((c, idx) => ({
      ...c.questionSnapshot,
      id: `fsrs_${c.fingerprint}_${idx}`,
      index: idx + 1,
    }));
    const reviewSeries: QuizSeriesSession = {
      id: `fsrs_review_${Date.now()}`,
      courseRootTitle: "Révision ciblée FSRS-6 (QCM ratés & hésitations)",
      seriesNumber: seriesList.length + 1,
      displayTitle: `Rattrapage FSRS-6 (${reviewQuestions.length})`,
      createdAt: formatMinuteTimestamp(),
      archetypes: ["complement_multiple"],
      cognitiveTier: "discernement",
      questions: reviewQuestions,
      userAnswers: {},
    };
    setSeriesList((prev) => [reviewSeries, ...prev]);
    setActiveSeriesId(reviewSeries.id);
    setExamMode(false);
    setExamSecondsLeft(null);
    setActiveStage("reading");
  };

  const handleRetryQuestion = (questionId: string) => {
    if (!activeSeries) return;
    setSeriesList((prev) =>
      prev.map((s) =>
        s.id === activeSeries.id
          ? {
              ...s,
              userAnswers: {
                ...(s.userAnswers || {}),
                [questionId]: { picked: null, validated: false, isCorrect: false },
              },
            }
          : s
      )
    );
  };

  const handleFinishSeries = () => {
    if (!activeSeries) return;
    const updatedAnswers: Record<string, UserQuestionAnswerState> = {
      ...(activeSeries.userAnswers || {}),
    };
    activeSeries.questions.forEach((q) => {
      const curr = updatedAnswers[q.id];
      if (curr && curr.picked && !curr.validated) {
        updatedAnswers[q.id] = {
          picked: curr.picked,
          validated: true,
          isCorrect: curr.picked === q.correctLetter,
        };
      }
    });

    setSeriesList((prev) =>
      prev.map((s) => (s.id === activeSeries.id ? { ...s, userAnswers: updatedAnswers } : s))
    );
    setExamMode(false);
    setWidgetExpanded(true);
    triggerToast("Série complétée — consultez votre avancement dans le panneau latéral.");
  };

  // Vrai Mode Infini : appelle le serveur sur la tranche suivante du cours avec exclusions des énoncés déjà posés
  const handleAppendInfiniteQuestions = async () => {
    if (!activeSeries || isAppendingInfinite) return;
    const sourceCourse =
      libraryCourses.find(
        (c) =>
          c.title.toLowerCase() === activeSeries.courseRootTitle.toLowerCase() ||
          c.cleanRootName.toLowerCase() === activeSeries.courseRootTitle.toLowerCase()
      ) || selectedCourse;

    if (!sourceCourse || !sourceCourse.content || sourceCourse.content.trim().length < 30) {
      triggerToast("Sélectionnez d'abord un cours source pour générer de nouvelles questions.");
      return;
    }

    setIsAppendingInfinite(true);
    try {
      const startIdx = activeSeries.questions.length;
      const batchCount = 5;
      const formatMap: Record<QuestionArchetype, DocimologicalFormat> = {
        complement_multiple: "election",
        censure: "censure",
        election_censure: "choix_multiple",
        groupage: "groupage",
        jumelage: "jumelage",
        association: "association",
      };
      const formats = activeSeries.archetypes?.length ? activeSeries.archetypes : selectedFormats;
      const scheduledFormats = formats.map((f) => formatMap[f] || "election");
      const batchFormats = Array.from(
        { length: batchCount },
        (_, k) => scheduledFormats[(startIdx + k) % scheduledFormats.length]
      );

      const courseMem = getCourseGenerationMemory(sourceCourse.cleanRootName);
      const pastStems = Array.from(
        new Set([...courseMem.pastStems, ...activeSeries.questions.map((q) => q.stem)])
      ).slice(-60);

      const sliceIdx = Math.floor(startIdx / batchCount);
      const totalSlices = Math.max(2, Math.ceil(sourceCourse.content.length / 18000));
      const courseWindow = sliceCourseWindow(
        sourceCourse.content,
        sliceIdx % totalSlices,
        totalSlices,
        24000
      );

      let rawAdded: Record<string, unknown>[] = [];
      try {
        const systemPrompt = `Tu es un Professeur Agrégé de Médecine. Génère exactement ${batchCount} nouveaux QCM inédits sur "${sourceCourse.title}" sans répéter aucun énoncé existant.`;
        const prompt = buildUniversalDocimologicalBatchPrompt({
          courseTitle: sourceCourse.cleanRootName,
          courseChunk: courseWindow,
          batchFormats,
          batchStartIndex: startIdx,
          difficulty: activeSeries.cognitiveTier || "mecanismes",
          sessionNumber: activeSeries.seriesNumber + sliceIdx + 1,
          pastStems,
        });
        const engine = activeSeries.cognitiveTier === "discernement" ? "dawia2" : "dawia1";
        const reply = await callDawiaEngine(engine, systemPrompt, prompt, 0.35);
        if (reply) {
          const parsed = repairAndParseQuizJson(reply);
          const arr = Array.isArray(parsed) ? parsed : parsed?.questions || [];
          if (Array.isArray(arr) && arr.length > 0) rawAdded = arr as Record<string, unknown>[];
        }
      } catch (err) {
        if (err instanceof Error && /quota|authentif|abonnement/i.test(err.message)) {
          triggerToast(err.message);
          return;
        }
      }

      const validated = sanitizeAndValidateQuestions(rawAdded, sourceCourse.cleanRootName, {
        expectedCount: batchCount,
        selectedFormats: scheduledFormats,
        courseText: courseWindow,
        difficulty: activeSeries.cognitiveTier || "mecanismes",
        sessionNumber: activeSeries.seriesNumber + sliceIdx + 1,
      });

      const addedRaw = mapNormalizedToQuizQuestions(
        validated,
        `${activeSeries.id}_inf_${Date.now()}`,
        startIdx,
        formats,
        activeSeries.cognitiveTier || "mecanismes",
        sourceCourse.cleanRootName
      );
      const added = deduplicateQuestionsSemantically(
        addedRaw,
        activeSeries.questions.map((q) => q.stem),
        0.74
      );

      if (added.length === 0) {
        triggerToast("Impossible de générer de nouvelles questions sur ce cours.");
        return;
      }

      recordCourseGenerationMemory(
        sourceCourse.cleanRootName,
        validated
      );

      const merged = enforceEquismeOnQuestions([...activeSeries.questions, ...added]);
      const updatedSeries: QuizSeriesSession = { ...activeSeries, questions: merged };
      setSeriesList((prev) =>
        prev.map((s) => (s.id === activeSeries.id ? updatedSeries : s))
      );
      void persistSeriesToCloud(updatedSeries, sourceCourse.subject);
      triggerToast(`+ ${added.length} nouvelles questions inédites ajoutées.`);
    } finally {
      setIsAppendingInfinite(false);
    }
  };

  const activeStats = computeSeriesStats(activeSeries);

  // Raccourcis clavier complets (Cmd/Ctrl+K, A-E / 1-5, Entrée, X, J/K / flèches)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((open) => !open);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping || commandOpen || activeStage !== "reading" || !activeSeries) return;

      const questions = activeSeries.questions;
      if (questions.length === 0) return;
      const safeIdx = Math.max(0, Math.min(focusedQuestionIndex, questions.length - 1));
      const focusedQ = questions[safeIdx];
      if (!focusedQ) return;

      const key = e.key.toLowerCase();
      const letterIdxMap: Record<string, number> = {
        a: 0,
        b: 1,
        c: 2,
        d: 3,
        e: 4,
        "1": 0,
        "2": 1,
        "3": 2,
        "4": 3,
        "5": 4,
      };

      if (key in letterIdxMap) {
        const opt = focusedQ.options[letterIdxMap[key]];
        if (opt) {
          e.preventDefault();
          handlePickOption(focusedQ.id, opt.letter);
        }
        return;
      }

      if (key === "enter") {
        e.preventDefault();
        const ans = activeSeries.userAnswers?.[focusedQ.id];
        if (!examMode && ans?.picked && !ans.validated) {
          handleValidateQuestion(focusedQ);
        } else if (safeIdx < questions.length - 1) {
          const nextIdx = safeIdx + 1;
          setFocusedQuestionIndex(nextIdx);
          document
            .getElementById(`card-${questions[nextIdx].id}`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }

      if (key === "j" || key === "arrowdown") {
        if (safeIdx < questions.length - 1) {
          e.preventDefault();
          const nextIdx = safeIdx + 1;
          setFocusedQuestionIndex(nextIdx);
          document
            .getElementById(`card-${questions[nextIdx].id}`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }

      if (key === "k" || key === "arrowup") {
        if (safeIdx > 0) {
          e.preventDefault();
          const prevIdx = safeIdx - 1;
          setFocusedQuestionIndex(prevIdx);
          document
            .getElementById(`card-${questions[prevIdx].id}`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }

      if (key === "x") {
        e.preventDefault();
        const ans = activeSeries.userAnswers?.[focusedQ.id];
        const targetLetter =
          (hoveredOption?.qId === focusedQ.id ? hoveredOption.letter : null) ||
          ans?.picked ||
          focusedQ.options[0]?.letter;
        if (targetLetter) {
          handleToggleStrike(focusedQ.id, targetLetter);
        }
        return;
      }

      if (key === "i") {
        e.preventDefault();
        setRevealedHints((prev) => ({ ...prev, [focusedQ.id]: !prev[focusedQ.id] }));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStage, activeSeries, focusedQuestionIndex, hoveredOption, commandOpen, examMode]);

  // Compte à rebours Épreuve Faculté (60 min) en mode examen chronométré
  useEffect(() => {
    if (activeStage !== "reading" || !examMode || examSecondsLeft === null) return;
    if (examSecondsLeft <= 0) {
      handleFinishSeries();
      setExamSecondsLeft(null);
      return;
    }
    const timer = window.setInterval(() => {
      setExamSecondsLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStage, examMode, examSecondsLeft]);

  const filteredSeries = useMemo(() => {
    const q = librarySearch.toLowerCase().trim();
    if (!q) return seriesList;
    return seriesList.filter(
      (s) =>
        s.courseRootTitle.toLowerCase().includes(q) ||
        s.displayTitle.toLowerCase().includes(q) ||
        s.createdAt.toLowerCase().includes(q)
    );
  }, [seriesList, librarySearch]);

  // Rendu du menu Popover ••• (Lecture, Mode examen, Télécharger, Supprimer)
  const renderThreeDotsMenu = (series: QuizSeriesSession) => {
    const isOpen = openDropdownSeriesId === series.id;
    return (
      <div className="relative shrink-0 flex items-center" data-dropdown-container={series.id}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpenDropdownSeriesId(isOpen ? null : series.id);
          }}
          title="Options de la série"
          className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg sm:rounded-xl border border-transparent hover:border-border/80 hover:bg-secondary/90 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all shrink-0 cursor-pointer"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {isOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="craft-popover absolute right-0 top-9 w-48 sm:w-52 rounded-2xl p-1.5 z-50 select-none shadow-xl border border-border/80 bg-card/95 backdrop-blur-xl"
          >
            <button
              type="button"
              onClick={() => {
                setActiveSeriesId(series.id);
                setExamMode(false);
                setOpenDropdownSeriesId(null);
                setActiveStage("reading");
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-foreground hover:bg-secondary/90 flex items-center gap-2.5 transition-colors"
            >
              <svg className="w-3.5 h-3.5 text-primary shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Lecture</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSeriesId(series.id);
                setExamMode(true);
                setOpenDropdownSeriesId(null);
                setActiveStage("reading");
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-secondary/90 flex items-center gap-2.5 transition-colors"
            >
              <svg className="w-3.5 h-3.5 text-muted-foreground shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Mode examen</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenDropdownSeriesId(null);
                handleDownloadSeriesPDF(series);
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-secondary/90 flex items-center gap-2.5 transition-colors"
            >
              <svg className="w-3.5 h-3.5 text-primary shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span>Télécharger en PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenDropdownSeriesId(null);
                downloadAnkiCsv(series);
                triggerToast(`Export Anki (.csv) téléchargé pour ${series.displayTitle}.`);
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-secondary/90 flex items-center gap-2.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>Exporter pour Anki (.csv)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenDropdownSeriesId(null);
                handleDownloadSeries(series);
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-foreground hover:bg-secondary/90 flex items-center gap-2.5 transition-colors"
            >
              <svg className="w-3.5 h-3.5 text-muted-foreground shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <span>Télécharger (.txt)</span>
            </button>

            <div className="my-1 border-t border-border/80" />

            <button
              type="button"
              onClick={() => {
                setOpenDropdownSeriesId(null);
                if (seriesList.length <= 1) {
                  triggerToast("Conservez au moins une série dans la librairie.");
                  return;
                }
                const remaining = seriesList.filter((x) => x.id !== series.id);
                setSeriesList(remaining);
                if (activeSeriesId === series.id && remaining[0]) {
                  setActiveSeriesId(remaining[0].id);
                }
                triggerToast(`${series.displayTitle} supprimée.`);
              }}
              className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2.5 transition-colors"
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              <span>Supprimer</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground relative">
      <style>{CONSTRUCTEUR_SCOPED_CSS}</style>

      {/* EN-TÊTE QUIET CHROME : 3 VUES CALMES (Créer · Mes séries · Passation) */}
      <header className="sticky top-0 z-20 bg-background/90 backdrop-blur-xl border-b border-border/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-[17px] sm:text-[19px] font-semibold tracking-[-0.022em] text-foreground truncate">
              Constructeur de QCM
            </h1>
            <span className="text-muted-foreground/40 text-sm hidden sm:inline">/</span>
            <span className="text-[13px] font-medium text-muted-foreground truncate hidden sm:inline">
              {activeStage === "studio"
                ? "Créer"
                : activeStage === "library"
                ? "Mes séries"
                : "Passation"}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <nav
              aria-label="Navigation Constructeur de QCM"
              className="inline-flex items-center p-1 rounded-xl bg-secondary/90 border border-border/80 shrink-0"
            >
              <button
                type="button"
                onClick={() => setActiveStage("studio")}
                className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-all flex items-center gap-1.5 ${
                  activeStage === "studio"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>Créer</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveStage("library")}
                className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-all flex items-center gap-1.5 ${
                  activeStage === "library"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>Mes séries</span>
                <span className="font-mono-metric text-xs px-1.5 py-0.2 rounded-md bg-background/90 text-foreground font-semibold">
                  {seriesList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveStage("reading")}
                className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-all flex items-center gap-1.5 ${
                  activeStage === "reading"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                <span>Passation</span>
              </button>
            </nav>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title="Palette rapide (⌘K ou Ctrl+K)"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-border/80 bg-card/80 hover:bg-secondary text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="font-mono-metric">⌘K</span>
            </button>
          </div>
        </div>
      </header>

      {/* CORPS PRINCIPAL */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-8">
        {/* ================================================================= */}
        {/* VOLET 1 : STUDIO DE CONFIGURATION (Zéro bouton "Voir le cours")   */}
        {/* ================================================================= */}
        {activeStage === "studio" && (
          <section className="max-w-3xl mx-auto">
            <div className="craft-surface rounded-2xl divide-y divide-border/80">
              {/* 1. Source : Importer ou Bibliothèque */}
              <div className="p-6 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-foreground">Support de cours</h2>
                    <p className="text-xs text-muted-foreground">
                      Importez un document local ou sélectionnez un cours de votre bibliothèque
                    </p>
                  </div>

                  <div className="inline-flex p-1 rounded-xl bg-secondary border border-border/80">
                    <button
                      type="button"
                      onClick={() => setSourceTab("import")}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        sourceTab === "import"
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Importer
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceTab("biblio")}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        sourceTab === "biblio"
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Bibliothèque
                    </button>
                  </div>
                </div>

                {sourceTab === "import" ? (
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx,.pptx,.ppt,.odt,.rtf,.txt,.md"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="group rounded-xl border border-dashed border-border hover:border-primary/50 bg-background/50 hover:bg-secondary/40 px-6 py-7 text-center cursor-pointer transition-all"
                    >
                      <div className="w-10 h-10 rounded-xl bg-card border border-border flex items-center justify-center mx-auto mb-2.5 text-foreground/80 group-hover:text-primary group-hover:scale-105 transition-all shadow-sm">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                        </svg>
                      </div>
                      <p className="text-xs font-semibold text-foreground">
                        Cliquez pour importer votre fichier de cours (PDF, DOCX, TXT)
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Sélection immédiate du document pour la génération de vos QCM
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {/* Ligne de recherche & commutateur de vue */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                      <div className="relative flex-1">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                        <input
                          type="text"
                          value={biblioSearch}
                          onChange={(e) => setBiblioSearch(e.target.value)}
                          placeholder="Rechercher par titre, spécialité, mot-clé clinique..."
                          className="w-full h-10 pl-9 pr-9 rounded-xl bg-background/90 border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground/50 transition-colors shadow-2xs"
                        />
                        {biblioSearch && (
                          <button
                            type="button"
                            onClick={() => setBiblioSearch("")}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                            title="Effacer la recherche"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                        <span className="font-mono-metric text-[11px] text-muted-foreground px-1">
                          {filteredLibraryCourses.length} cours
                        </span>

                        {/* Boutons Bascule Mosaïque / Liste */}
                        <div className="inline-flex rounded-xl border border-border bg-secondary/60 p-0.5">
                          <button
                            type="button"
                            onClick={() => setBiblioLayout("mosaic")}
                            className={`p-1.5 rounded-lg text-xs transition-all ${
                              biblioLayout === "mosaic"
                                ? "bg-card text-foreground shadow-2xs font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                            title="Vue Mosaïque (Cartes)"
                          >
                            <LayoutGrid className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setBiblioLayout("list")}
                            className={`p-1.5 rounded-lg text-xs transition-all ${
                              biblioLayout === "list"
                                ? "bg-card text-foreground shadow-2xs font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                            title="Vue Liste (Haute densité)"
                          >
                            <List className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Filtres horizontaux par spécialité */}
                    {availableSubjects.length > 2 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
                        {availableSubjects.map((subj) => {
                          const isSelected = selectedBiblioSubject === subj;
                          return (
                            <button
                              key={subj}
                              type="button"
                              onClick={() => setSelectedBiblioSubject(subj)}
                              className={`px-3 py-1 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer border ${
                                isSelected
                                  ? "bg-foreground text-background border-foreground shadow-2xs font-semibold"
                                  : "bg-card/70 hover:bg-secondary border-border/80 text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {subj}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Contenu : Mosaïque ou Liste */}
                    {filteredLibraryCourses.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-border p-8 text-center bg-card/40 space-y-2">
                        <BookOpen className="h-7 w-7 text-muted-foreground mx-auto stroke-1" />
                        <p className="text-xs font-semibold text-foreground">
                          Aucun cours ne correspond à « {biblioSearch} »
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Modifiez votre recherche ou importez un nouveau document via l'onglet « Importer »
                        </p>
                      </div>
                    ) : biblioLayout === "mosaic" ? (
                      /* Grille Mosaïque Haute Définition */
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
                        {filteredLibraryCourses.map((c) => {
                          const active = c.id === selectedCourse?.id;
                          const style = getSpecialtyBadgeStyle(c.subject);
                          const excerpt = getClinicalExcerpt(c.content);
                          const readingMin = Math.max(1, Math.round(c.wordCount / 200));

                          return (
                            <div
                              key={c.id}
                              onClick={() => setSelectedCourseId(c.id)}
                              className={`group relative rounded-2xl p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3 text-left ${
                                active
                                  ? "bg-card border-foreground/60 shadow-md ring-2 ring-foreground/15"
                                  : "bg-card/80 border-border/90 hover:border-foreground/30 hover:shadow-xs hover:bg-card"
                              }`}
                            >
                              <div className="space-y-2">
                                {/* Ligne En-tête : Spécialité + Date */}
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${style.badgeClass}`}
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full ${style.dotColor}`} />
                                    {c.subject || "Médecine"}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground font-mono-metric">
                                    {c.updatedAt}
                                  </span>
                                </div>

                                {/* Titre du cours */}
                                <h3 className="text-[13px] font-bold text-foreground leading-snug line-clamp-2">
                                  {c.title}
                                </h3>

                                {/* Extrait clinique */}
                                <p className="text-[11px] text-muted-foreground/90 leading-relaxed line-clamp-2">
                                  {excerpt}
                                </p>
                              </div>

                              {/* Pied de carte : Volume de texte + Indicateur de sélection */}
                              <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-[10.5px] text-muted-foreground font-mono-metric">
                                  <span>{c.wordCount.toLocaleString("fr-FR")} mots</span>
                                  <span>•</span>
                                  <span>~{readingMin} min</span>
                                </div>

                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold transition-all ${
                                    active
                                      ? "bg-foreground text-background shadow-xs"
                                      : "bg-secondary text-muted-foreground group-hover:text-foreground group-hover:bg-secondary/90"
                                  }`}
                                >
                                  {active ? (
                                    <>
                                      <Check className="h-3 w-3" />
                                      Sélectionné
                                    </>
                                  ) : (
                                    "Choisir"
                                  )}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      /* Vue Liste Alignée Linear Style */
                      <div className="rounded-2xl border border-border/90 bg-card divide-y divide-border/70 max-h-[380px] overflow-y-auto">
                        {filteredLibraryCourses.map((c) => {
                          const active = c.id === selectedCourse?.id;
                          const style = getSpecialtyBadgeStyle(c.subject);
                          return (
                            <div
                              key={c.id}
                              onClick={() => setSelectedCourseId(c.id)}
                              className={`p-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                                active ? "bg-secondary/90" : "hover:bg-secondary/40"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                                    active
                                      ? "border-foreground bg-foreground text-background"
                                      : "border-border text-transparent"
                                  }`}
                                >
                                  <Check className="h-3 w-3 stroke-[3]" />
                                </div>

                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-bold text-foreground truncate max-w-sm">
                                      {c.title}
                                    </span>
                                    <span
                                      className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium border ${style.badgeClass}`}
                                    >
                                      {c.subject || "Médecine"}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-muted-foreground line-clamp-1">
                                    {getClinicalExcerpt(c.content, 90)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="text-[10px] font-mono-metric text-muted-foreground hidden sm:inline">
                                  {c.wordCount} mots
                                </span>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                                    active
                                      ? "bg-foreground text-background border-foreground"
                                      : "border-border text-muted-foreground"
                                  }`}
                                >
                                  {active ? "Actif" : "Choisir"}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Barre d'état exécutive du cours actif */}
                    {selectedCourse && (
                      <div className="mt-2.5 p-3 rounded-xl bg-card border border-border flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="relative flex h-2.5 w-2.5 shrink-0">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-foreground truncate">
                              {selectedCourse.title}
                            </div>
                            <div className="text-[10.5px] text-muted-foreground flex items-center gap-2">
                              <span>{selectedCourse.subject || "Médecine"}</span>
                              <span>•</span>
                              <span className="font-mono-metric">
                                {selectedCourse.wordCount.toLocaleString("fr-FR")} mots
                              </span>
                            </div>
                          </div>
                        </div>

                        <span className="font-mono-metric text-[10px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 shrink-0">
                          ✓ Prêt pour l'épreuve QCM
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Niveau d'exigence (Intention pédagogique sans jargon) */}
              <div className="p-6 sm:p-7 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[14px] font-semibold text-foreground">Niveau d'exigence</h2>
                  <span className="text-[13px] text-muted-foreground">
                    Couverture complète du support sélectionné
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedStyle("ia_progressif")}
                    className={`text-left p-4 rounded-xl border transition-all ${
                      selectedStyle === "ia_progressif"
                        ? "border-foreground bg-secondary/45"
                        : "border-border bg-background/40 hover:bg-secondary/30"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[13.5px] font-semibold text-foreground">
                        Entraînement
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          selectedStyle === "ia_progressif" ? "bg-primary" : "bg-border"
                        }`}
                      />
                    </div>
                    <p className="text-[13px] text-muted-foreground leading-relaxed">
                      Progression guidée sur chaque partie du cours pour consolider les mécanismes essentiels.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedStyle("professeurs")}
                    className={`text-left p-4 rounded-xl border transition-all ${
                      selectedStyle === "professeurs"
                        ? "border-foreground bg-secondary/45"
                        : "border-border bg-background/40 hover:bg-secondary/30"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[13.5px] font-semibold text-foreground">
                        Niveau Concours
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          selectedStyle === "professeurs" ? "bg-primary" : "bg-border"
                        }`}
                      />
                    </div>
                    <p className="text-[13px] text-muted-foreground leading-relaxed">
                      Exigence faculté : seuils biologiques précis, vignettes cliniques et pièges sélectifs.
                    </p>
                  </button>
                </div>
              </div>

              {/* 3. Divulgation progressive : Options avancées ••• (Formats, Annales, Manuel) */}
              <div className="p-6 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-[14px] font-semibold text-foreground">Options avancées</h2>
                      <span className="text-xs px-2 py-0.5 rounded-md bg-secondary text-muted-foreground font-medium">
                        {selectedFormats.length} format{selectedFormats.length > 1 ? "s" : ""}
                      </span>
                      {annaleFiles.length > 0 && (
                        <span className="text-xs px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium">
                          {annaleFiles.length} annale{annaleFiles.length > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-muted-foreground">
                      Formats d'examen, calibrage sur une annale ou rédaction manuelle d'une question
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAdvancedOptions((v) => !v)}
                    aria-expanded={showAdvancedOptions}
                    className="h-9 px-3.5 rounded-xl border border-border bg-card hover:bg-secondary text-[13px] font-medium text-foreground inline-flex items-center gap-2 transition-colors"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground" />
                    <span>{showAdvancedOptions ? "Masquer les options" : "Options •••"}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${
                        showAdvancedOptions ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {showAdvancedOptions && (
                  <div className="rounded-xl border border-border/80 divide-y divide-border/80 bg-background/40 overflow-hidden">
                    {/* Expander Row 1 : Formats d'examen */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveExpander((curr) => (curr === "formats" ? null : "formats"))
                        }
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-secondary/40 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ListChecks className="w-4 h-4 text-primary shrink-0" />
                          <div>
                            <div className="text-[13.5px] font-semibold text-foreground">
                              Formats d'examen
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Élection, Censure, Groupage, Jumelage, Association
                            </div>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${
                            activeExpander === "formats" ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {activeExpander === "formats" && (
                        <div className="px-4 pb-4 pt-1 space-y-3">
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => setSelectedFormats(QCM_FORMAT_CATALOG.map((f) => f.id))}
                              className="text-xs font-medium text-muted-foreground hover:text-foreground underline underline-offset-2"
                            >
                              Activer les 6 formats
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {QCM_FORMAT_CATALOG.map((f) => {
                              const checked = selectedFormats.includes(f.id);
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => handleToggleFormat(f.id)}
                                  className={`text-left p-3 rounded-xl border transition-all ${
                                    checked
                                      ? "border-foreground bg-secondary/45"
                                      : "border-border bg-card/60 hover:bg-secondary/20"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[13px] font-semibold text-foreground">
                                      {f.name}
                                    </span>
                                    <span
                                      className={`w-2 h-2 rounded-full ${
                                        checked ? "bg-primary" : "bg-border"
                                      }`}
                                    />
                                  </div>
                                  <div className="text-xs text-muted-foreground mt-0.5 truncate">
                                    {f.rule}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Expander Row 2 : Calibrer sur une annale */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveExpander((curr) => (curr === "annales" ? null : "annales"))
                        }
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-secondary/40 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GraduationCap className="w-4 h-4 text-primary shrink-0" />
                          <div>
                            <div className="text-[13.5px] font-semibold text-foreground">
                              Calibrer sur une annale
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Imite le style et la sélectivité d'un sujet de votre faculté
                            </div>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${
                            activeExpander === "annales" ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {activeExpander === "annales" && (
                        <div className="px-4 pb-4 pt-1 space-y-3">
                          <input
                            ref={annaleInputRef}
                            type="file"
                            multiple
                            accept=".pdf,.doc,.docx,.txt,.md"
                            onChange={handleAnnaleUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => annaleInputRef.current?.click()}
                            className="w-full rounded-xl border border-dashed border-border hover:border-primary/60 bg-card/70 hover:bg-secondary/40 px-4 py-4 text-center transition-colors"
                          >
                            <div className="text-[13px] font-semibold text-foreground">
                              Importer une ou plusieurs annales (PDF, DOCX, TXT)
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              Les questions générées reprendront les formulations et exigences du sujet.
                            </div>
                          </button>

                          {annaleFiles.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {annaleFiles.map((a) => (
                                <span
                                  key={a.id}
                                  className="inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-lg bg-card border border-border text-xs font-medium text-foreground"
                                >
                                  <span className="truncate max-w-[200px]">{a.name}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAnnaleFiles((prev) => prev.filter((item) => item.id !== a.id))
                                    }
                                    className="text-muted-foreground hover:text-rose-500 transition-colors"
                                    title={`Retirer ${a.name}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Expander Row 3 : Créer manuellement */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveExpander((curr) => (curr === "manual" ? null : "manual"))
                        }
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-secondary/40 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PenTool className="w-4 h-4 text-primary shrink-0" />
                          <div>
                            <div className="text-[13.5px] font-semibold text-foreground">
                              Créer manuellement
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Rédigez votre propre QCM avec propositions A–E et correction
                            </div>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${
                            activeExpander === "manual" ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {activeExpander === "manual" && (
                        <div className="px-4 pb-4 pt-2 space-y-3">
                          <textarea
                            rows={2}
                            value={manualStem}
                            onChange={(e) => setManualStem(e.target.value)}
                            placeholder="Énoncé clinique ou question..."
                            className="w-full rounded-xl bg-card border border-border p-3 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground/50"
                          />

                          <div className="space-y-2">
                            {LETTERS.map((letter, idx) => (
                              <div key={letter} className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setManualCorrect(letter)}
                                  title={`Définir ${letter} comme bonne réponse`}
                                  className={`h-8 w-8 rounded-lg border font-mono-metric text-xs font-semibold shrink-0 transition-colors ${
                                    manualCorrect === letter
                                      ? "bg-emerald-600 text-white border-emerald-600"
                                      : "bg-card text-foreground border-border hover:bg-secondary"
                                  }`}
                                >
                                  {letter}
                                </button>
                                <input
                                  type="text"
                                  value={manualOptions[idx]}
                                  onChange={(e) => {
                                    const next = [...manualOptions] as [
                                      string,
                                      string,
                                      string,
                                      string,
                                      string,
                                    ];
                                    next[idx] = e.target.value;
                                    setManualOptions(next);
                                  }}
                                  placeholder={`Proposition ${letter}${
                                    manualCorrect === letter ? " (bonne réponse)" : ""
                                  }`}
                                  className="flex-1 h-9 px-3 rounded-lg bg-card border border-border text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground/50"
                                />
                              </div>
                            ))}
                          </div>

                          <input
                            type="text"
                            value={manualExplanation}
                            onChange={(e) => setManualExplanation(e.target.value)}
                            placeholder="Justification / référence du cours (optionnel)"
                            className="w-full h-9 px-3 rounded-lg bg-card border border-border text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground/50"
                          />

                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={handleAddManualQuestion}
                              className="h-9 px-4 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Créer et ouvrir en passation</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Quantité, Gabarit Épreuve Faculté 45/60 & Lancement */}
              <div className="px-6 sm:px-7 py-4 bg-secondary/35 rounded-b-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[13px] font-medium text-foreground">Nombre de QCM :</span>
                      <div className="inline-flex items-center h-9 rounded-lg bg-card border border-border overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setFacultyExamPreset(false);
                            setQuestionCount((c) => Math.max(5, c - 5));
                          }}
                          className="w-8 h-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary text-xs font-mono-metric"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={5}
                          max={50}
                          value={questionCount}
                          onChange={(e) => {
                            setFacultyExamPreset(false);
                            setQuestionCount(Math.max(5, Math.min(50, Number(e.target.value) || 10)));
                          }}
                          className="w-11 h-full text-center bg-transparent font-mono-metric text-xs font-semibold text-foreground focus:outline-none border-x border-border/60"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setFacultyExamPreset(false);
                            setQuestionCount((c) => Math.min(50, c + 5));
                          }}
                          className="w-8 h-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary text-xs font-mono-metric"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !facultyExamPreset;
                        setFacultyExamPreset(next);
                        if (next) {
                          setQuestionCount(45);
                          setSelectedStyle("professeurs");
                        } else {
                          setQuestionCount(10);
                        }
                      }}
                      className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                        facultyExamPreset
                          ? "bg-primary/12 border-primary text-primary font-semibold"
                          : "bg-card border-border text-muted-foreground hover:text-foreground hover:bg-secondary/60"
                      }`}
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>Épreuve Faculté · 45 QCM / 60 min</span>
                    </button>

                    <label className="inline-flex items-center gap-2 cursor-pointer text-[13px] text-muted-foreground hover:text-foreground select-none">
                      <input
                        type="checkbox"
                        checked={infiniteMode}
                        onChange={(e) => setInfiniteMode(e.target.checked)}
                        className="rounded border-border text-primary focus:ring-0"
                      />
                      <span>Mode infini</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleGenerateSeries}
                    className="h-9 px-4 rounded-xl bg-foreground text-background hover:opacity-90 text-[13px] font-medium transition-all flex items-center gap-2 shadow-sm"
                  >
                    <span>
                      {isGenerating
                        ? "Génération en cours..."
                        : facultyExamPreset
                        ? "Lancer l'Épreuve Faculté"
                        : "Générer la série"}
                    </span>
                    <span>→</span>
                  </button>
                </div>

                {dueFsrsCards.length > 0 && (
                  <div className="pt-2.5 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <RotateCcw className="w-3.5 h-3.5 text-primary" />
                      <span>
                        <strong className="text-foreground">{dueFsrsCards.length} QCM</strong> planifié{dueFsrsCards.length > 1 ? "s" : ""} dans votre file de révision espacée FSRS-6
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleStartFsrsReviewSession}
                      className="h-8 px-3 rounded-lg border border-primary/35 bg-primary/10 text-primary hover:bg-primary/15 text-xs font-semibold transition-colors"
                    >
                      Réviser maintenant (FSRS-6) →
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ================================================================= */}
        {/* VOLET 2 : LIBRAIRIE DE QCM (Mosaïque / Alignement + Menu •••)     */}
        {/* ================================================================= */}
        {activeStage === "library" && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <input
                  type="text"
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder="Filtrer vos séries par cours ou date..."
                  className="w-full h-9 px-3.5 rounded-xl bg-card border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-foreground/40"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <div className="inline-flex items-center p-1 rounded-xl bg-secondary border border-border/80">
                  <button
                    type="button"
                    onClick={() => setLibraryViewMode("mosaic")}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                      libraryViewMode === "mosaic"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Mosaïque
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibraryViewMode("alignment")}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                      libraryViewMode === "alignment"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Alignement
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveStage("studio")}
                  className="h-9 px-3.5 rounded-xl bg-foreground text-background text-xs font-medium hover:opacity-90 transition-opacity"
                >
                  + Nouvelle série
                </button>
              </div>
            </div>

            {libraryViewMode === "mosaic" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredSeries.map((s) => {
                  const st = computeSeriesStats(s);
                  const menuOpen = openDropdownSeriesId === s.id;
                  return (
                    <article
                      key={s.id}
                      onClick={() => {
                        setActiveSeriesId(s.id);
                        setExamMode(false);
                        setActiveStage("reading");
                      }}
                      className={`group craft-surface craft-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-5 cursor-pointer relative ${
                        menuOpen ? "z-30" : "z-10"
                      }`}
                    >
                      <div className="space-y-3 min-w-0 w-full">
                        <div className="flex items-center justify-between gap-2 w-full min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                            <span
                              className="inline-flex items-center font-mono-metric text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-secondary text-foreground border border-border/80 whitespace-nowrap truncate max-w-[140px] sm:max-w-[170px] shrink-0"
                              title={s.displayTitle}
                            >
                              {s.displayTitle}
                            </span>
                            <span
                              className="inline-flex items-center font-mono-metric text-[10.5px] text-muted-foreground whitespace-nowrap shrink-0"
                              title={s.createdAt}
                            >
                              {formatSeriesDate(s.createdAt)}
                            </span>
                          </div>
                          <div className="shrink-0 flex items-center -mr-1">
                            {renderThreeDotsMenu(s)}
                          </div>
                        </div>

                        <div className="space-y-1 min-w-0">
                          <h3 className="text-[14.5px] font-semibold text-foreground group-hover:text-primary transition-colors leading-snug line-clamp-2">
                            {s.courseRootTitle}
                          </h3>
                          <p className="text-[13px] text-muted-foreground">
                            {s.questions.length} questions
                          </p>
                        </div>
                      </div>

                      {/* Piste segmentée question par question (Zéro symbole V/X rudimentaire) */}
                      <div className="space-y-2.5 pt-3.5 border-t border-border/60">
                        <div className="grid grid-flow-col auto-cols-fr gap-1 w-full h-1.5">
                          {s.questions.map((q, qIdx) => {
                            const a = s.userAnswers?.[q.id];
                            let cls = "bg-secondary border border-border/60";
                            if (a?.validated) {
                              cls = a.isCorrect ? "bg-emerald-500" : "bg-rose-500";
                            } else if (a?.picked) {
                              cls = "bg-primary/60";
                            }
                            return (
                              <span
                                key={q.id || qIdx}
                                className={`rounded-full transition-all duration-300 ${cls}`}
                              />
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between text-[11px] pt-0.5">
                          <div className="flex items-center gap-3 text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              <span className="font-medium text-foreground">{st.found}</span>
                              <span>trouvée{st.found > 1 ? "s" : ""}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              <span className="font-medium text-foreground">{st.missed}</span>
                              <span>faussée{st.missed > 1 ? "s" : ""}</span>
                            </span>
                          </div>
                          <span className="font-mono-metric text-[10.5px] text-muted-foreground group-hover:text-primary transition-colors">
                            {st.answered}/{st.total} →
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="craft-surface rounded-2xl divide-y divide-border/80">
                {filteredSeries.map((s) => {
                  const st = computeSeriesStats(s);
                  const menuOpen = openDropdownSeriesId === s.id;
                  return (
                    <div
                      key={s.id}
                      onClick={() => {
                        setActiveSeriesId(s.id);
                        setExamMode(false);
                        setActiveStage("reading");
                      }}
                      className={`group px-5 py-4 flex items-center justify-between gap-4 hover:bg-secondary/35 transition-colors cursor-pointer relative ${
                        menuOpen ? "z-30" : "z-10"
                      } first:rounded-t-2xl last:rounded-b-2xl`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-secondary border border-border/80 font-mono-metric text-xs font-semibold text-foreground flex items-center justify-center shrink-0">
                          S{s.seriesNumber}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                            <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate max-w-[200px] sm:max-w-md">
                              {s.courseRootTitle}
                            </span>
                            <span className="inline-flex items-center font-mono-metric text-[11px] px-2 py-0.5 rounded-md bg-secondary text-foreground border border-border/70 whitespace-nowrap truncate max-w-[140px] shrink-0" title={s.displayTitle}>
                              {s.displayTitle}
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2 font-mono-metric">
                            <span className="inline-flex items-center whitespace-nowrap">{formatSeriesDate(s.createdAt)}</span>
                            <span>•</span>
                            <span className="font-sans whitespace-nowrap">{s.questions.length} questions</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-5 shrink-0">
                        <div className="hidden sm:flex flex-col items-end gap-1.5 w-36">
                          <div className="flex items-center justify-between w-full text-[10.5px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              <strong className="text-foreground font-mono-metric">{st.found}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              <strong className="text-foreground font-mono-metric">{st.missed}</strong>
                            </span>
                            <span className="font-mono-metric">
                              {st.answered}/{st.total}
                            </span>
                          </div>
                          <div className="grid grid-flow-col auto-cols-fr gap-1 w-full h-1.5">
                            {s.questions.map((q, qIdx) => {
                              const a = s.userAnswers?.[q.id];
                              let cls = "bg-secondary border border-border/60";
                              if (a?.validated) {
                                cls = a.isCorrect ? "bg-emerald-500" : "bg-rose-500";
                              } else if (a?.picked) {
                                cls = "bg-primary/60";
                              }
                              return <span key={q.id || qIdx} className={`rounded-full ${cls}`} />;
                            })}
                          </div>
                        </div>

                        {renderThreeDotsMenu(s)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================================================================= */}
        {/* VOLET 3 : PASSATION CENTRÉE (Quiet Chrome + Clavier + Rayure)     */}
        {/* ================================================================= */}
        {activeStage === "reading" && activeSeries && (
          <section className="space-y-5 max-w-[700px] mx-auto relative pb-16 md:pb-4">
            <div className="craft-surface rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center font-mono-metric text-xs font-semibold text-foreground shrink-0">
                  S{activeSeries.seriesNumber}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-[15px] sm:text-base font-semibold text-foreground truncate">
                      {activeSeries.courseRootTitle}
                    </h2>
                    <span
                      className={`font-mono-metric text-xs px-2 py-0.5 rounded-md font-medium ${
                        examMode
                          ? "bg-primary/15 text-primary font-semibold"
                          : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {examMode ? "Mode examen" : "Entraînement"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 font-mono-metric flex-wrap">
                    <span>{activeSeries.displayTitle}</span>
                    <span>•</span>
                    <span>{activeSeries.questions.length} questions</span>
                    <span className="hidden sm:inline">•</span>
                    <span className="hidden sm:inline font-sans">
                      A–E choisir · Entrée valider · I indice · X rayer
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {examMode && examSecondsLeft !== null && (
                  <span
                    className={`h-9 px-3 rounded-xl border font-mono-metric text-xs font-semibold inline-flex items-center gap-1.5 ${
                      examSecondsLeft <= 300
                        ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                        : "border-border bg-secondary/70 text-foreground"
                    }`}
                  >
                    <Timer className="w-3.5 h-3.5" />
                    <span>{formatCountdown(examSecondsLeft)}</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setShowPivotClues((v) => !v)}
                  className={`h-9 px-3 rounded-xl border text-xs font-medium transition-colors ${
                    showPivotClues
                      ? "border-amber-500/40 bg-amber-500/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Mots-clés pivots
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextMode = !examMode;
                    setExamMode(nextMode);
                    if (nextMode && activeSeries.examTimeLimitSec) {
                      setExamSecondsLeft(activeSeries.examTimeLimitSec);
                    } else if (!nextMode) {
                      setExamSecondsLeft(null);
                    }
                  }}
                  className="h-9 px-3.5 rounded-xl border border-border bg-background hover:bg-secondary text-xs font-medium text-foreground transition-colors"
                >
                  {examMode ? "Passer en entraînement" : "Mode examen"}
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {activeSeries.questions.map((q, idx) => {
                const nextQ = activeSeries.questions[idx + 1];
                const ans = activeSeries.userAnswers?.[q.id] || {
                  picked: null,
                  validated: false,
                  isCorrect: false,
                };
                const isFocused = idx === focusedQuestionIndex;
                const struckList = struckOptions[q.id] || [];

                return (
                  <article
                    key={q.id}
                    id={`card-${q.id}`}
                    onClick={() => setFocusedQuestionIndex(idx)}
                    className={`craft-surface rounded-2xl p-6 sm:p-7 transition-all ${
                      isFocused ? "ring-1 ring-primary/35" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-border/70">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-metric text-[13px] font-semibold text-foreground">
                          Question {idx + 1}{" "}
                          <span className="text-muted-foreground font-normal">
                            / {activeSeries.questions.length}
                          </span>
                        </span>
                        {q.conceptTag && (
                          <>
                            <span className="text-muted-foreground/30">•</span>
                            <span className="text-[13px] text-muted-foreground">{q.conceptTag}</span>
                          </>
                        )}
                      </div>

                      {ans.validated ? (
                        ans.isCorrect ? (
                          <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Réponse trouvée</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            <span>Réponse faussée</span>
                          </span>
                        )
                      ) : ans.picked ? (
                        <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full bg-secondary text-foreground font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                          <span>Proposition {ans.picked} retenue</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="w-1.5 h-1.5 rounded-full bg-border" />
                          <span>En attente</span>
                        </span>
                      )}
                    </div>

                    <h3 className="text-[16px] sm:text-[17px] font-medium text-foreground leading-[1.6] mb-3">
                      {renderStemWithPivots(q.stem, q.pivotClues, showPivotClues && ans.validated)}
                    </h3>

                    {!ans.validated && (q.clinicalHint || !examMode) && (
                      <div className="mb-4 flex flex-col gap-2">
                        {q.clinicalHint && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRevealedHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }));
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground px-2.5 py-1 rounded-lg border border-border/80 bg-secondary/40 hover:bg-secondary transition-colors"
                            >
                              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                              <span>{revealedHints[q.id] ? "Masquer l'indice" : "Indice (I)"}</span>
                            </button>
                            {q.r2cUnacceptable && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Point critique R2C</span>
                              </span>
                            )}
                          </div>
                        )}
                        {revealedHints[q.id] && q.clinicalHint && (
                          <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 px-3.5 py-2.5 text-[13px] text-foreground leading-relaxed">
                            <strong className="font-semibold text-amber-700 dark:text-amber-300">
                              Indice clinique :{" "}
                            </strong>
                            {q.clinicalHint}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-2.5">
                      {q.options.map((opt) => {
                        const isPicked = ans.picked === opt.letter;
                        const isStruck = struckList.includes(opt.letter);
                        let rowClass = "qcm-option-card border-border/85 bg-background/45";
                        let badgeClass = "border-border bg-card text-foreground";

                        if (!ans.validated && isPicked) {
                          rowClass = "qcm-option-card qcm-option-picked";
                          badgeClass = "border-primary bg-primary text-primary-foreground";
                        } else if (ans.validated) {
                          if (opt.letter === q.correctLetter) {
                            rowClass = "qcm-option-card qcm-option-locked qcm-option-correct";
                            badgeClass = "border-emerald-600 bg-emerald-600 text-white";
                          } else if (isPicked && !ans.isCorrect) {
                            rowClass = "qcm-option-card qcm-option-locked qcm-option-wrong";
                            badgeClass = "border-rose-600 bg-rose-600 text-white";
                          } else {
                            rowClass =
                              "qcm-option-card qcm-option-locked border-border/50 bg-background/20 opacity-70";
                          }
                        }

                        return (
                          <button
                            key={opt.letter}
                            type="button"
                            onClick={() => {
                              setFocusedQuestionIndex(idx);
                              handlePickOption(q.id, opt.letter);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              handleToggleStrike(q.id, opt.letter);
                            }}
                            onMouseEnter={() => setHoveredOption({ qId: q.id, letter: opt.letter })}
                            onMouseLeave={() => setHoveredOption(null)}
                            className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3.5 ${rowClass} ${
                              isStruck && !ans.validated ? "opacity-55" : ""
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-lg border font-mono-metric text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${badgeClass}`}
                            >
                              {opt.letter}
                            </span>
                            <span
                              className={`text-[14px] sm:text-[15px] text-foreground leading-relaxed flex-1 ${
                                isStruck && !ans.validated ? "line-through text-muted-foreground" : ""
                              }`}
                            >
                              {opt.text}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {ans.validated && (
                      <div
                        className={`mt-4 p-4 rounded-xl border space-y-3 ${
                          ans.isCorrect
                            ? "border-emerald-500/30 bg-emerald-500/5"
                            : "border-rose-500/30 bg-rose-500/5"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`text-[13px] font-semibold ${
                              ans.isCorrect
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            {ans.isCorrect
                              ? `Proposition exacte (${q.correctLetter})`
                              : `Correction — La proposition exacte est ${q.correctLetter}`}
                          </span>
                          {q.r2cUnacceptable && !ans.isCorrect && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-rose-600 text-white">
                              <AlertTriangle className="w-3 h-3" />
                              <span>R2C · Erreur Inacceptable</span>
                            </span>
                          )}
                        </div>

                        <p className="text-[13px] text-foreground/90 leading-relaxed">
                          {q.globalExplanation}
                        </p>

                        {/* Citation vérifiable tirée du cours source */}
                        {q.sourceAnchor?.exactQuote && (
                          <div className="rounded-lg border border-border/80 bg-card/85 px-3.5 py-2.5 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                              <Quote className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Source du cours
                                {q.sourceAnchor.pageOrSlide ? ` · ${q.sourceAnchor.pageOrSlide}` : ""}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground italic leading-relaxed">
                              « {q.sourceAnchor.exactQuote} »
                            </p>
                          </div>
                        )}

                        {/* Journal cognitif d'erreurs en 1 clic (planifie FSRS-6) */}
                        {!ans.isCorrect && (
                          <div className="pt-2.5 border-t border-rose-500/20 space-y-2">
                            <div className="text-xs font-medium text-muted-foreground">
                              Pourquoi cette erreur ? (enregistré dans le journal cognitif & FSRS-6)
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {COGNITIVE_ERROR_CAUSES.map((cause) => {
                                const selected = ans.errorCause === cause.id;
                                return (
                                  <button
                                    key={cause.id}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleLogErrorCause(q, cause.id);
                                    }}
                                    className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                                      selected
                                        ? "bg-foreground text-background border-foreground"
                                        : "bg-card/80 text-foreground border-border hover:bg-secondary"
                                    }`}
                                  >
                                    {cause.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-5 pt-4 border-t border-border/60 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {!examMode ? (
                          <>
                            <button
                              type="button"
                              disabled={!ans.picked || ans.validated}
                              onClick={() => handleValidateQuestion(q)}
                              className={`h-8 px-4 rounded-xl text-xs font-medium transition-all ${
                                ans.validated
                                  ? "bg-secondary text-foreground cursor-default"
                                  : ans.picked
                                  ? "bg-primary text-primary-foreground hover:opacity-95 shadow-sm"
                                  : "bg-secondary text-muted-foreground opacity-60 cursor-not-allowed"
                              }`}
                            >
                              {ans.validated ? "Réponse validée" : "Valider ma réponse"}
                            </button>
                            {ans.validated && !ans.isCorrect && (
                              <button
                                type="button"
                                onClick={() => handleRetryQuestion(q.id)}
                                className="h-8 px-3 rounded-xl border border-border bg-background hover:bg-secondary text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                              >
                                Corriger ma réponse
                              </button>
                            )}
                          </>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            Mode examen : validation en fin de série
                          </span>
                        )}
                      </div>

                      <div>
                        {nextQ ? (
                          <button
                            type="button"
                            onClick={() => {
                              document
                                .getElementById(`card-${nextQ.id}`)
                                ?.scrollIntoView({ behavior: "smooth", block: "center" });
                            }}
                            className="h-8 px-3.5 rounded-xl border border-border bg-background hover:bg-secondary text-xs font-medium text-foreground transition-colors"
                          >
                            Suivant ↓
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleFinishSeries}
                            className="h-8 px-4 rounded-xl bg-foreground text-background text-xs font-medium hover:opacity-90"
                          >
                            Terminer →
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="craft-surface rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-foreground">
                  Poursuivre en Mode Infini
                </div>
                <p className="text-[11.5px] text-muted-foreground">
                  Génère de nouvelles questions sur l'ensemble du cours sans suite monotone.
                </p>
              </div>
              <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  disabled={isAppendingInfinite}
                  onClick={handleAppendInfiniteQuestions}
                  className="h-9 px-3.5 rounded-xl border border-border bg-background hover:bg-secondary disabled:opacity-50 text-xs font-medium text-foreground transition-colors"
                >
                  {isAppendingInfinite ? "Génération…" : "+ 5 questions"}
                </button>
                <button
                  type="button"
                  onClick={handleFinishSeries}
                  className="h-9 px-4 rounded-xl bg-foreground text-background text-xs font-medium hover:opacity-90 transition-opacity"
                >
                  Terminer la série
                </button>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* =================================================================== */}
      {/* WIDGET FLÈCHE DESKTOP (hidden md:block) & BOTTOM SHEET MOBILE (vaul) */}
      {/* =================================================================== */}
      {activeStage === "reading" && activeSeries && (
        <>
          <div
            ref={widgetRootRef}
            className="hidden md:block fixed right-0 top-1/2 -translate-y-1/2 z-40 select-none"
          >
          {!widgetExpanded ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setWidgetExpanded(true);
              }}
              title="Ouvrir la jauge d'avancement et la matrice des QCM"
              className="glass-arrow-tab rounded-l-2xl py-3.5 pl-2.5 pr-2 flex flex-col items-center gap-2.5 cursor-pointer group"
            >
              <span className="w-6 h-6 rounded-full bg-secondary group-hover:bg-primary group-hover:text-primary-foreground text-foreground flex items-center justify-center transition-colors">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </span>

              <div className="w-1.5 h-16 flex flex-col gap-[2px] justify-between">
                {activeSeries.questions.map((q, i) => {
                  const a = activeSeries.userAnswers?.[q.id];
                  let c = "bg-border";
                  if (a?.validated) c = a.isCorrect ? "bg-emerald-500" : "bg-rose-500";
                  else if (a?.picked) c = "bg-primary";
                  return <span key={q.id || i} className={`w-full flex-1 rounded-full ${c}`} />;
                })}
              </div>

              <div className="flex flex-col items-center font-mono-metric text-[10px] leading-tight gap-1 pt-0.5">
                <span className="inline-flex items-center gap-1 text-foreground font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>{activeStats.found}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-foreground font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                  <span>{activeStats.missed}</span>
                </span>
              </div>
            </button>
          ) : (
            <aside
              onClick={(e) => e.stopPropagation()}
              className="glass-expanded-drawer w-80 rounded-l-2xl p-4 sm:p-5 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-border/70">
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    Progression de la session
                  </div>
                  <div className="text-[11px] font-mono-metric text-muted-foreground">
                    {activeSeries.displayTitle} • {activeStats.total} questions
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWidgetExpanded(false)}
                  title="Replier"
                  className="w-7 h-7 rounded-lg bg-secondary/80 hover:bg-secondary text-foreground flex items-center justify-center transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-foreground">Jauge d'avancement</span>
                  <span className="font-mono-metric font-semibold text-foreground">
                    {activeStats.answered} sur {activeStats.total} ({activeStats.pct}%)
                  </span>
                </div>

                <div className="grid grid-flow-col auto-cols-fr gap-1 h-2">
                  {activeSeries.questions.map((q, i) => {
                    const a = activeSeries.userAnswers?.[q.id];
                    let c = "bg-secondary border border-border/60";
                    if (a?.validated) c = a.isCorrect ? "bg-emerald-500" : "bg-rose-500";
                    else if (a?.picked) c = "bg-primary/60";
                    return <span key={q.id || i} className={`h-full rounded-full ${c}`} />;
                  })}
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <div className="p-2 rounded-xl bg-emerald-500/8 border border-emerald-500/20 flex flex-col">
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      <span>Trouvées</span>
                    </span>
                    <strong className="font-mono-metric text-sm font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">
                      {activeStats.found}
                    </strong>
                  </div>
                  <div className="p-2 rounded-xl bg-rose-500/8 border border-rose-500/20 flex flex-col">
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      <span>Faussées</span>
                    </span>
                    <strong className="font-mono-metric text-sm font-semibold text-rose-700 dark:text-rose-300 mt-0.5">
                      {activeStats.missed}
                    </strong>
                  </div>
                  <div className="p-2 rounded-xl bg-secondary/70 border border-border/80 flex flex-col">
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50" />
                      <span>Restantes</span>
                    </span>
                    <strong className="font-mono-metric text-sm font-semibold text-foreground mt-0.5">
                      {Math.max(0, activeStats.total - activeStats.answered)}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[10.5px] font-medium text-muted-foreground flex items-center justify-between">
                  <span>Accès direct aux questions</span>
                  <span className="font-mono-metric text-[10px]">1 → N</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {activeSeries.questions.map((q, idx) => {
                    const a = activeSeries.userAnswers?.[q.id];
                    let tileCls =
                      "bg-secondary/80 text-foreground hover:bg-secondary border-border/80";
                    if (a?.validated) {
                      tileCls = a.isCorrect
                        ? "bg-emerald-600 text-white border-emerald-600 font-semibold"
                        : "bg-rose-600 text-white border-rose-600 font-semibold";
                    } else if (a?.picked) {
                      tileCls = "bg-primary/15 text-primary border-primary/40 font-semibold";
                    }
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          setWidgetExpanded(false);
                          document
                            .getElementById(`card-${q.id}`)
                            ?.scrollIntoView({ behavior: "smooth", block: "center" });
                        }}
                        className={`h-8 rounded-lg border font-mono-metric text-xs flex items-center justify-center transition-all ${tileCls}`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>
          )}
          </div>

          {/* BOTTOM SHEET MOBILE (vaul Drawer) — Zéro chevauchement des propositions */}
          <div className="md:hidden fixed bottom-4 right-4 z-40">
            <Drawer open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
              <DrawerTrigger asChild>
                <button
                  type="button"
                  className="h-11 px-4 rounded-full bg-foreground text-background shadow-lg flex items-center gap-2 text-xs font-semibold"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>
                    Progression {activeStats.answered}/{activeStats.total}
                  </span>
                </button>
              </DrawerTrigger>
              <DrawerContent className="px-5 pb-8">
                <DrawerHeader className="px-0 text-left">
                  <DrawerTitle className="text-base font-semibold">
                    {activeSeries.displayTitle} · {activeStats.answered}/{activeStats.total} ({activeStats.pct}%)
                  </DrawerTitle>
                </DrawerHeader>
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center">
                      <div className="text-xs text-muted-foreground">Trouvées</div>
                      <strong className="font-mono-metric text-base text-emerald-700 dark:text-emerald-300">
                        {activeStats.found}
                      </strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-center">
                      <div className="text-xs text-muted-foreground">Faussées</div>
                      <strong className="font-mono-metric text-base text-rose-700 dark:text-rose-300">
                        {activeStats.missed}
                      </strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-secondary border border-border text-center">
                      <div className="text-xs text-muted-foreground">Restantes</div>
                      <strong className="font-mono-metric text-base text-foreground">
                        {Math.max(0, activeStats.total - activeStats.answered)}
                      </strong>
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-2 max-h-56 overflow-y-auto">
                    {activeSeries.questions.map((q, idx) => {
                      const a = activeSeries.userAnswers?.[q.id];
                      let tileCls = "bg-secondary text-foreground border-border";
                      if (a?.validated) {
                        tileCls = a.isCorrect
                          ? "bg-emerald-600 text-white border-emerald-600 font-semibold"
                          : "bg-rose-600 text-white border-rose-600 font-semibold";
                      } else if (a?.picked) {
                        tileCls = "bg-primary/15 text-primary border-primary/40 font-semibold";
                      }
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => {
                            setFocusedQuestionIndex(idx);
                            setMobileSheetOpen(false);
                            setTimeout(() => {
                              document
                                .getElementById(`card-${q.id}`)
                                ?.scrollIntoView({ behavior: "smooth", block: "center" });
                            }, 180);
                          }}
                          className={`h-10 rounded-xl border font-mono-metric text-xs flex items-center justify-center ${tileCls}`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </DrawerContent>
            </Drawer>
          </div>
        </>
      )}

      {/* PALETTE DE COMMANDES RAPIDE (⌘K / Ctrl+K via cmdk) */}
      <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
        <CommandInput placeholder="Aller à une vue, une question ou une action..." />
        <CommandList>
          <CommandEmpty>Aucun résultat trouvé.</CommandEmpty>
          <CommandGroup heading="Navigation">
            <CommandItem
              onSelect={() => {
                setActiveStage("studio");
                setCommandOpen(false);
              }}
            >
              Créer une nouvelle série de QCM
            </CommandItem>
            <CommandItem
              onSelect={() => {
                setActiveStage("library");
                setCommandOpen(false);
              }}
            >
              Ouvrir Mes séries ({seriesList.length})
            </CommandItem>
            {activeSeries && (
              <CommandItem
                onSelect={() => {
                  setActiveStage("reading");
                  setCommandOpen(false);
                }}
              >
                Reprendre la passation ({activeSeries.displayTitle})
              </CommandItem>
            )}
            <CommandItem
              onSelect={() => {
                setExamMode((m) => !m);
                setCommandOpen(false);
              }}
            >
              {examMode ? "Désactiver le Mode examen" : "Activer le Mode examen"}
            </CommandItem>
          </CommandGroup>

          {activeSeries && activeSeries.questions.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading={`Questions de ${activeSeries.displayTitle}`}>
                {activeSeries.questions.map((q, idx) => (
                  <CommandItem
                    key={q.id}
                    onSelect={() => {
                      setActiveStage("reading");
                      setFocusedQuestionIndex(idx);
                      setCommandOpen(false);
                      setTimeout(() => {
                        document
                          .getElementById(`card-${q.id}`)
                          ?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }, 100);
                    }}
                  >
                    Q{idx + 1} — {q.stem.slice(0, 72)}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </CommandDialog>
    </div>
  );
};

export default ConstructeurQCM;

export { ConstructeurQCM as QuizWorkspace, ConstructeurQCM as QuizBuilder, ConstructeurQCM as QuizConstructor };
