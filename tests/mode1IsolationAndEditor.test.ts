// tests/mode1IsolationAndEditor.test.ts
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  BeyondSlidesInsight,
  Mode1VerbatimDocument,
} from "@/lib/summaryCompilerClient";
import {
  compiledDocToMarkdown,
} from "@/lib/summaryCompilerClient";
import {
  addBulletToMode1Block,
  addNewBlockToMode1Objective,
  applyHighlightToMarkedString,
  cleanRemTitlePrefix,
  deleteBlockFromMode1,
  deleteBulletFromMode1Block,
  deleteInsightFromMode1,
  deleteNuanceFromMode1,
  findSafeLeadColonIndex,
  moveBlockInMode1,
  updateMode1FieldByPath,
} from "@/lib/remEditorHelpers";
import { updateRemDocumentField } from "@/lib/summaryRichText";
import {
  RemDocumentRenderer,
  getRemDocumentHeadings,
} from "@/components/synthesis/RemDocumentRenderer";
import {
  DEFAULT_PDF_PREFERENCES,
  PDF_EDITORIAL_PALETTES,
  loadPdfExportPreferences,
  savePdfExportPreferences,
} from "@/utils/pdfEditorialPalettes";
import {
  RemEditorialPdfDocument,
  computeColumnWeights,
  ensureEditorialPdfFonts,
  truncateFooterTitle,
} from "@/components/pdf/RemEditorialPdfDocument";
import { RemPdfOptionsModal } from "@/components/pdf/RemPdfOptionsModal";
import {
  validateCompiledSummaryV3,
  validateObjectiveBatchUniversal,
} from "../supabase/functions/_shared/summary-core/quality-gate";

const ROOT = path.resolve(__dirname, "..");

const SAMPLE_MODE1_DOC: Mode1VerbatimDocument = {
  schemaVersion: "rem-v3-dual",
  mode: "objectives_verbatim",
  structureSource: "verbatim_objectives_slide",
  courseTitle: "Pathologies de l'hémostase primaire",
  discipline: "Hématologie",
  archetype: "clinical_pathology",
  authors: ["Pr Moussa Seck"],
  sourceUnitLabel: "Page",
  totalSourceUnits: 39,
  objectives: [
    {
      objectiveNumber: 1,
      verbatimTitle: "Définir les pathologies de l'hémostase primaire (PHP)",
      cognitiveScope: "define_identify",
      mappedRefs: [4, 7],
      blocks: [
        {
          id: "b1",
          role: "concept_definition",
          title: "Définition canonique",
          statement:
            "Anomalie acquise ou héréditaire empêchant la formation du **thrombus plaquettaire**.",
          children: [
            "Acteurs cellulaires : endothélium et plaquettes",
            "Ratio contrôle 1:2 et lien https://example.org/doc à 14:30",
            "x: number ne doit pas être mis en gras",
          ],
          table: {
            headers: ["Paramètre", "Type 1", "Type 3"],
            rows: [["TS / PFA-100", "↑ (ou N)", "↑↑ et ↓ facteur"]],
          },
          sourceRefs: [4, 7],
          anchorKeywords: ["thrombus plaquettaire"],
          examRelevance: "core",
        },
        {
          id: "b2",
          role: "active_recall",
          title: "Rappel actif : Définition des PHP",
          statement:
            "Quels sont les 4 acteurs de l'HP ? → Endothélium, plaquettes, vWF, fibrinogène.",
          children: [],
          sourceRefs: [7],
          anchorKeywords: ["endothélium"],
          examRelevance: "high_yield",
        },
      ],
    },
  ],
  courseNuances: [
    {
      title: "Piège : Seuil hémorragique < 50 G/L",
      falseBelief: "Toute thrombopénie < 150 G/L saigne immédiatement.",
      verifiedTruth: "Le risque hémorragique significatif apparaît sous 50 G/L.",
      sourceRefs: [10, 18],
      anchorKeywords: ["50 G/L"],
    },
  ],
};

