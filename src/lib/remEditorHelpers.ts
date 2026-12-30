// src/lib/remEditorHelpers.ts
// Moteur pur et immuable d'édition atomique & de surlignage pour Mode 1 (objectives_verbatim).
// Zéro mutation DOM, zéro couplage disciplinaire.

import type {
  BeyondSlidesInsight,
  CompiledRemBlock,
  Mode1ObjectivesDocument,
  TrapItem,
} from "@/lib/summaryCompilerClient";

export type RemHighlightColor = "amber" | "emerald" | "rose" | "sky";

function hasUnbalancedDelimiters(text: string): boolean {
  const pairs: Array<[string, string]> = [
    ["(", ")"],
    ["[", "]"],
    ["{", "}"],
  ];
  for (const [open, close] of pairs) {
    let depth = 0;
    for (const ch of text) {
      if (ch === open) depth += 1;
      else if (ch === close) {
        depth -= 1;
        if (depth < 0) return true;
      }
    }
    if (depth !== 0) return true;
  }
  return false;
}

/**
 * Retourne l'index du ':' séparateur de terme clé uniquement s'il est suivi d'un espace
 * (ignore URLs http/https, ratios 1:2, heures 14:30, identifiants 1 lettre, abréviations
 * à points ex. "Cf. art. 1240 :" et appels de code à parenthèses ouvertes ex. "fn(a: number)").
 */
export function findSafeLeadColonIndex(text: string): number {
  const raw = String(text || "");
  const match = raw.match(/^([^:\n]{2,56}):\s+/);
  if (!match) return -1;
  const candidate = match[1].trim();
  const rest = raw.slice(match[0].length).trim();
  if (
    candidate.length < 2 ||
    !rest ||
    /^https?$/i.test(candidate) ||
    /^\d+$/.test(candidate) ||
    candidate.includes(".") ||
    candidate.split(/\s+/).length > 7 ||
    hasUnbalancedDelimiters(candidate)
  ) {
    return -1;
  }
  return match[1].length;
}

/** Nettoie les préfixes redondants ("Rappel de contexte :", "Rappel actif :", "Piège :") sans casser les titres normaux */
export function cleanRemTitlePrefix(title: string, role?: string): string {
  const trimmed = String(title || "").trim();
  if (role === "context_recall") {
    return (
      trimmed
        .replace(
          /^(?:rappel\s+de\s+contexte|contexte|pr[ée]requis)\s*[:—–-]\s*/i,
          ""
        )
        .trim() || trimmed
    );
  }
  if (role === "active_recall") {
    return (
      trimmed
        .replace(
          /^(?:rappel\s+actif|r[ée]capitulatif|question(?:\s+cibl[ée]e)?)\s*[:—–-]\s*/i,
          ""
        )
        .trim() || trimmed
    );
  }
  if (role === "pitfall_or_exception") {
    return (
      trimmed
        .replace(/^(?:pi[èe]ge|distinction\s+critique|attention)\s*[:—–-]\s*/i, "")
        .trim() || trimmed
    );
  }
  return trimmed;
}

/** Retire toutes les balises ==[color]...== pour mesurer les offsets en texte brut */
export function stripHighlightMarks(text: string): string {
  return String(text || "").replace(
    /==(?:\[(?:amber|emerald|rose|sky)\])?([\s\S]*?)==/gi,
    "$1"
  );
}

export interface HighlightSegment {
  text: string;
  color: RemHighlightColor | null;
}

/** Parse une chaîne contenant des ==[color]texte== en segments plats */
export function parseHighlightSegments(text: string): HighlightSegment[] {
  const input = String(text || "");
  if (!input.includes("==")) return [{ text: input, color: null }];

  const regex = /==(?:\[(amber|emerald|rose|sky)\])?([\s\S]*?)==/gi;
  const out: HighlightSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      out.push({ text: input.slice(lastIndex, match.index), color: null });
    }
    const color = (match[1]?.toLowerCase() as RemHighlightColor) || "amber";
    out.push({ text: match[2], color });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    out.push({ text: input.slice(lastIndex), color: null });
  }
  return out;
}

/** Recompose des segments adjacents de même couleur en syntaxe ==[color]...== propre */
function serializeHighlightSegments(segments: HighlightSegment[]): string {
  const merged: HighlightSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.color === seg.color) {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }
  return merged
    .map((s) => (s.color ? `==[${s.color}]${s.text}==` : s.text))
    .join("");
}

/**
 * Applique ou efface un surlignage sur une plage d'offsets en texte brut [plainStart, plainEnd).
 * Supporte les surlignages partiels, les changements de couleur et l'effacement propre.
 */
