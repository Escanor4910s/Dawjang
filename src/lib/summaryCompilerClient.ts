// src/lib/summaryCompilerClient.ts
// Client unique souverain vers l'Edge Function `summary-compiler` (rem-v3-dual / v3.1).
// Politique absolue : "Fail Loudly, Zero Fake Fallback".
// Rétrocompatibilité garantie : les anciennes fiches `rem-v2-universal` sont reconnues
// côté bypass Markdown (`isRemV2UniversalMarkdown`) sans planter `RemDocumentRenderer` v3.

import { supabase } from "@/integrations/supabase/client";

export type CompiledRemRole =
  | "concept_definition"
  | "structure_and_components"
  | "process_or_mechanism"
  | "criteria_or_taxonomy"
  | "comparison_or_differential"
  | "application_or_protocol"
  | "pitfall_or_exception"
  | "context_recall"
  | "active_recall";

export type ObjectiveDensityProfile =
  | "concise_list"
  | "exhaustive_criteria"
  | "diagram_mechanism"
  | "comparative_matrix";

export type BeyondSlidesInsightCategory =
  | "implicit_mechanism"
  | "hidden_trap"
  | "practical_reflex"
  | "missing_bridge";

export interface BeyondSlidesInsight {
  id: string;
  category: BeyondSlidesInsightCategory;
  title: string;
  relatedObjectiveNumbers: number[];
  whyItMatters: string;
  practicalTakeaway?: string;
  sourceRefs: number[];
}

export type CompiledCourseArchetype =
  | "clinical_pathology"
  | "morphology_anatomy"
  | "fundamental_mechanism"
  | "pharmacology_therapeutics"
  | "microbiology_parasitology"
  | "quantitative_methodology"
  | "law_humanities"
  | "engineering_cs"
  | "general_academic";

export type CognitiveScope =
  | "define_identify"
  | "describe_structure"
  | "explain_mechanism"
  | "classify_compare"
  | "diagnose_evaluate"
  | "apply_solve";

export type StructureSource =
  | "verbatim_objectives_slide"
  | "student_provided_objectives"
  | "canonical_course_plan";

export type ExamFormat =
  | "qcm_single"
  | "qcm_multiple"
  | "qcm_groupage_jumelage"
  | "clinical_case"
  | "qroc_short_answer"
  | "essay_dissertation"
  | "problem_solving"
  | "practical_oral"
  | "other";

export interface CompiledRemTable {
  headers: string[];
  rows: string[][];
}

export interface CompiledSourceAnchor {
  page: number;
  quote: string;
}

export interface OutlineItem {
  lead?: string;
  text: string;
  subItems: string[];
}

export interface CompiledRemBlock {
  id: string;
  role: CompiledRemRole;
  presentationMode?: "prose" | "outline" | "table";
  title: string;
  statement: string;
  outlineItems?: OutlineItem[];
  children: string[];
  table?: CompiledRemTable;
  sourceRefs: number[];
  sourceAnchors?: CompiledSourceAnchor[];
  anchorKeywords: string[];
  examRelevance: "core" | "high_yield" | "trap";
}

export interface TrapItem {
  title: string;
  falseBelief: string;
  verifiedTruth: string;
  sourceRefs: number[];
  anchorKeywords: string[];
}

export interface BaseCompiledDoc {
  schemaVersion: "rem-v3-dual";
  structureSource: StructureSource;
  courseTitle: string;
  discipline: string;
  archetype: CompiledCourseArchetype;
  authors: string[];
  sourceUnitLabel: "Page" | "Diapo" | "Section";
  totalSourceUnits: number;
}

export interface Mode1ObjectivesDocument extends BaseCompiledDoc {
  mode: "objectives_verbatim";
  objectives: Array<{
    objectiveNumber: number;
    verbatimTitle: string;
    cognitiveScope: CognitiveScope;
    densityProfile?: ObjectiveDensityProfile;
    mappedRefs: number[];
    blocks: CompiledRemBlock[];
  }>;
  courseNuances: TrapItem[];
  beyondSlidesInsights?: BeyondSlidesInsight[];
}

export type Mode1VerbatimDocument = Mode1ObjectivesDocument;

export interface QuestionLedgerItem {
  examRef: string;
  topicLabel: string;
  coverageScope: "objective" | "outside_objectives";
  objectiveNumber?: number;
  courseSectionLabel: string;
  testedAngle: string;
  realDistractor: string;
  sourceRefs: number[];
  formatNote?: string;
}

export interface OutsideObjectiveHit {
  courseSectionLabel: string;
  exactMatches: number;
  citedExams: string[];
  testedAngles: string[];
  realDistractors: string[];
  sourceRefs: number[];
  formatNotes: string[];
}

