// supabase/functions/summary-compiler/index.ts
// Edge Function souveraine unique (rem-v3-dual / v3.1) :
// - Passe 0 partagée : Manifeste universel (9 archétypes + cognitiveScope Bloom + structureSource).
// - Branche A (Mode 1 — objectives_verbatim) : 100 % isolée, synthèse fidèle calibrée Bloom + nuances du cours, zéro jargon QCM.
// - Branche B (Mode 2 — drive_objective_strategy) :
//   * Passe 1 : Audit forensique sur 100 % du cours (questionLedger + objectiveHits + outsideObjectiveHits)
//   * Passe 2 : Compilation Mode 2 en pool borné + compilation automatique des outsideObjectiveBlocks
//   * Passe 3 : Arsenal Jour J (confrontationMatrix + strategicTraps + operationalPlaybook obligatoire)
// - Politique absolue : "Fail Loudly, Zero Fake Fallback".

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.1";
import { decode as decodeBase64 } from "https://deno.land/std@0.168.0/encoding/base64.ts";
import {
  finalizeAiUnits,
  getUserPlanInfo,
  logPersistentAiRequest,
  reserveAiUnits,
} from "../_shared/plan-utils.ts";
import { logDiagnostic } from "../_shared/ai-utils.ts";
import { tryLoadIndexedCourseText } from "../_shared/pdfPageTextUtils.ts";
import {
  CompiledSummaryDocumentV3Schema,
  CourseManifestV3Schema,
  GEMINI_MANIFEST_SCHEMA_V3,
  GEMINI_MODE1_BATCH_SCHEMA_V31,
  GEMINI_MODE1_PART2_SCHEMA,
  GEMINI_MODE2_ARSENAL_SCHEMA,
  GEMINI_MODE2_BATCH_SCHEMA,
  GEMINI_MODE2_FORENSICS_SCHEMA,
  GEMINI_MODE2_OUTSIDE_BLOCKS_SCHEMA,
  Mode1BatchCompilationSchema,
  Mode1Part2Schema,
  Mode2ArsenalPassSchema,
  Mode2BatchCompilationSchema,
  OutsideObjectiveBlocksBatchSchema,
  RawForensicsPassSchema,
  type BeyondSlidesInsight,
  type CompiledSummaryDocumentV3,
  type CourseManifestV3,
  type ExamFormat,
  type Mode1ObjectiveGroup,
  type Mode2ObjectiveGroup,
  type Mode2RemBlock,
  type ObjectiveForensicHit,
  type OutsideObjectiveHit,
  type QuestionLedgerItem,
  type RealExamForensics,
} from "../_shared/summary-core/schema.ts";
import {
  checkLexicalGrounding,
  validateBeyondSlidesInsights,
  validateCompiledSummaryV3,
  validateObjectiveBatchUniversal,
  validateOutsideObjectiveBlocks,
} from "../_shared/summary-core/quality-gate.ts";
import {
  cleanupCourseContext,
  CompilerAiError,
  generateStructuredJson,
  isNativeGeminiConfigured,
  prepareCourseContext,
} from "../_shared/summary-core/gemini-client.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, accept",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const STORAGE_BUCKET = "course-files";
const TMP_COMPILER_BUCKET = "course-compiler-tmp";
const VIEWER_STORAGE_BUCKET = "course-viewers";
const ORIGINALS_STORAGE_BUCKET = "course-originals";
const MAX_PDF_BYTES = 50 * 1024 * 1024;
const DEFAULT_OPENROUTER_COMPILER_MODEL = "anthropic/claude-haiku-5.5";

function resolveCompilerModel(): string {
  const explicit = Deno.env.get("SUMMARY_COMPILER_MODEL")?.trim();
  if (explicit) return explicit;
  const hasNativeGemini = Boolean(
    Deno.env.get("GEMINI_API_KEY")?.trim() ||
      Deno.env.get("GOOGLE_AI_API_KEY")?.trim()
  );
  if (hasNativeGemini) {
    return Deno.env.get("GEMINI_COMPILER_MODEL")?.trim() || "gemini-2.5-flash";
  }
  return DEFAULT_OPENROUTER_COMPILER_MODEL;
}

const COMPILER_MODEL = resolveCompilerModel();

const UNIVERSAL_SYSTEM_INSTRUCTION = `Tu es un Professeur Universitaire compilant un support de cours en blocs atomiques Rem (calibre RemNote).
RÈGLES UNIVERSELLES NON NÉGOCIABLES :
1. FIDÉLITÉ TOTALE AU SUPPORT : Extrais exclusivement les notions, chiffres, formules, classifications, schémas, tableaux, mécanismes, structures, exceptions et procédures réellement présents dans le document fourni. Lis intégralement les schémas et tableaux-images.
2. ADAPTATION À L'ARCHÉTYPE DU COURS : Ne force JAMAIS le vocabulaire d'une autre discipline (ex. ne jamais inventer de « traitement » en anatomie ou en droit, ni de « scores cardiologiques » dans une autre spécialité). Utilise uniquement les axes et rôles cognitifs pertinents pour ce cours.
3. ZÉRO TEXTE GÉNÉRIQUE : Interdiction absolue de phrases modèles répétitives, de colonnes placeholders (« Différentiel 2 »), de pourcentages estimés ou de statistiques inventées.
4. ANCRAGE SOURCE VÉRIFIABLE : Chaque bloc Rem doit citer ses numéros exacts de source (sourceRefs) et 1 à 4 mots-clés littéraux repris dans la langue exacte du support (anchorKeywords). Ne recopie jamais les pieds de page ou dates de présentation.
5. VRAIS PIÈGES DE FOND : Les pièges doivent porter sur des confusions conceptuelles, techniques, biologiques, anatomiques, juridiques ou méthodologiques du cours — JAMAIS sur la mécanique des formats de QCM (censure, groupage, jumelage, élection).
6. NOTATION MATHÉMATIQUE LISIBLE : Écris les formules mathématiques et chimiques en notation Unicode claire (×, ÷, ≤, ≥, ↑, ↓, ², ³, α, β, →) et n'utilise JAMAIS de commandes LaTeX brutes (\\frac, \\text, \\alpha, \\times) ni de balises Markdown orphelines.`;

interface CompileRequestBody {
  mode?: "objectives_verbatim" | "drive_objective_strategy";
  courseTitle?: string;
  forcedDiscipline?: string;
  courseId?: string;
  coursePdfBase64?: string;
  courseStoragePath?: string;
  courseText?: string;
  fileName?: string;
  predefinedObjectives?: string[];
  examFiles?: Array<{ fileName: string; content: string }>;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => next())
  );
  return results;
}

function uniqueNonEmpty(items: Array<string | undefined | null>, max = 25): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = typeof raw === "string" ? raw.trim() : "";
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Découpe automatiquement tout texte brut (DOCX, PPTX extrait, texte collé)
 * en segments numérotés [DIAPO N] ou [SECTION N] et élimine les pieds de page répétitifs
 * (> 40 % des segments), quelle que soit la faculté ou la matière.
 */
function segmentRawCourseText(rawText: string): {
  segmentedText: string;
  unitLabel: "Page" | "Diapo" | "Section";
  totalUnits: number;
} {
  // Préserve intact le texte déjà indexé [PAGE 1]...[PAGE N] issu de course_document_pages
  const indexedPageMatches = rawText.match(/^\[PAGE\s+\d+\]/gim);
  if (indexedPageMatches && indexedPageMatches.length >= 1) {
    return {
      segmentedText: rawText.trim(),
      unitLabel: "Page",
      totalUnits: indexedPageMatches.length,
    };
  }

  const slideSplitRx =
    /---\s*(?:Diapositive|Diapo|Page|Slide)s?\s*\d+(?:\s*(?:\/|sur|-)\s*\d+)?\s*---/i;
  const hasExplicitSlides = slideSplitRx.test(rawText);

  const rawChunks = hasExplicitSlides
    ? rawText
        .split(
          /---\s*(?:Diapositive|Diapo|Page|Slide)s?\s*\d+(?:\s*(?:\/|sur|-)\s*\d+)?\s*---/gi
        )
        .map((c) => c.trim())
        .filter((c) => c.length > 0)
    : rawText
        .split(/\n{2,}/)
        .reduce<string[]>((acc, para) => {
          const clean = para.trim();
          if (!clean) return acc;
          const last = acc[acc.length - 1];
          if (last && last.length + clean.length < 1600) {
            acc[acc.length - 1] = `${last}\n\n${clean}`;
          } else {
            acc.push(clean);
          }
          return acc;
        }, []);

  const lineFreq = new Map<string, number>();
  for (const chunk of rawChunks) {
    const uniqueSkeletons = new Set(
      chunk
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 3 && l.length < 100)
        .map((l) => l.replace(/\d+/g, "#"))
    );
    for (const sk of uniqueSkeletons) {
      lineFreq.set(sk, (lineFreq.get(sk) || 0) + 1);
    }
  }

  const repeatThreshold = Math.max(3, Math.floor(rawChunks.length * 0.4));
  const cleanedChunks = rawChunks
    .map((chunk) =>
      chunk
        .split("\n")
        .filter((line) => {
          const trimmed = line.trim();
          if (!trimmed) return true;
          const skeleton = trimmed.replace(/\d+/g, "#");
          return (lineFreq.get(skeleton) || 0) < repeatThreshold;
        })
        .join("\n")
        .trim()
    )
    .filter((c) => c.length > 0);

  const unitLabel: "Diapo" | "Section" = hasExplicitSlides ? "Diapo" : "Section";
  const segmentedText = cleanedChunks
    .map((c, idx) => `[${unitLabel.toUpperCase()} ${idx + 1}]\n${c}`)
    .join("\n\n");

  return {
    segmentedText,
    unitLabel,
    totalUnits: Math.max(1, cleanedChunks.length),
  };
}

/**
 * Réconcilie de manière 100 % déterministe les agrégats (objectiveHits, outsideObjectiveHits,
 * compteurs inObjectivesCount / outsideObjectivesCount) à partir du registre vérifié questionLedger.
 * Élimine toute erreur d'addition ou de décalage entre le registre et le tableau d'audit.
 */
function reconcileLedgerToExamForensics(
  normalizedLedger: QuestionLedgerItem[],
  manifest: CourseManifestV3,
  scannedFiles: string[],
  detectedFormats: ExamFormat[],
  reasonIfNoMatch?: string
): RealExamForensics {
  if (normalizedLedger.length === 0) {
    return {
      status: "no_matching_questions",
      scannedFiles,
      detectedFormats,
      reason:
        reasonIfNoMatch ||
        "Aucune question des annales importées ne porte sur ce cours.",
    };
  }

  // Agrégation exacte par objectif (1..N) depuis questionLedger
  const objectiveHits: ObjectiveForensicHit[] = manifest.objectives.map((obj) => {
    const ledgerMatches = normalizedLedger.filter(
      (q) =>
        q.coverageScope === "objective" &&
        q.objectiveNumber === obj.objectiveNumber
    );
    return {
      objectiveNumber: obj.objectiveNumber,
      exactMatches: ledgerMatches.length,
      citedExams: uniqueNonEmpty(ledgerMatches.map((q) => q.examRef)),
      testedAngles: uniqueNonEmpty(ledgerMatches.map((q) => q.testedAngle)),
      realDistractors: uniqueNonEmpty(
        ledgerMatches.map((q) => q.realDistractor)
      ),
      formatNotes: uniqueNonEmpty(ledgerMatches.map((q) => q.formatNote)),
    };
  });

  // Agrégation exacte des points hors-objectifs par section du cours
  const outsideGroups = new Map<string, QuestionLedgerItem[]>();
  for (const q of normalizedLedger) {
    if (q.coverageScope !== "outside_objectives") continue;
    const normKey = q.courseSectionLabel
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const bucket = outsideGroups.get(normKey) || [];
    bucket.push(q);
    outsideGroups.set(normKey, bucket);
  }

  const outsideObjectiveHits: OutsideObjectiveHit[] = Array.from(
    outsideGroups.values()
  ).map((items) => {
    const refs = Array.from(
      new Set(items.flatMap((i) => i.sourceRefs))
    ).sort((a, b) => a - b);
    return {
      courseSectionLabel: items[0].courseSectionLabel,
      exactMatches: items.length,
      citedExams: uniqueNonEmpty(items.map((i) => i.examRef)),
      testedAngles: uniqueNonEmpty(items.map((i) => i.testedAngle)),
      realDistractors: uniqueNonEmpty(items.map((i) => i.realDistractor)),
      sourceRefs: refs,
      formatNotes: uniqueNonEmpty(items.map((i) => i.formatNote)),
    };
  });

  const inObjectivesCount = normalizedLedger.filter(
    (q) => q.coverageScope === "objective"
  ).length;
  const outsideObjectivesCount = normalizedLedger.length - inObjectivesCount;

  return {
    status: "matched",
    scannedFiles,
    detectedFormats:
      detectedFormats.length > 0 ? detectedFormats : ["other"],
    matchedQuestionsCount: normalizedLedger.length,
    inObjectivesCount,
    outsideObjectivesCount,
    questionLedger: normalizedLedger,
    objectiveHits,
    outsideObjectiveHits,
  };
}