describe("Mode 1 — Éditeur Rem, Micro-correctifs universels, PDF Éditorial & Isolation Mode 2", () => {
  it("détecte uniquement les vrais termes clés avant ':' (ignore URLs, ratios 1:2, heures 14:30 et identifiants 1 lettre)", () => {
    expect(findSafeLeadColonIndex("Acteurs cellulaires : endothélium")).toBe(20);
    expect(findSafeLeadColonIndex("Durée: 3 à 5 min")).toBe(5);
    expect(findSafeLeadColonIndex("https://example.org/docs")).toBe(-1);
    expect(findSafeLeadColonIndex("http://localhost:8080/api")).toBe(-1);
    expect(findSafeLeadColonIndex("14:30 début de l'épreuve")).toBe(-1);
    expect(findSafeLeadColonIndex("1:2 dilution standard")).toBe(-1);
    expect(findSafeLeadColonIndex("x: number")).toBe(-1);
    // Review #10 : parenthèses non fermées (code) et abréviations avec points ignorées, parenthèses équilibrées acceptées
    expect(findSafeLeadColonIndex("fn(a: number, b: string)")).toBe(-1);
    expect(findSafeLeadColonIndex("Cf. art. 1240 : responsabilité")).toBe(-1);
    expect(findSafeLeadColonIndex("Forme sévère (< 1 %) : hémarthroses")).toBe(21);
  });

  it("nettoie les préfixes redondants de titres et exécute toutes les actions atomiques Mode 1", () => {
    expect(cleanRemTitlePrefix("Rappel actif : Définition des PHP", "active_recall")).toBe(
      "Définition des PHP"
    );
    expect(cleanRemTitlePrefix("Piège : Seuil hémorragique", "pitfall_or_exception")).toBe(
      "Seuil hémorragique"
    );

    const moved = moveBlockInMode1(SAMPLE_MODE1_DOC, 1, "b2", "up");
    expect(moved.objectives[0].blocks[0].id).toBe("b2");

    const highlighted = updateMode1FieldByPath(
      SAMPLE_MODE1_DOC,
      "obj:1:block:b1:statement",
      (curr) => applyHighlightToMarkedString(curr, 0, 8, "amber")
    );
    expect(highlighted.objectives[0].blocks[0].statement).toContain("==[amber]Anomalie==");

    const cleared = applyHighlightToMarkedString(
      highlighted.objectives[0].blocks[0].statement,
      0,
      8,
      "clear"
    );
    expect(cleared).not.toContain("==[amber]");

    const withBullet = addBulletToMode1Block(SAMPLE_MODE1_DOC, 1, "b1", "Point ajouté : détail");
    expect(withBullet.objectives[0].blocks[0].children).toHaveLength(4);
    const withoutBullet = deleteBulletFromMode1Block(withBullet, 1, "b1", 3);
    expect(withoutBullet.objectives[0].blocks[0].children).toHaveLength(3);

    // Micro-correctif #4 : addNewBlockToMode1Objective hérite de obj.mappedRefs[0] (ici 4) au lieu de [1]
    const withNewBlock = addNewBlockToMode1Objective(SAMPLE_MODE1_DOC, 1);
    const added = withNewBlock.objectives[0].blocks[withNewBlock.objectives[0].blocks.length - 1];
    expect(added.sourceRefs).toEqual([4]);

    const afterDelete = deleteBlockFromMode1(SAMPLE_MODE1_DOC, 1, "b2");
    expect(afterDelete.objectives[0].blocks).toHaveLength(1);

    const afterNuanceDel = deleteNuanceFromMode1(SAMPLE_MODE1_DOC, 0);
    expect(afterNuanceDel.courseNuances).toHaveLength(0);
  });

  it("valide les palettes éditoriales suisses, les préférences persistées et le calcul de poids des colonnes PDF", () => {
    expect(PDF_EDITORIAL_PALETTES.cobalt_vermillion.primary).toBe("#1D4ED8");
    expect(PDF_EDITORIAL_PALETTES.cobalt_vermillion.accent).toBe("#DC2626");
    expect(PDF_EDITORIAL_PALETTES.marine_terracotta.primary).toBe("#1E3A8A");
    expect(PDF_EDITORIAL_PALETTES.marine_terracotta.accent).toBe("#C84B31");
    expect(PDF_EDITORIAL_PALETTES.laser_eco.primary).toBe("#111827");
    expect(DEFAULT_PDF_PREFERENCES).toEqual({
      paletteId: "cobalt_vermillion",
      includePart2: true,
      showWatermark: true,
    });

    // Pondération intelligente des colonnes : colonnes courtes restent compactes, colonnes denses s'élargissent
    const weights = computeColumnWeights(
      ["Type", "Transmission", "Mécanisme biologique détaillé"],
      [
        ["Type 1", "Autosomique dominante", "Déficit quantitatif partiel en facteur Willebrand avec diminution parallèle vWF:Ag et vWF:RCo"],
        ["Type 2A", "Dominante", "Déficit qualitatif par perte des multimères de haut poids moléculaire"],
      ]
    );
    expect(weights).toHaveLength(3);
    expect(weights[0]).toBeLessThan(weights[2]);
    expect(truncateFooterTitle("Un titre académique extrêmement long qui dépasse largement la limite autorisée dans le pied de page", 40)).toMatch(/…$/);

    // Persistance sécurisée (fallback propre hors DOM / localStorage)
    const prefs = loadPdfExportPreferences();
    expect(prefs.paletteId).toBe("cobalt_vermillion");
    expect(() => savePdfExportPreferences({ ...prefs, paletteId: "marine_terracotta" })).not.toThrow();
  });

  it("génère un vrai binaire PDF vectoriel (%PDF-) via @react-pdf/renderer avec polices locales Inter/JetBrainsMono, filigrane dragon vectoriel et 0 window.print()", async () => {
    // Vérifie que les 8 polices locales auto-hébergées existent (zéro dépendance jsDelivr 403)
    for (const fontFile of [
      "Inter-Regular.ttf",
      "Inter-Medium.ttf",
      "Inter-SemiBold.ttf",
      "Inter-Bold.ttf",
      "Inter-Italic.ttf",
      "Inter-BoldItalic.ttf",
      "JetBrainsMono-Medium.ttf",
      "JetBrainsMono-Bold.ttf",
    ]) {
      expect(fs.existsSync(path.join(ROOT, "public/fonts", fontFile))).toBe(true);
    }

    ensureEditorialPdfFonts(path.join(ROOT, "public/fonts"));

    const richMode1Doc: Mode1VerbatimDocument = {
      ...SAMPLE_MODE1_DOC,
      courseTitle: "Pathologies de l'hémostase primaire (PHP)",
      objectives: [
        {
          ...SAMPLE_MODE1_DOC.objectives[0],
          blocks: [
            ...SAMPLE_MODE1_DOC.objectives[0].blocks,
            {
              id: "ctx-pdf-1",
              role: "context_recall",
              title: "Rappel de contexte : Physiologie HP",
              statement: "Temps vasculaire puis **temps plaquettaire** (`3–5 min`).",
              children: ["vWF : pont entre sous-endothélium et GPIb"],
              sourceRefs: [3],
              anchorKeywords: ["vWF"],
              examRelevance: "core",
            },
            {
              id: "trap-pdf-1",
              role: "pitfall_or_exception",
              title: "Piège : Faux négatif du TCA",
              statement: "Un TCA normal n'élimine pas une maladie de Von Willebrand.",
              children: ["Type 1 modéré : FVIII normal → TCA normal", "Facteur XIII : bilan standard normal"],
              sourceRefs: [19],
              anchorKeywords: ["TCA"],
              examRelevance: "trap",
            },
          ],
        },
      ],
      beyondSlidesInsights: [
        {
          id: "ins-pdf-1",
          category: "hidden_trap",
          title: "TCA normal possible dans le vWF type 1",
          relatedObjectiveNumbers: [1, 4],
          whyItMatters:
            "Le vWF protège le Facteur VIII ; dans une forme modérée, le FVIII reste > 40 % donc le TCA ne s'allonge pas.",
          practicalTakeaway: "Prescrire TS/PFA-100 + vWF:Ag + vWF:RCo.",
          sourceRefs: [19, 22],
        },
        {
          id: "ins-pdf-2",
          category: "missing_bridge",
          title: "Lien entre thrombopathie et signes cutanéo-muqueux",
          relatedObjectiveNumbers: [2],
          whyItMatters: "Une numération plaquettaire normale n'exclut jamais un trouble fonctionnel plaquettaire.",
          sourceRefs: [28],
        },
      ],
    };

    const { pdf } = await import("@react-pdf/renderer");
    const renderPdfBytes = async (
      opts: Partial<React.ComponentProps<typeof RemEditorialPdfDocument>> = {}
    ) => {
      const el = React.createElement(RemEditorialPdfDocument, {
        doc: richMode1Doc,
        paletteId: "cobalt_vermillion",
        includePart2: true,
        showWatermark: true,
        logoDataUrl: null,
        ...opts,
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const stream = await pdf(el as any).toBuffer();
      if (stream instanceof Uint8Array) return Buffer.from(stream);
      const chunks: Buffer[] = [];
      for await (const chunk of stream as AsyncIterable<Uint8Array>) {
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    };

    const fullBytes = await renderPdfBytes();
    expect(fullBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(fullBytes.byteLength).toBeGreaterThan(10_000);

    // Export Partie 1 seule + palette Marine & Terracotta sans filigrane : valide et plus léger
    const part1Bytes = await renderPdfBytes({
      paletteId: "marine_terracotta",
      includePart2: false,
      showWatermark: false,
    });
    expect(part1Bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(part1Bytes.byteLength).toBeGreaterThan(8_000);

    // Export Laser Éco valide
    const laserBytes = await renderPdfBytes({ paletteId: "laser_eco" });
    expect(laserBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    // Vérification statique : zéro window.print(), zéro jsDelivr 403, zéro AI slop dans le moteur PDF & la modale
    const exportSrc = fs.readFileSync(
      path.join(ROOT, "src/utils/remEditorialPdfExport.ts"),
      "utf8"
    );
    expect(exportSrc).not.toContain("window.print");
    expect(exportSrc).not.toContain("fallbackBrowserPrint");
    expect(exportSrc).not.toContain("/functions/v1/generate-pdf");
    expect(exportSrc).toContain("@react-pdf/renderer");
    expect(exportSrc).toContain("dawjang-mark.png");

    const pdfDocSrc = fs.readFileSync(
      path.join(ROOT, "src/components/pdf/RemEditorialPdfDocument.tsx"),
      "utf8"
    );
    expect(pdfDocSrc).not.toContain("cdn.jsdelivr.net");
    expect(pdfDocSrc).toContain("Inter-Regular.ttf");
    expect(pdfDocSrc).toContain("JetBrainsMono-Medium.ttf");
    expect(pdfDocSrc).toContain("parseRichInlineSegments");
    expect(pdfDocSrc).toContain("relatedObjectiveNumbers");
    expect(pdfDocSrc).toContain("DawJangVectorMark");

    const modalSrc = fs.readFileSync(
      path.join(ROOT, "src/components/pdf/RemPdfOptionsModal.tsx"),
      "utf8"
    );
    expect(modalSrc).not.toContain("shadow-2xs");
    expect(modalSrc).not.toContain("border-l-[3px]");
    expect(modalSrc).not.toContain("transition-all");
    expect(modalSrc).not.toContain("DWJ-2026");
    expect(modalSrc).not.toContain("300 DPI");
    expect(typeof RemPdfOptionsModal).toBe("function");
  }, 45000);

  it("rend l'Outliner pliable et les contrôles d'édition structurels en Mode 1 dans RemDocumentRenderer", () => {
    const html = renderToStaticMarkup(
      React.createElement(RemDocumentRenderer, {
        document: SAMPLE_MODE1_DOC,
        isInlineEditing: true,
        onChangeDocument: () => {},
      })
    );
    expect(html).toContain("Replier l&#x27;objectif");
    expect(html).toContain("Supprimer le bloc");
    expect(html).toContain("Ajouter une puce");
    expect(html).toContain("Ajouter un bloc dans l&#x27;objectif 1");
    expect(html).toContain("Supprimer cette nuance");
    expect(html).not.toContain("border-l-[3px]");
  });

  it("neutralise Mode 1 (sans slice(0,2) aveugle, sans biais médical, plafond nuances adaptatif) et préserve Mode 2", () => {
    const compilerSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/summary-compiler/index.ts"),
      "utf8"
    );
    // Branche Mode 1 v3.1 (2 parties : Objectifs zéro-amputation + Au-delà des diapositives)
    expect(compilerSrc).toContain("function cleanMode1ObjectiveGroups(");
    expect(compilerSrc).toContain("DENSITY_GUIDANCE");
    expect(compilerSrc).toContain("GEMINI_MODE1_BATCH_SCHEMA_V31");
    expect(compilerSrc).toContain("GEMINI_MODE1_PART2_SCHEMA");
    expect(compilerSrc).toContain("buildCompactPart1Digest");
    expect(compilerSrc).toContain("beyondSlidesInsights");
    expect(compilerSrc).toContain("skipped_upstream_error");
    expect(compilerSrc).not.toContain("b.children.slice(0, 2)");
    // Tous les 4 profils de densité sont définis sans amputation artificielle
    for (const profile of [
      "concise_list",
      "exhaustive_criteria",
      "diagram_mechanism",
      "comparative_matrix",
    ]) {
      expect(compilerSrc).toContain(profile);
    }

    // Isolation stricte de la branche Mode 2
    expect(compilerSrc).toContain("GEMINI_MODE2_FORENSICS_SCHEMA");
    expect(compilerSrc).toContain("GEMINI_MODE2_ARSENAL_SCHEMA");
    expect(compilerSrc).toContain("outsideObjectiveBlocks");
    expect(compilerSrc).toContain("operationalPlaybook");

    // Connecteur rawHtml sécurisé dans generate-pdf/index.ts
    const pdfFnSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-pdf/index.ts"),
      "utf8"
    );
    expect(pdfFnSrc).toContain("sanitizeEditorialHtmlForPdf");
    expect(pdfFnSrc).toContain("preferCSSPageSize");
    expect(pdfFnSrc).toContain("buildDawjangTemplate");
    // Review #1 & #8 : allowlist stricte anti-SSRF/XSS, timeout AbortController et format allowlist
    expect(pdfFnSrc).toContain("ALLOWED_PDF_TAGS");
    expect(pdfFnSrc).toContain("ALLOWED_PDF_FORMATS");
    expect(pdfFnSrc).toContain("AbortController");
  });

  it("verrouille les correctifs Review #4, #5, #6, #9 dans EditorView, RemDocumentRenderer et summaryRichText + branchement Options & Palette PDF Mode 1", () => {
    const editorSrc = fs.readFileSync(
      path.join(ROOT, "src/components/synthesis/EditorView.tsx"),
      "utf8"
    );
    // Review #4 & #5 : titleRef pour éviter la closure périmée, pas de remount complet sur highlight lecture
    expect(editorSrc).toContain("titleRef");
    const applyBlock = editorSrc.slice(
      editorSrc.indexOf("const applyFormattingOnSelection"),
      editorSrc.indexOf("const handleDirectHighlight")
    );
    expect(applyBlock).not.toContain("setRemRenderKey");
    // Branchement Mode 1 (RemPdfOptionsModal) vs Mode 2 (Studio PDF avancé intact)
    expect(editorSrc).toContain("RemPdfOptionsModal");
    expect(editorSrc).toContain("Options & Palette PDF");
    expect(editorSrc).toContain("Studio PDF avancé");

    const rendererSrc = fs.readFileSync(
      path.join(ROOT, "src/components/synthesis/RemDocumentRenderer.tsx"),
      "utf8"
    );
    // Review #9 : clé de pliage scopée par objectif (pas de collision inter-objectifs)
    expect(rendererSrc).toContain("${obj.objectiveNumber}:${block.id}");
    expect(rendererSrc).toContain("`out:${block.id}`");

    const richTextSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/summaryRichText.tsx"),
      "utf8"
    );
    // Review #6 : flush à l'unmount si édition en attente & blocage Enter sur champs mono-ligne
    expect(richTextSrc).toContain("flushCommitRef.current()");
    expect(richTextSrc).toContain('e.key === "Enter"');
  });

  it("verrouille Mode 1 v3.1 : anti-amputation (EMPTY_INTRO_SHELL), interdiction active_recall en Mode 1 (toléré en Mode 2), et validation beyondSlidesInsights", () => {
    const schemaSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/summary-core/schema.ts"),
      "utf8"
    );
    expect(schemaSrc).toContain('"context_recall"');
    expect(schemaSrc).toContain("ObjectiveDensityProfileSchema");
    expect(schemaSrc).toContain("BeyondSlidesInsightSchema");
    expect(schemaSrc).toContain("Mode1Part2Schema");
    expect(schemaSrc).toContain("GEMINI_MODE1_REM_ROLE_ENUM");
    expect(schemaSrc).toContain("GEMINI_MODE1_BATCH_SCHEMA_V31");
    expect(schemaSrc).toContain("GEMINI_MODE1_PART2_SCHEMA");

    // 1. Quality Gate : détecte un bloc coquille vide sans liste ni tableau
    const amputatedBatch = [
      {
        objectiveNumber: 2,
        verbatimTitle: "Décrire les caractéristiques des hémorragies dans les PHP",
        mappedRefs: [14, 17],
        blocks: [
          {
            id: "gravite-vide",
            role: "criteria_or_taxonomy" as const,
            title: "Signes initiaux de gravité",
            statement:
              "Certains signes doivent faire apprécier rapidement la gravité du saignement.",
            children: [],
            sourceRefs: [17],
            anchorKeywords: ["gravité", "saignement"],
            examRelevance: "high_yield" as const,
          },
        ],
      },
    ];
    const amputatedViolations = validateObjectiveBatchUniversal(
      amputatedBatch,
      39,
      undefined,
      { forbidExamJargon: true }
    );
    expect(
      amputatedViolations.some((v) => v.code === "MODE1_EMPTY_INTRO_SHELL")
    ).toBe(true);

    // Une fois la liste réelle restaurée, le bloc passe sans violation
    const restoredBatch = [
      {
        ...amputatedBatch[0],
        blocks: [
          {
            ...amputatedBatch[0].blocks[0],
            children: [
              "Céphalées intenses et troubles de conscience",
              "Hémorragies rétiniennes au fond d'œil",
              "Bulles hémorragiques buccales",
              "Syndrome méningé",
            ],
          },
        ],
      },
    ];
    expect(
      validateObjectiveBatchUniversal(restoredBatch, 39, undefined, {
        forbidExamJargon: true,
      })
    ).toEqual([]);

    // 2. active_recall interdit en Mode 1 mais toujours toléré hors Mode 1
    const recallInMode1 = validateCompiledSummaryV3(SAMPLE_MODE1_DOC, 0);
    expect(
      recallInMode1.some((v) => v.code === "MODE1_FORBIDDEN_ACTIVE_RECALL")
    ).toBe(true);

    const recallInMode2Batch = validateObjectiveBatchUniversal(
      SAMPLE_MODE1_DOC.objectives,
      39,
      undefined,
      { forbidExamJargon: false }
    );
    expect(
      recallInMode2Batch.some((v) => v.code === "MODE1_FORBIDDEN_ACTIVE_RECALL")
    ).toBe(false);

    // 3. gemini-client supporte thinkingBudget sans jamais envoyer effort:"none" sur Claude 5.x
    const geminiSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/summary-core/gemini-client.ts"),
      "utf8"
    );
    expect(geminiSrc).toContain("thinkingBudget?: number");
    expect(geminiSrc).toContain("thinkingConfig");
    expect(geminiSrc).not.toContain('effort: "none"');
  });

  it("gère context_recall et beyondSlidesInsights (Partie 2) dans les helpers, le rendu pliable, la projection Markdown et le PDF anti-date navigateur", () => {
    const sampleInsight: BeyondSlidesInsight = {
      id: "ins-1",
      category: "hidden_trap",
      title: "Le TCA normal n'élimine pas une maladie de Von Willebrand",
      relatedObjectiveNumbers: [4],
      whyItMatters:
        "Le vWF transporte et protège le Facteur VIII ; dans un type 1 modéré, le FVIII peut rester normal donc le TCA reste normal.",
      practicalTakeaway:
        "Toujours associer TS/PFA-100 + dosage vWF:Ag et vWF:RCo devant un saignement cutanéo-muqueux.",
      sourceRefs: [19, 22],
    };

    const docV31: Mode1VerbatimDocument = {
      ...SAMPLE_MODE1_DOC,
      objectives: [
        {
          ...SAMPLE_MODE1_DOC.objectives[0],
          densityProfile: "exhaustive_criteria",
          blocks: [
            SAMPLE_MODE1_DOC.objectives[0].blocks[0],
            {
              id: "ctx-1",
              role: "context_recall",
              title: "Rappel de contexte : Intérêt clinique",
              statement: "Contexte physiologique préalable à la sémiologie.",
              children: [
                "Hémostase primaire : temps vasculaire puis temps plaquettaire",
                "Durée physiologique : 3 à 5 minutes",
              ],
              sourceRefs: [3],
              anchorKeywords: ["temps plaquettaire"],
              examRelevance: "core",
            },
          ],
        },
      ],
      courseNuances: [],
      beyondSlidesInsights: [sampleInsight],
    };

    expect(
      cleanRemTitlePrefix("Rappel de contexte : Intérêt clinique", "context_recall")
    ).toBe("Intérêt clinique");

    // Validation Quality Gate verte sur le document Mode 1 v3.1 complet
    expect(validateCompiledSummaryV3(docV31, 0)).toEqual([]);

    // Édition immuable + suppression d'un éclairage Partie 2
    const editedViaHelper = updateMode1FieldByPath(
      docV31,
      "insight:ins-1:title",
      () => "TCA normal possible dans le vWF type 1"
    );
    expect(editedViaHelper.beyondSlidesInsights?.[0].title).toBe(
      "TCA normal possible dans le vWF type 1"
    );
    const editedViaRich = updateRemDocumentField(
      docV31,
      "insight:0.practicalTakeaway",
      "Demander vWF:Ag + vWF:RCo systématiquement."
    );
    expect(
      editedViaRich.mode === "objectives_verbatim" &&
        editedViaRich.beyondSlidesInsights?.[0].practicalTakeaway
    ).toBe("Demander vWF:Ag + vWF:RCo systématiquement.");

    const afterDeleteInsight = deleteInsightFromMode1(docV31, "ins-1");
    expect(afterDeleteInsight.beyondSlidesInsights).toEqual([]);

    // Projection Markdown + Sommaire flottant
    const md = compiledDocToMarkdown(docV31);
    expect(md).toContain("Au-delà des diapositives");
    expect(md).toContain("Le TCA normal n'élimine pas");
    expect(md).toContain("Rappel de contexte");

    const headings = getRemDocumentHeadings(docV31);
    expect(headings.some((h) => h.anchorId === "sec-au-dela-des-diapositives")).toBe(
      true
    );

    // Rendu lecture : Partie 2 repliée par défaut, pas de bouton "Mode révision active" en Mode 1, context_recall propre
    const readHtml = renderToStaticMarkup(
      React.createElement(RemDocumentRenderer, {
        document: docV31,
        isInlineEditing: false,
      })
    );
    expect(readHtml).toContain("Rappel de contexte");
    expect(readHtml).toContain("Intérêt clinique");
    expect(readHtml).toContain("Au-delà des diapositives");
    expect(readHtml).toContain('aria-expanded="false"');
    expect(readHtml).not.toContain("Mode révision active");
    expect(readHtml).not.toContain("border-l-[3px]");

    // Rendu édition : Partie 2 auto-dépliée + champs éditables WYSIWYG + suppression ciblée
    const editHtml = renderToStaticMarkup(
      React.createElement(RemDocumentRenderer, {
        document: docV31,
        isInlineEditing: true,
        onChangeDocument: () => {},
      })
    );
    expect(editHtml).toContain('aria-expanded="true"');
    expect(editHtml).toContain('data-summary-block="beyond-slides-card"');
    expect(editHtml).toContain('data-rem-field="insight:0.title"');
    expect(editHtml).toContain('data-rem-field="insight:0.whyItMatters"');
    expect(editHtml).toContain('data-rem-field="insight:0.practicalTakeaway"');
    expect(editHtml).toContain("Supprimer cet éclairage");

    // Floating carpet fixé au viewport (zéro sticky top-[104px] h-0 cassé) + option PDF Partie 1 seule
    const editorSrc = fs.readFileSync(
      path.join(ROOT, "src/components/synthesis/EditorView.tsx"),
      "utf8"
    );
    expect(editorSrc).toContain("fixed top-[74px] md:top-5 right-4 sm:right-6 lg:right-8");
    expect(editorSrc).not.toContain("sticky top-[104px] md:top-[64px] z-30 h-0");
    expect(editorSrc).toContain("data-study-scroll-pane");
    expect(editorSrc).toContain("PDF Objectifs seuls (Partie 1)");
  });

  it("reproduit et verrouille les correctifs Critical #1-#2 et Important #3-#10 de la revue finale", async () => {
    // Critical #1 : optional enum densityProfile dans GEMINI_MODE1_BATCH_SCHEMA_V31 doit être strict-JSON-Schema valide (anyOf ou null dans enum)
    const {
      geminiSchemaToStandardJsonSchema,
      extractNativeGeminiResponseText,
    } = await import("../supabase/functions/_shared/summary-core/gemini-response-utils");

    const stdBatch = geminiSchemaToStandardJsonSchema({
      type: "OBJECT",
      required: ["objectives"],
      properties: {
        objectives: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            required: ["objectiveNumber", "verbatimTitle"],
            properties: {
              objectiveNumber: { type: "INTEGER" },
              verbatimTitle: { type: "STRING" },
              densityProfile: {
                type: "STRING",
                enum: [
                  "concise_list",
                  "exhaustive_criteria",
                  "diagram_mechanism",
                  "comparative_matrix",
                ],
              },
            },
          },
        },
      },
    });
    const objItemProps = (
      (stdBatch.properties as Record<string, Record<string, unknown>>)
        .objectives.items as Record<string, Record<string, unknown>>
    ).properties;
    const densitySchema = objItemProps.densityProfile as Record<string, unknown>;
    const hasValidNullableEnum =
      Array.isArray(densitySchema.anyOf) ||
      (Array.isArray(densitySchema.enum) && densitySchema.enum.includes(null));
    expect(hasValidNullableEnum).toBe(true);

    // Important #9 : Mode 2 utilise GEMINI_MODE2_REM_ROLE_ENUM qui exclut context_recall
    const schemaSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/summary-core/schema.ts"),
      "utf8"
    );
    expect(schemaSrc).toContain("export const GEMINI_MODE2_REM_ROLE_ENUM");
    const mode2EnumSlice = schemaSrc.slice(
      schemaSrc.indexOf("export const GEMINI_MODE2_REM_ROLE_ENUM"),
      schemaSrc.indexOf("] as const;", schemaSrc.indexOf("export const GEMINI_MODE2_REM_ROLE_ENUM"))
    );
    expect(mode2EnumSlice).not.toContain("context_recall");
    expect(schemaSrc).toContain("enum: GEMINI_MODE2_REM_ROLE_ENUM");

    // Critical #2 : extractNativeGeminiResponseText ignore { thought: true } et détecte MAX_TOKENS
    const extracted = extractNativeGeminiResponseText({
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              { thought: true, text: "Internal reasoning not JSON..." },
              { text: '{"ok": true}' },
            ],
          },
        },
      ],
    });
    expect(extracted).toEqual({ text: '{"ok": true}', truncated: false });
    const truncatedRes = extractNativeGeminiResponseText({
      candidates: [
        {
          finishReason: "MAX_TOKENS",
          content: { parts: [{ text: '{"truncated":' }] },
        },
      ],
    });
    expect(truncatedRes.truncated).toBe(true);

    // Important #5 : argonPdfExport ("Studio PDF avancé") gère context_recall + beyondSlidesInsights
    const argonSrc = fs.readFileSync(
      path.join(ROOT, "src/utils/argonPdfExport.ts"),
      "utf8"
    );
    expect(argonSrc).toContain('block.role === "context_recall"');
    expect(argonSrc).toContain("remDocument.beyondSlidesInsights");

    // Important #6, #7, #8, #9, #10 : fallback truncation, warning part2Status, short-circuit 422, Mode 2 Passe 0 untouched, dedup IDs
    const geminiSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/_shared/summary-core/gemini-client.ts"),
      "utf8"
    );
    expect(geminiSrc).toContain("if (hasNextModel)");

    const compilerSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/summary-compiler/index.ts"),
      "utf8"
    );
    expect(compilerSrc).toContain("part1Violations");
    expect(compilerSrc).toContain('mode === "objectives_verbatim" ? 1024 : undefined');
    expect(compilerSrc).toContain("usedBlockIds");
    expect(compilerSrc).toContain("usedInsightIds");

    const genSrc = fs.readFileSync(
      path.join(ROOT, "src/pages/GenerateSummary.tsx"),
      "utf8"
    );
    expect(genSrc).toContain("skipped_upstream_error");

    // Important #3 : scrollHost résout <main> quand [data-study-scroll-pane] n'est pas scrollable + onScrollDismiss l'écoute
    const editorSrc = fs.readFileSync(
      path.join(ROOT, "src/components/synthesis/EditorView.tsx"),
      "utf8"
    );
    expect(editorSrc).toContain("getScrollableAncestors");

    // Promoted Minor #4 : phrase concise avec énumération inline (':') ne déclenche pas de faux positif EMPTY_INTRO_SHELL
    const conciseInlineEnum = [
      {
        objectiveNumber: 1,
        verbatimTitle: "Classer les formes",
        mappedRefs: [4],
        blocks: [
          {
            id: "inline-enum",
            role: "criteria_or_taxonomy" as const,
            title: "Formes cliniques de l'hémophilie",
            statement:
              "On distingue plusieurs formes selon le taux plasmatique : sévère (< 1 %), modérée (1 à 5 %) et mineure (5 à 40 %).",
            children: [],
            sourceRefs: [4],
            anchorKeywords: ["formes"],
            examRelevance: "core" as const,
          },
        ],
      },
    ];
    expect(
      validateObjectiveBatchUniversal(conciseInlineEnum, 39, undefined, {
        forbidExamJargon: true,
      })
    ).toEqual([]);

    // Backward compatibility : une ancienne fiche Mode 1 (avec active_recall + courseNuances et sans beyondSlidesInsights) reste lisible avec ses réponses visibles
    const legacyHtml = renderToStaticMarkup(
      React.createElement(RemDocumentRenderer, {
        document: SAMPLE_MODE1_DOC,
        isInlineEditing: false,
      })
    );
    expect(legacyHtml).toContain("Endothélium, plaquettes, vWF, fibrinogène.");
    expect(legacyHtml).not.toContain("Mode révision active");
  });

  it("verrouille les correctifs Critical #1 et Important #2-#7 de la revue PDF vectoriel Mode 1", async () => {
    ensureEditorialPdfFonts(path.join(ROOT, "public/fonts"));

    // 1. Persistance localStorage réelle (round-trip valide + résilience JSON corrompu)
    const storageMap = new Map<string, string>();
    const fakeLocalStorage = {
      getItem: (k: string) => (storageMap.has(k) ? storageMap.get(k)! : null),
      setItem: (k: string, v: string) => {
        storageMap.set(k, String(v));
      },
      removeItem: (k: string) => {
        storageMap.delete(k);
      },
    };
    const prevLocalStorage = (globalThis as Record<string, unknown>).localStorage;
    (globalThis as Record<string, unknown>).localStorage = fakeLocalStorage;
    try {
      savePdfExportPreferences({
        paletteId: "marine_terracotta",
        includePart2: false,
        showWatermark: false,
      });
      expect(loadPdfExportPreferences()).toEqual({
        paletteId: "marine_terracotta",
        includePart2: false,
        showWatermark: false,
      });

      // JSON corrompu / palette inconnue → repli propre sur défauts
      fakeLocalStorage.setItem("dawjang_pdf_editorial_prefs_v1", "{not-json");
      expect(loadPdfExportPreferences()).toEqual(DEFAULT_PDF_PREFERENCES);
      fakeLocalStorage.setItem(
        "dawjang_pdf_editorial_prefs_v1",
        JSON.stringify({ paletteId: "unknown_theme", includePart2: false })
      );
      expect(loadPdfExportPreferences()).toEqual({
        paletteId: "cobalt_vermillion",
        includePart2: false,
        showWatermark: true,
      });
    } finally {
      if (prevLocalStorage === undefined) {
        delete (globalThis as Record<string, unknown>).localStorage;
      } else {
        (globalThis as Record<string, unknown>).localStorage = prevLocalStorage;
      }
    }

    // 2. Extraction des flux PDF réels (ExtGState + flux Page 1 & Page 2)
    const multiPageDoc: Mode1VerbatimDocument = {
      ...SAMPLE_MODE1_DOC,
      courseTitle: "Pathologies de l'hémostase primaire",
      objectives: Array.from({ length: 5 }, (_, idx) => ({
        objectiveNumber: idx + 1,
        verbatimTitle: `Objectif ${idx + 1} — Décrire les mécanismes cliniques et biologiques détaillés`,
        cognitiveScope: "describe_structure" as const,
        densityProfile: "exhaustive_criteria" as const,
        mappedRefs: [idx * 4 + 2, idx * 4 + 5],
        blocks: [
          {
            id: `obj-${idx + 1}-b1`,
            role: "criteria_or_taxonomy" as const,
            title: `Critères détaillés ${idx + 1}`,
            statement:
              "Ensemble des manifestations sémiologiques et biologiques indispensables à l'examen.",
            children: [
              "Signe clinique A : hémorragies cutanéo-muqueuses immédiates (purpura, ecchymoses, épistaxis)",
              "Signe clinique B : gingivorragies et ménorragies dès la puberté chez la femme",
              "Signe biologique C : temps de saignement allongé, PFA-100 allongé, numération plaquettaire",
              "Signe de gravité D : bulles hémorragiques buccales, céphalées, hémorragies rétiniennes",
            ],
            sourceRefs: [idx * 4 + 2],
            anchorKeywords: ["purpura"],
            examRelevance: "high_yield" as const,
          },
          {
            id: `obj-${idx + 1}-ctx`,
            role: "context_recall" as const,
            title: "Rappel physiologique",
            statement: "L'hémostase primaire associe temps vasculaire et temps plaquettaire.",
            children: [
              "Adhésion plaquettaire : médiée par GPIb et facteur de Von Willebrand",
              "Agrégation plaquettaire : médiée par GPIIb/IIIa et fibrinogène",
            ],
            sourceRefs: [idx * 4 + 3],
            anchorKeywords: ["GPIb"],
            examRelevance: "core" as const,
          },
        ],
      })),
      courseNuances: [],
      beyondSlidesInsights: [
        {
          id: "ins-stream-1",
          category: "hidden_trap",
          title: "Un TCA normal n'élimine pas une maladie de Von Willebrand",
          relatedObjectiveNumbers: [1, 2],
          whyItMatters:
            "Le facteur VIII peut rester normal dans un déficit modéré de type 1.",
          practicalTakeaway: "Associer PFA-100 + vWF:Ag + vWF:RCo.",
          sourceRefs: [19],
        },
      ],
    };

    const { pdf } = await import("@react-pdf/renderer");
    const renderBytes = async (showWatermark: boolean) => {
      const el = React.createElement(RemEditorialPdfDocument, {
        doc: multiPageDoc,
        paletteId: "cobalt_vermillion",
        includePart2: true,
        showWatermark,
        logoDataUrl: null,
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const stream = await pdf(el as any).toBuffer();
      if (stream instanceof Uint8Array) return Buffer.from(stream);
      const chunks: Buffer[] = [];
      for await (const chunk of stream as AsyncIterable<Uint8Array>) {
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    };

    const inflatePageStreams = (buf: Buffer): string[] => {
      const latin1 = buf.toString("latin1");
      const pageMatches = [...latin1.matchAll(/\/Type\s*\/Page\b(?!s)[\s\S]*?\/Contents\s+(\d+)\s+0\s+R/g)];
      return pageMatches.map((m) => {
        const objId = m[1];
        const objRegex = new RegExp(`(?:^|\\r?\\n)${objId}\\s+0\\s+obj\\b[\\s\\S]*?stream\\r?\\n`, "m");
        const hit = objRegex.exec(latin1);
        if (!hit) return "";
        const streamStart = hit.index + hit[0].length;
        const streamEnd = latin1.indexOf("endstream", streamStart);
        const raw = buf.subarray(streamStart, streamEnd);
        // Retire un éventuel \r\n final avant endstream
        const trimmed =
          raw[raw.length - 1] === 0x0a
            ? raw[raw.length - 2] === 0x0d
              ? raw.subarray(0, raw.length - 2)
              : raw.subarray(0, raw.length - 1)
            : raw;
        return zlib.inflateSync(trimmed).toString("latin1");
      });
    };

    const withWatermarkBuf = await renderBytes(true);
    const withWatermarkText = withWatermarkBuf.toString("latin1");
    // Critical #1 : le filigrane vectoriel <Svg opacity={0.045}> DOIT émettre /ca 0.045 (pas un dragon noir 100 % opaque !)
    expect(withWatermarkText).toMatch(/\/ca\s+0\.045\b/);

    const withoutWatermarkBuf = await renderBytes(false);
    const withoutWatermarkText = withoutWatermarkBuf.toString("latin1");
    expect(withoutWatermarkText).not.toMatch(/\/ca\s+0\.045\b/);

    // Important #2 + Anti-explosion relayoutPage :
    // - Zéro coordonnée explosée hors page A4 (bug lineHeight sur Page lors du relayout dynamique)
    // - Page 1 ne doit PAS tracer la bordure de l'en-tête courant en haut de page
    // - Page 2 DOIT tracer la bordure de l'en-tête courant dans [24..44]pt (et le pied de page signé reste dans la page A4)
    const pageStreams = inflatePageStreams(withWatermarkBuf);
    expect(pageStreams.length).toBeGreaterThanOrEqual(2);
    const page1Stream = pageStreams[0];
    const page2Stream = pageStreams[1];
    const hasExplodedCoords = (streamText: string) =>
      /(?:^|\s)(?:-[2-9]\d{2,}|[2-9]\d{3,})(?:\.\d+)?\s+(?:cm|m|l)\b/.test(
        streamText
      );
    expect(hasExplodedCoords(page1Stream)).toBe(false);
    expect(hasExplodedCoords(page2Stream)).toBe(false);

    // Bloc runningHeaderSlot (1 0 0 1 42 20 cm) : vide sur Page 1 (fermé immédiatement par Q),
    // et trace la bordure basse #E2E8F0 (511.28 × ~14.7pt) sur Page 2+
    const extractRunningHeaderBlock = (streamText: string) => {
      const marker = "1 0 0 1 42 20 cm\n";
      const idx = streamText.indexOf(marker);
      if (idx === -1) return "";
      const rest = streamText.slice(idx + marker.length, idx + marker.length + 600);
      const nextTopSection = rest.indexOf("\n1 0 0 1 42 50 cm");
      return nextTopSection === -1 ? rest : rest.slice(0, nextTopSection);
    };
    const page1HeaderBlock = extractRunningHeaderBlock(page1Stream);
    const page2HeaderBlock = extractRunningHeaderBlock(page2Stream);
    expect(page1HeaderBlock).not.toContain("SCN");
    expect(page1HeaderBlock).not.toMatch(/511\.28\d*\s+1[0-9]\.\d+\s+m\b/);
    expect(page2HeaderBlock).toContain("SCN");
    expect(page2HeaderBlock).toMatch(/511\.28\d*\s+1[0-9]\.\d+\s+m\b/);

    // Pied de page signé présent dans la zone basse A4 (y ∈ [790..826] en top-down) sur chaque page
    const hasFooterInBounds = (streamText: string) =>
      /(?:^|\n)1 0 0 1 42 (?:79\d|80\d|81\d|82[0-6])(?:\.\d+)? cm\b/.test(
        streamText
      );
    expect(hasFooterInBounds(page1Stream)).toBe(true);
    expect(hasFooterInBounds(page2Stream)).toBe(true);

    // Important #6 : context_recall et pitfall_or_exception ne bloquent pas toute la boîte avec wrap={false}
    const pdfDocSrc = fs.readFileSync(
      path.join(ROOT, "src/components/pdf/RemEditorialPdfDocument.tsx"),
      "utf8"
    );
    const contextRecallSlice = pdfDocSrc.slice(
      pdfDocSrc.indexOf('if (block.role === "context_recall")'),
      pdfDocSrc.indexOf('if (block.role === "pitfall_or_exception")')
    );
    const pitfallSlice = pdfDocSrc.slice(
      pdfDocSrc.indexOf('if (block.role === "pitfall_or_exception")'),
      pdfDocSrc.indexOf('if (block.role === "active_recall")')
    );
    expect(contextRecallSlice.slice(0, 260)).not.toContain("wrap={false}");
    expect(pitfallSlice.slice(0, 260)).not.toContain("wrap={false}");
    expect(contextRecallSlice).toContain("minPresenceAhead");
    expect(pitfallSlice).toContain("minPresenceAhead");

    // Important #3 : EditorView flush l'éditeur avant Options & Palette PDF ET avant Word (.docx)
    const editorSrc = fs.readFileSync(
      path.join(ROOT, "src/components/synthesis/EditorView.tsx"),
      "utf8"
    );
    expect(editorSrc).toContain("const flushEditorState =");
    expect(editorSrc).toContain("const handleOpenRemPdfModal =");
    expect(editorSrc).toContain("const handleExportWord =");

    // Important #4 : RemPdfOptionsModal utilise @radix-ui/react-radio-group pour la navigation clavier WAI-ARIA
    const modalSrc = fs.readFileSync(
      path.join(ROOT, "src/components/pdf/RemPdfOptionsModal.tsx"),
      "utf8"
    );
    expect(modalSrc).toContain("@radix-ui/react-radio-group");

    // Important #5 : vite.config.ts met en cache les polices locales /fonts/*.ttf via Workbox CacheFirst
    const viteConfigSrc = fs.readFileSync(path.join(ROOT, "vite.config.ts"), "utf8");
    expect(viteConfigSrc).toContain("url.pathname.startsWith('/fonts/')");
  }, 45000);
});
