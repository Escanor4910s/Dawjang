// tests/summaryAntiSabotage.test.ts
// Verrous CI anti-sabotage pour le compilateur dual universel de synthèses (rem-v3-dual / v3.1).
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  checkLexicalGrounding,
  validateCompiledSummaryV3,
  validateOutsideObjectiveBlocks,
} from "../supabase/functions/_shared/summary-core/quality-gate";
import {
  REM_V3_SCHEMA_META_LINE,
  compiledDocToMarkdown,
  isCompiledSummaryDocument,
  isRemV2UniversalMarkdown,
  type Mode1ObjectivesDocument,
  type Mode2StrategyDocument,
} from "@/lib/summaryCompilerClient";
import {
  RemDocumentRenderer,
  getRemDocumentHeadings,
} from "@/components/synthesis/RemDocumentRenderer";
import { extractAndNormalizeSyntheseMarkdown } from "@/components/synthesis/ObjectivesRenderer";
import {
  extractCausalChain,
  parseRichInlineSegments,
  updateRemDocumentField,
} from "@/lib/summaryRichText";
import { cleanTextForArgonPDF } from "@/utils/argonPdfExport";

const ROOT = path.resolve(__dirname, "..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function makeValidMode1AnatomyDoc(): Mode1ObjectivesDocument {
  return {
    schemaVersion: "rem-v3-dual",
    mode: "objectives_verbatim",
    structureSource: "canonical_course_plan",
    courseTitle: "Anatomie du plexus brachial",
    discipline: "Anatomie",
    archetype: "morphology_anatomy",
    authors: ["Pr A. Diop"],
    sourceUnitLabel: "Section",
    totalSourceUnits: 6,
    objectives: [
      {
        objectiveNumber: 1,
        verbatimTitle: "Décrire l'origine et les troncs du plexus brachial",
        cognitiveScope: "describe_structure",
        mappedRefs: [1, 2],
        blocks: [
          {
            id: "anat-1",
            role: "structure_and_components",
            title: "Origine radiculaire et troncs primaires",
            statement:
              "Le plexus brachial est formé par l'anastomose des rameaux antérieurs des racines nerveuses C5 à T1 répartis en trois troncs primaires.",
            children: [
              "Tronc supérieur (C5–C6), tronc moyen (C7), tronc inférieur (C8–T1).",
            ],
            sourceRefs: [1],
            anchorKeywords: ["plexus brachial", "troncs primaires", "C5"],
            examRelevance: "core",
          },
          {
            id: "anat-context",
            role: "context_recall",
            title: "Repère anatomique",
            statement:
              "Rappel préalable utile à la systématisation des racines du plexus brachial.",
            children: [
              "Rameaux antérieurs de C5 à T1 : zone de passage interscalénique.",
            ],
            sourceRefs: [1],
            anchorKeywords: ["plexus brachial", "C5"],
            examRelevance: "core",
          },
        ],
      },
    ],
    courseNuances: [],
  };
}

