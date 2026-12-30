// supabase/functions/_shared/summary-core/schema.ts
// Source unique de vérité — Contrat Dual Rem-Based Universel (rem-v3-dual / v3.1)
// Mode 1 (objectives_verbatim) : Synthèse fidèle calibrée Bloom + nuances réelles du cours (zéro jargon QCM).
// Mode 2 (drive_objective_strategy) : Audit forensique sur 100 % du cours (objectifs + hors-objectifs) + Arsenal Jour J (matrice + pièges + démarche opérationnelle obligatoire).
import { z } from "https://esm.sh/zod@3.23.8";

/* ============================================================================
 * 1. ENUMS & PRIMITIVES UNIVERSELLES (100 % AGNOSTIQUES DE LA MATIÈRE)
 * ========================================================================== */

export const RemRoleSchema = z.enum([
  "concept_definition",         // Définition canonique, cadre, formule fondamentale
  "structure_and_components",   // Anatomie, histologie, structure moléculaire, architecture
  "process_or_mechanism",       // Physiopathologie, voie métabolique, cycle, algorithme, mécanisme d'action
  "criteria_or_taxonomy",       // Classifications, scores, critères diagnostiques, typologies
  "comparison_or_differential", // Tableaux comparatifs, diagnostics différentiels nommés, distinctions
  "application_or_protocol",    // Conduite à tenir, traitement, posologies, méthode de calcul, procédure
  "pitfall_or_exception",       // Contre-indication, paradoxe, exception, erreur classique du domaine
  "context_recall",             // Rappel bref de contexte utile (intérêt, épidémio, prérequis — 2 à 4 puces max)
  "active_recall",              // Question de rappel actif (Recto -> Verso — réservé Mode 2 & rétrocompatibilité)
]);

export const PresentationModeSchema = z.enum(["prose", "outline", "table"]);

export const OutlineItemSchema = z.object({
  /** Terme directeur court mis en gras avant le texte (optionnel) */
  lead: z.string().trim().max(90).optional(),
  /** Contenu principal de l'item de niveau 1 (puce losange ❖) */
  text: z.string().trim().min(2),
  /** Sous-détails de niveau 2 (puce tiret –), uniquement si nécessaire */
  subItems: z.array(z.string().trim().min(2)).max(10).default([]),
});

export type PresentationMode = z.infer<typeof PresentationModeSchema>;
export type OutlineItem = z.infer<typeof OutlineItemSchema>;

export const ObjectiveDensityProfileSchema = z.enum([
  "concise_list",               // Définition pure ou liste courte (1–2 blocs)
  "exhaustive_criteria",        // Critères, signes de gravité, sous-types, seuils, classifications (ZÉRO amputation)
  "diagram_mechanism",          // Chaîne causale, voie métabolique, mécanisme ou schéma à préserver intact
  "comparative_matrix",         // Comparaison d'entités, formes cliniques, bilans ou protocoles (tableau complet)
]);

export const BeyondSlidesInsightCategorySchema = z.enum([
  "implicit_mechanism",         // Pourquoi profond non explicité sur les diapositives
  "hidden_trap",                // Confusion ou piège conceptuel subtil que le cours ne souligne pas
  "practical_reflex",           // Réflexe pratique / décisionnel concret tiré du cours
  "missing_bridge",             // Passerelle logique reliant deux objectifs ou prérequis du cours
]);

export const CourseArchetypeSchema = z.enum([
  "clinical_pathology",         // Pathologies, syndromes, sémiologie, prise en charge
  "morphology_anatomy",         // Anatomie, histologie, embryologie, imagerie
  "fundamental_mechanism",      // Physiologie, biochimie, biophysique, biologie cellulaire/moléculaire
  "pharmacology_therapeutics",  // Pharmacologie, toxicologie, classes médicamenteuses
  "microbiology_parasitology",  // Bactério, viro, parasito, myco, immuno fondamentale
  "quantitative_methodology",   // Biostatistiques, épidémiologie, santé publique, physique/maths
  "law_humanities",             // Droit, économie, gestion, sciences humaines, éthique
  "engineering_cs",             // Informatique, algorithmique, ingénierie, systèmes
  "general_academic",           // Tout autre cours universitaire
]);

export const CognitiveScopeSchema = z.enum([
  "define_identify",            // Définir, citer, nommer, énumérer
  "describe_structure",         // Décrire une structure, anatomie, signes, organisation
  "explain_mechanism",          // Expliquer un mécanisme, physiopathologie, voie, fonctionnement
  "classify_compare",           // Classer, différencier, comparer, stadifier
  "diagnose_evaluate",          // Diagnostiquer, interpréter un bilan, évaluer un pronostic/risque
  "apply_solve",                // Traiter, prescrire, calculer, résoudre, conduire une procédure
]);

export const StructureSourceSchema = z.enum([
  "verbatim_objectives_slide",
  "student_provided_objectives",
  "canonical_course_plan",
]);

export const ExamFormatSchema = z.enum([
  "qcm_single",
  "qcm_multiple",
  "qcm_groupage_jumelage",
  "clinical_case",
  "qroc_short_answer",
  "essay_dissertation",
  "problem_solving",
  "practical_oral",
  "other",
]);

export const GEMINI_EXAM_FORMAT_ENUM = [
  "qcm_single",
  "qcm_multiple",
  "qcm_groupage_jumelage",
  "clinical_case",
  "qroc_short_answer",
  "essay_dissertation",
  "problem_solving",
  "practical_oral",
  "other",
] as const;

export const GEMINI_ARCHETYPE_ENUM = [
  "clinical_pathology",
  "morphology_anatomy",
  "fundamental_mechanism",
  "pharmacology_therapeutics",
  "microbiology_parasitology",
  "quantitative_methodology",
  "law_humanities",
  "engineering_cs",
  "general_academic",
] as const;

export const GEMINI_COGNITIVE_SCOPE_ENUM = [
  "define_identify",
  "describe_structure",
  "explain_mechanism",
  "classify_compare",
  "diagnose_evaluate",
  "apply_solve",
] as const;

export const GEMINI_REM_ROLE_ENUM = [
  "concept_definition",
  "structure_and_components",
  "process_or_mechanism",
  "criteria_or_taxonomy",
  "comparison_or_differential",
  "application_or_protocol",
  "pitfall_or_exception",
  "context_recall",
  "active_recall",
] as const;

/** Enum Mode 1 v3.1 : remplace active_recall par context_recall (aucune carte Q/R en Mode 1) */
export const GEMINI_MODE1_REM_ROLE_ENUM = [
  "concept_definition",
  "structure_and_components",
  "process_or_mechanism",
  "criteria_or_taxonomy",
  "comparison_or_differential",
  "application_or_protocol",
  "pitfall_or_exception",
  "context_recall",
] as const;

/** Enum Mode 2 isolé : conserve exactement les 8 rôles Mode 2 sans fuite de context_recall */
export const GEMINI_MODE2_REM_ROLE_ENUM = [
  "concept_definition",
  "structure_and_components",
  "process_or_mechanism",
  "criteria_or_taxonomy",
  "comparison_or_differential",
  "application_or_protocol",
  "pitfall_or_exception",
  "active_recall",
] as const;