export type Mode2RemBlock = CompiledRemBlock & {
  examHits: Array<{ examRef: string; testedAngle: string }>;
};

export interface Mode2StrategyDocument extends BaseCompiledDoc {
  mode: "drive_objective_strategy";
  examForensics:
    | { status: "no_exams_provided" }
    | {
        status: "no_matching_questions";
        scannedFiles: string[];
        detectedFormats: ExamFormat[];
        reason: string;
      }
    | {
        status: "matched";
        scannedFiles: string[];
        detectedFormats: ExamFormat[];
        matchedQuestionsCount: number;
        inObjectivesCount: number;
        outsideObjectivesCount: number;
        questionLedger: QuestionLedgerItem[];
        objectiveHits: Array<{
          objectiveNumber: number;
          exactMatches: number;
          citedExams: string[];
          testedAngles: string[];
          realDistractors: string[];
          formatNotes: string[];
        }>;
        outsideObjectiveHits: OutsideObjectiveHit[];
      };
  objectives: Array<{
    objectiveNumber: number;
    verbatimTitle: string;
    mappedRefs: number[];
    yieldStatus:
      | "proven_high_yield"
      | "proven_tested"
      | "untested_in_provided_exams"
      | "no_exams_provided";
    examHitsCount: number;
    blocks: Mode2RemBlock[];
  }>;
  outsideObjectiveBlocks: Mode2RemBlock[];
  confrontationMatrix?: {
    title: string;
    criteriaColumnLabel: string;
    comparedEntities: string[];
    rows: Array<{ criterion: string; values: string[] }>;
    sourceRefs: number[];
  };
  strategicTraps: Array<
    TrapItem & {
      origin: "verified_exam_distractor" | "course_high_risk";
      citedExamRef?: string;
      formatAlert?: string;
    }
  >;
  operationalPlaybook: {
    title: string;
    targetFormat: string;
    steps: Array<{
      stepNumber: number;
      action: string;
      reflexDetail: string;
      sourceRefs: number[];
    }>;
  };
}

export type CompiledSummaryDocument =
  | Mode1ObjectivesDocument
  | Mode2StrategyDocument;

export interface CompileSummaryMeta {
  schemaVersion: "rem-v3-dual";
  mode: "objectives_verbatim" | "drive_objective_strategy";
  model: string;
  archetype: CompiledCourseArchetype;
  usedMultimodalPdf: boolean;
  usedExplicitCache: boolean;
  objectivesCount: number;
  outsideObjectiveBlocksCount?: number;
  part2Status?: "ok" | "skipped_upstream_error";
  part2Count?: number;
  ms: number;
}

export interface CompileSummaryResponse {
  document: CompiledSummaryDocument;
  markdown: string;
  meta: CompileSummaryMeta;
}

export interface CompileSummaryParams {
  mode: "objectives_verbatim" | "drive_objective_strategy";
  courseTitle?: string;
  forcedDiscipline?: string;
  courseId?: string;
  courseStoragePath?: string;
  courseFile?: File | null;
  courseText?: string;
  predefinedObjectives?: string[];
  examFiles?: Array<{ fileName: string; content: string }>;
  signal?: AbortSignal;
  onProgress?: (step: number, total: number, label: string) => void;
}

export const REM_V3_SCHEMA_META_LINE = "@SYNTHESE_META_SCHEMA: rem-v3-dual";
/** Alias historique conservé pour les imports existants */
export const REM_V2_SCHEMA_META_LINE = REM_V3_SCHEMA_META_LINE;

const MAX_RELAY_PDF_BYTES = 50 * 1024 * 1024; // 50 Mo via bucket privé course-compiler-tmp
const TMP_STORAGE_BUCKET = "course-compiler-tmp";

/**
 * Détecte tout Markdown compilé par le compilateur souverain (`rem-v2-universal` OU `rem-v3-dual`)
 * afin de court-circuiter les anciens sanitizers destructeurs sans casser les anciennes fiches v2.
 */
export function isRemV2UniversalMarkdown(raw: string): boolean {
  if (!raw) return false;
  return /@SYNTHESE_META_SCHEMA:\s*rem-v[23]/i.test(raw);
}

/**
 * Garde strict pour `RemDocumentRenderer` v3 : n'accepte QUE `schemaVersion === "rem-v3-dual"`
 * avec un `mode` valide. Les anciennes fiches `rem-v2-universal` déjà sauvegardées en base
 * retombent ainsi proprement sur leur Markdown déjà rendu (`htmlContent`) sans jamais planter.
 */