function buildDeterministicExamForensics(
  rawForensics: ReturnType<typeof RawForensicsPassSchema.parse>,
  manifest: CourseManifestV3,
  scannedFiles: string[]
): RealExamForensics {
  const validObjectiveNumbers = new Set(
    manifest.objectives.map((o) => o.objectiveNumber)
  );

  // Normaliser chaque entrée du registre et exclure toute entrée hors-objectifs sans référence dans le cours (hors-cours d'une autre leçon)
  const normalizedLedger: QuestionLedgerItem[] = [];
  for (const entry of rawForensics.questionLedger) {
    const clampedRefs = entry.sourceRefs.filter(
      (r) => r >= 1 && r <= manifest.totalSourceUnits
    );

    const hasValidObjective =
      entry.coverageScope === "objective" &&
      typeof entry.objectiveNumber === "number" &&
      validObjectiveNumbers.has(entry.objectiveNumber);

    if (hasValidObjective && entry.objectiveNumber !== undefined) {
      const matchedObj = manifest.objectives.find(
        (o) => o.objectiveNumber === entry.objectiveNumber
      );
      const objFallbackRefs = (matchedObj?.mappedRefs || [])
        .filter((r) => r >= 1 && r <= manifest.totalSourceUnits)
        .slice(0, 3);
      const safeRefs = clampedRefs.length > 0 ? clampedRefs : objFallbackRefs;

      normalizedLedger.push({
        ...entry,
        coverageScope: "objective",
        objectiveNumber: entry.objectiveNumber,
        courseSectionLabel: matchedObj
          ? `Objectif ${matchedObj.objectiveNumber} : ${matchedObj.verbatimTitle}`
          : entry.courseSectionLabel,
        sourceRefs: safeRefs,
      });
      continue;
    }

    // Une question hors-objectifs DOIT être localisée dans au moins une diapo/section réelle de CE support ;
    // sinon il s'agit d'une question hors-cours issue d'une autre leçon des annales.
    if (clampedRefs.length === 0) continue;

    normalizedLedger.push({
      ...entry,
      coverageScope: "outside_objectives",
      objectiveNumber: undefined,
      courseSectionLabel:
        entry.courseSectionLabel || entry.topicLabel || "Hors-objectifs du cours",
      sourceRefs: clampedRefs,
    });
  }

  if (!rawForensics.hasMatches || normalizedLedger.length === 0) {
    return {
      status: "no_matching_questions",
      scannedFiles,
      detectedFormats: rawForensics.detectedFormats,
      reason:
        rawForensics.reasonIfNoMatch ||
        "Aucune question des annales importées ne porte sur ce cours.",
    };
  }

  return reconcileLedgerToExamForensics(
    normalizedLedger,
    manifest,
    scannedFiles,
    rawForensics.detectedFormats,
    rawForensics.reasonIfNoMatch
  );
}

const FILLER_INTRO_ONLY_RX =
  /^(?:[^.:\n]{3,120})\s+(?:est|sont|se\s+d[ée]fini(?:t|ssent)|repose(?:nt)?|comprend|comprennent|vise(?:nt)?|regroupe(?:nt)?|distingue(?:nt)?|comporte(?:nt)?)\s+(?:par\s+|sur\s+)?(?:les\s+)?(?:[ée]l[ée]ments|points|crit[èe]res|signes|examens|facteurs|objectifs|principes|causes|types|formes|modalit[ée]s|mesures|[ée]tapes)\s+suivants?\s*[.:]?$/i;