export const GEMINI_DENSITY_PROFILE_ENUM = [
  "concise_list",
  "exhaustive_criteria",
  "diagram_mechanism",
  "comparative_matrix",
] as const;

export const GEMINI_INSIGHT_CATEGORY_ENUM = [
  "implicit_mechanism",
  "hidden_trap",
  "practical_reflex",
  "missing_bridge",
] as const;

/* ============================================================================
 * 2. SCHÉMAS ZOD STRUCTURELS (ROBUSTES FACE AUX SORTIES LLM DENSES)
 * ========================================================================== */

const FRENCH_STOPWORDS = new Set([
  "dans", "pour", "avec", "cette", "entre", "elles", "selon", "comme", "ainsi",
  "leurs", "toute", "toutes", "autres", "autre", "apres", "avant", "avoir",
  "etre", "sont", "mais", "plus", "moins", "tres", "sans", "sous", "vers",
  "chez", "dont", "lors", "quand", "chaque", "peut", "doit", "fait", "faire",
  "quels", "quelle", "quelles", "quel", "comment", "pourquoi", "definir",
  "decrire", "expliquer", "notion", "cours", "objectif", "etape", "examen",
]);

function extractPositiveInts(val: unknown): number[] {
  const out = new Set<number>();
  const ingest = (item: unknown) => {
    if (typeof item === "number") {
      const n = Math.trunc(item);
      if (Number.isFinite(n) && n >= 1) out.add(n);
      return;
    }
    if (typeof item !== "string") return;
    const trimmed = item.trim();
    if (!trimmed) return;
    // D'abord étendre les plages raisonnables ex. "12-14" ou "Diapos 5–7"
    const rangeRx = /(\d+)\s*[-–—]\s*(\d+)/g;
    let m: RegExpExecArray | null;
    while ((m = rangeRx.exec(trimmed)) !== null) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (Number.isFinite(a) && Number.isFinite(b) && a >= 1 && b >= a && b - a <= 20) {
        for (let k = a; k <= b; k++) out.add(k);
      }
    }
    // Puis extraire tous les entiers positifs isolés (ex. "Page 12", "12, 15")
    const numRx = /\d+/g;
    while ((m = numRx.exec(trimmed)) !== null) {
      const n = Number(m[0]);
      if (Number.isFinite(n) && n >= 1) out.add(n);
    }
  };

  if (Array.isArray(val)) {
    for (const item of val) ingest(item);
  } else {
    ingest(val);
  }
  return Array.from(out);
}

function extractFallbackKeywords(text: string): string[] {
  const tokens = String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-zA-Z0-9]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 5 && !FRENCH_STOPWORDS.has(t.toLowerCase()));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tokens) {
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= 3) break;
  }
  return out.length > 0 ? out : ["cours"];
}

function normalizeRemRole(val: unknown): string {
  const s = String(val ?? "").trim().toLowerCase();
  if ((GEMINI_REM_ROLE_ENUM as readonly string[]).includes(s)) return s;
  if (/context|pr[ée]requis|int[ée]r[êe]t|rappel\s+de\s+contexte/.test(s)) {
    return "context_recall";
  }
  if (/recall|rappel|quiz/.test(s)) return "active_recall";
  if (/pitfall|piege|piège|trap|except|contre/.test(s)) return "pitfall_or_exception";
  if (/protocol|appli|trait|posolog|calcul|conduite/.test(s)) return "application_or_protocol";
  if (/compar|differ|différ|distinc/.test(s)) return "comparison_or_differential";
  if (/criter|critèr|taxonom|classif|score|stadi/.test(s)) return "criteria_or_taxonomy";
  if (/process|mecan|mécan|physiopath|voie|cycle|algor/.test(s)) return "process_or_mechanism";
  if (/struct|compos|anatom|histolog|morpho|signe|clin/.test(s)) return "structure_and_components";
  return "concept_definition";
}

function normalizeDensityProfile(val: unknown): string {
  const s = String(val ?? "").trim().toLowerCase();
  if ((GEMINI_DENSITY_PROFILE_ENUM as readonly string[]).includes(s)) return s;
  if (/concis|short|list/.test(s)) return "concise_list";
  if (/diagram|mecan|mécan|flow|chain/.test(s)) return "diagram_mechanism";
  if (/compar|matrix|table|differ/.test(s)) return "comparative_matrix";
  return "exhaustive_criteria";
}

function normalizeInsightCategory(val: unknown): string {
  const s = String(val ?? "").trim().toLowerCase();
  if ((GEMINI_INSIGHT_CATEGORY_ENUM as readonly string[]).includes(s)) return s;
  if (/trap|piege|piège|confus|erreur/.test(s)) return "hidden_trap";
  if (/reflex|pratiq|conduite|action/.test(s)) return "practical_reflex";
  if (/bridge|lien|passerelle|synthes/.test(s)) return "missing_bridge";
  return "implicit_mechanism";
}

function normalizeArchetype(val: unknown): string {
  const s = String(val ?? "").trim().toLowerCase();
  if ((GEMINI_ARCHETYPE_ENUM as readonly string[]).includes(s)) return s;
  return "general_academic";
}

function normalizeCognitiveScope(val: unknown): string {
  const s = String(val ?? "").trim().toLowerCase();
  if ((GEMINI_COGNITIVE_SCOPE_ENUM as readonly string[]).includes(s)) return s;
  return "describe_structure";
}

function normalizeStructureSource(val: unknown): string {
  const s = String(val ?? "").trim().toLowerCase();
  if (
    s === "verbatim_objectives_slide" ||
    s === "student_provided_objectives" ||
    s === "canonical_course_plan"
  ) {
    return s;
  }
  return "canonical_course_plan";
}

function normalizeSourceUnitLabel(val: unknown): "Page" | "Diapo" | "Section" {
  const s = String(val ?? "").trim().toLowerCase();
  if (/diapo|slide/.test(s)) return "Diapo";
  if (/section|partie|chapitre/.test(s)) return "Section";
  return "Page";
}

function normalizeExamRelevance(val: unknown): "core" | "high_yield" | "trap" {
  const s = String(val ?? "").trim().toLowerCase();
  if (s === "high_yield" || /high|yield|priorit/.test(s)) return "high_yield";
  if (s === "trap" || /trap|piege|piège/.test(s)) return "trap";
  return "core";
}

const SafeRemRoleSchema = z.preprocess(normalizeRemRole, RemRoleSchema);
const SafeDensityProfileSchema = z.preprocess(
  normalizeDensityProfile,
  ObjectiveDensityProfileSchema
);
const SafeInsightCategorySchema = z.preprocess(
  normalizeInsightCategory,
  BeyondSlidesInsightCategorySchema
);
const SafeCourseArchetypeSchema = z.preprocess(normalizeArchetype, CourseArchetypeSchema);
const SafeCognitiveScopeSchema = z.preprocess(normalizeCognitiveScope, CognitiveScopeSchema);
const SafeStructureSourceSchema = z.preprocess(normalizeStructureSource, StructureSourceSchema);
const SafeSourceUnitLabelSchema = z.preprocess(
  normalizeSourceUnitLabel,
  z.enum(["Page", "Diapo", "Section"])
);
const SafeExamRelevanceSchema = z.preprocess(
  normalizeExamRelevance,
  z.enum(["core", "high_yield", "trap"])
);