export function isCompiledSummaryDocument(
  value: unknown
): value is CompiledSummaryDocument {
  if (!value || typeof value !== "object") return false;
  const doc = value as Record<string, unknown>;
  if (
    doc.schemaVersion !== "rem-v3-dual" ||
    typeof doc.courseTitle !== "string" ||
    typeof doc.discipline !== "string" ||
    !Array.isArray(doc.objectives) ||
    doc.objectives.length === 0
  ) {
    return false;
  }

  if (doc.mode === "objectives_verbatim") {
    return Array.isArray(doc.courseNuances);
  }

  if (doc.mode === "drive_objective_strategy") {
    return (
      Boolean(doc.examForensics && typeof doc.examForensics === "object") &&
      Array.isArray(doc.outsideObjectiveBlocks) &&
      Array.isArray(doc.strategicTraps) &&
      Boolean(
        doc.operationalPlaybook &&
          typeof doc.operationalPlaybook === "object" &&
          Array.isArray(
            (doc.operationalPlaybook as { steps?: unknown }).steps
          )
      )
    );
  }

  return false;
}

function createTempUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isPdfFile(file: File): boolean {
  return (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}

function formatViolationEntry(v: unknown): string {
  if (typeof v === "string") return v;
  if (v && typeof v === "object") {
    const obj = v as { code?: unknown; detail?: unknown };
    if (typeof obj.detail === "string" && obj.detail.trim()) return obj.detail.trim();
    if (typeof obj.code === "string" && obj.code.trim()) return obj.code.trim();
  }
  return "";
}

function formatServerErrorPayload(body: {
  error?: string;
  message?: string;
  violations?: unknown[];
} | null | undefined): string {
  if (!body || (!body.message && !body.error)) {
    return "Le compilateur serveur a renvoyé une erreur inconnue.";
  }
  const baseMsg = body.message || body.error || "Erreur serveur";
  const prefix =
    body.error && body.error !== baseMsg ? `[${body.error}] ` : "";
  if (Array.isArray(body.violations) && body.violations.length > 0) {
    const preview = body.violations
      .map(formatViolationEntry)
      .filter(Boolean)
      .slice(0, 3)
      .join(" · ");
    return preview ? `${prefix}${baseMsg} (${preview})` : `${prefix}${baseMsg}`;
  }
  return `${prefix}${baseMsg}`;
}

interface StreamInvokePayload {
  ok?: boolean;
  error?: string;
  message?: string;
  violations?: unknown[];
  document?: unknown;
  meta?: CompileSummaryMeta;
}

class TransportRetryableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TransportRetryableError";
  }
}