function makeValidMode2ClinicalDoc(): Mode2StrategyDocument {
  return {
    schemaVersion: "rem-v3-dual",
    mode: "drive_objective_strategy",
    structureSource: "verbatim_objectives_slide",
    courseTitle: "Hémophilie et autres déficits en facteurs de la coagulation",
    discipline: "Hématologie",
    archetype: "clinical_pathology",
    authors: ["Pr Moussa Seck"],
    sourceUnitLabel: "Page",
    totalSourceUnits: 42,
    examForensics: {
      status: "matched",
      scannedFiles: ["Exam 2020 Hemato & MS.pdf", "Exam 2021 Hemato.pdf"],
      detectedFormats: ["qcm_single", "clinical_case"],
      matchedQuestionsCount: 3,
      inObjectivesCount: 2,
      outsideObjectivesCount: 1,
      questionLedger: [
        {
          examRef: "Exam 2020 Hemato & MS.pdf Q19",
          topicLabel: "Calcul de dose FVIII vs FIX",
          coverageScope: "objective",
          objectiveNumber: 2,
          courseSectionLabel: "Objectif 2 : Décrire les modalités thérapeutiques",
          testedAngle: "Rendement de récupération 1 UI FVIII/kg = +2 % vs FIX = +1 %",
          realDistractor: "Inversion des rendements entre FVIII et FIX",
          sourceRefs: [28, 29],
        },
        {
          examRef: "Exam 2021 Hemato.pdf Q4",
          topicLabel: "Hématomes profonds vs hémorragies cutanéomuqueuses",
          coverageScope: "objective",
          objectiveNumber: 1,
          courseSectionLabel: "Objectif 1 : Décrire les formes cliniques de l'hémophilie",
          testedAngle: "Distinction hémarthroses/hématomes profonds (coagulation) vs purpura (hémostase primaire)",
          realDistractor: "Attribuer des pétéchies à une hémophilie sévère",
          sourceRefs: [12, 13],
        },
        {
          examRef: "Exam 2021 Hemato.pdf Q11",
          topicLabel: "Transmission génétique liée à l'X",
          coverageScope: "outside_objectives",
          courseSectionLabel: "Génétique & Transmission",
          testedAngle: "Transmission récessive liée à l'X et 30 % de mutations de novo",
          realDistractor: "Affirmer qu'un antécédent familial est toujours présent",
          sourceRefs: [5, 6],
        },
      ],
      objectiveHits: [
        {
          objectiveNumber: 1,
          exactMatches: 1,
          citedExams: ["Exam 2021 Hemato.pdf Q4"],
          testedAngles: ["Hémarthroses et hématomes profonds vs purpura cutanéomuqueux"],
          realDistractors: ["Attribuer des pétéchies à une hémophilie sévère"],
          formatNotes: [],
        },
        {
          objectiveNumber: 2,
          exactMatches: 1,
          citedExams: ["Exam 2020 Hemato & MS.pdf Q19"],
          testedAngles: ["Rendement 1 UI FVIII/kg = +2 % vs FIX = +1 %"],
          realDistractors: ["Inversion des rendements FVIII et FIX"],
          formatNotes: [],
        },
      ],
      outsideObjectiveHits: [
        {
          courseSectionLabel: "Génétique & Transmission",
          exactMatches: 1,
          citedExams: ["Exam 2021 Hemato.pdf Q11"],
          testedAngles: ["Transmission récessive liée à l'X et 30 % de mutations de novo"],
          realDistractors: ["Affirmer qu'un antécédent familial est toujours présent"],
          sourceRefs: [5, 6],
          formatNotes: [],
        },
      ],
    },
    objectives: [
      {
        objectiveNumber: 1,
        verbatimTitle: "Décrire les formes cliniques de l'hémophilie",
        mappedRefs: [10, 12, 13],
        yieldStatus: "proven_tested",
        examHitsCount: 1,
        blocks: [
          {
            id: "obj1-clin",
            role: "criteria_or_taxonomy",
            title: "Sévérité biologique et manifestations hémorragiques",
            statement:
              "L'hémophilie sévère (< 1 % de facteur) se manifeste par des hémarthroses et des hématomes profonds spontanés, sans pétéchies ni purpura.",
            children: [
              "Forme sévère : taux < 1 % ; modérée : 1 à 5 % ; mineure : 5 à 40 %.",
            ],
            sourceRefs: [12, 13],
            anchorKeywords: ["hémarthroses", "hématomes", "hémophilie"],
            examRelevance: "high_yield",
            examHits: [
              {
                examRef: "Exam 2021 Hemato.pdf Q4",
                testedAngle: "Hémarthroses vs purpura",
              },
            ],
          },
        ],
      },
      {
        objectiveNumber: 2,
        verbatimTitle: "Décrire les modalités thérapeutiques",
        mappedRefs: [28, 29],
        yieldStatus: "proven_tested",
        examHitsCount: 1,
        blocks: [
          {
            id: "obj2-ttt",
            role: "application_or_protocol",
            title: "Calcul de dose des concentrés de facteurs VIII et IX",
            statement:
              "La posologie repose sur le rendement de récupération : 1 UI/kg de FVIII augmente le taux plasmatique de 2 %, contre 1 % pour 1 UI/kg de FIX.",
            children: [
              "Dose FVIII (UI) = Poids (kg) × taux souhaité (%) ÷ 2.",
              "Dose FIX (UI) = Poids (kg) × taux souhaité (%).",
            ],
            sourceRefs: [28, 29],
            anchorKeywords: ["FVIII", "FIX", "UI/kg"],
            examRelevance: "high_yield",
            examHits: [
              {
                examRef: "Exam 2020 Hemato & MS.pdf Q19",
                testedAngle: "Formule de dose FVIII vs FIX",
              },
            ],
          },
        ],
      },
    ],
    outsideObjectiveBlocks: [
      {
        id: "out-gen-1",
        role: "concept_definition",
        title: "Génétique & Transmission liée à l'X",
        statement:
          "L'hémophilie A et B sont de transmission récessive liée au chromosome X, mais 30 % des cas résultent de mutations sporadiques de novo sans antécédent familial.",
        children: [
          "Les garçons sont atteints et les femmes conductrices habituellement asymptomatiques.",
        ],
        sourceRefs: [5, 6],
        anchorKeywords: ["transmission", "chromosome X", "de novo"],
        examRelevance: "high_yield",
        examHits: [
          {
            examRef: "Exam 2021 Hemato.pdf Q11",
            testedAngle: "30 % de mutations de novo",
          },
        ],
      },
    ],
    confrontationMatrix: {
      title: "Hémophilie A vs Hémophilie B",
      criteriaColumnLabel: "Critère",
      comparedEntities: ["Hémophilie A", "Hémophilie B"],
      rows: [
        { criterion: "Facteur déficitaire", values: ["Facteur VIII", "Facteur IX"] },
        { criterion: "Rendement 1 UI/kg", values: ["+2 %", "+1 %"] },
      ],
      sourceRefs: [4, 28],
    },
    strategicTraps: [
      {
        title: "Inversion des rendements FVIII et FIX",
        falseBelief: "1 UI/kg de FIX augmente le taux plasmatique de 2 %.",
        verifiedTruth:
          "1 UI/kg de FVIII augmente le taux de 2 %, alors que 1 UI/kg de FIX augmente le taux de 1 %.",
        sourceRefs: [28, 29],
        anchorKeywords: ["FVIII", "FIX"],
        origin: "verified_exam_distractor",
        citedExamRef: "Exam 2020 Hemato & MS.pdf Q19",
      },
    ],
    operationalPlaybook: {
      title: "Démarche opérationnelle en examen",
      targetFormat: "QCM & Cas clinique d'hématologie",
      steps: [
        {
          stepNumber: 1,
          action: "Identifier le type de saignement",
          reflexDetail:
            "Devant une hémarthrose ou un hématome profond chez un garçon, évoquer un trouble de la coagulation (hémophilie) et écarter une thrombopénie.",
          sourceRefs: [12, 13],
        },
        {
          stepNumber: 2,
          action: "Analyser le bilan d'hémostase",
          reflexDetail:
            "Un TCA allongé isolé corrigé par le mélange M+T oriente vers un déficit en FVIII, FIX ou FXI ; confirmer par dosage spécifique.",
          sourceRefs: [18, 19],
        },
        {
          stepNumber: 3,
          action: "Appliquer la formule exacte de substitution",
          reflexDetail:
            "Vérifier s'il s'agit de FVIII (diviser par 2) ou de FIX (coefficient 1) avant de sélectionner la dose en UI.",
          sourceRefs: [28, 29],
        },
      ],
    },
  };
}

