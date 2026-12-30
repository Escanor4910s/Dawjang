// src/lib/flashcards/remParser.ts
// Parseur déterministe de syntaxe RemNote + Compilateur local rem-v3-dual + Aperçu sections.
// Zéro regex mécanique aveugle sur des phrases brutes de cours.

import type {
  CompiledRemBlock,
  CompiledSummaryDocument,
} from "@/lib/summaryCompilerClient";
import { createNewSrsState } from "./fsrs";
import type {
  CompiledRemDescriptor,
  CompiledRemInput,
  CompiledRemItem,
  CompiledRemSection,
  CourseSectionMeta,
  FlashcardOriginMode,
  RemCardKind,
  RemFlashcardV3,
} from "./types";
import { capitalize, makeContentKey, normalizeForKey, stripMarkdown } from "./text";

export function formatLessonTitle(rawTitle: string): string {
  const clean = (rawTitle || "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return capitalize(clean) || "Leçon";
}

export function computeContentHash(remPath: string[], front: string, backSummary: string): string {
  const p = normalizeForKey(remPath.join(" "))
    .split(" ")
    .filter((w) => w.length >= 3)
    .slice(0, 5)
    .sort()
    .join("-");
  return `${p}|${makeContentKey(front, backSummary)}`;
}

const HEADING_RE =
  /^(?:#{1,4}\s+.+|(?:CHAPITRE|PARTIE|SECTION|MODULE|TITRE|OBJECTIFS?(?:\s+P[ÉE]DAGOGIQUES?)?)\b[^\n]{0,110}|(?:[IVX]{1,5}|[A-Z]|\d{1,2}(?:\.\d{1,2})?)\s*[.)-]\s+[A-ZÀ-ÖØ-Þ][^\n]{3,110})$/;

/**
 * Découpe léger côté client (identique à l'Edge Function) pour afficher les sections
 * sélectionnables dans le studio « Créer » sans bloquer le thread principal.
 */
export function extractCourseSectionsPreview(rawContent: string, courseTitle: string): CourseSectionMeta[] {
  const text = (rawContent || "").replace(/\r\n?/g, "\n").trim();
  if (text.length < 120) return [];

  const lines = text.split("\n");
  const sections: Array<{ title: string; chars: number }> = [];
  let current = { title: formatLessonTitle(courseTitle), chars: 0 };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const isHeading =
      line.length >= 4 && line.length <= 120 && !/[.!?;]$/.test(line) && HEADING_RE.test(line);

    if (isHeading && current.chars > 80) {
      sections.push(current);
      current = {
        title: stripMarkdown(line.replace(/^(?:[IVX]{1,5}|\d{1,2}(?:\.\d{1,2})?)\s*[.)-]\s*/, "")),
        chars: 0,
      };
    } else {
      current.chars += line.length;
    }
  }
  if (current.chars >= 60) sections.push(current);

  if (sections.length <= 1 && text.length > 9000) {
    const count = Math.ceil(text.length / 8500);
    return Array.from({ length: count }, (_, idx) => ({
      sectionId: `sec-${idx + 1}`,
      sectionTitle: `${formatLessonTitle(courseTitle)} — Partie ${idx + 1}`,
      chars: Math.min(8500, text.length - idx * 8500),
    }));
  }

  return sections.map((s, idx) => ({
    sectionId: `sec-${idx + 1}`,
    sectionTitle: s.title || `Section ${idx + 1}`,
    chars: s.chars,
  }));
}

export interface QuickRemParseContext {
  courseId: string;
  lessonTitle: string;
  subject: string;
  nodeName: string;
  sectionTitle?: string;
}

/**
 * Parseur rapide inspiré de RemNote pour la création manuelle en 1 champ :
 *   - Concept :: Définition (carte concept bidirectionnelle)
 *   - Concept ;; Descripteur :: Réponse (carte descriptor avec fil d'Ariane)
 *   - Question >> Réponse (carte qa directionnelle)
 *   - Question >>> \n - Item 1 \n - Item 2 (multi_set) ou 1. Item 1 \n 2. Item 2 (multi_list)
 *   - Phrase avec {{c1::terme}} (cloze chirurgicale)
 */