async function invokeSummaryCompilerNdjson(params: {
  requestBody: Record<string, unknown>;
  signal?: AbortSignal;
  onProgress?: (step: number, total: number, label: string) => void;
}): Promise<StreamInvokePayload> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) {
    throw new Error("Session expirée. Veuillez vous reconnecter pour compiler.");
  }

  const directBase = String(import.meta.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
  const publishableKey = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "");
  const isDevHttp =
    import.meta.env.DEV &&
    typeof window !== "undefined" &&
    window.location?.origin?.startsWith("http");

  // En dev, privilégie le flux HTTPS direct navigateur (HTTP/2 natif + CORS '*', évite les ECONNRESET du proxy Node)
  // avec bascule automatique sur `/supabase-proxy` si bloqué ; en prod, 1 seule reprise si la liaison coupe avant le 1er octet serveur.
  const directUrl = `${directBase}/functions/v1/summary-compiler`;
  const endpoints =
    isDevHttp && directBase
      ? [
          directUrl,
          `${window.location.origin}/supabase-proxy/functions/v1/summary-compiler`,
        ]
      : [directUrl, directUrl];

  const bodyStr = JSON.stringify(params.requestBody);

  const attemptEndpoint = async (url: string): Promise<StreamInvokePayload> => {
    let receivedServerByte = false;
    let lastStageLabel = "";

    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson, application/json",
          Authorization: `Bearer ${accessToken}`,
          ...(publishableKey ? { apikey: publishableKey } : {}),
        },
        body: bodyStr,
        signal: params.signal,
        credentials: "omit",
      });
    } catch (err) {
      if (params.signal?.aborted) {
        throw new Error("Compilation annulée.");
      }
      const rawMsg = err instanceof Error ? err.message : String(err);
      throw new TransportRetryableError(
        `Connexion réseau vers le compilateur interrompue (${rawMsg}).`
      );
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();

    if (!res.ok) {
      let parsedBody: StreamInvokePayload | null = null;
      let rawText = "";
      try {
        rawText = await res.text();
        parsedBody = JSON.parse(rawText) as StreamInvokePayload;
      } catch {
        // réponse non JSON
      }
      const msg = parsedBody
        ? formatServerErrorPayload(parsedBody)
        : rawText.trim().slice(0, 360) || `Erreur serveur HTTP ${res.status}`;
      if (res.status === 503 || res.status === 504 || /ECONNRESET|socket hang up/i.test(msg)) {
        throw new TransportRetryableError(msg);
      }
      throw new Error(msg);
    }

    // Réponse JSON standard (compatibilité descendante)
    if (!contentType.includes("application/x-ndjson") || !res.body) {
      const json = (await res.json()) as StreamInvokePayload;
      if (json.error && !json.ok) {
        throw new Error(formatServerErrorPayload(json));
      }
      return json;
    }

    // Flux NDJSON avec heartbeats toutes les 5 s + progression réelle
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalPayload: StreamInvokePayload | null = null;

    const processLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      receivedServerByte = true;
      let evt: {
        type?: string;
        step?: number;
        total?: number;
        label?: string;
        payload?: StreamInvokePayload;
      };
      try {
        evt = JSON.parse(trimmed);
      } catch {
        return;
      }

      if (evt.type === "progress" && typeof evt.label === "string") {
        lastStageLabel = evt.label;
        params.onProgress?.(
          typeof evt.step === "number" ? evt.step : 2,
          typeof evt.total === "number" ? evt.total : 5,
          evt.label
        );
      } else if (evt.type === "result" && evt.payload) {
        finalPayload = evt.payload;
      } else if (evt.type === "error") {
        throw new Error(formatServerErrorPayload(evt.payload));
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl = buffer.indexOf("\n");
        while (nl !== -1) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          processLine(line);
          nl = buffer.indexOf("\n");
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        processLine(buffer);
      }
    } catch (err) {
      if (params.signal?.aborted) {
        throw new Error("Compilation annulée.");
      }
      if (!receivedServerByte) {
        const rawMsg = err instanceof Error ? err.message : String(err);
        throw new TransportRetryableError(rawMsg);
      }
      if (err instanceof Error && !/network|fetch|reset|abort|stream|body/i.test(err.message)) {
        throw err;
      }
      const stageSuffix = lastStageLabel ? ` pendant « ${lastStageLabel} »` : "";
      throw new Error(
        `Connexion internet interrompue${stageSuffix}. Vérifiez votre réseau et relancez.`
      );
    }

    if (!finalPayload) {
      if (!receivedServerByte) {
        throw new TransportRetryableError(
          "Liaison vers le compilateur interrompue avant réception de la réponse."
        );
      }
      const stageSuffix = lastStageLabel ? ` pendant « ${lastStageLabel} »` : "";
      throw new Error(
        `Connexion internet interrompue${stageSuffix} avant la fin de la compilation. Relancez dans un instant.`
      );
    }

    return finalPayload;
  };

  let lastErr: unknown;
  for (let i = 0; i < endpoints.length; i++) {
    try {
      return await attemptEndpoint(endpoints[i]);
    } catch (err) {
      lastErr = err;
      const isRetryable = err instanceof TransportRetryableError;
      if (!isRetryable || params.signal?.aborted) throw err;
      // Si un autre endpoint existe (ex. direct HTTPS en secours du proxy Vite), on bascule après 1,2 s ;
      // sinon on tente 1 seule reprise réseau si aucun octet serveur n'avait encore été reçu.
      const hasNextEndpoint = i + 1 < endpoints.length;
      if (hasNextEndpoint) {
        params.onProgress?.(
          1,
          5,
          "Reconnexion directe au compilateur sécurisé…"
        );
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      throw new Error(err.message);
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error("Le service de compilation des synthèses est indisponible.");
}

function fmtRefs(
  refs: number[],
  unitLabel: CompiledSummaryDocument["sourceUnitLabel"]
): string {
  if (!refs || refs.length === 0) return "";
  const sorted = Array.from(new Set(refs)).sort((a, b) => a - b);
  const label = sorted.length > 1 ? `${unitLabel}s` : unitLabel;
  return `(${label} ${sorted.join(", ")})`;
}

function escapeTableCell(cell: string): string {
  return (
    String(cell || "")
      .replace(/\r?\n/g, " ")
      .replace(/\|/g, "/")
      .replace(/\s+/g, " ")
      .trim() || "—"
  );
}

function appendRemBlockMarkdown(
  lines: string[],
  block: CompiledRemBlock & {
    examHits?: Array<{ examRef: string; testedAngle: string }>;
  },
  unitLabel: CompiledSummaryDocument["sourceUnitLabel"]
): void {
  const refTag = fmtRefs(block.sourceRefs, unitLabel);
  const hitLine =
    block.examHits && block.examHits.length > 0
      ? ` *(${block.examHits
          .map((h) => `${h.examRef} : ${h.testedAngle}`)
          .join(" · ")})*`
      : "";

  const pushOutlineLines = (prefix = "") => {
    if (!block.outlineItems || block.outlineItems.length === 0) return false;
    for (const item of block.outlineItems) {
      const head = item.lead ? `**${item.lead} :** ${item.text}` : item.text;
      lines.push(`${prefix}- ${head}`);
      for (const sub of item.subItems || []) {
        lines.push(`${prefix}  ◦ ${sub}`);
      }
    }
    return true;
  };

  if (block.role === "pitfall_or_exception") {
    lines.push(`> **[PIÈGE] ${block.title}** ${refTag}`.trim());
    if (block.statement.trim() || hitLine) {
      lines.push(`> ${block.statement}${hitLine}`.trim());
    }
    if (!pushOutlineLines("> ")) {
      for (const c of block.children) lines.push(`> - ${c}`);
    }
    lines.push("");
    return;
  }

  if (block.role === "context_recall") {
    lines.push(`> **[CONTEXTE] Rappel de contexte — ${block.title}** ${refTag}`.trim());
    if (block.statement.trim()) lines.push(`> ${block.statement}`);
    if (!pushOutlineLines("> ")) {
      for (const c of block.children) lines.push(`> - ${c}`);
    }
    lines.push("");
    return;
  }

  if (block.role === "active_recall") {
    lines.push(`> **[ÉTAPE] Rappel actif — ${block.title}** ${refTag}`.trim());
    lines.push(`> ${block.statement}`);
    lines.push("");
    return;
  }

  lines.push(`### ${block.title} ${refTag}`.trim());
  lines.push("");
  if (block.statement.trim() || hitLine) {
    lines.push(`${block.statement}${hitLine}`.trim());
    lines.push("");
  }
  if (pushOutlineLines("")) {
    lines.push("");
  } else if (block.children.length > 0) {
    for (const c of block.children) lines.push(`- ${c}`);
    lines.push("");
  }

  if (
    block.table &&
    block.table.headers.length >= 2 &&
    block.table.rows.length > 0
  ) {
    const colCount = block.table.headers.length;
    lines.push(
      `| ${block.table.headers.map(escapeTableCell).join(" | ")} |`
    );
    lines.push(
      `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`
    );
    for (const row of block.table.rows) {
      const padded = [...row];
      while (padded.length < colCount) padded.push("—");
      lines.push(
        `| ${padded.slice(0, colCount).map(escapeTableCell).join(" | ")} |`
      );
    }
    lines.push("");
  }
}

/**
 * Projette un `CompiledSummaryDocument` (`rem-v3-dual`) en Markdown propre pour
 * l'édition inline, le stockage et les exports PDF / Word (inclut systématiquement
 * l'audit 100 % du cours, les blocs hors-objectifs et la Démarche Opérationnelle Jour J).
 */
export function compiledDocToMarkdown(doc: CompiledSummaryDocument): string {
  const lines: string[] = [
    `@SYNTHESE_META_SCHEMA: ${doc.schemaVersion}`,
    `@SYNTHESE_META_KICKER: ${doc.discipline}`,
    `@SYNTHESE_META_TITLE: ${doc.courseTitle}`,
  ];

  const subtitleParts: string[] = [];
  if (doc.authors.length > 0) {
    subtitleParts.push(doc.authors.join(" · "));
  }
  subtitleParts.push(
    `${doc.objectives.length} objectif${doc.objectives.length > 1 ? "s" : ""} · ${doc.totalSourceUnits} ${doc.sourceUnitLabel.toLowerCase()}${doc.totalSourceUnits > 1 ? "s" : ""}`
  );
  lines.push(`@SYNTHESE_META_SUBTITLE: ${subtitleParts.join(" — ")}`);
  lines.push("");

  // --- PARTIE I (MODE 2) : AUDIT SUR 100 % DU COURS (OBJECTIFS + HORS-OBJECTIFS) ---
  if (doc.mode === "drive_objective_strategy") {
    if (doc.examForensics.status === "matched") {
      const f = doc.examForensics;
      lines.push("# PARTIE I — AUDIT RÉEL DES ANNALES (ENSEMBLE DU COURS)");
      lines.push("");
      lines.push(
        `Croisement vérifié sur **${f.matchedQuestionsCount} question(s)** (${f.inObjectivesCount} dans les objectifs · ${f.outsideObjectivesCount} hors-objectifs) — fichiers : ${f.scannedFiles.join(", ")}.`
      );
      lines.push("");
      lines.push(
        "| Périmètre du cours | Occurrences | Références | Angles testés & distracteurs |"
      );
      lines.push("| --- | --- | --- | --- |");

      for (const hit of f.objectiveHits) {
        const obj = doc.objectives.find(
          (o) => o.objectiveNumber === hit.objectiveNumber
        );
        const angleDetail = [
          hit.testedAngles.join(" ; "),
          hit.realDistractors.length > 0
            ? `Distracteurs : ${hit.realDistractors.join(" ; ")}`
            : "",
        ]
          .filter(Boolean)
          .join(" — ");
        const scopeLabel = obj
          ? `Obj. ${hit.objectiveNumber} — ${obj.verbatimTitle}`
          : `Obj. ${hit.objectiveNumber}`;
        lines.push(
          `| ${escapeTableCell(scopeLabel)} | ${hit.exactMatches} | ${escapeTableCell(
            hit.citedExams.join(", ") || "—"
          )} | ${escapeTableCell(angleDetail || "—")} |`
        );
      }

      for (const outHit of f.outsideObjectiveHits) {
        const angleDetail = [
          outHit.testedAngles.join(" ; "),
          outHit.realDistractors.length > 0
            ? `Distracteurs : ${outHit.realDistractors.join(" ; ")}`
            : "",
        ]
          .filter(Boolean)
          .join(" — ");
        lines.push(
          `| **Hors-objectifs — ${escapeTableCell(outHit.courseSectionLabel)}** | ${outHit.exactMatches} | ${escapeTableCell(
            outHit.citedExams.join(", ")
          )} | ${escapeTableCell(angleDetail || "—")} |`
        );
      }
      lines.push("");
    } else if (doc.examForensics.status === "no_matching_questions") {
      lines.push(
        `> **[ÉTAPE] Audit d'annales — Aucune correspondance réelle :** ${doc.examForensics.reason} (${doc.examForensics.scannedFiles.join(", ")}). Aucune statistique n'a été inventée.`
      );
      lines.push("");
    }
  }

  // --- CORPS PRINCIPAL : OBJECTIFS / SECTIONS ---
  for (const obj of doc.objectives) {
    const yieldSuffix =
      "yieldStatus" in obj && obj.examHitsCount > 0
        ? ` [Tombé ${obj.examHitsCount}×]`
        : "";
    lines.push(
      `## Objectif ${obj.objectiveNumber} : ${obj.verbatimTitle}${yieldSuffix}`
    );
    lines.push("");

    for (const block of obj.blocks) {
      appendRemBlockMarkdown(lines, block, doc.sourceUnitLabel);
    }
  }

  // --- BLOCS HORS-OBJECTIFS TOMBÉS AUX ANNALES (MODE 2) ---
  if (
    doc.mode === "drive_objective_strategy" &&
    doc.outsideObjectiveBlocks.length > 0
  ) {
    lines.push("## Points hors-objectifs tombés aux annales");
    lines.push("");
    for (const block of doc.outsideObjectiveBlocks) {
      appendRemBlockMarkdown(lines, block, doc.sourceUnitLabel);
    }
  }

  // --- NUANCES (MODE 1) ---
  if (doc.mode === "objectives_verbatim" && doc.courseNuances.length > 0) {
    lines.push("## Nuances & exceptions du cours");
    lines.push("");
    for (const n of doc.courseNuances) {
      lines.push(
        `> **[PIÈGE] ${n.title}** ${fmtRefs(n.sourceRefs, doc.sourceUnitLabel)}`.trim()
      );
      lines.push(`> - **Confusion à éviter :** ${n.falseBelief}`);
      lines.push(`> - **Précision du cours :** ${n.verifiedTruth}`);
      lines.push("");
    }
  }

  // --- PARTIE 2 (MODE 1 v3.1) : AU-DELÀ DES DIAPOSITIVES ---
  if (
    doc.mode === "objectives_verbatim" &&
    Array.isArray(doc.beyondSlidesInsights) &&
    doc.beyondSlidesInsights.length > 0
  ) {
    lines.push("## Au-delà des diapositives — Ce que le cours n'explicite pas");
    lines.push("");
    for (const ins of doc.beyondSlidesInsights) {
      const refTag = fmtRefs(ins.sourceRefs, doc.sourceUnitLabel);
      lines.push(`### ${ins.title} ${refTag}`.trim());
      lines.push("");
      lines.push(ins.whyItMatters);
      if (ins.practicalTakeaway) {
        lines.push("");
        lines.push(`- **Réflexe à retenir :** ${ins.practicalTakeaway}`);
      }
      lines.push("");
    }
  }

  // --- ARSENAL JOUR J (MODE 2) ---
  if (doc.mode === "drive_objective_strategy") {
    if (doc.confrontationMatrix) {
      const m = doc.confrontationMatrix;
      lines.push(`## ${m.title}`);
      lines.push("");
      lines.push(
        `| ${escapeTableCell(m.criteriaColumnLabel)} | ${m.comparedEntities
          .map(escapeTableCell)
          .join(" | ")} |`
      );
      lines.push(
        `| --- | ${m.comparedEntities.map(() => "---").join(" | ")} |`
      );
      for (const row of m.rows) {
        const padded = [...row.values];
        while (padded.length < m.comparedEntities.length) padded.push("—");
        lines.push(
          `| **${escapeTableCell(row.criterion)}** | ${padded
            .slice(0, m.comparedEntities.length)
            .map(escapeTableCell)
            .join(" | ")} |`
        );
      }
      lines.push("");
    }

    if (doc.strategicTraps.length > 0) {
      lines.push("## Pièges stratégiques à verrouiller");
      lines.push("");
      for (const t of doc.strategicTraps) {
        const rawRefs = fmtRefs(t.sourceRefs, doc.sourceUnitLabel);
        const srcTag = t.citedExamRef
          ? `(${t.citedExamRef}${rawRefs ? ` · ${rawRefs.slice(1, -1)}` : ""})`
          : rawRefs;
        lines.push(`> **[PIÈGE] ${t.title}** ${srcTag}`.trim());
        lines.push(`> - **Erreur fréquente :** ${t.falseBelief}`);
        lines.push(`> - **Vérité du cours :** ${t.verifiedTruth}`);
        if (t.formatAlert) {
          lines.push(`> - **Attention consigne :** ${t.formatAlert}`);
        }
        lines.push("");
      }
    }

    lines.push(`# PARTIE IV — ${doc.operationalPlaybook.title.toUpperCase()}`);
    lines.push("");
    lines.push(`*Format ciblé : ${doc.operationalPlaybook.targetFormat}*`);
    lines.push("");
    for (const s of doc.operationalPlaybook.steps) {
      lines.push(
        `> **[ÉTAPE] Étape ${s.stepNumber} — ${s.action}** ${fmtRefs(
          s.sourceRefs,
          doc.sourceUnitLabel
        )}`.trim()
      );
      lines.push(`> ${s.reflexDetail}`);
      lines.push("");
    }
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Compile un cours (PDF natif <= 20 Mo ou texte structuré + annales optionnelles)
 * via l'unique Edge Function souveraine `summary-compiler` (`rem-v3-dual`).
 *
 * Politique absolue : échoue explicitement si le serveur ou le Quality Gate rejette le lot.
 * Ne génère JAMAIS de faux résumé local ni de contenu de secours déterministe.
 */
export async function compileSummaryStrict(
  params: CompileSummaryParams
): Promise<CompileSummaryResponse> {
  const {
    mode,
    courseTitle,
    forcedDiscipline,
    courseId,
    courseStoragePath: providedStoragePath,
    courseFile,
    courseText,
    predefinedObjectives,
    examFiles,
    signal,
    onProgress,
  } = params;

  if (signal?.aborted) {
    throw new Error("Compilation annulée.");
  }

  onProgress?.(1, 3, "Préparation du support pour le compilateur universel…");

  let courseStoragePath: string | undefined =
    providedStoragePath?.trim() || undefined;
  let uploadedTempPath: string | null = null;

  if (courseFile && isPdfFile(courseFile)) {
    if (courseFile.size <= MAX_RELAY_PDF_BYTES) {
      const { data: authData, error: authErr } = await supabase.auth.getUser();
      const userId = authData?.user?.id;
      if (authErr || !userId) {
        throw new Error(
          "Session requise pour transférer un PDF vers le compilateur multimodal."
        );
      }

      onProgress?.(
        1,
        3,
        "Transfert sécurisé du PDF (lecture multimodale zéro-RAM des schémas)…"
      );

      let lastUploadErr: string | null = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        if (signal?.aborted) {
          throw new Error("Compilation annulée.");
        }
        const ext = courseFile.name.split(".").pop()?.toLowerCase() || "pdf";
        const tempPath = `tmp/${userId}/${createTempUuid()}.${ext}`;
        try {
          const { error: uploadErr } = await supabase.storage
            .from(TMP_STORAGE_BUCKET)
            .upload(tempPath, courseFile, {
              contentType: courseFile.type || "application/pdf",
              upsert: false,
            });
          if (!uploadErr) {
            courseStoragePath = tempPath;
            uploadedTempPath = tempPath;
            lastUploadErr = null;
            break;
          }
          lastUploadErr = uploadErr.message || "Échec du transfert";
        } catch (err) {
          lastUploadErr = err instanceof Error ? err.message : String(err);
        }

        const isTransient =
          /failed to fetch|network|reset|econnreset|timeout|503|502|504|load failed/i.test(
            lastUploadErr || ""
          );
        if (attempt < 2 && isTransient) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        break;
      }

      if (lastUploadErr && !courseStoragePath) {
        const fallbackTextLen = (courseText || "").trim().length;
        if (fallbackTextLen >= 120) {
          console.warn(
            `[summaryCompilerClient] Upload PDF interrompu (${lastUploadErr}) — bascule automatique sur le texte extrait localement.`
          );
        } else {
          throw new Error(
            `Impossible de transférer le PDF vers le stockage sécurisé : ${lastUploadErr}`
          );
        }
      }
    } else if (!courseText || courseText.trim().length < 80) {
      throw new Error(
        "Ce PDF dépasse la limite de 50 Mo et aucun texte exploitable n'a pu être extrait."
      );
    }
  }

  if (signal?.aborted) {
    if (uploadedTempPath) {
      await supabase.storage
        .from(TMP_STORAGE_BUCKET)
        .remove([uploadedTempPath])
        .catch(() => undefined);
    }
    throw new Error("Compilation annulée.");
  }

  const trimmedText = (courseText || "").trim();
  if (!courseStoragePath && !courseId && trimmedText.length < 40) {
    throw new Error(
      "Aucun support de cours exploitable : importez un PDF/DOCX/PPTX, choisissez un cours enregistré ou collez votre texte."
    );
  }

  const cleanPredefined = (predefinedObjectives || [])
    .map((o) => o.trim())
    .filter((o) => o.length > 3);

  const cleanExams = (examFiles || [])
    .filter((e) => e.content && e.content.trim().length > 20)
    .map((e) => ({
      fileName: e.fileName,
      content: e.content,
    }));

  onProgress?.(
    2,
    3,
    mode === "drive_objective_strategy"
      ? cleanExams.length > 0
        ? "Audit forensique 100 % du cours, compilation Rem et Arsenal Jour J…"
        : "Compilation Rem stratégique et démarche opérationnelle en examen…"
      : "Compilation Rem calibrée Bloom et vérification qualité anti-hallucination…"
  );

  try {
    const payload = await invokeSummaryCompilerNdjson({
      requestBody: {
        mode,
        courseTitle: courseTitle?.trim() || undefined,
        forcedDiscipline: forcedDiscipline?.trim() || undefined,
        courseId: courseId || undefined,
        courseStoragePath,
        courseText:
          !courseStoragePath && trimmedText.length > 0
            ? trimmedText
            : trimmedText.length > 0
            ? trimmedText.slice(0, 120_000)
            : undefined,
        fileName: courseFile?.name || undefined,
        predefinedObjectives:
          cleanPredefined.length > 0 ? cleanPredefined : undefined,
        examFiles: cleanExams.length > 0 ? cleanExams : undefined,
      },
      signal,
      onProgress,
    });

    if (signal?.aborted) {
      throw new Error("Compilation annulée.");
    }

    if (!payload?.ok || !isCompiledSummaryDocument(payload.document)) {
      const formattedViolations = Array.isArray(payload?.violations)
        ? payload.violations.map(formatViolationEntry).filter(Boolean).slice(0, 3)
        : [];
      const violationsText =
        formattedViolations.length > 0 ? ` (${formattedViolations.join(" · ")})` : "";
      throw new Error(
        payload?.message ||
          payload?.error ||
          `Réponse invalide du compilateur de synthèse.${violationsText}`
      );
    }

    onProgress?.(5, 5, "Assemblage final et validation du document structuré…");

    const markdown = compiledDocToMarkdown(payload.document);
    const meta: CompileSummaryMeta = payload.meta || {
      schemaVersion: "rem-v3-dual",
      mode: payload.document.mode,
      model: "anthropic/claude-haiku-4.5",
      archetype: payload.document.archetype,
      usedMultimodalPdf: Boolean(courseStoragePath),
      usedExplicitCache: false,
      objectivesCount: payload.document.objectives.length,
      ms: 0,
    };

    return {
      document: payload.document,
      markdown,
      meta,
    };
  } catch (err) {
    if (uploadedTempPath) {
      await supabase.storage
        .from(TMP_STORAGE_BUCKET)
        .remove([uploadedTempPath])
        .catch(() => undefined);
    }
    throw err;
  }
}