describe("Anti-Sabotage Static Locks (rem-v3-dual)", () => {
  it("forbids legacy fallback cascades and enforces rem-v3-dual in GenerateSummary.tsx", () => {
    const src = readRepoFile("src/pages/GenerateSummary.tsx");

    const forbiddenTokens = [
      "buildDeterministicObjectiveSection",
      "buildFallbackObjectiveSection",
      "generateExhaustiveObjectivesSummary",
      "executeArgonDualStagePipeline",
      "generateMasterMedicalSummary",
      "executeDualModelMedicalPipeline",
      "verifyObjectivesSlideWithAI",
      "maxChars: 1850",
    ];

    for (const token of forbiddenTokens) {
      expect(
        src,
        `GenerateSummary.tsx MUST NOT reintroduce forbidden legacy symbol: ${token}`
      ).not.toContain(token);
    }

    expect(src).toContain("compileSummaryStrict");
    expect(src).toContain("remDocument: compiled.document");
    expect(src).toContain('schemaVersion: "rem-v3-dual"');
  });

  it("enforces sanitizer bypass and @SYNTHESE_META_SCHEMA strip across reader and PDF export", () => {
    for (const rel of [
      "src/components/synthesis/EditorView.tsx",
      "src/pages/SummaryView.tsx",
      "src/components/synthesis/ObjectivesRenderer.tsx",
    ]) {
      const src = readRepoFile(rel);
      expect(src, `${rel} must bypass legacy sanitizers`).toContain(
        "isRemV2UniversalMarkdown"
      );
    }

    const pdfExportSrc = readRepoFile("src/utils/argonPdfExport.ts");
    expect(pdfExportSrc).toContain('startsWith("@SYNTHESE_META_")');

    const editorSrc = readRepoFile("src/components/synthesis/EditorView.tsx");
    expect(editorSrc).toContain("RemDocumentRenderer");
    expect(editorSrc).toContain("getRemDocumentHeadings");
  });

  it("registers summary-compiler with verify_jwt = true in supabase/config.toml", () => {
    const configToml = readRepoFile("supabase/config.toml");
    expect(configToml).toMatch(
      /\[functions\.summary-compiler\][\s\S]*verify_jwt\s*=\s*true/
    );
  });

  it("keeps RemDocumentRenderer.tsx free of anti-slop tokens and Tailwind v4 regressions", () => {
    const src = readRepoFile("src/components/synthesis/RemDocumentRenderer.tsx");
    const forbidden = [
      "transition-all",
      "shadow-xs",
      "shadow-2xs",
      "font-serif",
      "bg-primary text-white",
      "#881337",
      "#18181B",
    ];
    for (const token of forbidden) {
      expect(src, `RemDocumentRenderer.tsx must not contain ${token}`).not.toContain(
        token
      );
    }
  });
});