export function applyHighlightToMarkedString(
  source: string,
  plainStart: number,
  plainEnd: number,
  color: RemHighlightColor | "clear"
): string {
  if (plainEnd <= plainStart) return source;

  const segments = parseHighlightSegments(source);
  const next: HighlightSegment[] = [];
  let cursor = 0;

  for (const seg of segments) {
    const segStart = cursor;
    const segEnd = cursor + seg.text.length;
    cursor = segEnd;

    if (segEnd <= plainStart || segStart >= plainEnd) {
      next.push(seg);
      continue;
    }

    const overlapStart = Math.max(segStart, plainStart) - segStart;
    const overlapEnd = Math.min(segEnd, plainEnd) - segStart;

    if (overlapStart > 0) {
      next.push({ text: seg.text.slice(0, overlapStart), color: seg.color });
    }
    next.push({
      text: seg.text.slice(overlapStart, overlapEnd),
      color: color === "clear" ? null : color,
    });
    if (overlapEnd < seg.text.length) {
      next.push({ text: seg.text.slice(overlapEnd), color: seg.color });
    }
  }

  return serializeHighlightSegments(next);
}

/** Calcule l'offset de sélection en texte brut à l'intérieur d'un élément [data-rem-path] */
export function getPlainOffsetsWithinElement(
  container: HTMLElement,
  range: Range
): { start: number; end: number } | null {
  if (
    !container.contains(range.startContainer) ||
    !container.contains(range.endContainer)
  ) {
    return null;
  }
  const preRange = document.createRange();
  preRange.selectNodeContents(container);
  preRange.setEnd(range.startContainer, range.startOffset);
  const start = preRange.toString().length;
  const selectedLen = range.toString().length;
  if (selectedLen <= 0) return null;
  return { start, end: start + selectedLen };
}

/** Met à jour un champ texte ciblé par son chemin data-rem-path dans un document Mode 1 */
export function updateMode1FieldByPath(
  doc: Mode1ObjectivesDocument,
  remPath: string,
  updater: (currentValue: string) => string
): Mode1ObjectivesDocument {
  const parts = remPath.split(":");

  // Format: "obj:<objNum>:block:<blockId>:statement" | "...:title" | "...:child:<idx>" | "...:cell:<r>:<c>"
  if (parts[0] === "obj") {
    const objNum = Number(parts[1]);
    const blockId = parts[3];
    const field = parts[4];

    return {
      ...doc,
      objectives: doc.objectives.map((obj) => {
        if (obj.objectiveNumber !== objNum) return obj;
        return {
          ...obj,
          blocks: obj.blocks.map((block) => {
            if (block.id !== blockId) return block;
            if (field === "title") return { ...block, title: updater(block.title) };
            if (field === "statement") {
              return { ...block, statement: updater(block.statement) };
            }
            if (field === "child") {
              const cIdx = Number(parts[5]);
              return {
                ...block,
                children: block.children.map((ch, i) =>
                  i === cIdx ? updater(ch) : ch
                ),
              };
            }
            if (field === "outlineLead" || field === "outlineText") {
              const oIdx = Number(parts[5]);
              return {
                ...block,
                outlineItems: (block.outlineItems || []).map((it, i) =>
                  i === oIdx
                    ? field === "outlineLead"
                      ? { ...it, lead: updater(it.lead || "") }
                      : { ...it, text: updater(it.text) }
                    : it
                ),
              };
            }
            if (field === "outlineSub") {
              const oIdx = Number(parts[5]);
              const sIdx = Number(parts[6]);
              return {
                ...block,
                outlineItems: (block.outlineItems || []).map((it, i) =>
                  i === oIdx
                    ? {
                        ...it,
                        subItems: (it.subItems || []).map((sub, si) =>
                          si === sIdx ? updater(sub) : sub
                        ),
                      }
                    : it
                ),
              };
            }
            if (field === "cell" && block.table) {
              const rIdx = Number(parts[5]);
              const cIdx = Number(parts[6]);
              return {
                ...block,
                table: {
                  ...block.table,
                  rows: block.table.rows.map((row, ri) =>
                    ri === rIdx
                      ? row.map((cell, ci) =>
                          ci === cIdx ? updater(cell) : cell
                        )
                      : row
                  ),
                },
              };
            }
            return block;
          }),
        };
      }),
    };
  }

  // Format: "nuance:<idx>:title" | "nuance:<idx>:falseBelief" | "nuance:<idx>:verifiedTruth"
  if (parts[0] === "nuance") {
    const idx = Number(parts[1]);
    const field = parts[2] as keyof Pick<
      TrapItem,
      "title" | "falseBelief" | "verifiedTruth"
    >;
    return {
      ...doc,
      courseNuances: doc.courseNuances.map((n, i) =>
        i === idx ? { ...n, [field]: updater(n[field]) } : n
      ),
    };
  }

  // Format: "insight:<id>:title" | "insight:<id>:whyItMatters" | "insight:<id>:practicalTakeaway"
  if (parts[0] === "insight") {
    const insightId = parts[1];
    const field = parts[2] as keyof Pick<
      BeyondSlidesInsight,
      "title" | "whyItMatters" | "practicalTakeaway"
    >;
    return {
      ...doc,
      beyondSlidesInsights: (doc.beyondSlidesInsights || []).map((ins) =>
        ins.id === insightId
          ? { ...ins, [field]: updater(String(ins[field] || "")) }
          : ins
      ),
    };
  }

  return doc;
}

/* ============================================================================
 * ACTIONS ATOMIQUES DE L'OUTLINER (SUPPRIMER, DÉPLACER, AJOUTER)
 * ========================================================================== */