export function parseRemQuickInput(rawInput: string, ctx: QuickRemParseContext): RemFlashcardV3[] {
  const lines = (rawInput || "").replace(/\r\n?/g, "\n").split("\n");
  const cards: RemFlashcardV3[] = [];
  const now = Date.now();
  const baseSection = ctx.sectionTitle?.trim() || formatLessonTitle(ctx.lessonTitle);

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // 1. Bloc multi-lignes : "Intitulé >>>" suivi de puces ou numéros
    if (/>>>\s*$/.test(line)) {
      const promptRaw = stripMarkdown(line.replace(/>>>\s*$/, "").trim());
      const items: string[] = [];
      let isOrdered = false;
      i++;
      while (i < lines.length) {
        const sub = lines[i].trim();
        if (!sub) {
          i++;
          break;
        }
        if (/^\d+[.)]\s+/.test(sub)) {
          isOrdered = true;
          items.push(stripMarkdown(sub.replace(/^\d+[.)]\s+/, "")));
          i++;
        } else if (/^[-*•]\s+/.test(sub)) {
          items.push(stripMarkdown(sub.replace(/^[-*•]\s+/, "")));
          i++;
        } else {
          break;
        }
      }

      if (promptRaw.length >= 4 && items.length >= 2) {
        const kind: RemCardKind = isOrdered ? "multi_list" : "multi_set";
        const remPath = [baseSection, promptRaw.slice(0, 60)];
        const front = /\?$/.test(promptRaw)
          ? promptRaw
          : isOrdered
          ? `Quelles sont, dans l'ordre, les étapes de : ${promptRaw} ?`
          : `Quels sont les éléments clés concernant : ${promptRaw} ?`;
        cards.push(
          buildManualRemCard({
            ctx,
            kind,
            direction: "forward",
            remPath,
            front,
            backSummary: items[0],
            backItems: items.slice(0, 5),
            now,
          })
        );
      }
      continue;
    }

    // 2. Cloze explicite volontaire : "La pression normale est {{c1::120/80 mmHg}}."
    const clozeMatch = line.match(/\{\{c1::([^}]{1,90})\}\}/);
    if (clozeMatch) {
      const term = stripMarkdown(clozeMatch[1]);
      const front = stripMarkdown(line.replace(/\{\{c1::[^}]+\}\}/g, "[…]"));
      if (front.length >= 8 && term.length >= 1) {
        cards.push(
          buildManualRemCard({
            ctx,
            kind: "cloze",
            direction: "forward",
            remPath: [baseSection, "Repère clé"],
            front,
            backSummary: term,
            backItems: [],
            clozeTemplate: line,
            now,
          })
        );
      }
      i++;
      continue;
    }

    // 3. Descripteur Rem : "Concept ;; Descripteur :: Réponse"
    if (line.includes(";;") && (line.includes("::") || line.includes(">>"))) {
      const [conceptRaw, rest] = line.split(";;");
      const sep = rest.includes("::") ? "::" : ">>";
      const [descriptorRaw, answerRaw] = rest.split(sep);
      const concept = stripMarkdown(conceptRaw || "");
      const descriptor = stripMarkdown(descriptorRaw || "");
      const answer = stripMarkdown(answerRaw || "");

      if (concept.length >= 2 && descriptor.length >= 2 && answer.length >= 2) {
        const remPath = [baseSection, concept, descriptor];
        const front = `Concernant ${concept}, que faut-il retenir sur : ${descriptor} ?`;
        cards.push(
          buildManualRemCard({
            ctx,
            kind: "descriptor",
            direction: "forward",
            remPath,
            front,
            backSummary: answer,
            backItems: [],
            now,
          })
        );
      }
      i++;
      continue;
    }

    // 4. Concept Rem bidirectionnel : "Concept :: Définition"
    if (line.includes("::")) {
      const idx = line.indexOf("::");
      const concept = stripMarkdown(line.slice(0, idx));
      const definition = stripMarkdown(line.slice(idx + 2));
      if (concept.length >= 2 && definition.length >= 3) {
        cards.push(
          buildManualRemCard({
            ctx,
            kind: "concept",
            direction: "bidirectional",
            remPath: [baseSection, concept],
            front: /\?$/.test(concept) ? concept : `Quelle est la définition précise de « ${concept} » ?`,
            backSummary: definition,
            backItems: [],
            now,
          })
        );
      }
      i++;
      continue;
    }

    // 5. Question directe : "Question >> Réponse"
    if (line.includes(">>")) {
      const idx = line.indexOf(">>");
      const question = stripMarkdown(line.slice(0, idx));
      const answer = stripMarkdown(line.slice(idx + 2));
      if (question.length >= 4 && answer.length >= 2) {
        cards.push(
          buildManualRemCard({
            ctx,
            kind: "qa",
            direction: "forward",
            remPath: [baseSection, "Question"],
            front: question,
            backSummary: answer,
            backItems: [],
            now,
          })
        );
      }
      i++;
      continue;
    }

    i++;
  }

  return cards;
}