const NonEmptyStringArray = (maxItems = 20) =>
  z.preprocess(
    (val) =>
      Array.isArray(val)
        ? val
            .map((s) => String(s ?? "").trim())
            .filter((s) => s.length > 0)
            .slice(0, maxItems)
        : [],
    z.array(z.string())
  );

const OptionalPositiveIntArray = z.preprocess(
  (val) => extractPositiveInts(val),
  z.array(z.number().int().positive())
);

const PositiveIntArray = z.preprocess(
  (val) => extractPositiveInts(val),
  z.array(z.number().int().positive()).min(1)
);

const OptionalTrimmedString = z.preprocess(
  (val) =>
    typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined,
  z.string().optional()
);

export const RemTableSchema = z.object({
  headers: z.array(z.string().min(1)).min(2).max(12),
  rows: z.array(z.array(z.string())).min(1).max(80),
});

const SafeOptionalTableSchema = z.preprocess((val) => {
  if (!val || typeof val !== "object") return undefined;
  const t = val as { headers?: unknown; rows?: unknown };
  if (!Array.isArray(t.headers) || t.headers.length < 2) return undefined;
  if (!Array.isArray(t.rows) || t.rows.length < 1) return undefined;
  const headers = t.headers
    .slice(0, 12)
    .map((h) => String(h ?? "").trim() || "—");
  const rows = t.rows
    .filter((r): r is unknown[] => Array.isArray(r) && r.length > 0)
    .slice(0, 80)
    .map((r) => r.map((c) => String(c ?? "").trim()));
  if (headers.length < 2 || rows.length < 1) return undefined;
  return { headers, rows };
}, RemTableSchema.optional());

export const SourceAnchorSchema = z.object({
  page: z.coerce.number().int().positive(),
  /** Court extrait littéral (4 à 160 car.) présent sur cette page/diapo pour le surlignage temps réel */
  quote: z.string().trim().min(4).max(160),
});

export type SourceAnchor = z.infer<typeof SourceAnchorSchema>;

