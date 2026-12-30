// ============================================================================
// SÉRIALISEUR & MANIPULATEUR DOM DIRECT POUR LA FEUILLE DE SYNTHÈSE UNIFIÉE
// Permet de surligner (4 couleurs), mettre en gras/italique ou éditer le texte
// DIRECTEMENT sur la page de lecture rendue, sans jamais basculer vers un
// éditeur Markdown brut et sans jamais produire d'astérisques `**` ou `==` cassés.
// ============================================================================

import {
  HIGHLIGHT_MARK_CLASSES,
  type HighlightSwatchColor,
} from "@/components/synthesis/ObjectivesRenderer";

interface InlineLeafRun {
  text: string;
  bold: boolean;
  italic: boolean;
  code: boolean;
  highlight: HighlightSwatchColor | null;
}

const VALID_COLORS = new Set<HighlightSwatchColor>(["amber", "emerald", "rose", "sky"]);

function parseHighlightAttr(el: Element): HighlightSwatchColor {
  const raw = (el.getAttribute("data-hl-color") || "").toLowerCase() as HighlightSwatchColor;
  return VALID_COLORS.has(raw) ? raw : "amber";
}

function isSkippedElement(node: Node): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const el = node as Element;
  const upperTag = el.tagName.toUpperCase();
  return (
    el.getAttribute("data-bullet-dot") === "true" ||
    el.getAttribute("data-summary-meta-banner") === "true" ||
    el.getAttribute("data-ui-only") === "true" ||
    upperTag === "SVG" ||
    upperTag === "PATH" ||
    upperTag === "BUTTON"
  );
}

/**
 * Collecte les segments textuels feuilles avec leur état typographique exact
 * (gras, italique, code, couleur de surlignage).
 */
