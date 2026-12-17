// src/pages/GenerateSummary.tsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  FileUp,
  FolderOpen,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  Wand2,
  ShieldCheck,
  Eye,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFileReader } from "@/hooks/useFileReader";
import { cn } from "@/lib/utils";
import { cleanUploadedFileTitle, estimateReadingMinutes } from "@/lib/studioLibraryHelpers";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { cleanMedicalSourceText } from "@/lib/summaryDocConverter";
import {
  filterOutTombstoned,
  callGeminiAcademicEngine,
  unTombstoneEntity,
  lastAcademicEngineError,
  isAcademicEngineAuthOrPlanError,
} from "@/lib/syncEngine";
import { cleanAndStructureMarkdown } from "@/utils/formatters";
import { DOCTRINE_LABELS } from "@/config/doctrineConfig";
import {
  extractObjectivesFromCourseText,
  buildDeterministicObjectiveSection,
} from "@/lib/summaryEngine";
import { getSavedCourses, type StoredCourse } from "@/pages/Library";
import { recordStudyAction } from "@/hooks/useGamification";
import { notify } from "@/lib/notificationHub";
import { generationTracker } from "@/contexts/GenerationTrackerContext";
import {
  repairMedicalFormulasInText,
} from "@/lib/remnoteStructuredEngine";
import {
  executeDualModelMedicalPipeline,
} from "@/lib/aiPolicePipeline";
import {
  generateMasterMedicalSummary,
  cleanForDawJangPdf,
} from "@/lib/coPilotSummaryEngine";
import type { EditorSummaryItem } from "@/components/synthesis/EditorView";

import {
  objectiveSummaryDataToMarkdown,
  executeArgonDualStagePipeline,
  type UploadedExamInput,
} from "@/lib/objectiveExamEngine";
import { ObjectiveExamBatchUploader } from "@/components/ObjectiveExamBatchUploader";
import {
  SUBJECT_FILTERS,
  detectSubjectFromCourse,
  inferDisciplineProfile,
} from "@/lib/disciplineProfileEngine";
import { getLocalSummaries, saveLocalSummaries } from "@/lib/summaryStorage";

export type PureSynthesisMode =
  | "objectives_verbatim"
  | "drive_objective_strategy";
type SourceTabMode = "upload" | "library" | "paste";

/**
 * Extrait le texte brut de la diapositive « OBJECTIFS » du professeur pour affichage et vérification verbatim
 */
function extractRawObjectivesSlideSnippet(text: string): string | null {
  if (!text) return null;
  if (/---\s*Diapositive\s*\d+\s*---/i.test(text)) {
    const slides = text.split(/(?=---\s*Diapositive\s*\d+\s*---)/i);
    for (let i = 0; i < Math.min(slides.length, 12); i++) {
      const s = slides[i];
      const headerZone = s.split(/\r?\n/).slice(0, 5).join(" ");
      if (/\bobjectifs?\b/i.test(headerZone) || /capable\s+de\b/i.test(headerZone)) {
        let combined = s.trim();
        if (i + 1 < slides.length && /\bobjectifs?\b/i.test(slides[i + 1].split(/\r?\n/).slice(0, 3).join(" "))) {
          combined += "\n\n" + slides[i + 1].trim();
        }
        return combined;
      }
    }
  }
  const match = text.match(
    /(?:^|\n)\s*(objectifs?\s*(?:pédagogiques?|du\s*cours|de\s*la\s*leçon|spécifiques?)?\s*[:\n][\s\S]{20,1200}?)(?=(?:\n\s*(?:PLAN|SOMMAIRE|CHAPITRE|INTRODUCTION|I\s*[.\-)\s]+)\b|$))/i
  );
  return match ? match[1].trim() : null;
}

/**
 * Fallback déterministe structuré pour un objectif précis si hors-ligne
 */
function buildFallbackObjectiveSection(
  objectiveTitle: string,
  objectiveIndex: number,
  totalObjectives: number,
  courseText: string,
  courseTitle = "",
  allObjectives: string[] = [],
  usedSlideIndices?: Set<number>
): string {
  return buildDeterministicObjectiveSection({
    objectiveTitle,
    objectiveIndex,
    totalObjectives,
    courseText,
    courseTitle,
    allObjectives,
    usedSlideIndices,
  });
}

/**
 * Normalise le bloc Markdown retourné pour un objectif individuel K afin de garantir
 * qu'il commence TOUJOURS par `## Objectif K : [Intitulé exact]`
 */