function buildManualRemCard(params: {
  ctx: QuickRemParseContext;
  kind: RemCardKind;
  direction: "forward" | "bidirectional";
  remPath: string[];
  front: string;
  backSummary: string;
  backItems: string[];
  clozeTemplate?: string;
  now: number;
}): RemFlashcardV3 {
  const { ctx, kind, direction, remPath, front, backSummary, backItems, clozeTemplate, now } = params;
  const lessonTitle = formatLessonTitle(ctx.lessonTitle);
  return {
    id: crypto.randomUUID(),
    courseId: ctx.courseId,
    lessonTitle,
    subject: ctx.subject || "Général",
    nodeName: ctx.nodeName || "Points essentiels",
    kind,
    originMode: "manual",
    direction,
    importance: 4,
    anchor: {
      remPath,
      sectionId: "manual",
      sectionTitle: remPath[0] || lessonTitle,
      sourceQuote: backSummary,
      groundingScore: 1,
    },
    content: {
      front,
      backSummary,
      backItems: backItems.map((text, idx) => ({ id: `item-${idx + 1}`, text })),
      ...(clozeTemplate ? { clozeTemplate } : {}),
    },
    fsrs: createNewSrsState(now),
    contentHash: computeContentHash(remPath, front, backSummary),
    generator: "manual",
    schemaVersion: 3,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    intervalDays: 0,
    repetitionCount: 0,
    status: "new",
  };
}

/**
 * Adapte un document compilé par `summary-compiler` (`rem-v3-dual`) en `CompiledRemInput`
 * afin de compiler des flashcards Rem à 0 crédit IA en < 20 ms.
 */
export function adaptCompiledSummaryToRemInput(summary: {
  id: string;
  courseId?: string;
  title?: string;
  subject?: string;
  remDocument?: CompiledSummaryDocument | null;
}): CompiledRemInput | null {
  const doc = summary?.remDocument;
  if (!doc || doc.schemaVersion !== "rem-v3-dual" || !Array.isArray(doc.objectives)) {
    return null;
  }

  const blockToRem = (block: CompiledRemBlock, fallbackId: string): CompiledRemItem | null => {
    const concept = stripMarkdown(block.title || "");
    const statement = stripMarkdown(block.statement || "");
    const children = (block.children || []).map(stripMarkdown).filter(Boolean).slice(0, 5);
    if (!concept || (!statement && children.length === 0)) return null;

    const importance =
      block.examRelevance === "high_yield" || block.examRelevance === "trap" ? 5 : 4;
    const isOrdered =
      block.role === "process_or_mechanism" || block.role === "application_or_protocol";

    const descriptors: CompiledRemDescriptor[] = [];
    if (block.role === "concept_definition") {
      if (children.length > 0) {
        descriptors.push({
          label: "Éléments clés",
          summary: statement || children[0],
          bullets: children,
          isOrdered: false,
          importance,
          sourceQuote: statement,
        });
      }
      return {
        remId: block.id || fallbackId,
        concept,
        definition: statement,
        descriptors,
        sourceQuote: statement,
        importance,
      };
    }

    if (block.role === "pitfall_or_exception") {
      descriptors.push({
        label: "Piège ou exception à maîtriser",
        summary: statement || children[0],
        bullets: children,
        isOrdered: false,
        importance: 5,
        examTrap: statement,
        sourceQuote: statement,
      });
      return {
        remId: block.id || fallbackId,
        concept,
        descriptors,
        examTrap: statement,
        sourceQuote: statement,
        importance: 5,
      };
    }

    const descriptorLabel =
      block.role === "process_or_mechanism"
        ? "Mécanisme & étapes"
        : block.role === "application_or_protocol"
        ? "Conduite & protocole"
        : block.role === "criteria_or_taxonomy"
        ? "Critères & classification"
        : block.role === "comparison_or_differential"
        ? "Distinction & différentiel"
        : block.role === "structure_and_components"
        ? "Structure & composantes"
        : "Points essentiels";

    descriptors.push({
      label: descriptorLabel,
      summary: statement || children[0],
      bullets: children,
      isOrdered,
      importance,
      sourceQuote: statement,
    });

    return {
      remId: block.id || fallbackId,
      concept,
      descriptors,
      sourceQuote: statement,
      importance,
    };
  };

  const sections: CompiledRemSection[] = [];

  for (const obj of doc.objectives) {
    const rems: CompiledRemItem[] = [];
    for (let idx = 0; idx < (obj.blocks || []).length; idx++) {
      const rem = blockToRem(obj.blocks[idx], `obj-${obj.objectiveNumber}-b-${idx + 1}`);
      if (rem) rems.push(rem);
    }
    if (rems.length > 0) {
      sections.push({
        sectionId: `obj-${obj.objectiveNumber}`,
        sectionTitle: stripMarkdown(obj.verbatimTitle || `Objectif ${obj.objectiveNumber}`),
        rems,
      });
    }
  }

  if (doc.mode === "drive_objective_strategy" && doc.outsideObjectiveBlocks.length > 0) {
    const rems: CompiledRemItem[] = [];
    for (let idx = 0; idx < doc.outsideObjectiveBlocks.length; idx++) {
      const rem = blockToRem(doc.outsideObjectiveBlocks[idx], `outside-b-${idx + 1}`);
      if (rem) rems.push(rem);
    }
    if (rems.length > 0) {
      sections.push({
        sectionId: "outside-objectives",
        sectionTitle: "Hors-objectifs tombés aux annales",
        rems,
      });
    }
  }

  const traps =
    doc.mode === "objectives_verbatim" ? doc.courseNuances : doc.strategicTraps;
  if (Array.isArray(traps) && traps.length > 0) {
    const trapRems: CompiledRemItem[] = traps
      .map((t, idx) => ({
        remId: `trap-${idx + 1}`,
        concept: stripMarkdown(t.title),
        descriptors: [
          {
            label: "Précision clé (anti-piège)",
            summary: stripMarkdown(t.verifiedTruth),
            examTrap: stripMarkdown(t.falseBelief),
            importance: 5,
            sourceQuote: stripMarkdown(t.verifiedTruth),
          },
        ],
        examTrap: stripMarkdown(t.falseBelief),
        sourceQuote: stripMarkdown(t.verifiedTruth),
        importance: 5,
      }))
      .filter((r) => r.concept.length >= 2);

    if (trapRems.length > 0) {
      sections.push({
        sectionId: "traps",
        sectionTitle: "Pièges & nuances",
        rems: trapRems,
      });
    }
  }

  if (sections.length === 0) return null;

  return {
    summaryId: summary.id,
    courseId: summary.courseId || summary.id,
    courseTitle: summary.title || doc.courseTitle || "Cours",
    subject: summary.subject || doc.discipline || "Général",
    sections,
  };
}

