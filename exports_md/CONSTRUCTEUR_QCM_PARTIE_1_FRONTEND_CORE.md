# Constructeur de QCM — Partie 1 : Frontend Core, Composants Quiz & Studio

> **Export généré le :** 2026-12-05 | **Fichiers :** 12 | **Lignes totales :** 7139 | **Volume brut :** 309.4 Ko

## Table des matières
1. `src/pages/QCM.tsx` (8 lignes, 0.3 Ko)
2. `src/components/quiz/ConstructeurQCM.tsx` (2351 lignes, 111.3 Ko)
3. `src/components/quiz/QuizWorkspace.tsx` (6 lignes, 0.3 Ko)
4. `src/components/quiz/MesQcmList.tsx` (151 lignes, 5.7 Ko)
5. `src/components/quiz/MesQuizzesManager.tsx` (344 lignes, 13.9 Ko)
6. `src/components/quiz/MimicryMassUploadPoles.tsx` (360 lignes, 15.0 Ko)
7. `src/components/quiz/MultiEngineQuizGenerator.tsx` (517 lignes, 20.3 Ko)
8. `src/components/quiz/QcmBank.tsx` (282 lignes, 11.8 Ko)
9. `src/components/quiz/QcmHeaderSingleLine.tsx` (133 lignes, 4.3 Ko)
10. `src/components/quiz/QcmSessionAndHeaderFix.tsx` (740 lignes, 31.8 Ko)
11. `src/components/quiz/QcmSessionReviewModal.tsx` (232 lignes, 8.8 Ko)
12. `src/pages/QcmMasterStudio.tsx` (2015 lignes, 85.9 Ko)

---

## 1. `src/pages/QCM.tsx`

> **Lignes :** 8 | **Taille :** 0.3 Ko

```tsx
// src/pages/QCM.tsx - Nouvelle interface unifiée ConstructeurQCM
import ConstructeurQCM from "@/components/quiz/ConstructeurQCM";
import QcmMasterStudio from "./QcmMasterStudio";

export default ConstructeurQCM;
export { ConstructeurQCM, QcmMasterStudio };
export * from "@/components/quiz/QcmSessionAndHeaderFix";
```

## 2. `src/components/quiz/ConstructeurQCM.tsx`

> **Lignes :** 2351 | **Taille :** 111.3 Ko