describe("Universal Quality Gate V3 (Mode 1 & Mode 2)", () => {
  const anatomySource =
    "Le plexus brachial naît des rameaux antérieurs des racines nerveuses C5 à T1 et donne trois troncs primaires (supérieur, moyen, inférieur).";

  const hemoSource =
    "L'hémophilie A (déficit en FVIII) et B (déficit en FIX) sont de transmission récessive liée au chromosome X avec 30 % de mutations de novo. Les hémarthroses et hématomes profonds caractérisent la forme sévère. La posologie est de 1 UI/kg de FVIII pour +2 % et 1 UI/kg de FIX pour +1 %.";

  it("accepts a clean Mode 1 anatomy document with zero courseNuances and rejects exam jargon in Mode 1", () => {
    const mode1 = makeValidMode1AnatomyDoc();
    expect(checkLexicalGrounding(["plexus brachial", "C5"], anatomySource)).toBe(true);
    expect(validateCompiledSummaryV3(mode1, 0, anatomySource)).toEqual([]);

    const polluted = makeValidMode1AnatomyDoc();
    polluted.objectives[0].blocks[0].statement =
      "Le plexus brachial a une forte probabilité de sortie et est tombé aux annales plusieurs fois.";
    const violations = validateCompiledSummaryV3(polluted, 0, anatomySource);
    expect(violations.some((v) => v.code === "MODE1_EXAM_JARGON_LEAK")).toBe(true);
  });

  it("accepts a complete Mode 2 strategy document with outsideObjectiveBlocks and operationalPlaybook", () => {
    const mode2 = makeValidMode2ClinicalDoc();
    expect(validateCompiledSummaryV3(mode2, 2, hemoSource)).toEqual([]);
  });

  it("rejects fake exam evidence, missing playbook, raw LaTeX, placeholder matrix and out-of-bounds refs in Mode 2", () => {
    const bad = makeValidMode2ClinicalDoc();
    bad.outsideObjectiveBlocks[0].sourceRefs = [999];
    bad.outsideObjectiveBlocks[0].statement =
      "Calcul avec \\frac{1}{2} et \\alpha brut interdit.";
    bad.confrontationMatrix!.comparedEntities = ["Entité 1", "Différentiel 2"];
    bad.operationalPlaybook.steps = bad.operationalPlaybook.steps.slice(0, 2);
    bad.strategicTraps[0].falseBelief =
      "Piège de censure et format groupage sur les QCM.";

    // examFilesProvidedCount = 0 alors que examForensics.status === "matched"
    const violations = validateCompiledSummaryV3(bad, 0, hemoSource);
    const codes = new Set(violations.map((v) => v.code));
    expect(codes.has("MODE2_FAKE_EXAM_EVIDENCE")).toBe(true);
    expect(codes.has("INVALID_SOURCE_REF")).toBe(true);
    expect(codes.has("RAW_LATEX_LEAK")).toBe(true);
    expect(codes.has("MODE2_PLACEHOLDER_MATRIX")).toBe(true);
    expect(codes.has("MODE2_MISSING_PLAYBOOK")).toBe(true);
    expect(codes.has("FORMAT_ONLY_TRAP")).toBe(true);
  });

  it("detects even a single ungrounded off-course outside-objective block within a multi-block batch", () => {
    const mode2 = makeValidMode2ClinicalDoc();
    const grounded1 = mode2.outsideObjectiveBlocks[0];
    const grounded2 = {
      ...grounded1,
      id: "out-gen-2",
      title: "Taux de mutations de novo",
      anchorKeywords: ["mutations", "de novo"],
    };
    const offCourseBlock = {
      id: "out-offcourse-ellipto",
      role: "criteria_or_taxonomy" as const,
      title: "Diagnostic différentiel : Elliptocytose héréditaire vs Hémophilie",
      statement:
        "L'elliptocytose héréditaire est une membranopathie érythrocytaire liée à un déficit en spectrine.",
      children: ["Anémie hémolytique corpusculaire à transmission autosomique dominante."],
      sourceRefs: [1],
      anchorKeywords: ["elliptocytose", "spectrine", "membranopathie"],
      examRelevance: "high_yield" as const,
      examHits: [{ examRef: "Exam 2020 Q7", testedAngle: "Membranopathie" }],
    };

    const batchViolations = validateOutsideObjectiveBlocks(
      [grounded1, grounded2, offCourseBlock],
      mode2.totalSourceUnits,
      hemoSource
    );
    expect(batchViolations).toHaveLength(1);
    expect(batchViolations[0].code).toBe("UNGROUNDED_CONTENT");
    expect(batchViolations[0].detail).toContain("Elliptocytose héréditaire");

    mode2.outsideObjectiveBlocks = [grounded1, grounded2, offCourseBlock];
    const finalViolations = validateCompiledSummaryV3(mode2, 2, hemoSource);
    expect(
      finalViolations.some(
        (v) =>
          v.code === "UNGROUNDED_CONTENT" &&
          v.detail.includes("Elliptocytose héréditaire")
      )
    ).toBe(true);
  });
});