function collectInlineRuns(
  node: Node,
  inherited: {
    bold: boolean;
    italic: boolean;
    code: boolean;
    highlight: HighlightSwatchColor | null;
  },
  out: InlineLeafRun[]
): void {
  if (isSkippedElement(node)) return;

  if (node.nodeType === Node.TEXT_NODE) {
    const val = (node.nodeValue || "").replace(/\u00A0/g, " ");
    if (!val) return;
    const prev = out.length > 0 ? out[out.length - 1] : null;
    if (
      prev &&
      prev.bold === inherited.bold &&
      prev.italic === inherited.italic &&
      prev.code === inherited.code &&
      prev.highlight === inherited.highlight
    ) {
      prev.text += val;
    } else {
      out.push({
        text: val,
        bold: inherited.bold,
        italic: inherited.italic,
        code: inherited.code,
        highlight: inherited.highlight,
      });
    }
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  const tag = el.tagName.toUpperCase();

  if (tag === "BR") {
    out.push({
      text: " ",
      bold: false,
      italic: false,
      code: false,
      highlight: null,
    });
    return;
  }

  const nextState = {
    bold: inherited.bold || tag === "STRONG" || tag === "B",
    italic: inherited.italic || tag === "EM" || tag === "I",
    code: inherited.code || tag === "CODE",
    highlight: tag === "MARK" ? parseHighlightAttr(el) : inherited.highlight,
  };

  for (let i = 0; i < el.childNodes.length; i++) {
    collectInlineRuns(el.childNodes[i], nextState, out);
  }
}

function formatSingleRunWithoutHighlight(run: InlineLeafRun): string {
  if (!run.text) return "";
  const leadWS = /^\s+/.exec(run.text)?.[0] ?? "";
  const trailWS = /\s+$/.exec(run.text)?.[0] ?? "";
  const core = run.text.trim();
  if (!core) return run.text;

  if (run.code) {
    return `${leadWS}\`${core}\`${trailWS}`;
  }

  let formatted = core;
  if (run.bold && run.italic) {
    formatted = `**${formatted}**`;
  } else if (run.bold) {
    formatted = `**${formatted}**`;
  } else if (run.italic) {
    formatted = `*${formatted}*`;
  }

  return `${leadWS}${formatted}${trailWS}`;
}

/**
 * Sérialise le contenu inline d'un bloc DOM en Markdown 100 % équilibré :
 * - Les groupes consécutifs partageant la même couleur de surlignage sont réunis
 *   dans un seul `==...==` ou `==[color]...==`.
 * - Les balises `**...**` internes sont toujours fermées avant la fermeture `==`
 *   (zéro chevauchement `**a ==b** c==`, zéro astérisque orphelin).
 */
export function serializeInlineElementToMarkdown(root: Element): string {
  const runs: InlineLeafRun[] = [];
  collectInlineRuns(
    root,
    { bold: false, italic: false, code: false, highlight: null },
    runs
  );
  if (runs.length === 0) return "";

  const segments: string[] = [];
  let idx = 0;

  while (idx < runs.length) {
    const currentHl = runs[idx].highlight;
    if (!currentHl) {
      segments.push(formatSingleRunWithoutHighlight(runs[idx]));
      idx++;
      continue;
    }

    // Regrouper tous les runs consécutifs ayant la même couleur de surlignage
    const groupRuns: InlineLeafRun[] = [];
    while (idx < runs.length && runs[idx].highlight === currentHl) {
      groupRuns.push(runs[idx]);
      idx++;
    }

    const innerCombined = groupRuns.map(formatSingleRunWithoutHighlight).join("");
    const leadWS = /^\s+/.exec(innerCombined)?.[0] ?? "";
    const trailWS = /\s+$/.exec(innerCombined)?.[0] ?? "";
    const core = innerCombined.trim();

    if (!core) {
      segments.push(innerCombined);
    } else {
      const opener = currentHl === "amber" ? "==" : `==[${currentHl}]`;
      segments.push(`${leadWS}${opener}${core}==${trailWS}`);
    }
  }

  return segments.join("").replace(/[ \t]+/g, " ").trim();
}

function sanitizeTableCellText(md: string): string {
  return md.replace(/\r?\n/g, " ").replace(/\|/g, "/").replace(/\s+/g, " ").trim() || "-";
}

function serializeTableElement(tableEl: HTMLTableElement): string {
  const headerCells: string[] = [];
  const theadRow = tableEl.querySelector("thead tr");
  if (theadRow) {
    theadRow.querySelectorAll("th, td").forEach((cell) => {
      headerCells.push(sanitizeTableCellText(serializeInlineElementToMarkdown(cell)));
    });
  }

  const bodyRows: string[][] = [];
  const rowEls = theadRow
    ? Array.from(tableEl.querySelectorAll("tbody tr"))
    : Array.from(tableEl.querySelectorAll("tr"));

  rowEls.forEach((tr, rIdx) => {
    const cells = Array.from(tr.querySelectorAll("th, td")).map((c) =>
      sanitizeTableCellText(serializeInlineElementToMarkdown(c))
    );
    if (cells.length === 0) return;
    if (!theadRow && rIdx === 0) {
      headerCells.push(...cells);
    } else {
      bodyRows.push(cells);
    }
  });

  const colCount = Math.max(headerCells.length, ...bodyRows.map((r) => r.length), 0);
  if (colCount === 0) return "";

  while (headerCells.length < colCount) headerCells.push("-");
  const lines: string[] = [
    `| ${headerCells.slice(0, colCount).join(" | ")} |`,
    `| ${headerCells.slice(0, colCount).map(() => "---").join(" | ")} |`,
  ];

  for (const row of bodyRows) {
    const padded = [...row];
    while (padded.length < colCount) padded.push("-");
    lines.push(`| ${padded.slice(0, colCount).join(" | ")} |`);
  }

  return lines.join("\n");
}

function serializeBlockElement(el: Element): string {
  if (el.getAttribute("data-summary-meta-banner") === "true") {
    return "";
  }

  const specialRole = el.getAttribute("data-summary-block");
  if (specialRole === "partie-banner") {
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    return text ? `# ${text}` : "";
  }

  if (specialRole === "probabilite") {
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text) return "";
    return text.startsWith("★") ? text : `★ ${text}`;
  }

  if (specialRole === "rappel-box" || specialRole === "regle-box") {
    const bodyEl = el.querySelector('[data-summary-box-body="true"]') || el;
    const inline = serializeInlineElementToMarkdown(bodyEl);
    if (!inline) return "";
    if (inline.startsWith("[") && inline.endsWith("]")) return inline;
    const defaultPrefix =
      specialRole === "regle-box" ? "RÈGLE D'OR" : "RAPPEL CLINIQUE";
    return /^\[/.test(inline) ? inline : `[ ${defaultPrefix} : ${inline} ]`;
  }

  if (specialRole === "step-box" || specialRole === "trap-box") {
    const tagPrefix = specialRole === "step-box" ? "[ÉTAPE] " : "[PIÈGE] ";
    const boxLines: string[] = [];
    const titleEl = el.querySelector('[data-rem-box-title="true"]');
    const titleMd = titleEl ? serializeInlineElementToMarkdown(titleEl) : "";
    if (titleMd) {
      boxLines.push(`> **${tagPrefix}${titleMd}**`);
    }

    const paragraphs = Array.from(el.querySelectorAll("p"));
    paragraphs.forEach((p, idx) => {
      const lineMd = serializeInlineElementToMarkdown(p);
      if (!lineMd) return;
      if (!titleMd && idx === 0 && !/\[(?:ÉTAPE|PIÈGE)/i.test(lineMd)) {
        if (lineMd.startsWith("**")) {
          boxLines.push(`> **${tagPrefix}${lineMd.slice(2)}`);
        } else {
          boxLines.push(`> **${tagPrefix}**${lineMd}`);
        }
      } else {
        boxLines.push(`> ${lineMd}`);
      }
    });

    const listItems = Array.from(el.querySelectorAll("ul > li"));
    listItems.forEach((li) => {
      const body = li.querySelector('[data-li-body="true"]') || li;
      const itemMd = serializeInlineElementToMarkdown(body);
      if (itemMd) {
        boxLines.push(`> - ${itemMd}`);
      }
    });

    if (boxLines.length > 0) {
      return boxLines.join("\n");
    }
    const fallback = serializeInlineElementToMarkdown(el);
    return fallback ? `> **${tagPrefix}**${fallback}` : "";
  }

  const tag = el.tagName.toUpperCase();

  if (tag === "H1") {
    const t = serializeInlineElementToMarkdown(el);
    return t ? `# ${t}` : "";
  }
  if (tag === "H2") {
    const t = serializeInlineElementToMarkdown(el);
    return t ? `## ${t}` : "";
  }
  if (tag === "H3" || tag === "H4") {
    const t = serializeInlineElementToMarkdown(el);
    return t ? `### ${t}` : "";
  }
  if (tag === "P") {
    return serializeInlineElementToMarkdown(el);
  }
  if (tag === "UL") {
    const items = Array.from(el.children)
      .filter((c) => c.tagName.toUpperCase() === "LI")
      .map((li) => {
        const isSub = li.getAttribute("data-sub-bullet") === "true";
        const body = li.querySelector('[data-li-body="true"]') || li;
        const text = serializeInlineElementToMarkdown(body);
        if (!text) return "";
        return isSub ? `  ◦ ${text}` : `- ${text}`;
      })
      .filter(Boolean);
    return items.join("\n");
  }
  if (tag === "OL") {
    const items = Array.from(el.children)
      .filter((c) => c.tagName.toUpperCase() === "LI")
      .map((li, idx) => {
        const body = li.querySelector('[data-li-body="true"]') || li;
        const text = serializeInlineElementToMarkdown(body);
        return text ? `${idx + 1}. ${text}` : "";
      })
      .filter(Boolean);
    return items.join("\n");
  }
  if (tag === "BLOCKQUOTE") {
    const pEls = Array.from(el.querySelectorAll("p"));
    if (pEls.length > 0) {
      return pEls
        .map((p) => serializeInlineElementToMarkdown(p))
        .filter(Boolean)
        .map((line) => `> ${line}`)
        .join("\n");
    }
    const inline = serializeInlineElementToMarkdown(el);
    return inline ? `> ${inline}` : "";
  }
  if (tag === "TABLE") {
    return serializeTableElement(el as HTMLTableElement);
  }
  if (tag === "DIV" || tag === "SECTION") {
    const innerTable = el.querySelector(":scope > table");
    if (innerTable) {
      return serializeTableElement(innerTable as HTMLTableElement);
    }
    const childBlocks = Array.from(el.children)
      .map(serializeBlockElement)
      .filter(Boolean);
    if (childBlocks.length > 0) return childBlocks.join("\n\n");
    return serializeInlineElementToMarkdown(el);
  }

  return "";
}

/**
 * Sérialise l'arbre DOM de `.objectives-verbatim-prose` (ou son conteneur parent)
 * en Markdown propre et normalisé, en préservant d'éventuelles lignes `@SYNTHESE_META_*`.
 */
export function serializeSummaryDomToMarkdown(
  containerEl: HTMLElement,
  originalMarkdownForMeta = ""
): string {
  const proseRoot =
    (containerEl.querySelector(".objectives-verbatim-prose") as HTMLElement | null) ||
    containerEl;

  const metaLines = (originalMarkdownForMeta || "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("@SYNTHESE_META_"));

  const blocks: string[] = [];
  Array.from(proseRoot.children).forEach((child) => {
    const serialized = serializeBlockElement(child);
    if (serialized) {
      blocks.push(serialized);
    }
  });

  const body = blocks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
  if (metaLines.length > 0) {
    return `${metaLines.join("\n")}\n\n${body}`.trim();
  }
  return body;
}

/**
 * Isole les nœuds Text exacts couverts par un Range DOM à l'intérieur du conteneur de lecture.
 */
function splitAndCollectRangeTextNodes(
  range: Range,
  containerEl: HTMLElement
): Text[] {
  const walker = document.createTreeWalker(containerEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      let cur: Node | null = node.parentNode;
      while (cur && cur !== containerEl) {
        if (isSkippedElement(cur)) return NodeFilter.FILTER_REJECT;
        cur = cur.parentNode;
      }
      try {
        return range.intersectsNode(node)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      } catch {
        return NodeFilter.FILTER_REJECT;
      }
    },
  });

  const rawMatches: Array<{ node: Text; start: number; end: number }> = [];
  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    const len = (textNode.nodeValue || "").length;
    if (len > 0) {
      let start = 0;
      let end = len;
      if (textNode === range.startContainer) {
        start = range.startOffset;
      } else {
        try {
          // Exclut les nœuds textuels qui se terminent exactement avant ou au point de départ
          if (range.comparePoint(textNode, len) <= 0 && range.comparePoint(textNode, 0) < 0) {
            current = walker.nextNode();
            continue;
          }
        } catch {
          // ignore
        }
      }
      if (textNode === range.endContainer) {
        end = range.endOffset;
      } else {
        try {
          if (range.comparePoint(textNode, 0) >= 0 && range.comparePoint(textNode, len) > 0) {
            current = walker.nextNode();
            continue;
          }
        } catch {
          // ignore
        }
      }

      const sliceText = (textNode.nodeValue || "").slice(start, end);
      if (end > start && (sliceText.trim().length > 0 || (rawMatches.length > 0 && sliceText.length > 0))) {
        rawMatches.push({ node: textNode, start, end });
      }
    }
    current = walker.nextNode();
  }

  const slicedNodes: Text[] = [];
  for (const item of rawMatches) {
    let target = item.node;
    const currentLen = (target.nodeValue || "").length;
    if (item.end < currentLen) {
      target.splitText(item.end);
    }
    if (item.start > 0) {
      target = target.splitText(item.start);
    }
    if ((target.nodeValue || "").length > 0) {
      slicedNodes.push(target);
    }
  }

  return slicedNodes;
}