/**
 * Compilation locale instantanée (< 20 ms, 0 crédit IA) depuis un résumé structuré.
 * Déduplique automatiquement contre les cartes existantes du cours via sourceRemId et contentHash.
 */
export function compileRemSummaryToFlashcards(
  compiled: CompiledRemInput,
  nodeName: string,
  existingCards: RemFlashcardV3[],
  maxCards = 40
): RemFlashcardV3[] {
  const now = Date.now();
  const lessonTitle = formatLessonTitle(compiled.courseTitle);
  const existingHashes = new Set(existingCards.map((c) => c.contentHash));
  const existingSourceIds = new Set(
    existingCards.map((c) => c.anchor.sourceRemId).filter(Boolean) as string[]
  );

  const out: RemFlashcardV3[] = [];

  const pushIfUnique = (
    kind: RemCardKind,
    remPath: string[],
    sectionId: string,
    sectionTitle: string,
    sourceRemId: string,
    front: string,
    backSummary: string,
    backItems: string[],
    importance: number,
    sourceQuote: string,
    examTrap?: string
  ) => {
    if (out.length >= maxCards) return;
    if (existingSourceIds.has(sourceRemId)) return;
    const contentHash = computeContentHash(remPath, front, backSummary);
    if (existingHashes.has(contentHash)) return;

    existingHashes.add(contentHash);
    existingSourceIds.add(sourceRemId);

    out.push({
      id: crypto.randomUUID(),
      courseId: compiled.courseId,
      lessonTitle,
      subject: compiled.subject || "Général",
      nodeName: nodeName || "Points essentiels",
      kind,
      originMode: "rem_summary",
      direction: kind === "concept" ? "bidirectional" : "forward",
      importance: Math.max(1, Math.min(5, Math.round(importance || 4))) as 1 | 2 | 3 | 4 | 5,
      anchor: {
        remPath,
        sectionId,
        sectionTitle,
        sourceSummaryId: compiled.summaryId,
        sourceRemId,
        sourceQuote: stripMarkdown(sourceQuote || backSummary).slice(0, 260),
        groundingScore: 1,
      },
      content: {
        front: stripMarkdown(front),
        backSummary: stripMarkdown(backSummary),
        backItems: backItems.slice(0, 5).map((text, idx) => ({
          id: `item-${idx + 1}`,
          text: stripMarkdown(text),
        })),
        ...(examTrap ? { examTrap: stripMarkdown(examTrap) } : {}),
      },
      fsrs: createNewSrsState(now),
      contentHash,
      generator: "rem_compiler",
      schemaVersion: 3,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      intervalDays: 0,
      repetitionCount: 0,
      status: "new",
    });
  };

  for (const sec of compiled.sections || []) {
    const secTitle = stripMarkdown(sec.sectionTitle || lessonTitle);
    for (const rem of sec.rems || []) {
      const concept = stripMarkdown(rem.concept || "");
      if (!concept) continue;

      if (rem.definition && stripMarkdown(rem.definition).length >= 8) {
        pushIfUnique(
          "concept",
          [secTitle, concept],
          sec.sectionId,
          secTitle,
          `${rem.remId}::def`,
          `Quelle est la définition précise de « ${concept} » ?`,
          rem.definition,
          [],
          rem.importance ?? 4,
          rem.sourceQuote || rem.definition,
          rem.examTrap
        );
      }

      for (let idx = 0; idx < (rem.descriptors || []).length; idx++) {
        const d = rem.descriptors![idx];
        const label = stripMarkdown(d.label || "");
        const summary = stripMarkdown(d.summary || "");
        const bullets = (d.bullets || []).map(stripMarkdown).filter(Boolean);
        if (!label || (!summary && bullets.length === 0)) continue;

        const kind: RemCardKind =
          bullets.length >= 2 ? (d.isOrdered ? "multi_list" : "multi_set") : "descriptor";
        const front =
          kind === "multi_list"
            ? `Quelles sont, dans l'ordre, les étapes de « ${label} » concernant ${concept} ?`
            : kind === "multi_set"
            ? `Quels sont les éléments clés de « ${label} » concernant ${concept} ?`
            : `Concernant ${concept}, que faut-il retenir sur : ${label} ?`;

        pushIfUnique(
          kind,
          [secTitle, concept, label],
          sec.sectionId,
          secTitle,
          `${rem.remId}::desc-${idx}`,
          front,
          summary || bullets[0],
          bullets,
          d.importance ?? rem.importance ?? 4,
          d.sourceQuote || rem.sourceQuote || summary || bullets.join(" ; "),
          d.examTrap || rem.examTrap
        );
      }
    }
  }

  return out;
}