```tsx
import { exportQuizToPDF } from "@/utils/pdfExport";
import type { QuizData } from "@/utils/QuizPDF";
import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  QuestionArchetype,
  CognitiveTier,
  OptionLetter,
  QuizQuestion,
  QuizSeriesSession,
  CourseSourceItem,
  UserQuestionAnswerState,
} from "@/types/quiz";
import { supabase } from "@/integrations/supabase/client";
import {
  sanitizeAndValidateQuestions,
  buildUniversalDocimologicalBatchPrompt,
  DocimologicalFormat,
} from "@/lib/annalesMimicryEngine";
import { callDawiaEngine } from "@/lib/dawiaQcmEngine";
import { repairAndParseQuizJson } from "@/lib/jsonRepair";
import { getSavedCourses } from "@/pages/Library";
import { filterOutTombstoned } from "@/lib/syncEngine";
import { notify } from "@/lib/notificationHub";
import {
  Search,
  LayoutGrid,
  List,
  Check,
  BookOpen,
  Clock,
  X,
  Layers,
  Sparkles,
  MoreHorizontal,
} from "lucide-react";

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

async function extractTextFromUploadedFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".csv")) {
    return await file.text();
  }
  if (name.endsWith(".pdf")) {
    try {
      const pdfjsLib = (window as any).pdfjsLib;
      if (pdfjsLib) {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = "";
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const pageText = content.items.map((it: any) => it.str).join(" ");
          fullText += `\n--- Page ${i} ---\n` + pageText;
        }
        if (fullText.trim().length > 50) return fullText.trim();
      }
    } catch {
      // Fallback binaire
    }
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const rawLatin = new TextDecoder("latin1").decode(bytes);
    const textChunks: string[] = [];
    const regex = /\(([^()\\]{3,})\)/g;
    let match;
    while ((match = regex.exec(rawLatin)) !== null) {
      const cleaned = match[1].replace(/[^\x20-\x7E\xC0-\xFF]/g, " ").trim();
      if (cleaned.length > 3 && !/^[0-9\s.]+$/.test(cleaned)) {
        textChunks.push(cleaned);
      }
    }
    const joined = textChunks.join(" ").replace(/\s+/g, " ").trim();
    if (joined.length > 100) return joined;
  }
  return await file.text();
}

/**
 * Loi d'Équisme : garantit l'absence de suites monotones (jamais 3 fois la même lettre consécutive)
 */
function enforceEquismeOnQuestions(questions: QuizQuestion[]): QuizQuestion[] {
  const copy: QuizQuestion[] = JSON.parse(JSON.stringify(questions));
  for (let i = 2; i < copy.length; i++) {
    const prev2 = copy[i - 2].correctLetter;
    const prev1 = copy[i - 1].correctLetter;
    const curr = copy[i].correctLetter;
    if (curr === prev1 && curr === prev2) {
      const q = copy[i];
      const currentIdx = LETTERS.indexOf(curr);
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

  // Paramètres de génération
  const [selectedStyle, setSelectedStyle] = useState<"professeurs" | "ia_progressif">("professeurs");
  const [selectedFormats, setSelectedFormats] = useState<QuestionArchetype[]>(["complement_multiple"]);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [infiniteMode, setInfiniteMode] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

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

  // Upload d'un fichier local dans le Studio (Sélection directe comme source du QCM, sans "Voir le cours")
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await extractTextFromUploadedFile(file);
      const newCourse: CourseSourceItem = {
        id: `upload_${Date.now()}`,
        title: file.name.replace(/\.[^/.]+$/, ""),
        cleanRootName: extractCleanRootName(file.name),
        content: text,
        sourceType: "upload",
        wordCount: Math.max(1, text.split(/\s+/).filter(Boolean).length),
        subject: detectSpecialtyFromText(file.name, text),
        updatedAt: "Aujourd'hui",
      };
      setLibraryCourses((prev) => [newCourse, ...prev]);
      setSelectedCourseId(newCourse.id);
      triggerToast(`Fichier importé et sélectionné : ${newCourse.title}`);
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

  // Génération d'une nouvelle série de QCM
  const handleGenerateSeries = async () => {
    if (!selectedCourse || isGenerating) return;
    setIsGenerating(true);

    const nextNum = seriesList.length + 1;
    const newSeriesId = `serie_${Date.now()}`;
    const tier: CognitiveTier = selectedStyle === "professeurs" ? "discernement" : "mecanismes";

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

      let collectedRaw: any[] = [];
      try {
        const systemPrompt = `Tu es un Professeur Agrégé de Médecine. Génère ${questionCount} QCM docimologiques rigoureux sur le cours "${selectedCourse.title}" en respectant la Loi d'Équisme.`;
        const batchPrompt = buildUniversalDocimologicalBatchPrompt({
          courseTitle: selectedCourse.cleanRootName,
          courseChunk: selectedCourse.content.slice(0, 24000),
          batchFormats: scheduledFormats,
          batchStartIndex: 0,
          difficulty: tier,
          sessionNumber: nextNum,
          pastStems: [],
        });
        const dawiaRaw = await callDawiaEngine("dawia2", systemPrompt, batchPrompt, 0.3);
        if (dawiaRaw) {
          const parsed = repairAndParseQuizJson(dawiaRaw);
          const arr = Array.isArray(parsed) ? parsed : parsed?.questions || [];
          if (Array.isArray(arr) && arr.length > 0) collectedRaw = arr;
        }
      } catch {
        // Fallback déterministe local via sanitizeAndValidateQuestions
      }

      const validated = sanitizeAndValidateQuestions(
        collectedRaw,
        selectedCourse.cleanRootName,
        {
          expectedCount: questionCount,
          selectedFormats: scheduledFormats,
          courseText: selectedCourse.content,
          difficulty: tier,
          sessionNumber: nextNum,
        }
      );

      const builtQuestions: QuizQuestion[] = validated.map((vq, idx) => {
        const opts = vq.options.map((o, oi) => ({
          letter: (o.letter || LETTERS[oi]) as OptionLetter,
          text: o.text,
          rationale: o.detailedWhy,
        }));
        const correctOpt = vq.options.find((o) => o.isCorrectSelection) || vq.options[0];
        return {
          id: `${newSeriesId}_q_${idx + 1}`,
          index: idx + 1,
          archetype: selectedFormats[idx % selectedFormats.length] || "complement_multiple",
          cognitiveTier: tier,
          stem: vq.stem,
          conceptTag: vq.subject || selectedCourse.cleanRootName,
          options: opts,
          correctLetter: (correctOpt?.letter || "B") as OptionLetter,
          globalExplanation:
            vq.globalSynthesis ||
            vq.options.map((o) => `${o.letter} : ${o.detailedWhy || ""}`).join(" "),
        };
      });

      const finalQuestions = enforceEquismeOnQuestions(
        builtQuestions.length > 0 ? builtQuestions : INITIAL_DEMO_QUESTIONS
      );

      const newSeries: QuizSeriesSession = {
        id: newSeriesId,
        courseRootTitle: selectedCourse.title,
        seriesNumber: nextNum,
        displayTitle: `Série ${nextNum}`,
        createdAt: formatMinuteTimestamp(),
        archetypes: selectedFormats,
        cognitiveTier: tier,
        questions: finalQuestions,
        userAnswers: {},
      };

      setSeriesList((prev) => [newSeries, ...prev]);
      setActiveSeriesId(newSeries.id);
      setExamMode(false);
      setActiveStage("reading");
      triggerToast(`${newSeries.displayTitle} générée (${newSeries.createdAt})`);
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

  const handleValidateQuestion = (question: QuizQuestion) => {
    if (!activeSeries) return;
    const currentAns = activeSeries.userAnswers?.[question.id];
    if (!currentAns?.picked) return;

    const isCorrect = currentAns.picked === question.correctLetter;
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
                },
              },
            }
          : s
      )
    );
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

  const handleAppendInfiniteQuestions = () => {
    if (!activeSeries) return;
    const startIdx = activeSeries.questions.length;
    const added: QuizQuestion[] = INITIAL_DEMO_QUESTIONS.map((baseQ, i) => ({
      ...JSON.parse(JSON.stringify(baseQ)),
      id: `${activeSeries.id}_inf_${Date.now()}_${i}`,
      index: startIdx + i + 1,
    }));
    const merged = enforceEquismeOnQuestions([...activeSeries.questions, ...added]);
    setSeriesList((prev) =>
      prev.map((s) => (s.id === activeSeries.id ? { ...s, questions: merged } : s))
    );
    triggerToast("+ 5 nouvelles questions ajoutées en Mode Infini.");
  };

  const activeStats = computeSeriesStats(activeSeries);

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

      {/* EN-TÊTE DU CONSTRUCTEUR DE QCM (SANS "VOIR LE COURS" NI SIDEBAR FACTICE) */}
      <header className="sticky top-0 z-20 bg-background/88 backdrop-blur-xl border-b border-border/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-[17px] sm:text-[19px] font-semibold tracking-[-0.022em] text-foreground truncate">
              Constructeur de QCM
            </h1>
            <span className="text-muted-foreground/40 text-sm">/</span>
            <span className="text-xs font-medium text-muted-foreground truncate">
              {activeStage === "studio"
                ? "Studio"
                : activeStage === "library"
                ? "Librairie"
                : "Session de QCM"}
            </span>
          </div>

          {/* Commutateur 3 volets : Studio | Librairie | Série active */}
          <nav aria-label="Navigation Constructeur de QCM" className="inline-flex items-center p-1 rounded-xl bg-secondary/90 border border-border/80 shrink-0">
            <button
              type="button"
              onClick={() => setActiveStage("studio")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                activeStage === "studio"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>Studio</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveStage("library")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                activeStage === "library"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span>Librairie</span>
              <span className="font-mono-metric text-[10px] px-1.5 py-0.2 rounded-md bg-background/90 text-foreground font-semibold">
                {seriesList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveStage("reading")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                activeStage === "reading"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              <span>{activeSeries?.displayTitle || "Lecture"}</span>
            </button>
          </nav>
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
                      accept=".pdf,.doc,.docx,.txt,.md"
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

              {/* 2. Approche docimologique */}
              <div className="p-6 sm:p-7 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground">Approche docimologique</h2>
                  <span className="text-[11px] text-muted-foreground">
                    Couverture intégrale de la leçon • Loi d'Équisme
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                      <span className="text-xs font-semibold text-foreground">
                        Style des Professeurs (Expert)
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          selectedStyle === "professeurs" ? "bg-primary" : "bg-border"
                        }`}
                      />
                    </div>
                    <p className="text-[11.5px] text-muted-foreground leading-relaxed">
                      Calqué sur les exigences des annales de la faculté : seuils biologiques précis, pièges cliniques et restrictions.
                    </p>
                  </button>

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
                      <span className="text-xs font-semibold text-foreground">
                        Progression graduelle
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          selectedStyle === "ia_progressif" ? "bg-primary" : "bg-border"
                        }`}
                      />
                    </div>
                    <p className="text-[11.5px] text-muted-foreground leading-relaxed">
                      Balaye méthodiquement chaque chapitre du cours avec une montée progressive de la sélectivité clinique.
                    </p>
                  </button>
                </div>
              </div>

              {/* 3. Formats de QCM */}
              <div className="p-6 sm:p-7 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground">Format des questions</h2>
                  <button
                    type="button"
                    onClick={() => setSelectedFormats(QCM_FORMAT_CATALOG.map((f) => f.id))}
                    className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline underline-offset-2"
                  >
                    Activer les 6 formats
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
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
                            : "border-border bg-background/40 hover:bg-secondary/20"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-foreground">{f.name}</span>
                          <span
                            className={`w-2 h-2 rounded-full ${
                              checked ? "bg-primary" : "bg-border"
                            }`}
                          />
                        </div>
                        <div className="text-[10.5px] text-muted-foreground mt-0.5 truncate">
                          {f.rule}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Quantité & Lancement */}
              <div className="px-6 sm:px-7 py-4 bg-secondary/35 rounded-b-2xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-medium text-foreground">Nombre de QCM :</span>
                    <div className="inline-flex items-center h-8 rounded-lg bg-card border border-border overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setQuestionCount((c) => Math.max(5, c - 5))}
                        className="w-7 h-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary text-xs font-mono-metric"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={5}
                        max={50}
                        value={questionCount}
                        onChange={(e) =>
                          setQuestionCount(Math.max(5, Math.min(50, Number(e.target.value) || 10)))
                        }
                        className="w-10 h-full text-center bg-transparent font-mono-metric text-xs font-semibold text-foreground focus:outline-none border-x border-border/60"
                      />
                      <button
                        type="button"
                        onClick={() => setQuestionCount((c) => Math.min(50, c + 5))}
                        className="w-7 h-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary text-xs font-mono-metric"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-muted-foreground hover:text-foreground select-none">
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
                  className="h-9 px-4 rounded-xl bg-foreground text-background hover:opacity-90 text-xs font-medium transition-all flex items-center gap-2 shadow-sm"
                >
                  <span>{isGenerating ? "Génération en cours..." : "Générer la série"}</span>
                  <span>→</span>
                </button>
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
                          <p className="text-xs text-muted-foreground">
                            {s.questions.length} questions docimologiques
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
        {/* VOLET 3 : LECTURE EN DÉFILEMENT (Zéro bouton "Voir le cours")     */}
        {/* ================================================================= */}
        {activeStage === "reading" && activeSeries && (
          <section className="space-y-5 max-w-3xl mx-auto relative">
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
                      className={`font-mono-metric text-[10px] px-2 py-0.5 rounded-md font-medium ${
                        examMode
                          ? "bg-primary/15 text-primary font-semibold"
                          : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {examMode ? "Mode examen" : "Lecture"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5 font-mono-metric">
                    <span>{activeSeries.displayTitle}</span>
                    <span>•</span>
                    <span>{formatSeriesDate(activeSeries.createdAt)}</span>
                    <span>•</span>
                    <span>{activeSeries.questions.length} questions</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExamMode((m) => !m)}
                className="h-8 px-3.5 rounded-xl border border-border bg-background hover:bg-secondary text-xs font-medium text-foreground transition-colors"
              >
                {examMode ? "Passer en mode Lecture" : "Activer le Mode examen"}
              </button>
            </div>

            <div className="space-y-4">
              {activeSeries.questions.map((q, idx) => {
                const nextQ = activeSeries.questions[idx + 1];
                const ans = activeSeries.userAnswers?.[q.id] || {
                  picked: null,
                  validated: false,
                  isCorrect: false,
                };

                return (
                  <article
                    key={q.id}
                    id={`card-${q.id}`}
                    className="craft-surface rounded-2xl p-6 sm:p-7 transition-all"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-border/70">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-metric text-xs font-semibold text-foreground">
                          Question {idx + 1}{" "}
                          <span className="text-muted-foreground font-normal">
                            / {activeSeries.questions.length}
                          </span>
                        </span>
                        {q.conceptTag && (
                          <>
                            <span className="text-muted-foreground/30">•</span>
                            <span className="text-xs text-muted-foreground">{q.conceptTag}</span>
                          </>
                        )}
                      </div>

                      {ans.validated ? (
                        ans.isCorrect ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Réponse trouvée</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            <span>Réponse faussée</span>
                          </span>
                        )
                      ) : ans.picked ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-secondary text-foreground font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                          <span>Proposition {ans.picked} retenue</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <span className="w-1.5 h-1.5 rounded-full bg-border" />
                          <span>En attente</span>
                        </span>
                      )}
                    </div>

                    <h3 className="text-[15px] sm:text-[16px] font-medium text-foreground leading-relaxed mb-4">
                      {q.stem}
                    </h3>

                    <div className="space-y-2.5">
                      {q.options.map((opt) => {
                        const isPicked = ans.picked === opt.letter;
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
                            onClick={() => handlePickOption(q.id, opt.letter)}
                            className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3.5 ${rowClass}`}
                          >
                            <span
                              className={`w-7 h-7 rounded-lg border font-mono-metric text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${badgeClass}`}
                            >
                              {opt.letter}
                            </span>
                            <span className="text-[13.5px] text-foreground leading-relaxed">
                              {opt.text}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {ans.validated && (
                      <div
                        className={`mt-4 p-4 rounded-xl border space-y-1.5 ${
                          ans.isCorrect
                            ? "border-emerald-500/30 bg-emerald-500/5"
                            : "border-rose-500/30 bg-rose-500/5"
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between text-xs font-semibold ${
                            ans.isCorrect
                              ? "text-emerald-700 dark:text-emerald-300"
                              : "text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          <span>
                            {ans.isCorrect
                              ? `Proposition exacte (${q.correctLetter})`
                              : `Correction — La proposition exacte est ${q.correctLetter}`}
                          </span>
                        </div>
                        <p className="text-xs text-foreground/90 leading-relaxed">
                          {q.globalExplanation}
                        </p>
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
                  onClick={handleAppendInfiniteQuestions}
                  className="h-9 px-3.5 rounded-xl border border-border bg-background hover:bg-secondary text-xs font-medium text-foreground transition-colors"
                >
                  + 5 questions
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
      {/* WIDGET FLÈCHE RÉTRACTABLE TEMPS RÉEL (‹) & MATRICE D'AVANCEMENT     */}
      {/* =================================================================== */}
      {activeStage === "reading" && activeSeries && (
        <div
          ref={widgetRootRef}
          className="fixed right-0 top-1/2 -translate-y-1/2 z-40 select-none"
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
      )}
    </div>
  );
};

export default ConstructeurQCM;

export { ConstructeurQCM as QuizWorkspace, ConstructeurQCM as QuizBuilder, ConstructeurQCM as QuizConstructor };
```

## 3. `src/components/quiz/QuizWorkspace.tsx`

> **Lignes :** 6 | **Taille :** 0.3 Ko

```tsx
// src/components/quiz/QuizWorkspace.tsx - Alias transparent vers ConstructeurQCM
import ConstructeurQCM, { QuizBuilder, QuizConstructor } from "./ConstructeurQCM";

export default ConstructeurQCM;
export { ConstructeurQCM, ConstructeurQCM as QuizWorkspace, QuizBuilder, QuizConstructor };
```

## 4. `src/components/quiz/MesQcmList.tsx`

> **Lignes :** 151 | **Taille :** 5.7 Ko

```tsx
// src/components/quiz/MesQcmList.tsx
import React from "react";
import type { QcmSessionRecord } from "@/lib/qcmSessionManager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Clock, Trophy, Timer, Eye, Play, Trash2, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

interface MesQcmListProps {
  sessionsList: QcmSessionRecord[];
  onOpen: (session: QcmSessionRecord) => void;
  onResume?: (session: QcmSessionRecord) => void;
  onReplay?: (session: QcmSessionRecord) => void;
  onDelete?: (sessionId: string) => void;
}

export const MesQcmList: React.FC<MesQcmListProps> = ({
  sessionsList,
  onOpen,
  onResume,
  onReplay,
  onDelete,
}) => {
  if (!sessionsList || sessionsList.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border/70 p-8 text-center space-y-2">
        <p className="text-sm font-semibold text-foreground">
          Aucune session QCM enregistrée pour le moment.
        </p>
        <p className="text-xs text-muted-foreground">
          Lancez un entraînement pour mémoriser automatiquement vos sessions et vos résultats.
        </p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {sessionsList.map((s) => {
        const pct =
          s.totalQuestions > 0 ? Math.round((s.score / s.totalQuestions) * 100) : 0;
        const isSuccess = pct >= 70;
        const isAvg = pct >= 50 && pct < 70;
        const mins = Math.floor(s.timeElapsed / 60);
        const secs = s.timeElapsed % 60;
        const formattedDuration = `${mins}m ${secs < 10 ? "0" : ""}${secs}s`;
        const dateStr = new Date(s.startedAt).toLocaleDateString("fr-FR", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        });

        const isInProgress = s.status === "in_progress";

        return (
          <li
            key={s.id}
            className="group flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-xl border border-border/80 bg-card hover:border-primary/50 transition-all gap-3 cursor-pointer shadow-2xs"
            onClick={() => onOpen(s)}
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline">{s.subject || "Médecine"}</Badge>
                {isInProgress ? (
                  <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-xs px-2 py-0.5">
                    <Timer className="w-3 h-3 mr-1 inline" />
                    En cours ({Object.keys(s.userAnswers || {}).length}/{s.totalQuestions})
                  </Badge>
                ) : (
                  <Badge
                    className={cn(
                      "font-mono text-xs px-2 py-0.5",
                      isSuccess
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : isAvg
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                        : "bg-destructive/15 text-destructive border-destructive/30"
                    )}
                  >
                    <Trophy className="w-3 h-3 mr-1 inline" />
                    {s.score} / {s.totalQuestions} ({pct}%)
                  </Badge>
                )}
                <span className="text-xs text-muted-foreground font-mono">{dateStr}</span>
              </div>

              <h4 className="font-bold text-sm text-foreground truncate group-hover:text-primary transition-colors">
                {s.title}
              </h4>
            </div>

            <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
              <span className="font-mono text-xs text-muted-foreground flex items-center gap-1 hidden sm:flex">
                <Clock className="w-3 h-3" />
                {formattedDuration}
              </span>

              {isInProgress && onResume ? (
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => onResume(s)}
                  className="h-7 text-xs px-2.5 gap-1 bg-amber-600 hover:bg-amber-700 text-white font-medium"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Reprendre</span>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onOpen(s)}
                  className="h-7 text-xs px-2 gap-1"
                >
                  <Eye className="w-3 h-3" />
                  <span>Détails</span>
                </Button>
              )}

              {onReplay && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onReplay(s)}
                  className="h-7 text-xs px-2 gap-1 text-primary hover:bg-primary/10"
                  title="Nouvelle session diversifiée"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Rejouer</span>
                </Button>
              )}

              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(s.id)}
                  className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md transition-colors"
                  title="Supprimer la session"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
};
```

## 5. `src/components/quiz/MesQuizzesManager.tsx`

> **Lignes :** 344 | **Taille :** 13.9 Ko

```tsx
// src/components/quiz/MesQuizzesManager.tsx
import React, { useState } from "react";
import { useUserQuizzes, type UserQuizRecord } from "@/hooks/useUserQuizzes";
import {
  BookOpen,
  Play,
  Eye,
  Trash2,
  Download,
  Search,
  RefreshCw,
  Sparkles,
  Calendar,
  CheckCircle2,
  X,
  Layers,
  HelpCircle,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface MesQuizzesManagerProps {
  userId?: string;
  onStartQuizSession?: (quizRecord: UserQuizRecord) => void;
  onExportPdf?: (quizRecord: UserQuizRecord) => void;
  className?: string;
}

export function MesQuizzesManager({
  userId,
  onStartQuizSession,
  onExportPdf,
  className,
}: MesQuizzesManagerProps) {
  const { quizzes, loading, quizzesCount, fetchQuizzes, deleteQuiz } = useUserQuizzes(userId);
  const [search, setSearch] = useState("");
  const [selectedQuiz, setSelectedQuiz] = useState<UserQuizRecord | null>(null);

  const filteredQuizzes = quizzes.filter((q) => {
    const term = search.toLowerCase();
    const title = (q.title || "").toLowerCase();
    const subject = (q.subject || "").toLowerCase();
    return title.includes(term) || subject.includes(term);
  });

  const getQuestionCount = (record: UserQuizRecord): number => {
    if (Array.isArray(record.quiz?.questions)) {
      return record.quiz.questions.length;
    }
    return 0;
  };

  return (
    <div className={cn("space-y-6 animate-in fade-in duration-200", className)}>
      {/* EN-TÊTE DU GESTIONNAIRE */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border/70 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-serif font-bold text-foreground">
              Mes Quiz Sauvegardés
            </h2>
            <Badge variant="secondary" className="font-mono text-xs font-semibold">
              {quizzesCount} {quizzesCount > 1 ? "quiz" : "quiz"}
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Retrouvez tous vos quiz générés par IA, prévisualisez-les, relancez une session ou exportez-les.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchQuizzes()}
            disabled={loading}
            className="gap-1.5 text-xs h-9"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            Actualiser
          </Button>
        </div>
      </div>

      {/* BARRE DE RECHERCHE */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Rechercher par titre ou matière…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 text-sm"
        />
      </div>

      {/* ÉTATS : CHARGEMENT / VIDE / LISTE */}
      {loading && quizzes.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center border rounded-2xl border-dashed border-border bg-card/40">
          <RefreshCw className="h-8 w-8 text-primary animate-spin mb-3" />
          <p className="text-sm font-medium text-foreground">Chargement de vos quiz…</p>
          <p className="text-xs text-muted-foreground">Synchronisation avec Supabase et le stockage local</p>
        </div>
      ) : filteredQuizzes.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center border rounded-2xl border-dashed border-border bg-card/40">
          <BookOpen className="h-10 w-10 text-muted-foreground/60 mb-3" />
          <p className="text-sm font-medium text-foreground">
            {search ? "Aucun quiz ne correspond à votre recherche" : "Aucun quiz sauvegardé"}
          </p>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            {search
              ? "Essayez d'ajuster vos termes de recherche."
              : "Générez un nouveau QCM via le Générateur Multi-Moteurs IA pour le sauvegarder automatiquement ici."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredQuizzes.map((item) => {
            const count = getQuestionCount(item);
            const formattedDate = item.created_at
              ? new Date(item.created_at).toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "Date inconnue";

            return (
              <Card
                key={item.id}
                className="group border border-border/80 hover:border-primary/50 transition-all shadow-sm hover:shadow-md flex flex-col justify-between bg-card"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant="outline" className="text-[11px] font-mono capitalize">
                      {item.subject || "Médecine"}
                    </Badge>
                    <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {formattedDate}
                    </span>
                  </div>
                  <CardTitle className="text-base font-bold text-foreground line-clamp-2 mt-2">
                    {item.title}
                  </CardTitle>
                  <CardDescription className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1">
                    <Layers className="h-3.5 w-3.5 text-primary" />
                    {count} {count > 1 ? "questions" : "question"}
                  </CardDescription>
                </CardHeader>

                <CardContent className="pt-0">
                  <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3 mt-1">
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedQuiz(item)}
                        className="h-8 px-2.5 text-xs gap-1"
                        title="Prévisualiser le quiz"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Aperçu
                      </Button>

                      {onExportPdf && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onExportPdf(item)}
                          className="h-8 px-2 text-xs"
                          title="Exporter en PDF via DawJang Press"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                      )}

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (confirm(`Supprimer définitivement « ${item.title} » ?`)) {
                            deleteQuiz(item.id);
                          }
                        }}
                        className="h-8 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                        title="Supprimer ce quiz"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    {onStartQuizSession && (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => onStartQuizSession(item)}
                        className="h-8 px-3 text-xs gap-1.5 font-medium"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        S'entraîner
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* MODAL DE PRÉVISUALISATION DU QUIZ */}
      <Dialog open={!!selectedQuiz} onOpenChange={(open) => !open && setSelectedQuiz(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedQuiz && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 mb-1">
                  <Badge variant="outline" className="text-xs">
                    {selectedQuiz.subject || "Médecine"}
                  </Badge>
                  <span className="text-xs text-muted-foreground font-mono">
                    {getQuestionCount(selectedQuiz)} questions
                  </span>
                </div>
                <DialogTitle className="text-xl font-bold font-serif">
                  {selectedQuiz.title}
                </DialogTitle>
                <DialogDescription>
                  Aperçu détaillé des questions, propositions et justifications médicales.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 my-2">
                {(selectedQuiz.quiz?.questions || []).map((q: any, idx: number) => {
                  const choices = q.choices || q.options || [];
                  const correctAnswer = q.answer || "";

                  return (
                    <div
                      key={q.id || idx}
                      className="p-4 rounded-xl border border-border/80 bg-card space-y-3"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold font-mono">
                          {idx + 1}
                        </span>
                        <p className="text-sm font-semibold text-foreground leading-snug">
                          {q.question}
                        </p>
                      </div>

                      {/* CHOIX / PROPOSITIONS */}
                      <div className="grid grid-cols-1 gap-1.5 pl-8">
                        {choices.map((choice: any, cIdx: number) => {
                          const label =
                            choice.label || String.fromCharCode(65 + cIdx);
                          const text = typeof choice === "string" ? choice : choice.text;
                          const cleanCorrect = String(correctAnswer || "").trim().toLowerCase();
                          const cleanText = String(text || "").trim().toLowerCase();
                          const cleanLabel = String(label || "").trim().toLowerCase();
                          const isCorrect =
                            Boolean(choice?.isCorrect) ||
                            (cleanCorrect.length > 0 && (cleanText === cleanCorrect || cleanLabel === cleanCorrect));

                          return (
                            <div
                              key={cIdx}
                              className={cn(
                                "flex items-center justify-between text-xs p-2 rounded-lg border transition-all",
                                isCorrect
                                  ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-800 dark:text-emerald-300 font-semibold"
                                  : "bg-muted/30 border-border/60 text-muted-foreground"
                              )}
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold">{label}.</span>
                                <span>{text}</span>
                              </div>
                              {isCorrect && (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500 flex-shrink-0" />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* JUSTIFICATION */}
                      {(q.explanation || q.justification) && (
                        <div className="pl-8 text-xs bg-muted/40 p-2.5 rounded-lg border border-border/60 text-foreground/80 space-y-1">
                          <span className="font-semibold text-primary block">
                            Justification docimologique :
                          </span>
                          <p>{q.explanation || q.justification}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border">
                <Button variant="outline" onClick={() => setSelectedQuiz(null)}>
                  Fermer
                </Button>

                {onStartQuizSession && (
                  <Button
                    onClick={() => {
                      const record = selectedQuiz;
                      setSelectedQuiz(null);
                      onStartQuizSession(record);
                    }}
                    className="gap-2"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Lancer l'entraînement
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
```

## 6. `src/components/quiz/MimicryMassUploadPoles.tsx`

> **Lignes :** 360 | **Taille :** 15.0 Ko

```tsx
import React, { useRef } from "react";
import {
  BookOpen,
  Sparkles,
  PenTool,
  Play,
  FileText,
  GraduationCap,
  X,
  CheckCircle2,
  Loader2,
  FolderPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";

export interface UploadedFileTag {
  id: string;
  name: string;
  wordCount: number;
  extractedText: string;
}

// ============================================================================
// 1. EN-TÊTE HAUTE PRÉCISION SANS AUCUNE SUPERPOSITION NI TRONCATURE
// ============================================================================

export const CollisionFreeQcmHeader: React.FC<{
  activeTab: string;
  onSelectTab: (tab: any) => void;
  qcmCount: number;
  hasActiveSession: boolean;
}> = ({ activeTab, onSelectTab, qcmCount, hasActiveSession }) => {
  const tabs = [
    { id: "mes_qcm", label: "Mes QCM", count: qcmCount, icon: BookOpen },
    { id: "generateur_ia", label: "Générateur IA", icon: Sparkles },
    { id: "constructeur_manuel", label: "Manuel", icon: PenTool },
    ...(hasActiveSession
      ? [{ id: "session_active", label: "Examen", icon: Play, isLive: true }]
      : []),
  ];

  return (
    <header className="w-full space-y-2 pb-5 border-b border-border/80">
      {/* Ligne 1 : Sous-titre sur toute la largeur (Ne coupe jamais "Jumelage & Association") */}
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
        <span>
          Studio docimologique • Classique, Censure, Groupage, Jumelage & Association
        </span>
      </div>

      {/* Ligne 2 : Titre à gauche + Barre d'onglets à droite avec gap-6 anti-collision */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pt-0.5">
        <h1 className="font-serif text-2xl sm:text-[28px] font-bold tracking-tight text-foreground leading-tight shrink-0">
          Constructeur & Banque de QCM
        </h1>

        <nav
          aria-label="Navigation QCM"
          className="inline-flex flex-nowrap items-center gap-1 p-1.5 rounded-2xl bg-muted/90 border border-border/80 w-fit max-w-full overflow-x-auto shrink-0"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all flex items-center gap-2 ${
                  isActive
                    ? "bg-card text-foreground shadow-sm border border-border/60"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? "text-primary" : ""
                  }`}
                />
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold leading-none ${
                      isActive
                        ? "bg-primary/15 text-primary"
                        : "bg-background/80 text-muted-foreground"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.isLive && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};

// ============================================================================
// 2. DOUBLE STUDIO D'UPLOAD DE MASSE (PÔLE A COURS & PÔLE B ANNALES) AVEC TAGS [✕]
// ============================================================================

export const DualMassUploadMimicryStudio: React.FC<{
  poleACourses: UploadedFileTag[];
  onAddPoleAFiles: (files: FileList) => Promise<void>;
  onRemovePoleAFile: (id: string) => void;
  poleBAnnales: UploadedFileTag[];
  onAddPoleBFiles: (files: FileList) => Promise<void>;
  onRemovePoleBFile: (id: string) => void;
  isReadingFiles: boolean;
  detectedDnaSummary?: string | null;
  inferredDifficulty?: string | null;
  enableCustomTypes: boolean;
  onToggleCustomTypes: (val: boolean) => void;
}> = ({
  poleACourses,
  onAddPoleAFiles,
  onRemovePoleAFile,
  poleBAnnales,
  onAddPoleBFiles,
  onRemovePoleBFile,
  isReadingFiles,
  detectedDnaSummary,
  inferredDifficulty,
  enableCustomTypes,
  onToggleCustomTypes,
}) => {
  const poleAInputRef = useRef<HTMLInputElement>(null);
  const poleBInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* ===================================================================
            PÔLE A : UPLOAD DE MASSE DES COURS + TAGS SUPPRIMABLES (✕)
        =================================================================== */}
        <div className="p-5 rounded-3xl bg-background border border-border space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-xl bg-primary/15 text-primary text-xs font-extrabold flex items-center justify-center">
                  A
                </span>
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Pôle A — Supports de Cours (Upload de masse)
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Sélectionnez un ou plusieurs cours simultanément (PDF, DOCX, TXT).
                  </p>
                </div>
              </div>
              {poleACourses.length > 0 && (
                <Badge variant="secondary" className="text-[10px] font-bold">
                  {poleACourses.length} cours
                </Badge>
              )}
            </div>

            {/* Cadre d'upload de masse Pôle A (identique au Pôle B) */}
            <div
              onClick={() => poleAInputRef.current?.click()}
              className="group rounded-2xl border-2 border-dashed border-border hover:border-primary/60 bg-card hover:bg-primary/5 p-5 text-center cursor-pointer transition-all space-y-2"
            >
              <input
                ref={poleAInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.txt,.md"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onAddPoleAFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
                className="hidden"
              />
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto group-hover:scale-105 transition-transform">
                {isReadingFiles ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <FolderPlus className="w-5 h-5" />
                )}
              </div>
              <div className="text-xs font-bold text-foreground">
                Cliquez pour uploader plusieurs cours en même temps
              </div>
              <p className="text-[11px] text-muted-foreground">
                Vous pouvez ajouter autant de leçons que souhaité en une seule sélection.
              </p>
            </div>
          </div>

          {/* LISTE DES TAGS DE COURS AVEC CROIX (✕) JUSTE EN BAS DU PÔLE A */}
          {poleACourses.length > 0 && (
            <div className="pt-3 border-t border-border/70 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Leçons sélectionnées ({poleACourses.length}) :
              </div>
              <div className="flex flex-wrap gap-2">
                {poleACourses.map((course) => (
                  <span
                    key={course.id}
                    className="inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl bg-card border border-border text-xs font-semibold text-foreground shadow-sm group hover:border-primary/40 transition-all"
                  >
                    <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate max-w-[190px]">{course.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemovePoleAFile(course.id);
                      }}
                      className="w-5 h-5 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition-colors"
                      title={`Retirer ${course.name}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ===================================================================
            PÔLE B : UPLOAD DE MASSE DES ANNALES + TAGS SUPPRIMABLES (✕)
        =================================================================== */}
        <div className="p-5 rounded-3xl bg-primary/5 border border-primary/25 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-xl bg-primary text-primary-foreground text-xs font-extrabold flex items-center justify-center">
                  B
                </span>
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Pôle B — Annales & Examens (Upload de masse)
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    L’IA clone les types de QCM, la difficulté et la syntaxe des profs.
                  </p>
                </div>
              </div>
              {poleBAnnales.length > 0 && (
                <Badge variant="default" className="text-[10px] font-bold">
                  {poleBAnnales.length} annale(s)
                </Badge>
              )}
            </div>

            {/* Cadre d'upload de masse Pôle B */}
            <div
              onClick={() => poleBInputRef.current?.click()}
              className="group rounded-2xl border-2 border-dashed border-primary/35 hover:border-primary bg-card hover:bg-primary/5 p-5 text-center cursor-pointer transition-all space-y-2"
            >
              <input
                ref={poleBInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.txt,.md"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onAddPoleBFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
                className="hidden"
              />
              <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center mx-auto group-hover:scale-105 transition-transform">
                {isReadingFiles ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <GraduationCap className="w-5 h-5" />
                )}
              </div>
              <div className="text-xs font-bold text-foreground">
                Cliquez pour uploader plusieurs sujets d’examens en masse
              </div>
              <p className="text-[11px] text-muted-foreground">
                Détection automatique : Élection, Censure, Groupage, Jumelage, Association.
              </p>
            </div>
          </div>

          {/* LISTE DES TAGS D'ANNALES AVEC CROIX (✕) JUSTE EN BAS DU PÔLE B */}
          {poleBAnnales.length > 0 && (
            <div className="pt-3 border-t border-primary/20 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Examens modèles chargés ({poleBAnnales.length}) :
              </div>
              <div className="flex flex-wrap gap-2">
                {poleBAnnales.map((exam) => (
                  <span
                    key={exam.id}
                    className="inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl bg-card border border-primary/30 text-xs font-semibold text-foreground shadow-sm"
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="truncate max-w-[190px]">{exam.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemovePoleBFile(exam.id);
                      }}
                      className="w-5 h-5 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition-colors"
                      title={`Retirer ${exam.name}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BANDEAU DE DIAGNOSTIC D'ADN DOCIMOLOGIQUE & OPTION DE CIBLAGE DE TYPE */}
      <div className="p-4 rounded-2xl bg-card border border-border flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            <span>
              {detectedDnaSummary
                ? `ADN détecté : ${detectedDnaSummary}`
                : "Uploadez vos cours (Pôle A) et vos annales (Pôle B) pour analyser automatiquement les types et la difficulté."}
            </span>
          </div>
          {inferredDifficulty && (
            <p className="text-[11px] text-muted-foreground pl-6">
              Niveau de difficulté verrouillé sur l’examen :{" "}
              <strong className="text-foreground">{inferredDifficulty}</strong>
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 pl-6 sm:pl-0">
          <span className="text-xs font-semibold text-foreground">
            Choisir manuellement 1 ou 2 types de QCM (Optionnel)
          </span>
          <Switch
            checked={enableCustomTypes}
            onCheckedChange={onToggleCustomTypes}
          />
        </div>
      </div>
    </div>
  );
};

export default DualMassUploadMimicryStudio;
```

## 7. `src/components/quiz/MultiEngineQuizGenerator.tsx`

> **Lignes :** 517 | **Taille :** 20.3 Ko

```tsx
// src/components/quiz/MultiEngineQuizGenerator.tsx
import React, { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { callGeminiAcademicEngine } from "@/lib/syncEngine";
import { callDawiaEngine } from "@/lib/dawiaQcmEngine";
import { repairAndParseQuizJson, STRICT_JSON_PROMPT_GUARD } from "@/lib/jsonRepair";
import {
  Sparkles,
  Bot,
  BrainCircuit,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Play,
  Save,
  RotateCcw,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useUserQuizzes } from "@/hooks/useUserQuizzes";
import { cn } from "@/lib/utils";
import { sanitizeQcmOptionText, cleanMedicalCourseTitle } from "@/lib/annalesMimicryEngine";

export type QuizEngine = "dawia1" | "dawia2" | "academic-gemini" | "openai" | "supabase-ai" | "generic";

export interface NormalizedQuizQuestion {
  id: string;
  question: string;
  choices: string[];
  answer: string;
  explanation?: string;
}

export interface NormalizedQuizData {
  id: string;
  title: string;
  subject: string;
  questions: NormalizedQuizQuestion[];
}

export interface MultiEngineQuizGeneratorProps {
  onQuizReady?: (quiz: NormalizedQuizData) => void;
  onStartSession?: (quiz: NormalizedQuizData) => void;
  className?: string;
}

const ENGINE_CONFIG: Record<
  QuizEngine,
  { label: string; description: string; endpoint: string; icon: React.ElementType }
> = {
  dawia1: {
    label: "DAWIA 1",
    description: "Moteur Docimologique Standard • Calibrage fluide et direct sur le cours pour révisions quotidiennes",
    endpoint: "dawia1",
    icon: Sparkles,
  },
  dawia2: {
    label: "DAWIA 2",
    description: "Moteur Haute Docimologie & Litige • Raisonnement approfondi, assertions subtiles qui sèment le doute",
    endpoint: "dawia2",
    icon: BrainCircuit,
  },
  "academic-gemini": {
    label: "DAWIA 1 (Secours)",
    description: "Moteur académique de repli DawJang",
    endpoint: "local-academic",
    icon: Sparkles,
  },
  openai: {
    label: "Moteur Hybride A",
    description: "Fonction Edge Supabase avec calibrage de questions à choix multiples",
    endpoint: "generate-quiz-openai",
    icon: BrainCircuit,
  },
  "supabase-ai": {
    label: "Moteur Embarqué B",
    description: "Endpoint d'inférence directe Supabase Edge avec modèle embarqué",
    endpoint: "generate-quiz-supabase-ai",
    icon: Bot,
  },
  generic: {
    label: "Moteur Généraliste C",
    description: "Microservice standard de génération QCM multi-sujets",
    endpoint: "generate-quiz",
    icon: Cpu,
  },
};

/**
 * Normalise n'importe quelle structure de quiz renvoyée par un modèle ou endpoint
 */
export function normalizeRawQuizData(
  data: any,
  defaultTitle = "QCM Médical Généré",
  defaultSubject = "Médecine"
): NormalizedQuizData {
  const rawList = Array.isArray(data)
    ? data
    : Array.isArray(data?.questions)
    ? data.questions
    : Array.isArray(data?.quiz)
    ? data.quiz
    : [];

  const cleanTitle = cleanMedicalCourseTitle(String(data?.title || defaultTitle));
  const cleanSubj = cleanMedicalCourseTitle(String(data?.subject || defaultSubject));

  const questions: NormalizedQuizQuestion[] = rawList.map((q: any, idx: number) => {
    let choices: string[] = [];
    let answer = "";

    // 1. Format options avec label et isCorrect: [{ label: 'A', text: '...', isCorrect: true }]
    if (Array.isArray(q.options) && q.options.length > 0) {
      choices = q.options.map((o: any) =>
        typeof o === "string" ? o : String(o.text || o.label || "")
      );
      const correctOpt = q.options.find((o: any) => o.isCorrect);
      if (correctOpt) {
        answer = typeof correctOpt === "string" ? correctOpt : String(correctOpt.text || correctOpt.label || "");
      } else {
        answer = choices[0] || "";
      }
    }
    // 2. Format choices / answer: { choices: [...], answer: '...' }
    else if (Array.isArray(q.choices) && q.choices.length > 0) {
      choices = q.choices.map(String);
      answer = String(q.answer || choices[0] || "");
    }
    // 3. Format propositions / correctAnswer: { propositions: [...], correctAnswer: '...' }
    else if (Array.isArray(q.propositions) && q.propositions.length > 0) {
      choices = q.propositions.map(String);
      answer = String(q.correctAnswer || q.answer || choices[0] || "");
    }

    const sanitizedChoices = choices.map((c) => sanitizeQcmOptionText(String(c)));
    let cleanQText = String(q.question || q.enonce || `Question ${idx + 1}`);
    cleanQText = cleanQText.replace(/«\s*\d+[-_\s]*([A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)\s*(?:20\d\d)?(?:\.pdf)?\s*»/gi, "« $1 »");
    cleanQText = cleanQText.replace(/«\s*cette entité\s*»/gi, "cette pathologie");

    return {
      id: String(q.id || `q-${idx + 1}`),
      question: cleanQText,
      choices: sanitizedChoices,
      answer: sanitizeQcmOptionText(answer),
      explanation: q.explanation || q.justification || "",
    };
  });

  return {
    id: String(data?.id || `quiz-${Date.now()}`),
    title: cleanTitle,
    subject: cleanSubj,
    questions,
  };
}

export function MultiEngineQuizGenerator({
  onQuizReady,
  onStartSession,
  className,
}: MultiEngineQuizGeneratorProps) {
  const [engine, setEngine] = useState<QuizEngine>("dawia1");
  const [subject, setSubject] = useState("Cardiologie — Insuffisance Cardiaque");
  const [questionCount, setQuestionCount] = useState(5);
  const [quiz, setQuiz] = useState<NormalizedQuizData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const { saveQuiz } = useUserQuizzes();

  async function fetchQuiz() {
    setLoading(true);
    setError(null);
    setQuiz(null);

    // Diversification dynamique : seed aléatoire & variation d'angle clinique
    const sessionSeed = Math.floor(Math.random() * 900000) + 100000;
    const CLINICAL_ANGLES = [
      "Cas clinique aigu, diagnostic étiologique & thérapeutique d'urgence",
      "Pièges sémiologiques, diagnostics différentiels & critères d'hospitalisation",
      "Stratégie d'investigation complémentaire (biologie, imagerie) & recommandations HAS/ESC",
      "Prise en charge pharmacologique, contre-indications & effets indésirables",
      "Pronostic, surveillance ambulatoire & prévention secondaire",
      "Complications évolutives et prise en charge multidisciplinaire",
    ];
    const chosenAngle = CLINICAL_ANGLES[Math.floor(Math.random() * CLINICAL_ANGLES.length)];

    try {
      let rawData: any = null;

      // 1. MOTEURS DAWIA (DAWIA 1 ou DAWIA 2) OU ACADÉMIQUE DIRECT
      if (engine === "dawia1" || engine === "dawia2" || engine === "academic-gemini") {
        const dawiaTarget = engine === "dawia2" ? "dawia2" : "dawia1";
        const cleanSubj = cleanMedicalCourseTitle(subject);
        const systemPrompt = `Tu es un professeur agrégé de médecine.
Rédige exactement ${questionCount} QCM de haute précision docimologique sur le sujet : "${cleanSubj}".
Critères de diversification & unicité :
- Seed aléatoire de session : #${sessionSeed}
- Angle d'évaluation clinique : ${chosenAngle}
- Varie impérativement les profils de patients, âges, antécédents et niveaux de gravité pour éliminer toute répétition avec des sessions antérieures.
Chaque QCM doit comporter :
- Un énoncé clinique ou théorique clair portant sur « ${cleanSubj} » (sans aucun nom de fichier brut ni numéro de diapositive)
- 5 propositions (A, B, C, D, E) DIVERSIFIÉES :
  * Jongle obligatoirement entre phrases SIMPLES (affirmations directes et nettes de 8 à 15 mots) et phrases COMPLEXES (propositions de 20 à 35 mots avec nuance physiopathologique ou condition clinique qui SÈMENT LE DOUTE).
  * Alterne la longueur et la complexité des propositions (ex: A=Simple, B=Complexe, C=Simple, D=Complexe, E=Simple/Moyenne). Ne fais JAMAIS 5 pavés complexes uniformes !
  * ZÉRO SUFFIXE MÉCANIQUE : Interdiction formelle de formules artificielles comme « ce qui dispense formellement de toute exploration » ou « rendant tout bilan inutile ».
- Exactement UNE seule proposition correcte
- Une explication médicale détaillée justifiant la bonne réponse.

Réponds STRICTEMENT par un JSON valide :
[
  {
    "question": "Énoncé...",
    "options": [
      { "label": "A", "text": "Proposition A...", "isCorrect": false },
      { "label": "B", "text": "Proposition B...", "isCorrect": true },
      { "label": "C", "text": "Proposition C...", "isCorrect": false },
      { "label": "D", "text": "Proposition D...", "isCorrect": false },
      { "label": "E", "text": "Proposition E...", "isCorrect": false }
    ],
    "explanation": "Explication..."
  }
]`;

        const responseText = await callDawiaEngine(
          dawiaTarget,
          systemPrompt,
          `Génère ${questionCount} QCM médicaux inédits (seed #${sessionSeed}, angle: ${chosenAngle}) sur : ${cleanSubj}`,
          0.35
        );

        if (!responseText) {
          throw new Error("Aucune réponse reçue du moteur docimologique.");
        }

        rawData = repairAndParseQuizJson(responseText);
      }
      // 2. MOTEUR OPENAI (Edge Function generate-quiz-openai)
      else if (engine === "openai") {
        const { data, error: fnError } = await supabase.functions.invoke(
          "generate-quiz-openai",
          {
            body: {
              subject,
              count: questionCount,
              difficulty: "standard",
              seed: sessionSeed,
              angle: chosenAngle,
            },
          }
        );
        if (fnError) throw new Error(fnError.message || "Erreur Edge Function OpenAI");
        rawData = data;
      }
      // 3. MOTEUR SUPABASE-AI OU GÉNÉRIQUE (Edge Function standard)
      else {
        const functionName =
          engine === "supabase-ai" ? "generate-quiz-supabase-ai" : "generate-quiz";

        const { data, error: fnError } = await supabase.functions.invoke(functionName, {
          body: {
            subject,
            count: questionCount,
            seed: sessionSeed,
            angle: chosenAngle,
          },
        });

        if (fnError) {
          // Si l'endpoint spécifique n'est pas déployé, bascule gracieuse vers le moteur académique
          console.warn(`Fonction ${functionName} non disponible, bascule automatique sur Academic Engine.`);
          toast({
            title: "Bascule automatique",
            description: `L'endpoint ${functionName} n'étant pas disponible, le moteur académique a pris le relais.`,
          });
          const fallbackPrompt = `Tu es un expert médical. Rédige ${questionCount} QCM sur : ${subject} (seed #${sessionSeed}, angle: ${chosenAngle}).
Format JSON: [{"question": "...", "choices": ["A", "B", "C", "D", "E"], "answer": "B", "explanation": "..."}]`;
          const rawFallback = await callGeminiAcademicEngine(fallbackPrompt, subject, 0.35);
          rawData = rawFallback ? repairAndParseQuizJson(rawFallback) : [];
        } else {
          rawData = data;
        }
      }

      // Normalisation universelle
      const normalized = normalizeRawQuizData(
        rawData,
        `QCM — ${subject}`,
        subject.split("—")[0]?.trim() || "Médecine"
      );

      if (!normalized.questions || normalized.questions.length === 0) {
        throw new Error("Le moteur a retourné une réponse mais aucune question n'a pu être extraite.");
      }

      setQuiz(normalized);
      // Sauvegarde automatique et persistante dans user_quizzes
      await saveQuiz(normalized, {
        title: normalized.title,
        subject: normalized.subject,
      });
      onQuizReady?.(normalized);
      toast({
        title: "QCM généré et sauvegardé ✨",
        description: `${normalized.questions.length} questions uniques générées via ${ENGINE_CONFIG[engine].label} et enregistrées dans vos quiz.`,
      });
    } catch (err: any) {
      console.error("Erreur génération multi-engines:", err);
      setError(err.message || "Erreur inconnue lors de la génération du QCM.");
    } finally {
      setLoading(false);
    }
  }

  const ActiveIcon = ENGINE_CONFIG[engine].icon;

  return (
    <div className={cn("max-w-2xl mx-auto space-y-6", className)}>
      <Card className="border-border bg-card shadow-sm">
        <CardHeader className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ActiveIcon className="h-4 w-4" />
            </span>
            <CardTitle className="text-xl font-bold">
              Générateur QCM Multi-Moteurs
            </CardTitle>
          </div>
          <CardDescription>
            Basculez librement entre les moteurs de génération IA avec normalisation automatique des propositions.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Sélection dynamique du moteur */}
          <div className="space-y-1.5">
            <label htmlFor="engine-select" className="text-xs font-bold text-foreground">
              Moteur d'intelligence artificielle :
            </label>
            <select
              id="engine-select"
              value={engine}
              onChange={(e) => setEngine(e.target.value as QuizEngine)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 cursor-pointer"
            >
              {(Object.keys(ENGINE_CONFIG) as QuizEngine[]).map((key) => (
                <option key={key} value={key}>
                  {ENGINE_CONFIG[key].label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground pt-0.5">
              {ENGINE_CONFIG[engine].description}
            </p>
          </div>

          {/* Sujet médical */}
          <div className="space-y-1.5">
            <label htmlFor="subject-input" className="text-xs font-bold text-foreground">
              Sujet ou Thématique médicale :
            </label>
            <Input
              id="subject-input"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ex: Pneumologie — Pneumonies communautaires, ECG..."
            />
          </div>

          {/* Nombre de questions */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-bold text-foreground">Volume de questions :</span>
            <div className="inline-flex rounded-lg border border-border bg-secondary/50 p-1">
              {[5, 10, 20].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setQuestionCount(count)}
                  className={cn(
                    "px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
                    questionCount === count
                      ? "bg-card text-foreground shadow-2xs font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {count} QCM
                </button>
              ))}
            </div>
          </div>

          {/* Bouton de génération */}
          <Button
            onClick={fetchQuiz}
            disabled={loading || !subject.trim()}
            className="w-full rounded-xl h-11 font-bold text-sm gap-2 shadow-sm"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Génération en cours via {engine}...</span>
              </>
            ) : (
              <>
                <ActiveIcon className="h-4 w-4" />
                <span>Générer le QCM ({questionCount} questions)</span>
              </>
            )}
          </Button>

          {/* Message d'erreur */}
          {error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 flex items-start gap-2.5 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold block">Erreur de génération :</span>
                <span>{error}</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Visualisation et normalisation du QCM généré */}
      {quiz && (
        <Card className="border-border bg-card shadow-sm animate-in fade-in duration-200">
          <CardHeader className="border-b border-border/70 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{quiz.subject}</Badge>
                  <span className="font-mono text-xs text-muted-foreground">
                    {quiz.questions.length} questions
                  </span>
                </div>
                <CardTitle className="text-lg font-bold">{quiz.title}</CardTitle>
              </div>

              {onStartSession && (
                <Button
                  size="sm"
                  onClick={() => onStartSession(quiz)}
                  className="gap-1.5 font-bold"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Démarrer l'entraînement</span>
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-6 space-y-6">
            <ol className="space-y-5">
              {quiz.questions.map((q, idx) => (
                <li
                  key={q.id}
                  className="rounded-xl border border-border/80 bg-secondary/20 p-4 space-y-3"
                >
                  <div className="flex items-start gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 font-mono text-xs font-bold text-primary">
                      {idx + 1}
                    </span>
                    <p className="font-semibold text-sm text-foreground leading-snug">
                      {q.question}
                    </p>
                  </div>

                  <ul className="space-y-1.5 pl-8">
                    {q.choices.map((choice, cIdx) => {
                      const isCorrect = choice === q.answer;
                      const letter = String.fromCharCode(65 + cIdx);

                      return (
                        <li
                          key={cIdx}
                          className={cn(
                            "flex items-start gap-2 p-2 rounded-lg text-xs leading-relaxed transition-colors",
                            isCorrect
                              ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 font-bold"
                              : "text-muted-foreground border border-transparent"
                          )}
                        >
                          <span className="font-mono font-bold w-4 shrink-0">{letter}.</span>
                          <span className="flex-1">{choice}</span>
                          {isCorrect && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300 shrink-0 font-bold">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Bonne réponse
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {q.explanation && (
                    <div className="ml-8 p-2.5 rounded-lg bg-muted/60 text-[11.5px] text-muted-foreground border-l-2 border-primary/50">
                      <strong className="text-foreground block mb-0.5">Justification :</strong>
                      {q.explanation}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default MultiEngineQuizGenerator;
```

## 8. `src/components/quiz/QcmBank.tsx`

> **Lignes :** 282 | **Taille :** 11.8 Ko

```tsx
// src/components/quiz/QcmBank.tsx
import React, { useState } from "react";
import { LayoutGrid, List as ListIcon, Play, Download, Trash2, Timer, BookOpen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface QcmBankItem {
  id: string;
  title: string;
  subject?: string;
  contentPreview?: string;
  questionCount?: number;
  wordCount?: number;
  createdAt?: string;
  professorStyleTag?: string;
  [key: string]: any;
}

export interface QcmBankProps {
  items: QcmBankItem[];
  onSelect?: (item: QcmBankItem) => void;
  onExamMode?: (item: QcmBankItem, e: React.MouseEvent) => void;
  onExportPdf?: (item: QcmBankItem, e: React.MouseEvent) => void;
  onDelete?: (item: QcmBankItem, e: React.MouseEvent) => void;
  initialMode?: "mosaic" | "list";
  className?: string;
}

export function QcmBank({
  items,
  onSelect,
  onExamMode,
  onExportPdf,
  onDelete,
  initialMode = "mosaic",
  className,
}: QcmBankProps) {
  const [viewMode, setViewMode] = useState<"mosaic" | "list">(initialMode);

  if (!items || items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border/80 p-10 text-center space-y-3 bg-card/40">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <BookOpen className="h-6 w-6" />
        </div>
        <p className="text-sm font-semibold text-foreground">
          Aucun QCM disponible dans la banque
        </p>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          Vos questionnaires et sessions générés apparaîtront automatiquement ici.
        </p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      {/* Contrôles d'affichage & Compteur responsive */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="inline-flex items-center rounded-xl border border-border bg-secondary/70 p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setViewMode("mosaic")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
              viewMode === "mosaic"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
            aria-pressed={viewMode === "mosaic"}
          >
            <LayoutGrid className="h-3.5 w-3.5 text-primary" />
            <span>Mosaïque</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
              viewMode === "list"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
            aria-pressed={viewMode === "list"}
          >
            <ListIcon className="h-3.5 w-3.5 text-primary" />
            <span>Alignement</span>
          </button>
        </div>

        <span className="font-mono text-xs text-muted-foreground">
          {items.length} questionnaire{items.length > 1 ? "s" : ""}
        </span>
      </div>

      {/* Affichage Mosaïque ou Liste */}
      {viewMode === "mosaic" ? (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const countLabel =
              typeof item.questionCount === "number"
                ? `${item.questionCount} QCM`
                : typeof item.wordCount === "number"
                ? `${item.wordCount} mots`
                : null;

            return (
              <article
                key={item.id}
                onClick={() => onSelect?.(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect?.(item);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Ouvrir ${item.title}`}
                className="group flex flex-col justify-between rounded-xl border border-border bg-card p-4 hover:border-primary/50 hover:shadow-md transition-all cursor-pointer shadow-2xs focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {item.subject && <Badge variant="default">{item.subject}</Badge>}
                      {countLabel && (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {countLabel}
                        </span>
                      )}
                      {item.professorStyleTag && (
                        <Badge variant="secondary" className="text-[10px] font-mono text-primary">
                          {item.professorStyleTag}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {onExportPdf && (
                        <button
                          type="button"
                          onClick={(e) => onExportPdf(item, e)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/80 bg-background/90 text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                          title="Exporter PDF"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                      )}
                      {onExamMode && (
                        <button
                          type="button"
                          onClick={(e) => onExamMode(item, e)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/35 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground transition-colors"
                          title="Mode examen"
                        >
                          <Timer className="h-3 w-3" />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          onClick={(e) => onDelete(item, e)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/70 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                          title="Supprimer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="font-bold text-[15px] text-foreground group-hover:text-primary transition-colors line-clamp-2">
                    {item.title}
                  </h3>

                  {item.contentPreview && (
                    <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed">
                      {item.contentPreview}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-mono text-[11px]">
                    {item.createdAt ? new Date(item.createdAt).toLocaleDateString("fr-FR") : ""}
                  </span>
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-secondary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Play className="h-3 w-3 fill-current" />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <ul className="rounded-xl border border-border/85 bg-card divide-y divide-border/60 overflow-hidden shadow-2xs">
          {items.map((item) => (
            <li
              key={item.id}
              onClick={() => onSelect?.(item)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect?.(item);
                }
              }}
              tabIndex={0}
              role="button"
              aria-label={`Ouvrir ${item.title}`}
              className="group flex flex-col sm:flex-row sm:items-center justify-between p-4 cursor-pointer hover:bg-secondary/40 transition-colors gap-3 focus:outline-none focus:bg-secondary/60"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {item.subject && <Badge variant="default">{item.subject}</Badge>}
                  {item.questionCount !== undefined && (
                    <span className="font-mono text-xs text-muted-foreground">
                      {item.questionCount} questions
                    </span>
                  )}
                  {item.createdAt && (
                    <span className="font-mono text-xs text-muted-foreground">
                      • {new Date(item.createdAt).toLocaleDateString("fr-FR")}
                    </span>
                  )}
                </div>
                <h3 className="font-semibold text-sm sm:text-base text-foreground group-hover:text-primary transition-colors truncate">
                  {item.title}
                </h3>
                {item.contentPreview && (
                  <p className="text-xs text-muted-foreground truncate max-w-xl">
                    {item.contentPreview}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                {onExportPdf && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => onExportPdf(item, e)}
                    className="h-8 text-xs gap-1"
                  >
                    <Download className="h-3.5 w-3.5 text-primary" />
                    <span className="hidden sm:inline">PDF</span>
                  </Button>
                )}
                {onExamMode && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => onExamMode(item, e)}
                    className="h-8 text-xs gap-1 border-primary/40 text-primary hover:bg-primary hover:text-primary-foreground"
                  >
                    <Timer className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Examen</span>
                  </Button>
                )}
                <Button size="sm" onClick={() => onSelect?.(item)} className="h-8 text-xs gap-1">
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>S'entraîner</span>
                </Button>
                {onDelete && (
                  <button
                    type="button"
                    onClick={(e) => onDelete(item, e)}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                    title="Supprimer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

## 9. `src/components/quiz/QcmHeaderSingleLine.tsx`

> **Lignes :** 133 | **Taille :** 4.3 Ko

```tsx
import React from "react";
import { motion } from "framer-motion";
import { BookOpen, Sparkles, PenTool, Play } from "lucide-react";

export type QcmTabId = "mes_qcm" | "generateur_ia" | "constructeur_manuel" | "session_active";

interface QcmHeaderProps {
  activeTab: QcmTabId;
  onSelectTab: (tab: QcmTabId) => void;
  qcmCount: number;
  hasActiveSession?: boolean;
}

export const QcmStudioHeader: React.FC<QcmHeaderProps> = ({
  activeTab,
  onSelectTab,
  qcmCount,
  hasActiveSession = false,
}) => {
  const tabs: Array<{
    id: QcmTabId;
    label: string;
    icon: React.ElementType;
    badge?: number;
    isLive?: boolean;
  }> = [
    {
      id: "mes_qcm",
      label: "Mes QCM",
      icon: BookOpen,
      badge: qcmCount,
    },
    {
      id: "generateur_ia",
      label: "Générateur IA",
      icon: Sparkles,
    },
    {
      id: "constructeur_manuel",
      label: "Manuel", // Nom court et percutant : élimine définitivement le retour à la ligne
      icon: PenTool,
    },
    ...(hasActiveSession
      ? [
          {
            id: "session_active" as QcmTabId,
            label: "Examen",
            icon: Play,
            isLive: true,
          },
        ]
      : []),
  ];

  return (
    <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-border/80">
      {/* BLOC GAUCHE : SOUS-TITRE ET TITRE SUR UNE SEULE LIGNE PROPRE */}
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground truncate">
          <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
          <span className="truncate">
            Studio docimologique • Classique, Censure, Groupage, Jumelage & Association
          </span>
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-foreground whitespace-nowrap">
          Constructeur & Banque de QCM
        </h1>
      </div>

      {/* BLOC DROITE : SÉLECTEUR SEGMENTÉ STRICTEMENT SUR 1 SEULE LIGNE (w-fit + flex-nowrap) */}
      <nav
        aria-label="Navigation du Studio QCM"
        className="inline-flex flex-nowrap items-center gap-1 p-1.5 rounded-2xl bg-muted/80 border border-border/70 w-fit shrink-0 self-start lg:self-center"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors flex items-center gap-2 shrink-0 ${
                isActive
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {/* Pilule blanche animée au thème */}
              {isActive && (
                <motion.div
                  layoutId="qcmHeaderSingleLinePill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-card shadow-sm border border-border/60"
                />
              )}

              <Icon
                className={`w-3.5 h-3.5 relative z-10 shrink-0 ${
                  isActive ? "text-primary" : ""
                }`}
              />

              <span className="relative z-10">{tab.label}</span>

              {/* Compteur élégant en badge pour "Mes QCM" */}
              {typeof tab.badge === "number" && (
                <span
                  className={`relative z-10 px-1.5 py-0.5 rounded-md text-[11px] font-bold leading-none ${
                    isActive
                      ? "bg-primary/15 text-primary"
                      : "bg-background/80 text-muted-foreground"
                  }`}
                >
                  {tab.badge}
                </span>
              )}

              {/* Point lumineux si une session d'examen est en cours */}
              {tab.isLive && (
                <span className="relative z-10 w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
};

export default QcmStudioHeader;
```

## 10. `src/components/quiz/QcmSessionAndHeaderFix.tsx`

> **Lignes :** 740 | **Taille :** 31.8 Ko

```tsx
import React from "react";
import {
  BookOpen,
  Sparkles,
  PenTool,
  Play,
  Flag,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  BookMarked,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { sanitizeQcmOptionText, cleanMedicalCourseTitle } from "@/lib/annalesMimicryEngine";

// ============================================================================
// 1. NORMALISATEUR UNIVERSEL D'UNE QUESTION (ZÉRO CHAMP VIDE POSSIBLE)
// ============================================================================

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const FORMAT_LABELS: Record<string, string> = {
  election: "Élection (QCU • 1 réponse juste)",
  qcu: "Élection (QCU • 1 réponse juste)",
  choix_multiple: "QCM à Choix Multiples (A–E)",
  multiple: "QCM à Choix Multiples (A–E)",
  classic: "QCM à Choix Multiples (A–E)",
  censure: "Censure (« SAUF UNE » • Identifier l'affirmation FAUSSE)",
  groupage: "Groupage Docimologique (Assertions 1 à 5)",
  jumelage: "Jumelage Causal (Assertion I PARCE QUE Assertion II)",
  association: "Association Docimologique (Appariement 1–4 ↔ A–D)",
};

export function normalizeQuestionForDisplay(rawQ: any, index: number, deckTitle?: string) {
  const rawFormat = String(rawQ?.format || rawQ?.type || "choix_multiple").toLowerCase();
  const formatLabel = FORMAT_LABELS[rawFormat] || "QCM Docimologique (A–E)";

  const rawSubject =
    rawQ?.subject ||
    rawQ?.category ||
    rawQ?.matiere ||
    deckTitle ||
    "Médecine";
  const subjectLabel = cleanMedicalCourseTitle(rawSubject);

  const rawQuestionText =
    rawQ?.question ||
    rawQ?.stem ||
    rawQ?.enonce ||
    rawQ?.question_text ||
    rawQ?.title ||
    "";

  const defaultQuestionByFormat = rawFormat.includes("censure")
    ? `CENSURE — Concernant « ${subjectLabel} », indiquez la proposition FAUSSE :`
    : rawFormat.includes("election") || rawFormat.includes("qcu")
    ? `ÉLECTION — Parmi les propositions suivantes concernant « ${subjectLabel} », indiquez l'unique proposition exacte :`
    : rawFormat.includes("groupage")
    ? `GROUPAGE — Concernant « ${subjectLabel} », indiquez la combinaison exacte selon le code docimologique :`
    : rawFormat.includes("jumelage")
    ? `JUMELAGE — Concernant « ${subjectLabel} », évaluez la relation causale entre les assertions :`
    : rawFormat.includes("association")
    ? `ASSOCIATION — Concernant « ${subjectLabel} », associez chaque élément à sa proposition :`
    : `Parmi les propositions suivantes concernant « ${subjectLabel} », indiquez celle(s) qui est (sont) exacte(s) :`;

  let questionStem =
    String(rawQuestionText).trim().length > 3
      ? String(rawQuestionText).trim()
      : defaultQuestionByFormat;

  // Nettoyer les mentions de fichiers bruts du type « 1-Anémies 2026 » dans le stem
  questionStem = questionStem
    .replace(/«\s*\d+[-_\s]*([A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)*)\s*(?:20\d\d)?(?:\.pdf)?\s*»/gi, "« $1 »")
    .replace(/«\s*cette entité\s*»/gi, "cette pathologie");

  const rawOpts = Array.isArray(rawQ?.options)
    ? rawQ.options
    : Array.isArray(rawQ?.propositions)
    ? rawQ.propositions
    : Array.isArray(rawQ?.choices)
    ? rawQ.choices
    : [];

  const options = rawOpts.map((opt: any, optIdx: number) => {
    const letter = LETTERS[optIdx] || String.fromCharCode(65 + optIdx);

    const rawText =
      typeof opt === "string"
        ? opt
        : opt?.text || opt?.proposition || opt?.assertion || opt?.label || opt?.content || "";

    const cleanText = sanitizeQcmOptionText(
      String(rawText).replace(/^[A-F][.)\-\s]+/i, "").trim()
    );

    const isCorrect =
      typeof opt === "object" && typeof opt?.isCorrectSelection === "boolean"
        ? opt.isCorrectSelection
        : typeof opt === "object" && typeof opt?.isCorrect === "boolean"
        ? opt.isCorrect
        : typeof opt === "object" && typeof opt?.correct === "boolean"
        ? opt.correct
        : Array.isArray(rawQ?.correctAnswers)
        ? rawQ.correctAnswers.includes(optIdx) || rawQ.correctAnswers.includes(letter)
        : Array.isArray(rawQ?.correct_answers)
        ? rawQ.correct_answers.includes(optIdx) || rawQ.correct_answers.includes(letter)
        : Array.isArray(rawQ?.correct)
        ? rawQ.correct.includes(optIdx) || rawQ.correct.includes(letter)
        : Array.isArray(rawQ?.reponses_exactes)
        ? rawQ.reponses_exactes.includes(letter) || rawQ.reponses_exactes.includes(optIdx)
        : Array.isArray(rawQ?.answers)
        ? rawQ.answers.includes(optIdx) || rawQ.answers.includes(letter)
        : rawQ?.correctAnswer === optIdx ||
          rawQ?.correctAnswer === letter ||
          rawQ?.correct_answer === optIdx ||
          rawQ?.correct_answer === letter ||
          rawQ?.answer === optIdx ||
          rawQ?.answer === letter ||
          (opt?.truthStatus === "VRAI" && !rawFormat.includes("censure")) ||
          (opt?.truthStatus === "FAUX" && rawFormat.includes("censure"));

    const isCensure = rawFormat.includes("censure");
    const truthStatus: "VRAI" | "FAUX" =
      opt?.truthStatus ||
      (isCensure ? (isCorrect ? "FAUX" : "VRAI") : isCorrect ? "VRAI" : "FAUX");

    const detailedWhy =
      opt?.detailedWhy ||
      opt?.explanation ||
      opt?.justification ||
      (rawQ?.explanations && rawQ.explanations[optIdx]) ||
      (truthStatus === "VRAI"
        ? "Proposition exacte, conforme aux données du cours."
        : "Proposition fausse : comporte une discordance par rapport aux données du cours.");

    return {
      letter,
      text: cleanText || `Proposition ${letter}`,
      isCorrect: Boolean(isCorrect),
      truthStatus,
      detailedWhy,
    };
  });

  return {
    id: rawQ?.id || `q-${index}`,
    rawFormat,
    formatLabel,
    subjectLabel,
    questionStem,
    groupStatements: Array.isArray(rawQ?.groupStatements) ? rawQ.groupStatements : undefined,
    jumelageStatements: rawQ?.jumelageStatements || undefined,
    associationPairs: Array.isArray(rawQ?.associationPairs) ? rawQ.associationPairs : undefined,
    options,
    globalExplanation:
      rawQ?.explanation ||
      rawQ?.globalSynthesis ||
      rawQ?.correction ||
      "Consultez le détail de chaque proposition ci-dessus.",
  };
}

// ============================================================================
// 2. EN-TÊTE MONOLIGNE VERROUILLÉ (IMPOSSIBLE DE PASSER SUR 2 LIGNES)
// ============================================================================

export const LockedSingleLineHeader: React.FC<{
  activeTab: string;
  onSelectTab: (tab: any) => void;
  qcmCount: number;
  hasActiveSession: boolean;
}> = ({ activeTab, onSelectTab, qcmCount, hasActiveSession }) => {
  const navItems = [
    { id: "mes_qcm", label: `Mes QCM (${qcmCount})`, icon: BookOpen },
    { id: "generateur_ia", label: "Générateur IA", icon: Sparkles },
    { id: "constructeur_manuel", label: "Manuel", icon: PenTool },
    ...(hasActiveSession
      ? [{ id: "session_active", label: "Examen", icon: Play, live: true }]
      : []),
  ];

  return (
    <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-5 border-b border-border/80">
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-medium text-muted-foreground truncate">
          Studio docimologique • Classique, Censure, Groupage, Jumelage & Association
        </p>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-foreground whitespace-nowrap">
          Constructeur & Banque de QCM
        </h1>
      </div>

      <div
        style={{ flexWrap: "nowrap", whiteSpace: "nowrap" }}
        className="inline-flex flex-nowrap items-center gap-1 p-1.5 rounded-2xl bg-muted/90 border border-border/80 w-fit shrink-0 self-start xl:self-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              style={{ whiteSpace: "nowrap" }}
              className={`relative px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all flex items-center gap-2 ${
                active
                  ? "bg-card text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-primary" : ""}`} />
              <span>{item.label}</span>
              {item.live && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 3. LECTEUR DE QUESTION HAUTE COUTURE (AVEC BLOCS GROUPAGE, JUMELAGE, ASSOCIATION)
// ============================================================================

export const EliteQuestionSessionPlayer: React.FC<{
  deckTitle: string;
  rawQuestions: any[];
  currentIndex: number;
  onChangeIndex: (idx: number) => void;
  userSelections: Record<string, string[]>;
  onToggleOption: (questionId: string, letter: string, isSingleChoice: boolean) => void;
  validatedMap: Record<string, boolean>;
  onValidateQuestion: (questionId: string) => void;
  flaggedMap: Record<string, boolean>;
  onToggleFlag: (questionId: string) => void;
  showDetailedMap: Record<string, boolean>;
  onToggleDetailed: (questionId: string) => void;
  elapsedTimeFormatted: string;
  onFinishSession: () => void;
}> = ({
  deckTitle,
  rawQuestions,
  currentIndex,
  onChangeIndex,
  userSelections,
  onToggleOption,
  validatedMap,
  onValidateQuestion,
  flaggedMap,
  onToggleFlag,
  showDetailedMap,
  onToggleDetailed,
  elapsedTimeFormatted,
  onFinishSession,
}) => {
  const normalizedList = rawQuestions.map((q, idx) =>
    normalizeQuestionForDisplay(q, idx, deckTitle)
  );
  const currentQ = normalizedList[currentIndex];
  if (!currentQ) return null;

  const isSingleChoice =
    currentQ.rawFormat.includes("election") ||
    currentQ.rawFormat.includes("qcu") ||
    currentQ.rawFormat.includes("censure") ||
    currentQ.rawFormat.includes("groupage") ||
    currentQ.rawFormat.includes("jumelage") ||
    currentQ.rawFormat.includes("association");
  const isCensure = currentQ.rawFormat.includes("censure");
  const pickedLetters = userSelections[currentQ.id] || [];
  const isValidated = Boolean(validatedMap[currentQ.id]);
  const showDetails = Boolean(showDetailedMap[currentQ.id]);
  const isFlagged = Boolean(flaggedMap[currentQ.id]);

  // Calcul en direct des réussites / échecs pour la progression de l'étudiant
  let exactCount = 0;
  let wrongCount = 0;
  let doneCount = 0;

  normalizedList.forEach((q) => {
    const isDone = Boolean(validatedMap[q.id]);
    if (isDone) {
      doneCount++;
      const userPicked = (userSelections[q.id] || [])
        .map((l: string) => String(l).trim().toUpperCase())
        .slice()
        .sort()
        .join(",");
      const expected = q.options
        .filter((o: any) => o.isCorrect)
        .map((o: any) => String(o.letter).trim().toUpperCase())
        .sort()
        .join(",");
      if (expected.length > 0 && userPicked === expected) {
        exactCount++;
      } else {
        wrongCount++;
      }
    }
  });

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* 1. BARRE SUPÉRIEURE DE NAVIGATION RAPIDE (1, 2, 3, 4, 5...) */}
      <Card className="bg-card border-border/80 rounded-2xl shadow-sm">
        <CardContent className="p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {normalizedList.map((q, idx) => {
              const isCurr = idx === currentIndex;
              const isDone = Boolean(validatedMap[q.id]);
              const isFlag = Boolean(flaggedMap[q.id]);

              // Vérification d'exactitude de la réponse pour cette question
              const userPicked = (userSelections[q.id] || [])
                .map((l: string) => String(l).trim().toUpperCase())
                .slice()
                .sort()
                .join(",");
              const expected = q.options
                .filter((o: any) => o.isCorrect)
                .map((o: any) => String(o.letter).trim().toUpperCase())
                .sort()
                .join(",");
              const isExact = expected.length > 0 && userPicked === expected;

              let buttonClasses = "";
              if (isDone) {
                if (isExact) {
                  // Si l'étudiant a trouvé la question -> VERT ÉCLATANT (Réussite)
                  buttonClasses = isCurr
                    ? "bg-emerald-600 text-white border-2 border-emerald-500 shadow-md ring-4 ring-emerald-500/30 scale-110 font-black"
                    : "bg-emerald-500 text-white border border-emerald-600 shadow-sm hover:bg-emerald-600 font-extrabold";
                } else {
                  // Si l'étudiant a faussé / raté la question -> ROUGE FRANC (Erreur)
                  buttonClasses = isCurr
                    ? "bg-rose-600 text-white border-2 border-rose-500 shadow-md ring-4 ring-rose-500/30 scale-110 font-black"
                    : "bg-rose-500 text-white border border-rose-600 shadow-sm hover:bg-rose-600 font-extrabold";
                }
              } else if (isCurr) {
                // Question active en cours de réflexion (Non encore validée -> Bleu/Indigo distinctif, jamais rouge)
                buttonClasses =
                  "bg-indigo-600 text-white border-2 border-indigo-700 shadow-md ring-4 ring-indigo-500/25 scale-110 font-black";
              } else {
                // Non encore répondue -> Gris neutre
                buttonClasses =
                  "bg-muted/70 text-foreground/80 border-border hover:border-primary/50 hover:bg-muted";
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    if (!isValidated && pickedLetters.length > 0) {
                      onValidateQuestion(currentQ.id);
                    }
                    onChangeIndex(idx);
                  }}
                  title={
                    isDone
                      ? isExact
                        ? `Question ${idx + 1} : Trouvée (Exacte) ✓`
                        : `Question ${idx + 1} : Faussée (Erreur) ✗`
                      : `Question ${idx + 1} (En attente)`
                  }
                  className={`w-9 h-9 rounded-xl text-xs transition-all flex items-center justify-center relative border ${buttonClasses}`}
                >
                  <span>{idx + 1}</span>
                  {isDone && (
                    <span
                      className={`w-2 h-2 rounded-full absolute -top-1 -right-1 border border-white shadow-sm ${
                        isExact ? "bg-emerald-300" : "bg-rose-200"
                      }`}
                    />
                  )}
                  {isFlag && (
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-card absolute -top-1 -left-1" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Visualisation en temps réel de la progression de l'étudiant (Vert = Trouvées, Rouge = Faussées) */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-card border border-border shadow-xs text-xs font-mono font-bold">
              <span
                className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5"
                title="Questions trouvées (Exactes)"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span className="font-extrabold">{exactCount}</span>
                <span className="text-[10px] uppercase font-sans font-medium text-muted-foreground hidden sm:inline">trouvée{exactCount > 1 ? "s" : ""}</span>
              </span>
              <span className="text-muted-foreground/30 font-sans">|</span>
              <span
                className="text-rose-600 dark:text-rose-400 flex items-center gap-1.5"
                title="Questions faussées (Erreurs)"
              >
                <XCircle className="w-4 h-4 text-rose-500" />
                <span className="font-extrabold">{wrongCount}</span>
                <span className="text-[10px] uppercase font-sans font-medium text-muted-foreground hidden sm:inline">faussée{wrongCount > 1 ? "s" : ""}</span>
              </span>
              <span className="text-muted-foreground/30 font-sans">|</span>
              <span
                className="text-muted-foreground flex items-center gap-1"
                title="Questions restantes à traiter"
              >
                <span className="text-[10px] uppercase font-sans font-medium">Reste :</span>
                <span className="font-bold text-foreground">
                  {normalizedList.length - doneCount}
                </span>
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted/80 border border-border text-xs font-semibold text-foreground">
              <Clock className="w-3.5 h-3.5 text-primary" />
              <span>{elapsedTimeFormatted}</span>
            </div>

            <button
              type="button"
              onClick={() => onToggleFlag(currentQ.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                isFlagged
                  ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>À revoir</span>
            </button>
          </div>
        </CardContent>
      </Card>

      {/* 2. CARTE PRINCIPALE DE LA QUESTION */}
      <Card className="bg-card border-border/90 rounded-3xl shadow-md overflow-hidden">
        <CardContent className="p-6 sm:p-8 space-y-6">
          {/* En-tête de la question */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border/70">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-primary/12 text-primary border border-primary/25 text-xs font-bold">
                {currentQ.subjectLabel}
              </span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  isCensure
                    ? "bg-destructive/10 text-destructive border-destructive/30"
                    : "bg-muted text-foreground border-border"
                }`}
              >
                {currentQ.formatLabel}
              </span>
            </div>

            <span className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground">
              Question {currentIndex + 1} / {normalizedList.length}
            </span>
          </div>

          {/* ÉNONCÉ DE LA QUESTION */}
          <div className="p-4 sm:p-5 rounded-2xl bg-muted/40 border-l-4 border-primary space-y-4">
            <h2 className="font-serif text-base sm:text-lg font-bold text-foreground leading-relaxed">
              {currentQ.questionStem}
            </h2>

            {/* BLOC SPÉCIFIQUE GROUPAGE (Assertions 1 à 5) */}
            {currentQ.groupStatements && currentQ.groupStatements.length > 0 && (
              <div className="rounded-xl border border-border/90 bg-card p-4 space-y-2.5">
                <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-primary">
                  Assertions soumises au barème de Groupage :
                </div>
                {currentQ.groupStatements.map((stmt: any, sIdx: number) => (
                  <div
                    key={sIdx}
                    className="flex items-start gap-3 text-xs sm:text-sm text-foreground leading-relaxed"
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary font-mono text-xs font-extrabold">
                      {stmt.num || sIdx + 1}
                    </span>
                    <span className="pt-0.5 font-medium">{stmt.text}</span>
                    {isValidated && typeof stmt.isTrue === "boolean" && (
                      <span
                        className={`ml-auto shrink-0 px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                          stmt.isTrue
                            ? "bg-emerald-500/15 text-emerald-700"
                            : "bg-destructive/15 text-destructive"
                        }`}
                      >
                        {stmt.isTrue ? "VRAIE" : "FAUSSE"}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* BLOC SPÉCIFIQUE JUMELAGE (Assertion I PARCE QUE Assertion II) */}
            {currentQ.jumelageStatements && (
              <div className="rounded-xl border border-border/90 bg-card p-4 space-y-3">
                <div className="space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Première Assertion (I)
                  </span>
                  <p className="text-xs sm:text-sm font-semibold text-foreground leading-relaxed">
                    {currentQ.jumelageStatements.statement1}
                  </p>
                </div>
                <div className="flex items-center gap-3 py-1">
                  <div className="h-px flex-1 bg-border" />
                  <span className="px-3 py-1 rounded-full bg-primary/15 text-primary font-mono text-[11px] font-extrabold tracking-widest uppercase">
                    PARCE QUE
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <div className="space-y-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Seconde Assertion (II)
                  </span>
                  <p className="text-xs sm:text-sm font-semibold text-foreground leading-relaxed">
                    {currentQ.jumelageStatements.statement2}
                  </p>
                </div>
              </div>
            )}

            {/* BLOC SPÉCIFIQUE ASSOCIATION (Appariement Liste 1..4 <-> Liste A..D) */}
            {currentQ.associationPairs && currentQ.associationPairs.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border/90 bg-card p-4">
                <div className="space-y-2">
                  <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-primary block">
                    Colonne I (Entités numérotées)
                  </span>
                  {currentQ.associationPairs.map((pair: any, pIdx: number) => (
                    <div
                      key={`l-${pIdx}`}
                      className="flex items-start gap-2.5 rounded-lg bg-muted/40 p-2 text-xs text-foreground"
                    >
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary text-primary-foreground font-mono text-[11px] font-bold">
                        {pair.leftIndex || pIdx + 1}
                      </span>
                      <span className="font-medium leading-snug">{pair.leftText}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-2">
                  <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-primary block">
                    Colonne II (Cibles lettrées)
                  </span>
                  {currentQ.associationPairs.map((pair: any, pIdx: number) => (
                    <div
                      key={`r-${pIdx}`}
                      className="flex items-start gap-2.5 rounded-lg bg-muted/40 p-2 text-xs text-foreground"
                    >
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-border bg-card font-mono text-[11px] font-bold text-primary">
                        {pair.rightLetter || ["A", "B", "C", "D"][pIdx]}
                      </span>
                      <span className="font-medium leading-snug">{pair.rightText}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* LISTE DES PROPOSITIONS AVEC MÉDAILLONS A, B, C, D, E */}
          <div className="space-y-3">
            {currentQ.options.map((opt: any, optIdx: number) => {
              const displayLetter = opt.letter || LETTERS[optIdx] || "A";
              const isSelected = pickedLetters.includes(displayLetter);

              let cardClasses =
                "border-border bg-background/70 hover:bg-muted/30 hover:border-primary/40";
              let badgeClasses =
                "bg-card text-foreground border-2 border-border shadow-sm";

              if (!isValidated && isSelected) {
                cardClasses =
                  "border-primary bg-primary/8 ring-1 ring-primary/30 shadow-sm";
                badgeClasses =
                  "bg-primary text-primary-foreground border-2 border-primary shadow-sm";
              } else if (isValidated) {
                if (opt.isCorrect) {
                  cardClasses =
                    "border-emerald-500/80 bg-emerald-500/10 shadow-sm";
                  badgeClasses =
                    "bg-emerald-600 text-white border-2 border-emerald-600";
                } else if (isSelected && !opt.isCorrect) {
                  cardClasses = "border-destructive/80 bg-destructive/10";
                  badgeClasses =
                    "bg-destructive text-destructive-foreground border-2 border-destructive";
                }
              }

              return (
                <div
                  key={displayLetter}
                  onClick={() => {
                    if (isValidated) return;
                    onToggleOption(currentQ.id, displayLetter, isSingleChoice);
                  }}
                  className={`rounded-2xl border p-4 transition-all duration-150 cursor-pointer ${cardClasses}`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-9 h-9 rounded-xl font-serif font-extrabold text-sm flex items-center justify-center shrink-0 transition-colors select-none ${badgeClasses}`}
                    >
                      {displayLetter}
                    </div>

                    <div className="flex-1 pt-1 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs sm:text-sm font-medium text-foreground leading-relaxed">
                          {opt.text}
                        </p>

                        {isValidated && (
                          <span className="shrink-0">
                            {opt.isCorrect ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                            ) : isSelected ? (
                              <XCircle className="w-5 h-5 text-destructive" />
                            ) : null}
                          </span>
                        )}
                      </div>

                      {isValidated && showDetails && (
                        <div className="mt-2.5 pt-2.5 border-t border-border/70 text-xs space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[10px] uppercase ${
                                opt.truthStatus === "VRAI"
                                  ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                  : "bg-destructive/20 text-destructive"
                              }`}
                            >
                              Proposition {opt.truthStatus} dans le cours
                            </span>
                            {opt.isCorrect && (
                              <span className="text-[11px] font-bold text-emerald-600">
                                ✓ Case à cocher
                              </span>
                            )}
                          </div>
                          <p className="text-muted-foreground leading-relaxed">
                            {opt.detailedWhy}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* PIED DE CARTE */}
          <div className="pt-5 border-t border-border/80 flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={currentIndex === 0}
              onClick={() => onChangeIndex(Math.max(0, currentIndex - 1))}
              className="rounded-xl text-xs font-bold gap-1.5 h-10"
            >
              <ChevronLeft className="w-4 h-4" />
              Précédent
            </Button>

            <div className="flex flex-wrap items-center gap-2.5">
              {!isValidated ? (
                <Button
                  type="button"
                  disabled={pickedLetters.length === 0}
                  onClick={() => onValidateQuestion(currentQ.id)}
                  className="rounded-xl text-xs font-bold px-6 h-10 shadow-sm"
                >
                  Valider ma réponse
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => onToggleDetailed(currentQ.id)}
                  className="rounded-xl text-xs font-bold gap-2 h-10 border border-border"
                >
                  <BookMarked className="w-3.5 h-3.5 text-primary" />
                  <span>
                    {showDetails
                      ? "Masquer les justifications"
                      : "Explication détaillée (Vrai / Faux)"}
                  </span>
                </Button>
              )}

              {currentIndex < normalizedList.length - 1 ? (
                <Button
                  type="button"
                  onClick={() => {
                    if (!isValidated && pickedLetters.length > 0) {
                      onValidateQuestion(currentQ.id);
                    }
                    onChangeIndex(currentIndex + 1);
                  }}
                  className="rounded-xl text-xs font-bold gap-1.5 h-10"
                >
                  <span>Suivant</span>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    if (!isValidated && pickedLetters.length > 0) {
                      onValidateQuestion(currentQ.id);
                    }
                    onFinishSession();
                  }}
                  className="rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-5 h-10 shadow-sm"
                >
                  Terminer la session
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
```

## 11. `src/components/quiz/QcmSessionReviewModal.tsx`

> **Lignes :** 232 | **Taille :** 8.8 Ko

```tsx
// src/components/quiz/QcmSessionReviewModal.tsx
import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, XCircle, Clock, Calendar, Trophy, RotateCcw, Sparkles } from "lucide-react";
import type { QcmSessionRecord } from "@/lib/qcmSessionManager";
import { cn } from "@/lib/utils";

export interface QcmSessionReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: QcmSessionRecord | null;
  onReplay?: (session: QcmSessionRecord) => void;
}

export function QcmSessionReviewModal({
  open,
  onOpenChange,
  session,
  onReplay,
}: QcmSessionReviewModalProps) {
  if (!session) return null;

  const percent =
    session.totalQuestions > 0
      ? Math.round((session.score / session.totalQuestions) * 100)
      : 0;

  const isSuccess = percent >= 70;
  const isAverage = percent >= 50 && percent < 70;

  const formattedDate = new Date(session.startedAt).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const minutes = Math.floor(session.timeElapsed / 60);
  const seconds = session.timeElapsed % 60;
  const durationText = `${minutes} min ${seconds < 10 ? "0" : ""}${seconds} s`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[96vw] sm:max-w-3xl max-h-[92vh] sm:max-h-[85vh] flex flex-col p-0 overflow-hidden rounded-2xl">
        <DialogHeader className="p-4 sm:p-6 border-b border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="outline">{session.subject}</Badge>
              {session.isDiversified && (
                <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px]">
                  <Sparkles className="w-3 h-3 mr-1 inline" />
                  Session unique diversifiée
                </Badge>
              )}
            </div>
            <Badge
              className={cn(
                "font-mono text-sm px-3 py-1",
                isSuccess
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                  : isAverage
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                  : "bg-destructive/15 text-destructive border-destructive/30"
              )}
            >
              <Trophy className="w-3.5 h-3.5 mr-1.5 inline" />
              {session.score} / {session.totalQuestions} ({percent}%)
            </Badge>
          </div>

          <DialogTitle className="text-lg sm:text-xl font-bold text-foreground">
            {session.title}
          </DialogTitle>

          <DialogDescription className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-muted-foreground pt-1">
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {formattedDate}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Durée : {durationText}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
          {session.questions.map((q, qIndex) => {
            const userSelected = session.userAnswers[q.id] || [];
            const correctIds = q.options.filter((o) => o.isCorrect).map((o) => o.id);

            const isExact =
              correctIds.length === userSelected.length &&
              correctIds.every((id) => userSelected.includes(id));

            return (
              <div
                key={q.id}
                className={cn(
                  "p-4 rounded-xl border transition-all",
                  isExact
                    ? "border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/10"
                    : "border-destructive/30 bg-destructive/10 dark:bg-destructive/10"
                )}
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <h4 className="font-semibold text-sm sm:text-base text-foreground leading-relaxed">
                    <span className="text-primary font-bold mr-2">Q{qIndex + 1}.</span>
                    {q.question}
                  </h4>
                  <Badge
                    variant={isExact ? "default" : "destructive"}
                    className="shrink-0 text-[11px] gap-1"
                  >
                    {isExact ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Exact
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        Incorrect
                      </>
                    )}
                  </Badge>
                </div>

                {q.stemBlocks && q.stemBlocks.length > 0 && (
                  <div className="bg-muted/40 p-3 rounded-lg text-xs space-y-1 mb-3.5 font-mono">
                    {q.stemBlocks.map((block, bIdx) => (
                      <div key={bIdx} className="text-muted-foreground">
                        {block}
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2 mb-3">
                  {q.options.map((opt) => {
                    const isChosen = userSelected.includes(opt.id);
                    const isCorrect = opt.isCorrect;

                    let rowClass = "border border-border/60 bg-card text-foreground";
                    if (isCorrect && isChosen) {
                      rowClass =
                        "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 font-medium";
                    } else if (isCorrect && !isChosen) {
                      rowClass =
                        "border-emerald-500/50 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300 border-dashed";
                    } else if (!isCorrect && isChosen) {
                      rowClass =
                        "border-destructive bg-destructive/10 text-destructive font-medium";
                    }

                    return (
                      <div
                        key={opt.id}
                        className={cn(
                          "flex flex-wrap sm:flex-nowrap items-start gap-2.5 p-2.5 rounded-lg text-xs sm:text-sm",
                          rowClass
                        )}
                      >
                        <span className="font-mono font-bold w-5 shrink-0 text-center">
                          {opt.label}.
                        </span>
                        <span className="flex-1 leading-snug">{opt.text}</span>
                        <div className="shrink-0 flex items-center gap-1.5 text-[10px] ml-auto sm:ml-0">
                          {isChosen && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              Votre choix
                            </Badge>
                          )}
                          {isCorrect && (
                            <Badge className="bg-emerald-600 text-white text-[10px] px-1.5 py-0">
                              Bonne réponse
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {q.explanation && (
                  <div className="p-3 bg-muted/50 rounded-lg text-xs text-muted-foreground leading-relaxed border-l-2 border-primary/50">
                    <span className="font-bold text-foreground block mb-1">
                      💡 Explication médicale :
                    </span>
                    {q.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-3 sm:p-4 border-t border-border bg-card flex flex-wrap items-center justify-between gap-2.5">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Fermer
          </Button>

          {onReplay && (
            <Button
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onReplay(session);
              }}
              className="gap-2 font-bold"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Rejouer (Session diversifiée)</span>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default QcmSessionReviewModal;
```

## 12. `src/pages/QcmMasterStudio.tsx`

> **Lignes :** 2015 | **Taille :** 85.9 Ko

```tsx
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  BookOpen,
  PenTool,
  Upload,
  FileText,
  GraduationCap,
  CheckCircle2,
  ShieldAlert,
  Layers,
  GitCompare,
  Link2,
  CheckSquare,
  CircleDot,
  LayoutGrid,
  List,
  MoreHorizontal,
  Search,
  Trash2,
  Download,
  Play,
  Plus,
  Save,
  ChevronLeft,
  ChevronRight,
  Flag,
  Trophy,
  RotateCcw,
  BookMarked,
  Loader2,
  Check,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useFileReader } from "@/hooks/useFileReader";
import { useToast } from "@/hooks/use-toast";
import { callGeminiAcademicEngine } from "@/lib/syncEngine";
import {
  DawiaEngine,
  DAWIA_ENGINES,
  callDawiaEngine,
} from "@/lib/dawiaQcmEngine";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  analyzeUploadedAnnalesDna,
  buildAnnalesMimicryPrompt,
  buildUniversalDocimologicalBatchPrompt,
  buildFormatQuotaSchedule,
  getCourseGenerationMemory,
  recordCourseGenerationMemory,
  sanitizeAndValidateQuestions,
  cleanMedicalCourseTitle,
  DocimologicalFormat,
  AnnaleDnaProfile,
  NormalizedQcmQuestion,
} from "@/lib/annalesMimicryEngine";
import { getSavedCourses } from "./Library";
import { untypedTable } from "@/lib/untypedDb";
import { cn } from "@/lib/utils";
import {
  LockedSingleLineHeader,
  EliteQuestionSessionPlayer,
  normalizeQuestionForDisplay,
} from "@/components/quiz/QcmSessionAndHeaderFix";
import { useNavigate } from "react-router-dom";
import {
  CollisionFreeQcmHeader,
  DualMassUploadMimicryStudio,
  UploadedFileTag,
} from "@/components/quiz/MimicryMassUploadPoles";
import {
  repairAndParseQuizJson,
  STRICT_JSON_PROMPT_GUARD,
} from "@/lib/jsonRepair";
import { exportQuizToPDF } from "@/utils/pdfExport";
import type { QuizData } from "@/utils/QuizPDF";

// ============================================================================
// TYPES DES SÉRIES DE QCM & NAVIGATION
// ============================================================================

export type MainStudioTab =
  | "mes_qcm"
  | "generateur_ia"
  | "constructeur_manuel"
  | "session_active";

export type GeneratorSourceType =
  | "cours_pre_uploade"
  | "importer_fichier"
  | "avec_du_texte"
  | "mimetisme_annales";

export interface QcmQuizDeck {
  id: string;
  title: string;
  subject: string;
  sourceMode: string;
  questions: NormalizedQcmQuestion[];
  createdAt: string;
  lastScore?: { correct: number; total: number };
}

const STORAGE_KEY = "hippocampus_saved_quizzes_v1";

const FORMAT_METADATA: Array<{
  id: DocimologicalFormat;
  label: string;
  shortDesc: string;
  icon: React.ElementType;
}> = [
  { id: "election", label: "Élection (QCU)", shortDesc: "1 seule proposition vraie", icon: CircleDot },
  { id: "choix_multiple", label: "Choix Multiple", shortDesc: "1 à 5 propositions vraies", icon: CheckSquare },
  { id: "censure", label: "Censure", shortDesc: "Cocher la proposition FAUSSE", icon: ShieldAlert },
  { id: "groupage", label: "Groupage", shortDesc: "Compléments 1, 2, 3, 4 → A-E", icon: Layers },
  { id: "jumelage", label: "Jumelage", shortDesc: "Cause à effet (PARCE QUE)", icon: GitCompare },
  { id: "association", label: "Association", shortDesc: "Appariement Liste 1 ↔ Liste 2", icon: Link2 },
];

// ============================================================================
// MENU 3 POINTS (•••) SANS FLOUTAGE D'ÉCRAN (POUR MOSAÏQUE & ALIGNEMENT)
// ============================================================================

const DeckThreeDotsMenu: React.FC<{
  onStartExam: () => void;
  onEditInScrollBuilder: () => void;
  onDownloadPdf: () => void;
  onDelete: () => void;
}> = ({ onStartExam, onEditInScrollBuilder, onDownloadPdf, onDelete }) => (
  // modal={false} garantit l'absence totale de floutage ou d'assombrissement de l'écran
  <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild>
      <Button
        variant="ghost"
        size="icon"
        onClick={(e) => e.stopPropagation()}
        className="h-8 w-8 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted/80 shrink-0"
        title="Options du questionnaire"
      >
        <MoreHorizontal className="w-4 h-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent
      align="end"
      sideOffset={6}
      onClick={(e) => e.stopPropagation()}
      className="w-56 rounded-2xl bg-popover text-popover-foreground border border-border shadow-xl p-1.5 z-[100]"
    >
      <DropdownMenuItem
        onClick={onStartExam}
        className="rounded-xl text-xs font-bold cursor-pointer flex items-center gap-2.5 py-2.5 text-primary focus:text-primary"
      >
        <Play className="w-3.5 h-3.5 fill-current" />
        Lancer le Mode Examen
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onEditInScrollBuilder}
        className="rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-2.5 py-2.5"
      >
        <PenTool className="w-3.5 h-3.5" />
        Éditer les QCM (Défilement)
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={onDownloadPdf}
        className="rounded-xl text-xs font-medium cursor-pointer flex items-center gap-2.5 py-2.5"
      >
        <Download className="w-3.5 h-3.5" />
        Télécharger en PDF
      </DropdownMenuItem>
      <DropdownMenuSeparator className="my-1 bg-border" />
      <DropdownMenuItem
        onClick={onDelete}
        className="rounded-xl text-xs font-semibold cursor-pointer flex items-center gap-2.5 py-2.5 text-destructive focus:text-destructive focus:bg-destructive/10"
      >
        <Trash2 className="w-3.5 h-3.5" />
        Supprimer ce questionnaire
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

// ============================================================================
// COMPOSANT PRINCIPAL : STUDIO & BANQUE DE QCM
// ============================================================================

export default function QcmMasterStudio() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const courseFileInputRef = useRef<HTMLInputElement>(null);
  const annalesFileInputRef = useRef<HTMLInputElement>(null);
  const { readFile, isReading } = useFileReader();

  // Navigation principale (Multi-Moteurs IA supprimé !)
  const [activeTab, setActiveTab] = useState<MainStudioTab>("generateur_ia");
  const [selectedDawiaEngine, setSelectedDawiaEngine] = useState<DawiaEngine>(() => {
    try {
      return (localStorage.getItem("dawjang_selected_qcm_engine") as DawiaEngine) || "dawia1";
    } catch {
      return "dawia1";
    }
  });

  const handleSelectDawiaEngine = (engine: DawiaEngine) => {
    setSelectedDawiaEngine(engine);
    try {
      localStorage.setItem("dawjang_selected_qcm_engine", engine);
    } catch {
      // ignore
    }
  };

  // ==========================================================================
  // 1. ÉTATS DE LA BANQUE "MES QCM" & SUPPRESSION DE MASSE (BULK DELETE)
  // ==========================================================================
  const [decks, setDecks] = useState<QcmQuizDeck[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("hippocampus_quiz_decks");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error("Erreur lecture decks sauvegardés:", e);
    }
    return [];
  });
  const [bankViewMode, setBankViewMode] = useState<"mosaic" | "alignment">("mosaic");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDeckIds, setSelectedDeckIds] = useState<string[]>([]);

  // Synchronisation du localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(decks));
    } catch (e) {
      console.error("Erreur sauvegarde decks:", e);
    }
  }, [decks]);

  // ==========================================================================
  // 2. ÉTATS DU "GÉNÉRATEUR IA" & DU MODE "MIMÉTISME D'ANNALES"
  // ==========================================================================
  const [sourceType, setSourceType] = useState<GeneratorSourceType>("cours_pre_uploade");
  const [librarySummaries, setLibrarySummaries] = useState<Array<{ id: string; title: string; content: string }>>([]);
  const [selectedLibraryId, setSelectedLibraryId] = useState<string>("");
  const [coursePoleAText, setCoursePoleAText] = useState<string>("");
  const [coursePoleATitle, setCoursePoleATitle] = useState<string>("");
  const [poleACourses, setPoleACourses] = useState<UploadedFileTag[]>([]);
  const [poleBAnnales, setPoleBAnnales] = useState<UploadedFileTag[]>([]);
  const [isReadingFiles, setIsReadingFiles] = useState<boolean>(false);

  // Spécifique Pôle B : Mimétisme d'Annales
  const [annalesPoleBText, setAnnalesPoleBText] = useState<string>("");
  const [annalesFilenames, setAnnalesFilenames] = useState<string[]>([]);
  const [annalesDna, setAnnalesDna] = useState<AnnaleDnaProfile | null>(null);

  // Optionnalité du Type de QCM en mode Mimétisme
  const [enableCustomTypesInMimicry, setEnableCustomTypesInMimicry] = useState<boolean>(false);
  const [selectedFormats, setSelectedFormats] = useState<DocimologicalFormat[]>([
    "election",
    "choix_multiple",
    "censure",
  ]);
  const [standardDifficulty, setStandardDifficulty] = useState<string>("Intermédiaire");
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  // ==========================================================================
  // 3. ÉTATS DE LA "SESSION ACTIVE" (NAVIGATION 1..N, EXPLICATIONS DÉTAILLÉES, SCORE FINAL)
  // ==========================================================================
  const [activeDeck, setActiveDeck] = useState<QcmQuizDeck | null>(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState<number>(0);
  const [userSelections, setUserSelections] = useState<Record<string, string[]>>({});
  const [validatedQuestions, setValidatedQuestions] = useState<Record<string, boolean>>({});
  const [expandedExplanations, setExpandedExplanations] = useState<Record<string, boolean>>({});
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>({});
  const [isSessionFinished, setIsSessionFinished] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // ==========================================================================
  // 4. ÉTATS DU "CONSTRUCTEUR MANUEL" EN DÉFILEMENT CONTINU (SCROLLABLE BATCH EDITOR)
  // ==========================================================================
  const [editableDeckTitle, setEditableDeckTitle] = useState<string>("Nouveau Questionnaire Docimologique");
  const [editableDeckId, setEditableDeckId] = useState<string | null>(null);
  const [editableQuestions, setEditableQuestions] = useState<NormalizedQcmQuestion[]>([
    {
      id: crypto.randomUUID(),
      format: "censure",
      subject: "Hématologie",
      difficulty: "Avancé (Concours Faculté)",
      stem: "CENSURE — Parmi les propositions suivantes concernant l'anémie par carence en fer, indiquez celle qui est FAUSSE :",
      options: [
        {
          letter: "A",
          text: "C'est une anémie microcytaire hypochrome d'origine centrale qualitative",
          isCorrectSelection: false,
          truthStatus: "VRAI",
          detailedWhy: "Exact : le déficit en fer entraîne un défaut d'hémoglobinisation des érythroblastes (VGM < 80 fl, TCMH < 27 pg).",
        },
        {
          letter: "B",
          text: "La ferritinémie sérique est abaissée dès le stade initial de déplétion des réserves",
          isCorrectSelection: false,
          truthStatus: "VRAI",
          detailedWhy: "Exact : la ferritine reflète directement les réserves martiales.",
        },
        {
          letter: "C",
          text: "Le récepteur soluble de la transferrine (sTfR) est diminué",
          isCorrectSelection: true,
          truthStatus: "FAUX",
          detailedWhy: "FAUX (Proposition à censurer) : dans la carence en fer, le sTfR est AUGMENTÉ (et l'index sTfR/ferritine est très augmenté).",
        },
        {
          letter: "D",
          text: "La teneur en hémoglobine des réticulocytes (RET-He) est inférieure à 28 pg",
          isCorrectSelection: false,
          truthStatus: "VRAI",
          detailedWhy: "Exact : un RET-He < 28 pg signe l'indisponibilité actuelle du fer pour l'érythropoïèse.",
        },
        {
          letter: "E",
          text: "Le traitement curatif repose sur les sels ferreux à raison de 100 à 200 mg/j chez l'adulte pendant 2 à 3 mois",
          isCorrectSelection: false,
          truthStatus: "VRAI",
          detailedWhy: "Exact : suivi d'une demi-dose pour recharger les réserves et du traitement de la cause.",
        },
      ],
      globalSynthesis:
        "Dans la carence martiale pure, la ferritine est basse et le sTfR est augmenté.",
    },
  ]);

  // Chargement synchronisé de TOUS les cours de la Bibliothèque (Library.tsx + Supabase courses + Résumés)
  useEffect(() => {
    const syncAllLibrarySources = async () => {
      const mergedMap = new Map<string, { id: string; title: string; subject?: string; content: string }>();

      // 1. Cours enregistrés dans la Bibliothèque (Library.tsx - localStorage & cours initiaux)
      try {
        const localCourses = getSavedCourses();
        for (const c of localCourses) {
          if (c && c.title && c.content) {
            mergedMap.set(c.id, {
              id: c.id,
              title: c.subject ? `${c.title} (${c.subject})` : c.title,
              subject: c.subject,
              content: c.content,
            });
          }
        }
      } catch {
        // ignore
      }

      // 2. Résumés locaux sauvegardés
      try {
        const rawLocalSummaries = localStorage.getItem("hippocampus_saved_summaries_v2");
        if (rawLocalSummaries) {
          const parsedSum = JSON.parse(rawLocalSummaries);
          if (Array.isArray(parsedSum)) {
            for (const s of parsedSum) {
              if (s && s.title && s.content && !mergedMap.has(s.id)) {
                mergedMap.set(s.id, {
                  id: String(s.id),
                  title: s.subject ? `${s.title} (${s.subject})` : String(s.title),
                  subject: s.subject,
                  content: String(s.content),
                });
              }
            }
          }
        }
      } catch {
        // ignore
      }

      // 3. Table Supabase "courses"
      try {
        const { data: sbCourses } = await untypedTable("courses")
          .select("id, title, subject, content")
          .order("created_at", { ascending: false })
          .limit(100);
        if (Array.isArray(sbCourses)) {
          for (const row of sbCourses) {
            if (row && row.title && row.content) {
              const duplicateByTitle = Array.from(mergedMap.values()).some(
                (existing) =>
                  String(existing?.title || "")
                    .toLowerCase()
                    .startsWith(String(row.title).trim().toLowerCase())
              );
              if (!duplicateByTitle) {
                mergedMap.set(String(row.id), {
                  id: String(row.id),
                  title: row.subject ? `${row.title} (${row.subject})` : String(row.title),
                  subject: row.subject,
                  content: String(row.content),
                });
              }
            }
          }
        }
      } catch {
        // Mode hors-ligne ou table vide
      }

      // 4. Table Supabase "summaries"
      try {
        const { data: sbSummaries } = await supabase
          .from("summaries")
          .select("id, title, content")
          .order("created_at", { ascending: false })
          .limit(50);
        if (Array.isArray(sbSummaries)) {
          for (const row of sbSummaries) {
            if (row && row.title && row.content) {
              const duplicateByTitle = Array.from(mergedMap.values()).some(
                (existing) =>
                  String(existing?.title || "")
                    .toLowerCase()
                    .startsWith(String(row.title).trim().toLowerCase())
              );
              if (!duplicateByTitle) {
                mergedMap.set(String(row.id), {
                  id: String(row.id),
                  title: String(row.title),
                  content: String(row.content),
                });
              }
            }
          }
        }
      } catch {
        // ignore
      }

      const finalItems = Array.from(mergedMap.values());
      if (finalItems.length > 0) {
        setLibrarySummaries(finalItems);

        // Vérifier s'il y a un raccourci actif depuis Library.tsx
        let targetItem = finalItems[0];
        try {
          const shortcutRaw = localStorage.getItem("hippocampus_active_course_shortcut");
          if (shortcutRaw) {
            const shortcut = JSON.parse(shortcutRaw);
            const foundByShortcut = finalItems.find(
              (item) =>
                item.id === shortcut.id ||
                String(item?.title || "")
                  .toLowerCase()
                  .includes(String(shortcut.title || "").toLowerCase())
            );
            if (foundByShortcut) {
              targetItem = foundByShortcut;
              setSourceType("cours_pre_uploade");
            }
            localStorage.removeItem("hippocampus_active_course_shortcut");
          }
        } catch {
          // ignore
        }

        setSelectedLibraryId((prev) => {
          const existing = finalItems.find((item) => item.id === prev);
          const chosen = existing || targetItem;
          setCoursePoleATitle(chosen.title.replace(/\s*\([^)]*\)\s*$/, ""));
          setCoursePoleAText(chosen.content);
          return chosen.id;
        });
      }
    };

    syncAllLibrarySources();
    window.addEventListener("focus", syncAllLibrarySources);
    window.addEventListener("storage", syncAllLibrarySources);
    return () => {
      window.removeEventListener("focus", syncAllLibrarySources);
      window.removeEventListener("storage", syncAllLibrarySources);
    };
  }, []);

  // Chronomètre de la session active
  useEffect(() => {
    if (activeTab !== "session_active" || isSessionFinished) return;
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [activeTab, isSessionFinished]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  // ==========================================================================
  // GESTION DE LA SUPPRESSION DE MASSE DANS "MES QCM"
  // ==========================================================================
  const toggleSelectDeck = (id: string) => {
    setSelectedDeckIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllDecks = () => {
    if (selectedDeckIds.length === filteredDecks.length) {
      setSelectedDeckIds([]);
    } else {
      setSelectedDeckIds(filteredDecks.map((d) => d.id));
    }
  };

  const handleBulkDeleteDecks = () => {
    if (selectedDeckIds.length === 0) return;
    const count = selectedDeckIds.length;
    setDecks((prev) => prev.filter((d) => !selectedDeckIds.includes(d.id)));
    setSelectedDeckIds([]);
    toast({
      title: `${count} questionnaire(s) supprimé(s)`,
      description: "La suppression de masse a été effectuée avec succès.",
    });
  };

  // ==========================================================================
  // UPLOAD PÔLE A (COURS) & PÔLE B (ANNALES D'EXAMENS)
  // ==========================================================================
  const handleAddPoleAFiles = async (files: FileList) => {
    setIsReadingFiles(true);
    const newTags: UploadedFileTag[] = [];
    for (const file of Array.from(files)) {
      const res = await readFile(file);
      const text = typeof res === "string" ? res : res?.content || "";
      if (text) {
        const words = text.trim().split(/\s+/).filter(Boolean).length;
        newTags.push({
          id: crypto.randomUUID(),
          name: file.name,
          wordCount: words,
          extractedText: text,
        });
      }
    }
    setPoleACourses((prev) => [...prev, ...newTags]);
    setIsReadingFiles(false);
    toast({
      title: `${newTags.length} cours chargé(s) dans le Pôle A ✨`,
      description: "Supports de cours prêts pour la transformation en QCM.",
    });
  };

  const handleRemovePoleAFile = (id: string) => {
    setPoleACourses((prev) => prev.filter((c) => c.id !== id));
  };

  const handleAddPoleBFiles = async (files: FileList) => {
    setIsReadingFiles(true);
    const newTags: UploadedFileTag[] = [];
    for (const file of Array.from(files)) {
      const res = await readFile(file);
      const text = typeof res === "string" ? res : res?.content || "";
      if (text) {
        const words = text.trim().split(/\s+/).filter(Boolean).length;
        newTags.push({
          id: crypto.randomUUID(),
          name: file.name,
          wordCount: words,
          extractedText: text,
        });
      }
    }
    setPoleBAnnales((prev) => {
      const updated = [...prev, ...newTags];
      const combinedAnnales = updated
        .map((a) => `--- EXAMEN : ${a.name} ---\n${a.extractedText}`)
        .join("\n\n");
      if (combinedAnnales.trim()) {
        const dna = analyzeUploadedAnnalesDna(combinedAnnales);
        setAnnalesDna(dna);
        setSelectedFormats(dna.detectedFormats);
      }
      return updated;
    });
    setIsReadingFiles(false);
    toast({
      title: `${newTags.length} annale(s) chargée(s) dans le Pôle B ✨`,
      description: "ADN Docimologique actualisé.",
    });
  };

  const handleRemovePoleBFile = (id: string) => {
    setPoleBAnnales((prev) => {
      const updated = prev.filter((a) => a.id !== id);
      const combinedAnnales = updated
        .map((a) => `--- EXAMEN : ${a.name} ---\n${a.extractedText}`)
        .join("\n\n");
      if (combinedAnnales.trim()) {
        const dna = analyzeUploadedAnnalesDna(combinedAnnales);
        setAnnalesDna(dna);
        setSelectedFormats(dna.detectedFormats);
      } else {
        setAnnalesDna(null);
      }
      return updated;
    });
  };

  const handleUploadCoursePoleA = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readFile(file);
    const text = typeof res === "string" ? res : res?.content || "";
    if (text) {
      setCoursePoleAText(text);
      setCoursePoleATitle(file.name.replace(/\.[^/.]+$/, ""));
      toast({
        title: "Cours (Pôle A) chargé",
        description: `${file.name} est prêt à être transformé en QCM.`,
      });
    }
  };

  const handleUploadAnnalesPoleB = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    let combinedAnnales = annalesPoleBText;
    const newNames: string[] = [];

    for (const file of files) {
      const res = await readFile(file);
      const extracted = typeof res === "string" ? res : res?.content || "";
      if (extracted) {
        combinedAnnales += `\n\n--- EXAMEN : ${file.name} ---\n${extracted}`;
        newNames.push(file.name);
      }
    }

    setAnnalesPoleBText(combinedAnnales);
    setAnnalesFilenames((prev) => [...prev, ...newNames]);

    // Analyse immédiate de l'ADN Docimologique des annales chargées
    const dnaProfile = analyzeUploadedAnnalesDna(combinedAnnales);
    setAnnalesDna(dnaProfile);
    setSelectedFormats(dnaProfile.detectedFormats);

    toast({
      title: "ADN Docimologique des Annales extrait ✨",
      description: dnaProfile.summaryReport,
    });
  };

  // Sélection des formats (permet 1 seul mode, 2 modes ou plusieurs)
  const handleToggleFormat = (fmt: DocimologicalFormat) => {
    setSelectedFormats((prev) =>
      prev.includes(fmt)
        ? prev.length > 1
          ? prev.filter((f) => f !== fmt)
          : prev
        : [...prev, fmt]
    );
  };

  // ==========================================================================
  // GÉNÉRATION IA PAR LOTS CALIBRÉS (GARANTIE DU NOMBRE EXACT N & DE TOUS LES TYPES CHOISIS + MIMÉTISME D'ANNALES UNIVERSEL & ANTI-RÉPÉTITION)
  // ==========================================================================
  const handleGenerateAiQcm = async () => {
    const combinedCourseText =
      sourceType === "mimetisme_annales" && poleACourses.length > 0
        ? poleACourses.map((c) => `--- COURS : ${c.name} ---\n${c.extractedText}`).join("\n\n")
        : coursePoleAText;

    const combinedAnnalesText =
      sourceType === "mimetisme_annales" && poleBAnnales.length > 0
        ? poleBAnnales.map((a) => `--- EXAMEN : ${a.name} ---\n${a.extractedText}`).join("\n\n")
        : annalesPoleBText;

    const activeCourseTitle =
      sourceType === "mimetisme_annales" && poleACourses.length > 0
        ? poleACourses.map((c) => c.name.replace(/\.[^/.]+$/, "")).join(" + ")
        : coursePoleATitle || "Session Docimologique";

    if (!combinedCourseText.trim()) {
      toast({
        title: "Cours (Pôle A) requis",
        description: "Veuillez sélectionner ou uploader les cours (Pôle A) à transformer en QCM.",
        variant: "destructive",
      });
      return;
    }

    if (sourceType === "mimetisme_annales" && !combinedAnnalesText.trim()) {
      toast({
        title: "Annales (Pôle B) requises",
        description: "Veuillez uploader au moins un sujet d'examen (Pôle B) pour activer le mimétisme.",
        variant: "destructive",
      });
      return;
    }

    setIsGenerating(true);
    try {
      const isMimicry = sourceType === "mimetisme_annales" && annalesDna;
      const desiredCount = Math.max(1, Math.min(60, Number(questionCount) || 10));

      // Formats sélectionnés par l'utilisateur (ou détectés dans l'annale)
      const formatsToGenerate: DocimologicalFormat[] =
        isMimicry && !enableCustomTypesInMimicry && annalesDna.detectedFormats.length > 0
          ? annalesDna.detectedFormats
          : selectedFormats.length > 0
          ? selectedFormats
          : ["election", "choix_multiple", "censure"];

      const targetDifficulty = isMimicry
        ? annalesDna.inferredDifficulty
        : standardDifficulty;

      // Récupération de la mémoire anti-répétition pour ce cours (numéro de session + énoncés déjà générés)
      const generationMemory = getCourseGenerationMemory(activeCourseTitle);
      const currentSessionNumber = generationMemory.sessionCount;

      // Planning strict des formats question par question pour garantir la présence de TOUS les types choisis
      const fullFormatSchedule = buildFormatQuotaSchedule(
        formatsToGenerate,
        desiredCount,
        currentSessionNumber
      );

      const BATCH_SIZE = 5;
      const totalBatches = Math.ceil(desiredCount / BATCH_SIZE);
      const collectedRawQuestions: any[] = [];
      const accumulatedStems = [...generationMemory.pastStems];

      const systemInstruction = `Tu es un Professeur Agrégé et Président de Jury Docimologique en Faculté de Médecine.
Tu produis des évaluations d'examen de style Annales Officielles d'une rigueur scientifique, syntaxique et docimologique absolue.
Tu réponds EXCLUSIVEMENT par un tableau JSON valide contenant le nombre exact de questions demandées.`;

      for (let b = 0; b < totalBatches; b++) {
        const batchStart = b * BATCH_SIZE;
        const batchEnd = Math.min(desiredCount, batchStart + BATCH_SIZE);
        const batchFormats = fullFormatSchedule.slice(batchStart, batchEnd);
        if (batchFormats.length === 0) break;

        // Rotation du segment de cours pour couvrir l'ensemble de la leçon et éviter toute monotonie
        const textLen = combinedCourseText.length;
        const sliceSpan = Math.min(textLen, 16000);
        const offset =
          textLen > sliceSpan
            ? ((b * 5500 + currentSessionNumber * 3700) % Math.max(1, textLen - sliceSpan + 1))
            : 0;
        const courseChunk =
          combinedCourseText.slice(offset, offset + sliceSpan) ||
          combinedCourseText.slice(0, 16000);

        const batchPrompt = buildUniversalDocimologicalBatchPrompt({
          courseTitle: activeCourseTitle,
          courseChunk,
          batchFormats,
          batchStartIndex: batchStart,
          difficulty: targetDifficulty,
          annalesPoleB: combinedAnnalesText,
          dna: annalesDna,
          sessionNumber: currentSessionNumber + b,
          pastStems: accumulatedStems,
        });

        try {
          const responseText = await callDawiaEngine(
            selectedDawiaEngine,
            systemInstruction,
            batchPrompt,
            0.38
          );

          if (responseText) {
            const parsed = repairAndParseQuizJson(responseText);
            const batchArr = Array.isArray(parsed)
              ? parsed
              : parsed?.questions || parsed?.qcm || [parsed];
            if (Array.isArray(batchArr)) {
              for (const qItem of batchArr) {
                if (qItem && (qItem.stem || qItem.question || qItem.enonce)) {
                  collectedRawQuestions.push(qItem);
                  accumulatedStems.unshift(
                    String(qItem.stem || qItem.question || qItem.enonce)
                  );
                }
              }
            }
          }
        } catch {
          // Le validateur et synthétiseur de secours complétera automatiquement le quota exact
        }
      }

      const pureSubject = cleanMedicalCourseTitle(activeCourseTitle);

      // Validation, coercition aux types sélectionnés (Election, Choix Multiple, Censure, Groupage, Jumelage, Association)
      // et complétion garantie jusqu'à desiredCount exactement
      const validatedQuestions = sanitizeAndValidateQuestions(
        collectedRawQuestions,
        pureSubject,
        {
          expectedCount: desiredCount,
          selectedFormats: formatsToGenerate,
          courseText: combinedCourseText,
          difficulty: targetDifficulty,
          sessionNumber: currentSessionNumber,
        }
      );

      if (validatedQuestions.length === 0) {
        throw new Error("Aucune question valide n'a pu être extraite.");
      }

      // Mémorisation anti-répétition pour que la prochaine génération soit 100 % alternative
      recordCourseGenerationMemory(pureSubject, validatedQuestions);

      const newDeck: QcmQuizDeck = {
        id: crypto.randomUUID(),
        title: `QCM — ${pureSubject} (Série #${currentSessionNumber + 1})`,
        subject: pureSubject,
        sourceMode: isMimicry ? "Mimétisme d'Annales" : `Annales IA • Série #${currentSessionNumber + 1}`,
        questions: validatedQuestions,
        createdAt: new Date().toISOString(),
      };

      setDecks((prev) => [newDeck, ...prev]);
      startExamSession(newDeck);

      toast({
        title: `${validatedQuestions.length} QCM générés avec succès (Série #${currentSessionNumber + 1}) ✨`,
        description: `Tous les types sélectionnés (${formatsToGenerate.length}) sont présents • Syntaxe Annales calibrée.`,
      });
    } catch (err: any) {
      toast({
        title: "Erreur de génération",
        description: err?.message || "Vérifiez vos cours ou réessayez.",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  // ==========================================================================
  // FONCTIONS DE LA SESSION ACTIVE & DU CONSTRUCTEUR EN DÉFILEMENT
  // ==========================================================================
  const startExamSession = (deck: QcmQuizDeck) => {
    setActiveDeck(deck);
    setCurrentQuestionIdx(0);
    setUserSelections({});
    setValidatedQuestions({});
    setExpandedExplanations({});
    setFlaggedQuestions({});
    setIsSessionFinished(false);
    setElapsedSeconds(0);
    setActiveTab("session_active");
  };

  const openDeckInScrollableEditor = (deck: QcmQuizDeck) => {
    setEditableDeckId(deck.id);
    setEditableDeckTitle(deck.title);
    setEditableQuestions(JSON.parse(JSON.stringify(deck.questions)));
    setActiveTab("constructeur_manuel");
    toast({
      title: "Mode Édition en Défilement activé",
      description: `Les ${deck.questions.length} QCM sont chargés : faites défiler pour tout modifier.`,
    });
  };

  const handleDownloadDeckPdf = async (deck: QcmQuizDeck) => {
    try {
      const pureSubject = cleanMedicalCourseTitle(deck.subject || deck.title || "Médecine");
      const quizData: QuizData = {
        title: deck.title,
        subject: pureSubject,
        difficultyLabel: deck.questions[0]?.difficulty || "Intermédiaire",
        formatLabel: deck.sourceMode,
        theme: "dawjang",
        fontMode: "serif",
        includeAnswerGrid: true,
        includeAnswerKey: true,
        questions: deck.questions.map((q) => {
          let questionText = q.stem;
          if (q.groupStatements && q.groupStatements.length > 0) {
            questionText +=
              "\n\n" +
              q.groupStatements.map((s) => `${s.num}. ${s.text}`).join("\n");
          } else if (q.jumelageStatements) {
            questionText += `\n\nI. ${q.jumelageStatements.statement1}\nPARCE QUE\nII. ${q.jumelageStatements.statement2}`;
          } else if (q.associationPairs && q.associationPairs.length > 0) {
            questionText +=
              "\n\n" +
              q.associationPairs
                .map((p) => `${p.leftIndex}. ${p.leftText}  <--->  ${p.rightLetter}. ${p.rightText}`)
                .join("\n");
          }

          const correctLetters = q.options
            .filter((o) => o.isCorrectSelection)
            .map((o) => o.letter);

          return {
            question: questionText,
            qcmType: q.format,
            options: q.options.map((o) => ({
              label: o.letter,
              text: o.text,
              isCorrect: o.isCorrectSelection,
            })),
            correct: correctLetters,
            explanation:
              q.globalSynthesis ||
              q.options
                .map((o) => `${o.letter} (${o.truthStatus}) : ${o.detailedWhy}`)
                .join("\n"),
          };
        }),
      };

      await exportQuizToPDF(quizData);
    } catch (err) {
      console.error("[QcmMasterStudio] Erreur export PDF :", err);
      toast({
        title: "Erreur de téléchargement",
        description: "Impossible de compiler le PDF du QCM.",
        variant: "destructive",
      });
    }
  };

  const handleSaveScrollableEditor = () => {
    const newDeck: QcmQuizDeck = {
      id: editableDeckId || crypto.randomUUID(),
      title: editableDeckTitle.trim() || "Questionnaire Édité",
      subject: editableQuestions[0]?.subject || "Médecine",
      sourceMode: "Édité manuellement",
      questions: editableQuestions,
      createdAt: new Date().toISOString(),
    };

    setDecks((prev) => {
      const exists = prev.some((d) => d.id === newDeck.id);
      return exists
        ? prev.map((d) => (d.id === newDeck.id ? newDeck : d))
        : [newDeck, ...prev];
    });

    setActiveTab("mes_qcm");
    toast({
      title: "Questionnaire sauvegardé ✨",
      description: `${editableQuestions.length} QCM mis à jour dans Mes QCM.`,
    });
  };

  const filteredDecks = decks.filter(
    (d) =>
      (d.title || "").toLowerCase().includes((searchQuery || "").toLowerCase()) ||
      (d.subject || "").toLowerCase().includes((searchQuery || "").toLowerCase())
  );

  // Calcul du score final à la fin de la session
  const computeSessionScore = () => {
    if (!activeDeck) return { correct: 0, total: 0, percentage: 0 };
    let correct = 0;
    activeDeck.questions.forEach((rawQ, idx) => {
      const q = normalizeQuestionForDisplay(rawQ, idx, activeDeck.title);
      const userPicked = (userSelections[q.id] || []).sort().join(",");
      const expected = q.options
        .filter((o) => o.isCorrect)
        .map((o) => o.letter)
        .sort()
        .join(",");
      if (userPicked && userPicked === expected) correct += 1;
    });
    const total = activeDeck.questions.length;
    return {
      correct,
      total,
      percentage: total > 0 ? Math.round((correct / total) * 100) : 0,
    };
  };

  const currentQ = activeDeck?.questions[currentQuestionIdx];

  return (
    <div className="container max-w-6xl mx-auto py-6 px-4 sm:px-6 space-y-7">
      {/* =====================================================================
          EN-TÊTE STUDIO ACADÉMIQUE (MONOLIGNE STRICT, SANS AUCUN DÉPASSEMENT)
      ===================================================================== */}
      <CollisionFreeQcmHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        qcmCount={decks.length}
        hasActiveSession={Boolean(activeDeck)}
      />

      <AnimatePresence mode="wait">
        {/* ===================================================================
            VUE 1 : MES QCM (SUPPRESSION DE MASSE + MOSAÏQUE/ALIGNEMENT + MENU •••)
        =================================================================== */}
        {activeTab === "mes_qcm" && (
          <motion.div
            key="tab-mes-qcm"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-5"
          >
            {/* Barre supérieure : Recherche, Sélection de masse, Mosaïque/Alignement */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-[240px]">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher parmi vos QCM..."
                    className="pl-10 rounded-2xl bg-card border-border h-10 text-xs sm:text-sm"
                  />
                </div>

                {filteredDecks.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={toggleSelectAllDecks}
                    className="rounded-xl text-xs h-10 gap-2"
                  >
                    <Checkbox
                      checked={
                        filteredDecks.length > 0 &&
                        selectedDeckIds.length === filteredDecks.length
                      }
                    />
                    <span>Tout sélectionner</span>
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {/* BOUTON DE SUPPRESSION DE MASSE DYNAMIQUE */}
                {selectedDeckIds.length > 0 && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleBulkDeleteDecks}
                    className="rounded-xl h-10 px-4 text-xs font-bold gap-2 shadow-sm"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Supprimer la sélection ({selectedDeckIds.length})</span>
                  </Button>
                )}

                <div className="inline-flex items-center p-1 rounded-xl bg-muted border border-border">
                  <button
                    type="button"
                    onClick={() => setBankViewMode("mosaic")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      bankViewMode === "mosaic"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground"
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" /> Mosaïque
                  </button>
                  <button
                    type="button"
                    onClick={() => setBankViewMode("alignment")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      bankViewMode === "alignment"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground"
                    }`}
                  >
                    <List className="w-3.5 h-3.5" /> Alignement
                  </button>
                </div>

                <Button
                  type="button"
                  onClick={() => setActiveTab("generateur_ia")}
                  className="rounded-xl h-10 px-4 text-xs font-bold gap-2 bg-foreground text-background hover:bg-foreground/90"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Générer par IA
                </Button>
              </div>
            </div>

            {filteredDecks.length === 0 ? (
              <Card className="bg-card border-border/80 rounded-3xl p-14 text-center space-y-4">
                <div className="text-base font-bold text-foreground">
                  Aucun QCM trouvé dans votre banque
                </div>
                <p className="text-xs text-muted-foreground">
                  Utilisez le Générateur IA ou le Mimétisme d’Annales pour construire vos QCM personnalisés.
                </p>
                <Button
                  onClick={() => setActiveTab("generateur_ia")}
                  className="rounded-xl font-bold text-xs gap-2 bg-foreground text-background"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Ouvrir le Générateur IA
                </Button>
              </Card>
            ) : bankViewMode === "mosaic" ? (
              /* VUE MOSAÏQUE AVEC CASE DE SÉLECTION DE MASSE & MENU ••• ÉPURÉ */
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredDecks.map((deck) => {
                  const isSelected = selectedDeckIds.includes(deck.id);
                  return (
                    <Card
                      key={deck.id}
                      onClick={() => startExamSession(deck)}
                      className={`group bg-card rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? "border-primary ring-2 ring-primary/20 bg-primary/5"
                          : "border-border hover:border-primary/50 shadow-sm hover:shadow-md"
                      }`}
                    >
                      <CardContent className="p-5 flex flex-col justify-between h-full space-y-4">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSelectDeck(deck.id);
                              }}
                              className="flex items-center gap-2.5"
                            >
                              <Checkbox checked={isSelected} />
                              <Badge variant="secondary" className="text-[10px] font-bold">
                                {deck.sourceMode}
                              </Badge>
                            </div>

                            {/* REMPLACEMENT DES BOUTONS DISPERSÉS PAR LE MENU ••• */}
                            <DeckThreeDotsMenu
                              onStartExam={() => {
                                navigate(`/exams?deckId=${encodeURIComponent(deck.id)}`);
                              }}
                              onEditInScrollBuilder={() => openDeckInScrollableEditor(deck)}
                              onDownloadPdf={() => handleDownloadDeckPdf(deck)}
                              onDelete={() =>
                                setDecks((prev) => prev.filter((d) => d.id !== deck.id))
                              }
                            />
                          </div>

                          <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors line-clamp-2">
                            {deck.title}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {deck.questions.length} questions docimologiques
                          </p>
                        </div>

                        <div className="pt-3 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>
                            {new Date(deck.createdAt).toLocaleDateString("fr-FR")}
                          </span>
                          <span className="font-bold text-primary group-hover:underline">
                            Lancer la session →
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              /* VUE ALIGNEMENT AVEC SÉLECTION DE MASSE & MENU ••• */
              <div className="bg-card border border-border rounded-2xl divide-y divide-border shadow-sm">
                {filteredDecks.map((deck) => {
                  const isSelected = selectedDeckIds.includes(deck.id);
                  return (
                    <div
                      key={deck.id}
                      onClick={() => startExamSession(deck)}
                      className={`flex items-center justify-between gap-4 px-5 py-3.5 transition-colors cursor-pointer ${
                        isSelected ? "bg-primary/5" : "hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectDeck(deck.id);
                          }}
                        >
                          <Checkbox checked={isSelected} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-foreground truncate">
                            {deck.title}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {deck.questions.length} QCM • {deck.sourceMode}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <Badge variant="outline" className="text-[11px]">
                          {deck.questions.length} QCM
                        </Badge>
                        <DeckThreeDotsMenu
                          onStartExam={() => {
                            navigate(`/exams?deckId=${encodeURIComponent(deck.id)}`);
                          }}
                          onEditInScrollBuilder={() => openDeckInScrollableEditor(deck)}
                          onDownloadPdf={() => handleDownloadDeckPdf(deck)}
                          onDelete={() =>
                            setDecks((prev) => prev.filter((d) => d.id !== deck.id))
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* ===================================================================
            VUE 2 : GÉNÉRATEUR IA (AVEC MIMÉTISME D'ANNALES INTELLIGENT)
        =================================================================== */}
        {activeTab === "generateur_ia" && (
          <motion.div
            key="tab-generateur-ia"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="max-w-5xl mx-auto"
          >
            <Card className="bg-card border-border/80 shadow-sm rounded-3xl overflow-hidden">
              <CardContent className="p-6 sm:p-10 space-y-8">
                {/* En-tête fidèle au design */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-bold tracking-wider uppercase">
                      MOTEUR DAWIA • DOCIMOLOGIE MÉDICALE COMPLÈTE
                    </span>
                    <span className="text-xs font-mono text-muted-foreground">
                      Classique • Censure • Groupage • Jumelage • Association
                    </span>
                  </div>
                  <h2 className="text-2xl font-extrabold text-foreground">
                    Constructeur Intelligent de QCM
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-foreground">
                    Sélectionnez votre source de cours, le type docimologique souhaité et lancez une génération calquée sur les exigences des professeurs.
                  </p>
                </div>

                {/* 1. LES 4 SOURCES DU COURS CONSERVÉES ET SUBLIMÉES */}
                <div className="space-y-3.5">
                  <label className="text-sm font-bold text-foreground block">
                    1. Source du cours à transformer en QCM
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {[
                      {
                        id: "cours_pre_uploade" as GeneratorSourceType,
                        title: "Cours pré-uploadé",
                        desc: "Choisir un cours déjà enregistré dans votre Bibliothèque.",
                        icon: BookOpen,
                      },
                      {
                        id: "importer_fichier" as GeneratorSourceType,
                        title: "Importer un fichier",
                        desc: "Uploader un document de cours depuis votre appareil.",
                        icon: Upload,
                      },
                      {
                        id: "avec_du_texte" as GeneratorSourceType,
                        title: "Avec du texte",
                        desc: "Coller directement un extrait ou un chapitre de leçon.",
                        icon: FileText,
                      },
                      {
                        id: "mimetisme_annales" as GeneratorSourceType,
                        title: "Mimétisme d’Annales",
                        desc: "Cours + Upload d'examens pour cloner le style, le type et le niveau des profs.",
                        icon: GraduationCap,
                        isNew: true,
                      },
                    ].map((src) => {
                      const SIcon = src.icon;
                      const active = sourceType === src.id;
                      return (
                        <div
                          key={src.id}
                          onClick={() => setSourceType(src.id)}
                          className={`p-4 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-4 ${
                            active
                              ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/30"
                              : "border-border bg-background/50 hover:border-primary/40"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <SIcon className="w-4 h-4 text-primary shrink-0" />
                              <span className="text-xs sm:text-sm font-bold text-foreground">
                                {src.title}
                              </span>
                            </div>
                            {src.isNew && (
                              <span className="px-2 py-0.5 rounded-md bg-primary text-primary-foreground text-[9px] font-extrabold uppercase">
                                NOUVEAU
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            {src.desc}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Contenu dynamique selon la source choisie */}
                  <div className="pt-2 space-y-4">
                    {sourceType === "mimetisme_annales" ? (
                      <DualMassUploadMimicryStudio
                        poleACourses={poleACourses}
                        onAddPoleAFiles={handleAddPoleAFiles}
                        onRemovePoleAFile={handleRemovePoleAFile}
                        poleBAnnales={poleBAnnales}
                        onAddPoleBFiles={handleAddPoleBFiles}
                        onRemovePoleBFile={handleRemovePoleBFile}
                        isReadingFiles={isReadingFiles}
                        detectedDnaSummary={annalesDna?.summaryReport}
                        inferredDifficulty={annalesDna?.inferredDifficulty}
                        enableCustomTypes={enableCustomTypesInMimicry}
                        onToggleCustomTypes={setEnableCustomTypesInMimicry}
                      />
                    ) : (
                      <>
                        {sourceType === "cours_pre_uploade" && (
                          <div className="space-y-2 p-4 rounded-2xl bg-background border border-border">
                            <label className="text-xs font-bold text-foreground block">
                              Sélectionner le cours dans votre Bibliothèque ({librarySummaries.length})
                            </label>
                            <select
                              value={selectedLibraryId}
                              onChange={(e) => {
                                const id = e.target.value;
                                setSelectedLibraryId(id);
                                const found = librarySummaries.find((s) => s.id === id);
                                if (found) {
                                  setCoursePoleATitle(found.title);
                                  setCoursePoleAText(found.content);
                                }
                              }}
                              className="w-full h-10 rounded-xl bg-card border border-border px-3 text-xs sm:text-sm font-medium text-foreground"
                            >
                              {librarySummaries.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.title}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {sourceType === "importer_fichier" && (
                          <div
                            onClick={() => courseFileInputRef.current?.click()}
                            className="p-6 rounded-2xl border-2 border-dashed border-border hover:border-primary/50 bg-background text-center cursor-pointer space-y-2"
                          >
                            <input
                              ref={courseFileInputRef}
                              type="file"
                              accept=".pdf,.doc,.docx,.txt"
                              onChange={handleUploadCoursePoleA}
                              className="hidden"
                            />
                            <Upload className="w-6 h-6 text-primary mx-auto" />
                            <div className="text-xs font-bold text-foreground">
                              {coursePoleATitle
                                ? `✓ Cours chargé : ${coursePoleATitle}`
                                : "Cliquez pour uploader votre cours (PDF, DOCX, TXT)"}
                            </div>
                          </div>
                        )}

                        {sourceType === "avec_du_texte" && (
                          <textarea
                            value={coursePoleAText}
                            onChange={(e) => setCoursePoleAText(e.target.value)}
                            rows={4}
                            placeholder="Collez ici le contenu de votre cours..."
                            className="w-full rounded-2xl bg-background border border-border p-4 text-xs sm:text-sm"
                          />
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* 2. SÉLECTION DU TYPE DE QCM (Toujours visible en mode normal, ou si l'option est activée en Mimétisme) */}
                {(sourceType !== "mimetisme_annales" || enableCustomTypesInMimicry) && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-bold text-foreground">
                        2. Type(s) de QCM à produire (vous pouvez en choisir 1 seul, 2 ou plusieurs)
                      </label>
                      <span className="text-xs font-semibold text-primary">
                        {selectedFormats.length} mode(s) sélectionné(s)
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {FORMAT_METADATA.map((fmt) => {
                        const FIcon = fmt.icon;
                        const active = selectedFormats.includes(fmt.id);
                        return (
                          <div
                            key={fmt.id}
                            onClick={() => handleToggleFormat(fmt.id)}
                            className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                              active
                                ? "border-primary bg-primary/10 text-foreground shadow-sm"
                                : "border-border bg-background/50 text-muted-foreground hover:border-primary/40"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FIcon
                                className={`w-4 h-4 shrink-0 ${
                                  active ? "text-primary" : ""
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-foreground truncate">
                                  {fmt.label}
                                </div>
                                <div className="text-[10px] text-muted-foreground truncate">
                                  {fmt.shortDesc}
                                </div>
                              </div>
                            </div>
                            {active && (
                              <Check className="w-4 h-4 text-primary shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SÉLECTION DU MOTEUR DOCIMOLOGIQUE DAWIA (DAWIA 1 vs DAWIA 2) */}
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-bold text-foreground block">
                      Moteur d'évaluation docimologique
                    </label>
                    <Badge variant="outline" className={cn("font-mono text-[10.5px]", DAWIA_ENGINES[selectedDawiaEngine].badgeColor)}>
                      {DAWIA_ENGINES[selectedDawiaEngine].badge}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {(["dawia1", "dawia2"] as const).map((engKey) => {
                      const meta = DAWIA_ENGINES[engKey];
                      const active = selectedDawiaEngine === engKey;
                      return (
                        <button
                          key={engKey}
                          type="button"
                          onClick={() => handleSelectDawiaEngine(engKey)}
                          className={cn(
                            "rounded-2xl border p-4 text-left transition-all flex flex-col justify-between gap-2 group",
                            active
                              ? "border-primary bg-primary/10 shadow-xs ring-1 ring-primary/40"
                              : "border-border bg-background/60 hover:border-foreground/30 hover:bg-secondary/20"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={cn(
                                  "w-7 h-7 rounded-lg flex items-center justify-center font-mono text-[11px] font-bold transition-colors",
                                  active
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-muted text-muted-foreground group-hover:text-foreground"
                                )}
                              >
                                {engKey === "dawia1" ? "D1" : "D2"}
                              </span>
                              <div>
                                <span className="text-sm font-bold text-foreground block leading-tight">
                                  {meta.name}
                                </span>
                                <span className="text-[11px] text-muted-foreground font-medium block">
                                  {meta.subtitle}
                                </span>
                              </div>
                            </div>
                            <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0", meta.badgeColor)}>
                              {meta.badge}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-muted-foreground leading-snug pt-1">
                            {meta.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. NOMBRE DE QUESTIONS (SANS LES SUGGESTIONS REDONDANTES 10, 20, 30, 50 EN DESSOUS) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-foreground block">
                      Nombre de questions à générer
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={60}
                      value={questionCount}
                      onChange={(e) =>
                        setQuestionCount(
                          Math.max(1, Math.min(60, Number(e.target.value) || 1))
                        )
                      }
                      className="h-11 rounded-xl bg-background border-border text-sm font-bold"
                    />
                  </div>

                  {/* Difficulté : manuelle en mode normal, verrouillée sur l'annale en mode Mimétisme */}
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-foreground block">
                      Niveau de sélectivité clinique
                    </label>
                    {sourceType === "mimetisme_annales" ? (
                      <div className="h-11 rounded-xl bg-muted/60 border border-border px-3.5 flex items-center justify-between text-xs font-semibold text-foreground">
                        <span>
                          Calqué automatiquement sur l’annale :{" "}
                          <strong className="text-primary">
                            {annalesDna?.inferredDifficulty || "Auto-évaluation à l'upload"}
                          </strong>
                        </span>
                      </div>
                    ) : (
                      <select
                        value={standardDifficulty}
                        onChange={(e) => setStandardDifficulty(e.target.value)}
                        className="w-full h-11 rounded-xl bg-background border border-border px-3.5 text-xs sm:text-sm font-semibold text-foreground"
                      >
                        <option value="Fondamental">Fondamental (Seuils & Définitions)</option>
                        <option value="Intermédiaire">Intermédiaire (Mécanismes & Diagnostic)</option>
                        <option value="Avancé (Concours Faculté)">
                          Avancé (Cas cliniques, Pièges & Contre-indications)
                        </option>
                      </select>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  size="lg"
                  disabled={isGenerating}
                  onClick={handleGenerateAiQcm}
                  className="w-full rounded-2xl h-12 font-bold text-sm gap-2 shadow-md"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Clonage docimologique {DAWIA_ENGINES[selectedDawiaEngine].name} et vérification des propositions...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Lancer la génération des {questionCount} QCM ({DAWIA_ENGINES[selectedDawiaEngine].name})</span>
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* ===================================================================
            VUE 3 : SESSION ACTIVE (PALETTE 1..N, PRÉCÉDENT/SUIVANT, EXPLICATION PAR ITEM, ET SAUVEGARDE EN FIN DE SESSION UNIQUEMENT)
        =================================================================== */}
        {activeTab === "session_active" && activeDeck && (
          <motion.div
            key="tab-session-active"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="max-w-4xl mx-auto space-y-5"
          >
            {!isSessionFinished ? (
              <EliteQuestionSessionPlayer
                deckTitle={activeDeck.title}
                rawQuestions={activeDeck.questions}
                currentIndex={currentQuestionIdx}
                onChangeIndex={setCurrentQuestionIdx}
                userSelections={userSelections}
                onToggleOption={(qId, letter, isSingleChoice) => {
                  setUserSelections((prev) => {
                    const currentList = prev[qId] || [];
                    if (isSingleChoice) {
                      return { ...prev, [qId]: [letter] };
                    }
                    return {
                      ...prev,
                      [qId]: currentList.includes(letter)
                        ? currentList.filter((l) => l !== letter)
                        : [...currentList, letter],
                    };
                  });
                }}
                validatedMap={validatedQuestions}
                onValidateQuestion={(qId) => {
                  setValidatedQuestions((prev) => ({ ...prev, [qId]: true }));
                  setExpandedExplanations((prev) => ({ ...prev, [qId]: true }));
                }}
                flaggedMap={flaggedQuestions}
                onToggleFlag={(qId) =>
                  setFlaggedQuestions((prev) => ({ ...prev, [qId]: !prev[qId] }))
                }
                showDetailedMap={expandedExplanations}
                onToggleDetailed={(qId) =>
                  setExpandedExplanations((prev) => ({ ...prev, [qId]: !prev[qId] }))
                }
                elapsedTimeFormatted={formatTimer(elapsedSeconds)}
                onFinishSession={() => setIsSessionFinished(true)}
              />
            ) : (
              /* ===============================================================
                 ÉCRAN FINAL : "SESSION TERMINÉE !" AVEC LES BOUTONS SAUVEGARDER, EXPORTER PDF & ÉDITER
              =============================================================== */
              <Card className="bg-card border-border/80 rounded-3xl shadow-sm overflow-hidden">
                <CardContent className="p-8 sm:p-12 text-center space-y-6">
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                    <Trophy className="w-7 h-7" />
                  </div>

                  <div className="space-y-1">
                    <h2 className="text-2xl font-extrabold text-foreground">
                      Session terminée !
                    </h2>
                    <p className="text-sm text-muted-foreground">{activeDeck.title}</p>
                  </div>

                  {(() => {
                    const score = computeSessionScore();
                    return (
                      <div className="max-w-xs mx-auto p-6 rounded-3xl bg-background border border-border space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          SCORE FINAL
                        </div>
                        <div className="text-4xl font-extrabold text-primary">
                          {score.correct}{" "}
                          <span className="text-xl text-muted-foreground">
                            / {score.total}
                          </span>
                        </div>
                        <div className="flex items-center justify-center gap-2 pt-1 text-xs">
                          <Badge variant="secondary">{score.percentage}%</Badge>
                          <Badge variant="outline">⏱ {formatTimer(elapsedSeconds)}</Badge>
                        </div>
                      </div>
                    );
                  })()}

                  {/* C'EST ICI (EN FIN DE SESSION) QUE SE TROUVENT SAUVEGARDER, EXPORTER PDF & ÉDITER */}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                    <Button
                      type="button"
                      onClick={() => {
                        toast({
                          title: "Session sauvegardée dans Mes QCM ✨",
                          description: "Votre score et vos réponses ont été mémorisés.",
                        });
                        setActiveTab("mes_qcm");
                      }}
                      className="rounded-xl text-xs font-bold gap-2"
                    >
                      <Save className="w-4 h-4" />
                      Enregistrer / Sauvegarder
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => activeDeck && handleDownloadDeckPdf(activeDeck)}
                      className="rounded-xl text-xs font-bold gap-2"
                    >
                      <Download className="w-4 h-4" />
                      Télécharger le PDF
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => openDeckInScrollableEditor(activeDeck)}
                      className="rounded-xl text-xs font-bold gap-2"
                    >
                      <PenTool className="w-4 h-4" />
                      Éditer ces QCM dans le Constructeur
                    </Button>

                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setIsSessionFinished(false);
                        setCurrentQuestionIdx(0);
                      }}
                      className="rounded-xl text-xs font-bold gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Revoir les questions & corrigés
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </motion.div>
        )}

        {/* ===================================================================
            VUE 4 : CONSTRUCTEUR MANUEL EN DÉFILEMENT CONTINU (SCROLLABLE BATCH EDITOR)
        =================================================================== */}
        {activeTab === "constructeur_manuel" && (
          <motion.div
            key="tab-constructeur-manuel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="max-w-5xl mx-auto space-y-6 pb-16"
          >
            {/* Barre supérieure sticky d'enregistrement global du lot */}
            <div className="sticky top-3 z-30 bg-card/95 backdrop-blur-md border border-border rounded-2xl p-4 shadow-md flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[240px]">
                <Input
                  value={editableDeckTitle}
                  onChange={(e) => setEditableDeckTitle(e.target.value)}
                  className="text-base font-extrabold bg-background rounded-xl"
                  placeholder="Titre du questionnaire..."
                />
              </div>

              <div className="flex items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setEditableQuestions((prev) => [
                      ...prev,
                      {
                        id: crypto.randomUUID(),
                        format: "choix_multiple",
                        subject: "Médecine",
                        difficulty: "Intermédiaire",
                        stem: `Nouvelle question #${prev.length + 1}`,
                        options: ["A", "B", "C", "D", "E"].map((letter) => ({
                          letter,
                          text: "",
                          isCorrectSelection: letter === "A",
                          truthStatus: letter === "A" ? "VRAI" : "FAUX",
                          detailedWhy: "",
                        })),
                        globalSynthesis: "",
                      },
                    ])
                  }
                  className="rounded-xl text-xs font-bold gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter un QCM
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveScrollableEditor}
                  className="rounded-xl text-xs font-bold gap-1.5 px-4"
                >
                  <Save className="w-4 h-4" />
                  Sauvegarder les {editableQuestions.length} QCM
                </Button>
              </div>
            </div>

            {/* LISTE EN DÉFILEMENT CONTINU DE TOUS LES QCM DU QUESTIONNAIRE */}
            <div className="space-y-6">
              {editableQuestions.map((q, qIndex) => (
                <Card
                  key={q.id}
                  className="bg-card border-border/80 rounded-3xl shadow-sm overflow-hidden"
                >
                  <CardContent className="p-6 sm:p-8 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-primary/15 text-primary text-xs font-extrabold flex items-center justify-center">
                          Q{qIndex + 1}
                        </span>
                        <select
                          value={q.format}
                          onChange={(e) => {
                            const newFmt = e.target.value as DocimologicalFormat;
                            setEditableQuestions((prev) =>
                              prev.map((item, i) =>
                                i === qIndex ? { ...item, format: newFmt } : item
                              )
                            );
                          }}
                          className="h-9 rounded-xl bg-background border border-border px-3 text-xs font-bold text-foreground"
                        >
                          {FORMAT_METADATA.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label} — {f.shortDesc}
                            </option>
                          ))}
                        </select>
                      </div>

                      {editableQuestions.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setEditableQuestions((prev) =>
                              prev.filter((_, i) => i !== qIndex)
                            )
                          }
                          className="text-destructive hover:text-destructive hover:bg-destructive/10 rounded-xl text-xs"
                        >
                          <Trash2 className="w-4 h-4 mr-1" /> Supprimer Q{qIndex + 1}
                        </Button>
                      )}
                    </div>

                    {/* Énoncé */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-muted-foreground">
                        Énoncé de la question Q{qIndex + 1}
                      </label>
                      <textarea
                        value={q.stem}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditableQuestions((prev) =>
                            prev.map((item, i) =>
                              i === qIndex ? { ...item, stem: val } : item
                            )
                          );
                        }}
                        rows={2}
                        className="w-full rounded-2xl bg-background border border-border p-3.5 text-xs sm:text-sm font-semibold text-foreground"
                      />
                    </div>

                    {/* Propositions A-E et Explications par item */}
                    <div className="space-y-3">
                      {q.options.map((opt, oIndex) => (
                        <div
                          key={opt.letter}
                          className={`p-3.5 rounded-2xl border space-y-2 ${
                            opt.isCorrectSelection
                              ? q.format === "censure"
                                ? "border-destructive/60 bg-destructive/5"
                                : "border-emerald-500/60 bg-emerald-500/5"
                              : "border-border bg-background"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setEditableQuestions((prev) =>
                                  prev.map((item, i) => {
                                    if (i !== qIndex) return item;
                                    return {
                                      ...item,
                                      options: item.options.map((o, j) => {
                                        if (item.format === "election") {
                                          return {
                                            ...o,
                                            isCorrectSelection: j === oIndex,
                                            truthStatus: j === oIndex ? "VRAI" : "FAUX",
                                          };
                                        }
                                        if (j !== oIndex) return o;
                                        const nextSelected = !o.isCorrectSelection;
                                        return {
                                          ...o,
                                          isCorrectSelection: nextSelected,
                                          truthStatus:
                                            item.format === "censure"
                                              ? nextSelected
                                                ? "FAUX"
                                                : "VRAI"
                                              : nextSelected
                                              ? "VRAI"
                                              : "FAUX",
                                        };
                                      }),
                                    };
                                  })
                                );
                              }}
                              className={`w-8 h-8 rounded-xl text-xs font-extrabold flex items-center justify-center shrink-0 ${
                                opt.isCorrectSelection
                                  ? q.format === "censure"
                                    ? "bg-destructive text-destructive-foreground"
                                    : "bg-emerald-600 text-white"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {opt.letter}
                            </button>

                            <Input
                              value={opt.text}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditableQuestions((prev) =>
                                  prev.map((item, i) =>
                                    i !== qIndex
                                      ? item
                                      : {
                                          ...item,
                                          options: item.options.map((o, j) =>
                                            j === oIndex ? { ...o, text: val } : o
                                          ),
                                        }
                                  )
                                );
                              }}
                              placeholder={`Proposition ${opt.letter}...`}
                              className="h-9 text-xs sm:text-sm bg-card rounded-xl flex-1"
                            />

                            <Badge
                              variant={
                                opt.isCorrectSelection
                                  ? q.format === "censure"
                                    ? "destructive"
                                    : "default"
                                  : "outline"
                              }
                              className="text-[10px] shrink-0"
                            >
                              {q.format === "censure"
                                ? opt.isCorrectSelection
                                  ? "❌ Fausse (Cible)"
                                  : "✓ Vraie"
                                : opt.isCorrectSelection
                                ? "✓ Exacte"
                                : "Fausse"}
                            </Badge>
                          </div>

                          <Input
                            value={opt.detailedWhy}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditableQuestions((prev) =>
                                prev.map((item, i) =>
                                  i !== qIndex
                                    ? item
                                    : {
                                        ...item,
                                        options: item.options.map((o, j) =>
                                          j === oIndex ? { ...o, detailedWhy: val } : o
                                        ),
                                      }
                                )
                              );
                            }}
                            placeholder={`Justification de l'item ${opt.letter} (pourquoi vrai ou faux)...`}
                            className="h-8 text-[11px] bg-card/70 border-dashed rounded-lg text-muted-foreground"
                          />
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
```