describe("Backwards Compatibility, Markdown Projection & Native RemDocumentRenderer V3", () => {
  it("safely rejects legacy rem-v2-universal JSON in isCompiledSummaryDocument while bypassing sanitizers on v2 and v3 Markdown", () => {
    const legacyV2Json = {
      schemaVersion: "rem-v2-universal",
      courseTitle: "SAPL",
      discipline: "Hématologie",
      objectives: [{ objectiveNumber: 1, verbatimTitle: "Définir", mappedRefs: [1], blocks: [] }],
      examTraps: [],
      examAudit: { status: "no_exams_provided" },
    };

    expect(isCompiledSummaryDocument(legacyV2Json)).toBe(false);
    expect(isRemV2UniversalMarkdown("@SYNTHESE_META_SCHEMA: rem-v2-universal\n## Obj 1")).toBe(
      true
    );
    expect(isRemV2UniversalMarkdown(`${REM_V3_SCHEMA_META_LINE}\n## Obj 1`)).toBe(
      true
    );
  });

  it("projects Mode 2 Markdown with outside-objectives section and PARTIE IV Playbook and renders natively", () => {
    const doc = makeValidMode2ClinicalDoc();
    expect(isCompiledSummaryDocument(doc)).toBe(true);

    const md = compiledDocToMarkdown(doc);
    expect(md.startsWith(REM_V3_SCHEMA_META_LINE)).toBe(true);
    expect(md).toContain("# PARTIE I — AUDIT RÉEL DES ANNALES (ENSEMBLE DU COURS)");
    expect(md).toContain("2 dans les objectifs · 1 hors-objectifs");
    expect(md).toContain("**Hors-objectifs — Génétique & Transmission**");
    expect(md).toContain("## Points hors-objectifs tombés aux annales");
    expect(md).toContain("# PARTIE IV — DÉMARCHE OPÉRATIONNELLE EN EXAMEN");

    const extracted = extractAndNormalizeSyntheseMarkdown(md);
    expect(extracted.cleanedMarkdown).not.toContain("@SYNTHESE_META_SCHEMA");

    const headings = getRemDocumentHeadings(doc);
    expect(headings.some((h) => h.anchorId === "sec-audit-reel-des-annales")).toBe(true);
    expect(headings.some((h) => h.anchorId === "sec-points-hors-objectifs")).toBe(true);
    expect(headings.some((h) => h.anchorId === "sec-matrice-de-confrontation")).toBe(true);
    expect(headings.some((h) => h.anchorId === "sec-demarche-operationnelle")).toBe(true);

    const html = renderToStaticMarkup(
      React.createElement(RemDocumentRenderer, { document: doc })
    );
    expect(html).toContain('data-rem-document-renderer="true"');
    expect(html).toContain('id="sec-points-hors-objectifs"');
    expect(html).toContain('id="sec-demarche-operationnelle"');
    expect(html).toContain("Hors-objectifs");
    expect(html).toContain("PARTIE IV — Démarche opérationnelle en examen");
    expect(html).not.toContain("@SYNTHESE_META_");
  });

  it("parses inline bold, italic, code and 4-color highlights cleanly without leaking raw Markdown markers", () => {
    const raw =
      "Seuil ==[amber]**FVIII < 1 %**== et ==[emerald]hémarthrose== ou *purpura* avec `INR 2-3` et ==[rose]contre-indiqué== plus ==[sky]protocole==.";
    const segments = parseRichInlineSegments(raw);

    const amberBold = segments.find(
      (s) => s.highlight === "amber" && s.bold && s.text.includes("FVIII < 1 %")
    );
    const emerald = segments.find(
      (s) => s.highlight === "emerald" && s.text === "hémarthrose"
    );
    const italic = segments.find((s) => s.italic && s.text === "purpura");
    const code = segments.find((s) => s.code && s.text === "INR 2-3");
    const rose = segments.find(
      (s) => s.highlight === "rose" && s.text === "contre-indiqué"
    );
    const sky = segments.find((s) => s.highlight === "sky" && s.text === "protocole");

    expect(amberBold).toBeTruthy();
    expect(emerald).toBeTruthy();
    expect(italic).toBeTruthy();
    expect(code).toBeTruthy();
    expect(rose).toBeTruthy();
    expect(sky).toBeTruthy();

    const joined = segments.map((s) => s.text).join("");
    expect(joined).not.toContain("**");
    expect(joined).not.toContain("==");
  });

  it("immutably updates remDocument fields on inline editing while preserving examHits and structure", () => {
    const original = makeValidMode2ClinicalDoc();
    const updated1 = updateRemDocumentField(
      original,
      "obj:0.block:0.statement",
      "L'**hémophilie sévère** ==[amber](< 1 %)== donne des hémarthroses."
    );
    const updated2 = updateRemDocumentField(
      updated1,
      "trap:0.verifiedTruth",
      "1 UI/kg FVIII = ==[emerald]+2 %== vs FIX = +1 %."
    );
    const updated3 = updateRemDocumentField(
      updated2,
      "step:0.reflexDetail",
      "Identifier ==[sky]hémarthrose profonde== immédiatement."
    );

    expect(updated3.mode).toBe("drive_objective_strategy");
    if (updated3.mode !== "drive_objective_strategy") return;
    expect(updated3.objectives[0].blocks[0].statement).toContain("**hémophilie sévère**");
    expect(updated3.objectives[0].blocks[0].examHits).toHaveLength(1);
    expect(updated3.strategicTraps[0].verifiedTruth).toContain("==[emerald]+2 %==");
    expect(updated3.operationalPlaybook.steps[0].reflexDetail).toContain("==[sky]");
    // Immutabilité vérifiée
    expect(original.objectives[0].blocks[0].statement).not.toContain("==[amber]");
  });

  it("extracts causal chains for vector diagrams and renders Mode 2 editorial schematics & rich formatting", () => {
    const chain = extractCausalChain(
      "Fixation anti-β2GPI → Activation endothéliale → NETosis et complément → Thrombose microvasculaire",
      [],
      "process_or_mechanism"
    );
    expect(chain).toEqual([
      "Fixation anti-β2GPI",
      "Activation endothéliale",
      "NETosis et complément",
      "Thrombose microvasculaire",
    ]);

    const doc = makeValidMode2ClinicalDoc();
    doc.objectives[0].blocks[0].statement =
      "**Hémarthrose spontanée** ==[amber](< 1 %)== : Déficit FVIII → Défaut ténase → Défaut thrombine → Saignement profond.";
    const html = renderToStaticMarkup(
      React.createElement(RemDocumentRenderer, { document: doc })
    );

    // Rich inline formatting without raw Markdown markers
    expect(html).toContain("<strong");
    expect(html).toContain('data-hl-color="amber"');
    expect(html).not.toContain("**Hémarthrose");
    expect(html).not.toContain("==[amber]");

    // Editorial SVG diagrams (Exam Incidence, Causal Flow, Playbook Rail)
    expect(html).toContain("<svg");
    expect(html).toContain("Piège à écarter");
    expect(html).toContain("Vérité du cours");
    // Zero one-sided rounded left stripe AI-slop
    expect(html).not.toContain("border-l-[3px]");

    // Verify PDF export code wires native remDocument rendering + vector diagrams
    const pdfSrc = readRepoFile("src/utils/argonPdfExport.ts");
    expect(pdfSrc).toContain("remDocument?: CompiledSummaryDocument");
    expect(pdfSrc).toContain("drawCausalFlowVectorDiagram");
    expect(pdfSrc).toContain("drawExamIncidenceBarChart");
    expect(pdfSrc).toContain("drawOperationalPlaybookVector");
    expect(pdfSrc).toContain("drawConfrontationTrapCard");
    expect(cleanTextForArgonPDF("==[amber]**FVIII < 1 %**== → hémarthrose")).toBe(
      "FVIII < 1 % -> hémarthrose"
    );
  });
});