function sanitizeSourceAnchors(val: unknown): SourceAnchor[] {
  if (!Array.isArray(val)) return [];
  const out: SourceAnchor[] = [];
  const seen = new Set<string>();
  for (const item of val) {
    if (!item || typeof item !== "object") continue;
    const obj = item as { page?: unknown; quote?: unknown };
    const page = Math.trunc(Number(obj.page));
    const quote = String(obj.quote ?? "").trim().slice(0, 160);
    if (!Number.isFinite(page) || page < 1 || quote.length < 4) continue;
    const key = `${page}:${quote.toLowerCase().slice(0, 48)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ page, quote });
    if (out.length >= 6) break;
  }
  return out;
}

function sanitizeOutlineItems(val: unknown): OutlineItem[] {
  if (!Array.isArray(val)) return [];
  const out: OutlineItem[] = [];
  for (const raw of val) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as { lead?: unknown; text?: unknown; subItems?: unknown };
    const cleanLead =
      typeof obj.lead === "string" ? obj.lead.trim().slice(0, 90) : "";
    let cleanText = typeof obj.text === "string" ? obj.text.trim() : "";
    const cleanSubs = Array.isArray(obj.subItems)
      ? obj.subItems
          .map((s) => String(s ?? "").trim())
          .filter((s) => s.length >= 2)
          .slice(0, 10)
      : [];
    let finalLead: string | undefined = cleanLead || undefined;
    if (cleanText.length < 2) {
      if (cleanLead.length >= 2) {
        cleanText = cleanLead;
        finalLead = undefined;
      } else {
        continue;
      }
    }
    out.push({
      ...(finalLead ? { lead: finalLead } : {}),
      text: cleanText,
      subItems: cleanSubs,
    });
    if (out.length >= 16) break;
  }
  return out;
}

const SafePresentationModeSchema = z.preprocess((val) => {
  const s = String(val ?? "").trim().toLowerCase();
  if (s === "prose" || s === "outline" || s === "table") return s;
  return "outline";
}, PresentationModeSchema);

function preprocessRawRemBlock(val: unknown): unknown {
  if (!val || typeof val !== "object") return val;
  const b = val as Record<string, unknown>;
  const rawTitle = String(b.title ?? "").trim();
  const rawStatement = String(b.statement ?? "").trim();
  const rawChildren = Array.isArray(b.children)
    ? b.children.map((s) => String(s ?? "").trim()).filter(Boolean)
    : [];
  const rawOutline = sanitizeOutlineItems(b.outlineItems);
  const firstOutlineText = rawOutline[0]
    ? `${rawOutline[0].lead || ""} ${rawOutline[0].text}`.trim()
    : "";
  const safeTitle =
    rawTitle || rawStatement.slice(0, 90) || firstOutlineText.slice(0, 90) || "Notion";
  const rawId = String(b.id ?? "").trim();
  const rawKw = Array.isArray(b.anchorKeywords)
    ? b.anchorKeywords.map((s) => String(s ?? "").trim()).filter(Boolean)
    : [];
  const safeKw =
    rawKw.length > 0
      ? rawKw.slice(0, 20)
      : extractFallbackKeywords(
          `${safeTitle} ${rawStatement} ${firstOutlineText} ${rawChildren[0] || ""}`
        );
  return {
    ...b,
    id: rawId || "rem-block",
    title: safeTitle,
    statement: rawStatement,
    anchorKeywords: safeKw,
  };
}

const BaseRemBlockObjectSchema = z.object({
  id: z.string().trim().min(1),
  role: SafeRemRoleSchema,
  presentationMode: SafePresentationModeSchema.default("outline"),
  title: z
    .string()
    .trim()
    .min(1)
    .transform((s) => s.slice(0, 300)),
  statement: z.string().trim().default(""),
  outlineItems: z.preprocess(
    sanitizeOutlineItems,
    z.array(OutlineItemSchema).max(16).default([])
  ),
  children: NonEmptyStringArray(30).default([]),
  table: SafeOptionalTableSchema,
  sourceRefs: OptionalPositiveIntArray,
  sourceAnchors: z.preprocess(
    sanitizeSourceAnchors,
    z.array(SourceAnchorSchema).max(6).default([])
  ),
  anchorKeywords: NonEmptyStringArray(20).refine((arr) => arr.length >= 1, {
    message: "Au moins un anchorKeyword non vide est requis",
  }),
  examRelevance: SafeExamRelevanceSchema.default("core"),
});

export const RemBlockSchema = z.preprocess(
  preprocessRawRemBlock,
  BaseRemBlockObjectSchema
);

export const ExamHitBadgeSchema = z.object({
  examRef: z.string().trim().min(1),
  testedAngle: z.string().trim().min(1),
});

function sanitizeExamHitsArray(val: unknown): Array<{ examRef: string; testedAngle: string }> {
  if (!Array.isArray(val)) return [];
  const out: Array<{ examRef: string; testedAngle: string }> = [];
  for (const item of val) {
    if (typeof item === "string") {
      const ref = item.trim();
      if (ref) out.push({ examRef: ref, testedAngle: "Notion évaluée aux annales" });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const obj = item as { examRef?: unknown; testedAngle?: unknown };
    const ref = String(obj.examRef ?? "").trim();
    if (!ref) continue;
    const angle = String(obj.testedAngle ?? "").trim() || "Notion évaluée aux annales";
    out.push({ examRef: ref, testedAngle: angle });
  }
  return out;
}

export const Mode2RemBlockSchema = z.preprocess(
  preprocessRawRemBlock,
  BaseRemBlockObjectSchema.extend({
    examHits: z.preprocess(
      sanitizeExamHitsArray,
      z.array(ExamHitBadgeSchema).default([])
    ),
  })
);

function filterValidRawBlocks(val: unknown): unknown[] {
  if (!Array.isArray(val)) return [];
  return val.filter((item) => {
    if (!item || typeof item !== "object") return false;
    const b = item as Record<string, unknown>;
    const title = String(b.title ?? "").trim();
    const statement = String(b.statement ?? "").trim();
    const hasOutline = Array.isArray(b.outlineItems) && b.outlineItems.length > 0;
    return title.length > 0 || statement.length > 0 || hasOutline;
  });
}

function preprocessRawTrap(val: unknown): unknown {
  if (!val || typeof val !== "object") return val;
  const t = val as Record<string, unknown>;
  const title = String(t.title ?? "").trim();
  const falseBelief = String(t.falseBelief ?? "").trim();
  const verifiedTruth = String(t.verifiedTruth ?? "").trim();
  const rawKw = Array.isArray(t.anchorKeywords)
    ? t.anchorKeywords.map((s) => String(s ?? "").trim()).filter(Boolean)
    : [];
  const safeKw =
    rawKw.length > 0
      ? rawKw.slice(0, 20)
      : extractFallbackKeywords(`${title} ${verifiedTruth}`);
  return {
    ...t,
    title,
    falseBelief,
    verifiedTruth,
    anchorKeywords: safeKw,
  };
}

function filterValidRawTraps(val: unknown): unknown[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item) => {
      if (!item || typeof item !== "object") return false;
      const t = item as Record<string, unknown>;
      return (
        String(t.title ?? "").trim().length > 0 &&
        String(t.falseBelief ?? "").trim().length > 0 &&
        String(t.verifiedTruth ?? "").trim().length > 0
      );
    })
    .slice(0, 20);
}

const BaseTrapObjectSchema = z.object({
  title: z.string().trim().min(1),
  falseBelief: z.string().trim().min(1),
  verifiedTruth: z.string().trim().min(1),
  sourceRefs: OptionalPositiveIntArray,
  anchorKeywords: NonEmptyStringArray(20).refine((arr) => arr.length >= 1, {
    message: "Au moins un anchorKeyword non vide est requis",
  }),
});

export const TrapItemSchema = z.preprocess(
  preprocessRawTrap,
  BaseTrapObjectSchema
);

export const StrategicTrapSchema = z.preprocess(
  (val) => {
    const base = preprocessRawTrap(val);
    if (!base || typeof base !== "object") return base;
    const t = base as Record<string, unknown>;
    const rawOrigin = String(t.origin ?? "").trim().toLowerCase();
    const origin =
      rawOrigin === "verified_exam_distractor" || /exam|annale|distract/.test(rawOrigin)
        ? "verified_exam_distractor"
        : "course_high_risk";
    return { ...t, origin };
  },
  BaseTrapObjectSchema.extend({
    origin: z
      .enum(["verified_exam_distractor", "course_high_risk"])
      .default("course_high_risk"),
    citedExamRef: OptionalTrimmedString,
    formatAlert: OptionalTrimmedString,
  })
);

/* ============================================================================
 * 3. PASSE 0 — MANIFESTE UNIVERSEL V3
 * ========================================================================== */

export const CourseManifestV3Schema = z.object({
  courseTitle: z.string().trim().min(1),
  discipline: z.string().trim().min(1),
  archetype: SafeCourseArchetypeSchema,
  structureSource: SafeStructureSourceSchema.default("canonical_course_plan"),
  expectedAxes: z.preprocess((val) => {
    const arr = Array.isArray(val)
      ? val.map((s) => String(s ?? "").trim()).filter(Boolean).slice(0, 12)
      : [];
    return arr.length > 0 ? arr : ["Notions fondamentales du cours"];
  }, z.array(z.string().min(1)).min(1)),
  authors: NonEmptyStringArray(12).default([]),
  sourceUnitLabel: SafeSourceUnitLabelSchema,
  totalSourceUnits: z.coerce.number().int().positive(),
  objectives: z
    .array(
      z.object({
        objectiveNumber: z.coerce.number().int().positive(),
        verbatimTitle: z.string().trim().min(1),
        cognitiveScope: SafeCognitiveScopeSchema.default("describe_structure"),
        densityProfile: SafeDensityProfileSchema.default("exhaustive_criteria"),
        mappedRefs: OptionalPositiveIntArray,
        peripheralRefs: OptionalPositiveIntArray.default([]),
      })
    )
    .min(1),
});

/* ============================================================================
 * 4. MODE 1 — OBJECTIFS VERBATIM / PLAN CANONIQUE (2 PARTIES v3.1)
 * ========================================================================== */

function preprocessRawInsight(val: unknown): unknown {
  if (!val || typeof val !== "object") return val;
  const item = val as Record<string, unknown>;
  const rawTitle = String(item.title ?? "").trim();
  const rawWhy = String(item.whyItMatters ?? "").trim();
  const rawId = String(item.id ?? "").trim();
  return {
    ...item,
    id: rawId || "insight-item",
    title: rawTitle,
    whyItMatters: rawWhy,
  };
}

function filterValidRawInsights(val: unknown): unknown[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item) => {
      if (!item || typeof item !== "object") return false;
      const obj = item as Record<string, unknown>;
      return (
        String(obj.title ?? "").trim().length > 0 &&
        String(obj.whyItMatters ?? "").trim().length > 0
      );
    })
    .slice(0, 8);
}

export const BeyondSlidesInsightSchema = z.preprocess(
  preprocessRawInsight,
  z.object({
    id: z.string().trim().min(1),
    category: SafeInsightCategorySchema,
    title: z
      .string()
      .trim()
      .min(1)
      .transform((s) => s.slice(0, 220)),
    relatedObjectiveNumbers: OptionalPositiveIntArray.default([]),
    whyItMatters: z.string().trim().min(1),
    practicalTakeaway: OptionalTrimmedString,
    sourceRefs: OptionalPositiveIntArray.default([]),
  })
);

export const Mode1Part2Schema = z.object({
  beyondSlidesInsights: z.preprocess(
    filterValidRawInsights,
    z.array(BeyondSlidesInsightSchema).max(8).default([])
  ),
});

export const Mode1ObjectiveGroupSchema = z.object({
  objectiveNumber: z.coerce.number().int().positive(),
  verbatimTitle: z.string().trim().min(1),
  cognitiveScope: SafeCognitiveScopeSchema.default("describe_structure"),
  densityProfile: SafeDensityProfileSchema.optional(),
  mappedRefs: OptionalPositiveIntArray,
  blocks: z.preprocess(filterValidRawBlocks, z.array(RemBlockSchema).min(1)),
});

export const Mode1BatchCompilationSchema = z.object({
  objectives: z.array(Mode1ObjectiveGroupSchema).min(1),
  courseNuances: z.preprocess(
    filterValidRawTraps,
    z.array(TrapItemSchema).default([])
  ),
});

export const Mode1ObjectivesDocumentSchema = z.object({
  schemaVersion: z.literal("rem-v3-dual"),
  mode: z.literal("objectives_verbatim"),
  structureSource: SafeStructureSourceSchema,
  courseTitle: z.string().trim().min(1),
  discipline: z.string().trim().min(1),
  archetype: SafeCourseArchetypeSchema,
  authors: z.array(z.string()),
  sourceUnitLabel: SafeSourceUnitLabelSchema,
  totalSourceUnits: z.coerce.number().int().positive(),
  objectives: z.array(Mode1ObjectiveGroupSchema).min(1),
  courseNuances: z.array(TrapItemSchema).min(0).max(20).default([]),
  beyondSlidesInsights: z.array(BeyondSlidesInsightSchema).max(8).default([]),
});

/* ============================================================================
 * 5. MODE 2 — AUDIT FORENSIQUE 100 % DU COURS + ARSENAL JOUR J (v3.1)
 * ========================================================================== */

function preprocessLedgerItem(val: unknown): unknown {
  if (!val || typeof val !== "object") return val;
  const q = val as Record<string, unknown>;
  const examRef = String(q.examRef ?? "").trim();
  const rawScope = String(q.coverageScope ?? "").trim().toLowerCase();
  const coverageScope = /outside|hors/.test(rawScope)
    ? "outside_objectives"
    : "objective";
  const rawObjNum = q.objectiveNumber;
  const parsedObjNum =
    rawObjNum === null || rawObjNum === undefined || rawObjNum === ""
      ? undefined
      : Math.trunc(Number(rawObjNum));
  const safeObjNum =
    parsedObjNum !== undefined && Number.isFinite(parsedObjNum) && parsedObjNum >= 1
      ? parsedObjNum
      : undefined;
  const rawTopic = String(q.topicLabel ?? "").trim();
  const rawSection = String(q.courseSectionLabel ?? "").trim();
  const rawAngle = String(q.testedAngle ?? "").trim();

  const courseSectionLabel =
    rawSection ||
    rawTopic ||
    (coverageScope === "objective" && safeObjNum
      ? `Objectif ${safeObjNum}`
      : "Hors-objectifs du cours");
  const topicLabel = rawTopic || courseSectionLabel || examRef;
  const testedAngle = rawAngle || topicLabel || "Notion évaluée aux annales";

  return {
    ...q,
    examRef,
    topicLabel,
    coverageScope,
    objectiveNumber: safeObjNum,
    courseSectionLabel,
    testedAngle,
  };
}

export const QuestionLedgerItemSchema = z.preprocess(
  preprocessLedgerItem,
  z.object({
    examRef: z.string().trim().min(1),
    topicLabel: z.string().trim().min(1),
    coverageScope: z.enum(["objective", "outside_objectives"]),
    objectiveNumber: z.number().int().positive().optional(),
    courseSectionLabel: z.string().trim().min(1),
    testedAngle: z.string().trim().min(1),
    realDistractor: z.preprocess(
      (val) => (typeof val === "string" ? val.trim() : ""),
      z.string()
    ),
    sourceRefs: OptionalPositiveIntArray,
    formatNote: OptionalTrimmedString,
  })
);

export const ObjectiveForensicHitSchema = z.object({
  objectiveNumber: z.coerce.number().int().positive(),
  exactMatches: z.coerce.number().int().nonnegative(),
  citedExams: NonEmptyStringArray(40).default([]),
  testedAngles: NonEmptyStringArray(40).default([]),
  realDistractors: NonEmptyStringArray(40).default([]),
  formatNotes: NonEmptyStringArray(20).default([]),
});

export const OutsideObjectiveHitSchema = z.object({
  courseSectionLabel: z.string().trim().min(1),
  exactMatches: z.coerce.number().int().positive(),
  citedExams: NonEmptyStringArray(40).refine((arr) => arr.length >= 1, {
    message: "Au moins une référence d'annale citée requise",
  }),
  testedAngles: NonEmptyStringArray(40).refine((arr) => arr.length >= 1, {
    message: "Au moins un angle testé requis",
  }),
  realDistractors: NonEmptyStringArray(40).default([]),
  sourceRefs: OptionalPositiveIntArray,
  formatNotes: NonEmptyStringArray(20).default([]),
});

export const RawForensicsPassSchema = z.object({
  hasMatches: z.preprocess((val) => Boolean(val), z.boolean()),
  detectedFormats: z.preprocess(
    (val) =>
      Array.isArray(val)
        ? val.filter((f) =>
            (GEMINI_EXAM_FORMAT_ENUM as readonly string[]).includes(String(f))
          )
        : [],
    z.array(ExamFormatSchema).default([])
  ),
  matchedQuestionsCount: z.coerce.number().int().nonnegative().default(0),
  reasonIfNoMatch: z.preprocess(
    (val) => (typeof val === "string" ? val.trim() : ""),
    z.string()
  ),
  questionLedger: z.preprocess(
    (val) =>
      Array.isArray(val)
        ? val.filter(
            (item) =>
              item &&
              typeof item === "object" &&
              String((item as Record<string, unknown>).examRef ?? "").trim().length > 0
          )
        : [],
    z.array(QuestionLedgerItemSchema).default([])
  ),
  objectiveHits: z.preprocess(
    (val) => (Array.isArray(val) ? val : []),
    z.array(ObjectiveForensicHitSchema).default([])
  ),
  outsideObjectiveHits: z.preprocess(
    (val) => (Array.isArray(val) ? val : []),
    z.array(OutsideObjectiveHitSchema).default([])
  ),
});

export const RealExamForensicsSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("no_exams_provided") }),
  z.object({
    status: z.literal("no_matching_questions"),
    scannedFiles: z.array(z.string()),
    detectedFormats: z.array(ExamFormatSchema).default([]),
    reason: z.string().trim().min(1),
  }),
  z.object({
    status: z.literal("matched"),
    scannedFiles: z.array(z.string()),
    detectedFormats: z.array(ExamFormatSchema).min(1),
    matchedQuestionsCount: z.coerce.number().int().positive(),
    inObjectivesCount: z.coerce.number().int().nonnegative(),
    outsideObjectivesCount: z.coerce.number().int().nonnegative(),
    questionLedger: z.array(QuestionLedgerItemSchema).min(1),
    objectiveHits: z.array(ObjectiveForensicHitSchema),
    outsideObjectiveHits: z.array(OutsideObjectiveHitSchema).default([]),
  }),
]);

export const YieldStatusSchema = z.enum([
  "proven_high_yield",
  "proven_tested",
  "untested_in_provided_exams",
  "no_exams_provided",
]);

const SafeYieldStatusSchema = z.preprocess((val) => {
  const s = String(val ?? "").trim();
  if (
    s === "proven_high_yield" ||
    s === "proven_tested" ||
    s === "untested_in_provided_exams" ||
    s === "no_exams_provided"
  ) {
    return s;
  }
  return "no_exams_provided";
}, YieldStatusSchema);

export const Mode2ObjectiveGroupSchema = z.object({
  objectiveNumber: z.coerce.number().int().positive(),
  verbatimTitle: z.string().trim().min(1),
  mappedRefs: OptionalPositiveIntArray,
  yieldStatus: SafeYieldStatusSchema.default("no_exams_provided"),
  examHitsCount: z.coerce.number().int().nonnegative().default(0),
  blocks: z.preprocess(filterValidRawBlocks, z.array(Mode2RemBlockSchema).min(1)),
});

export const Mode2BatchCompilationSchema = z.object({
  objectives: z.array(Mode2ObjectiveGroupSchema).min(1),
});

export const OutsideObjectiveBlocksBatchSchema = z.object({
  blocks: z.preprocess(
    filterValidRawBlocks,
    z.array(Mode2RemBlockSchema).default([])
  ),
});

export const ConfrontationMatrixSchema = z.object({
  title: z.string().trim().min(1),
  criteriaColumnLabel: z.string().trim().min(1),
  comparedEntities: z.array(z.string().trim().min(1)).min(2).max(8),
  rows: z
    .array(
      z.object({
        criterion: z.string().trim().min(1),
        values: z.array(z.string()).min(2),
      })
    )
    .min(1)
    .max(40),
  sourceRefs: PositiveIntArray,
});

const SafeOptionalConfrontationMatrixSchema = z.preprocess((val) => {
  if (!val || typeof val !== "object") return undefined;
  const m = val as {
    title?: unknown;
    criteriaColumnLabel?: unknown;
    comparedEntities?: unknown;
    rows?: unknown;
    sourceRefs?: unknown;
  };
  if (!Array.isArray(m.comparedEntities) || m.comparedEntities.length < 2) {
    return undefined;
  }
  const entities = m.comparedEntities
    .slice(0, 8)
    .map((e) => String(e ?? "").trim())
    .filter(Boolean);
  if (entities.length < 2) return undefined;

  if (!Array.isArray(m.rows) || m.rows.length < 1) return undefined;
  const rows = m.rows
    .slice(0, 40)
    .map((r) => {
      if (!r || typeof r !== "object") return null;
      const rowObj = r as { criterion?: unknown; values?: unknown };
      const criterion = String(rowObj.criterion ?? "").trim();
      if (!criterion || !Array.isArray(rowObj.values)) return null;
      const values = entities.map((_, idx) =>
        String(rowObj.values?.[idx] ?? "—").trim() || "—"
      );
      return { criterion, values };
    })
    .filter((r): r is { criterion: string; values: string[] } => Boolean(r));
  if (rows.length < 1) return undefined;

  const refs = extractPositiveInts(m.sourceRefs);
  if (refs.length === 0) return undefined;

  return {
    title: String(m.title ?? "").trim() || "Matrice de confrontation",
    criteriaColumnLabel:
      String(m.criteriaColumnLabel ?? "").trim() || "Critère",
    comparedEntities: entities,
    rows,
    sourceRefs: refs,
  };
}, ConfrontationMatrixSchema.optional());

export const PlaybookStepSchema = z.object({
  stepNumber: z.coerce.number().int().positive(),
  action: z.string().trim().min(1),
  reflexDetail: z.string().trim().min(1),
  sourceRefs: OptionalPositiveIntArray,
});

export const OperationalPlaybookSchema = z.preprocess(
  (val) => {
    const p = val && typeof val === "object" ? (val as Record<string, unknown>) : {};
    const rawSteps = Array.isArray(p.steps) ? p.steps : [];
    const cleanedSteps = rawSteps
      .filter((s) => s && typeof s === "object")
      .map((s, idx) => {
        const st = s as Record<string, unknown>;
        const action = String(st.action ?? "").trim();
        const reflexDetail = String(st.reflexDetail ?? "").trim();
        if (!action && !reflexDetail) return null;
        const n = Math.trunc(Number(st.stepNumber));
        return {
          ...st,
          stepNumber: Number.isFinite(n) && n >= 1 ? n : idx + 1,
          action: action || reflexDetail.slice(0, 80),
          reflexDetail: reflexDetail || action,
        };
      })
      .filter(Boolean)
      .slice(0, 12);
    return {
      title: String(p.title ?? "").trim() || "Démarche opérationnelle en examen",
      targetFormat:
        String(p.targetFormat ?? "").trim() || "Épreuve universitaire",
      steps: cleanedSteps,
    };
  },
  z.object({
    title: z.string().trim().min(1),
    targetFormat: z.string().trim().min(1),
    // Min 0 au parse brut afin que validateCompiledSummaryV3 déclenche la retentative Passe 3 (< 3 étapes) puis 422 si échec
    steps: z.array(PlaybookStepSchema).min(0).max(12),
  })
);

export const Mode2ArsenalPassSchema = z.object({
  confrontationMatrix: SafeOptionalConfrontationMatrixSchema,
  strategicTraps: z.preprocess(
    filterValidRawTraps,
    z.array(StrategicTrapSchema).max(20).default([])
  ),
  operationalPlaybook: OperationalPlaybookSchema,
});

export const Mode2StrategyDocumentSchema = z.object({
  schemaVersion: z.literal("rem-v3-dual"),
  mode: z.literal("drive_objective_strategy"),
  structureSource: SafeStructureSourceSchema,
  courseTitle: z.string().trim().min(1),
  discipline: z.string().trim().min(1),
  archetype: SafeCourseArchetypeSchema,
  authors: z.array(z.string()),
  sourceUnitLabel: SafeSourceUnitLabelSchema,
  totalSourceUnits: z.coerce.number().int().positive(),
  examForensics: RealExamForensicsSchema,
  objectives: z.array(Mode2ObjectiveGroupSchema).min(1),
  outsideObjectiveBlocks: z.array(Mode2RemBlockSchema).default([]),
  confrontationMatrix: SafeOptionalConfrontationMatrixSchema,
  strategicTraps: z.array(StrategicTrapSchema).min(0).max(20).default([]),
  operationalPlaybook: OperationalPlaybookSchema,
});

export const CompiledSummaryDocumentV3Schema = z.discriminatedUnion("mode", [
  Mode1ObjectivesDocumentSchema,
  Mode2StrategyDocumentSchema,
]);

export type RemRole = z.infer<typeof RemRoleSchema>;
export type ObjectiveDensityProfile = z.infer<typeof ObjectiveDensityProfileSchema>;
export type BeyondSlidesInsightCategory = z.infer<
  typeof BeyondSlidesInsightCategorySchema
>;
export type BeyondSlidesInsight = z.infer<typeof BeyondSlidesInsightSchema>;
export type CourseArchetype = z.infer<typeof CourseArchetypeSchema>;
export type CognitiveScope = z.infer<typeof CognitiveScopeSchema>;
export type StructureSource = z.infer<typeof StructureSourceSchema>;
export type ExamFormat = z.infer<typeof ExamFormatSchema>;
export type RemBlock = z.infer<typeof RemBlockSchema>;
export type Mode2RemBlock = z.infer<typeof Mode2RemBlockSchema>;
export type TrapItem = z.infer<typeof TrapItemSchema>;
export type StrategicTrap = z.infer<typeof StrategicTrapSchema>;
export type CourseManifestV3 = z.infer<typeof CourseManifestV3Schema>;
export type Mode1ObjectiveGroup = z.infer<typeof Mode1ObjectiveGroupSchema>;
export type Mode2ObjectiveGroup = z.infer<typeof Mode2ObjectiveGroupSchema>;
export type QuestionLedgerItem = z.infer<typeof QuestionLedgerItemSchema>;
export type ObjectiveForensicHit = z.infer<typeof ObjectiveForensicHitSchema>;
export type OutsideObjectiveHit = z.infer<typeof OutsideObjectiveHitSchema>;
export type RealExamForensics = z.infer<typeof RealExamForensicsSchema>;
export type ConfrontationMatrix = z.infer<typeof ConfrontationMatrixSchema>;
export type OperationalPlaybook = z.infer<typeof OperationalPlaybookSchema>;
export type Mode1ObjectivesDocument = z.infer<typeof Mode1ObjectivesDocumentSchema>;
export type Mode2StrategyDocument = z.infer<typeof Mode2StrategyDocumentSchema>;
export type CompiledSummaryDocumentV3 = z.infer<typeof CompiledSummaryDocumentV3Schema>;

/* ============================================================================
 * 6. SCHÉMAS JSON STRUCTURÉS GEMINI / OPENROUTER (OpenAPI 3.0 subset)
 * ========================================================================== */

const REM_BLOCK_TABLE_SCHEMA = {
  type: "OBJECT",
  required: ["headers", "rows"],
  properties: {
    headers: { type: "ARRAY", items: { type: "STRING" } },
    rows: {
      type: "ARRAY",
      items: { type: "ARRAY", items: { type: "STRING" } },
    },
  },
} as const;

export const GEMINI_SOURCE_ANCHORS_PROP = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    required: ["page", "quote"],
    properties: {
      page: { type: "INTEGER" },
      quote: { type: "STRING" },
    },
  },
} as const;

const REM_BLOCK_BASE_PROPERTIES = {
  id: { type: "STRING" },
  role: { type: "STRING", enum: GEMINI_REM_ROLE_ENUM },
  title: { type: "STRING" },
  statement: { type: "STRING" },
  children: { type: "ARRAY", items: { type: "STRING" } },
  table: REM_BLOCK_TABLE_SCHEMA,
  sourceRefs: { type: "ARRAY", items: { type: "INTEGER" } },
  sourceAnchors: GEMINI_SOURCE_ANCHORS_PROP,
  anchorKeywords: { type: "ARRAY", items: { type: "STRING" } },
  examRelevance: { type: "STRING", enum: ["core", "high_yield", "trap"] },
} as const;

export const GEMINI_MANIFEST_SCHEMA_V3 = {
  type: "OBJECT",
  required: [
    "courseTitle",
    "discipline",
    "archetype",
    "structureSource",
    "expectedAxes",
    "authors",
    "sourceUnitLabel",
    "totalSourceUnits",
    "objectives",
  ],
  properties: {
    courseTitle: { type: "STRING" },
    discipline: { type: "STRING" },
    archetype: { type: "STRING", enum: GEMINI_ARCHETYPE_ENUM },
    structureSource: {
      type: "STRING",
      enum: [
        "verbatim_objectives_slide",
        "student_provided_objectives",
        "canonical_course_plan",
      ],
    },
    expectedAxes: { type: "ARRAY", items: { type: "STRING" } },
    authors: { type: "ARRAY", items: { type: "STRING" } },
    sourceUnitLabel: { type: "STRING", enum: ["Page", "Diapo", "Section"] },
    totalSourceUnits: { type: "INTEGER" },
    objectives: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: [
          "objectiveNumber",
          "verbatimTitle",
          "cognitiveScope",
          "densityProfile",
          "mappedRefs",
          "peripheralRefs",
        ],
        properties: {
          objectiveNumber: { type: "INTEGER" },
          verbatimTitle: { type: "STRING" },
          cognitiveScope: { type: "STRING", enum: GEMINI_COGNITIVE_SCOPE_ENUM },
          densityProfile: { type: "STRING", enum: GEMINI_DENSITY_PROFILE_ENUM },
          mappedRefs: { type: "ARRAY", items: { type: "INTEGER" } },
          peripheralRefs: { type: "ARRAY", items: { type: "INTEGER" } },
        },
      },
    },
  },
} as const;

const MODE1_REM_BLOCK_PROPERTIES = {
  ...REM_BLOCK_BASE_PROPERTIES,
  role: { type: "STRING", enum: GEMINI_MODE1_REM_ROLE_ENUM },
  presentationMode: {
    type: "STRING",
    enum: ["prose", "outline", "table"],
  },
  outlineItems: {
    type: "ARRAY",
    items: {
      type: "OBJECT",
      required: ["text", "subItems"],
      properties: {
        lead: { type: "STRING" },
        text: { type: "STRING" },
        subItems: { type: "ARRAY", items: { type: "STRING" } },
      },
    },
  },
} as const;

export const GEMINI_MODE1_BATCH_SCHEMA_V31 = {
  type: "OBJECT",
  required: ["objectives"],
  properties: {
    objectives: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: [
          "objectiveNumber",
          "verbatimTitle",
          "cognitiveScope",
          "mappedRefs",
          "blocks",
        ],
        properties: {
          objectiveNumber: { type: "INTEGER" },
          verbatimTitle: { type: "STRING" },
          cognitiveScope: { type: "STRING", enum: GEMINI_COGNITIVE_SCOPE_ENUM },
          densityProfile: { type: "STRING", enum: GEMINI_DENSITY_PROFILE_ENUM },
          mappedRefs: { type: "ARRAY", items: { type: "INTEGER" } },
          blocks: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              required: [
                "id",
                "role",
                "presentationMode",
                "title",
                "statement",
                "outlineItems",
                "children",
                "sourceRefs",
                "sourceAnchors",
                "anchorKeywords",
                "examRelevance",
              ],
              properties: MODE1_REM_BLOCK_PROPERTIES,
            },
          },
        },
      },
    },
  },
} as const;

export const GEMINI_MODE1_PART2_SCHEMA = {
  type: "OBJECT",
  required: ["beyondSlidesInsights"],
  properties: {
    beyondSlidesInsights: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: [
          "id",
          "category",
          "title",
          "relatedObjectiveNumbers",
          "whyItMatters",
          "sourceRefs",
        ],
        properties: {
          id: { type: "STRING" },
          category: { type: "STRING", enum: GEMINI_INSIGHT_CATEGORY_ENUM },
          title: { type: "STRING" },
          relatedObjectiveNumbers: { type: "ARRAY", items: { type: "INTEGER" } },
          whyItMatters: { type: "STRING" },
          practicalTakeaway: { type: "STRING" },
          sourceRefs: { type: "ARRAY", items: { type: "INTEGER" } },
        },
      },
    },
  },
} as const;

export const GEMINI_MODE1_BATCH_SCHEMA = {
  type: "OBJECT",
  required: ["objectives", "courseNuances"],
  properties: {
    objectives: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: [
          "objectiveNumber",
          "verbatimTitle",
          "cognitiveScope",
          "mappedRefs",
          "blocks",
        ],
        properties: {
          objectiveNumber: { type: "INTEGER" },
          verbatimTitle: { type: "STRING" },
          cognitiveScope: { type: "STRING", enum: GEMINI_COGNITIVE_SCOPE_ENUM },
          mappedRefs: { type: "ARRAY", items: { type: "INTEGER" } },
          blocks: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              required: [
                "id",
                "role",
                "title",
                "statement",
                "children",
                "sourceRefs",
                "anchorKeywords",
                "examRelevance",
              ],
              properties: REM_BLOCK_BASE_PROPERTIES,
            },
          },
        },
      },
    },
    courseNuances: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: [
          "title",
          "falseBelief",
          "verifiedTruth",
          "sourceRefs",
          "anchorKeywords",
        ],
        properties: {
          title: { type: "STRING" },
          falseBelief: { type: "STRING" },
          verifiedTruth: { type: "STRING" },
          sourceRefs: { type: "ARRAY", items: { type: "INTEGER" } },
          anchorKeywords: { type: "ARRAY", items: { type: "STRING" } },
        },
      },
    },
  },
} as const;

export const GEMINI_MODE2_FORENSICS_SCHEMA = {
  type: "OBJECT",
  required: [
    "hasMatches",
    "detectedFormats",
    "reasonIfNoMatch",
    "questionLedger",
  ],
  properties: {
    hasMatches: { type: "BOOLEAN" },
    detectedFormats: {
      type: "ARRAY",
      items: { type: "STRING", enum: GEMINI_EXAM_FORMAT_ENUM },
    },
    reasonIfNoMatch: { type: "STRING" },
    questionLedger: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: [
          "examRef",
          "topicLabel",
          "coverageScope",
          "courseSectionLabel",
          "testedAngle",
          "realDistractor",
          "sourceRefs",
        ],
        properties: {
          examRef: { type: "STRING" },
          topicLabel: { type: "STRING" },
          coverageScope: {
            type: "STRING",
            enum: ["objective", "outside_objectives"],
          },
          objectiveNumber: { type: "INTEGER" },
          courseSectionLabel: { type: "STRING" },
          testedAngle: { type: "STRING" },
          realDistractor: { type: "STRING" },
          sourceRefs: { type: "ARRAY", items: { type: "INTEGER" } },
          formatNote: { type: "STRING" },
        },
      },
    },
  },
} as const;

const MODE2_BLOCK_ITEMS_SCHEMA = {
  type: "OBJECT",
  required: [
    "id",
    "role",
    "title",
    "statement",
    "children",
    "sourceRefs",
    "anchorKeywords",
    "examRelevance",
    "examHits",
  ],
  properties: {
    ...REM_BLOCK_BASE_PROPERTIES,
    role: { type: "STRING", enum: GEMINI_MODE2_REM_ROLE_ENUM },
    examHits: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: ["examRef", "testedAngle"],
        properties: {
          examRef: { type: "STRING" },
          testedAngle: { type: "STRING" },
        },
      },
    },
  },
} as const;

export const GEMINI_MODE2_BATCH_SCHEMA = {
  type: "OBJECT",
  required: ["objectives"],
  properties: {
    objectives: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: [
          "objectiveNumber",
          "verbatimTitle",
          "mappedRefs",
          "yieldStatus",
          "examHitsCount",
          "blocks",
        ],
        properties: {
          objectiveNumber: { type: "INTEGER" },
          verbatimTitle: { type: "STRING" },
          mappedRefs: { type: "ARRAY", items: { type: "INTEGER" } },
          yieldStatus: {
            type: "STRING",
            enum: [
              "proven_high_yield",
              "proven_tested",
              "untested_in_provided_exams",
              "no_exams_provided",
            ],
          },
          examHitsCount: { type: "INTEGER" },
          blocks: {
            type: "ARRAY",
            items: MODE2_BLOCK_ITEMS_SCHEMA,
          },
        },
      },
    },
  },
} as const;

export const GEMINI_MODE2_OUTSIDE_BLOCKS_SCHEMA = {
  type: "OBJECT",
  required: ["blocks"],
  properties: {
    blocks: {
      type: "ARRAY",
      items: MODE2_BLOCK_ITEMS_SCHEMA,
    },
  },
} as const;

export const GEMINI_MODE2_ARSENAL_SCHEMA = {
  type: "OBJECT",
  required: ["strategicTraps", "operationalPlaybook"],
  properties: {
    confrontationMatrix: {
      type: "OBJECT",
      required: [
        "title",
        "criteriaColumnLabel",
        "comparedEntities",
        "rows",
        "sourceRefs",
      ],
      properties: {
        title: { type: "STRING" },
        criteriaColumnLabel: { type: "STRING" },
        comparedEntities: { type: "ARRAY", items: { type: "STRING" } },
        rows: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            required: ["criterion", "values"],
            properties: {
              criterion: { type: "STRING" },
              values: { type: "ARRAY", items: { type: "STRING" } },
            },
          },
        },
        sourceRefs: { type: "ARRAY", items: { type: "INTEGER" } },
      },
    },
    strategicTraps: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: [
          "title",
          "falseBelief",
          "verifiedTruth",
          "sourceRefs",
          "anchorKeywords",
          "origin",
        ],
        properties: {
          title: { type: "STRING" },
          falseBelief: { type: "STRING" },
          verifiedTruth: { type: "STRING" },
          sourceRefs: { type: "ARRAY", items: { type: "INTEGER" } },
          anchorKeywords: { type: "ARRAY", items: { type: "STRING" } },
          origin: {
            type: "STRING",
            enum: ["verified_exam_distractor", "course_high_risk"],
          },
          citedExamRef: { type: "STRING" },
          formatAlert: { type: "STRING" },
        },
      },
    },
    operationalPlaybook: {
      type: "OBJECT",
      required: ["title", "targetFormat", "steps"],
      properties: {
        title: { type: "STRING" },
        targetFormat: { type: "STRING" },
        steps: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            required: ["stepNumber", "action", "reflexDetail", "sourceRefs"],
            properties: {
              stepNumber: { type: "INTEGER" },
              action: { type: "STRING" },
              reflexDetail: { type: "STRING" },
              sourceRefs: { type: "ARRAY", items: { type: "INTEGER" } },
            },
          },
        },
      },
    },
  },
} as const;
