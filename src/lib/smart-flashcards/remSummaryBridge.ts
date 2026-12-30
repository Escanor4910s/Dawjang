// src/lib/smart-flashcards/remSummaryBridge.ts
// Pont 1-clic entre les Résumés Rem (rem-v2-universal / rem-v3-dual / table summaries) et Smart Flashcards v2

import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { compiledDocToMarkdown } from "@/lib/summaryCompilerClient";
import { getLocalSummaries } from "@/lib/summaryStorage";

export interface SavedRemSummaryItem {
  id: string;
  title: string;
  subject: string;
  content: string;
  objectives: string[];
  createdAt: string;
  wordCount: number;
}

interface RemNodeLike {
  title?: string;
  heading?: string;
  text?: string;
  content?: string;
  summary?: string;
  prompt?: string;
  answer?: string;
  examTrap?: string;
  pitfall?: string;
  children?: RemNodeLike[];
  bullets?: Array<string | RemNodeLike>;
  items?: Array<string | RemNodeLike>;
}

function flattenRemTreeToStructuredText(node: unknown, depth = 0): string {
  if (!node) return "";
  if (typeof node === "string") return node.trim();
  if (Array.isArray(node)) {
    return node
      .map((item) => flattenRemTreeToStructuredText(item, depth))
      .filter(Boolean)
      .join("\n");
  }
  if (typeof node !== "object") return "";

  const obj = node as RemNodeLike & Record<string, unknown>;
  const indent = "  ".repeat(Math.min(depth, 4));
  const lines: string[] = [];

  const title = obj.title || obj.heading;
  if (typeof title === "string" && title.trim()) {
    const prefix = depth === 0 ? "## " : depth === 1 ? "### " : `${indent}- `;
    lines.push(`${prefix}${title.trim()}`);
  }

  const body = obj.text || obj.content || obj.summary;
  if (typeof body === "string" && body.trim()) {
    lines.push(`${indent}${body.trim()}`);
  }

  if (typeof obj.prompt === "string" && typeof obj.answer === "string") {
    lines.push(`${indent}- ${obj.prompt.trim()} :: ${obj.answer.trim()}`);
  }

  const trap = obj.examTrap || obj.pitfall;
  if (typeof trap === "string" && trap.trim()) {
    lines.push(`${indent}  [Piège d'examen] ${trap.trim()}`);
  }

  const nestedKeys = ["sections", "chapters", "nodes", "rems", "children", "bullets", "items"];
  for (const key of nestedKeys) {
    const val = obj[key];
    if (Array.isArray(val) && val.length > 0) {
      const sub = flattenRemTreeToStructuredText(val, depth + 1);
      if (sub) lines.push(sub);
    }
  }

  return lines.join("\n");
}

function extractObjectivesFromSummaryText(text: string): string[] {
  const found: string[] = [];
  const lines = text.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{2,3}\s+/.test(trimmed)) {
      const clean = trimmed.replace(/^#{2,3}\s+/, "").trim();
      if (clean.length >= 4 && clean.length <= 160) found.push(clean);
    } else if (/^(?:objectif|op\s*\d|compétence)\s*[:\-\d]/i.test(trimmed)) {
      found.push(trimmed.slice(0, 180));
    }
    if (found.length >= 12) break;
  }
  return Array.from(new Set(found));
}

export function prepareRemSummaryForSmartCards(rawSummary: {
  id: string;
  title: string;
  subject?: string;
  rawContent: unknown;
}): {
  summaryId: string;
  title: string;
  subject: string;
  structuredContent: string;
  objectives: string[];
} {
  let structuredContent = "";

  if (typeof rawSummary.rawContent === "string") {
    const trimmed = rawSummary.rawContent.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        structuredContent = flattenRemTreeToStructuredText(parsed, 0);
      } catch {
        structuredContent = trimmed;
      }
    } else {
      structuredContent = trimmed;
    }
  } else if (rawSummary.rawContent && typeof rawSummary.rawContent === "object") {
    structuredContent = flattenRemTreeToStructuredText(rawSummary.rawContent, 0);
  }

  return {
    summaryId: rawSummary.id,
    title: rawSummary.title || "Résumé Rem",
    subject: rawSummary.subject || "UNIVERSITAIRE",
    structuredContent: structuredContent.trim(),
    objectives: extractObjectivesFromSummaryText(structuredContent),
  };
}

/**
 * Fusionne les résumés Supabase (`summaries`) et les synthèses locales (`getLocalSummaries`)
 * pour l'import 1-clic dans le Builder Smart.
 */
export async function fetchUserRemSummaries(limit = 30): Promise<SavedRemSummaryItem[]> {
  const byId = new Map<string, SavedRemSummaryItem>();

  // 1. Synthèses locales (incluant remDocument rem-v3-dual)
  try {
    const localItems = getLocalSummaries();
    for (const item of localItems) {
      const rawContent = item.remDocument
        ? compiledDocToMarkdown(item.remDocument)
        : item.htmlContent;
      const prepared = prepareRemSummaryForSmartCards({
        id: item.id,
        title: item.title,
        subject: item.subject,
        rawContent,
      });
      if (prepared.structuredContent.length < 40) continue;
      const words = prepared.structuredContent.split(/\s+/).filter(Boolean).length;
      byId.set(prepared.summaryId, {
        id: prepared.summaryId,
        title: prepared.title,
        subject: prepared.subject,
        content: prepared.structuredContent,
        objectives: prepared.objectives,
        createdAt: item.updatedAt || new Date().toISOString(),
        wordCount: words,
      });
    }
  } catch {
    // ignore local summary error
  }

  // 2. Synthèses Cloud Supabase
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user?.id;
    if (userId) {
      const { data, error } = await untypedTable("summaries")
        .select("id, title, content, metadata, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (!error && Array.isArray(data)) {
        for (const row of data as Array<Record<string, unknown>>) {
          const id = String(row.id || "");
          if (!id || byId.has(id)) continue;
          const meta =
            row.metadata && typeof row.metadata === "object"
              ? (row.metadata as Record<string, unknown>)
              : null;
          const resolvedSubject = String(
            meta?.subject || meta?.discipline || meta?.matiere || "Général"
          );
          const prepared = prepareRemSummaryForSmartCards({
            id,
            title: String(row.title || "Résumé"),
            subject: resolvedSubject,
            rawContent: row.content,
          });
          if (prepared.structuredContent.length < 40) continue;
          const words = prepared.structuredContent.split(/\s+/).filter(Boolean).length;
          byId.set(id, {
            id: prepared.summaryId,
            title: prepared.title,
            subject: prepared.subject,
            content: prepared.structuredContent,
            objectives: prepared.objectives,
            createdAt: String(row.created_at || new Date().toISOString()),
            wordCount: words,
          });
        }
      }
    }
  } catch (err) {
    console.warn("[remSummaryBridge] Lecture résumés cloud indisponible :", err);
  }

  return Array.from(byId.values()).slice(0, limit);
}