function unwrapElement(el: Element): void {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

/**
 * Applique ou retire un surlignage multicouleur directement sur le Range DOM sélectionné,
 * sans jamais quitter la page de lecture ni exposer de syntaxe Markdown brute.
 */
export function applyHighlightToDomRange(
  range: Range,
  containerEl: HTMLElement,
  color: HighlightSwatchColor | "clear"
): boolean {
  const targets = splitAndCollectRangeTextNodes(range, containerEl);
  if (targets.length === 0) return false;

  if (color === "clear") {
    const marksToInspect = new Set<HTMLElement>();
    for (const textNode of targets) {
      let cur: HTMLElement | null = textNode.parentElement;
      while (cur && cur !== containerEl) {
        if (cur.tagName.toUpperCase() === "MARK") {
          marksToInspect.add(cur);
        }
        cur = cur.parentElement;
      }
    }
    // Pour ne retirer le surlignage QUE sur la portion sélectionnée si le <mark> est plus large,
    // on déballe chaque <mark> touché puis on resurligne les sous-nœuds non sélectionnés
    const selectedSet = new Set<Node>(targets);
    marksToInspect.forEach((markEl) => {
      const prevColor = parseHighlightAttr(markEl);
      const innerTexts: Text[] = [];
      const w = document.createTreeWalker(markEl, NodeFilter.SHOW_TEXT);
      let n = w.nextNode();
      while (n) {
        innerTexts.push(n as Text);
        n = w.nextNode();
      }
      unwrapElement(markEl);
      for (const t of innerTexts) {
        if (!selectedSet.has(t) && (t.nodeValue || "").length > 0 && t.parentNode) {
          const restored = document.createElement("mark");
          restored.setAttribute("data-hl-color", prevColor);
          restored.className = HIGHLIGHT_MARK_CLASSES[prevColor];
          t.parentNode.insertBefore(restored, t);
          restored.appendChild(t);
        }
      }
    });
    containerEl.normalize();
    return marksToInspect.size > 0;
  }

  for (const textNode of targets) {
    const parent = textNode.parentElement;
    if (!parent) continue;

    if (parent.tagName.toUpperCase() === "MARK" && parent.childNodes.length === 1) {
      parent.setAttribute("data-hl-color", color);
      parent.className = HIGHLIGHT_MARK_CLASSES[color];
      continue;
    }

    const mark = document.createElement("mark");
    mark.setAttribute("data-hl-color", color);
    mark.className = HIGHLIGHT_MARK_CLASSES[color];
    parent.insertBefore(mark, textNode);
    mark.appendChild(textNode);

    // Si le nouveau <mark> était à l'intérieur d'un ancien <mark> plus large, aplatir proprement
    const outerMark = mark.parentElement?.closest("mark");
    if (outerMark && outerMark !== mark && containerEl.contains(outerMark)) {
      const outerColor = parseHighlightAttr(outerMark);
      if (outerColor === color) {
        unwrapElement(mark);
      }
    }
  }

  return true;
}

/**
 * Bascule le gras (`<strong>`) ou l'italique (`<em>`) directement sur le Range DOM sélectionné.
 */
export function toggleInlineTagOnDomRange(
  range: Range,
  containerEl: HTMLElement,
  tagName: "strong" | "em"
): boolean {
  const targets = splitAndCollectRangeTextNodes(range, containerEl);
  if (targets.length === 0) return false;

  const upper = tagName.toUpperCase();
  const altUpper = upper === "STRONG" ? "B" : "I";

  const isInsideTag = (node: Node): HTMLElement | null => {
    let cur: HTMLElement | null = node.parentElement;
    while (cur && cur !== containerEl) {
      const t = cur.tagName.toUpperCase();
      if (t === upper || t === altUpper) return cur;
      cur = cur.parentElement;
    }
    return null;
  };

  const allAlreadyWrapped = targets.every((t) => isInsideTag(t) !== null);

  if (allAlreadyWrapped) {
    const selectedSet = new Set<Node>(targets);
    const wrappers = new Set<HTMLElement>();
    targets.forEach((t) => {
      const w = isInsideTag(t);
      if (w) wrappers.add(w);
    });
    wrappers.forEach((wrapper) => {
      const innerTexts: Text[] = [];
      const tw = document.createTreeWalker(wrapper, NodeFilter.SHOW_TEXT);
      let n = tw.nextNode();
      while (n) {
        innerTexts.push(n as Text);
        n = tw.nextNode();
      }
      unwrapElement(wrapper);
      for (const t of innerTexts) {
        if (!selectedSet.has(t) && (t.nodeValue || "").length > 0 && t.parentNode) {
          const restored = document.createElement(tagName);
          if (tagName === "strong") restored.className = "font-bold text-foreground";
          t.parentNode.insertBefore(restored, t);
          restored.appendChild(t);
        }
      }
    });
    containerEl.normalize();
    return true;
  }

  for (const textNode of targets) {
    if (isInsideTag(textNode)) continue;
    const parent = textNode.parentElement;
    if (!parent) continue;
    const el = document.createElement(tagName);
    if (tagName === "strong") el.className = "font-bold text-foreground";
    parent.insertBefore(el, textNode);
    el.appendChild(textNode);
  }

  return true;
}

/**
 * Transforme la sélection courante (ou insère juste après le bloc courant) un encadré clinique
 * directement dans la feuille rendue sans quitter la page.
 */
export function insertClinicalCalloutAtSelection(
  range: Range | null,
  containerEl: HTMLElement,
  kind: "rappel" | "piege" | "regle"
): boolean {
  const proseRoot =
    (containerEl.querySelector(".objectives-verbatim-prose") as HTMLElement | null) ||
    containerEl;

  const selectedText = range ? range.toString().replace(/\s+/g, " ").trim() : "";

  const defaultCopy: Record<typeof kind, { prefix: string; placeholder: string }> = {
    rappel: {
      prefix: "RAPPEL CLINIQUE",
      placeholder: "Point sémiologique ou physiopathologique clé à retenir.",
    },
    piege: {
      prefix: "PIÈGE D'EXAMEN",
      placeholder: "Point de confusion conceptuelle à distinguer clairement.",
    },
    regle: {
      prefix: "RÈGLE D'OR",
      placeholder: "Réflexe diagnostique ou thérapeutique prioritaire.",
    },
  };

  const { prefix, placeholder } = defaultCopy[kind];
  const bodyContent = selectedText.length >= 3 ? selectedText : placeholder;

  const wrapper = document.createElement("div");
  if (kind === "regle") {
    wrapper.setAttribute("data-summary-block", "regle-box");
    wrapper.className =
      "bg-secondary/45 border border-border rounded-xl px-4 py-3.5 my-5 text-foreground flex items-start gap-2.5";
  } else {
    wrapper.setAttribute("data-summary-block", "rappel-box");
    wrapper.className =
      "bg-rose-500/[0.04] border border-rose-500/25 rounded-xl px-4 py-3.5 my-5 text-foreground flex items-start gap-2.5";
  }

  const innerBody = document.createElement("div");
  innerBody.setAttribute("data-summary-box-body", "true");
  innerBody.className = "flex-1 text-[0.95em] leading-relaxed font-medium";
  innerBody.textContent = `[ ${prefix} : ${bodyContent} ]`;
  wrapper.appendChild(innerBody);

  let anchorBlock: Element | null = null;
  if (range && proseRoot.contains(range.commonAncestorContainer)) {
    let cur: Node | null = range.endContainer;
    while (cur && cur.parentNode !== proseRoot) {
      cur = cur.parentNode;
    }
    if (cur && cur.nodeType === Node.ELEMENT_NODE) {
      anchorBlock = cur as Element;
    }
  }

  if (anchorBlock && anchorBlock.nextSibling) {
    proseRoot.insertBefore(wrapper, anchorBlock.nextSibling);
  } else {
    proseRoot.appendChild(wrapper);
  }

  return true;
}
