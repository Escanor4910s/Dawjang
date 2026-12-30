// src/lib/smart-flashcards/sampleChapterDeck.ts
// Chapitre exemple éphémère (parcours 0 -> 1 sans écran mort).
// STRICTEMENT déclenché au clic explicite de l'utilisateur sur « Essayer sur un chapitre exemple ».
// Ne doit JAMAIS être importé par smartAiGenerator.ts ni utilisé comme fallback d'erreur IA.

import type { SmartDeck } from "./types";

const SAMPLE_CHAPTER_CONTENT = `--- PAGE 1 ---
I. Anticoagulants oraux : mécanismes et surveillance

Les antivitamines K (AVK, ex. warfarine, acénocoumarol) inhibent la vitamine K époxyde réductase (VKORC1), bloquant la synthèse hépatique des facteurs vitamine K-dépendants : II, VII, IX et X (ainsi que les protéines C et S). Leur surveillance repose sur l'INR (cible habituelle 2 à 3 dans la fibrillation atriale non valvulaire).

Les anticoagulants oraux directs (AOD) inhibent directement soit la thrombine (facteur IIa : dabigatran), soit le facteur Xa (rivaroxaban, apixaban, édoxaban). Ils ne nécessitent pas de surveillance biologique routinière de l'INR, mais imposent une évaluation régulière de la fonction rénale (clairance de la créatinine).

--- PAGE 2 ---
II. Pièges cliniques et antagonisation en urgence

En cas de surdosage asymptomatique sous AVK avec INR entre 6 et 10, on suspend l'AVK et on administre 1 à 2 mg de vitamine K par voie orale. En cas d'hémorragie grave sous AVK, l'antagonisation immédiate associe concentré de complexe prothrombinique (CCP / PPSB) et 10 mg de vitamine K, sans attendre le résultat de l'INR.

Le dabigatran dispose d'un antidote spécifique : l'idarucizumab (fragment d'anticorps monoclonal). Les AOD sont contre-indiqués chez les patients porteurs d'une prothèse valvulaire mécanique (indication formelle aux AVK).`;