/** Convertit un titre tout en MAJUSCULES (> 10 car.) en casse de phrase tout en préservant les sigles courts */
function normalizeAllCapsTitle(raw: string): string {
  const t = String(raw || "").trim();
  const letters = t.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 10 || t !== t.toUpperCase()) return t;
  const lower = t.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function normalizeInlineArrows(text: string): string {
  return String(text || "")
    .replace(/↗/g, "↑")
    .replace(/↘/g, "↓")
    .replace(/λ\+{2}/g, "↑↑")
    .replace(/\s+,/g, ",")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Normalise les titres ALL CAPS, les flèches Unicode, la hiérarchie 2 niveaux outlineItems,
 * retire toute phrase d'annonce purement vide quand un corps structuré suit, nettoie "Non précisé" -> "—",
 * dédoublonne children/outlineItems et borne sourceAnchors dans [1..totalSourceUnits]. Mode 1 uniquement.
 */
function cleanMode1ObjectiveGroups(
  groups: Mode1ObjectiveGroup[],
  totalSourceUnits: number
): Mode1ObjectiveGroup[] {
  return groups.map((g) => ({
    ...g,
    blocks: g.blocks.map((b) => {
      let cleanTitle = normalizeAllCapsTitle(b.title);
      if (b.role === "context_recall") {
        cleanTitle = cleanTitle
          .replace(
            /^(?:rappel(?:\s+de\s+contexte|\s+contextuel)?|contexte|pr[ée]requis)\s*[:—–-]\s*/i,
            ""
          )
          .trim();
      } else if (b.role === "active_recall") {
        cleanTitle = cleanTitle
          .replace(
            /^(?:rappel\s+actif|r[ée]capitulatif|question(?:\s+cibl[ée]e)?)\s*[:—–-]\s*/i,
            ""
          )
          .trim();
      } else if (b.role === "pitfall_or_exception") {
        cleanTitle = cleanTitle
          .replace(/^(?:pi[èe]ge|distinction\s+critique|attention)\s*[:—–-]\s*/i, "")
          .trim();
      }

      const cleanOutline = (b.outlineItems || [])
        .map((item) => ({
          ...(item.lead
            ? {
                lead: normalizeInlineArrows(item.lead).replace(/[:\s]+$/, ""),
              }
            : {}),
          text: normalizeInlineArrows(item.text).replace(/^[-•❖]\s*/, ""),
          subItems: (item.subItems || [])
            .map((sub) => normalizeInlineArrows(sub).replace(/^[-–•◦]\s*/, ""))
            .filter((s) => s.length >= 2),
        }))
        .filter(
          (item) =>
            item.text.length >= 2 || (item.lead && item.lead.length >= 2)
        );

      const hasOutline = cleanOutline.length > 0;
      const hasTable = Boolean(b.table && b.table.rows.length > 0);

      // Si outlineItems est rempli, on évite toute redondance avec children
      let filteredChildren = hasOutline
        ? []
        : b.children
            .map((ch) => normalizeInlineArrows(ch).replace(/^[-•❖]\s*/, ""))
            .filter((ch) => ch.length > 0);

      if (hasTable && filteredChildren.length > 0 && b.table) {
        const tableBlob = b.table.rows.flat().join(" ").toLowerCase();
        filteredChildren = filteredChildren.filter((ch) => {
          const core = ch.toLowerCase().replace(/^[^:]{2,35}:\s*/, "").trim();
          return core.length < 10 || !tableBlob.includes(core);
        });
      }

      // Retire toute phrase d'annonce purement vide quand un plan, des puces ou un tableau suivent
      let cleanStatement = normalizeInlineArrows(b.statement || "");
      const hasBody = hasOutline || filteredChildren.length > 0 || hasTable;
      if (hasBody && FILLER_INTRO_ONLY_RX.test(cleanStatement)) {
        cleanStatement = "";
      }

      // Nettoie les cellules "Non précisé" -> "—" et normalise les flèches
      const cleanTable = b.table
        ? {
            headers: b.table.headers.map(normalizeInlineArrows),
            rows: b.table.rows.map((row) =>
              row.map((cell) => {
                const c = normalizeInlineArrows(cell);
                return /^(?:non\s+pr[ée]cis[ée]|n\/a|aucun(?:e)?\s+pr[ée]cision)$/i.test(
                  c
                )
                  ? "—"
                  : c;
              })
            ),
          }
        : undefined;

      const validAnchors = (b.sourceAnchors || [])
        .filter(
          (a) =>
            a.page >= 1 &&
            a.page <= totalSourceUnits &&
            a.quote.trim().length >= 4
        )
        .slice(0, 6);

      const resolvedMode: "prose" | "outline" | "table" = hasTable
        ? "table"
        : hasOutline || filteredChildren.length > 0
        ? "outline"
        : "prose";

      return {
        ...b,
        presentationMode: resolvedMode,
        title: cleanTitle || b.title.trim(),
        statement: cleanStatement,
        outlineItems: cleanOutline,
        children: filteredChildren,
        table: cleanTable,
        sourceAnchors: validAnchors,
      };
    }),
  }));
}

function computeCompressionDirective(
  sourceText: string | undefined,
  totalUnits: number,
  objectivesCount: number
): string {
  if (sourceText && sourceText.trim().length > 200) {
    const srcWords = sourceText.trim().split(/\s+/).filter(Boolean).length;
    const perObjTarget = Math.max(
      45,
      Math.min(220, Math.round((srcWords * 0.5) / Math.max(1, objectivesCount)))
    );
    return `Le support source compte environ ${srcWords} mots. Ta Partie 1 doit rester un VRAI résumé, nettement plus court que le cours natif (ordre de grandeur indicatif : ~${perObjTarget} mots en moyenne par objectif — plus court pour une définition simple, plus dense pour un tableau complet ou une classification).`;
  }
  return `Le support compte ${totalUnits} pages/diapositives. Ta Partie 1 doit être un VRAI résumé : toujours plus court, plus direct et plus rapide à réviser que le support natif, sans jamais gonfler le texte.`;
}

/**
 * Construit un digest compact de la Partie 1 (objectifs compilés) pour la Passe 2 Mode 1,
 * afin que "Au-delà des diapositives" ne répète jamais ce qui est déjà dans les objectifs.
 */
function buildCompactPart1Digest(objectives: Mode1ObjectiveGroup[]): string {
  return objectives
    .map((obj) => {
      const blocksSummary = obj.blocks
        .map((b) => {
          const outlinePreview = (b.outlineItems || [])
            .slice(0, 2)
            .map((it) => (it.lead ? `${it.lead} : ${it.text}` : it.text))
            .join(" ; ");
          const snippet = (b.statement || outlinePreview)
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 130);
          const extras: string[] = [];
          if ((b.outlineItems || []).length > 0) {
            extras.push(`${b.outlineItems.length} items`);
          }
          if (b.children.length > 0) extras.push(`${b.children.length} puces`);
          if (b.table && b.table.rows.length > 0) {
            extras.push(`tableau ${b.table.rows.length}×${b.table.headers.length}`);
          }
          return `  - [${b.role}] ${b.title} : ${snippet}${
            extras.length > 0 ? ` (${extras.join(", ")})` : ""
          }`;
        })
        .join("\n");
      return `Objectif ${obj.objectiveNumber} — ${obj.verbatimTitle}\n${blocksSummary}`;
    })
    .join("\n\n");
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  const t0 = Date.now();
  let userId: string | null = null;
  let tempStorageToDelete: { bucket: string; path: string } | null = null;
  let finalizeSummaryReservation: (
    status: "committed" | "refunded",
    httpStatus: number
  ) => Promise<void> = async () => undefined;
  let streamOwnsReservation = false;

  const svc = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );

  try {
    // 1. Authentification & quota journalier
    const user = await getUserPlanInfo(req).catch(() => null);
    if (!user) {
      return jsonResponse(
        { error: "UNAUTHORIZED", message: "Authentification requise." },
        401
      );
    }
    userId = user.userId;

    let body: CompileRequestBody;
    try {
      body = (await req.json()) as CompileRequestBody;
    } catch {
      return jsonResponse(
        { error: "BAD_REQUEST", message: "Payload JSON invalide." },
        400
      );
    }

    const mode =
      body.mode === "drive_objective_strategy"
        ? "drive_objective_strategy"
        : "objectives_verbatim";

    const summaryRequestId = `summary-${user.userId.slice(0, 8)}-${crypto.randomUUID()}`;
    const quota = await reserveAiUnits({
      userId: user.userId,
      requestId: summaryRequestId,
      feature: "summary",
      units: 1,
      plan: user.plan,
    });
    if (!quota.allowed) {
      return jsonResponse(
        {
          error: "QUOTA_EXCEEDED",
          message:
            user.plan === "gratuit"
              ? "Limite découverte de synthèses atteinte (1/jour, 10/mois). Passez au Plan Taoïste ou Napoléon pour continuer."
              : "Limite fair-use de synthèses atteinte pour cette période.",
          remainingDay: quota.remainingDay,
          remainingMonth: quota.remainingMonth,
          dailyLimit: quota.dailyLimit,
          monthlyLimit: quota.monthlyLimit,
          upgradeRequired: user.plan === "gratuit",
        },
        429
      );
    }

    let reservationPending = true;
    finalizeSummaryReservation = async (
      status: "committed" | "refunded",
      httpStatus: number
    ) => {
      if (!reservationPending) return;
      reservationPending = false;
      await finalizeAiUnits({
        userId: user.userId,
        requestId: summaryRequestId,
        status,
        actualUnits: status === "committed" ? 1 : undefined,
        plan: user.plan,
      });
      await logPersistentAiRequest({
        userId: user.userId,
        functionName: "summary-compiler",
        inputChars: typeof body.courseText === "string" ? body.courseText.length : 0,
        status: httpStatus,
      });
    };

    // 2. Résolution du support source (zéro-RAM via URL signée Storage sur OpenRouter,
    // ou upload binaire Gemini Files API si GEMINI_API_KEY est présente)
    const nativeGemini = isNativeGeminiConfigured();
    let pdfBytes: Uint8Array | undefined;
    let pdfSignedUrl: string | undefined;
    let rawPdfBase64: string | undefined;
    let resolvedCourseText =
      typeof body.courseText === "string" ? body.courseText : "";
    let resolvedTitle =
      typeof body.courseTitle === "string" ? body.courseTitle.trim() : "";

    if (body.coursePdfBase64 && typeof body.coursePdfBase64 === "string") {
      if (nativeGemini) {
        pdfBytes = decodeBase64(body.coursePdfBase64);
        if (pdfBytes.byteLength > MAX_PDF_BYTES) {
          return jsonResponse(
            {
              error: "PAYLOAD_TOO_LARGE",
              message: "Le PDF dépasse la taille maximale autorisée (20 Mo).",
            },
            413
          );
        }
      } else {
        if (body.coursePdfBase64.length > 2_800_000) {
          return jsonResponse(
            {
              error: "PAYLOAD_TOO_LARGE",
              message:
                "Transférez ce PDF via courseStoragePath (relais Storage zéro-RAM).",
            },
            413
          );
        }
        rawPdfBase64 = body.coursePdfBase64;
      }
      body.coursePdfBase64 = undefined;
    } else if (
      body.courseStoragePath &&
      typeof body.courseStoragePath === "string"
    ) {
      const storagePath = body.courseStoragePath.trim();
      if (storagePath.includes("..")) {
        return jsonResponse(
          { error: "FORBIDDEN", message: "Chemin de fichier invalide." },
          403
        );
      }
      const isTmpBucketPath = storagePath.startsWith("tmp/");
      const isOwnedTmp = storagePath.startsWith(`tmp/${user.userId}/`);
      const isOwnedUserFolder = storagePath.startsWith(`${user.userId}/`);
      if (!isOwnedTmp && !isOwnedUserFolder && !user.isAdmin) {
        return jsonResponse(
          { error: "FORBIDDEN", message: "Accès refusé au fichier temporaire." },
          403
        );
      }
      const targetBucket = isTmpBucketPath ? TMP_COMPILER_BUCKET : STORAGE_BUCKET;
      if (isTmpBucketPath || storagePath.includes("/compiler-tmp/")) {
        tempStorageToDelete = { bucket: targetBucket, path: storagePath };
      }

      if (!nativeGemini) {
        const { data: signed, error: signErr } = await svc.storage
          .from(targetBucket)
          .createSignedUrl(storagePath, 600);
        if (signErr || !signed?.signedUrl) {
          return jsonResponse(
            {
              error: "STORAGE_DOWNLOAD_FAILED",
              message: "Impossible de signer l'accès au PDF dans le stockage.",
            },
            400
          );
        }
        pdfSignedUrl = signed.signedUrl;
      } else {
        const { data: blob, error: dlErr } = await svc.storage
          .from(targetBucket)
          .download(storagePath);
        if (dlErr || !blob) {
          return jsonResponse(
            {
              error: "STORAGE_DOWNLOAD_FAILED",
              message: "Impossible de lire le PDF depuis le stockage.",
            },
            400
          );
        }
        if (blob.size > MAX_PDF_BYTES) {
          return jsonResponse(
            {
              error: "PAYLOAD_TOO_LARGE",
              message: "Le PDF dépasse la taille maximale autorisée (50 Mo).",
            },
            413
          );
        }
        pdfBytes = new Uint8Array(await blob.arrayBuffer());
      }
    } else if (body.courseId && typeof body.courseId === "string") {
      const { data: c } = await svc
        .from("courses")
        .select(
          "id,user_id,title,content,file_path,source_pdf_path,viewer_pdf_path,original_file_path"
        )
        .eq("id", body.courseId)
        .maybeSingle();
      if (!c || (c.user_id !== user.userId && !user.isAdmin)) {
        return jsonResponse(
          { error: "COURSE_NOT_FOUND", message: "Cours introuvable." },
          404
        );
      }
      resolvedTitle = resolvedTitle || String(c.title || "");
      // Charge prioritairement les pages [PAGE N] indexées dans Postgres pour un ancrage fidèle au viewer PDF
      const indexedPages = await tryLoadIndexedCourseText(svc, body.courseId, {
        userId: String(c.user_id),
      });
      if (indexedPages?.text) {
        resolvedCourseText = indexedPages.text;
      } else if (!resolvedCourseText && typeof c.content === "string") {
        resolvedCourseText = c.content;
      }

      // Résout le PDF multimodal depuis source_pdf_path, viewer_pdf_path, file_path ou original_file_path
      const pdfCandidates: Array<{ bucket: string; path: string }> = [];
      const addCandidate = (bucket: string, rawPath: unknown) => {
        if (typeof rawPath !== "string") return;
        const p = rawPath.trim();
        if (!p || p.includes("..") || !/\.pdf$/i.test(p)) return;
        const owned =
          p.startsWith(`${user.userId}/`) ||
          p.startsWith(`tmp/${user.userId}/`) ||
          user.isAdmin;
        if (!owned) return;
        if (!pdfCandidates.some((x) => x.bucket === bucket && x.path === p)) {
          pdfCandidates.push({ bucket, path: p });
        }
      };

      if (typeof c.source_pdf_path === "string" && c.source_pdf_path.trim()) {
        const sp = c.source_pdf_path.trim();
        if (sp.startsWith("tmp/")) {
          addCandidate(TMP_COMPILER_BUCKET, sp);
        } else {
          addCandidate(VIEWER_STORAGE_BUCKET, sp);
          addCandidate(STORAGE_BUCKET, sp);
          addCandidate(ORIGINALS_STORAGE_BUCKET, sp);
        }
      }
      addCandidate(VIEWER_STORAGE_BUCKET, c.viewer_pdf_path);
      addCandidate(STORAGE_BUCKET, c.file_path);
      addCandidate(ORIGINALS_STORAGE_BUCKET, c.original_file_path);

      for (const candidate of pdfCandidates) {
        if (!nativeGemini) {
          const { data: signed } = await svc.storage
            .from(candidate.bucket)
            .createSignedUrl(candidate.path, 600);
          if (signed?.signedUrl) {
            pdfSignedUrl = signed.signedUrl;
            break;
          }
        } else {
          const { data: blob } = await svc.storage
            .from(candidate.bucket)
            .download(candidate.path);
          if (blob && blob.size <= MAX_PDF_BYTES) {
            pdfBytes = new Uint8Array(await blob.arrayBuffer());
            break;
          }
        }
      }
    }

    const hasMultimodalPdf = Boolean(pdfBytes || pdfSignedUrl || rawPdfBase64);
    const hasText = resolvedCourseText.trim().length >= 50;
    if (!hasMultimodalPdf && !hasText) {
      return jsonResponse(
        {
          error: "EMPTY_SOURCE",
          message:
            "Fournissez un PDF valide ou un texte de cours d'au moins 50 caractères.",
        },
        400
      );
    }

    const segmented =
      !hasMultimodalPdf && hasText
        ? segmentRawCourseText(resolvedCourseText)
        : null;
    const groundingSourceText = segmented ? segmented.segmentedText : undefined;

    const wantsNdjson = (req.headers.get("accept") || "")
      .toLowerCase()
      .includes("application/x-ndjson");

    type ProgressEmitter = (step: number, total: number, label: string) => void;
    type PipelineOutcome = { status: number; payload: Record<string, unknown> };

    const executeCompilation = async (
      emitProgress: ProgressEmitter
    ): Promise<PipelineOutcome> => {
      const totalPhases = 5;
      emitProgress(
        1,
        totalPhases,
        "Passe 0 : Analyse du support et extraction des objectifs…"
      );

      const context = await prepareCourseContext({
        model: COMPILER_MODEL,
        systemInstruction: UNIVERSAL_SYSTEM_INSTRUCTION,
        pdfBytes,
        pdfSignedUrl,
        rawPdfBase64,
        courseText:
          segmented?.segmentedText || (hasText ? resolvedCourseText : undefined),
        fileName: body.fileName || resolvedTitle || "cours.pdf",
      });

      try {
      /* ========================================================================
       * PASSE 0 — MANIFESTE UNIVERSEL V3 (9 Archétypes + Bloom + StructureSource)
       * ====================================================================== */
      const hasPredefined =
        Array.isArray(body.predefinedObjectives) &&
        body.predefinedObjectives.length > 0;
      const predefinedHint = hasPredefined
        ? `\nOBJECTIFS FOURNIS PAR L'ÉTUDIANT (structureSource="student_provided_objectives" — conserve leur intitulé verbatim, déduis le cognitiveScope de chaque verbe et mappe leurs références exactes) :\n${body.predefinedObjectives!
            .map((o, i) => `${i + 1}. ${o}`)
            .join("\n")}`
        : "";

      const unitConstraint = segmented
        ? `\nCONTRAINTE SOURCE EXACTE : Ce document comporte exactement ${segmented.totalUnits} unités de type "${segmented.unitLabel}" numérotées [1..${segmented.totalUnits}]. Utilise sourceUnitLabel="${segmented.unitLabel}" et totalSourceUnits=${segmented.totalUnits}.`
        : `\nCONTRAINTE SOURCE : Utilise sourceUnitLabel="Page" et renseigne le nombre exact de pages du PDF dans totalSourceUnits.`;

      const rawManifest = await generateStructuredJson<unknown>({
        model: COMPILER_MODEL,
        systemInstruction: UNIVERSAL_SYSTEM_INSTRUCTION,
        context,
        responseSchema: GEMINI_MANIFEST_SCHEMA_V3,
        temperature: 0.05,
        maxOutputTokens: 8192,
        thinkingBudget: mode === "objectives_verbatim" ? 1024 : undefined,
        stageLabel: "Passe 0 Manifeste V3",
        userPrompt: `Analyse l'intégralité du support de cours et produis son manifeste universel V3 :
- courseTitle : titre académique exact de la leçon.
- discipline : vraie(s) discipline(s) enseignée(s) d'après l'en-tête, les auteurs et le cœur du sujet.${
          body.forcedDiscipline
            ? ` Indice utilisateur : ${body.forcedDiscipline}.`
            : ""
        }
- archetype : choisis l'archétype pédagogique dominant parmi clinical_pathology, morphology_anatomy, fundamental_mechanism, pharmacology_therapeutics, microbiology_parasitology, quantitative_methodology, law_humanities, engineering_cs ou general_academic.
- structureSource : "student_provided_objectives" si fournis par l'étudiant, "verbatim_objectives_slide" si une diapo/section d'objectifs pédagogiques explicites figure dans le support, sinon "canonical_course_plan".
- expectedAxes : 3 à 7 axes structurels réellement attendus pour CE cours (déduits exclusivement du contenu réel du support).
- authors : noms complets des enseignants/auteurs figurant sur le support (sans tronquer ; liste vide si absents).
- objectives : liste ordonnée VERBATIM des objectifs pédagogiques s'ils existent (sinon 4 à 7 sections fidèles au plan canonique du cours), avec pour chacun :
  * cognitiveScope (niveau Bloom déduit du verbe : define_identify, describe_structure, explain_mechanism, classify_compare, diagnose_evaluate, apply_solve)
  * densityProfile (calibrage de densité sans amputation) :
    - "concise_list" : définition pure ou énumération brève ;
    - "exhaustive_criteria" : liste complète de signes, critères de gravité, classifications, sous-types, seuils, examens ou causes ;
    - "diagram_mechanism" : mécanisme causal, voie métabolique, physiologie ou schéma à restituer étape par étape ;
    - "comparative_matrix" : comparaison structurée de formes, pathologies, concepts ou protocoles nécessitant un tableau fidèle.
  * mappedRefs : TOUTES les références sources principales de cet objectif, schémas et tableaux inclus.
  * peripheralRefs : pour l'Objectif 1, inclus les pages introductives essentielles du cours (définition, cadre général, épidémiologie ou principes de base) si aucun objectif ne les couvre explicitement ; pour les autres objectifs, liste uniquement d'éventuelles pages de contexte direct (sinon []).${unitConstraint}${predefinedHint}`,
      });

      const parsedManifest = CourseManifestV3Schema.parse(rawManifest);
      const effectiveTotalUnits = segmented
        ? segmented.totalUnits
        : parsedManifest.totalSourceUnits;
      // Garantit des numéros d'objectifs strictement uniques (1..N) dès la Passe 0
      const seenManifestTitles = new Set<string>();
      const uniqueManifestObjectives = parsedManifest.objectives
        .filter((o) => {
          const norm = o.verbatimTitle.toLowerCase().trim();
          if (!norm || seenManifestTitles.has(norm)) return false;
          seenManifestTitles.add(norm);
          return true;
        })
        .map((o, idx) => {
          const validRefs = o.mappedRefs.filter(
            (r) => r >= 1 && r <= effectiveTotalUnits
          );
          const validPeripheral = (o.peripheralRefs || []).filter(
            (r) => r >= 1 && r <= effectiveTotalUnits
          );
          return {
            ...o,
            objectiveNumber: idx + 1,
            mappedRefs: validRefs.length > 0 ? validRefs : [1],
            peripheralRefs: validPeripheral,
          };
        });
      const manifest: CourseManifestV3 = {
        ...parsedManifest,
        sourceUnitLabel: segmented
          ? segmented.unitLabel
          : parsedManifest.sourceUnitLabel,
        totalSourceUnits: effectiveTotalUnits,
        objectives: uniqueManifestObjectives,
      };

      const batchSize = manifest.objectives.length > 8 ? 3 : 2;
      const objectiveBatches = chunkArray(manifest.objectives, batchSize);

      /* ========================================================================
       * BRANCHE A — MODE 1 (objectives_verbatim) — SIMPLIFIÉ & 100 % UNIVERSEL
       * Passe 1 : Résumé simple, direct, sans sur-découpage + sourceAnchors multi-diapos
       * Passe 2 : "Au-delà des diapositives" (beyondSlidesInsights, sans répétition)
       * ====================================================================== */
      if (mode === "objectives_verbatim") {
        emitProgress(
          2,
          totalPhases,
          `Partie 1 : Compilation simple et fidèle des objectifs (${manifest.objectives.length} objectifs)…`
        );

        const compressionDirective = computeCompressionDirective(
          groundingSourceText,
          manifest.totalSourceUnits,
          manifest.objectives.length
        );

        const DENSITY_GUIDANCE: Record<string, string> = {
          concise_list:
            'SIMPLE & DIRECT : Si l\'objectif demande de définir, écris la définition exacte en `presentationMode: "prose"` (1 à 3 phrases naturelles continues, `outlineItems: []`, `children: []`). Si l\'objectif demande de citer, passe directement en `presentationMode: "outline"` (`outlineItems` clairs, `statement: ""`). Ajoute au plus 1 bloc `context_recall` bref si `peripheralRefs` apporte un cadrage essentiel.',
          exhaustive_criteria:
            'PLAN HIÉRARCHISÉ 2 NIVEAUX, ZÉRO CRITÈRE OMIS : Utilise `presentationMode: "outline"` avec `outlineItems` (`lead` + `text` + `subItems` si une catégorie se subdivise), `statement: ""` et `children: []`, en conservant 100 % des critères, paramètres, sous-types, seuils ou causes présents sur les pages mappées.',
          diagram_mechanism:
            'MÉCANISME / SCHÉMA FIDÈLE : Analyse attentivement les pages et schémas-images mappés. Restitue la chaîne causale étape par étape en `presentationMode: "outline"` (1 item par étape clé avec `subItems` si nécessaire) ou en prose fluide courte si linéaire, SANS recycler de sections hors sujet.',
          comparative_matrix:
            'TABLEAU PROPRE & COMPLET : Utilise `presentationMode: "table"` (`outlineItems: []`, `children: []`, `statement: ""` ou 1 courte phrase de cadrage ≤ 15 mots) couvrant toutes les catégories/paramètres discriminants des pages mappées. Ne répète JAMAIS le tableau en puces.',
        };

        const compileMode1Batch = async (
          batch: CourseManifestV3["objectives"],
          correctionNote?: string
        ) => {
          const batchNums = batch.map((o) => o.objectiveNumber).join(",");
          const hasDiagramHeavy = batch.some(
            (o) =>
              o.densityProfile === "diagram_mechanism" ||
              o.cognitiveScope === "explain_mechanism"
          );
          const batchSpec = batch
            .map((o) => {
              const profile = o.densityProfile || "exhaustive_criteria";
              const periph =
                o.peripheralRefs && o.peripheralRefs.length > 0
                  ? ` | Contexte optionnel : ${manifest.sourceUnitLabel}s [${o.peripheralRefs.join(", ")}]`
                  : "";
              return `- Objectif ${o.objectiveNumber} [${profile}] : "${o.verbatimTitle}" → ${manifest.sourceUnitLabel}s : [${o.mappedRefs.join(
                ", "
              )}]${periph}\n  Mode de rédaction : ${
                DENSITY_GUIDANCE[profile] ||
                DENSITY_GUIDANCE.exhaustive_criteria
              }`;
            })
            .join("\n");

          const rawBatch = await generateStructuredJson<unknown>({
            model: COMPILER_MODEL,
            systemInstruction: UNIVERSAL_SYSTEM_INSTRUCTION,
            context,
            responseSchema: GEMINI_MODE1_BATCH_SCHEMA_V31,
            temperature: 0.1,
            maxOutputTokens: 12288,
            thinkingBudget: hasDiagramHeavy ? 2048 : 512,
            stageLabel: `Mode 1 Partie 1 — Objectifs ${batchNums}`,
            userPrompt: `MODE 1 — PARTIE 1 : RÉSUMÉ STRUCTURÉ, LISIBLE ET FIDÈLE POUR "${manifest.courseTitle}" (${manifest.discipline} · ${manifest.archetype}) — ZÉRO JARGON D'ANNALES/QCM.
AXES DU COURS : ${manifest.expectedAxes.join(" · ")}.
${compressionDirective}

OBJECTIFS À RÉSUMER (EXCLUSIVEMENT LES NUMÉROS [${batchNums}]) :
${batchSpec}

ARBITRAGE STRICT DU FORMAT PAR BLOC (UNIVERSEL — TOUTES MATIÈRES) :
Choisis EXACTEMENT UNE forme dominante par bloc (\`presentationMode\`), jamais deux à la fois :
1. \`presentationMode: "prose"\` (1 à 3 phrases naturelles continues, \`outlineItems: []\`, \`children: []\`) :
   - À utiliser UNIQUEMENT pour une définition directe, un cadrage bref ou une règle simple qui se lit naturellement en un paragraphe court.
   - INTERDICTION d'écraser une énumération ou plusieurs catégories ("-A : ... -B : ... -C : ...") dans un paragraphe.
2. \`presentationMode: "outline"\` (\`outlineItems\` à 1 ou 2 niveaux, \`children: []\`) :
   - À utiliser dès qu'un bloc comporte ≥ 3 éléments, catégories, étapes, critères, modalités ou sous-parties.
   - Niveau 1 (\`lead\` + \`text\`) = idée ou catégorie principale (ex. \`lead: "Phase de début"\`, \`text: "..."\`).
   - Niveau 2 (\`subItems\`) = sous-détails d'une catégorie quand elle se subdivise en plusieurs points distincts (évite les pavés illisibles).
   - Laisse \`statement: ""\` (ou 1 courte phrase de cadrage ≤ 15 mots qui NE répète AUCUN mot des \`outlineItems\`).
3. \`presentationMode: "table"\` (\`table\` complet, \`outlineItems: []\`, \`children: []\`) :
   - À utiliser pour comparer plusieurs catégories/entités selon des critères communs.
   - Remplis TOUTES les cellules d'après les règles générales du support (ne laisse jamais une cellule vide par oubli ; utilise « — » uniquement si non applicable).
   - CLOISONNEMENT DES COLONNES : n'ajoute JAMAIS une colonne appartenant à un autre objectif (ex. ne mets pas une colonne d'application/protocole dans un objectif dédié à l'identification/classification si un objectif ultérieur traite déjà de cette application).

AUTRES RÈGLES STRICTES :
- FONDAMENTAUX DU COURS : si l'Objectif 1 possède des \`peripheralRefs\` (définition, cadre, épidémiologie ou principes de base absents des autres objectifs), ajoute 1 bloc \`role="context_recall"\` bref (2–3 lignes) pour ne jamais perdre l'introduction du cours.
- ZÉRO REDONDANCE : ne répète jamais le même fait entre \`statement\` et \`outlineItems\`, ni entre deux objectifs. Utilise \`role="comparison_or_differential"\` (jamais \`pitfall_or_exception\`) pour une comparaison ou distinction.
- TITRES EN CASSE DE PHRASE : zéro titre tout en MAJUSCULES, zéro phrase d'annonce vide, ne répète pas « Rappel de contexte : » ni « Piège : » dans \`title\`, et zéro bloc Q/R (\`active_recall\`).
- NOTATION & ANCRAGE MULTI-DIAPOSITIVES : utilise Unicode clair (↑, ↓, ≤, ≥, →, α, β — jamais de LaTeX brut), respecte le sens exact de chaque abréviation du support, fournis \`sourceRefs\`, 1 à 4 \`anchorKeywords\` littéraux et 1 à 4 \`sourceAnchors\` (\`{ page, quote }\` dans [1..${manifest.totalSourceUnits}], \`quote\` = court extrait littéral de 4 à 12 mots exacts du support) par bloc.${
              correctionNote
                ? `\n\nCORRECTION OBLIGATOIRE SUITE AU CONTRÔLE QUALITÉ :\n${correctionNote}`
                : ""
            }`,
          });

          const parsed = Mode1BatchCompilationSchema.parse(rawBatch);
          const allowedNumbers = new Set(batch.map((o) => o.objectiveNumber));
          const scopedByNum = new Map<number, (typeof parsed.objectives)[number]>();
          for (const obj of parsed.objectives) {
            if (!allowedNumbers.has(obj.objectiveNumber)) continue;
            const prev = scopedByNum.get(obj.objectiveNumber);
            if (!prev || obj.blocks.length > prev.blocks.length) {
              scopedByNum.set(obj.objectiveNumber, obj);
            }
          }
          const scopedObjectives =
            scopedByNum.size > 0
              ? Array.from(scopedByNum.values())
              : parsed.objectives.slice(0, batch.length);

          return {
            objectives: scopedObjectives.map((obj) => {
              const mObj = manifest.objectives.find(
                (m) => m.objectiveNumber === obj.objectiveNumber
              );
              const safeMapped =
                obj.mappedRefs.length > 0
                  ? obj.mappedRefs
                  : mObj?.mappedRefs || [1];
              const usedBlockIds = new Set<string>();
              return {
                ...obj,
                densityProfile: obj.densityProfile || mObj?.densityProfile,
                mappedRefs: safeMapped,
                blocks: obj.blocks.map((b, bIdx) => {
                  const candidateId =
                    b.id === "rem-block" || usedBlockIds.has(b.id)
                      ? `m1-obj${obj.objectiveNumber}-b${bIdx + 1}`
                      : b.id;
                  const uniqueId = usedBlockIds.has(candidateId)
                    ? `${candidateId}-${bIdx + 1}`
                    : candidateId;
                  usedBlockIds.add(uniqueId);
                  const anchorPages = (b.sourceAnchors || [])
                    .map((a) => a.page)
                    .filter((p) => p >= 1 && p <= manifest.totalSourceUnits);
                  const mergedRefs = Array.from(
                    new Set([...b.sourceRefs, ...anchorPages])
                  )
                    .filter((r) => r >= 1 && r <= manifest.totalSourceUnits)
                    .sort((a, bPage) => a - bPage);
                  return {
                    ...b,
                    id: uniqueId,
                    sourceRefs:
                      mergedRefs.length > 0
                        ? mergedRefs
                        : safeMapped.slice(0, 2),
                  };
                }),
              };
            }),
          };
        };

        const compileAndValidateMode1Batch = async (
          batch: CourseManifestV3["objectives"]
        ) => {
          const firstPass = await compileMode1Batch(batch);
          const cleanedFirst = cleanMode1ObjectiveGroups(
            firstPass.objectives,
            manifest.totalSourceUnits
          );
          const violations = validateObjectiveBatchUniversal(
            cleanedFirst,
            manifest.totalSourceUnits,
            groundingSourceText,
            { forbidExamJargon: true }
          );
          if (violations.length === 0) return { objectives: cleanedFirst };
          const feedback = violations
            .map((v) => `- [${v.code}] ${v.detail}`)
            .join("\n");
          const retryPass = await compileMode1Batch(batch, feedback);
          return {
            objectives: cleanMode1ObjectiveGroups(
              retryPass.objectives,
              manifest.totalSourceUnits
            ),
          };
        };

        const batchResults = await mapWithConcurrency(
          objectiveBatches,
          3,
          async (batch) => {
            try {
              return await compileAndValidateMode1Batch(batch);
            } catch (err) {
              const isLengthCut =
                err instanceof CompilerAiError &&
                err.code === "INVALID_JSON_OUTPUT" &&
                batch.length > 1;
              if (!isLengthCut) throw err;

              const singles = await mapWithConcurrency(batch, 2, (singleObj) =>
                compileAndValidateMode1Batch([singleObj])
              );
              return {
                objectives: singles.flatMap((s) => s.objectives),
              };
            }
          }
        );

        const dedupedMode1Map = new Map<number, Mode1ObjectiveGroup>();
        for (const obj of batchResults.flatMap((r) => r.objectives)) {
          const prev = dedupedMode1Map.get(obj.objectiveNumber);
          if (!prev || obj.blocks.length > prev.blocks.length) {
            dedupedMode1Map.set(obj.objectiveNumber, obj);
          }
        }
        const allObjectives: Mode1ObjectiveGroup[] = cleanMode1ObjectiveGroups(
          Array.from(dedupedMode1Map.values()).sort(
            (a, b) => a.objectiveNumber - b.objectiveNumber
          ),
          manifest.totalSourceUnits
        );

        // Court-circuit précoce : ne jamais payer la Passe 2 si la Partie 1 échoue déjà au Quality Gate
        const part1Violations = validateObjectiveBatchUniversal(
          allObjectives,
          manifest.totalSourceUnits,
          groundingSourceText,
          { forbidExamJargon: true }
        );
        if (part1Violations.length > 0) {
          await logDiagnostic({
            function_name: "summary-compiler",
            user_id: userId,
            status: 422,
            duration_ms: Date.now() - t0,
            request_payload: {
              mode,
              archetype: manifest.archetype,
              model: COMPILER_MODEL,
            },
            response_payload: { ok: false, violations: part1Violations },
          });
          return {
            status: 422,
            payload: {
              error: "QUALITY_GATE_FAILED",
              message:
                "La synthèse Mode 1 (Partie 1) n'a pas passé le contrôle qualité universel.",
              violations: part1Violations,
            },
          };
        }

        /* --------------------------------------------------------------------
         * PASSE 2 (MODE 1) — "AU-DELÀ DES DIAPOSITIVES" (beyondSlidesInsights)
         * Génère 3 à 7 éclairages de profondeur sans jamais répéter la Partie 1.
         * Plafonné à 2 tentatives max ; dégradation gracieuse sans casser Partie 1.
         * ------------------------------------------------------------------ */
        emitProgress(
          3,
          totalPhases,
          "Partie 2 : Éclairages profonds « Au-delà des diapositives »…"
        );

        const part1Digest = buildCompactPart1Digest(allObjectives);

        const runPart2Pass = async (
          correctionNote?: string,
          thinkingBudgetOverride?: number
        ): Promise<BeyondSlidesInsight[]> => {
          const rawPart2 = await generateStructuredJson<unknown>({
            model: COMPILER_MODEL,
            systemInstruction: UNIVERSAL_SYSTEM_INSTRUCTION,
            context,
            responseSchema: GEMINI_MODE1_PART2_SCHEMA,
            temperature: 0.25,
            maxOutputTokens: 8192,
            thinkingBudget: thinkingBudgetOverride ?? 2560,
            stageLabel: "Mode 1 Partie 2 — Au-delà des diapositives",
            userPrompt: `MODE 1 — PARTIE 2 : « AU-DELÀ DES DIAPOSITIVES — CE QUE LE COURS N'EXPLICITE PAS »
Cours : "${manifest.courseTitle}" (${manifest.discipline} · archétype : ${manifest.archetype})

CE QUI EST DÉJÀ COUVERT EN PARTIE 1 (INTERDICTION ABSOLUE DE LE RÉPÉTER) :
${part1Digest}

Produis 3 à 7 cartes approfondies (longueur libre et pédagogique dans \`whyItMatters\`, zéro paraphrase de la Partie 1) parmi les 4 catégories universelles :
- \`implicit_mechanism\` : le « pourquoi » sous-jacent qu'une page affirme sans détailler (ou la logique implicite d'un schéma).
- \`hidden_trap\` : confusion fréquente, faux ami ou piège technique/conceptuel qu'un étudiant ne devine pas seul.
- \`practical_reflex\` : réflexe pratique d'application propre à la discipline du cours.
- \`missing_bridge\` : lien transversal reliant plusieurs sections du cours en un raisonnement unifié.

CONTRAINTES STRICTES :
1. ZÉRO RÉPÉTITION de la Partie 1 et ne contredis jamais la doctrine du support.
2. Ajoute un \`practicalTakeaway\` court et actionnable (1 à 2 phrases).
3. ZÉRO JARGON D'ANNALES/QCM (interdiction d'écrire "tombé aux annales", "probabilité de sortie", "censure", "groupage").
4. ANCRAGE PROPRE : \`relatedObjectiveNumbers\` dans [1..${allObjectives.length}], \`sourceRefs\` valides dans [1..${manifest.totalSourceUnits}], notation Unicode sans LaTeX brut, titres en casse de phrase.${
              correctionNote
                ? `\n\nCORRECTION OBLIGATOIRE :\n${correctionNote}`
                : ""
            }`,
          });

          const parsed = Mode1Part2Schema.parse(rawPart2);
          const validObjNums = new Set(
            allObjectives.map((o) => o.objectiveNumber)
          );
          const usedInsightIds = new Set<string>();
          return parsed.beyondSlidesInsights
            .map((ins, idx) => {
              const candidateId =
                ins.id === "insight-item" || usedInsightIds.has(ins.id)
                  ? `m1-ins-${idx + 1}`
                  : ins.id;
              const uniqueId = usedInsightIds.has(candidateId)
                ? `${candidateId}-${idx + 1}`
                : candidateId;
              usedInsightIds.add(uniqueId);
              return {
                ...ins,
                id: uniqueId,
                title: ins.title
                  .replace(/^(?:pi[èe]ge|attention|r[ée]flexe)\s*[:—–-]\s*/i, "")
                  .trim() || ins.title.trim(),
                relatedObjectiveNumbers: ins.relatedObjectiveNumbers.filter((n) =>
                  validObjNums.has(n)
                ),
                sourceRefs: ins.sourceRefs.filter(
                  (r) => r >= 1 && r <= manifest.totalSourceUnits
                ),
              };
            })
            .filter((ins, idx, arr) => {
              const key = ins.title.toLowerCase().slice(0, 40);
              return (
                arr.findIndex((x) => x.title.toLowerCase().slice(0, 40) === key) ===
                idx
              );
            })
            .slice(0, 7);
        };

        let beyondSlidesInsights: BeyondSlidesInsight[] = [];
        let part2Status: "ok" | "skipped_upstream_error" = "ok";
        let part2Feedback: string | undefined;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const candidate = await runPart2Pass(
              part2Feedback,
              attempt === 1 ? 2560 : 1024
            );
            const p2Violations = validateBeyondSlidesInsights(
              candidate,
              manifest.totalSourceUnits
            );
            if (candidate.length > 0 && p2Violations.length === 0) {
              beyondSlidesInsights = candidate;
              part2Status = "ok";
              break;
            }
            if (attempt === 1) {
              part2Feedback =
                p2Violations.length > 0
                  ? p2Violations.map((v) => `- [${v.code}] ${v.detail}`).join("\n")
                  : "Produis au moins 3 fiches concrètes d'éclairage beyondSlidesInsights sans répéter la Partie 1.";
              continue;
            }
            // Tentative 2 : conserver uniquement les fiches valides
            beyondSlidesInsights = candidate.filter(
              (ins) =>
                validateBeyondSlidesInsights([ins], manifest.totalSourceUnits)
                  .length === 0
            );
            part2Status =
              beyondSlidesInsights.length > 0 ? "ok" : "skipped_upstream_error";
          } catch (err) {
            console.warn(
              `[summary-compiler] Passe 2 Mode 1 tentative ${attempt}/2 échouée :`,
              err instanceof Error ? err.message : String(err)
            );
            if (attempt === 2) {
              beyondSlidesInsights = [];
              part2Status = "skipped_upstream_error";
            }
          }
        }

        const compiledDoc: CompiledSummaryDocumentV3 =
          CompiledSummaryDocumentV3Schema.parse({
            schemaVersion: "rem-v3-dual",
            mode: "objectives_verbatim",
            structureSource: manifest.structureSource,
            courseTitle: resolvedTitle || manifest.courseTitle,
            discipline: manifest.discipline,
            archetype: manifest.archetype,
            authors: manifest.authors,
            sourceUnitLabel: manifest.sourceUnitLabel,
            totalSourceUnits: manifest.totalSourceUnits,
            objectives: allObjectives,
            courseNuances: [],
            beyondSlidesInsights,
          });

        emitProgress(
          4,
          totalPhases,
          "Contrôle qualité universel anti-amputation & anti-hallucination…"
        );
        const finalViolations = validateCompiledSummaryV3(
          compiledDoc,
          0,
          groundingSourceText
        );
        if (finalViolations.length > 0) {
          await logDiagnostic({
            function_name: "summary-compiler",
            user_id: userId,
            status: 422,
            duration_ms: Date.now() - t0,
            request_payload: {
              mode,
              archetype: compiledDoc.archetype,
              model: COMPILER_MODEL,
            },
            response_payload: { ok: false, violations: finalViolations },
          });
          return {
            status: 422,
            payload: {
              error: "QUALITY_GATE_FAILED",
              message:
                "La synthèse Mode 1 n'a pas passé le contrôle qualité universel.",
              violations: finalViolations,
            },
          };
        }

        return {
          status: 200,
          payload: {
            ok: true,
            document: compiledDoc,
            meta: {
              schemaVersion: "rem-v3-dual",
              mode: "objectives_verbatim",
              model: COMPILER_MODEL,
              archetype: compiledDoc.archetype,
              usedMultimodalPdf: hasMultimodalPdf,
              usedExplicitCache: Boolean(context.cacheName),
              objectivesCount: compiledDoc.objectives.length,
              part2Status,
              part2Count: beyondSlidesInsights.length,
              ms: Date.now() - t0,
            },
          },
        };
      }

      /* ========================================================================
       * BRANCHE B — MODE 2 (drive_objective_strategy)
       * Passe 1 : Forensique 100 % du cours (objectifs + hors-objectifs)
       * Passe 2 : Compilation Rem + Blocs Hors-Objectifs tombés aux annales
       * Passe 3 : Arsenal Jour J (Matrice + Pièges + Démarche Opérationnelle)
       * ====================================================================== */
      const validExams = (
        Array.isArray(body.examFiles) ? body.examFiles : []
      ).filter(
        (e) => e && typeof e.content === "string" && e.content.trim().length > 30
      );
      const scannedExamNames = validExams.map(
        (e, idx) => e.fileName || `Annale_${idx + 1}`
      );

      let examForensics: RealExamForensics = { status: "no_exams_provided" };

      if (validExams.length > 0) {
        emitProgress(
          2,
          totalPhases,
          `Passe 1 : Audit forensique sur 100 % du cours (${validExams.length} annale${validExams.length > 1 ? "s" : ""})…`
        );
        const auditExamSubset = async (
          subset: Array<{ fileName: string; content: string }>,
          subsetLabel: string
        ) => {
          const subsetNames = subset.map((e, i) => e.fileName || `Annale_${i + 1}`);
          const examsBlob = subset
            .map(
              (e, i) =>
                `=== ANNALE ${i + 1} : ${subsetNames[i]} ===\n${e.content.slice(
                  0,
                  45000
                )}`
            )
            .join("\n\n");

          const rawJson = await generateStructuredJson<unknown>({
            model: COMPILER_MODEL,
            systemInstruction: UNIVERSAL_SYSTEM_INSTRUCTION,
            context,
            responseSchema: GEMINI_MODE2_FORENSICS_SCHEMA,
            temperature: 0.05,
            maxOutputTokens: 16384,
            stageLabel: `Mode 2 Passe 1 Forensique (${subsetLabel})`,
            userPrompt: `PASSE FORENSIQUE INTÉGRALE — Audite TOUTES les annales ci-dessous face à L'ENSEMBLE DU COURS "${manifest.courseTitle}" (${manifest.discipline}), PAS SEULEMENT ses objectifs officiels.

OBJECTIFS OFFICIELS DU COURS :
${manifest.objectives
  .map(
    (o) =>
      `${o.objectiveNumber}. ${o.verbatimTitle} (${manifest.sourceUnitLabel}s [${o.mappedRefs.join(
        ", "
      )}])`
  )
  .join("\n")}

ANNALES FOURNIES :
${examsBlob}

RÈGLES STRICTES D'AUDIT SUR 100 % DE CE COURS (ET EXCLUSION ABSOLUE DU HORS-COURS) :
1. DISTINGUE STRICTEMENT 3 CAS pour chaque question des annales :
   - CAS A — OBJECTIF OFFICIEL DE CE COURS : la question porte sur l'un des objectifs 1..${manifest.objectives.length} ci-dessus → INCLURE avec coverageScope="objective", objectiveNumber=k, courseSectionLabel="Objectif k".
   - CAS B — HORS-OBJECTIFS MAIS ENSEIGNÉ DANS CE COURS : la question porte sur une notion EXPLICITEMENT écrite dans CE support (ex. Introduction, Définition, Historique, Épidémiologie, Génétique, Physiopathologie, Fondamentaux, Annexe de CE support) mais hors des objectifs officiels → INCLURE avec coverageScope="outside_objectives" (sans objectiveNumber), courseSectionLabel="[Nom court de la section du cours]" ET OBLIGATOIREMENT au moins 1 sourceRefs réel dans [1..${manifest.totalSourceUnits}] où cette notion figure dans CE support.
   - CAS C — HORS-COURS (AUTRE LEÇON DES ANNALES → IGNORER TOTALEMENT) : les annales d'une matière couvrent plusieurs cours du semestre. Si une question porte sur une autre pathologie, un autre chapitre ou un sujet ABSENT de CE support, IGNORE-LA TOTALEMENT. INTERDICTION ABSOLUE d'inclure une question hors-cours dans questionLedger, même sous prétexte de « diagnostic différentiel ».
2. Remplis UNIQUEMENT questionLedger (1 entrée concise par question concordante — le serveur calcule les agrégats automatiquement) :
   - Vérifie rigoureusement le thème de la question face aux ${manifest.sourceUnitLabel.toLowerCase()}s du cours : ne range JAMAIS une question d'application/résolution dans un objectif de définition ou d'identification, ni une question de description/sémiologie dans un autre objectif par commodité.
   - Cite le nom exact du fichier et le numéro de question dans examRef (ex: "${subsetNames[0]} Q12").
   - Indique sourceRefs en tableau d'entiers purs dans [1..${manifest.totalSourceUnits}] (ex: [12, 13]). Pour coverageScope="outside_objectives", sourceRefs ne doit JAMAIS être vide (sinon la question est hors-cours et doit être ignorée).
   - CONCISION OBLIGATOIRE : rédige topicLabel (≤ 8 mots), testedAngle (1 phrase factuelle ≤ 22 mots) et realDistractor (1 phrase factuelle ≤ 22 mots, ou "" si absent).
3. Identifie les formats réels d'épreuve détectés dans detectedFormats. Si AUCUNE question ne porte sur CE cours, renvoie hasMatches=false et questionLedger=[].`,
          });

          return RawForensicsPassSchema.parse(rawJson);
        };

        // Si > 2 fichiers d'annales, découpage parallèle par paquets de 2 (et fallback 1 fichier sur troncature)
        const examChunks = chunkArray(validExams, 2);
        const partialAudits = await mapWithConcurrency(
          examChunks,
          3,
          async (chunk, cIdx) => {
            try {
              return await auditExamSubset(chunk, `lot ${cIdx + 1}/${examChunks.length}`);
            } catch (err) {
              const isCut =
                err instanceof CompilerAiError &&
                err.code === "INVALID_JSON_OUTPUT" &&
                chunk.length > 1;
              if (!isCut) throw err;
              const singles = await mapWithConcurrency(
                chunk,
                2,
                (singleExam, sIdx) =>
                  auditExamSubset([singleExam], singleExam.fileName || `fichier ${sIdx + 1}`)
              );
              return {
                hasMatches: singles.some((s) => s.hasMatches),
                detectedFormats: Array.from(
                  new Set(singles.flatMap((s) => s.detectedFormats))
                ),
                matchedQuestionsCount: singles.reduce(
                  (acc, s) => acc + s.questionLedger.length,
                  0
                ),
                reasonIfNoMatch:
                  singles.find((s) => s.reasonIfNoMatch)?.reasonIfNoMatch || "",
                questionLedger: singles.flatMap((s) => s.questionLedger),
                objectiveHits: [],
                outsideObjectiveHits: [],
              };
            }
          }
        );

        const mergedLedger = partialAudits
          .flatMap((p) => p.questionLedger)
          .filter(
            (q, idx, arr) =>
              arr.findIndex(
                (x) =>
                  x.examRef.toLowerCase().trim() === q.examRef.toLowerCase().trim() &&
                  x.topicLabel.toLowerCase().trim() === q.topicLabel.toLowerCase().trim()
              ) === idx
          );

        const mergedRawForensics = RawForensicsPassSchema.parse({
          hasMatches: partialAudits.some((p) => p.hasMatches) && mergedLedger.length > 0,
          detectedFormats: Array.from(
            new Set(partialAudits.flatMap((p) => p.detectedFormats))
          ),
          matchedQuestionsCount: mergedLedger.length,
          reasonIfNoMatch:
            partialAudits.find((p) => p.reasonIfNoMatch)?.reasonIfNoMatch || "",
          questionLedger: mergedLedger,
          objectiveHits: [],
          outsideObjectiveHits: [],
        });

        examForensics = buildDeterministicExamForensics(
          mergedRawForensics,
          manifest,
          scannedExamNames
        );
      }

      // Helper déterministe : statut de rendement exact par objectif
      const getObjectiveForensicsInfo = (objectiveNumber: number) => {
        if (examForensics.status === "no_exams_provided") {
          return {
            yieldStatus: "no_exams_provided" as const,
            examHitsCount: 0,
            hit: undefined,
          };
        }
        if (examForensics.status === "no_matching_questions") {
          return {
            yieldStatus: "untested_in_provided_exams" as const,
            examHitsCount: 0,
            hit: undefined,
          };
        }
        const hit = examForensics.objectiveHits.find(
          (h) => h.objectiveNumber === objectiveNumber
        );
        const count = hit?.exactMatches || 0;
        const yieldStatus =
          count >= 2
            ? ("proven_high_yield" as const)
            : count === 1
            ? ("proven_tested" as const)
            : ("untested_in_provided_exams" as const);
        return { yieldStatus, examHitsCount: count, hit };
      };

      /* --- PASSE 2 MODE 2 : Compilation des objectifs + blocs hors-objectifs --- */
      const outsideHitsCount =
        examForensics.status === "matched"
          ? examForensics.outsideObjectiveHits.length
          : 0;
      emitProgress(
        3,
        totalPhases,
        `Passe 2 : Compilation des ${manifest.objectives.length} objectifs${
          outsideHitsCount > 0
            ? ` + ${outsideHitsCount} point(s) hors-objectifs`
            : ""
        }…`
      );
      const compileMode2Batch = async (
        batch: CourseManifestV3["objectives"],
        correctionNote?: string
      ) => {
        const batchNums = batch.map((o) => o.objectiveNumber).join(",");
        const batchSpec = batch
          .map((o) => {
            const info = getObjectiveForensicsInfo(o.objectiveNumber);
            const forensicSummary =
              info.hit && info.examHitsCount > 0
                ? ` | ANNALES VÉRIFIÉES (${info.examHitsCount}× : ${info.hit.citedExams.join(
                    ", "
                  )}) — Angles : ${info.hit.testedAngles.join(
                    " ; "
                  )}${
                    info.hit.realDistractors.length > 0
                      ? ` — Distracteurs : ${info.hit.realDistractors.join(" ; ")}`
                      : ""
                  }`
                : examForensics.status === "no_exams_provided"
                ? " | Aucune annale importée (examHits=[])"
                : " | 0 occurrence dans les annales fournies (examHits=[])";
            return `- Objectif ${o.objectiveNumber} [yieldStatus=${info.yieldStatus}, examHitsCount=${info.examHitsCount}] : "${o.verbatimTitle}" → ${manifest.sourceUnitLabel}s prioritaires : [${o.mappedRefs.join(
              ", "
            )}]${forensicSummary}`;
          })
          .join("\n");

        const rawBatch = await generateStructuredJson<unknown>({
          model: COMPILER_MODEL,
          systemInstruction: UNIVERSAL_SYSTEM_INSTRUCTION,
          context,
          responseSchema: GEMINI_MODE2_BATCH_SCHEMA,
          temperature: 0.1,
          maxOutputTokens: 16384,
          stageLabel: `Mode 2 Passe 2 Objectifs ${batchNums}`,
          userPrompt: `MODE 2 — COMPILATION STRATÉGIQUE ANCRÉE SUR LES ANNALES VÉRIFIÉES.
Compile UNIQUEMENT les objectifs suivants du cours "${manifest.courseTitle}" (${manifest.discipline} — archétype : ${manifest.archetype}).
AXES STRUCTURELS PROPRES À CE COURS : ${manifest.expectedAxes.join(" · ")}.

OBJECTIFS À COMPILER :
${batchSpec}

CONSIGNES STRICTES :
1. Cloisonnement strict : compile EXCLUSIVEMENT les objectifs numérotés [${batchNums}] ci-dessus (INTERDICTION d'inclure tout autre objectif du cours dans le JSON de ce lot). Densité chirurgicale (3 à 6 blocs denses par objectif, sous-puces atomiques max 8, tableau structuré dès qu'il y a critères/seuils/comparaison/protocole, + 1 bloc role="active_recall" par objectif).
2. Mise en lumière factuelle : pour un objectif ayant des annales vérifiées, renseigne examHits sur les blocs précis qui répondent à ces questions (en citant uniquement les examRef vérifiés ci-dessus). Pour tout objectif sans occurrence dans les annales, laisse examHits=[] (n'invente JAMAIS de référence).
3. Ancrage obligatoire : sourceRefs dans [1..${manifest.totalSourceUnits}] et 1 à 4 anchorKeywords littéraux du support. Zéro LaTeX brut.${
            correctionNote
              ? `\n\nCORRECTION OBLIGATOIRE SUITE AU CONTRÔLE QUALITÉ :\n${correctionNote}`
              : ""
          }`,
        });

        const parsed = Mode2BatchCompilationSchema.parse(rawBatch);
        const allowedNumbers = new Set(batch.map((o) => o.objectiveNumber));
        const scopedByNum = new Map<number, (typeof parsed.objectives)[number]>();
        for (const obj of parsed.objectives) {
          if (!allowedNumbers.has(obj.objectiveNumber)) continue;
          const prev = scopedByNum.get(obj.objectiveNumber);
          if (!prev || obj.blocks.length > prev.blocks.length) {
            scopedByNum.set(obj.objectiveNumber, obj);
          }
        }
        const scopedObjectives =
          scopedByNum.size > 0
            ? Array.from(scopedByNum.values())
            : parsed.objectives.slice(0, batch.length);

        // Garde déterministe : imposer yieldStatus, examHitsCount, bloquer tout examHit inventé et compléter sourceRefs vides depuis le manifeste
        return {
          objectives: scopedObjectives.map((obj) => {
            const info = getObjectiveForensicsInfo(obj.objectiveNumber);
            const mObj = manifest.objectives.find(
              (m) => m.objectiveNumber === obj.objectiveNumber
            );
            const safeMapped =
              obj.mappedRefs.length > 0
                ? obj.mappedRefs
                : mObj?.mappedRefs || [1];
            return {
              ...obj,
              mappedRefs: safeMapped,
              yieldStatus: info.yieldStatus,
              examHitsCount: info.examHitsCount,
              blocks: obj.blocks.map((b, bIdx) => ({
                ...b,
                id:
                  b.id === "rem-block"
                    ? `m2-obj${obj.objectiveNumber}-b${bIdx + 1}`
                    : b.id,
                sourceRefs:
                  b.sourceRefs.length > 0
                    ? b.sourceRefs
                    : safeMapped.slice(0, 2),
                examHits: info.examHitsCount > 0 ? b.examHits : [],
              })),
            };
          }),
        };
      };

      const compileAndValidateMode2Batch = async (
        batch: CourseManifestV3["objectives"]
      ) => {
        const firstPass = await compileMode2Batch(batch);
        const violations = validateObjectiveBatchUniversal(
          firstPass.objectives,
          manifest.totalSourceUnits,
          groundingSourceText
        );
        if (violations.length === 0) return firstPass;
        const feedback = violations
          .map((v) => `- [${v.code}] ${v.detail}`)
          .join("\n");
        return await compileMode2Batch(batch, feedback);
      };

      // Lancer la compilation des blocs hors-objectifs EN PARALLÈLE des lots d'objectifs
      // Découpage par paquets de 3 sections + repli automatique 1 section sur troncature
      // + validation stricte par bloc (parité totale avec validateCompiledSummaryV3) + quarantaine hors-cours
      type OutsideCompilationOutcome = {
        blocks: Mode2RemBlock[];
        droppedExamRefs: string[];
      };

      const outsideBlocksPromise: Promise<OutsideCompilationOutcome> =
        examForensics.status === "matched" &&
        examForensics.outsideObjectiveHits.length > 0
          ? (async () => {
              const outsideHits = examForensics.outsideObjectiveHits;

              const compileOutsideSubset = async (
                subset: OutsideObjectiveHit[],
                subsetLabel: string,
                correctionNote?: string
              ): Promise<Mode2RemBlock[]> => {
                const subsetSpec = subset
                  .map(
                    (h) =>
                      `- Section hors-objectifs « ${h.courseSectionLabel} »${
                        h.sourceRefs.length > 0
                          ? ` (${manifest.sourceUnitLabel}s [${h.sourceRefs.join(", ")}])`
                          : ""
                      } | Tombée ${h.exactMatches}× (${h.citedExams.join(
                        ", "
                      )}) | Angles : ${h.testedAngles.join(" ; ")}${
                        h.realDistractors.length > 0
                          ? ` | Distracteurs : ${h.realDistractors.join(" ; ")}`
                          : ""
                      }`
                  )
                  .join("\n");

                const defaultSubsetRefs = Array.from(
                  new Set(subset.flatMap((h) => h.sourceRefs))
                ).slice(0, 2);

                const rawOutside = await generateStructuredJson<unknown>({
                  model: COMPILER_MODEL,
                  systemInstruction: UNIVERSAL_SYSTEM_INSTRUCTION,
                  context,
                  responseSchema: GEMINI_MODE2_OUTSIDE_BLOCKS_SCHEMA,
                  temperature: 0.1,
                  maxOutputTokens: 16384,
                  stageLabel: `Mode 2 Passe 2 Hors-Objectifs (${subsetLabel})`,
                  userPrompt: `Compile en blocs Rem complets UNIQUEMENT les notions HORS-OBJECTIFS suivantes du cours "${manifest.courseTitle}" qui sont réellement tombées aux annales ET réellement enseignées dans CE support :
${subsetSpec}

CONSIGNES STRICTES ANTI-HALLUCINATION :
- Vérifie d'abord que chaque notion listée figure EXPLICITEMENT dans le support de cours. Si une section listée provient en réalité d'une autre leçon des annales et est ABSENTE du support, NE L'INVENTE PAS (ne fabrique jamais un « diagnostic différentiel » artificiel) et OMETS-LA du tableau blocks.
- Pour chaque notion réellement présente dans le support, produis 1 bloc Rem chirurgical (max 2 si indispensable, sous-puces atomiques ≤ 6) : faits exacts du support, chiffres/seuils/mécanismes complets, sourceRefs en entiers dans [1..${manifest.totalSourceUnits}], anchorKeywords copiés LITTÉRALEMENT du texte du support et examHits citant uniquement les références vérifiées ci-dessus.
- Zéro commande LaTeX brute, zéro texte générique.${
                    correctionNote
                      ? `\n\nCORRECTION OBLIGATOIRE SUITE AU CONTRÔLE QUALITÉ :\n${correctionNote}`
                      : ""
                  }`,
                });

                const parsed = OutsideObjectiveBlocksBatchSchema.parse(rawOutside);
                return parsed.blocks.map((b, idx) => ({
                  ...b,
                  id:
                    b.id === "rem-block"
                      ? `m2-out-${subsetLabel.replace(/[^a-z0-9]/gi, "")}-b${idx + 1}`
                      : b.id,
                  sourceRefs:
                    b.sourceRefs.length > 0 ? b.sourceRefs : defaultSubsetRefs,
                }));
              };

              const compileAndValidateOutsideSubset = async (
                subset: OutsideObjectiveHit[],
                subsetLabel: string
              ): Promise<OutsideCompilationOutcome> => {
                let candidateBlocks = await compileOutsideSubset(subset, subsetLabel);
                if (candidateBlocks.length > 0) {
                  const outsideViolations = validateOutsideObjectiveBlocks(
                    candidateBlocks,
                    manifest.totalSourceUnits,
                    groundingSourceText
                  );
                  if (outsideViolations.length > 0) {
                    const feedback =
                      outsideViolations
                        .map((v) => `- [${v.code}] ${v.detail}`)
                        .join("\n") +
                      "\nPour chaque bloc signalé UNGROUNDED_CONTENT : si la notion existe vraiment dans le support de cours, remplace anchorKeywords par 2 à 4 mots-clés LITTÉRAUX du support ; si la notion est absente du support (hors-cours d'une autre leçon), SUPPRIME ce bloc du tableau blocks.";
                    candidateBlocks = await compileOutsideSubset(
                      subset,
                      subsetLabel,
                      feedback
                    );
                  }
                }

                // Quarantaine déterministe post-retentative des faux positifs hors-cours non ancrés
                if (groundingSourceText) {
                  const groundedBlocks: Mode2RemBlock[] = [];
                  const ungroundedBlocks: Mode2RemBlock[] = [];
                  for (const block of candidateBlocks) {
                    if (
                      checkLexicalGrounding(
                        block.anchorKeywords,
                        groundingSourceText
                      )
                    ) {
                      groundedBlocks.push(block);
                    } else {
                      ungroundedBlocks.push(block);
                    }
                  }

                  const droppedExamRefs = new Set<string>();
                  if (groundedBlocks.length === 0) {
                    for (const hit of subset) {
                      for (const ref of hit.citedExams) {
                        droppedExamRefs.add(ref);
                      }
                    }
                  } else {
                    for (const blk of ungroundedBlocks) {
                      for (const eh of blk.examHits) {
                        droppedExamRefs.add(eh.examRef);
                      }
                    }
                    // Si le modèle a honnêtement omis une section hors-cours dans un lot multi-sections,
                    // détecter les sections du lot dont aucune référence d'annale n'a été retenue
                    if (groundedBlocks.length < subset.length) {
                      const retainedRefsLower = groundedBlocks.flatMap((b) =>
                        b.examHits.map((eh) => eh.examRef.toLowerCase().trim())
                      );
                      const retainedBlobLower = groundedBlocks
                        .map((b) => `${b.title} ${b.statement}`.toLowerCase())
                        .join(" ");
                      for (const hit of subset) {
                        const refMatched = hit.citedExams.some((ref) => {
                          const norm = ref.toLowerCase().trim();
                          return retainedRefsLower.some(
                            (r) => r === norm || r.includes(norm) || norm.includes(r)
                          );
                        });
                        const labelMatched = retainedBlobLower.includes(
                          hit.courseSectionLabel.toLowerCase().trim().slice(0, 18)
                        );
                        if (!refMatched && !labelMatched) {
                          for (const ref of hit.citedExams) {
                            droppedExamRefs.add(ref);
                          }
                        }
                      }
                    }
                  }
                  return {
                    blocks: groundedBlocks,
                    droppedExamRefs: Array.from(droppedExamRefs),
                  };
                }

                if (candidateBlocks.length === 0) {
                  return {
                    blocks: [],
                    droppedExamRefs: subset.flatMap((h) => h.citedExams),
                  };
                }
                const droppedInPdfMode = new Set<string>();
                if (candidateBlocks.length < subset.length) {
                  const retainedRefsLower = candidateBlocks.flatMap((b) =>
                    b.examHits.map((eh) => eh.examRef.toLowerCase().trim())
                  );
                  for (const hit of subset) {
                    const refMatched = hit.citedExams.some((ref) => {
                      const norm = ref.toLowerCase().trim();
                      return retainedRefsLower.some(
                        (r) => r === norm || r.includes(norm) || norm.includes(r)
                      );
                    });
                    if (!refMatched) {
                      for (const ref of hit.citedExams) {
                        droppedInPdfMode.add(ref);
                      }
                    }
                  }
                }
                return {
                  blocks: candidateBlocks,
                  droppedExamRefs: Array.from(droppedInPdfMode),
                };
              };

              const outsideChunks = chunkArray(outsideHits, 3);
              const chunkOutcomes = await mapWithConcurrency(
                outsideChunks,
                3,
                async (chunk, cIdx) => {
                  const label = `lot ${cIdx + 1}/${outsideChunks.length}`;
                  try {
                    return await compileAndValidateOutsideSubset(chunk, label);
                  } catch (err) {
                    const isCut =
                      err instanceof CompilerAiError &&
                      err.code === "INVALID_JSON_OUTPUT" &&
                      chunk.length > 1;
                    if (!isCut) throw err;
                    const singles = await mapWithConcurrency(
                      chunk,
                      2,
                      (singleHit, sIdx) =>
                        compileAndValidateOutsideSubset(
                          [singleHit],
                          `sec ${cIdx + 1}-${sIdx + 1}`
                        )
                    );
                    return {
                      blocks: singles.flatMap((s) => s.blocks),
                      droppedExamRefs: singles.flatMap((s) => s.droppedExamRefs),
                    };
                  }
                }
              );

              return {
                blocks: chunkOutcomes
                  .flatMap((o) => o.blocks)
                  .map((b, idx) => ({
                    ...b,
                    id: b.id || `m2-out-b${idx + 1}`,
                  })),
                droppedExamRefs: Array.from(
                  new Set(chunkOutcomes.flatMap((o) => o.droppedExamRefs))
                ),
              };
            })()
          : Promise.resolve({ blocks: [], droppedExamRefs: [] });

      const [mode2BatchResults, outsideOutcome] = await Promise.all([
        mapWithConcurrency(objectiveBatches, 3, async (batch) => {
          try {
            return await compileAndValidateMode2Batch(batch);
          } catch (err) {
            const isLengthCut =
              err instanceof CompilerAiError &&
              err.code === "INVALID_JSON_OUTPUT" &&
              batch.length > 1;
            if (!isLengthCut) throw err;

            const singles = await mapWithConcurrency(batch, 2, (singleObj) =>
              compileAndValidateMode2Batch([singleObj])
            );
            return {
              objectives: singles.flatMap((s) => s.objectives),
            };
          }
        }),
        outsideBlocksPromise,
      ]);

      const outsideObjectiveBlocks: Mode2RemBlock[] = outsideOutcome.blocks;

      // Si des sections hors-objectifs se sont révélées hors-cours (absentes du support),
      // purger leurs entrées orphelines de examForensics AVANT la Passe 3 Arsenal pour cohérence totale
      if (
        outsideOutcome.droppedExamRefs.length > 0 &&
        examForensics.status === "matched"
      ) {
        const retainedOutsideRefs = new Set(
          outsideObjectiveBlocks.flatMap((b) =>
            b.examHits.map((h) => h.examRef.toLowerCase().trim())
          )
        );
        const droppedRefSet = new Set(
          outsideOutcome.droppedExamRefs
            .map((r) => r.toLowerCase().trim())
            .filter((r) => r && !retainedOutsideRefs.has(r))
        );
        if (droppedRefSet.size > 0) {
          const prunedLedger = examForensics.questionLedger.filter(
            (q) =>
              !(
                q.coverageScope === "outside_objectives" &&
                droppedRefSet.has(q.examRef.toLowerCase().trim())
              )
          );
          if (prunedLedger.length !== examForensics.questionLedger.length) {
            examForensics = reconcileLedgerToExamForensics(
              prunedLedger,
              manifest,
              examForensics.scannedFiles,
              examForensics.detectedFormats,
              "Aucune question des annales importées n'a pu être ancrée dans ce support de cours."
            );
          }
        }
      }

      const dedupedMode2Map = new Map<number, Mode2ObjectiveGroup>();
      for (const obj of mode2BatchResults.flatMap((r) => r.objectives)) {
        const prev = dedupedMode2Map.get(obj.objectiveNumber);
        if (!prev || obj.blocks.length > prev.blocks.length) {
          dedupedMode2Map.set(obj.objectiveNumber, obj);
        }
      }
      const allMode2Objectives: Mode2ObjectiveGroup[] = Array.from(
        dedupedMode2Map.values()
      ).sort((a, b) => a.objectiveNumber - b.objectiveNumber);

      /* --- PASSE 3 MODE 2 : ARSENAL JOUR J (Matrice + Pièges + Démarche OBLIGATOIRE) --- */
      emitProgress(
        4,
        totalPhases,
        "Passe 3 : Construction de l'Arsenal Jour J (matrice, pièges, démarche)…"
      );
      const detectedFormatsText =
        examForensics.status === "matched"
          ? examForensics.detectedFormats.join(", ")
          : examForensics.status === "no_matching_questions" &&
            examForensics.detectedFormats.length > 0
          ? examForensics.detectedFormats.join(", ")
          : "format universitaire standard de la discipline";

      const forensicsContextForArsenal =
        examForensics.status === "matched"
          ? `ANNALES VÉRIFIÉES (${examForensics.matchedQuestionsCount} questions — ${examForensics.inObjectivesCount} dans les objectifs, ${examForensics.outsideObjectivesCount} hors-objectifs) :\n` +
            examForensics.questionLedger
              .map(
                (q) =>
                  `- ${q.examRef} [${q.courseSectionLabel}${
                    q.sourceRefs.length > 0
                      ? `, ${manifest.sourceUnitLabel}s ${q.sourceRefs.join(",")}`
                      : ""
                  }] : ${q.testedAngle}${
                    q.realDistractor ? ` | Distracteur : ${q.realDistractor}` : ""
                  }${q.formatNote ? ` | Consigne : ${q.formatNote}` : ""}`
              )
              .join("\n")
          : "AUCUNE ANNALE CONCORDANTE FOURNIE : utilise uniquement origin='course_high_risk' pour strategicTraps (ne renseigne JAMAIS citedExamRef).";

      const compileArsenal = async (correctionNote?: string) => {
        const rawArsenal = await generateStructuredJson<unknown>({
          model: COMPILER_MODEL,
          systemInstruction: UNIVERSAL_SYSTEM_INSTRUCTION,
          context,
          responseSchema: GEMINI_MODE2_ARSENAL_SCHEMA,
          temperature: 0.1,
          maxOutputTokens: 16384,
          stageLabel: "Mode 2 Passe 3 Arsenal Jour J",
          userPrompt: `PASSE 3 — ARSENAL OPÉRATIONNEL JOUR J pour le cours "${manifest.courseTitle}" (${manifest.discipline} — archétype : ${manifest.archetype}).
FORMATS D'ÉPREUVE CIBLÉS : ${detectedFormatsText}.
AXES DU COURS : ${manifest.expectedAxes.join(" · ")}.

${forensicsContextForArsenal}

PRODUIS LES 3 COMPOSANTS SUIVANTS STRICTEMENT ANCRÉS SUR LE SUPPORT (${manifest.sourceUnitLabel}s [1..${manifest.totalSourceUnits}]) :
1. confrontationMatrix (OPTIONNELLE — mets null si le cours ne comporte pas au moins 2 entités nommées comparables) : tableau comparatif discriminant entre entités réellement nommées dans le cours (ex. types/formes, mécanismes, molécules, méthodes, régimes). INTERDICTION de colonnes génériques (« Entité 1 », « Différentiel 2 »).
2. strategicTraps (3 à 6 pièges de fond majeurs) :
   - Si des distracteurs d'annales sont vérifiés ci-dessus, inclus-les avec origin="verified_exam_distractor" et citedExamRef exact.
   - Complète avec les confusions conceptuelles/techniques majeures du cours (origin="course_high_risk", sans citedExamRef).
   - N'utilise formatAlert que si une consigne réelle d'annale le justifie.
   - INTERDICTION de pièges portant uniquement sur la mécanique des formats de QCM (censure, groupage, jumelage).
3. operationalPlaybook (OBLIGATOIRE — 4 à 6 étapes numérotées séquentielles) :
   - Démarche réflexe concrète Jour J adaptée au couple (archétype "${manifest.archetype}" × format "${detectedFormatsText}") : comment identifier, raisonner, calculer, éliminer les pièges et conclure face à un énoncé sur ce cours.
   - Chaque étape DOIT citer ses sourceRefs réels dans [1..${manifest.totalSourceUnits}].
   - Zéro commande LaTeX brute.${
            correctionNote
              ? `\n\nCORRECTION OBLIGATOIRE SUITE AU CONTRÔLE QUALITÉ :\n${correctionNote}`
              : ""
          }`,
        });

        const parsed = Mode2ArsenalPassSchema.parse(rawArsenal);
        // Garde déterministe : si aucune annale n'est matchée, forcer origin="course_high_risk" sans citedExamRef
        const hasVerifiedExams = examForensics.status === "matched";
        return {
          ...parsed,
          strategicTraps: parsed.strategicTraps.map((t) =>
            hasVerifiedExams
              ? t
              : { ...t, origin: "course_high_risk" as const, citedExamRef: undefined }
          ),
        };
      };

      let arsenal = await compileArsenal();

      const assembleMode2 = () =>
        CompiledSummaryDocumentV3Schema.parse({
          schemaVersion: "rem-v3-dual",
          mode: "drive_objective_strategy",
          structureSource: manifest.structureSource,
          courseTitle: resolvedTitle || manifest.courseTitle,
          discipline: manifest.discipline,
          archetype: manifest.archetype,
          authors: manifest.authors,
          sourceUnitLabel: manifest.sourceUnitLabel,
          totalSourceUnits: manifest.totalSourceUnits,
          examForensics,
          objectives: allMode2Objectives,
          outsideObjectiveBlocks,
          confrontationMatrix: arsenal.confrontationMatrix,
          strategicTraps: arsenal.strategicTraps,
          operationalPlaybook: arsenal.operationalPlaybook,
        });

      emitProgress(
        5,
        totalPhases,
        "Contrôle qualité universel anti-hallucination…"
      );
      let compiledDoc: CompiledSummaryDocumentV3 = assembleMode2();
      let finalViolations = validateCompiledSummaryV3(
        compiledDoc,
        validExams.length,
        groundingSourceText
      );

      // Si seules des violations liées à la Passe 3 (arsenal) existent, 1 retentative chirurgicale avant Fail Loudly
      const arsenalOnlyCodes = new Set([
        "MODE2_MISSING_PLAYBOOK",
        "MODE2_PLACEHOLDER_MATRIX",
        "FORMAT_ONLY_TRAP",
        "BANNED_TEMPLATE_PHRASE",
        "RAW_LATEX_LEAK",
        "INVALID_SOURCE_REF",
      ]);
      if (
        finalViolations.length > 0 &&
        finalViolations.every(
          (v) =>
            v.objectiveNumber === undefined &&
            arsenalOnlyCodes.has(v.code) &&
            !v.detail.toLowerCase().includes("bloc hors-objectifs")
        )
      ) {
        const feedback = finalViolations
          .map((v) => `- [${v.code}] ${v.detail}`)
          .join("\n");
        arsenal = await compileArsenal(feedback);
        compiledDoc = assembleMode2();
        finalViolations = validateCompiledSummaryV3(
          compiledDoc,
          validExams.length,
          groundingSourceText
        );
      }

      if (finalViolations.length > 0) {
        await logDiagnostic({
          function_name: "summary-compiler",
          user_id: userId,
          status: 422,
          duration_ms: Date.now() - t0,
          request_payload: {
            mode,
            archetype: compiledDoc.archetype,
            model: COMPILER_MODEL,
          },
          response_payload: { ok: false, violations: finalViolations },
        });
        return {
          status: 422,
          payload: {
            error: "QUALITY_GATE_FAILED",
            message:
              "La synthèse Mode 2 n'a pas passé le contrôle qualité universel (anti-hallucination / anti-générique).",
            violations: finalViolations,
          },
        };
      }

      return {
        status: 200,
        payload: {
          ok: true,
          document: compiledDoc,
          meta: {
            schemaVersion: "rem-v3-dual",
            mode: "drive_objective_strategy",
            model: COMPILER_MODEL,
            archetype: compiledDoc.archetype,
            usedMultimodalPdf: hasMultimodalPdf,
            usedExplicitCache: Boolean(context.cacheName),
            objectivesCount: compiledDoc.objectives.length,
            outsideObjectiveBlocksCount: outsideObjectiveBlocks.length,
            ms: Date.now() - t0,
          },
        },
      };
      } finally {
        await cleanupCourseContext(context);
      }
    };

    const removeTempStorage = async (
      target: { bucket: string; path: string } | null
    ) => {
      if (!target) return;
      await svc.storage
        .from(target.bucket)
        .remove([target.path])
        .catch(() => undefined);
    };

    if (wantsNdjson) {
      // Transfère la propriété du fichier temporaire et de la réservation au finally du flux
      const streamTempTarget = tempStorageToDelete;
      tempStorageToDelete = null;
      streamOwnsReservation = true;

      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let closed = false;
          const sendEvent = (obj: Record<string, unknown>) => {
            if (closed) return;
            try {
              controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
            } catch {
              closed = true;
            }
          };

          // Heartbeat NDJSON toutes les 5 s : empêche tout timeout TCP/NAT/Cloudflare/proxy
          sendEvent({
            type: "progress",
            step: 1,
            total: 5,
            label: "Connexion au compilateur universel établie…",
          });
          const pingTimer = setInterval(() => {
            sendEvent({ type: "ping" });
          }, 5000);

          try {
            const outcome = await executeCompilation((step, total, label) => {
              sendEvent({ type: "progress", step, total, label });
            });
            await finalizeSummaryReservation(
              outcome.status >= 400 ? "refunded" : "committed",
              outcome.status
            );
            sendEvent({
              type: outcome.status >= 400 ? "error" : "result",
              status: outcome.status,
              payload: outcome.payload,
            });
          } catch (err) {
            const status = err instanceof CompilerAiError ? err.httpStatus : 500;
            const code = err instanceof CompilerAiError ? err.code : "COMPILER_ERROR";
            const message =
              err instanceof Error ? err.message : "Erreur interne summary-compiler.";
            await finalizeSummaryReservation("refunded", status);
            await logDiagnostic({
              function_name: "summary-compiler",
              user_id: userId,
              status,
              error: message,
              duration_ms: Date.now() - t0,
            });
            sendEvent({
              type: "error",
              status,
              payload: { error: code, message },
            });
          } finally {
            clearInterval(pingTimer);
            await finalizeSummaryReservation("refunded", 500);
            await removeTempStorage(streamTempTarget);
            if (!closed) {
              closed = true;
              try {
                controller.close();
              } catch {
                // ignore already-closed stream
              }
            }
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no",
        },
      });
    }

    const outcome = await executeCompilation(() => undefined);
    await finalizeSummaryReservation(
      outcome.status >= 400 ? "refunded" : "committed",
      outcome.status
    );
    const syncTempTarget = tempStorageToDelete;
    tempStorageToDelete = null;
    await removeTempStorage(syncTempTarget);
    return jsonResponse(outcome.payload, outcome.status);
  } catch (err) {
    const status = err instanceof CompilerAiError ? err.httpStatus : 500;
    const code = err instanceof CompilerAiError ? err.code : "COMPILER_ERROR";
    const message =
      err instanceof Error ? err.message : "Erreur interne summary-compiler.";
    await finalizeSummaryReservation("refunded", status);
    await logDiagnostic({
      function_name: "summary-compiler",
      user_id: userId,
      status,
      error: message,
      duration_ms: Date.now() - t0,
    });
    return jsonResponse({ error: code, message }, status);
  } finally {
    if (!streamOwnsReservation) {
      await finalizeSummaryReservation("refunded", 400);
    }
    if (tempStorageToDelete) {
      await svc.storage
        .from(tempStorageToDelete.bucket)
        .remove([tempStorageToDelete.path])
        .catch(() => undefined);
    }
  }
});