function normalizeSingleObjectiveMarkdown(
  rawResponse: string,
  objNum: number,
  objTitle: string
): string {
  const cleaned = rawResponse
    .replace(/^```(?:markdown|md)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "")
    .trim();

  // Retirer tout titre H1 ou H2 initial redondant pour imposer le titre exact numéroté
  const withoutLeadingHeading = cleaned
    .replace(/^(?:#{1,3}\s*(?:Objectif\s*\d+\s*[:.\-–—]?\s*)?[^\n]+\n+)/i, "")
    .trim();

  const body = withoutLeadingHeading.length > 40 ? withoutLeadingHeading : cleaned;
  return `## Objectif ${objNum} : ${objTitle}\n\n${body}`;
}

/**
 * Génère une synthèse 100 % complète OBJECTIF PAR OBJECTIF (1 appel dédié par objectif,
 * de l'Objectif 1 jusqu'au dernier Objectif N sans jamais pouvoir en sauter ni en tronquer un seul).
 */
async function generateExhaustiveObjectivesSummary(params: {
  title: string;
  subject: string;
  courseText: string;
  objectives: string[];
  onProgress?: (currentObj: number, totalObjs: number, objTitle: string) => void;
}): Promise<string> {
  const { title, subject, courseText, objectives, onProgress } = params;
  const cleanedCourse = repairMedicalFormulasInText(cleanMedicalSourceText(courseText));

  const effectiveObjectives =
    objectives.length > 0
      ? objectives
      : [
          "Définir l'entité nosologique, les critères diagnostiques et les constantes biologiques de référence",
          "Expliquer les mécanismes physiopathologiques et étiopathogéniques",
          "Décrire les signes cliniques, paracliniques et les formes cliniques",
          "Établir le diagnostic positif, différentiel et étiologique",
          "Planifier la prise en charge thérapeutique complète (posologies, surveillance et contre-indications)",
        ];

  const totalObjs = effectiveObjectives.length;

  const sections: string[] = [];
  const failedObjectives: number[] = [];
  const usedFallbackSlideIndices = new Set<number>();
  let abortAiDueToAuthOrPlan = isAcademicEngineAuthOrPlanError();

  // Boucle stricte 1 OBJECTIF PAR PASSE : garantit mathématiquement que chaque objectif 1..N est rédigé de façon claire et logique
  for (let i = 0; i < totalObjs; i++) {
    const objNum = i + 1;
    const objTitle = effectiveObjectives[i];
    onProgress?.(objNum, totalObjs, objTitle);

    const allObjectivesContext = effectiveObjectives
      .map((o, idx) => `${idx + 1}. Objectif ${idx + 1} : ${o}${idx === i ? "  <-- [OBJECTIF À TRAITER MAINTENANT]" : ""}`)
      .join("\n");

    const profile = inferDisciplineProfile({
      courseTitle: title,
      courseText: cleanedCourse,
      subjectHint: subject,
      isExplicitSubjectChoice: Boolean(
        subject &&
          !/^(auto|m[eé]decine|discipline|g[eé]n[eé]ral)/i.test(subject.trim())
      ),
    });

    const matchedDirective =
      profile.interpretationDirectives.find((d) => d.trigger.test(objTitle)) ||
      (/\b(interpr[eéè]ter|radiograph|imagerie|bilan|examin|diagnosti|classifier|conduite|prise\s+en\s+charge)\b/i.test(
        objTitle
      )
        ? profile.interpretationDirectives[0]
        : undefined);

    const specificDirective = matchedDirective
      ? `\nDIRECTIVE SPÉCIALE D'EXPLICATION LOGIQUE ADAPTÉE À LA DISCIPLINE (${profile.subjectLabel.toUpperCase()} — ${matchedDirective.title}) :
Ne fais SURTOUT PAS de copier-coller brut du cours. Développe une LOGIQUE CLINIQUE ÉTAPE PAR ÉTAPE propre à ${profile.subjectLabel} pour guider l'étudiant :
${matchedDirective.steps.map((s) => `- ${s}`).join("\n")}
Reste limpide, logique, structuré et synthétique (environ 100 à 135 mots).`
      : "";

    const systemPrompt = `Tu es le Rédacteur Médical Synthétique DawJang (${profile.specialistPersona}) pour le cours « ${title} » (${profile.subjectLabel}).
MISSION EXCLUSIVE DE CETTE PASSE (${objNum} / ${totalObjs}) :
Rédige une section CLAIRE, LOGIQUE ET CONDENSÉE 100 % adaptée à la spécialité (${profile.subjectLabel}) pour :
**Objectif ${objNum} : ${objTitle}**
${specificDirective}

AXES CLÉS À PRIVILÉGIER EN ${profile.subjectLabel.toUpperCase()} :
${profile.examFocusAxes.map((ax) => `- ${ax}`).join("\n")}

RÈGLES D'OR STRICTES (BUDGET DE 80 À 135 MOTS POUR CET OBJECTIF) :
1. PÉDAGOGIE LOGIQUE ADAPTATIVE : Explique la démarche d'analyse et d'interprétation (sémiologique, anatomo-radiologique, biologique ou thérapeutique) propre à ce cours précis de ${profile.subjectLabel}, sans jamais importer de critères d'une autre matière.
2. DÉFINITION & CLASSIFICATIONS : Si cet objectif porte sur la définition ou une classification, donne la définition officielle, les stades/types exacts et les pièges ou diagnostics différentiels cités dans le support.
3. SIGNES CARDINAUX & COMPLICATIONS : Cite les signes clés, scores, lésions associées ou urgences vitales/fonctionnelles nettement sans dilution.
4. ÉLÉMENTS À ÉVITER / CONTRE-INDICATIONS : Liste à puces brève et percutante.
5. TRAITEMENT / PRISE EN CHARGE : Buts, indications (orthopédique/chirurgicale ou médicamenteuse selon la spécialité), gestes, molécules/posologies et surveillance.
6. ZÉRO INTRO / ZÉRO ROBOTIQUE : N'écris jamais "Voici la rédaction...", "Cette pathologie est définie...". Attaque directement le contenu clinique.
7. FORMATAGE :
   - Commence OBLIGATOIREMENT par le titre exact :
     ## Objectif ${objNum} : ${objTitle}
   - Reste impérativement sous la barre des 135 mots.`;

    // Pour que même les longs cours (> 35 000 car.) transmettent intégralement les dernières diapositives (souvent dédiées aux objectifs 4 et 5 : étiologies & traitements)
    const courseWindow =
      cleanedCourse.length <= 38000
        ? cleanedCourse
        : i >= totalObjs - 2
        ? `${cleanedCourse.slice(0, 14000)}\n\n[...]\n\n${cleanedCourse.slice(-24000)}`
        : cleanedCourse.slice(0, 38000);

    const userPrompt = `PLAN GLOBAL DES ${totalObjs} OBJECTIFS DU COURS :
${allObjectivesContext}

=== SUPPORT DE COURS DU PROFESSEUR ===
${courseWindow}
=== FIN DU SUPPORT DE COURS ===

Rédige maintenant l'intégralité de la section :
## Objectif ${objNum} : ${objTitle}`;

    // Jusqu'à 4 tentatives avec attente progressive (anti rate-limit / coupure réseau)
    let aiResponse: string | null = null;
    if (!abortAiDueToAuthOrPlan) {
      for (let attempt = 0; attempt < 4; attempt++) {
        if (attempt > 0) await sleep(1500 * attempt);
        try {
          aiResponse = await callGeminiAcademicEngine(
            systemPrompt,
            userPrompt,
            attempt === 0 ? 0.15 : 0.25
          );
        } catch {
          aiResponse = null;
        }
        if (aiResponse && aiResponse.trim().length >= 90) break;
        if (isAcademicEngineAuthOrPlanError()) {
          abortAiDueToAuthOrPlan = true;
          break;
        }
      }
    }

    // Continuation automatique si la réponse semble coupée en plein milieu
    if (aiResponse && aiResponse.trim().length >= 90) {
      for (let cont = 0; cont < 3 && looksTruncated(aiResponse); cont++) {
        const tail = aiResponse.slice(-1800);
        const more = await callGeminiAcademicEngine(
          systemPrompt,
          `${userPrompt}\n\nTa réponse précédente s'est interrompue ici :\n"""\n${tail}\n"""\nContinue EXACTEMENT à partir de ce point (sans répéter ce qui précède et sans nouveau titre) jusqu'à la fin complète de l'Objectif ${objNum}.`,
          0.15
        );
        if (!more || more.trim().length < 20) break;
        aiResponse = `${aiResponse.trimEnd()}\n${more.trim()}`;
      }
    }

    // Petite pause entre deux objectifs pour éviter le blocage du quota
    if (!abortAiDueToAuthOrPlan && i < totalObjs - 1) await sleep(700);

    if (aiResponse && aiResponse.trim().length >= 90) {
      sections.push(normalizeSingleObjectiveMarkdown(aiResponse, objNum, objTitle));
    } else {
      failedObjectives.push(objNum);
      sections.push(
        buildFallbackObjectiveSection(
          objTitle,
          objNum,
          totalObjs,
          cleanedCourse,
          title,
          effectiveObjectives,
          usedFallbackSlideIndices
        )
      );
    }
  }

  if (failedObjectives.length > 0) {
    console.warn("[Synthèse] Objectifs générés en mode secours (IA indisponible) :", failedObjectives);
    lastFailedObjectives = failedObjectives;
  } else {
    lastFailedObjectives = [];
  }

  return sections.join("\n\n---\n\n");
}

/** Objectifs ayant dû basculer en mode secours lors de la dernière génération */
let lastFailedObjectives: number[] = [];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Détecte une réponse IA coupée en plein milieu (phrase, puce ou tableau inachevé) */
function looksTruncated(text: string): boolean {
  const t = text.trimEnd();
  if (t.length < 1500) return false;
  const lastLine = t.split("\n").pop() || "";
  if (/[.!?:;)\]|*✓»"]$/.test(lastLine.trim())) return false;
  if (/^#{1,4}\s/.test(lastLine.trim())) return true;
  return lastLine.trim().length > 0;
}

export default function GenerateSummary() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { readFile } = useFileReader();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hydratedFromUrlRef = useRef<string | null>(null);

  // Mode de synthèse (2 modes purs)
  const [selectedMode, setSelectedMode] = useState<PureSynthesisMode>("objectives_verbatim");

  // Onglet de source & état 3 phases (idle / extracting / selected)
  const [sourceTab, setSourceTab] = useState<SourceTabMode>("upload");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isExtractingFile, setIsExtractingFile] = useState(false);
  const [extractProgressPct, setExtractProgressPct] = useState(0);

  // Bibliothèque de cours synchronisée
  const [libraryCourses, setLibraryCourses] = useState<StoredCourse[]>(getSavedCourses);
  const [librarySearchQuery, setLibrarySearchQuery] = useState("");
  const [selectedLibraryCourseId, setSelectedLibraryCourseId] = useState<string | null>(null);

  // Données du cours
  const [newTitle, setNewTitle] = useState("");
  const [newSubject, setNewSubject] = useState("Auto-détection selon le cours");
  const [isCustomSubjectMode, setIsCustomSubjectMode] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedCourseFile, setUploadedCourseFile] = useState<File | null>(null);
  const [uploadedRawText, setUploadedRawText] = useState("");
  const [batchExamFiles] = useState<File[]>([]);

  // Objectifs du cours (Mode 1 : Fidèle aux objectifs du cours)
  const [objectivesList, setObjectivesList] = useState<string[]>([]);
  const [rawObjectivesSlideSnippet, setRawObjectivesSlideSnippet] = useState<string | null>(null);
  const [showRawSlidePreview, setShowRawSlidePreview] = useState(false);
  const [newObjectiveDraft, setNewObjectiveDraft] = useState("");
  const [hadExplicitObjectivesInCourse, setHadExplicitObjectivesInCourse] = useState<boolean | null>(
    null
  );
  const [isProposingObjectives, setIsProposingObjectives] = useState(false);

  // Progression de génération détaillée
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string>("");
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [totalStepsCount, setTotalStepsCount] = useState<number>(1);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => setElapsedSeconds((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [isGenerating]);

  // Synchronisation avec la Bibliothèque (Local + Supabase)
  const fetchLibraryCourses = useCallback(async () => {
    const localList = getSavedCourses();
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (authData?.user) {
        const { data } = await supabase
          .from("courses")
          .select("id, title, content, file_name, created_at")
          .eq("user_id", authData.user.id)
          .order("created_at", { ascending: false });

        if (data && data.length > 0) {
          const mergedMap = new Map<string, StoredCourse>();
          (
            data as Array<{
              id: string;
              title?: string | null;
              content?: string | null;
              created_at?: string | null;
            }>
          ).forEach((row) => {
            if (!row.content || row.content.trim().length < 20) return;
            const detected = detectSubjectFromCourse(row.title || "", row.content);
            const subj =
              detected && detected !== "Médecine Clinique" ? detected : "Médecine";
            mergedMap.set(row.id, {
              id: row.id,
              code: subj.substring(0, 8).toUpperCase(),
              title: row.title || "Cours sans titre",
              subject: subj,
              updatedAt: row.created_at
                ? new Date(row.created_at).toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })
                : "Récent",
              wordCount: row.content.trim().split(/\s+/).filter(Boolean).length,
              content: row.content,
            });
          });
          localList.forEach((c) => {
            if (!mergedMap.has(c.id)) mergedMap.set(c.id, c);
          });
          setLibraryCourses(filterOutTombstoned("course", Array.from(mergedMap.values())));
          return;
        }
      }
    } catch {
      // ignore
    }
    setLibraryCourses(localList);
  }, []);

  useEffect(() => {
    fetchLibraryCourses();
  }, [fetchLibraryCourses]);

  // Extraction verbatim assistée par IA sur la diapositive "Objectifs" pour ne jamais manquer un seul objectif
  const verifyObjectivesSlideWithAI = useCallback(
    async (rawText: string, regexDetected: string[]) => {
      const snippet = extractRawObjectivesSlideSnippet(rawText);
      setRawObjectivesSlideSnippet(snippet);

      // Si une diapositive Objectifs existe dans le cours, on demande à l'IA de vérifier la liste exacte mot-à-mot
      const targetZone = snippet || rawText.slice(0, 6500);
      if (!/\bobjectifs?\b/i.test(targetZone) && !/capable\s+de\b/i.test(targetZone)) {
        return;
      }

      try {
        const sys = `Tu es un extracteur diplomatique de diapositives médicales.
Repère la diapositive intitulée « OBJECTIFS » (ou « OBJECTIFS PÉDAGOGIQUES » / « À la fin de ce cours ») dans l'extrait fourni.
Extrais MOT POUR MOT, dans l'ordre exact, CHACUN des objectifs listés par le professeur (s'il y en a 5, retourne les 5 sans en fusionner ni en oublier aucun).
Réponds UNIQUEMENT par un tableau JSON de chaînes de caractères :
["Objectif 1 exact...", "Objectif 2 exact...", ...]`;

        const usr = `Extrait du début du cours :\n${targetZone}\n\nRetourne uniquement le tableau JSON contenant tous les objectifs exacts de la diapositive Objectifs.`;
        const rawReply = await callGeminiAcademicEngine(sys, usr, 0.05);
        if (!rawReply) return;

        const cleanedJson = rawReply.replace(/```json|```/gi, "").trim();
        const firstBracket = cleanedJson.indexOf("[");
        const lastBracket = cleanedJson.lastIndexOf("]");
        if (firstBracket !== -1 && lastBracket > firstBracket) {
          const parsed = JSON.parse(cleanedJson.slice(firstBracket, lastBracket + 1));
          if (Array.isArray(parsed)) {
            const cleanedList = parsed
              .map((item) =>
                String(item)
                  .replace(/^(?:Objectif\s*\d+\s*[:.\-)]|\d+\s*[.\-):]|[•\-*])\s*/i, "")
                  .trim()
              )
              .filter((s) => s.length > 5);

            // Si l'IA a trouvé davantage d'objectifs sur la diapo que l'extracteur regex (ex: 5 au lieu de 4), on met à jour immédiatement
            if (cleanedList.length >= regexDetected.length && cleanedList.length > 0) {
              setObjectivesList(cleanedList);
              setHadExplicitObjectivesInCourse(true);
            }
          }
        }
      } catch {
        // L'extraction déterministe regex reste en place
      }
    },
    []
  );

  // Analyse automatique des objectifs dès qu'un texte de cours change
  const scanCourseForObjectives = useCallback(
    (rawText: string) => {
      if (!rawText || rawText.trim().length < 30) {
        setHadExplicitObjectivesInCourse(null);
        setRawObjectivesSlideSnippet(null);
        return;
      }
      const snippet = extractRawObjectivesSlideSnippet(rawText);
      setRawObjectivesSlideSnippet(snippet);

      const detected = extractObjectivesFromCourseText(rawText);
      if (detected.length > 0) {
        setObjectivesList(detected);
        setHadExplicitObjectivesInCourse(true);
      } else {
        setObjectivesList([]);
        setHadExplicitObjectivesInCourse(false);
      }

      // Vérification asynchrone de la diapositive Objectifs pour garantir que 5 objectifs sur la diapo = 5 objectifs extraits
      verifyObjectivesSlideWithAI(rawText, detected);
    },
    [verifyObjectivesSlideWithAI]
  );

  // Prise en charge de ?source=library ou ?courseId=... ou raccourci localStorage (1 seule hydratation par clé URL)
  useEffect(() => {
    const sourceParam = searchParams.get("source");
    const courseIdParam = searchParams.get("courseId");
    const modeParam = searchParams.get("mode");
    const urlHydrationKey = `${sourceParam || ""}|${courseIdParam || ""}|${modeParam || ""}`;

    if (modeParam === "drive_objective_strategy" || modeParam === "objectives_verbatim") {
      setSelectedMode(modeParam);
    }
    if (sourceParam === "library") {
      setSourceTab("library");
    }

    if (hydratedFromUrlRef.current === urlHydrationKey) {
      return;
    }

    try {
      const rawShortcut = localStorage.getItem("hippocampus_active_course_shortcut");
      if (rawShortcut) {
        const shortcutCourse = JSON.parse(rawShortcut) as StoredCourse;
        if (shortcutCourse && shortcutCourse.content) {
          hydratedFromUrlRef.current = urlHydrationKey;
          const cleaned = repairMedicalFormulasInText(
            cleanMedicalSourceText(shortcutCourse.content)
          );
          const resolvedProfile = inferDisciplineProfile({
            courseTitle: shortcutCourse.title || "",
            courseText: cleaned,
            subjectHint: shortcutCourse.subject || "",
            isExplicitSubjectChoice: Boolean(
              shortcutCourse.subject &&
                !/^(m[eé]decine|g[eé]n[eé]ral)/i.test(shortcutCourse.subject.trim())
            ),
          });
          setNewTitle(shortcutCourse.title || "Synthèse de cours");
          setIsCustomSubjectMode(false);
          setNewSubject(resolvedProfile.subjectLabel || "Auto-détection selon le cours");
          setUploadedRawText(cleaned);
          setUploadedFileName(shortcutCourse.title);
          setSelectedLibraryCourseId(shortcutCourse.id);
          setSourceTab("library");
          scanCourseForObjectives(cleaned);
          localStorage.removeItem("hippocampus_active_course_shortcut");
          return;
        }
      }
    } catch {
      // ignore
    }

    if (courseIdParam && libraryCourses.length > 0) {
      const found = libraryCourses.find((c) => c.id === courseIdParam);
      if (found) {
        hydratedFromUrlRef.current = urlHydrationKey;
        const cleaned = repairMedicalFormulasInText(cleanMedicalSourceText(found.content));
        const resolvedProfile = inferDisciplineProfile({
          courseTitle: found.title || "",
          courseText: cleaned,
          subjectHint: found.subject || "",
          isExplicitSubjectChoice: Boolean(
            found.subject &&
              !/^(m[eé]decine|g[eé]n[eé]ral)/i.test(found.subject.trim())
          ),
        });
        setNewTitle(found.title);
        setIsCustomSubjectMode(false);
        setNewSubject(resolvedProfile.subjectLabel || "Auto-détection selon le cours");
        setUploadedRawText(cleaned);
        setUploadedFileName(found.title);
        setSelectedLibraryCourseId(found.id);
        setSourceTab("library");
        scanCourseForObjectives(cleaned);
      }
    } else if (!courseIdParam) {
      hydratedFromUrlRef.current = urlHydrationKey;
    }
  }, [searchParams, libraryCourses, scanCourseForObjectives]);

  const sourceWordCount = useMemo(() => {
    if (!uploadedRawText.trim()) return 0;
    return uploadedRawText.trim().split(/\s+/).filter(Boolean).length;
  }, [uploadedRawText]);

  const selectedLibraryCourseObj = useMemo(
    () => libraryCourses.find((c) => c.id === selectedLibraryCourseId) || null,
    [libraryCourses, selectedLibraryCourseId]
  );

  const hasSelectedSource = Boolean(
    uploadedFileName && (uploadedRawText.trim().length > 0 || uploadedCourseFile)
  );

  const handleClearSelectedCourse = () => {
    setUploadedCourseFile(null);
    setSelectedLibraryCourseId(null);
    setUploadedFileName(null);
    setUploadedRawText("");
    setNewTitle("");
    setNewSubject("Auto-détection selon le cours");
    setIsCustomSubjectMode(false);
    setObjectivesList([]);
    setRawObjectivesSlideSnippet(null);
    setHadExplicitObjectivesInCourse(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const filteredLibraryCourses = useMemo(() => {
    const q = (librarySearchQuery || "").trim().toLowerCase();
    if (!q) return libraryCourses;
    return libraryCourses.filter(
      (c) =>
        (c.title || "").toLowerCase().includes(q) ||
        (c.subject || "").toLowerCase().includes(q) ||
        (c.content || "").toLowerCase().includes(q)
    );
  }, [libraryCourses, librarySearchQuery]);

  // Lecture d'un fichier uploadé avec état d'extraction et substitution complète de la dropzone
  const processSelectedFile = async (file: File) => {
    const cleanedTitle = cleanUploadedFileTitle(file.name);
    setIsExtractingFile(true);
    setExtractProgressPct(12);
    setUploadedCourseFile(file);
    setSelectedLibraryCourseId(null);
    setUploadedFileName(file.name);
    setNewTitle(cleanedTitle);
    setObjectivesList([]);
    setRawObjectivesSlideSnippet(null);
    setHadExplicitObjectivesInCourse(null);

    try {
      const result = await readFile(file, {
        mode: "courses",
        onProgress: (p) => {
          if (typeof p.pct === "number") {
            setExtractProgressPct(Math.max(15, Math.min(96, p.pct)));
          }
        },
      });
      if (result.success && result.content) {
        const cleaned = repairMedicalFormulasInText(cleanMedicalSourceText(result.content));
        setUploadedRawText(cleaned);

        const detectedSubject = detectSubjectFromCourse(cleanedTitle, cleaned);
        setIsCustomSubjectMode(false);
        setNewSubject(
          detectedSubject && detectedSubject !== "Médecine Clinique"
            ? detectedSubject
            : "Auto-détection selon le cours"
        );

        scanCourseForObjectives(cleaned);
        const detected = extractObjectivesFromCourseText(cleaned);
        const wc = cleaned.split(/\s+/).filter(Boolean).length;

        notify.success(
          `Cours prêt : ${cleanedTitle}`,
          `${wc.toLocaleString("fr-FR")} mots${
            detected.length > 0 ? ` · ${detected.length} objectifs détectés` : ""
          }.`,
          { category: "study" }
        );
      } else {
        handleClearSelectedCourse();
        notify.error(
          "Lecture impossible",
          result.error || "Impossible d'extraire le texte de ce document."
        );
      }
    } finally {
      setIsExtractingFile(false);
      setExtractProgressPct(0);
    }
  };

  const handleSelectLibraryCourse = (course: StoredCourse) => {
    setSelectedLibraryCourseId(course.id);
    setUploadedCourseFile(null);
    setNewTitle(course.title);
    const cleaned = repairMedicalFormulasInText(cleanMedicalSourceText(course.content));
    const resolvedProfile = inferDisciplineProfile({
      courseTitle: course.title,
      courseText: cleaned,
      subjectHint: course.subject || "",
      isExplicitSubjectChoice: Boolean(
        course.subject &&
          !/^(m[eé]decine|g[eé]n[eé]ral)/i.test(course.subject.trim())
      ),
    });
    setIsCustomSubjectMode(false);
    setNewSubject(resolvedProfile.subjectLabel || "Auto-détection selon le cours");
    setUploadedRawText(cleaned);
    setUploadedFileName(course.title);
    scanCourseForObjectives(cleaned);

    notify.success(
      `Cours prêt : ${course.title}`,
      `${resolvedProfile.subjectLabel} · ${course.wordCount.toLocaleString("fr-FR")} mots.`,
      { category: "study" }
    );
  };

  // Extraction ou Proposition automatique des objectifs du cours par l'IA
  const handleProposeObjectivesWithAI = async () => {
    if (!uploadedRawText || uploadedRawText.trim().length < 30) {
      notify.error(
        "Aucun cours chargé",
        "Importez un fichier, choisissez un cours ou collez votre texte."
      );
      return;
    }

    setIsProposingObjectives(true);
    try {
      const snippet = extractRawObjectivesSlideSnippet(uploadedRawText);
      const systemPrompt = snippet
        ? `Tu es un Professeur Agrégé de Faculté de Médecine.
Une diapositive « OBJECTIFS » a été détectée dans le cours.
Lis cette diapositive et extrais MOT POUR MOT, dans l'ordre exact, TOUS les objectifs pédagogiques qui y figurent (sans en oublier ni en fusionner aucun).
Réponds UNIQUEMENT par un tableau JSON de chaînes de caractères :
["Objectif 1...", "Objectif 2...", ...]`
        : `Tu es un Professeur Agrégé de Faculté de Médecine.
Analyse l'intégralité du cours fourni (du début à la toute fin) et formule entre 5 et 7 objectifs pédagogiques officiels qui couvrent 100 % des sections du cours dans l'ordre chronologique.
Réponds UNIQUEMENT par un tableau JSON de chaînes de caractères :
["Objectif 1...", "Objectif 2...", ...]`;

      const userPrompt = snippet
        ? `Diapositive Objectifs du cours « ${newTitle || "Cours médical"} » :\n${snippet}\n\nDébut du cours :\n${uploadedRawText.slice(0, 6000)}\n\nRetourne uniquement le tableau JSON contenant tous les objectifs exacts.`
        : `Titre du cours : ${newTitle || "Cours médical"}\nTexte du cours :\n${uploadedRawText.slice(0, 26000)}\n\nRetourne uniquement le tableau JSON des objectifs pédagogiques couvrant tout le cours.`;

      const raw = await callGeminiAcademicEngine(systemPrompt, userPrompt, 0.1);

      let proposed: string[] = [];
      if (raw) {
        try {
          const cleanedJson = raw.replace(/```json|```/gi, "").trim();
          const firstB = cleanedJson.indexOf("[");
          const lastB = cleanedJson.lastIndexOf("]");
          const targetJson =
            firstB !== -1 && lastB > firstB
              ? cleanedJson.slice(firstB, lastB + 1)
              : cleanedJson;
          const parsed = JSON.parse(targetJson);
          if (Array.isArray(parsed)) {
            proposed = parsed
              .map((item) =>
                String(item)
                  .replace(/^(?:Objectif\s*\d+\s*[:.\-)]|\d+\s*[.\-):]|[•\-*])\s*/i, "")
                  .trim()
              )
              .filter((s) => s.length > 5);
          }
        } catch {
          proposed = raw
            .split("\n")
            .map((l) => l.replace(/^[-•*\d.)\s"]+|[",]+$/g, "").trim())
            .filter((l) => l.length > 8);
        }
      }

      if (proposed.length === 0) {
        const adaptiveProfile = inferDisciplineProfile({
          courseTitle: newTitle || "Pathologie médicale",
          courseText: uploadedRawText,
          subjectHint: newSubject,
          isExplicitSubjectChoice: Boolean(
            newSubject &&
              !/^(auto|m[eé]decine|discipline|g[eé]n[eé]ral)/i.test(newSubject.trim())
          ),
        });
        proposed = adaptiveProfile.fallbackObjectives(newTitle || "cette pathologie");
      }

      setObjectivesList(proposed);
      notify.success(
        `${proposed.length} objectifs extraits`,
        "Chaque objectif sera rédigé individuellement du premier au dernier.",
        { category: "study" }
      );
    } finally {
      setIsProposingObjectives(false);
    }
  };

  const handleAddObjective = () => {
    const trimmed = newObjectiveDraft.trim();
    if (!trimmed) return;
    setObjectivesList((prev) => [...prev, trimmed]);
    setNewObjectiveDraft("");
  };

  const handleUpdateObjective = (index: number, value: string) => {
    setObjectivesList((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const handleRemoveObjective = (index: number) => {
    setObjectivesList((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Générateur dédié appelé directement depuis le composant ObjectiveExamBatchUploader (Mode 3 autonome)
  const handleGenerateFromBatchUploader = async (
    courseFile: File | null,
    examFiles: File[],
    options?: {
      libraryCourse?: { id: string; title: string; subject: string; wordCount: number; content: string } | null;
      customTitle?: string;
      customSubject?: string;
    }
  ) => {
    const libCourse = options?.libraryCourse || null;
    if (courseFile) {
      setUploadedCourseFile(courseFile);
      setSelectedLibraryCourseId(null);
      setUploadedFileName(courseFile.name);
    } else if (libCourse) {
      setUploadedCourseFile(null);
      setSelectedLibraryCourseId(libCourse.id);
      setUploadedFileName(libCourse.title);
    }

    const rawSubjectHint = (options?.customSubject ?? newSubject ?? "").trim();

    const title =
      (options?.customTitle || "").trim() ||
      (courseFile ? courseFile.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ") : "") ||
      libCourse?.title ||
      newTitle.trim() ||
      "Synthèse Médicale Protocole Argon";
    setNewTitle(title);

    setIsGenerating(true);
    setCurrentStepIndex(1);
    setTotalStepsCount(2);
    setProgressLabel("Lecture intégrale du support de cours...");
    const argonJobId = `summary-argon-${Date.now()}`;
    generationTracker.startJob({
      id: argonJobId,
      kind: "summary",
      title,
      stepLabel: "Lecture intégrale du support de cours…",
      pct: 10,
      targetRoute: "/summaries",
    });

    try {
      let courseText = "";
      if (courseFile) {
        const courseRes = await readFile(courseFile);
        if (!courseRes.success || !courseRes.content) {
          throw new Error(courseRes.error || "Impossible de lire le fichier de cours.");
        }
        courseText = repairMedicalFormulasInText(cleanMedicalSourceText(courseRes.content));
      } else if (libCourse?.content) {
        courseText = repairMedicalFormulasInText(cleanMedicalSourceText(libCourse.content));
      } else if (uploadedRawText.trim()) {
        courseText = repairMedicalFormulasInText(cleanMedicalSourceText(uploadedRawText));
      } else {
        throw new Error("Veuillez sélectionner un fichier de cours ou un cours de votre bibliothèque.");
      }

      setUploadedRawText(courseText);

      // Recalibre la matière et les objectifs UNIQUEMENT depuis le nouveau cours (zéro fuite d'une matière précédente)
      const isExplicitChoice =
        Boolean(rawSubjectHint) &&
        !/^(auto|m[eé]decine|discipline|g[eé]n[eé]ral)/i.test(rawSubjectHint);
      const resolvedProfile = inferDisciplineProfile({
        courseTitle: title,
        courseText,
        subjectHint: rawSubjectHint,
        isExplicitSubjectChoice: isExplicitChoice,
      });
      const effectiveSubj = isExplicitChoice
        ? rawSubjectHint
        : resolvedProfile.subjectLabel || "Médecine Clinique";
      setIsCustomSubjectMode(false);
      setNewSubject(effectiveSubj);

      const extractedFromCurrentCourse = extractObjectivesFromCourseText(courseText);
      setObjectivesList(extractedFromCurrentCourse);
      setHadExplicitObjectivesInCourse(extractedFromCurrentCourse.length > 0 ? true : false);
      setRawObjectivesSlideSnippet(extractRawObjectivesSlideSnippet(courseText));

      const parsedExams: UploadedExamInput[] = [];
      for (let i = 0; i < examFiles.length; i++) {
        const ef = examFiles[i];
        setProgressLabel(`Lecture de l'évaluation (${i + 1}/${examFiles.length}) : ${ef.name}...`);
        const res = await readFile(ef);
        if (res.success && res.content) {
          parsedExams.push({
            fileName: ef.name,
            name: ef.name,
            content: res.content,
          });
        }
      }

      const argonResult = await executeArgonDualStagePipeline({
        courseTitle: title,
        courseText,
        examFiles: parsedExams,
        forcedMatiere: effectiveSubj,
        predefinedObjectives:
          extractedFromCurrentCourse.length > 0 ? extractedFromCurrentCourse : undefined,
        onProgress: (step, total, label) => {
          setCurrentStepIndex(step);
          setTotalStepsCount(total);
          setProgressLabel(label);
          generationTracker.updateJob(argonJobId, {
            pct: Math.min(95, Math.round((step / Math.max(1, total)) * 90)),
            stepLabel: label,
          });
        },
      });

      const finalMarkdown = argonResult.markdown;
      const plain = finalMarkdown.replace(/[#*`>|]/g, " ");
      const wc = Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);

      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      let insertedRow: { id?: string } | null = null;

      if (userId) {
        try {
          const { data: dbRow } = await untypedTable("summaries")
            .insert({
              user_id: userId,
              title,
              content: finalMarkdown,
              summary_type: "drive_objective_strategy",
              metadata: {
                subject: effectiveSubj,
                doctrine: "drive_objective_strategy",
                doctrineLabel: "Objectifs & Audit d'Examens (Protocole Argon)",
                auditedExamsCount: parsedExams.length,
                auditedExamNames: parsedExams.map((e) => e.fileName),
                generatedAt: new Date().toISOString(),
              },
            })
            .select()
            .single();
          insertedRow = dbRow;
        } catch {
          // Sauvegarde locale garantie
        }
      }

      const createdItem: EditorSummaryItem = {
        id: insertedRow?.id || `sum-${Date.now()}`,
        title,
        subject: effectiveSubj,
        updatedAt: "Aujourd'hui",
        wordCount: wc,
        doctrineLabel: "Objectifs & Audit d'Examens (Protocole Argon)",
        htmlContent: finalMarkdown,
      };

      unTombstoneEntity("summary", createdItem.id, createdItem.title);

      try {
        sessionStorage.setItem(`dawjang_active_summary_${createdItem.id}`, JSON.stringify(createdItem));
        localStorage.setItem("dawjang_last_generated_summary", JSON.stringify(createdItem));
      } catch {
        // ignore
      }

      const existing = getLocalSummaries();
      const updated = [createdItem, ...existing.filter((s) => s.id !== createdItem.id)];
      saveLocalSummaries(updated);

      recordStudyAction({
        type: "summary_created",
        label: `Synthèse « ${title} » (Protocole Argon)`,
      });

      generationTracker.completeJob(argonJobId, {
        title,
        stepLabel: `Synthèse prête (${wc.toLocaleString("fr-FR")} mots)`,
        targetRoute: `/summary/${createdItem.id}`,
      });

      notify.aiReady(
        "Synthèse & audit prêts",
        `« ${title} » (${wc.toLocaleString("fr-FR")} mots) est enregistré dans vos résumés.`,
        { label: "Ouvrir", to: `/summary/${createdItem.id}` }
      );

      if (
        typeof window !== "undefined" &&
        /\/(summaries\/new|generate-summary)/i.test(window.location.pathname)
      ) {
        navigate(`/summary/${createdItem.id}`);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Impossible de générer le rapport.";
      generationTracker.failJob(argonJobId, msg);
      notify.error("Erreur lors de la génération", msg);
    } finally {
      setIsGenerating(false);
      setProgressLabel("");
    }
  };

  // Lancement de la génération selon l'un des 2 modes purs
  const handleGenerateSummary = async () => {
    const rawCourse = cleanMedicalSourceText(uploadedRawText.trim());
    const title = newTitle.trim() || "Synthèse Médicale Universitaire";

    const trimmedHint = newSubject.trim();
    const isExplicitHint =
      Boolean(trimmedHint) &&
      !/^(auto|m[eé]decine|discipline|g[eé]n[eé]ral)/i.test(trimmedHint);
    const resolvedProfile = inferDisciplineProfile({
      courseTitle: title,
      courseText: rawCourse,
      subjectHint: trimmedHint,
      isExplicitSubjectChoice: isExplicitHint,
    });
    const resolvedSubject = isExplicitHint
      ? trimmedHint
      : resolvedProfile.subjectLabel || "Médecine Clinique";
    if (resolvedSubject !== newSubject && !isExplicitHint) {
      setNewSubject(resolvedSubject);
    }

    // Si aucun objectif n'est encore saisi, initialiser les 5 objectifs adaptatifs propres à la spécialité du cours
    let effectiveObjectives = [...objectivesList];
    if (selectedMode === "objectives_verbatim" && effectiveObjectives.length === 0) {
      effectiveObjectives = resolvedProfile.fallbackObjectives(title);
      setObjectivesList(effectiveObjectives);
    }

    const effectiveCourseText =
      rawCourse.length >= 25
        ? rawCourse
        : `Cours médical universitaire sur : ${title} (${resolvedSubject}).\nObjectifs pédagogiques officiels de la faculté :\n${effectiveObjectives
            .map((o, idx) => `${idx + 1}. ${o}`)
            .join("\n")}`;

    const initialSummaryLabel =
      selectedMode === "objectives_verbatim"
        ? `Rédaction intégrale de l'Objectif 1 sur ${effectiveObjectives.length} : « ${effectiveObjectives[0]} »...`
        : "Croisement avec les annales et rédaction de la Synthèse Unifiée (Protocole Argon)...";

    setIsGenerating(true);
    setCurrentStepIndex(1);
    setTotalStepsCount(
      selectedMode === "objectives_verbatim"
        ? effectiveObjectives.length
        : 3
    );
    setProgressLabel(initialSummaryLabel);

    const summaryJobId = `summary-${Date.now()}`;
    generationTracker.startJob({
      id: summaryJobId,
      kind: "summary",
      title,
      stepLabel: initialSummaryLabel,
      pct: 10,
      targetRoute: "/summaries",
    });

    const reportSummaryProgress = (step: number, total: number, label: string) => {
      setCurrentStepIndex(step);
      setTotalStepsCount(total);
      setProgressLabel(label);
      generationTracker.updateJob(summaryJobId, {
        pct: Math.min(95, Math.max(12, Math.round(((step - 0.15) / Math.max(1, total)) * 92))),
        stepLabel: label,
      });
    };

    try {
      let generatedMarkdown = "";

      if (selectedMode === "drive_objective_strategy") {
        setCurrentStepIndex(1);
        setTotalStepsCount(5);
        setProgressLabel(
          batchExamFiles.length > 0
            ? `Étape 1/5 : Cartographie du cours + ${batchExamFiles.length} évaluation(s) (Protocole Argon)...`
            : "Étape 1/5 : Cartographie docimologique des objectifs et annales (Protocole Argon)..."
        );

        const parsedExams: UploadedExamInput[] = [];
        for (let i = 0; i < batchExamFiles.length; i++) {
          const ef = batchExamFiles[i];
          setProgressLabel(`Lecture de l'évaluation (${i + 1}/${batchExamFiles.length}) : ${ef.name}...`);
          const res = await readFile(ef);
          if (res.success && res.content) {
            parsedExams.push({
              fileName: ef.name,
              name: ef.name,
              content: res.content,
            });
          }
        }

        const argonResult = await executeArgonDualStagePipeline({
          courseTitle: title,
          courseText: effectiveCourseText,
          examFiles: parsedExams,
          forcedMatiere: resolvedSubject,
          predefinedObjectives: effectiveObjectives.length > 0 ? effectiveObjectives : undefined,
          onProgress: (step, total, label) => {
            reportSummaryProgress(step, total, label);
          },
        });

        generatedMarkdown = argonResult.markdown;
      } else {
        try {
          const masterResult = await generateMasterMedicalSummary({
            courseTitle: title,
            courseText: effectiveCourseText,
            predefinedObjectives: effectiveObjectives,
            onProgress: (step, total, label) => {
              reportSummaryProgress(step, total, label);
            },
          });
          if (masterResult?.markdown && masterResult.markdown.trim().length > 200) {
            generatedMarkdown = masterResult.markdown;
          }
        } catch (copilotErr) {
          console.warn(
            "[GenerateSummary] Échec tandem Gemini->Sonnet, repli sur pipeline bi-modèle :",
            copilotErr
          );
        }

        if (!generatedMarkdown) {
          try {
            const dualResult = await executeDualModelMedicalPipeline({
              mode: "objectives",
              courseTitle: title,
              courseText: effectiveCourseText,
              extractedObjectives: effectiveObjectives,
              onProgress: (step, total, label) => {
                reportSummaryProgress(step, total, label);
              },
            });
            if (dualResult?.markdown && dualResult.markdown.trim().length > 200) {
              generatedMarkdown = dualResult.markdown;
            }
          } catch (dualErr) {
            console.warn(
              "[GenerateSummary] Relais séquentiel sur générateur local :",
              dualErr
            );
          }
        }

        if (!generatedMarkdown && !isAcademicEngineAuthOrPlanError()) {
          try {
            const { data: edgeData, error: edgeErr } = await supabase.functions.invoke(
              "generate-summary",
              {
                body: {
                  mode: "objectives",
                  type: "objectives",
                  title,
                  content: effectiveCourseText.slice(0, 120000),
                  synthesisConfig: {
                    doctrine: "objectives_verbatim",
                    objectives: effectiveObjectives,
                  },
                },
              }
            );
            if (!edgeErr && typeof edgeData?.summary === "string" && edgeData.summary.trim().length > 200) {
              generatedMarkdown = edgeData.summary.trim();
            }
          } catch (edgeFallbackErr) {
            console.warn(
              "[GenerateSummary] Repli generate-summary indisponible :",
              edgeFallbackErr
            );
          }
        }

        if (!generatedMarkdown) {
          generatedMarkdown = await generateExhaustiveObjectivesSummary({
            title,
            subject: resolvedSubject,
            courseText: effectiveCourseText,
            objectives: effectiveObjectives,
            onProgress: (currentObj, totalObjs, objTitle) => {
              reportSummaryProgress(
                currentObj,
                totalObjs,
                `Objectif ${currentObj} / ${totalObjs} en cours : « ${objTitle} »`
              );
            },
          });
        }
      }

      let finalMarkdown = "";
      let plain = "";

      if (selectedMode === "drive_objective_strategy") {
        finalMarkdown = generatedMarkdown;
        try {
          const parsed = JSON.parse(generatedMarkdown);
          plain = objectiveSummaryDataToMarkdown(parsed);
        } catch {
          plain = generatedMarkdown;
        }
      } else {
        const rawCleaned = cleanAndStructureMarkdown(generatedMarkdown);
        finalMarkdown = cleanForDawJangPdf(rawCleaned);
        plain = finalMarkdown.replace(/[#*`>|]/g, " ");
      }

      const wc = Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);
      const doctrineLabel =
        selectedMode === "objectives_verbatim"
          ? DOCTRINE_LABELS.objectives_verbatim
          : DOCTRINE_LABELS.drive_objective_strategy;

      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      let insertedRow: { id?: string } | null = null;

      if (userId) {
        try {
          const { data: dbRow } = await untypedTable("summaries")
            .insert({
              user_id: userId,
              title,
              content: finalMarkdown,
              summary_type: selectedMode,
              metadata: {
                subject: resolvedSubject,
                doctrine: selectedMode,
                doctrineLabel,
                objectives: objectivesList,
                generatedAt: new Date().toISOString(),
              },
            })
            .select()
            .single();
          insertedRow = dbRow;
        } catch {
          // Sauvegarde locale garantie
        }
      }

      const createdItem: EditorSummaryItem = {
        id: insertedRow?.id || `sum-${Date.now()}`,
        title,
        subject: resolvedSubject,
        updatedAt: "Aujourd'hui",
        wordCount: wc,
        doctrineLabel,
        htmlContent: finalMarkdown,
      };

      // Dverrouillage immdiat du registre d'exclusion pour ce nouveau rsum
      unTombstoneEntity("summary", createdItem.id, createdItem.title);

      // Sauvegarde session & stockage local de secours immdiat
      try {
        sessionStorage.setItem(`dawjang_active_summary_${createdItem.id}`, JSON.stringify(createdItem));
        localStorage.setItem("dawjang_last_generated_summary", JSON.stringify(createdItem));
      } catch {
        // ignore
      }

      const existing = getLocalSummaries();
      const updated = [createdItem, ...existing.filter((s) => s.id !== createdItem.id)];
      saveLocalSummaries(updated);

      recordStudyAction({
        type: "summary_created",
        label: `Synthèse « ${title} »`,
      });

      if (selectedMode === "objectives_verbatim" && lastFailedObjectives.length > 0) {
        notify.warning(
          "Rédaction partielle par l'IA",
          `Objectif(s) ${lastFailedObjectives.join(", ")} : ${
            lastAcademicEngineError || "extraction structurée du cours utilisée en secours"
          }.`
        );
      }

      notify.aiReady(
        "Synthèse prête",
        `« ${title} » (${wc.toLocaleString("fr-FR")} mots · ${
          selectedMode === "objectives_verbatim"
            ? `${effectiveObjectives.length} objectif${effectiveObjectives.length > 1 ? "s" : ""}`
            : "Synthèse & Audit d'annales"
        }) est enregistrée.`,
        { label: "Ouvrir la synthèse", to: `/summary/${createdItem.id}` }
      );

      generationTracker.completeJob(summaryJobId, {
        title,
        stepLabel: `Synthèse prête (${wc.toLocaleString("fr-FR")} mots)`,
        targetRoute: `/summary/${createdItem.id}`,
      });

      if (
        typeof window !== "undefined" &&
        /\/(summaries\/new|generate-summary)/i.test(window.location.pathname)
      ) {
        navigate(`/summary/${createdItem.id}`);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Impossible de générer la synthèse.";
      generationTracker.failJob(summaryJobId, msg);
      notify.error("Erreur lors de la génération", msg);
    } finally {
      setIsGenerating(false);
      setProgressLabel("");
    }
  };

  const progressPercentage = useMemo(() => {
    if (!isGenerating || totalStepsCount <= 0) return 0;
    return Math.min(98, Math.round(((currentStepIndex - 0.25) / totalStepsCount) * 100));
  }, [isGenerating, currentStepIndex, totalStepsCount]);

  return (
    <div className="min-h-full w-full">
      <div className="mx-auto w-full max-w-[920px] px-4 sm:px-6 lg:px-8 py-7 sm:py-9 pb-24 space-y-6">
        {/* EN-TÊTE SOBRE */}
        <header className="space-y-4 pb-6 border-b border-border/70">
          <button
            type="button"
            onClick={() => navigate("/summaries")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retour aux résumés</span>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="font-serif text-2xl sm:text-[30px] font-semibold tracking-tight text-foreground leading-tight">
                Nouvelle synthèse
              </h1>
              <p className="text-sm text-muted-foreground">
                Choisissez l&apos;approche pédagogique et importez votre support de cours.
              </p>
            </div>
          </div>

          {/* SÉLECTEUR D'APPROCHE UNIQUE (2 MODES PURS, ZÉRO DOUBLON) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {[
              {
                id: "objectives_verbatim" as PureSynthesisMode,
                title: "Fidèle aux objectifs",
                desc: "Extrait la diapositive d'objectifs du cours et rédige chaque point du premier au dernier.",
                icon: Target,
              },
              {
                id: "drive_objective_strategy" as PureSynthesisMode,
                title: "Objectifs & Audit d'annales",
                desc: "Croise votre cours avec vos sujets d'examens pour dégager incidence, pièges et démarche clinique.",
                icon: ShieldCheck,
              },
            ].map((modeCard) => {
              const MIcon = modeCard.icon;
              const active = selectedMode === modeCard.id;
              return (
                <button
                  key={modeCard.id}
                  type="button"
                  onClick={() => setSelectedMode(modeCard.id)}
                  className={cn(
                    "text-left p-4 rounded-2xl border transition-[border-color,background-color,box-shadow] cursor-pointer space-y-1.5",
                    active
                      ? "border-primary bg-primary/[0.05] ring-1 ring-primary/25 shadow-2xs"
                      : "border-border/80 bg-card hover:border-primary/40"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <MIcon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-primary" : "text-muted-foreground"
                      )}
                    />
                    <span className="text-sm font-semibold text-foreground">
                      {modeCard.title}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {modeCard.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </header>

        {/* MODE 2 : PROTOCOLE ARGON (COURS + ANNALES) */}
        {selectedMode === "drive_objective_strategy" ? (
          <ObjectiveExamBatchUploader
            defaultCourseFile={uploadedCourseFile}
            initialLibraryCourse={selectedLibraryCourseObj}
            isGenerating={isGenerating}
            progressLabel={progressLabel}
            onGenerateComplete={handleGenerateFromBatchUploader}
            title={newTitle}
            onTitleChange={setNewTitle}
            subject={newSubject}
            onSubjectChange={setNewSubject}
            subjectFilters={SUBJECT_FILTERS}
            libraryCourses={libraryCourses}
          />
        ) : (
          <>
            {/* MODE 1 : SOURCE DU COURS (MACHINE À ÉTATS 3 PHASES) */}
            <section className="rounded-2xl border border-border/80 bg-card p-6 sm:p-7 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-lg font-semibold text-foreground">
                    Support de cours
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Importez un document, choisissez un cours enregistré ou collez un extrait.
                  </p>
                </div>

                {!hasSelectedSource && !isExtractingFile && (
                  <div className="inline-flex items-center rounded-xl bg-muted/70 p-1 border border-border/70 self-start sm:self-auto">
                    {[
                      { id: "upload" as const, label: "Fichier", icon: FileUp },
                      {
                        id: "library" as const,
                        label: `Mes cours (${libraryCourses.length})`,
                        icon: FolderOpen,
                      },
                      { id: "paste" as const, label: "Texte", icon: ClipboardPaste },
                    ].map((tab) => {
                      const Icon = tab.icon;
                      const active = sourceTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSourceTab(tab.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                            active
                              ? "bg-card text-foreground shadow-2xs"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Phase 2 : Extraction en cours */}
              {isExtractingFile ? (
                <div className="rounded-xl border border-border bg-background/70 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 font-medium text-foreground">
                      <Loader2 className="h-4 w-4 text-primary animate-spin" />
                      <span>Extraction du document « {uploadedFileName} »…</span>
                    </div>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {extractProgressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-300"
                      style={{ width: `${Math.max(10, extractProgressPct)}%` }}
                    />
                  </div>
                </div>
              ) : hasSelectedSource && sourceTab !== "paste" ? (
                /* Phase 3 : Cours prêt (substitution complète de la dropzone) */
                <div className="rounded-xl border border-primary/35 bg-primary/[0.03] p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {newTitle || uploadedFileName}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
                        {sourceWordCount.toLocaleString("fr-FR")} mots · ~
                        {estimateReadingMinutes(sourceWordCount)} min
                        {objectivesList.length > 0
                          ? ` · ${objectivesList.length} objectif${
                              objectivesList.length > 1 ? "s" : ""
                            }`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleClearSelectedCourse}
                    className="h-8 gap-1.5 rounded-lg text-xs shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Changer</span>
                  </Button>
                </div>
              ) : (
                /* Phase 1 : Sélection de source */
                <>
                  {sourceTab === "upload" && (
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(true);
                      }}
                      onDragLeave={() => setIsDraggingFile(false)}
                      onDrop={async (e) => {
                        e.preventDefault();
                        setIsDraggingFile(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) await processSelectedFile(file);
                      }}
                      className={cn(
                        "group cursor-pointer flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors",
                        isDraggingFile
                          ? "border-primary bg-primary/[0.06]"
                          : "border-border bg-background/50 hover:border-primary/60"
                      )}
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary mb-2.5 transition-transform group-hover:scale-105">
                        <FileUp className="h-5 w-5" />
                      </div>
                      <span className="text-sm font-semibold text-foreground">
                        Glissez un polycopié ici ou cliquez pour parcourir
                      </span>
                      <span className="text-xs text-muted-foreground mt-1">
                        PDF, DOCX, PPTX, PPT, TXT · Détection automatique des objectifs
                      </span>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.docx,.doc,.pptx,.ppt,.txt,.md"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) await processSelectedFile(f);
                        }}
                        className="hidden"
                      />
                    </label>
                  )}

                  {sourceTab === "library" && (
                    <div className="space-y-3 rounded-xl border border-border/80 bg-background/50 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                          <Input
                            value={librarySearchQuery}
                            onChange={(e) => setLibrarySearchQuery(e.target.value)}
                            placeholder="Rechercher parmi vos cours…"
                            className="pl-9 h-9 text-xs bg-card rounded-xl"
                          />
                        </div>
                        <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                          {filteredLibraryCourses.length} cours
                        </span>
                      </div>

                      {filteredLibraryCourses.length === 0 ? (
                        <div className="py-6 text-center text-xs text-muted-foreground">
                          Aucun cours disponible. Importez un fichier dans l&apos;onglet « Fichier ».
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                          {filteredLibraryCourses.map((course) => (
                            <button
                              key={course.id}
                              type="button"
                              onClick={() => handleSelectLibraryCourse(course)}
                              className="text-left p-3.5 rounded-xl border border-border bg-card hover:border-primary/50 transition-colors cursor-pointer"
                            >
                              <p className="text-xs font-semibold text-foreground truncate">
                                {course.title}
                              </p>
                              <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                                {course.subject} · {course.wordCount.toLocaleString("fr-FR")} mots
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {sourceTab === "paste" && (
                    <textarea
                      rows={6}
                      value={uploadedRawText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setUploadedRawText(val);
                        setUploadedFileName(val.trim() ? "Texte collé" : null);
                        scanCourseForObjectives(val);
                      }}
                      placeholder="Collez ici votre cours, polycopié ou prise de notes…"
                      className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary leading-relaxed"
                    />
                  )}
                </>
              )}

              {/* Intitulé & Matière */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">
                    Intitulé de la synthèse
                  </label>
                  <Input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Ex : Anémies, diagnostic et prise en charge"
                    className="h-10 text-sm rounded-xl bg-background"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-foreground">Matière</label>
                    {newSubject !== "Auto-détection selon le cours" && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomSubjectMode(false);
                          const reDetected =
                            uploadedRawText.trim() || newTitle.trim()
                              ? detectSubjectFromCourse(newTitle, uploadedRawText)
                              : "";
                          setNewSubject(
                            reDetected && reDetected !== "Médecine Clinique"
                              ? reDetected
                              : "Auto-détection selon le cours"
                          );
                        }}
                        className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                  {isCustomSubjectMode ||
                  (Boolean(newSubject) &&
                    !SUBJECT_FILTERS.includes(newSubject) &&
                    newSubject !== "Auto-détection selon le cours") ? (
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={newSubject === "Auto-détection selon le cours" ? "" : newSubject}
                        onChange={(e) => setNewSubject(e.target.value)}
                        placeholder="Ex : Traumatologie, Hématologie…"
                        className="h-10 text-sm rounded-xl bg-background"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setIsCustomSubjectMode(false);
                          setNewSubject("Auto-détection selon le cours");
                        }}
                        className="h-10 rounded-xl text-xs"
                      >
                        Liste
                      </Button>
                    </div>
                  ) : (
                    <select
                      value={
                        SUBJECT_FILTERS.includes(newSubject)
                          ? newSubject
                          : "Auto-détection selon le cours"
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__CUSTOM__") {
                          setIsCustomSubjectMode(true);
                          setNewSubject("");
                        } else {
                          setIsCustomSubjectMode(false);
                          setNewSubject(val);
                        }
                      }}
                      className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs sm:text-sm font-medium text-foreground focus:outline-none focus:border-primary"
                    >
                      {SUBJECT_FILTERS.filter((s) => s !== "Tous").map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Autre matière…</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Objectifs pédagogiques */}
              <div className="rounded-xl border border-border/80 bg-background/50 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Target className="h-4 w-4 text-primary shrink-0" />
                      <h3 className="text-sm font-semibold text-foreground">
                        Objectifs pédagogiques
                        {objectivesList.length > 0 ? ` (${objectivesList.length})` : ""}
                      </h3>
                      {hadExplicitObjectivesInCourse === true && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium">
                          Détectés dans le cours
                        </span>
                      )}
                      {hadExplicitObjectivesInCourse === false && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[11px] font-medium">
                          Aucun bloc explicite
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Ajustez la liste si besoin : chaque objectif est rédigé intégralement dans l&apos;ordre.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {rawObjectivesSlideSnippet && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setShowRawSlidePreview((v) => !v)}
                        className="h-8 gap-1.5 rounded-lg text-xs"
                      >
                        <Eye className="h-3.5 w-3.5 text-primary" />
                        <span>{showRawSlidePreview ? "Masquer l'extrait" : "Voir la diapo"}</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleProposeObjectivesWithAI}
                      disabled={isProposingObjectives || !uploadedRawText.trim()}
                      className="h-8 gap-1.5 rounded-lg text-xs"
                    >
                      {isProposingObjectives ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5 text-primary" />
                      )}
                      <span>
                        {objectivesList.length > 0 ? "Re-détecter par l'IA" : "Extraire par l'IA"}
                      </span>
                    </Button>
                  </div>
                </div>

                {showRawSlidePreview && rawObjectivesSlideSnippet && (
                  <pre className="rounded-xl border border-border bg-card p-3.5 text-xs font-mono whitespace-pre-wrap text-muted-foreground leading-relaxed max-h-44 overflow-y-auto">
                    {rawObjectivesSlideSnippet}
                  </pre>
                )}

                {objectivesList.length > 0 && (
                  <div className="space-y-1.5">
                    {objectivesList.map((obj, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2.5 bg-card border border-border/80 rounded-xl px-3 py-2"
                      >
                        <span className="font-mono text-[11px] font-semibold text-primary tabular-nums w-6 text-center shrink-0">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <input
                          type="text"
                          value={obj}
                          onChange={(e) => handleUpdateObjective(idx, e.target.value)}
                          className="flex-1 bg-transparent text-xs sm:text-[13px] text-foreground focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveObjective(idx)}
                          aria-label={`Retirer l'objectif ${idx + 1}`}
                          className="p-1 text-muted-foreground hover:text-destructive rounded-md transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Input
                    value={newObjectiveDraft}
                    onChange={(e) => setNewObjectiveDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddObjective();
                      }
                    }}
                    placeholder="Ajouter un objectif pédagogique…"
                    className="h-9 text-xs bg-card rounded-xl"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddObjective}
                    className="h-9 gap-1.5 rounded-xl text-xs shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Ajouter</span>
                  </Button>
                </div>
              </div>

              {/* Barre de lancement */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border/70">
                <p className="text-xs text-muted-foreground">
                  {objectivesList.length > 0
                    ? `${objectivesList.length} objectif${objectivesList.length > 1 ? "s" : ""} configuré${
                        objectivesList.length > 1 ? "s" : ""
                      } · Ouverture automatique dans le lecteur à la fin.`
                    : "Les objectifs essentiels de la matière seront générés automatiquement si la liste reste vide."}
                </p>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => navigate("/summaries")}
                    disabled={isGenerating}
                    className="h-10 rounded-xl text-xs"
                  >
                    Annuler
                  </Button>
                  <Button
                    type="button"
                    onClick={handleGenerateSummary}
                    disabled={isGenerating || (!uploadedRawText.trim() && !newTitle.trim())}
                    className="h-10 gap-2 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground px-5 text-xs font-semibold active:scale-[0.98]"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>
                          Étape {currentStepIndex}/{totalStepsCount} ({elapsedSeconds}s)
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        <span>Générer la synthèse</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </section>
          </>
        )}

        {/* PROGRESSION EN DIRECT (100% HARMONISÉE AVEC LE THÈME STUDIO) */}
        {isGenerating && (
          <section className="rounded-2xl border border-primary/40 bg-card p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Étape {currentStepIndex} sur {totalStepsCount} · {elapsedSeconds}s
                  </p>
                  <h3 className="text-sm font-semibold text-foreground truncate">
                    {progressLabel || "Rédaction en cours…"}
                  </h3>
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                {progressPercentage}%
              </span>
            </div>

            <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>

            {selectedMode === "objectives_verbatim" && objectivesList.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {objectivesList.map((obj, idx) => {
                  const stepNum = idx + 1;
                  const isDone = stepNum < currentStepIndex;
                  const isCurrent = stepNum === currentStepIndex;
                  return (
                    <div
                      key={idx}
                      className={cn(
                        "px-3 py-2 rounded-xl border text-xs flex items-center gap-2 transition-colors",
                        isDone
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-medium"
                          : isCurrent
                          ? "bg-primary/10 border-primary/40 text-foreground font-semibold"
                          : "bg-background border-border/70 text-muted-foreground"
                      )}
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : isCurrent ? (
                        <Loader2 className="h-3.5 w-3.5 text-primary animate-spin shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full border border-current shrink-0 inline-block opacity-50" />
                      )}
                      <span className="truncate">
                        {stepNum}. {obj}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