export function createEphemeralSampleChapterDeck(): SmartDeck {
  const now = Date.now();
  const deckId = "ephemeral-sample-anticoagulants";
  const sectionId = "sample-chap-1";

  return {
    id: deckId,
    lessonKey: "sample::ephemeral-anticoagulants",
    title: "Exemple — Anticoagulants oraux",
    subjectTag: "PHARMACOLOGIE",
    sourceType: "text",
    sourceCourseId: null,
    sourceSummaryId: null,
    isEphemeralDemo: true,
    sections: [
      {
        id: sectionId,
        index: 0,
        title: "I. Anticoagulants oraux : mécanismes & urgences",
        subSections: [
          { id: "sample-sub-1", title: "1. AVK vs AOD", wordCount: 98, pageStart: 1 },
          { id: "sample-sub-2", title: "2. Antagonisation en urgence", wordCount: 92, pageStart: 2 },
        ],
        content: SAMPLE_CHAPTER_CONTENT,
        wordCount: SAMPLE_CHAPTER_CONTENT.split(/\s+/).length,
        pageStart: 1,
        pageEnd: 2,
        status: "generated",
        generatedCount: 4,
      },
    ],
    excludedPrompts: [],
    sourceFileMeta: null,
    sessionsCompleted: 0,
    averageMastery: 0,
    lastStudiedAt: null,
    createdAt: now,
    updatedAt: now,
    progress: {},
    cards: [
      {
        id: "sample-card-1",
        deckId,
        sectionId,
        sourceUnitIds: ["sample-chap-1::u1"],
        position: 0,
        subjectTag: "PHARMACOLOGIE",
        courseSection: "I. Anticoagulants oraux : mécanismes & urgences",
        objectiveTitle: "Maîtriser l'antagonisation d'une hémorragie grave sous AVK",
        customTags: ["Exemple"],
        difficulty: 2,
        prompt:
          "Devant une hémorragie grave sous AVK, quelle conduite immédiate est exacte ?",
        answer:
          "Administrer immédiatement un concentré de complexe prothrombinique (CCP) associé à 10 mg de vitamine K, sans attendre le résultat de l'INR.",
        shortWhyWrong:
          "En hémorragie grave sous AVK, le CCP + 10 mg de vitamine K s'administrent immédiatement sans attendre l'INR.",
        hint: "Pensez à l'association rapide qui corrige immédiatement les facteurs II, VII, IX et X.",
        keywords: ["CCP", "vitamine K", "10 mg", "INR"],
        variants: {
          level1Prompt:
            "Devant une hémorragie grave sous AVK, quelle conduite immédiate est exacte ?",
          level2Prompt:
            "Comment antagoniser en urgence une hémorragie grave sous AVK ?",
          level3Prompt:
            "Quel piège éviter avant de débuter l'antagonisation d'une hémorragie grave sous AVK ?",
        },
        mcq: {
          mode: "exact",
          question:
            "Parmi ces propositions sur l'hémorragie grave sous AVK, cochez la ou les proposition(s) exacte(s) :",
          options: [
            {
              id: "A",
              text: "Associer CCP (PPSB) et 10 mg de vitamine K immédiatement",
              isStatementTrue: true,
            },
            {
              id: "B",
              text: "Attendre systématiquement le dosage de l'INR avant d'injecter le CCP",
              isStatementTrue: false,
            },
            {
              id: "C",
              text: "Utiliser l'idarucizumab comme antidote de première intention",
              isStatementTrue: false,
            },
            {
              id: "D",
              text: "La cible habituelle d'INR hors urgence dans la FA non valvulaire est 2 à 3",
              isStatementTrue: true,
            },
          ],
          targetIds: ["A", "D"],
        },
        trueFalse: {
          statement:
            "En cas d'hémorragie grave sous AVK, il faut attendre le résultat de l'INR avant d'administrer le CCP.",
          isTrue: false,
        },
        cloze: {
          sentenceBefore: "En hémorragie grave sous AVK, l'antagonisation associe le",
          missingTerm: "CCP",
          acceptedAliases: ["PPSB", "concentré de complexe prothrombinique"],
          sentenceMiddle: "et 10 mg de vitamine K, sans attendre l'INR.",
          secondMissingTerm: null,
          secondAcceptedAliases: [],
          sentenceAfter: "",
          distractors: ["idarucizumab", "protamine", "aspirine"],
        },
        categorize: null,
        matching: null,
        openCriteria: [
          { id: "c1", label: "Citer CCP / PPSB + 10 mg vitamine K", keywords: ["CCP", "PPSB", "vitamine K"] },
          { id: "c2", label: "Préciser sans attendre l'INR", keywords: ["INR", "immédiat"] },
        ],
        deepDive: {
          expectedSummary:
            "Hémorragie grave sous AVK : CCP + 10 mg de vitamine K immédiatement, sans attendre l'INR.",
          coreExplanation:
            "Le **CCP (PPSB)** apporte immédiatement les facteurs **II, VII, IX et X**, tandis que la **vitamine K (10 mg)** assure le relais de synthèse hépatique durable.",
          distinctionOrCounterExample:
            "Surdosage asymptomatique (INR 6–10) : arrêt AVK + 1 à 2 mg de vitamine K per os (sans CCP).",
          commonPitfall:
            "Attendre le résultat biologique de l'INR retarde dangereusement l'hémostase.",
          causalChainProTip: "Hémorragie grave AVK → CCP + Vit K 10 mg immédiats → correction rapide.",
          shortWhyWrong:
            "En hémorragie grave sous AVK, le CCP + 10 mg de vitamine K s'administrent immédiatement sans attendre l'INR.",
        },
        sourceRef: {
          page: 2,
          quote:
            "concentré de complexe prothrombinique (CCP / PPSB) et 10 mg de vitamine K, sans attendre",
        },
        availableModalities: ["multiple_choice", "word_bank", "fill_blank", "true_false", "open_question", "read_understand"],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "sample-card-2",
        deckId,
        sectionId,
        sourceUnitIds: ["sample-chap-1::u1"],
        position: 1,
        subjectTag: "PHARMACOLOGIE",
        courseSection: "I. Anticoagulants oraux : mécanismes & urgences",
        objectiveTitle: "Identifier les cibles enzymatiques des anticoagulants oraux",
        customTags: ["Exemple"],
        difficulty: 1,
        prompt: "Quelle enzyme hépatique est inhibée par les antivitamines K (AVK) ?",
        answer: "La vitamine K époxyde réductase (VKORC1).",
        shortWhyWrong:
          "Les AVK bloquent VKORC1 en amont ; ce sont les AOD qui inhibent directement IIa ou Xa.",
        hint: "Enzyme responsable de la régénération de la vitamine K réduite dans l'hépatocyte.",
        keywords: ["VKORC1", "vitamine K époxyde réductase"],
        variants: {
          level1Prompt: "Quelle enzyme hépatique est inhibée par les AVK ?",
          level2Prompt: "Par quel mécanisme les AVK diminuent-ils les facteurs II, VII, IX et X ?",
          level3Prompt: "Distinguez le site d'action enzymatique des AVK de celui des AOD.",
        },
        mcq: null,
        trueFalse: null,
        cloze: {
          sentenceBefore: "Les antivitamines K inhibent la",
          missingTerm: "VKORC1",
          acceptedAliases: ["vitamine K époxyde réductase", "vitamine k epoxyde reductase"],
          sentenceMiddle: "et bloquent la synthèse hépatique des facteurs II, VII, IX et X.",
          secondMissingTerm: null,
          secondAcceptedAliases: [],
          sentenceAfter: "",
          distractors: ["thrombine IIa", "facteur Xa", "cyclo-oxygénase"],
        },
        categorize: null,
        matching: null,
        openCriteria: [
          { id: "c1", label: "Nommer VKORC1 ou vitamine K époxyde réductase", keywords: ["VKORC1", "reductase"] },
        ],
        deepDive: {
          expectedSummary: "Les AVK inhibent VKORC1 et empêchent la synthèse des facteurs II, VII, IX, X.",
          coreExplanation:
            "L'inhibition de **VKORC1** empêche la gamma-carboxylation des facteurs **II, VII, IX et X** (ainsi que des protéines C et S).",
          distinctionOrCounterExample:
            "Les AOD agissent directement sur la thrombine (IIa) ou le facteur Xa.",
          commonPitfall:
            "Confondre inhibition directe de la thrombine (dabigatran) et inhibition de synthèse (AVK).",
          causalChainProTip: "AVK → blocage VKORC1 → ↓ facteurs II, VII, IX, X fonctionnels.",
          shortWhyWrong:
            "Les AVK bloquent VKORC1 en amont ; ce sont les AOD qui inhibent directement IIa ou Xa.",
        },
        sourceRef: {
          page: 1,
          quote: "inhibent la vitamine K époxyde réductase (VKORC1), bloquant la synthèse hépatique",
        },
        availableModalities: ["word_bank", "fill_blank", "open_question", "read_understand"],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "sample-card-3",
        deckId,
        sectionId,
        sourceUnitIds: ["sample-chap-1::u1"],
        position: 2,
        subjectTag: "PHARMACOLOGIE",
        courseSection: "I. Anticoagulants oraux : mécanismes & urgences",
        objectiveTitle: "Opposer les propriétés cliniques des AVK et des AOD",
        customTags: ["Exemple"],
        difficulty: 2,
        prompt: "Classez chaque caractéristique entre AVK et AOD.",
        answer:
          "AVK : surveillance par INR et prothèse valvulaire mécanique. AOD : pas d'INR routinier et suivi de la clairance rénale.",
        shortWhyWrong:
          "Les prothèses mécaniques imposent un AVK (surveillance INR), jamais un AOD.",
        hint: "Rappelez-vous quelle classe est contre-indiquée en cas de valve mécanique.",
        keywords: ["AVK", "AOD", "INR", "valve mécanique"],
        variants: {
          level1Prompt: "Classez ces caractéristiques entre AVK et AOD.",
          level2Prompt: "Opposer la surveillance et les contre-indications des AVK et des AOD.",
          level3Prompt: "Quelle contre-indication majeure exclut les AOD au profit des AVK ?",
        },
        mcq: null,
        trueFalse: null,
        cloze: null,
        categorize: {
          instruction: "Classez chaque propriété dans la classe d'anticoagulant correspondante :",
          categoryA: "Antivitamines K (AVK)",
          categoryB: "Anticoagulants directs (AOD)",
          items: [
            { id: "1", label: "Surveillance routinière par INR", target: "A" },
            { id: "2", label: "Contre-indiqués sur valve mécanique", target: "B" },
            { id: "3", label: "Indiqués sur prothèse valvulaire mécanique", target: "A" },
            { id: "4", label: "Ciblent directement IIa ou Xa sans INR", target: "B" },
          ],
        },
        matching: null,
        openCriteria: [
          { id: "c1", label: "Relier AVK à INR et valve mécanique", keywords: ["INR", "mécanique"] },
        ],
        deepDive: {
          expectedSummary:
            "AVK : INR obligatoire + valve mécanique. AOD : action directe IIa/Xa sans INR, contre-indiqués sur valve mécanique.",
          coreExplanation:
            "Les **AVK** restent la référence absolue pour les **prothèses valvulaires mécaniques**, tandis que les **AOD** évitent l'INR mais exigent le suivi de la **fonction rénale**.",
          distinctionOrCounterExample: "Les AOD sont contre-indiqués dans la valve mécanique.",
          commonPitfall: "Prescrire un AOD chez un patient porteur d'une valve mécanique.",
          causalChainProTip: "Valve mécanique → AVK obligatoire (INR cible).",
          shortWhyWrong:
            "Les prothèses mécaniques imposent un AVK (surveillance INR), jamais un AOD.",
        },
        sourceRef: {
          page: 2,
          quote: "contre-indiqués chez les patients porteurs d'une prothèse valvulaire mécanique",
        },
        availableModalities: ["categorize", "open_question", "read_understand"],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "sample-card-4",
        deckId,
        sectionId,
        sourceUnitIds: ["sample-chap-1::u2"],
        position: 3,
        subjectTag: "PHARMACOLOGIE",
        courseSection: "I. Anticoagulants oraux : mécanismes & urgences",
        objectiveTitle: "Relier chaque molécule à sa cible ou son antidote spécifique",
        customTags: ["Exemple"],
        difficulty: 2,
        prompt: "Associez chaque molécule à sa cible pharmacologique ou son antidote.",
        answer:
          "Dabigatran → inhibiteur IIa ; Apixaban → inhibiteur Xa ; Idarucizumab → antidote du dabigatran.",
        shortWhyWrong:
          "Le dabigatran cible la thrombine (IIa) et son antidote est l'idarucizumab ; les « -xaban » ciblent Xa.",
        hint: "Le suffixe « -xaban » désigne directement le facteur ciblé.",
        keywords: ["dabigatran", "apixaban", "idarucizumab", "Xa", "IIa"],
        variants: {
          level1Prompt: "Associez chaque molécule à sa cible ou son antidote.",
          level2Prompt: "Reliez dabigatran, apixaban et idarucizumab à leur rôle exact.",
          level3Prompt: "Quel antidote spécifique neutralise le dabigatran ?",
        },
        mcq: null,
        trueFalse: null,
        cloze: null,
        categorize: null,
        matching: {
          instruction: "Associez chaque molécule à sa correspondance exacte :",
          pairs: [
            { id: "p1", left: "Dabigatran", right: "Inhibiteur direct de la thrombine (IIa)" },
            { id: "p2", left: "Apixaban / Rivaroxaban", right: "Inhibiteur direct du facteur Xa" },
            { id: "p3", left: "Idarucizumab", right: "Antidote spécifique du dabigatran" },
          ],
        },
        openCriteria: [
          { id: "c1", label: "Relier dabigatran à IIa et idarucizumab", keywords: ["IIa", "idarucizumab"] },
        ],
        deepDive: {
          expectedSummary:
            "Dabigatran = anti-IIa (antidote : idarucizumab) ; Apixaban / Rivaroxaban = anti-Xa.",
          coreExplanation:
            "Les molécules en **-xaban** (apixaban, rivaroxaban, édoxaban) bloquent le **facteur Xa**. Le **dabigatran** bloque la **thrombine (IIa)** et est neutralisé par l'**idarucizumab**.",
          distinctionOrCounterExample: "L'idarucizumab n'antagonise ni les anti-Xa ni les AVK.",
          commonPitfall: "Utiliser l'idarucizumab devant un saignement sous rivaroxaban ou AVK.",
          causalChainProTip: "Dabigatran (anti-IIa) → antidote idarucizumab.",
          shortWhyWrong:
            "Le dabigatran cible la thrombine (IIa) et son antidote est l'idarucizumab ; les « -xaban » ciblent Xa.",
        },
        sourceRef: {
          page: 2,
          quote: "Le dabigatran dispose d'un antidote spécifique : l'idarucizumab",
        },
        availableModalities: ["matching", "open_question", "read_understand"],
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}