/** Crée une carte manuelle structurée depuis le formulaire classique */
export function createManualFlashcard(params: {
  courseId: string;
  lessonTitle: string;
  subject?: string;
  nodeName: string;
  sectionTitle?: string;
  kind?: RemCardKind;
  front: string;
  backSummary: string;
  backItems?: string[];
  examTrap?: string;
  originMode?: FlashcardOriginMode;
}): RemFlashcardV3 {
  const now = Date.now();
  const lessonTitle = formatLessonTitle(params.lessonTitle);
  const sectionTitle = stripMarkdown(params.sectionTitle || lessonTitle);
  const front = stripMarkdown(params.front);
  const backSummary = stripMarkdown(params.backSummary);
  const items = (params.backItems || []).map(stripMarkdown).filter(Boolean).slice(0, 5);
  const kind: RemCardKind = params.kind || (items.length >= 2 ? "multi_set" : "qa");
  const remPath = [sectionTitle, lessonTitle === sectionTitle ? "Note personnelle" : lessonTitle];

  return {
    id: crypto.randomUUID(),
    courseId: params.courseId,
    lessonTitle,
    subject: params.subject || "Général",
    nodeName: params.nodeName || "Points essentiels",
    kind,
    originMode: params.originMode || "manual",
    direction: kind === "concept" ? "bidirectional" : "forward",
    importance: 4,
    anchor: {
      remPath,
      sectionId: "manual",
      sectionTitle,
      sourceQuote: backSummary,
      groundingScore: 1,
    },
    content: {
      front,
      backSummary,
      backItems: items.map((text, idx) => ({ id: `item-${idx + 1}`, text })),
      ...(params.examTrap ? { examTrap: stripMarkdown(params.examTrap) } : {}),
    },
    fsrs: createNewSrsState(now),
    contentHash: computeContentHash(remPath, front, backSummary),
    generator: "manual",
    schemaVersion: 3,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    intervalDays: 0,
    repetitionCount: 0,
    status: "new",
  };
}
