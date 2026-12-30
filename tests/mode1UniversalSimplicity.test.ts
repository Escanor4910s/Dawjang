// tests/mode1UniversalSimplicity.test.ts
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getHighlightsForCoursePage,
} from "@/lib/courseSlideHighlighter";
import {
  compiledDocToMarkdown,
  type Mode1VerbatimDocument,
} from "@/lib/summaryCompilerClient";
import {
  addOutlineItemToMode1Block,
  deleteOutlineItemFromMode1Block,
  updateMode1FieldByPath,
} from "@/lib/remEditorHelpers";
import { updateRemDocumentField } from "@/lib/summaryRichText";
import { RemDocumentRenderer } from "@/components/synthesis/RemDocumentRenderer";
import {
  RemEditorialPdfDocument,
  ensureEditorialPdfFonts,
  formatPdfSourceRefs,
  sanitizePdfText,
} from "@/components/pdf/RemEditorialPdfDocument";
import { validateObjectiveBatchUniversal } from "../supabase/functions/_shared/summary-core/quality-gate";

const ROOT = path.resolve(__dirname, "..");

describe("Mode 1 — Universalité stricte, Simplicité & Surlignage Multi-Diapos", () => {
  it("ne contient aucun nom de pathologie ou de discipline codé en dur dans la branche Mode 1", () => {
    const compilerPath = path.join(
      ROOT,
      "supabase/functions/summary-compiler/index.ts"
    );
    const src = fs.readFileSync(compilerPath, "utf8");
    const mode1Start = src.indexOf('if (mode === "objectives_verbatim")');
    const mode2Start = src.indexOf("BRANCHE B");
    expect(mode1Start).toBeGreaterThan(0);
    expect(mode2Start).toBeGreaterThan(mode1Start);

    const mode1Slice = src.slice(mode1Start, mode2Start);
    expect(mode1Slice).not.toMatch(
      /\b(SAPL|Willebrand|H[ée]mophilie|Cardiologie|Asherson|Rosner)\b/i
    );
    expect(mode1Slice).not.toContain("Terme clé : précision");
    expect(mode1Slice).toContain("computeCompressionDirective");
    expect(mode1Slice).toContain("sourceAnchors");
    expect(src).toContain("FILLER_INTRO_ONLY_RX");
    expect(src).toContain("course-compiler-tmp");
    expect(src).toContain("source_pdf_path");
  });

  it("valide le schéma sourceAnchors, autorise statement vide avec liste/tableau et rejette un bloc totalement vide en Mode 1", () => {
    const schemaSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/summary-core/schema.ts"),
      "utf8"
    );
    expect(schemaSrc).toContain("SourceAnchorSchema");
    expect(schemaSrc).toContain("GEMINI_SOURCE_ANCHORS_PROP");
    expect(schemaSrc).toContain('"sourceAnchors"');

    // Bloc avec statement vide MAIS puces présentes : autorisé en Mode 1
    const directListViolations = validateObjectiveBatchUniversal(
      [
        {
          objectiveNumber: 1,
          verbatimTitle: "Citer les éléments clés",
          mappedRefs: [4, 5],
          blocks: [
            {
              id: "direct-list-1",
              role: "criteria_or_taxonomy",
              title: "Éléments essentiels",
              statement: "",
              children: [
                "Premier élément complet et vérifiable dans le cours",
                "Deuxième élément complet avec seuil chiffré exact",
                "Troisième élément clé indispensable",
              ],
              sourceRefs: [4, 5],
              sourceAnchors: [{ page: 4, quote: "Premier élément complet" }],
              anchorKeywords: ["élément"],
              examRelevance: "core",
            },
          ],
        },
      ],
      30,
      undefined,
      { forbidExamJargon: true }
    );
    expect(directListViolations).toEqual([]);

    // Bloc totalement vide (ni statement, ni puces, ni tableau) : rejeté
    const totallyEmptyViolations = validateObjectiveBatchUniversal(
      [
        {
          objectiveNumber: 2,
          verbatimTitle: "Décrire la classification",
          mappedRefs: [8],
          blocks: [
            {
              id: "empty-1",
              role: "criteria_or_taxonomy",
              title: "Classification vide",
              statement: "",
              children: [],
              sourceRefs: [8],
              sourceAnchors: [],
              anchorKeywords: ["classification"],
              examRelevance: "core",
            },
          ],
        },
      ],
      30,
      undefined,
      { forbidExamJargon: true }
    );
    expect(
      totallyEmptyViolations.some((v) => v.code === "EMPTY_OBJECTIVE")
    ).toBe(true);
  });

  it("gère le surlignage multi-diapositives en amont, cible et aval", () => {
    const payload = {
      label: "Section test",
      pages: [12, 13, 14, 15],
      primaryPage: 13,
      anchors: [
        { page: 12, quote: "passage en amont" },
        { page: 13, quote: "passage principal" },
        { page: 15, quote: "passage en aval" },
      ],
      fallbackKeywords: ["motcle"],
    };

    expect(getHighlightsForCoursePage(payload, 12)).toEqual({
      isHighlightedPage: true,
      relation: "upstream",
      queries: ["passage en amont"],
    });
    expect(getHighlightsForCoursePage(payload, 13)).toEqual({
      isHighlightedPage: true,
      relation: "primary",
      queries: ["passage principal"],
    });
    expect(getHighlightsForCoursePage(payload, 14)).toEqual({
      isHighlightedPage: true,
      relation: "downstream",
      queries: ["motcle"],
    });
    expect(getHighlightsForCoursePage(payload, 99).isHighlightedPage).toBe(false);
  });

  it("compresse les plages de pages PDF/écran et verrouille les 4 finitions PDF éditoriales", () => {
    expect(formatPdfSourceRefs([14, 15, 16, 17, 18, 24, 25], "Page")).toBe(
      "p. 14–18, 24–25"
    );
    expect(formatPdfSourceRefs([3, 5, 6, 7], "Diapo")).toBe("d. 3, 5–7");
    expect(formatPdfSourceRefs([2], "Section")).toBe("§ 2");
    expect(formatPdfSourceRefs([], "Page")).toBe("");

    const pdfSrc = fs.readFileSync(
      path.join(ROOT, "src/components/pdf/RemEditorialPdfDocument.tsx"),
      "utf8"
    );
    expect(pdfSrc).toContain("flexShrink: 0");
    expect(pdfSrc).toContain("shortHeaderDiscipline");
    expect(pdfSrc).toContain("wrap={block.table.rows.length > 6}");

    const clientSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/summaryCompilerClient.ts"),
      "utf8"
    );
    expect(clientSrc).toContain("course-compiler-tmp");
    expect(clientSrc).toContain("courseStoragePath?: string");
    expect(clientSrc).toContain("sourceAnchors?:");
  });

  it("rem-v3.2 : ajoute PresentationModeSchema et OutlineItemSchema uniquement dans le schéma Mode 1 (Mode 2 intouché)", () => {
    const schemaSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/summary-core/schema.ts"),
      "utf8"
    );
    expect(schemaSrc).toContain("export const PresentationModeSchema");
    expect(schemaSrc).toContain("export const OutlineItemSchema");
    expect(schemaSrc).toContain("presentationMode");
    expect(schemaSrc).toContain("outlineItems");

    const mode1SchemaStart = schemaSrc.indexOf("const MODE1_REM_BLOCK_PROPERTIES");
    const mode1SchemaEnd = schemaSrc.indexOf("export const GEMINI_MODE1_PART2_SCHEMA");
    const mode1SchemaSlice = schemaSrc.slice(mode1SchemaStart, mode1SchemaEnd);
    expect(mode1SchemaSlice).toContain('"presentationMode"');
    expect(mode1SchemaSlice).toContain('"outlineItems"');

    // Mode 2 ne reçoit pas presentationMode ni outlineItems dans ses schémas Gemini
    const mode2Start = schemaSrc.indexOf("export const GEMINI_MODE2_FORENSICS_SCHEMA");
    const mode2Slice = schemaSrc.slice(mode2Start);
    expect(mode2Slice).not.toContain("presentationMode");
    expect(mode2Slice).not.toContain("outlineItems");
  });

  it("rem-v3.2 : Quality Gate durci Mode 1 rejette doublon interne, liste écrasée en prose et cellule de tableau cassée, tout en acceptant un bloc outlineItems pur", () => {
    // 1. Bloc outlineItems pur (statement = "", children = []) : doit PASSER sans faux positif EMPTY_OBJECTIVE
    const cleanOutlineViolations = validateObjectiveBatchUniversal(
      [
        {
          objectiveNumber: 1,
          verbatimTitle: "Décrire les phases du mécanisme",
          mappedRefs: [5, 6],
          blocks: [
            {
              id: "outline-pure-1",
              role: "process_or_mechanism",
              presentationMode: "outline",
              title: "Étapes principales du processus",
              statement: "",
              outlineItems: [
                {
                  lead: "Phase initiale",
                  text: "Activation immédiate des récepteurs de surface après le signal déclencheur.",
                  subItems: [
                    "Recrutement rapide des cofacteurs membranaires",
                    "Amplification enzymatique locale en cascade",
                  ],
                },
                {
                  lead: "Phase de stabilisation",
                  text: "Consolidation du complexe final assurant la pérennité de la réponse.",
                  subItems: [],
                },
              ],
              children: [],
              sourceRefs: [5, 6],
              sourceAnchors: [{ page: 5, quote: "Activation immédiate des récepteurs" }],
              anchorKeywords: ["récepteurs"],
              examRelevance: "core",
            },
          ],
        },
      ],
      25,
      undefined,
      { forbidExamJargon: true }
    );
    expect(cleanOutlineViolations).toEqual([]);

    // 2. Anti-doublon interne : statement répète >= 55 % des mots significatifs des outlineItems
    const dupViolations = validateObjectiveBatchUniversal(
      [
        {
          objectiveNumber: 2,
          verbatimTitle: "Classifier les formes",
          mappedRefs: [8],
          blocks: [
            {
              id: "dup-1",
              role: "criteria_or_taxonomy",
              presentationMode: "outline",
              title: "Formes principales",
              statement:
                "La forme sévère provoque des accidents spontanés précoces dès la première année de vie avec atteintes articulaires répétées.",
              outlineItems: [
                {
                  lead: "Forme sévère",
                  text: "Accidents spontanés précoces dès la première année de vie avec atteintes articulaires répétées.",
                  subItems: [],
                },
              ],
              children: [],
              sourceRefs: [8],
              sourceAnchors: [],
              anchorKeywords: ["sévère"],
              examRelevance: "core",
            },
          ],
        },
      ],
      25,
      undefined,
      { forbidExamJargon: true }
    );
    expect(dupViolations.some((v) => v.code === "STATEMENT_DUPLICATES_ITEMS")).toBe(
      true
    );

    // 3. Anti-pavé déguisé : liste écrasée en prose avec tirets ou >= 3 clauses "Étiquette : valeur"
    const inlineListViolations = validateObjectiveBatchUniversal(
      [
        {
          objectiveNumber: 3,
          verbatimTitle: "Énoncer les principes",
          mappedRefs: [10],
          blocks: [
            {
              id: "inline-list-1",
              role: "application_or_protocol",
              presentationMode: "prose",
              title: "Principes généraux",
              statement:
                "-Buts : corriger rapidement le déficit initial et prévenir les rechutes. -Moyens : protocole de référence à dose adaptée. -Surveillance : bilan régulier obligatoire.",
              outlineItems: [],
              children: [],
              sourceRefs: [10],
              sourceAnchors: [],
              anchorKeywords: ["protocole"],
              examRelevance: "core",
            },
          ],
        },
      ],
      25,
      undefined,
      { forbidExamJargon: true }
    );
    expect(inlineListViolations.some((v) => v.code === "INLINE_LIST_IN_PROSE")).toBe(
      true
    );

    // 4. Contrôle d'intégrité des cellules de tableau (parenthèse cassée ou nombre de colonnes incohérent)
    const malformedTableViolations = validateObjectiveBatchUniversal(
      [
        {
          objectiveNumber: 4,
          verbatimTitle: "Comparer les profils",
          mappedRefs: [12],
          blocks: [
            {
              id: "bad-table-1",
              role: "comparison_or_differential",
              presentationMode: "table",
              title: "Comparaison des profils",
              statement: "",
              outlineItems: [],
              children: [],
              table: {
                headers: ["Profil", "Marqueur A", "Marqueur B"],
                rows: [
                  ["Profil 1", "Élevé (seuil > 50", "Normal"],
                  ["Profil 2", "Bas"],
                ],
              },
              sourceRefs: [12],
              sourceAnchors: [],
              anchorKeywords: ["Profil"],
              examRelevance: "core",
            },
          ],
        },
      ],
      25,
      undefined,
      { forbidExamJargon: true }
    );
    expect(
      malformedTableViolations.filter((v) => v.code === "MALFORMED_TABLE_CELL")
        .length
    ).toBeGreaterThanOrEqual(2);
  });

  it("rem-v3.2 : normalise titres ALL CAPS, flèches et arbitrage 3 formats dans summary-compiler Mode 1 (Mode 2 isolé)", () => {
    const compilerSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/summary-compiler/index.ts"),
      "utf8"
    );
    expect(compilerSrc).toContain("function normalizeAllCapsTitle(");
    expect(compilerSrc).toContain("function normalizeInlineArrows(");
    expect(compilerSrc).toContain("ARBITRAGE STRICT DU FORMAT PAR BLOC");
    expect(compilerSrc).toContain('presentationMode: "prose"');
    expect(compilerSrc).toContain('presentationMode: "outline"');
    expect(compilerSrc).toContain('presentationMode: "table"');
    expect(compilerSrc).toContain("CLOISONNEMENT DES COLONNES");
    expect(compilerSrc).toContain("pages introductives essentielles du cours");
  });

  it("rem-v3.2 : supporte l'édition, la projection Markdown, le rendu écran 2 niveaux (❖ -> –) et le PDF vectoriel sans régression", async () => {
    expect(sanitizePdfText("Activité ↗ / Taux ↘ / Pic λ++ / mot\u00ADcoupé")).toBe(
      "Activité ↑ / Taux ↓ / Pic ↑↑ / motcoupé"
    );

    const docV32: Mode1VerbatimDocument = {
      schemaVersion: "rem-v3-dual",
      mode: "objectives_verbatim",
      structureSource: "verbatim_objectives_slide",
      courseTitle: "Principes généraux de régulation",
      discipline: "Physiologie générale",
      archetype: "fundamental_mechanism",
      authors: ["Pr A. Diop"],
      sourceUnitLabel: "Page",
      totalSourceUnits: 24,
      objectives: [
        {
          objectiveNumber: 1,
          verbatimTitle: "Décrire les mécanismes de régulation en deux niveaux",
          cognitiveScope: "explain_mechanism",
          densityProfile: "exhaustive_criteria",
          mappedRefs: [4, 5, 6],
          blocks: [
            {
              id: "b-outline",
              role: "process_or_mechanism",
              presentationMode: "outline",
              title: "Phases de régulation",
              statement: "",
              outlineItems: [
                {
                  lead: "Voie rapide",
                  text: "Réponse immédiate ↗ en quelques secondes (réflexe court).",
                  subItems: [
                    "Capteur périphérique : détection du seuil ≤ 50 %",
                    "Effecteur rapide : correction immédiate → retour à l'équilibre",
                  ],
                },
                {
                  lead: "Voie lente",
                  text: "Adaptation durable ↘ sur plusieurs heures.",
                  subItems: [],
                },
              ],
              children: [],
              sourceRefs: [4, 5, 6],
              sourceAnchors: [{ page: 4, quote: "Réponse immédiate en quelques secondes" }],
              anchorKeywords: ["régulation"],
              examRelevance: "core",
            },
          ],
        },
      ],
      courseNuances: [],
      beyondSlidesInsights: [],
    };

    // 1. Projection Markdown : conserve hiérarchie 2 niveaux (- **lead :** text +   ◦ sub)
    const md = compiledDocToMarkdown(docV32);
    expect(md).toContain("- **Voie rapide :** Réponse immédiate");
    expect(md).toContain("  ◦ Capteur périphérique : détection du seuil ≤ 50 %");

    // 2. Helpers d'édition immuables (remEditorHelpers + summaryRichText)
    const editedLead = updateMode1FieldByPath(
      docV32,
      "obj:1:block:b-outline:outlineLead:0",
      () => "Voie ultra-rapide"
    );
    expect(editedLead.objectives[0].blocks[0].outlineItems?.[0].lead).toBe(
      "Voie ultra-rapide"
    );
    const editedSub = updateMode1FieldByPath(
      editedLead,
      "obj:1:block:b-outline:outlineSub:0:1",
      () => "Effecteur rapide : stabilisation complète"
    );
    expect(editedSub.objectives[0].blocks[0].outlineItems?.[0].subItems[1]).toBe(
      "Effecteur rapide : stabilisation complète"
    );

    const addedItem = addOutlineItemToMode1Block(docV32, 1, "b-outline");
    expect(addedItem.objectives[0].blocks[0].outlineItems).toHaveLength(3);
    const deletedItem = deleteOutlineItemFromMode1Block(addedItem, 1, "b-outline", 2);
    expect(deletedItem.objectives[0].blocks[0].outlineItems).toHaveLength(2);

    const editedViaRich = updateRemDocumentField(
      docV32,
      "obj:0.block:0.outlineText:1",
      "Adaptation durable prolongée."
    );
    expect(editedViaRich.objectives[0].blocks[0].outlineItems?.[1].text).toBe(
      "Adaptation durable prolongée."
    );
    const editedSubViaRich = updateRemDocumentField(
      editedViaRich,
      "obj:0.block:0.outlineSub:0:0",
      "Capteur central : détection directe"
    );
    expect(editedSubViaRich.objectives[0].blocks[0].outlineItems?.[0].subItems[0]).toBe(
      "Capteur central : détection directe"
    );

    // 3. Rendu écran RemDocumentRenderer (lecture + édition WYSIWYG)
    const readHtml = renderToStaticMarkup(
      React.createElement(RemDocumentRenderer, {
        document: docV32,
        isInlineEditing: false,
      })
    );
    expect(readHtml).toContain("Voie rapide");
    expect(readHtml).toContain("Capteur périphérique");
    expect(readHtml).toContain("–");
    expect(readHtml).toContain('data-rem-field="obj:0.block:0.outlineLead:0"');
    expect(readHtml).toContain('data-rem-field="obj:0.block:0.outlineSub:0:0"');

    const editHtml = renderToStaticMarkup(
      React.createElement(RemDocumentRenderer, {
        document: docV32,
        isInlineEditing: true,
        onChangeDocument: () => {},
      })
    );
    expect(editHtml).toContain("Ajouter un point");
    expect(editHtml).toContain("Supprimer cet item");

    // 4. PDF vectoriel : losanges vectoriels Polygon, minWidth: 0, anti-orphelins, polices locales conservées, sans lineHeight sur page
    const pdfSrc = fs.readFileSync(
      path.join(ROOT, "src/components/pdf/RemEditorialPdfDocument.tsx"),
      "utf8"
    );
    expect(pdfSrc).toContain("DiamondBullet");
    expect(pdfSrc).toContain("Polygon");
    expect(pdfSrc).toContain("minWidth: 0");
    expect(pdfSrc).toContain("minPresenceAhead={125}");
    expect(pdfSrc).toContain("weldFirstBlock");
    expect(pdfSrc).toContain("minPresenceAhead={hasTable ? 115 : 52}");
    expect(pdfSrc).toContain("keepWholeBlockTogether");
    expect(pdfSrc).not.toContain("cdn.jsdelivr.net");

    ensureEditorialPdfFonts(path.join(ROOT, "public/fonts"));
    const { pdf } = await import("@react-pdf/renderer");
    const el = React.createElement(RemEditorialPdfDocument, {
      doc: docV32,
      paletteId: "cobalt_vermillion",
      includePart2: true,
      showWatermark: true,
      logoDataUrl: null,
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const stream = await pdf(el as any).toBuffer();
    const chunks: Buffer[] = [];
    if (stream instanceof Uint8Array) {
      chunks.push(Buffer.from(stream));
    } else {
      for await (const chunk of stream as AsyncIterable<Uint8Array>) {
        chunks.push(Buffer.from(chunk));
      }
    }
    const buf = Buffer.concat(chunks);
    expect(buf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(buf.byteLength).toBeGreaterThan(8_000);
  }, 30000);
});