export function deleteBlockFromMode1(
  doc: Mode1ObjectivesDocument,
  objectiveNumber: number,
  blockId: string
): Mode1ObjectivesDocument {
  return {
    ...doc,
    objectives: doc.objectives.map((obj) =>
      obj.objectiveNumber === objectiveNumber
        ? { ...obj, blocks: obj.blocks.filter((b) => b.id !== blockId) }
        : obj
    ),
  };
}

export function moveBlockInMode1(
  doc: Mode1ObjectivesDocument,
  objectiveNumber: number,
  blockId: string,
  direction: "up" | "down"
): Mode1ObjectivesDocument {
  return {
    ...doc,
    objectives: doc.objectives.map((obj) => {
      if (obj.objectiveNumber !== objectiveNumber) return obj;
      const idx = obj.blocks.findIndex((b) => b.id === blockId);
      if (idx === -1) return obj;
      const target = direction === "up" ? idx - 1 : idx + 1;
      if (target < 0 || target >= obj.blocks.length) return obj;
      const copy = [...obj.blocks];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return { ...obj, blocks: copy };
    }),
  };
}

export function addBulletToMode1Block(
  doc: Mode1ObjectivesDocument,
  objectiveNumber: number,
  blockId: string,
  initialText = "Nouveau point clé : précision"
): Mode1ObjectivesDocument {
  return {
    ...doc,
    objectives: doc.objectives.map((obj) =>
      obj.objectiveNumber === objectiveNumber
        ? {
            ...obj,
            blocks: obj.blocks.map((b) =>
              b.id === blockId
                ? { ...b, children: [...b.children, initialText] }
                : b
            ),
          }
        : obj
    ),
  };
}

export function deleteBulletFromMode1Block(
  doc: Mode1ObjectivesDocument,
  objectiveNumber: number,
  blockId: string,
  childIndex: number
): Mode1ObjectivesDocument {
  return {
    ...doc,
    objectives: doc.objectives.map((obj) =>
      obj.objectiveNumber === objectiveNumber
        ? {
            ...obj,
            blocks: obj.blocks.map((b) =>
              b.id === blockId
                ? {
                    ...b,
                    children: b.children.filter((_, idx) => idx !== childIndex),
                  }
                : b
            ),
          }
        : obj
    ),
  };
}

export function addOutlineItemToMode1Block(
  doc: Mode1ObjectivesDocument,
  objectiveNumber: number,
  blockId: string
): Mode1ObjectivesDocument {
  return {
    ...doc,
    objectives: doc.objectives.map((obj) =>
      obj.objectiveNumber === objectiveNumber
        ? {
            ...obj,
            blocks: obj.blocks.map((b) =>
              b.id === blockId
                ? {
                    ...b,
                    outlineItems: [
                      ...(b.outlineItems || []),
                      { lead: "Point clé", text: "Précision…", subItems: [] },
                    ],
                  }
                : b
            ),
          }
        : obj
    ),
  };
}

export function deleteOutlineItemFromMode1Block(
  doc: Mode1ObjectivesDocument,
  objectiveNumber: number,
  blockId: string,
  itemIndex: number
): Mode1ObjectivesDocument {
  return {
    ...doc,
    objectives: doc.objectives.map((obj) =>
      obj.objectiveNumber === objectiveNumber
        ? {
            ...obj,
            blocks: obj.blocks.map((b) =>
              b.id === blockId
                ? {
                    ...b,
                    outlineItems: (b.outlineItems || []).filter(
                      (_, idx) => idx !== itemIndex
                    ),
                  }
                : b
            ),
          }
        : obj
    ),
  };
}

export function addNewBlockToMode1Objective(
  doc: Mode1ObjectivesDocument,
  objectiveNumber: number
): Mode1ObjectivesDocument {
  const targetObj = doc.objectives.find(
    (o) => o.objectiveNumber === objectiveNumber
  );
  const defaultRef = targetObj?.mappedRefs?.[0] ?? 1;

  const newBlock: CompiledRemBlock = {
    id: `rem-user-${Date.now()}`,
    role: "concept_definition",
    title: "Note complémentaire",
    statement: "Ajoutez ici une précision ou un rappel personnel.",
    children: [],
    sourceRefs: [defaultRef],
    anchorKeywords: ["note"],
    examRelevance: "core",
  };
  return {
    ...doc,
    objectives: doc.objectives.map((obj) =>
      obj.objectiveNumber === objectiveNumber
        ? { ...obj, blocks: [...obj.blocks, newBlock] }
        : obj
    ),
  };
}

export function deleteNuanceFromMode1(
  doc: Mode1ObjectivesDocument,
  nuanceIndex: number
): Mode1ObjectivesDocument {
  return {
    ...doc,
    courseNuances: doc.courseNuances.filter((_, idx) => idx !== nuanceIndex),
  };
}

export function deleteInsightFromMode1(
  doc: Mode1ObjectivesDocument,
  insightId: string
): Mode1ObjectivesDocument {
  return {
    ...doc,
    beyondSlidesInsights: (doc.beyondSlidesInsights || []).filter(
      (ins) => ins.id !== insightId
    ),
  };
}
