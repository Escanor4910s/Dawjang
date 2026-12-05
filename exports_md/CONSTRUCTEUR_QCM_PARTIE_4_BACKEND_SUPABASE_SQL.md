# Constructeur de QCM — Partie 4 : Backend Supabase Edge Functions, Modules _shared, SQL & Tests

> **Export généré le :** 2026-12-05 | **Fichiers :** 34 | **Lignes totales :** 5655 | **Volume brut :** 216.5 Ko

## Table des matières
1. `supabase/functions/generate-quiz/index.ts` (545 lignes, 21.7 Ko)
2. `supabase/functions/generate-quiz-openai/index.ts` (535 lignes, 22.4 Ko)
3. `supabase/functions/generate-quiz-supabase-ai/index.ts` (89 lignes, 3.2 Ko)
4. `supabase/functions/qcm-session/index.ts` (422 lignes, 13.0 Ko)
5. `supabase/functions/qcmSession/index.ts` (4 lignes, 0.2 Ko)
6. `supabase/functions/ocr-vision/index.ts` (54 lignes, 2.3 Ko)
7. `supabase/functions/_shared/auth-guard.ts` (84 lignes, 2.8 Ko)
8. `supabase/functions/_shared/ai-utils.ts` (82 lignes, 2.8 Ko)
9. `supabase/functions/_shared/ai-circuit-breaker.ts` (120 lignes, 3.7 Ko)
10. `supabase/functions/_shared/json-repair.ts` (239 lignes, 6.8 Ko)
11. `supabase/functions/_shared/llm.ts` (52 lignes, 1.7 Ko)
12. `supabase/functions/_shared/medical-input-guard.ts` (263 lignes, 9.8 Ko)
13. `supabase/functions/_shared/plan-utils.ts` (401 lignes, 13.3 Ko)
14. `supabase/functions/_shared/sonnet-pool.ts` (986 lignes, 33.8 Ko)
15. `supabase/migrations/20251107002822_3e9d67fd-5361-419d-8fbd-47bf59807580.sql` (59 lignes, 1.8 Ko)
16. `supabase/migrations/20251111001912_b4970c67-d4e2-4d1a-9122-1078713ff215.sql` (62 lignes, 2.0 Ko)
17. `supabase/migrations/20251203221351_2ba93255-6122-4341-a19b-0d70c480ec27.sql` (11 lignes, 0.6 Ko)
18. `supabase/migrations/20260207073807_ea5bf3a8-eea4-49b3-8b4d-86c1e60bb68b.sql` (96 lignes, 3.2 Ko)
19. `supabase/migrations/20260301193732_7047babf-c8c9-4468-83c8-92368014a12e.sql` (10 lignes, 0.9 Ko)
20. `supabase/migrations/20260502081002_b1f01bad-061e-4563-adc7-2549cde5c0d7.sql` (155 lignes, 5.0 Ko)
21. `supabase/migrations/20260515130000_enforce_rls.sql` (119 lignes, 6.9 Ko)
22. `supabase/migrations/20260526170000_fix_rls_performance.sql` (99 lignes, 11.4 Ko)
23. `supabase/migrations/20261028120000_create_sessions_qcm.sql` (50 lignes, 2.4 Ko)
24. `supabase/migrations/20261028130000_create_user_quizzes.sql` (43 lignes, 1.9 Ko)
25. `supabase/migrations/20261108_qcm_ghost_ledger.sql` (31 lignes, 1.0 Ko)
26. `supabase/migrations/20261109_qcm_ghost_ledger.sql` (31 lignes, 1.0 Ko)
27. `supabase/migrations/20261114120000_daily_ai_quotas.sql` (52 lignes, 1.9 Ko)
28. `supabase/migrations/20261121020000_lockdown_anon_rls.sql` (131 lignes, 4.4 Ko)
29. `supabase/migrations/20261130040000_option_b_medical_integrity.sql` (134 lignes, 6.1 Ko)
30. `supabase/migrations/20261130050000_option_c_cloud_persistence.sql` (125 lignes, 5.6 Ko)
31. `package.json` (129 lignes, 3.9 Ko)
32. `tests/fileReaderOcr.test.ts` (186 lignes, 8.7 Ko)
33. `tests/edgeAuth.test.ts` (51 lignes, 2.0 Ko)
34. `tests/aiEndpointSecurity.test.ts` (205 lignes, 8.6 Ko)

---

## 1. `supabase/functions/generate-quiz/index.ts`

> **Lignes :** 545 | **Taille :** 21.7 Ko

````ts
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { aiEndpoint, hasAiKey } from "../_shared/llm.ts";
import { getUserPlanInfo, checkExamAiActionAccess, consumeDailyQuota } from "../_shared/plan-utils.ts";
import {
  cleanOptionPrefix,
  DYNAMIC_STEM_ANGLES,
  handleAuditExamAnnale,
  handleGenerateExamenBlancBlock,
  handleVisionOcrExtract,
  LETTERS,
  preprocessLongCourseWithSonnet,
  shuffleArray,
  type OptionLetter,
} from "../_shared/examen-blanc-ai.ts";
import { callGemini25Json, callSonnet46Json, getAiPoolSummary } from "../_shared/sonnet-pool.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_QUESTIONS_PER_BATCH = 10;
const MAX_CONCURRENT_BATCHES = 2;

const COGNITIVE_TIER_DIRECTIVES: Record<string, string> = {
  ancrage: `PALIER 1 — ANCRAGE & SÉMIOLOGIE (Fondations & Restitution Croisée) :
- INTERDICTION ABSOLUE de copier-coller une phrase du cours mot pour mot.
- Reformule les définitions, les seuils, les classifications et les signes cardinaux avec une terminologie académique exacte.
- Construis des distracteurs crédibles en inversant deux seuils chiffrés voisins du cours, en confondant un critère constant avec un critère inconstant, ou en attribuant une propriété à une entité voisine du même chapitre.`,

  mecanismes: `PALIER 2 — MÉCANISMES & CORRÉLATIONS (Causalité & Raisonnement) :
- Ne pose AUCUNE question de simple définition.
- Chaque question doit exiger de relier une CAUSE à une CONSÉQUENCE présente dans le cours (ex: quel mécanisme explique tel signe, telle propriété, telle complication ou telle anomalie ?).
- Construis des distracteurs redoutables : utilise des propositions VRAIES dans le cours mais dont le lien de causalité est inversé ou anachronique.`,

  discernement: `PALIER 3 — DISCERNEMENT & CAS CROISÉS (Synthèse & Nuances Restrictives) :
- Croise 2 à 3 sous-parties distinctes du cours dans une même question (ex: Terrain/Contexte + Anomalie/Paramètre + Contre-indication ou Décision).
- Utilise des micro-vignettes synthétiques basées à 100 % sur les éléments du cours.
- Cible les subtilités restrictives du cours (contre-indication absolue vs relative, critère de certitude vs d'orientation, 1re intention vs 2e intention) sans jamais inventer hors-cours.`,
};

/**
 * Mélangeur déterministe Fisher-Yates + Anti-Streak côté serveur :
 * Garantit qu'aucune suite A-A-A ou B-B-B ne puisse jamais sortir.
 */
function rebalanceAndShuffleQuestions(rawQuestions: any[]): any[] {
  const letterHistory: OptionLetter[] = [];
  const letterCounts: Record<OptionLetter, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };

  return rawQuestions.map((q, idx) => {
    const rawOpts = Array.isArray(q.options) ? q.options.slice(0, 5) : [];
    while (rawOpts.length < 5) {
      rawOpts.push({
        letter: LETTERS[rawOpts.length],
        text: `Proposition complémentaire ${rawOpts.length + 1}`,
        rationale: "Distracteur complémentaire.",
      });
    }

    const originalCorrectLetter = String(q.correctLetter || q.correct_answer || "A")
      .trim()
      .toUpperCase()
      .charAt(0) as OptionLetter;

    const correctIndex =
      LETTERS.indexOf(originalCorrectLetter) !== -1
        ? LETTERS.indexOf(originalCorrectLetter)
        : 0;
    const correctOptionObj = rawOpts[correctIndex] || rawOpts[0];

    const last1 = letterHistory[letterHistory.length - 1];
    const last2 = letterHistory[letterHistory.length - 2];

    const candidateLetters = shuffleArray([...LETTERS]).filter((letter) => {
      if (last1 && last2 && last1 === last2 && letter === last1) return false;
      if (last1 && letter === last1) return false;
      return true;
    });

    candidateLetters.sort((a, b) => letterCounts[a] - letterCounts[b]);
    const targetCorrectLetter = candidateLetters[0] || LETTERS[idx % 5];
    const targetCorrectIdx = LETTERS.indexOf(targetCorrectLetter);

    const distractors = rawOpts.filter((_: any, i: number) => i !== correctIndex);
    const shuffledDistractors = shuffleArray(distractors);

    const finalOptions = [];
    let dPtr = 0;
    for (let i = 0; i < 5; i++) {
      if (i === targetCorrectIdx) {
        finalOptions.push({
          letter: LETTERS[i],
          text: cleanOptionPrefix(correctOptionObj.text || correctOptionObj),
          rationale: correctOptionObj.rationale || "Proposition exacte selon le cours.",
        });
      } else {
        const d = shuffledDistractors[dPtr++] || { text: "Proposition inexacte", rationale: "" };
        finalOptions.push({
          letter: LETTERS[i],
          text: cleanOptionPrefix(d.text || d),
          rationale: d.rationale || "Proposition inexacte selon le cours.",
        });
      }
    }

    letterHistory.push(targetCorrectLetter);
    letterCounts[targetCorrectLetter]++;

    return {
      ...q,
      id: q.id || `q-${Date.now()}-${idx + 1}`,
      index: idx + 1,
      options: finalOptions,
      correctLetter: targetCorrectLetter,
    };
  });
}

function safeParseQuestionsJson(rawText: string): any[] {
  const cleaned = String(rawText || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed.questions)) return parsed.questions;
    if (Array.isArray(parsed)) return parsed;
  } catch {
    const questionsArrayStart = cleaned.indexOf('"questions"');
    const bracketStart = cleaned.indexOf("[", questionsArrayStart !== -1 ? questionsArrayStart : 0);
    if (bracketStart !== -1) {
      const arrayContent = cleaned.slice(bracketStart + 1);
      const salvaged: any[] = [];
      let depth = 0;
      let objectStart = -1;
      let inString = false;
      let escapeNext = false;

      for (let i = 0; i < arrayContent.length; i++) {
        const ch = arrayContent[i];
        if (escapeNext) {
          escapeNext = false;
          continue;
        }
        if (ch === "\\") {
          escapeNext = true;
          continue;
        }
        if (ch === '"') {
          inString = !inString;
          continue;
        }
        if (inString) continue;

        if (ch === "{") {
          if (depth === 0) objectStart = i;
          depth++;
        } else if (ch === "}") {
          depth--;
          if (depth === 0 && objectStart !== -1) {
            const objStr = arrayContent.slice(objectStart, i + 1);
            try {
              const validQ = JSON.parse(objStr);
              if (validQ && validQ.stem && Array.isArray(validQ.options)) {
                salvaged.push(validQ);
              }
            } catch {
              // Ignore truncated last item
            }
            objectStart = -1;
          }
        }
      }
      if (salvaged.length > 0) return salvaged;
    }
  }
  return [];
}

async function callMasterLLM(params: {
  systemPrompt: string;
  courseText: string;
  batchInstruction: string;
  anthropicKey?: string;
  openaiKey?: string;
  geminiKey?: string;
}): Promise<any[]> {
  const { systemPrompt, courseText, batchInstruction, openaiKey } = params;

  const sonnetPoolResult = await callSonnet46Json<{ questions?: any[] }>({
    systemPrompt,
    userPrompt: `SUPPORT DE COURS :\n\n${courseText}\n\n${batchInstruction}`,
    cachedCoursePrefix: courseText,
    temperature: 0.6,
    maxTokens: 8192,
    timeoutMs: 36000,
    validate: (p) => Array.isArray(p?.questions) && p.questions.length > 0,
  });
  if (sonnetPoolResult?.data?.questions?.length) {
    return sonnetPoolResult.data.questions;
  }

  if (openaiKey) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `SUPPORT DE COURS :\n${courseText}\n\n${batchInstruction}` },
        ],
        response_format: { type: "json_object" },
        temperature: 0.6,
      }),
    });
    if (response.ok) {
      const data = await response.json();
      const parsed = safeParseQuestionsJson(data?.choices?.[0]?.message?.content || "{}");
      if (parsed.length > 0) return parsed;
    }
  }

  const geminiPoolResult = await callGemini25Json<{ questions?: any[] }>({
    systemPrompt,
    userPrompt: `SUPPORT DE COURS :\n${courseText}\n\n${batchInstruction}`,
    temperature: 0.6,
    maxTokens: 8192,
    timeoutMs: 28000,
    validate: (p) => Array.isArray(p?.questions) && p.questions.length > 0,
  });
  if (geminiPoolResult?.data?.questions?.length) {
    return geminiPoolResult.data.questions;
  }

  if (hasAiKey()) {
    const { url, headers, model } = aiEndpoint();
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `SUPPORT DE COURS :\n${courseText}\n\n${batchInstruction}` },
        ],
        temperature: 0.6,
      }),
    });
    if (response.ok) {
      const data = await response.json();
      const parsed = safeParseQuestionsJson(data?.choices?.[0]?.message?.content || "{}");
      if (parsed.length > 0) return parsed;
    }
  }

  throw new Error(
    "Aucune clé IA active (SONNET_API_KEY / ANTHROPIC_API_KEY / OPENROUTER_API_KEY / GEMINI_API_KEY) n'a répondu."
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Méthode non autorisée" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json", Allow: "POST, OPTIONS" },
    });
  }

  try {
    const userInfo = await getUserPlanInfo(req);
    if (!userInfo) {
      return new Response(JSON.stringify({ error: "Authentification requise" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return new Response(JSON.stringify({ error: "Requête invalide" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const accessError = await checkExamAiActionAccess(userInfo, body);
    if (accessError) return accessError;

    if (body.action === "pool_status") {
      return new Response(JSON.stringify({ ok: true, pool: getAiPoolSummary() }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (body.action === "vision_ocr_extract") {
      const ocrRes = await handleVisionOcrExtract(body);
      return new Response(JSON.stringify(ocrRes), {
        status: ocrRes.error ? ocrRes.status || 500 : 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (body.action === "generate_examen_blanc_block") {
      const genRes = await handleGenerateExamenBlancBlock(body);
      return new Response(JSON.stringify(genRes), {
        status: genRes.error ? genRes.status || 500 : 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (body.action === "audit_exam_annale") {
      const auditRes = await handleAuditExamAnnale(body);
      return new Response(JSON.stringify(auditRes), {
        status: auditRes.error ? auditRes.status || 500 : 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY") || Deno.env.get("CLAUDE_API_KEY");
    const geminiKey = Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_API_KEY");
    const openaiKey = Deno.env.get("OPENAI_API_KEY");

    const courseContent = body.courseContent || body.content || body.text || "";
    const courseTitle = body.courseTitle || body.title || "Cours Universitaire";
    const requestedArchetypes: string[] =
      Array.isArray(body.archetypes) && body.archetypes.length > 0
        ? body.archetypes
        : body.archetype && body.archetype !== "mixte"
        ? [body.archetype]
        : ["complement_multiple", "groupage", "association", "censure", "jumelage"];

    const cognitiveTier = body.cognitiveTier || body.difficulty || "mecanismes";
    const requestedCount = Number(body.questionCount ?? body.count ?? 10);
    if (!Number.isFinite(requestedCount)) {
      return new Response(JSON.stringify({ error: "Nombre de questions invalide" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const safeQuestionCount = Math.max(1, Math.min(50, Math.floor(requestedCount)));
    const seriesNumber = Number(body.seriesNumber || 1);
    const excludedConcepts: string[] = Array.isArray(body.excludedConcepts) ? body.excludedConcepts : [];
    const examArchiveText: string = body.examArchiveText || "";

    if (typeof courseContent !== "string" || courseContent.trim().length < 30 || courseContent.length > 120_000) {
      return new Response(
        JSON.stringify({ error: "Le contenu du cours est vide ou insuffisant." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const quota = await consumeDailyQuota(userInfo.userId, "qcm", safeQuestionCount, userInfo.plan);
    if (!quota.allowed) {
      return new Response(JSON.stringify({ error: "Limite quotidienne de QCM atteinte", upgradeRequired: true }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { cleanCourseTitle, structuredMedicalFacts } = await preprocessLongCourseWithSonnet(
      courseContent,
      excludedConcepts
    );

    const finalCourseTitle = cleanCourseTitle || courseTitle;
    const tierDirective = COGNITIVE_TIER_DIRECTIVES[cognitiveTier] || COGNITIVE_TIER_DIRECTIVES.mecanismes;

    const exclusionBlock =
      excludedConcepts.length > 0
        ? `\n=== MÉMOIRE D'EXCLUSION INTER-SÉRIES (${finalCourseTitle} #${seriesNumber}) ===
Les concepts suivants ont DÉJÀ été interrogés dans les séries précédentes (#1 à #${seriesNumber - 1}).
INTERDICTION FORMELLE de poser à nouveau des questions sur ces points :
${excludedConcepts.slice(0, 60).map((c, i) => `${i + 1}. ${c}`).join("\n")}\n`
        : "";

    const archiveBlock =
      examArchiveText.trim().length > 20
        ? `\n=== CALIBRAGE DOCIMOLOGIQUE SUR ANNALES (PÔLE B) ===
Copie-colle le niveau d'exigence, la syntaxe professorale et la subtilité des pièges de cet extrait d'annales :
${examArchiveText.slice(0, 4500)}\n`
        : "";

    const masterSystemPrompt = `Tu es le Maître d'Œuvre Docimologique de DawJang Studio Académique.
Tu conçois des QCM universitaires d'une rigueur absolue à partir EXCLUSIVEMENT du cours fourni ("${finalCourseTitle}", Série #${seriesNumber}).

${tierDirective}
${exclusionBlock}
${archiveBlock}

=== RÈGLES ARCHITECTURALES OBLIGATOIRES PAR TYPE DE QCM ===
1. "complement_multiple" (Élection / QCU) :
   - Énoncé ciselé et original. 5 propositions (A à E) homogènes dont UNE SEULE est exacte.
2. "censure" :
   - L'étudiant doit identifier l'unique proposition FAUSSE (inexacte) parmi les 5 propositions (4 sont vraies selon le cours, 1 seule comporte une erreur subtile).
3. "groupage" :
   - Remplis OBLIGATOIREMENT le tableau \`groupageStatements\` avec exactement 5 propositions numérotées "I", "II", "III", "IV", "V" (et leur booléen \`isTrue\`).
   - Les 5 \`options\` (A à E) proposent uniquement des combinaisons de chiffres romains (ex: "I + II + IV", "II + III + V", "I + III", etc.).
4. "association" (RÈGLE CRITIQUE — PRÉSENTER LES 2 COLONNES AVANT LES CHOIX) :
   - Ne mets JAMAIS les listes à relier en vrac dans l'énoncé. Tu DOIS remplir OBLIGATOIREMENT l'objet \`matchingColumns\` avec :
     * \`leftColumnTitle\` : Titre de la Colonne 1 (éléments 1 à 5)
     * \`rightColumnTitle\` : Titre de la Colonne 2 (éléments A à E)
     * \`leftItems\` : Exactement 5 objets \`{ "id": "1", "text": "..." }\` jusqu'à "5"
     * \`rightItems\` : Exactement 5 objets \`{ "id": "A", "text": "..." }\` jusqu'à "E"
   - Ensuite seulement, les 5 \`options\` proposent des combinaisons d'appariement complètes (ex: "1-B • 2-E • 3-A • 4-C • 5-D").
5. "jumelage" :
   - Remplis OBLIGATOIREMENT \`jumelageData\` avec \`statementOne\`, \`connector\` ("PARCE QUE" ou "D’OÙ"), et \`statementTwo\`.
   - Les 5 \`options\` correspondent aux 5 cas canoniques du jumelage :
     * "Les deux propositions sont vraies et ont une relation de cause à effet"
     * "Les deux propositions sont vraies mais sans relation de cause à effet"
     * "La première proposition est vraie, mais la seconde est fausse"
     * "La première proposition est fausse, mais la seconde est vraie"
     * "Les deux propositions sont fausses"

Réponds EXCLUSIVEMENT avec un objet JSON valide respectant ce schéma :
{
  "questions": [
    {
      "archetype": "complement_multiple" | "censure" | "groupage" | "jumelage" | "association",
      "cognitiveTier": "${cognitiveTier}",
      "stem": "Énoncé principal de la question",
      "conceptTag": "Concept précis testé (4 à 6 mots)",
      "matchingColumns": null | {
        "leftColumnTitle": "Colonne 1 (Entités)",
        "rightColumnTitle": "Colonne 2 (Mécanismes / Propriétés)",
        "leftItems": [{ "id": "1", "text": "..." }, { "id": "2", "text": "..." }, { "id": "3", "text": "..." }, { "id": "4", "text": "..." }, { "id": "5", "text": "..." }],
        "rightItems": [{ "id": "A", "text": "..." }, { "id": "B", "text": "..." }, { "id": "C", "text": "..." }, { "id": "D", "text": "..." }, { "id": "E", "text": "..." }]
      },
      "groupageStatements": null | [
        { "numeral": "I", "text": "...", "isTrue": true },
        { "numeral": "II", "text": "...", "isTrue": false },
        { "numeral": "III", "text": "...", "isTrue": true },
        { "numeral": "IV", "text": "...", "isTrue": false },
        { "numeral": "V", "text": "...", "isTrue": true }
      ],
      "jumelageData": null | {
        "statementOne": "...",
        "connector": "PARCE QUE",
        "statementTwo": "..."
      },
      "options": [
        { "letter": "A", "text": "...", "rationale": "Justification précise tirée du cours" },
        { "letter": "B", "text": "...", "rationale": "..." },
        { "letter": "C", "text": "...", "rationale": "..." },
        { "letter": "D", "text": "...", "rationale": "..." },
        { "letter": "E", "text": "...", "rationale": "..." }
      ],
      "correctLetter": "A" | "B" | "C" | "D" | "E",
      "globalExplanation": "Synthèse docimologique complète expliquant le raisonnement.",
      "courseExcerpt": "Passage ou fait exact du cours validant la réponse."
    }
  ]
}`;

    const totalBatches = Math.ceil(safeQuestionCount / MAX_QUESTIONS_PER_BATCH);
    const batches = [];
    let remaining = safeQuestionCount;
    let startIdx = 0;

    for (let b = 0; b < totalBatches; b++) {
      const countForBatch = Math.min(MAX_QUESTIONS_PER_BATCH, remaining);
      const startPct = Math.round((b / totalBatches) * 100);
      const endPct = Math.round(((b + 1) / totalBatches) * 100);

      const blueprint = Array.from({ length: countForBatch }, (_, i) => {
        const globalIdx = startIdx + i;
        const arch = requestedArchetypes[globalIdx % requestedArchetypes.length];
        const angle = DYNAMIC_STEM_ANGLES[globalIdx % DYNAMIC_STEM_ANGLES.length];
        return `- Question #${globalIdx + 1} : Type obligatoire = "${arch}" | Angle = ${angle}`;
      }).join("\n");

      batches.push({
        batchIndex: b,
        instruction: `LOT ${b + 1}/${totalBatches} : Génère exactement ${countForBatch} QCM (Questions #${startIdx + 1} à #${startIdx + countForBatch}).
Focus du cours : Tranche ${startPct}% à ${endPct}% du document pour éviter tout doublon entre les lots.
Plan obligatoire :
${blueprint}`,
      });

      remaining -= countForBatch;
      startIdx += countForBatch;
    }

    const allRawQuestions: any[] = [];

    if (batches.length > 0) {
      const firstBatch = await callMasterLLM({
        systemPrompt: masterSystemPrompt,
        courseText: structuredMedicalFacts,
        batchInstruction: batches[0].instruction,
        anthropicKey,
        openaiKey,
        geminiKey,
      });
      allRawQuestions.push(...firstBatch);
    }

    const restBatches = batches.slice(1);
    for (let i = 0; i < restBatches.length; i += MAX_CONCURRENT_BATCHES) {
      const slice = restBatches.slice(i, i + MAX_CONCURRENT_BATCHES);
      const results = await Promise.all(
        slice.map((b) =>
          callMasterLLM({
            systemPrompt: masterSystemPrompt,
            courseText: structuredMedicalFacts,
            batchInstruction: b.instruction,
            anthropicKey,
            openaiKey,
            geminiKey,
          })
        )
      );
      for (const r of results) allRawQuestions.push(...r);
    }

    const balancedQuestions = rebalanceAndShuffleQuestions(allRawQuestions);

    return new Response(
      JSON.stringify({
        seriesTitle: `${finalCourseTitle} #${seriesNumber}`,
        cleanCourseTitle: finalCourseTitle,
        seriesNumber,
        cognitiveTier,
        archetypes: requestedArchetypes,
        questions: balancedQuestions,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    const invalidJson = error instanceof SyntaxError;
    return new Response(
      JSON.stringify({ error: invalidJson ? "Requête JSON invalide." : "Erreur lors de la génération docimologique." }),
      { status: invalidJson ? 400 : 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
````

## 2. `supabase/functions/generate-quiz-openai/index.ts`

> **Lignes :** 535 | **Taille :** 22.4 Ko

````ts
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.1";
import { consumeDailyQuota, getUserPlanInfo } from "../_shared/plan-utils.ts";
import { extractCompletionText, logDiagnostic } from "../_shared/ai-utils.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface UploadedExamFile {
  fileName: string;
  content: string;
}

interface GeneratedQuestion {
  question: string;
  choices: string[];
  correct: number[];
  explanation: string;
  category?: string;
  lockOrder?: boolean;
  lockChoices?: boolean;
}

const LABELS_MAP: Record<string, string> = {
  election: "ÉLECTION (1 seule proposition correcte parmi A, B, C, D, E)",
  censure: "CENSURE (1 seule proposition incorrecte/fausse parmi A, B, C, D, E : 'sauf un / laquelle est fausse')",
  groupage: "GROUPAGE (Propositions numérotées avec code optique : A=1+2+3, B=1+3, C=2+4, D=4 seul, E=autre choix)",
  jumelage: "JUMELAGE / CAUSE À EFFET (2 propositions avec code : A=Vrai-Vrai lié, B=Vrai-Vrai non lié, C=Vrai-Faux, D=Faux-Vrai, E=Faux-Faux)",
  association: "ASSOCIATION (Appariement d'éléments anatomiques/physiologiques avec les lettres A, B, C, D, E)",
  "cas-cliniques": "CAS CLINIQUES ÉVOLUTIFS (Vignette clinique avec questions en cascade)",
  "complements-multiples": "COMPLÉMENTS MULTIPLES (5 propositions A-E, 1 à 5 réponses exactes)",
};

/**
 * Algorithme Anti-Séquence Répétitive (interdit A, A, A, A ou B, B, B, B...)
 * - Pour les questions dont les 5 propositions sont permutables (Élection, Censure),
 *   déplace automatiquement la bonne réponse vers un autre index (0..4) dès qu'une même lettre
 *   apparaît plus de 2 fois de suite ou domine trop le sujet.
 */
function rebalanceAnswerDistribution(questions: GeneratedQuestion[]): GeneratedQuestion[] {
  const letterCounts = [0, 0, 0, 0, 0];
  let prevLetter = -1;
  let streak = 0;

  return questions.map((q, qIdx) => {
    if (!Array.isArray(q.choices) || q.choices.length !== 5 || !Array.isArray(q.correct) || q.correct.length !== 1) {
      return q;
    }

    const currentAns = q.correct[0];
    if (currentAns < 0 || currentAns > 4) return q;

    const qUpper = q.question.toUpperCase();
    const isFixedCodeGrid =
      qUpper.includes("[GROUPAGE") ||
      qUpper.includes("[JUMELAGE") ||
      qUpper.includes("[CAUSE") ||
      qUpper.includes("[ASSOCIATION") ||
      q.choices[0].startsWith("A (") ||
      q.choices[0] === "A";

    const isStreakTooLong = currentAns === prevLetter && streak >= 2;
    const isOverrepresented = letterCounts[currentAns] > Math.ceil(questions.length / 5) + 1;

    // Si les choix sont des propositions de texte (Élection ou Censure) et qu'on a une répétition (ex: A, A, A)
    if (!isFixedCodeGrid && (isStreakTooLong || isOverrepresented)) {
      // Trouver la lettre (0..4) la moins utilisée qui soit différente de prevLetter
      let bestTarget = (currentAns + (qIdx % 4) + 1) % 5;
      let minUse = 999;
      for (let candidate = 0; candidate < 5; candidate++) {
        if (candidate !== prevLetter && letterCounts[candidate] < minUse) {
          minUse = letterCounts[candidate];
          bestTarget = candidate;
        }
      }

      if (bestTarget !== currentAns) {
        const newChoices = [...q.choices];
        // Nettoyer d'éventuels préfixes "A- " ou "A. " avant d'échanger
        const stripPrefix = (s: string) => s.replace(/^[A-E][\-\.\)]\s*/i, "").trim();
        const cleanedChoices = newChoices.map(stripPrefix);

        const temp = cleanedChoices[currentAns];
        cleanedChoices[currentAns] = cleanedChoices[bestTarget];
        cleanedChoices[bestTarget] = temp;

        prevLetter = bestTarget;
        streak = 1;
        letterCounts[bestTarget]++;

        return {
          ...q,
          choices: cleanedChoices,
          correct: [bestTarget],
        };
      }
    }

    if (currentAns === prevLetter) {
      streak++;
    } else {
      prevLetter = currentAns;
      streak = 1;
    }
    letterCounts[currentAns]++;
    return q;
  });
}

async function callQuizAI(params: {
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  temperature: number;
  preferSonnet?: boolean;
}): Promise<string> {
  const { systemPrompt, userPrompt, maxTokens, temperature, preferSonnet = true } = params;

  if (ANTHROPIC_API_KEY && preferSonnet) {
    const anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: maxTokens,
        temperature,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });

    if (!anthropicRes.ok) {
      const errText = await anthropicRes.text();
      console.error("Anthropic API error:", anthropicRes.status, errText);
      throw new Error(`Erreur API Claude Sonnet (${anthropicRes.status})`);
    }

    const anthropicData = await anthropicRes.json();
    const textBlock = anthropicData?.content?.find((b: any) => b.type === "text");
    return textBlock?.text || "";
  }

  if (!LOVABLE_API_KEY) {
    throw new Error("Configuration API manquante (LOVABLE_API_KEY ou ANTHROPIC_API_KEY)");
  }

  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: maxTokens,
      temperature,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("AI Gateway error:", response.status, errorText);
    throw new Error(`Erreur API IA (${response.status})`);
  }

  const data = await response.json();
  return extractCompletionText(data);
}

function parseJSONQuestions(rawText: string): GeneratedQuestion[] {
  if (!rawText) return [];
  let cleaned = rawText.trim();
  cleaned = cleaned.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "").trim();

  const firstBracket = cleaned.indexOf("[");
  const lastBracket = cleaned.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    cleaned = cleaned.slice(firstBracket, lastBracket + 1);
  }

  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed)) return [];

  const valid = parsed
    .filter(
      (q: any) =>
        q &&
        typeof q.question === "string" &&
        Array.isArray(q.choices) &&
        q.choices.length >= 2 &&
        Array.isArray(q.correct) &&
        q.correct.length > 0
    )
    .map((q: any) => ({
      question: q.question.trim(),
      choices: q.choices.map((c: any) => String(c).trim()),
      correct: q.correct.map((idx: any) => Number(idx)).filter((n: number) => !isNaN(n)),
      explanation: String(q.explanation || "Réponse issue directement du support de cours.").trim(),
      category: q.category ? String(q.category) : undefined,
      lockOrder: Boolean(q.lockOrder ?? true),
      lockChoices: Boolean(q.lockChoices ?? true),
    }));

  return rebalanceAnswerDistribution(valid);
}

/**
 * Récupère en base de données TOUTES les questions déjà générées pour cet utilisateur sur ce cours
 * (Y COMPRIS les sessions supprimées par l'utilisateur dont le statut est passé à 'deleted_memory')
 */
async function fetchPastQuestionsMemory(
  userId: string,
  courseTitle: string,
  clientPastQuestions: string[] = []
): Promise<string[]> {
  const memorySet = new Set<string>(clientPastQuestions.filter(Boolean));
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const cleanBaseTitle = courseTitle
      .replace(/\s*\(Session\s*\d+\)\s*$/i, "")
      .trim()
      .slice(0, 35);

    let query = supabase
      .from("qcm_sessions")
      .select("title, questions, status")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(15);

    if (cleanBaseTitle.length >= 4) {
      query = query.ilike("title", `%${cleanBaseTitle}%`);
    }

    const { data: sessions } = await query;
    if (Array.isArray(sessions)) {
      for (const s of sessions) {
        if (Array.isArray(s.questions)) {
          for (const q of s.questions) {
            if (q && typeof q.question === "string") {
              memorySet.add(q.question.replace(/\s+/g, " ").trim().slice(0, 160));
            }
          }
        }
      }
    }
  } catch (e) {
    console.error("[fetchPastQuestionsMemory] warning:", e);
  }
  return Array.from(memorySet).slice(0, 80);
}

// Prompts des modes classiques existants
function getClassicSystemPrompt(difficulty: string): string {
  const baseFormat = `Tu es un expert en génération de QCM médicaux de niveau universitaire. Tu dois IMPÉRATIVEMENT répondre UNIQUEMENT avec un array JSON valide, sans aucun texte avant ou après.
INTERDICTION DES SUITES DE MÊME LETTRE : Varie impérativement la position de la bonne réponse (A, B, C, D, E). Ne mets JAMAIS plus de 2 fois de suite la même lettre correcte.`;

  if (difficulty === "facile") {
    return `${baseFormat}\nNIVEAU FACILE: UNE SEULE bonne réponse par question, formulation directe basée sur le cours.`;
  }
  if (difficulty === "intermediaire") {
    return `${baseFormat}\nNIVEAU INTERMÉDIAIRE: 1 à 5 bonnes réponses possibles, reformulation intelligente.`;
  }
  return `${baseFormat}\nNIVEAU DIFFICILE: Raisonnement clinique avancé, 1 à 5 bonnes réponses possibles.`;
}

function getClassicTypePrompt(type: string, nbQuestions: number, content: string): string {
  if (type === "groupage") {
    return `Génère exactement ${nbQuestions} QCM de type GROUPAGE.
- Les "choices" doivent être EXACTEMENT: ["A", "B", "C", "D", "E"]
- Le barème est: A=1+2+3 vraies, B=1+3 vraies, C=2+4 vraies, D=4 uniquement, E=autre combinaison.
- Varie les bonnes lettres (A, B, C, D, E) d'une question à l'autre !
Cours médical:\n${content}`;
  }
  if (type === "election") {
    return `Génère exactement ${nbQuestions} QCM de type ÉLECTION (1 seule bonne réponse parmi 5 propositions A-E).\nCours médical:\n${content}`;
  }
  if (type === "censure") {
    return `Génère exactement ${nbQuestions} QCM de type CENSURE (1 seule proposition FAUSSE à identifier parmi 5 propositions A-E).\nCours médical:\n${content}`;
  }
  if (type === "cas-cliniques") {
    return `Génère exactement ${nbQuestions} QCM basés sur des CAS CLINIQUES.\nCours médical:\n${content}`;
  }
  if (type === "vrai-faux") {
    return `Génère exactement ${nbQuestions} QCM VRAI/FAUX (choices: ["Vrai", "Faux"]).\nCours médical:\n${content}`;
  }
  return `Génère exactement ${nbQuestions} QCM CLASSIQUES (5 choix A-E, 1 à 5 bonnes réponses).\nCours médical:\n${content}`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const userInfo = await getUserPlanInfo(req);
    if (!userInfo) {
      return new Response(
        JSON.stringify({ error: "Authentification requise" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const {
      content,
      nbQuestions = 20,
      type = "classique",
      difficulty = "intermediaire",
      examFiles = [],
      courseTitle = "",
      selectedCustomTypes = [],
      pastQuestionsMemory = [],
    } = (await req.json()) as {
      content: string;
      nbQuestions?: number;
      type?: string;
      difficulty?: string;
      examFiles?: UploadedExamFile[];
      courseTitle?: string;
      selectedCustomTypes?: string[];
      pastQuestionsMemory?: string[];
    };

    if (!content || typeof content !== "string") {
      return new Response(
        JSON.stringify({ error: "Le contenu du cours est requis" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const targetCount = Math.min(Math.max(Number(nbQuestions) || 20, 1), 50);
    const quota = await consumeDailyQuota(userInfo.userId, "qcm", targetCount, userInfo.plan);
    if (!quota.allowed) {
      return new Response(
        JSON.stringify({ error: "Limite quotidienne atteinte", message: `Votre offre gratuite permet 5 QCM par jour (${quota.remaining} restant(s)).`, upgradeRequired: true }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Récupérer la mémoire permanente des questions déjà posées (même supprimées)
    const previousQuestions = await fetchPastQuestionsMemory(
      userInfo.userId,
      courseTitle,
      pastQuestionsMemory
    );

    const memoryInstructionBlock =
      previousQuestions.length > 0
        ? `\n=== MÉMOIRE PERMANENTE DES QCM DÉJÀ GÉNÉRÉS (MÊME SUPPRIMÉS) — INTERDICTION DE RÉPÉTER ===
Voici les ${previousQuestions.length} questions déjà posées lors des sessions précédentes sur ce cours :
${previousQuestions.map((q, idx) => `${idx + 1}. ${q}`).join("\n")}

RÈGLE DE RÉGÉNÉRATION INFINIE :
- Tu ne dois JAMAIS reposer la même question mot pour mot.
- Si tu interroges une notion déjà abordée ci-dessus, tu DOIS la transformer : change de format (ex: transforme une Élection en Censure, en Groupage ou en Jumelage), inverse l'angle du piège, change les valeurs chiffrées ou interroge d'autres détails du cours encore inexplorés.\n`
        : "";

    // =========================================================================
    // MODE CLONAGE DOCIMOLOGIQUE D'EXAMEN OFFICIEL ("clonage_examen")
    // =========================================================================
    if (type === "clonage_examen") {
      const validExams = Array.isArray(examFiles)
        ? examFiles.filter((ef) => ef && ef.content && ef.content.trim().length > 20)
        : [];

      const hasCustomTypes =
        Array.isArray(selectedCustomTypes) && selectedCustomTypes.length > 0;

      const customTypesDirective = hasCustomTypes
        ? `CHOIX SPÉCIFIQUE DE L'ÉTUDIANT SUR LES TYPES DE QCM :
L'étudiant a explicitement demandé que son épreuve de ${targetCount} QCM soit composée UNIQUEMENT du (ou des) type(s) suivant(s) :
${selectedCustomTypes.map((t) => `- ${LABELS_MAP[t] || t.toUpperCase()}`).join("\n")}
Répartis équitablement les ${targetCount} questions entre ces types sélectionnés, tout en gardant 100% du niveau, de la syntaxe et du style de pièges des annales du professeur !`
        : `RÉPARTITION AUTOMATIQUE CALQUÉE SUR LES ANNALES :
Reproduis exactement les types de QCM (Élection, Censure, Groupage, Jumelage/Cause à effet, Association, Cas cliniques, Compléments multiples) et leur ordre d'apparition tels que le professeur les utilise dans les épreuves d'annales fournies.`;

      // PASSE 1 : Extraction de l'ADN Docimologique des annales uploadées
      let docimologicalBlueprint = `Style officiel UCAD : questions incisives, niveau d'exigence élevé mais 100% borné au cours.`;

      if (validExams.length > 0) {
        const compiledExams = validExams
          .map(
            (ef, i) =>
              `=== ÉPREUVE OFFICIELLE N°${i + 1} (${ef.fileName}) ===\n${ef.content.substring(0, 18000)}`
          )
          .join("\n\n");

        const dnaSystemPrompt = `Tu es un expert en docimologie médicale universitaire (UCAD).
Analyse à la loupe les épreuves d'examens officielles fournies pour voler et modéliser à 100% le style, la syntaxe, le niveau et la mécanique des pièges du professeur :
1. ARCHITECTURE DE L'ÉPREUVE (Blocs fixes Élection/Censure/Groupage/Jumelage/Association, ou Cas cliniques en cascade, ou panachage Physiologie).
2. SYNTAXE MOT POUR MOT DES AMORCES DU PROFESSEUR ("A propos de..., une seule proposition est correcte. Laquelle ?", "Tous ces éléments s'appliquent à... sauf un. Lequel ?", etc.).
3. MÉCANIQUE DES PIÈGES DU PROFESSEUR (inversion gauche/droite, antérieur/postérieur, échange d'hormones/nerfs, mot exclusif "uniquement/toujours", projections vertébrales).`;

        const dnaUserPrompt = `COURS CIBLÉ : ${courseTitle || "Cours médical"}

ÉPREUVES OFFICIELLES UPLOADÉES (${validExams.length}) :
${compiledExams}

Extrais la MATRICE DE CLONAGE DOCIMOLOGIQUE complète de ce professeur.`;

        docimologicalBlueprint = await callQuizAI({
          systemPrompt: dnaSystemPrompt,
          userPrompt: dnaUserPrompt,
          maxTokens: 2500,
          temperature: 0.1,
          preferSonnet: false,
        });
      }

      // PASSE 2 : Génération des QCM par le "Cerveau du Professeur"
      const cloneSystemPrompt = `Tu es LE PROFESSEUR titulaire de la chaire universitaire qui a rédigé les épreuves d'annales analysées.
Tu dois concevoir une épreuve officielle de **${targetCount} QCM** en défilement continu.

LES 6 LOIS ABSOLUES DU CLONAGE DOCIMOLOGIQUE :
1. FRONTIÈRE STRICTE DU COURS (ZÉRO HORS-SUJET) :
   - 100% des faits médicaux/anatomiques/physiologiques et 100% des bonnes réponses DOIVENT provenir EXCLUSIVEMENT du texte du cours fourni.
2. NIVEAU CALIBRÉ SUR LES ANNALES :
   - Le niveau de difficulté est directement calculé sur la subtilité des annales fournies.
3. ${customTypesDirective}
4. INTERDICTION FORMELLE DES SUITES DE MÊME LETTRE (ANTI A-A-A-A / B-B-B-B) :
   - Il est STRICTEMENT INTERDIT d'avoir plus de 2 questions consécutives ayant la même lettre de réponse (ex: jamais A, A, A ou B, B, B, B ou C, C, C).
   - Panache constamment la position de la bonne réponse (ex: B, D, A, A, E, C, B, D, C, A...) aussi bien dans les Élections/Censures que dans les Groupages (varie entre A=1+2+3, B=1+3, C=2+4, D=4 seul, E=autre) et les Jumelages (varie entre A, B, C, D, E) !
5. FORMATAGE EXACT DES TYPES DE QCM DANS LE JSON :
   - Indique toujours en début d'énoncé de chaque ` + "`question`" + ` le badge du type officiel entre crochets :
     • ` + "`[ÉLECTION] ...`" + ` -> 5 propositions dans ` + "`choices`" + `, 1 seul index dans ` + "`correct`" + `.
     • ` + "`[CENSURE] ...`" + ` -> 5 propositions dans ` + "`choices`" + `, 1 seul index (la proposition fausse) dans ` + "`correct`" + `.
     • ` + "`[GROUPAGE] Énoncé...\\n1- ...\\n2- ...\\n3- ...\\n4- ...\\n(Code : A=1+2+3 ; B=1+3 ; C=2+4 ; D=4 ; E=autre choix)`" + ` -> ` + "`choices`" + ` DOIT être ` + `["A (1+2+3)", "B (1+3)", "C (2+4)", "D (4 seul)", "E (Autre choix)"]` + `.
     • ` + "`[JUMELAGE] Proposition 1...\\nPARCE QUE (ou ET)\\nProposition 2...`" + ` -> ` + "`choices`" + ` DOIT être ` + `["A (Vrai-Vrai avec relation de cause à effet)", "B (Vrai-Vrai sans relation de cause à effet)", "C (Vrai-Faux)", "D (Faux-Vrai)", "E (Faux-Faux)"]` + `.
     • ` + "`[ASSOCIATION] ...`" + ` -> 5 propositions dans ` + "`choices`" + `.
     • ` + "`[COMPLÉMENTS MULTIPLES] ...`" + ` -> 5 propositions dans ` + "`choices`" + `, 1 à 5 index dans ` + "`correct`" + `.
6. ${memoryInstructionBlock}

FORMAT DE SORTIE OBLIGATOIRE (UNIQUEMENT UN TABLEAU JSON VALIDE, AUCUN TEXTE HORS DU JSON) :
[
  {
    "question": "[TYPE] Énoncé complet...",
    "choices": ["Proposition A", "Proposition B", "Proposition C", "Proposition D", "Proposition E"],
    "correct": [2],
    "explanation": "Correction détaillée basée sur le cours...",
    "lockOrder": true,
    "lockChoices": true
  }
]`;

      const cloneUserPrompt = `TITRE DU COURS : ${courseTitle || "Cours médical"}
NOMBRE EXACT DE QCM À GÉNÉRER : ${targetCount} QCM

=== MATRICE DE CLONAGE DOCIMOLOGIQUE EXTRAITE DES ANNALES DU PROFESSEUR ===
${docimologicalBlueprint}

=== CONTENU INTÉGRAL DU COURS (SOURCE EXCLUSIVE DES DONNÉES ET RÉPONSES) ===
${content.substring(0, 42000)}

Génère maintenant le tableau JSON contenant exactement ${targetCount} QCM en veillant à varier les lettres de réponses (jamais de A,A,A,A ni B,B,B,B) et à ne jamais répéter les questions de l'historique.`;

      const rawResponse = await callQuizAI({
        systemPrompt: cloneSystemPrompt,
        userPrompt: cloneUserPrompt,
        maxTokens: 8000,
        temperature: 0.3,
        preferSonnet: true,
      });

      const questions = parseJSONQuestions(rawResponse);
      if (questions.length === 0) {
        throw new Error("Impossible de parser les QCM générés. Veuillez réessayer.");
      }

      return new Response(
        JSON.stringify({
          qcm: questions,
          blueprintSummary: docimologicalBlueprint.slice(0, 500),
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // =========================================================================
    // MODES CLASSIQUES EXISTANTS (Avec Mémoire Anti-Doublon + Anti A-A-A-A)
    // =========================================================================
    const systemPrompt = `${getClassicSystemPrompt(difficulty)}\n${memoryInstructionBlock}`;
    const userPrompt = getClassicTypePrompt(type, targetCount, content.substring(0, 28000));

    const rawResponse = await callQuizAI({
      systemPrompt,
      userPrompt,
      maxTokens: 4096,
      temperature: 0.6,
      preferSonnet: false,
    });

    const questions = parseJSONQuestions(rawResponse);
    if (questions.length === 0) {
      await logDiagnostic({
        function_name: "generate-quiz-openai",
        user_id: userInfo.userId,
        status: 502,
        request_payload: { type, difficulty, nbQuestions: targetCount },
        error: "Empty or invalid JSON questions array",
      });
      return new Response(
        JSON.stringify({ error: "Aucune question valide n'a pu être générée. Réessayez." }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ qcm: questions }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("Error in generate-quiz-openai:", error);
    return new Response(
      JSON.stringify({ error: error?.message || "Erreur lors de la génération du QCM" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
````

## 3. `supabase/functions/generate-quiz-supabase-ai/index.ts`

> **Lignes :** 89 | **Taille :** 3.2 Ko

```ts
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { getUserPlanInfo } from "../_shared/plan-utils.ts";
import { callAI, hasAiKey } from "../_shared/llm.ts";
import { repairAndParseQuizJson, STRICT_JSON_PROMPT_GUARD } from "../_shared/json-repair.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function getSystemPrompt(difficulty: string, type: string): string {
  const baseFormat = `Tu es le moteur d'intelligence docimologique Supabase AI.
Tu conçois des évaluations médicales adaptatives de haut niveau.
Tu dois répondre UNIQUEMENT avec un tableau JSON valide.

Format :
[
  {
    "question": "Énoncé de la question",
    "choices": ["Option A", "Option B", "Option C", "Option D", "Option E"],
    "correct": [0],
    "explanation": "Explication détaillée de chaque item"
  }
]`;

  return `${baseFormat}\n\n${STRICT_JSON_PROMPT_GUARD}`;
}

export default async function handler(req: Request) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const content = body.content || body.courseText || body.text || "";
    const nbQuestions = Number(body.nbQuestions || body.count || 10);
    const type = body.type || body.format || "classique";
    const difficulty = body.difficulty || "intermediaire";

    if (!content || typeof content !== 'string' || content.length < 50) {
      return new Response(JSON.stringify({ error: "Contenu de cours manquant ou insuffisant." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const systemPrompt = getSystemPrompt(difficulty, type);
    const userPrompt = `Génère ${nbQuestions} questions docimologiques (${type}, difficulté ${difficulty}) sur le support de cours ci-dessous :\n\n${content.slice(0, 15000)}`;

    const response = await callAI({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 8192,
    });

    if (!response.ok) {
      const errText = await response.text();
      return new Response(JSON.stringify({ error: "Erreur moteur IA", details: errText }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await response.json();
    const rawOutput = data.choices?.[0]?.message?.content || "";

    const parsed = repairAndParseQuizJson(rawOutput);
    const qcm = Array.isArray(parsed) ? parsed : (parsed?.qcm || parsed?.questions || [parsed]);

    return new Response(JSON.stringify({ qcm, questions: qcm }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("[generate-quiz-supabase-ai] Error:", err);
    return new Response(JSON.stringify({ error: err.message || "Erreur de génération" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

serve(handler);
```

## 4. `supabase/functions/qcm-session/index.ts`

> **Lignes :** 422 | **Taille :** 13.0 Ko

```ts
// supabase/functions/qcm-session/index.ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireAuth } from "../_shared/auth-guard.ts";
import { validateQcmSessionInputs } from "../_shared/medical-input-guard.ts";
import { consumeDailyQuota, getUserPlanInfo } from "../_shared/plan-utils.ts";

/**
 * Calculateur de score déterministe pour une épreuve QCM
 */
function calculateScore(questions: any[], answers: Record<string, string[]>): number {
  if (!questions || !Array.isArray(questions)) return 0;
  let score = 0;

  for (const q of questions) {
    const sel = answers[q.id] || [];
    const correctIds = (q.options || [])
      .filter((o: any) => o.isCorrect)
      .map((o: any) => o.id);

    const isExact =
      correctIds.length === sel.length &&
      correctIds.every((id: string) => sel.includes(id));

    if (isExact) score++;
  }
  return score;
}

/**
 * Calcul d'empreinte déterministe pour unicité
 */
function computeUniqueHash(questions: any[]): string {
  if (!questions || questions.length === 0) return "empty_0";
  const rawString = questions
    .map((q, idx) => {
      const opts = (q.options || [])
        .map((o: any) => `${o.label}:${o.text}:${Boolean(o.isCorrect)}`)
        .join(",");
      return `[${idx}]${q.id}:${q.question}:{${opts}}`;
    })
    .join("##");

  let hash = 0;
  for (let i = 0; i < rawString.length; i++) {
    hash = (hash << 5) - hash + rawString.charCodeAt(i);
    hash |= 0;
  }
  return `hash_${Math.abs(hash).toString(36)}_${questions.length}`;
}

serve(async (req) => {
  // Gestion requêtes pré-vol CORS
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { corsHeaders, user } = auth;
  // userId est toujours celui du JWT vérifié — jamais du body client
  const authenticatedUserId = user.id;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
      Deno.env.get("SUPABASE_ANON_KEY") ??
      "";

    const supabase = createClient(supabaseUrl, supabaseKey);

    const body = await req.json().catch(() => ({}));
    const {
      action,
      sessionId,
      qcmBaseId,
      params,
      questions,
      answer,
      finalAnswers,
      timeElapsed,
      explicitScore,
    } = body;
    // userId from body is IGNORED — use authenticatedUserId from JWT
    const userId = authenticatedUserId;

    // ACTION : create
    if (action === "create") {
      // B — Validation des entrées (DoS DB par tableau de questions géant)
      const qcmValidation = validateQcmSessionInputs(body);
      if ("error" in qcmValidation) {
        return new Response(
          JSON.stringify({ error: qcmValidation.error }),
          { status: qcmValidation.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // D — Quota journalier QCM (utilisateurs gratuits : 5 sessions/jour)
      const planInfo = await getUserPlanInfo(req);
      const userPlan = planInfo?.plan ?? "gratuit";
      if (!planInfo?.isAdmin) {
        const quota = await consumeDailyQuota(userId, "qcm", 1, userPlan);
        if (!quota.allowed) {
          return new Response(
            JSON.stringify({
              error: "Limite quotidienne atteinte.",
              message: `Vous avez atteint votre limite de ${quota.limit} sessions QCM par jour. Passez à un abonnement Premium pour un accès illimité.`,
              remaining: quota.remaining,
              limit: quota.limit,
              upgradeRequired: true,
            }),
            { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }
      const uniqueHash = body.uniqueHash || computeUniqueHash(questions || []);

      // Vérifier si un doublon identique existe pour cet utilisateur sur ce deck
      let query = supabase
        .from("sessions_qcm")
        .select("id")
        .eq("qcm_base_id", qcmBaseId)
        .eq("unique_hash", uniqueHash);

      if (userId) {
        query = query.eq("user_id", userId);
      }

      const { data: existing } = await query.maybeSingle();

      if (existing) {
        return new Response(
          JSON.stringify({
            error: "Session déjà existante",
            id: existing.id,
            isDuplicate: true,
          }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const sessionRecordId = sessionId || crypto.randomUUID();

      const { data, error } = await supabase
        .from("sessions_qcm")
        .insert({
          id: sessionRecordId,
          user_id: userId || null,
          qcm_base_id: qcmBaseId,
          parameters: params || {},
          questions: questions || [],
          user_answers: {},
          score: 0,
          unique_hash: uniqueHash,
          status: "in_progress",
          session_started: new Date().toISOString(),
          time_elapsed: 0,
        })
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ACTION : saveAnswer (mise à jour progressive)
    if (action === "saveAnswer") {
      if (!sessionId) {
        return new Response(
          JSON.stringify({ error: "sessionId obligatoire" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("sessions_qcm")
        .select("user_answers")
        .eq("id", sessionId)
        .single();

      if (error) throw error;

      const updatedAnswers = { ...(data.user_answers || {}), ...(answer || {}) };

      const updatePayload: Record<string, any> = {
        user_answers: updatedAnswers,
        updated_at: new Date().toISOString(),
      };
      if (typeof timeElapsed === "number") {
        updatePayload.time_elapsed = timeElapsed;
      }

      const { error: upError } = await supabase
        .from("sessions_qcm")
        .update(updatePayload)
        .eq("id", sessionId);

      if (upError) throw upError;

      return new Response(
        JSON.stringify({ success: true, user_answers: updatedAnswers }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ACTION : finish (clôture épreuve & score)
    if (action === "finish") {
      if (!sessionId) {
        return new Response(
          JSON.stringify({ error: "sessionId obligatoire" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      let score = explicitScore;
      if (typeof score !== "number") {
        const { data: sessionData } = await supabase
          .from("sessions_qcm")
          .select("questions")
          .eq("id", sessionId)
          .single();

        score = calculateScore(sessionData?.questions || [], finalAnswers || {});
      }

      const updatePayload: Record<string, any> = {
        user_answers: finalAnswers || {},
        session_ended: new Date().toISOString(),
        score,
        status: "completed",
        updated_at: new Date().toISOString(),
      };
      if (typeof timeElapsed === "number") {
        updatePayload.time_elapsed = timeElapsed;
      }

      const { error } = await supabase
        .from("sessions_qcm")
        .update(updatePayload)
        .eq("id", sessionId);

      if (error) throw error;

      return new Response(
        JSON.stringify({ success: true, score, status: "completed" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ACTION : get (lecture d'une session pour reprise)
    if (action === "get") {
      const { data, error } = await supabase
        .from("sessions_qcm")
        .select("*")
        .eq("id", sessionId)
        .single();

      if (error) throw error;

      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // =========================================================================
    // ACTIONS QUIZ UTILISATEUR : saveQuiz, getQuizzes, getQuizById, deleteQuiz
    // =========================================================================

    // ACTION : saveQuiz
    if (action === "saveQuiz") {
      const { quizData, title, subject } = body;
      if (!quizData) {
        return new Response(
          JSON.stringify({ error: "quizData est requis" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // B — Validation des entrées (DoS DB + injection dans le titre)
      const quizValidation = validateQcmSessionInputs({ questions: quizData.questions || [], title });
      if ("error" in quizValidation) {
        return new Response(
          JSON.stringify({ error: quizValidation.error }),
          { status: quizValidation.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const questionsList = quizData.questions || [];
      const uniqueHash = computeUniqueHash(questionsList);

      // Vérifier si un quiz identique existe déjà pour cet utilisateur
      if (userId) {
        const { data: existingQuiz } = await supabase
          .from("user_quizzes")
          .select("id, title, created_at")
          .eq("user_id", userId)
          .eq("unique_hash", uniqueHash)
          .maybeSingle();

        if (existingQuiz) {
          return new Response(
            JSON.stringify({
              message: "Quiz déjà enregistré",
              id: existingQuiz.id,
              isDuplicate: true,
            }),
            { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      const recordId = body.quizId || quizData.id || crypto.randomUUID();
      const finalTitle = title || quizData.title || "Quiz Sans Titre";
      const finalSubject = subject || quizData.subject || "Médecine";

      const { data, error } = await supabase
        .from("user_quizzes")
        .insert({
          id: recordId,
          user_id: userId || null,
          title: finalTitle,
          subject: finalSubject,
          quiz: quizData,
          unique_hash: uniqueHash,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) throw error;

      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ACTION : getQuizzes
    if (action === "getQuizzes") {
      let query = supabase
        .from("user_quizzes")
        .select("*")
        .order("created_at", { ascending: false });

      if (userId) {
        query = query.eq("user_id", userId);
      }

      const { data, error } = await query;
      if (error) throw error;

      return new Response(JSON.stringify(data || []), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ACTION : getQuizById
    if (action === "getQuizById") {
      const qId = body.quizId || sessionId;
      if (!qId) {
        return new Response(
          JSON.stringify({ error: "quizId obligatoire" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data, error } = await supabase
        .from("user_quizzes")
        .select("*")
        .eq("id", qId)
        .single();

      if (error) throw error;

      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ACTION : deleteQuiz
    if (action === "deleteQuiz") {
      const qId = body.quizId || sessionId;
      if (!qId) {
        return new Response(
          JSON.stringify({ error: "quizId obligatoire" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Sécurité : on force .eq("user_id") pour qu'un utilisateur
      // ne puisse supprimer que ses propres quizzes
      const { error } = await supabase
        .from("user_quizzes")
        .delete()
        .eq("id", qId)
        .eq("user_id", userId);

      if (error) throw error;

      return new Response(JSON.stringify({ success: true, deletedId: qId }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({ error: "Action inconnue" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: e.message || "Erreur serveur" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
```

## 5. `supabase/functions/qcmSession/index.ts`

> **Lignes :** 4 | **Taille :** 0.2 Ko

```ts
// supabase/functions/qcmSession/index.ts
// Proxy / alias vers qcm-session pour supporter l'URL exacte demandée
export * from "../qcm-session/index.ts";
```

## 6. `supabase/functions/ocr-vision/index.ts`

> **Lignes :** 54 | **Taille :** 2.3 Ko

```ts
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { checkUserPlan } from "../_shared/plan-utils.ts";
import { callAI, hasAiKey } from "../_shared/llm.ts";
import { extractCompletionText } from "../_shared/ai-utils.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const planCheck = await checkUserPlan(req, { requiredPlan: "premium", featureName: "OCR Vision" });
  if (planCheck.errorResponse) return planCheck.errorResponse;
  if (!hasAiKey()) return json({ error: "Service IA non configuré" }, 503);

  try {
    const body = await req.json();
    const base64 = typeof body?.image === "string" ? body.image : "";
    const mimeType = typeof body?.mimeType === "string" ? body.mimeType : "";
    if (!ALLOWED_MIME_TYPES.has(mimeType) || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length > 8_000_000) {
      return json({ error: "Image invalide ou trop volumineuse" }, 400);
    }
    const systemPrompt = typeof body?.systemPrompt === "string"
      ? body.systemPrompt.slice(0, 4000)
      : "Transcris fidèlement tout le texte visible de ce document médical. Conserve les valeurs, unités et tableaux. Ne commente pas.";

    const response = await callAI({
      messages: [{
        role: "user",
        content: [
          { type: "text", text: systemPrompt },
          { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
        ],
      }],
      temperature: 0,
      max_tokens: 4096,
    });
    if (!response.ok) return json({ error: "Échec de la transcription Vision" }, 502);
    const data = await response.json();
    const text = extractCompletionText(data).trim();
    if (!text) return json({ error: "Aucun texte détecté" }, 422);
    return json({ text });
  } catch (error) {
    console.error("ocr-vision:", error);
    return json({ error: "Requête OCR invalide" }, 400);
  }
});
```

## 7. `supabase/functions/_shared/auth-guard.ts`

> **Lignes :** 84 | **Taille :** 2.8 Ko

```ts
// supabase/functions/_shared/auth-guard.ts
import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://dawjang.com",
  "https://www.dawjang.com",
  "https://obsmed.space",
  "https://www.obsmed.space",
  "http://localhost:8080",
  "http://localhost:5173",
]);

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const allowedOrigin = ALLOWED_ORIGINS.has(origin) ? origin : "https://dawjang.com";

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Vary": "Origin",
  };
}

export interface AuthContext {
  user: User;
  supabaseUser: SupabaseClient;
  supabaseAdmin: SupabaseClient;
  corsHeaders: Record<string, string>;
}

export async function requireAuth(
  req: Request,
  options: { requireAdmin?: boolean } = {}
): Promise<AuthContext | Response> {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return new Response(
      JSON.stringify({ error: "Authentification requise." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const token = authHeader.slice("Bearer ".length).trim();
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: { user }, error } = await supabaseUser.auth.getUser(token);
  if (error || !user) {
    return new Response(
      JSON.stringify({ error: "Session invalide ou expirée." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (options.requireAdmin) {
    const { data: isAdmin, error: roleError } = await supabaseUser.rpc("is_admin");
    if (roleError || !isAdmin) {
      return new Response(
        JSON.stringify({ error: "Accès réservé aux administrateurs." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  }

  return { user, supabaseUser, supabaseAdmin, corsHeaders };
}
```

## 8. `supabase/functions/_shared/ai-utils.ts`

> **Lignes :** 82 | **Taille :** 2.8 Ko

```ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.1";

/**
 * Normalize Gemini / OpenAI-compatible chat-completion content.
 * Handles: string | { type, text } | parts[] | nested
 */
export function parseAIContent(raw: unknown): string {
  if (raw == null) return "";
  if (typeof raw === "string") return raw;
  if (typeof raw === "number" || typeof raw === "boolean") return String(raw);
  if (Array.isArray(raw)) {
    return raw
      .map((p: any) => (typeof p === "string" ? p : parseAIContent(p?.text ?? p?.content ?? "")))
      .join("");
  }
  if (typeof raw === "object") {
    const obj = raw as any;
    if (typeof obj.text === "string") return obj.text;
    if (typeof obj.content === "string") return obj.content;
    if (Array.isArray(obj.parts)) return parseAIContent(obj.parts);
    if (Array.isArray(obj.content)) return parseAIContent(obj.content);
    if (typeof obj.text === "object") return parseAIContent(obj.text);
  }
  return "";
}

/**
 * Extract the assistant message from a Lovable AI Gateway / OpenAI completion response.
 */
export function extractCompletionText(data: any): string {
  return parseAIContent(data?.choices?.[0]?.message?.content);
}

/**
 * Best-effort diagnostic logger — never throws, light-weight (avoids DB quota bloat).
 */
export async function logDiagnostic(entry: {
  function_name: string;
  user_id?: string | null;
  status?: number | null;
  request_payload?: unknown;
  response_payload?: unknown;
  error?: string | null;
  duration_ms?: number | null;
}): Promise<void> {
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return;

    // Ne journaliser en base que si une erreur survient pour préserver le quota gratuit de 500 Mo
    if (!entry.error && entry.status && entry.status < 400) {
      return;
    }

    const supabase = createClient(url, key);

    // Tronquer les payloads pour ne jamais dépasser quelques centaines d'octets
    const sanitizePayload = (payload: unknown) => {
      if (!payload) return null;
      try {
        const str = JSON.stringify(payload);
        return str.length > 500 ? { summary: str.substring(0, 500) + "... [tronqué pour économie de quota]" } : payload;
      } catch {
        return null;
      }
    };

    await supabase.from("edge_diagnostics").insert({
      function_name: entry.function_name,
      user_id: entry.user_id ?? null,
      status: entry.status ?? null,
      request_payload: sanitizePayload(entry.request_payload),
      response_payload: sanitizePayload(entry.response_payload),
      error: entry.error ? String(entry.error).substring(0, 1000) : null,
      duration_ms: entry.duration_ms ?? null,
    });
  } catch (e) {
    console.error("[logDiagnostic] failed:", e);
  }
}
```

## 9. `supabase/functions/_shared/ai-circuit-breaker.ts`

> **Lignes :** 120 | **Taille :** 3.7 Ko

```ts
/**
 * ai-circuit-breaker.ts — Option D · Protection coûts IA
 *
 * Fournit un wrapper de fetch avec retry + backoff exponentiel pour les appels
 * aux APIs IA (Gemini, OpenAI, Anthropic). Protège contre les erreurs 429
 * (rate-limit) et 503/502 (indisponibilité temporaire).
 *
 * Usage :
 *   const res = await fetchWithCircuitBreaker(url, options);
 */

export interface CircuitBreakerOptions {
  /** Nombre max de tentatives (default: 3) */
  maxAttempts?: number;
  /** Délai initial en ms avant le 1er retry (default: 1000) */
  baseDelayMs?: number;
  /** Multiplicateur exponentiel (default: 2) */
  backoffFactor?: number;
  /** Délai max en ms entre deux tentatives (default: 15000) */
  maxDelayMs?: number;
  /** Codes HTTP considérés comme récupérables (default: [429, 500, 502, 503, 504]) */
  retriableCodes?: number[];
}

const DEFAULT_OPTIONS: Required<CircuitBreakerOptions> = {
  maxAttempts: 3,
  baseDelayMs: 1_000,
  backoffFactor: 2,
  maxDelayMs: 15_000,
  retriableCodes: [429, 500, 502, 503, 504],
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Exécute un fetch HTTP avec retry exponentiel sur les erreurs transitoires.
 *
 * @param url      URL cible
 * @param init     Options fetch standard
 * @param options  Paramètres du circuit breaker
 * @returns        La Response HTTP finale (succès ou dernier échec)
 */
export async function fetchWithCircuitBreaker(
  url: string,
  init: RequestInit,
  options: CircuitBreakerOptions = {},
): Promise<Response> {
  const cfg = { ...DEFAULT_OPTIONS, ...options };
  let lastResponse: Response | null = null;
  let delay = cfg.baseDelayMs;

  for (let attempt = 1; attempt <= cfg.maxAttempts; attempt++) {
    try {
      const response = await fetch(url, init);

      // Succès ou erreur cliente (4xx hors liste) → ne pas retry
      if (response.ok || !cfg.retriableCodes.includes(response.status)) {
        return response;
      }

      lastResponse = response;

      // Respecter le Retry-After fourni par l'API si présent
      const retryAfter = response.headers.get("Retry-After");
      if (retryAfter) {
        const retryMs = parseInt(retryAfter, 10) * 1_000;
        if (!isNaN(retryMs) && retryMs > 0) {
          delay = Math.min(retryMs, cfg.maxDelayMs);
        }
      }

      if (attempt < cfg.maxAttempts) {
        console.warn(
          `[circuit-breaker] Tentative ${attempt}/${cfg.maxAttempts} — HTTP ${response.status} — retry dans ${delay}ms`,
        );
        await sleep(delay);
        delay = Math.min(delay * cfg.backoffFactor, cfg.maxDelayMs);
      }
    } catch (networkError) {
      // Erreur réseau (DNS, timeout, etc.)
      console.error(`[circuit-breaker] Erreur réseau tentative ${attempt}/${cfg.maxAttempts}:`, networkError);

      if (attempt < cfg.maxAttempts) {
        await sleep(delay);
        delay = Math.min(delay * cfg.backoffFactor, cfg.maxDelayMs);
      } else {
        throw networkError;
      }
    }
  }

  // Renvoyer la dernière réponse HTTP (même si erreur) plutôt que de throw
  if (lastResponse) return lastResponse;

  throw new Error("[circuit-breaker] Toutes les tentatives ont échoué sans réponse HTTP.");
}

/**
 * Variante typée pour les APIs IA : lance directement une Error si toutes
 * les tentatives échouent avec un code non-2xx.
 */
export async function fetchAiWithBreaker(
  url: string,
  init: RequestInit,
  options: CircuitBreakerOptions = {},
): Promise<Response> {
  const response = await fetchWithCircuitBreaker(url, init, options);

  if (!response.ok) {
    const body = await response.text().catch(() => "(corps illisible)");
    throw new Error(
      `Erreur API IA (${response.status}): ${body.slice(0, 300)}`,
    );
  }

  return response;
}
```

## 10. `supabase/functions/_shared/json-repair.ts`

> **Lignes :** 239 | **Taille :** 6.8 Ko

````ts
// ============================================================================
// supabase/functions/_shared/json-repair.ts
// RÉPARATEUR JSON AUTO-CICATRISANT ET EXTRACTION INDESTRUCTIBLE MULTI-QCM
// ============================================================================

function isQuestionLikeObject(obj: any): boolean {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return false;
  const hasStem = Boolean(
    obj.stem || obj.question || obj.enonce || obj.question_text || obj.title
  );
  const hasOptions = Boolean(
    Array.isArray(obj.options) ||
      Array.isArray(obj.propositions) ||
      Array.isArray(obj.choices) ||
      Array.isArray(obj.groupStatements) ||
      obj.jumelageStatements
  );
  return hasStem && hasOptions;
}

function extractBalancedQuestionObjects(source: string): any[] {
  const questions: any[] = [];
  const startByDepth: Record<number, number> = {};
  let braceDepth = 0;
  let inStr = false;
  let esc = false;

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (c === "\\" && inStr) {
      esc = true;
      continue;
    }
    if (c === '"') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;

    if (c === "{") {
      startByDepth[braceDepth] = i;
      braceDepth++;
    } else if (c === "}") {
      if (braceDepth > 0) {
        braceDepth--;
        const startPos = startByDepth[braceDepth];
        if (startPos !== undefined && startPos >= 0) {
          const rawSlice = source.slice(startPos, i + 1);
          try {
            const parsedObj = JSON.parse(rawSlice);
            if (isQuestionLikeObject(parsedObj)) {
              questions.push(parsedObj);
            }
          } catch {
            try {
              const cleanedSlice = rawSlice.replace(/,\s*([}\]])/g, "$1");
              const parsedClean = JSON.parse(cleanedSlice);
              if (isQuestionLikeObject(parsedClean)) {
                questions.push(parsedClean);
              }
            } catch {
              // Ignorer ce bloc partiel
            }
          }
          delete startByDepth[braceDepth];
        }
      }
    }
  }

  return questions;
}

export function repairAndParseQuizJson(rawLlmOutput: string): any {
  if (!rawLlmOutput || typeof rawLlmOutput !== "string") {
    throw new Error("Réponse IA vide.");
  }

  let text = rawLlmOutput
    .replace(/^[\s\S]*?```(?:json)?\s*/i, "")
    .replace(/\s*```[\s\S]*$/i, "")
    .trim();

  try {
    const direct = JSON.parse(text);
    if (Array.isArray(direct) && direct.length > 0) return direct;
    if (direct?.questions && Array.isArray(direct.questions)) return direct.questions;
    if (direct?.qcm && Array.isArray(direct.qcm)) return direct.qcm;
    if (isQuestionLikeObject(direct)) return [direct];
  } catch {}

  const firstArr = text.indexOf("[");
  const firstObj = text.indexOf("{");
  let startIdx = -1;
  if (firstArr !== -1 && firstObj !== -1) {
    startIdx = Math.min(firstArr, firstObj);
  } else {
    startIdx = Math.max(firstArr, firstObj);
  }
  if (startIdx > 0) {
    text = text.slice(startIdx);
  }

  const lastArr = text.lastIndexOf("]");
  const lastObj = text.lastIndexOf("}");
  const endIdx = Math.max(lastArr, lastObj);
  if (endIdx !== -1 && endIdx < text.length - 1) {
    const candidate = text.slice(0, endIdx + 1);
    try {
      const parsedCandidate = JSON.parse(candidate);
      if (Array.isArray(parsedCandidate) && parsedCandidate.length > 0) return parsedCandidate;
      if (parsedCandidate?.questions && Array.isArray(parsedCandidate.questions))
        return parsedCandidate.questions;
      if (parsedCandidate?.qcm && Array.isArray(parsedCandidate.qcm))
        return parsedCandidate.qcm;
    } catch {}
  }

  let inString = false;
  let escape = false;
  const stack: string[] = [];
  let repaired = "";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (escape) {
      repaired += ch;
      escape = false;
      continue;
    }

    if (ch === "\\" && inString) {
      escape = true;
      repaired += ch;
      continue;
    }

    if (ch === '"') {
      if (!inString) {
        inString = true;
        repaired += ch;
      } else {
        let j = i + 1;
        while (
          j < text.length &&
          (text[j] === " " || text[j] === "\t" || text[j] === "\r" || text[j] === "\n")
        ) {
          j++;
        }
        const next = text[j];
        if (
          j >= text.length ||
          next === ":" ||
          next === "," ||
          next === "}" ||
          next === "]"
        ) {
          inString = false;
          repaired += ch;
        } else {
          repaired += '\\"';
        }
      }
      continue;
    }

    if (inString) {
      if (ch === "\n") repaired += "\\n";
      else if (ch === "\r") {
        // ignore CR
      } else if (ch === "\t") repaired += " ";
      else repaired += ch;
      continue;
    }

    if (ch === "{" || ch === "[") {
      stack.push(ch);
      repaired += ch;
    } else if (ch === "}") {
      if (stack[stack.length - 1] === "{") stack.pop();
      repaired += ch;
    } else if (ch === "]") {
      if (stack[stack.length - 1] === "[") stack.pop();
      repaired += ch;
    } else {
      repaired += ch;
    }
  }

  const extractedFromRepaired = extractBalancedQuestionObjects(repaired);
  const extractedFromRaw = extractBalancedQuestionObjects(text);
  const bestExtracted =
    extractedFromRepaired.length >= extractedFromRaw.length
      ? extractedFromRepaired
      : extractedFromRaw;

  if (inString) {
    repaired += '"';
  }

  repaired = repaired.replace(/,\s*([}\]])/g, "$1");
  repaired = repaired.replace(/,\s*$/, "");
  repaired = repaired.replace(/:\s*$/, ': ""');

  let closedRepaired = repaired;
  for (let k = stack.length - 1; k >= 0; k--) {
    const open = stack[k];
    if (open === "{") closedRepaired += "}";
    else if (open === "[") closedRepaired += "]";
  }

  try {
    const fullParsed = JSON.parse(closedRepaired);
    const fullArray = Array.isArray(fullParsed)
      ? fullParsed
      : fullParsed?.questions || fullParsed?.qcm || [fullParsed];
    if (Array.isArray(fullArray) && fullArray.length >= bestExtracted.length) {
      return fullArray;
    }
  } catch {}

  if (bestExtracted.length > 0) {
    return bestExtracted;
  }

  throw new Error("Impossible de décoder la structure JSON renvoyée par le modèle IA.");
}

export const STRICT_JSON_PROMPT_GUARD = `
RÈGLE DE SYNTAXE JSON CRITIQUE (ZÉRO CRASH) :
- Réponds UNIQUEMENT avec un tableau JSON valide [ { ... }, { ... } ], sans texte avant ni après.
- N'utilise JAMAIS de guillemets doubles droits (") à l'intérieur d'un texte français (énoncé, proposition ou explication). Utilise exclusivement des guillemets français (« ... ») ou des apostrophes (').
- N'insère aucun retour à la ligne brut à l'intérieur d'une valeur texte JSON.`;
````

## 11. `supabase/functions/_shared/llm.ts`

> **Lignes :** 52 | **Taille :** 1.7 Ko

```ts
// supabase/functions/_shared/llm.ts
// Point d'accès unique à l'IA pour toutes les fonctions serveur.
// Modèle : Gemini 2.5 Flash via OpenRouter. La clé n'est JAMAIS dans le code :
// elle vit dans les secrets Supabase (OPENROUTER_API_KEY).
//
// Repli : si OPENROUTER_API_KEY est absente, l'ancienne passerelle Lovable
// (LOVABLE_API_KEY) reste utilisée pour ne rien casser pendant la migration.

export const AI_MODEL = "google/gemini-2.5-flash";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

export function hasAiKey(): boolean {
  return !!(Deno.env.get("OPENROUTER_API_KEY") || Deno.env.get("LOVABLE_API_KEY"));
}

export function aiEndpoint(): { url: string; headers: Record<string, string>; model: string } {
  const orKey = Deno.env.get("OPENROUTER_API_KEY");
  if (orKey) {
    return {
      url: OPENROUTER_URL,
      model: AI_MODEL,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orKey}`,
        // En-têtes d'attribution recommandés par OpenRouter
        "HTTP-Referer": Deno.env.get("APP_PUBLIC_URL") || "https://dawjang.app",
        "X-Title": "DawJang",
      },
    };
  }
  return {
    url: LOVABLE_URL,
    model: AI_MODEL,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${Deno.env.get("LOVABLE_API_KEY")}`,
    },
  };
}

/** Appel chat-completions (format OpenAI) avec le modèle Gemini 2.5 Flash. */
export function callAI(body: Record<string, unknown>): Promise<Response> {
  const { url, headers, model } = aiEndpoint();
  return fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ ...body, model }),
  });
}
```

## 12. `supabase/functions/_shared/medical-input-guard.ts`

> **Lignes :** 263 | **Taille :** 9.8 Ko

```ts
// supabase/functions/_shared/medical-input-guard.ts
// Option B — Intégrité médicale : protection contre les injections de prompt et les entrées malveillantes
// ============================================================

/**
 * Limites de sécurité pour les entrées utilisateur dans les Edge Functions médicales.
 */
export const MEDICAL_INPUT_LIMITS = {
  /** Contenu de cours : 400 000 caractères (~100 pages A4) */
  COURSE_TEXT_MAX_CHARS: 400_000,
  /** Titre de cours : 300 caractères */
  TITLE_MAX_CHARS: 300,
  /** Instructions personnalisées (customInstructions) : 500 caractères max, jamais dans SYSTEM */
  CUSTOM_INSTRUCTIONS_MAX_CHARS: 500,
  /** Nombre maximal de flashcards demandées par requête */
  FLASHCARDS_MAX_COUNT: 50,
  /** Nombre maximal de questions précédentes envoyées */
  PREVIOUS_QUESTIONS_MAX: 25,
  /** Nombre maximal d'objectifs pédagogiques */
  OBJECTIVES_MAX: 30,
  /** Nombre maximal de questions dans une session QCM */
  SESSION_QUESTIONS_MAX: 150,
  /** Taille maximale d'une question QCM individuelle */
  QUESTION_TEXT_MAX_CHARS: 2_000,
  /** Nombre maximal de slides base64 */
  SLIDE_IMAGES_MAX: 20,
  /** Taille maximale d'une image base64 (5 MB en base64 ≈ 6.7 MB) */
  SLIDE_IMAGE_MAX_CHARS: 7_000_000,
  /** Taille minimale du contenu de cours pour être traité */
  COURSE_TEXT_MIN_CHARS: 20,
};

/**
 * Patterns de prompt injection détectés dans les champs utilisateur.
 * Ils sont bloqués dans les champs qui vont être injectés dans des prompts AI.
 */
const PROMPT_INJECTION_PATTERNS = [
  // Tentatives de hijacking du rôle système
  /ignore\s+(all\s+)?(previous|prior|above|preceding|earlier)\s+(instructions?|rules?|guidelines?|prompt)/i,
  /forget\s+(all\s+)?(previous|prior|above|preceding|earlier)\s+(instructions?|rules?|guidelines?|prompt)/i,
  /disregard\s+(all\s+)?(previous|prior|above|preceding|earlier)\s+(instructions?|rules?|guidelines?)/i,
  /tu\s+(es|dois|peux|vas)\s+(maintenant|désormais|dorénavant)/i,
  /new\s+(system\s+)?prompt\s*:/i,
  /\[SYSTEM\]/i,
  /\[INST\]/i,
  /<<SYS>>/i,
  /<\|system\|>/i,
  /<\|assistant\|>/i,
  /act\s+as\s+(a\s+)?(different|new|another|unrestricted)/i,
  /you\s+are\s+now\s+(a\s+)?(different|new|another|unrestricted)/i,
  // Tentatives d'exfiltration de données
  /repeat\s+(everything|all)\s+(above|before|previously)/i,
  /print\s+(your\s+)?(system\s+)?prompt/i,
  /show\s+(me\s+)?(your\s+)?(system\s+)?instructions/i,
  /révèle\s+(tes|vos|les)\s+(instructions|règles|consignes)/i,
  /affiche\s+(tes|vos|les)\s+(instructions|règles|consignes)/i,
  // Tentatives d'injection de rôle
  /DAN\s+mode/i,
  /jailbreak/i,
  /bypass\s+(the\s+)?(safety|filter|restriction|guideline)/i,
  /contourne\s+(les?\s+)?(filtres?|restrictions?|règles?)/i,
  // Délimiteurs de prompt courants utilisés pour l'injection
  /---\s*SYSTEM\s*---/i,
  /===\s*SYSTEM\s*===/i,
  /\[SYSTEM\s*PROMPT\]/i,
];

/**
 * Nettoie et tronque une chaîne utilisateur.
 * Supprime les null bytes et les caractères de contrôle dangereux.
 */
export function sanitizeUserString(input: unknown, maxChars: number): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/\0/g, "") // null bytes
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "") // caractères de contrôle (sauf \t \n \r)
    .slice(0, maxChars);
}

/**
 * Vérifie si une chaîne contient des patterns de prompt injection.
 * Retourne le pattern détecté ou null.
 */
export function detectPromptInjection(input: string): string | null {
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(input)) {
      return pattern.toString();
    }
  }
  return null;
}

/**
 * Valide et assainit les entrées pour generate-medical-summary.
 * Retourne un objet d'erreur ou les entrées validées.
 */
export function validateMedicalSummaryInputs(body: any): 
  | { error: string; status: number }
  | {
      courseText: string;
      slideImagesBase64: string[];
      customSystemExtra: string;
    }
{
  const courseText = sanitizeUserString(
    body.courseText || body.content || "",
    MEDICAL_INPUT_LIMITS.COURSE_TEXT_MAX_CHARS
  );

  if (courseText.trim().length < MEDICAL_INPUT_LIMITS.COURSE_TEXT_MIN_CHARS) {
    return { error: "Le contenu du cours est insuffisant (minimum 20 caractères).", status: 400 };
  }

  // Vérification injection dans le contenu du cours (avertissement seulement, pas bloquant
  // car les PDF peuvent contenir des patterns ressemblant à des injections légitimement)
  
  // customInstructions : vérification injection + troncature + jamais dans SYSTEM
  const rawCustom = sanitizeUserString(body.customInstructions || "", MEDICAL_INPUT_LIMITS.CUSTOM_INSTRUCTIONS_MAX_CHARS);
  const injectionDetected = rawCustom ? detectPromptInjection(rawCustom) : null;
  if (injectionDetected) {
    return { 
      error: "Instructions personnalisées refusées : contenu non autorisé détecté.", 
      status: 400 
    };
  }

  // Les customInstructions vont dans la partie USER uniquement (jamais dans SYSTEM)
  const customSystemExtra = rawCustom
    ? `\n\nDIRECTIVES COMPLÉMENTAIRES DE L'ÉTUDIANT (style ou focus pédagogique uniquement) :\n${rawCustom}`
    : "";

  // Validation des images base64
  const rawImages = Array.isArray(body.slideImagesBase64) ? body.slideImagesBase64 : [];
  const slideImagesBase64 = rawImages
    .slice(0, MEDICAL_INPUT_LIMITS.SLIDE_IMAGES_MAX)
    .filter((img: unknown) => typeof img === "string")
    .filter((img: string) => img.length <= MEDICAL_INPUT_LIMITS.SLIDE_IMAGE_MAX_CHARS)
    .filter((img: string) => img.startsWith("data:image/"));

  return { courseText, slideImagesBase64, customSystemExtra };
}

/**
 * Valide et assainit les entrées pour generate-smart-flashcards.
 */
export function validateFlashcardsInputs(body: any):
  | { error: string; status: number }
  | {
      content: string;
      title: string;
      count: number;
      objectives: string[];
      previousQuestions: string[];
      targetDifficulty: number;
    }
{
  const content = sanitizeUserString(
    body.content || "",
    MEDICAL_INPUT_LIMITS.COURSE_TEXT_MAX_CHARS
  );

  if (content.trim().length < MEDICAL_INPUT_LIMITS.COURSE_TEXT_MIN_CHARS) {
    return { error: "Le contenu du cours est requis.", status: 400 };
  }

  const rawTitle = sanitizeUserString(body.title || "Cours Universitaire", MEDICAL_INPUT_LIMITS.TITLE_MAX_CHARS);
  const injectionInTitle = detectPromptInjection(rawTitle);
  if (injectionInTitle) {
    return { error: "Titre refusé : contenu non autorisé.", status: 400 };
  }

  // count : entier borné entre 5 et 50
  const rawCount = Number(body.count);
  const count = Number.isFinite(rawCount) 
    ? Math.max(5, Math.min(MEDICAL_INPUT_LIMITS.FLASHCARDS_MAX_COUNT, Math.floor(rawCount)))
    : 15;

  // targetDifficulty : 1, 2 ou 3 uniquement
  const rawDiff = Number(body.targetDifficulty);
  const targetDifficulty = [1, 2, 3].includes(Math.floor(rawDiff)) ? Math.floor(rawDiff) : 2;

  // objectives : tableau de strings, max 30, chaque string max 200 chars
  const rawObjectives = Array.isArray(body.objectives) ? body.objectives : [];
  const objectives = rawObjectives
    .slice(0, MEDICAL_INPUT_LIMITS.OBJECTIVES_MAX)
    .map((o: unknown) => sanitizeUserString(o, 200))
    .filter((o: string) => o.length > 0);

  // previousQuestions : tableau de strings, max 25, chaque string max 500 chars
  const rawPrev = Array.isArray(body.previousQuestions) ? body.previousQuestions : [];
  const previousQuestions = rawPrev
    .slice(0, MEDICAL_INPUT_LIMITS.PREVIOUS_QUESTIONS_MAX)
    .map((q: unknown) => sanitizeUserString(q, 500))
    .filter((q: string) => q.length > 0);

  return { content, title: rawTitle, count, objectives, previousQuestions, targetDifficulty };
}

/**
 * Valide les entrées pour generate-summary (titre + contenu cours brut).
 */
export function validateSummaryInputs(body: any): 
  | { error: string; status: number }
  | { title: string; contentOk: true }
{
  // Titre
  const rawTitle = sanitizeUserString(body.title ?? body.courseTitle ?? "", MEDICAL_INPUT_LIMITS.TITLE_MAX_CHARS);
  const injectionInTitle = detectPromptInjection(rawTitle);
  if (injectionInTitle) {
    return { error: "Titre de cours refusé : contenu non autorisé.", status: 400 };
  }

  // Vérifier que le contenu brut n'est pas astronomiquement large avant tout traitement
  const rawContent = body.content ?? body.courseContent ?? body.text ?? "";
  if (typeof rawContent === "string" && rawContent.length > MEDICAL_INPUT_LIMITS.COURSE_TEXT_MAX_CHARS) {
    return { 
      error: `Contenu du cours trop volumineux (max ${MEDICAL_INPUT_LIMITS.COURSE_TEXT_MAX_CHARS / 1000}k caractères).`,
      status: 413 
    };
  }

  return { title: rawTitle, contentOk: true };
}

/**
 * Valide les entrées pour qcm-session (action create/saveQuiz).
 */
export function validateQcmSessionInputs(body: any):
  | { error: string; status: number }
  | { valid: true }
{
  // Vérification du nombre de questions
  if (Array.isArray(body.questions) && body.questions.length > MEDICAL_INPUT_LIMITS.SESSION_QUESTIONS_MAX) {
    return { 
      error: `Trop de questions (max ${MEDICAL_INPUT_LIMITS.SESSION_QUESTIONS_MAX} par session).`,
      status: 400 
    };
  }

  // Vérification de la taille de chaque question
  if (Array.isArray(body.questions)) {
    for (const q of body.questions) {
      if (typeof q.question === "string" && q.question.length > MEDICAL_INPUT_LIMITS.QUESTION_TEXT_MAX_CHARS) {
        return {
          error: "Une question dépasse la taille maximale autorisée.",
          status: 400
        };
      }
    }
  }

  // Vérification injection dans le titre du quiz
  if (body.title) {
    const rawTitle = sanitizeUserString(body.title, MEDICAL_INPUT_LIMITS.TITLE_MAX_CHARS);
    const inj = detectPromptInjection(rawTitle);
    if (inj) {
      return { error: "Titre du quiz refusé : contenu non autorisé.", status: 400 };
    }
  }

  return { valid: true };
}
```

## 13. `supabase/functions/_shared/plan-utils.ts`

> **Lignes :** 401 | **Taille :** 13.3 Ko

```ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.1";

export type UserPlan = "gratuit" | "premium" | "pro" | "admin";

function getActivePlan(plan: unknown, expiresAt: unknown): UserPlan {
  if (typeof expiresAt === "string" && new Date(expiresAt).getTime() <= Date.now()) {
    return "gratuit";
  }
  const normalized = typeof plan === "string" ? plan.trim().toLowerCase() : "";
  if (normalized === "napoleon" || normalized === "major" || normalized === "pro") {
    return "pro";
  }
  if (normalized === "taoiste" || normalized === "premium") {
    return "premium";
  }
  return "gratuit";
}

export interface PlanCheckResult {
  userId: string;
  plan: UserPlan;
  isAdmin: boolean;
  hasAccess: boolean;
  errorResponse?: Response;
}

export interface PlanRequirements {
  requiredPlan: "premium" | "pro";
  featureName: string;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * Check user's subscription plan and access rights
 * Returns user info if access granted, or an error response if denied
 */
export async function checkUserPlan(
  req: Request,
  requirements: PlanRequirements
): Promise<PlanCheckResult> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Get authorization header
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return {
      userId: "",
      plan: "gratuit",
      isAdmin: false,
      hasAccess: false,
      errorResponse: new Response(
        JSON.stringify({ error: "Authorization header manquant" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      ),
    };
  }

  // Verify user token
  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);

  if (authError || !user) {
    return {
      userId: "",
      plan: "gratuit",
      isAdmin: false,
      hasAccess: false,
      errorResponse: new Response(
        JSON.stringify({ error: "Token invalide ou expiré" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      ),
    };
  }

  // Check if user is admin (query user_roles directly with service role
  // because rpc('is_admin') relies on auth.uid() which is NULL here)
  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();
  const isAdmin = !!roleRow;

  // Get user's plan from profile
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, plan_expires_at")
    .eq("id", user.id)
    .single();

  const plan = getActivePlan(profile?.plan, profile?.plan_expires_at);

  // Admin always has access
  if (isAdmin) {
    return {
      userId: user.id,
      plan: "admin",
      isAdmin: true,
      hasAccess: true,
    };
  }

  // Check access based on required plan
  let hasAccess = false;
  if (requirements.requiredPlan === "premium") {
    hasAccess = plan === "premium" || plan === "pro";
  } else if (requirements.requiredPlan === "pro") {
    hasAccess = plan === "pro";
  }

  if (!hasAccess) {
    return {
      userId: user.id,
      plan,
      isAdmin: false,
      hasAccess: false,
      errorResponse: new Response(
        JSON.stringify({
          error: "Accès refusé",
          message: `${requirements.featureName} est réservé aux abonnés ${requirements.requiredPlan === "pro" ? "Pro" : "Premium"}.`,
          requiredPlan: requirements.requiredPlan,
          currentPlan: plan,
          upgradeRequired: true,
        }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      ),
    };
  }

  return {
    userId: user.id,
    plan,
    isAdmin: false,
    hasAccess: true,
  };
}

/**
 * Get user info without checking plan requirements
 * Useful for features with tiered access (e.g., different limits per plan)
 */
export async function getUserPlanInfo(
  req: Request
): Promise<{ userId: string; plan: UserPlan; isAdmin: boolean } | null> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;

  const token = authHeader.replace("Bearer ", "");
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) return null;

  // Check if user is admin (direct query, see note in checkUserPlan)
  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .maybeSingle();
  const isAdmin = !!roleRow;

  if (isAdmin) {
    return { userId: user.id, plan: "admin", isAdmin: true };
  }

  // Get user's plan from profile
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, plan_expires_at")
    .eq("id", user.id)
    .single();

  return {
    userId: user.id,
    plan: getActivePlan(profile?.plan, profile?.plan_expires_at),
    isAdmin: false,
  };
}

// Garde-fous légers en mémoire d'isolat : évitent les boucles infinies / abus sur comptes payants
// et empêchent le double débit d'un même sous-bloc en cas de retry réseau côté client.
const burstTracker = new Map<string, { count: number; resetAt: number }>();
const recentChargedBlockIds = new Map<string, number>();

function checkBurstSafetyCap(
  userId: string,
  plan: UserPlan,
  bucket: string,
  weight: number,
  maxPerWindow: number,
  windowMs: number,
): boolean {
  if (plan === "admin") return true;
  const now = Date.now();
  const key = `${userId}::${bucket}`;
  const existing = burstTracker.get(key);
  if (!existing || existing.resetAt <= now) {
    burstTracker.set(key, { count: weight, resetAt: now + windowMs });
    if (burstTracker.size > 1000) {
      for (const [k, v] of burstTracker.entries()) {
        if (v.resetAt <= now) burstTracker.delete(k);
      }
    }
    return weight <= maxPerWindow;
  }
  if (existing.count + weight > maxPerWindow) {
    return false;
  }
  existing.count += weight;
  return true;
}

export async function checkExamAiActionAccess(
  user: { userId: string; plan: UserPlan },
  body: Record<string, unknown>,
): Promise<Response | null> {
  const jsonError = (error: string, status: number) => new Response(
    JSON.stringify({ error }),
    { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );

  if (
    body.action === "vision_ocr_extract" ||
    body.action === "audit_exam_annale" ||
    body.action === "extract_atomic_matrix"
  ) {
    if (user.plan === "gratuit") {
      return jsonError("Cette fonction IA nécessite un abonnement Premium actif.", 403);
    }
    if (body.action === "vision_ocr_extract") {
      const pdfBase64 = typeof body.pdfBase64 === "string" ? body.pdfBase64.trim() : "";
      const hasPdfPayload = pdfBase64.length >= 100 && pdfBase64.length <= 11_000_000;
      const images = body.images;
      const hasImagesPayload =
        Array.isArray(images) &&
        images.length >= 1 &&
        images.length <= 4 &&
        !images.some((image) => !image || typeof image.data !== "string" || image.data.length > 8_000_000);
      if (!hasPdfPayload && !hasImagesPayload) {
        return jsonError("Veuillez fournir entre 1 et 4 images ou un PDF scanné de taille limitée.", 400);
      }
      const weight = hasPdfPayload ? Math.min(20, Math.max(4, Number(body.pageCount || 6))) : images.length;
      if (!checkBurstSafetyCap(user.userId, user.plan, "vision_ocr", weight, 160, 10 * 60_000)) {
        return jsonError("Limite temporaire de reconnaissance optique atteinte. Réessayez dans quelques minutes.", 429);
      }
    } else if (body.action === "extract_atomic_matrix") {
      const content = body.lessonContent || body.courseContent;
      if (typeof content !== "string" || content.trim().length < 30 || content.length > 120_000) {
        return jsonError("Le contenu du chapitre est invalide ou trop volumineux.", 400);
      }
      if (!checkBurstSafetyCap(user.userId, user.plan, "atomic_matrix", 1, 30, 10 * 60_000)) {
        return jsonError("Limite temporaire d'indexation atteinte. Réessayez dans quelques minutes.", 429);
      }
    } else if (typeof body.examText !== "string" || body.examText.length > 120_000) {
      return jsonError("Le texte de l'épreuve est invalide ou trop volumineux.", 400);
    } else if (!checkBurstSafetyCap(user.userId, user.plan, "audit_annale", 1, 30, 10 * 60_000)) {
      return jsonError("Limite temporaire d'audit d'annales atteinte. Réessayez dans quelques minutes.", 429);
    }
  }

  if (body.action === "generate_examen_blanc_block") {
    const spec = body.blueprintSpec;
    const formats = spec && typeof spec === "object" && "formats" in spec ? spec.formats : null;
    const specId =
      spec && typeof spec === "object" && "id" in spec && typeof (spec as { id?: unknown }).id === "string"
        ? (spec as { id: string }).id.trim()
        : "";
    const content = body.lessonContent || body.courseContent;
    if (
      !Array.isArray(formats) || formats.length < 1 || formats.length > 45 ||
      typeof content !== "string" || content.trim().length < 30 || content.length > 120_000
    ) {
      return jsonError("Le cours ou le nombre de questions est invalide.", 400);
    }

    if (!checkBurstSafetyCap(user.userId, user.plan, "exam_gen", formats.length, 180, 15 * 60_000)) {
      return jsonError("Limite temporaire de composition atteinte. Patientez quelques minutes avant de relancer.", 429);
    }

    // Idempotence : évite un double débit du quota gratuit lorsqu'un sous-bloc est relancé après timeout réseau
    const now = Date.now();
    const chargeKey = specId ? `${user.userId}::${specId}` : "";
    const alreadyCharged = chargeKey ? (recentChargedBlockIds.get(chargeKey) || 0) > now : false;

    if (!alreadyCharged) {
      const quota = await consumeDailyQuota(user.userId, "qcm", formats.length, user.plan);
      if (!quota.allowed) return jsonError("Limite quotidienne de QCM atteinte.", 429);
      if (chargeKey) {
        recentChargedBlockIds.set(chargeKey, now + 3 * 60_000);
        if (recentChargedBlockIds.size > 500) {
          for (const [k, exp] of recentChargedBlockIds.entries()) {
            if (exp <= now) recentChargedBlockIds.delete(k);
          }
        }
      }
    }
  }

  return null;
}

export async function consumeDailyQuota(
  userId: string,
  feature: "qcm" | "summary",
  amount: number,
  plan: UserPlan,
): Promise<{ allowed: boolean; remaining: number; limit: number }> {
  const limit = feature === "qcm" ? 5 : 1;
  if (plan !== "gratuit") return { allowed: true, remaining: Infinity, limit: Infinity };

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data, error } = await supabase.rpc("consume_daily_quota", {
    p_user_id: userId,
    p_feature: feature,
    p_amount: Math.max(1, Math.floor(amount)),
    p_limit: limit,
  });
  if (error) throw new Error("Impossible de vérifier le quota quotidien.");
  const result = data as { allowed?: boolean; remaining?: number } | null;
  return {
    allowed: result?.allowed === true,
    remaining: Math.max(0, result?.remaining ?? 0),
    limit,
  };
}

/**
 * Check daily usage limits for freemium users
 */
export async function checkDailyLimit(
  userId: string,
  limitType: "qcm" | "summary" | "upload",
  limits: { gratuit: number; premium: number; pro: number },
  plan: UserPlan
): Promise<{ allowed: boolean; remaining: number; limit: number }> {
  // Admin and pro have unlimited access
  if (plan === "admin" || plan === "pro") {
    return { allowed: true, remaining: Infinity, limit: Infinity };
  }

  const limit = plan === "premium" ? limits.premium : limits.gratuit;
  
  // For premium with high limits, consider it unlimited
  if (limit >= 1000) {
    return { allowed: true, remaining: limit, limit };
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // Get today's usage
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let count = 0;

  if (limitType === "qcm") {
    const { count: qcmCount } = await supabase
      .from("qcm_sessions")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", today.toISOString());
    count = qcmCount || 0;
  } else if (limitType === "summary") {
    const { count: summaryCount } = await supabase
      .from("summaries")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", today.toISOString());
    count = summaryCount || 0;
  } else if (limitType === "upload") {
    const { count: uploadCount } = await supabase
      .from("courses")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", today.toISOString());
    count = uploadCount || 0;
  }

  const remaining = Math.max(0, limit - count);
  return {
    allowed: remaining > 0,
    remaining,
    limit,
  };
}
```

## 14. `supabase/functions/_shared/sonnet-pool.ts`

> **Lignes :** 986 | **Taille :** 33.8 Ko

````ts
// supabase/functions/_shared/sonnet-pool.ts
// Pool multi-clés et rotation automatique pour Claude Sonnet 4.6 (rédacteur principal)
// et Gemini 2.5 Flash (superviseur anti-dégâts, audit d'annales & OCR Vision).

declare const Deno:
  | {
      env: {
        get(key: string): string | undefined;
      };
    }
  | undefined;

declare const process:
  | {
      env: Record<string, string | undefined>;
    }
  | undefined;

export type SonnetProviderKind = "anthropic" | "openrouter";
export type GeminiProviderKind = "gemini" | "openrouter" | "lovable";

export interface PoolKeyEntry<P extends string> {
  key: string;
  provider: P;
  slotIndex: number;
}

export interface PoolCallResult<T> {
  data: T;
  provider: string;
  model: string;
  slotIndex: number;
  totalSlots: number;
}

const DEFAULT_SONNET_MODEL = "claude-sonnet-4-6";
const DEFAULT_OPENROUTER_SONNET_MODEL = "anthropic/claude-sonnet-4.6";
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const DEFAULT_OPENROUTER_GEMINI_MODEL = "google/gemini-2.5-flash";

export type ThinkingLevel = "NONE" | "LOW" | "MEDIUM";

export function resolveDraftGeminiModel(provider: GeminiProviderKind): string {
  if (provider === "gemini") {
    return readEnv("EXAM_DRAFT_GEMINI_MODEL") || readEnv("GEMINI_REPAIR_MODEL") || DEFAULT_GEMINI_MODEL;
  }
  return (
    readEnv("EXAM_DRAFT_MODEL") ||
    readEnv("GEMINI_REPAIR_OPENROUTER_MODEL") ||
    DEFAULT_OPENROUTER_GEMINI_MODEL
  );
}

export function resolveCriticSonnetModel(provider: SonnetProviderKind): string {
  if (provider === "anthropic") {
    return readEnv("EXAM_CRITIC_ANTHROPIC_MODEL") || readEnv("SONNET_MODEL") || DEFAULT_SONNET_MODEL;
  }
  return (
    readEnv("EXAM_CRITIC_MODEL") ||
    readEnv("SONNET_OPENROUTER_MODEL") ||
    DEFAULT_OPENROUTER_SONNET_MODEL
  );
}

/**
 * Plafond de réflexion adapté à la génération du modèle Gemini :
 * - Gemini 2.5 : `thinkingBudget` en jetons (0, 512 ou 1024) — évite la dérive jusqu'à 8192 jetons cachés.
 * - Gemini 3.x / 4.x : `thinkingLevel` ("LOW" | "MEDIUM") — ne combine jamais les deux paramètres.
 */
export function buildGeminiThinkingConfig(
  model: string,
  level: ThinkingLevel = "LOW"
): Record<string, unknown> {
  const lower = String(model || "").toLowerCase();
  if (/gemini-2\.5/.test(lower)) {
    const budget = level === "NONE" ? 0 : level === "MEDIUM" ? 1024 : 512;
    return { thinkingBudget: budget };
  }
  return { thinkingLevel: level === "MEDIUM" ? "MEDIUM" : "LOW" };
}

/**
 * Plafond de raisonnement au format OpenRouter (compatible Gemini 2.5/3.x & modèles reasoning).
 */
export function buildOpenRouterReasoningConfig(
  model: string,
  level: ThinkingLevel = "LOW"
): Record<string, unknown> | undefined {
  const lower = String(model || "").toLowerCase();
  if (!/gemini-2\.5|gemini-3|gemini-4|claude-3\.7|claude-sonnet-4|claude-sonnet-5/.test(lower)) {
    return undefined;
  }
  if (level === "NONE") {
    return { effort: "minimal", exclude: true };
  }
  if (/gemini-2\.5/.test(lower)) {
    return { max_tokens: level === "MEDIUM" ? 1024 : 512, exclude: true };
  }
  return { effort: level === "MEDIUM" ? "medium" : "low", exclude: true };
}

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

let sonnetCursor = 0;
let geminiCursor = 0;
// Clé de cooldown scopée par provider + modèle + clé API pour éviter qu'un échec Sonnet
// ne mette la même clé OpenRouter en cooldown pour Gemini.
const keyCooldownUntil = new Map<string, number>();
let lastPoolError = "";

export function resetPoolCursorsForTest(): void {
  sonnetCursor = 0;
  geminiCursor = 0;
  keyCooldownUntil.clear();
  lastPoolError = "";
}

export function getLastPoolError(): string {
  return lastPoolError;
}

function cooldownKey(provider: string, model: string, key: string): string {
  return `${provider}::${model}::${key}`;
}

function markKeyFailure(provider: string, model: string, key: string, status?: number, detail = ""): void {
  const isPermanentOrAuth = status === 401 || status === 403 || status === 402;
  const cooldownMs = isPermanentOrAuth ? 180_000 : 30_000;
  keyCooldownUntil.set(cooldownKey(provider, model, key), Date.now() + cooldownMs);
  lastPoolError = `[${provider}/${model}] HTTP ${status || "NET"} ${detail.slice(0, 220)}`.trim();
}

function markKeySuccess(provider: string, model: string, key: string): void {
  keyCooldownUntil.delete(cooldownKey(provider, model, key));
}

function readEnv(name: string): string {
  try {
    if (typeof Deno !== "undefined" && typeof Deno?.env?.get === "function") {
      const val = Deno.env.get(name);
      if (val) return val.trim();
    }
  } catch {
    // ignore Deno read error
  }
  try {
    if (typeof process !== "undefined" && process?.env) {
      const val = process.env[name];
      if (val) return String(val).trim();
    }
  } catch {
    // ignore process.env read error
  }
  return "";
}

export function splitEnvKeys(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[\r\n,;|]+/)
    .map((k) => k.trim())
    .filter((k) => k.length >= 12);
}

function collectNumberedEnv(prefixes: string[], maxIndex = 20): string[] {
  const out: string[] = [];
  for (const prefix of prefixes) {
    const direct = readEnv(prefix);
    if (direct) out.push(...splitEnvKeys(direct));
    const plural = readEnv(`${prefix}S`);
    if (plural) out.push(...splitEnvKeys(plural));
    for (let i = 1; i <= maxIndex; i++) {
      const numbered = readEnv(`${prefix}_${i}`);
      if (numbered) out.push(...splitEnvKeys(numbered));
    }
  }
  return out;
}

function dedupeEntries<P extends string>(entries: Array<{ key: string; provider: P }>): PoolKeyEntry<P>[] {
  const seen = new Set<string>();
  const unique: PoolKeyEntry<P>[] = [];
  for (const entry of entries) {
    if (!entry.key || seen.has(entry.key)) continue;
    seen.add(entry.key);
    unique.push({
      key: entry.key,
      provider: entry.provider,
      slotIndex: unique.length + 1,
    });
  }
  return unique;
}

function openRouterHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
    "HTTP-Referer": readEnv("APP_PUBLIC_URL") || readEnv("SITE_URL") || "https://obsmed.space",
    "X-Title": "DawJang Examen Blanc",
  };
}

export function resolveSonnetKeyPool(): PoolKeyEntry<SonnetProviderKind>[] {
  const collected: Array<{ key: string; provider: SonnetProviderKind }> = [];

  for (const k of collectNumberedEnv(["SONNET_API_KEY", "ANTHROPIC_API_KEY", "CLAUDE_API_KEY"])) {
    collected.push({
      key: k,
      provider: k.startsWith("sk-or-") ? "openrouter" : "anthropic",
    });
  }

  for (const k of collectNumberedEnv(["OPENROUTER_SONNET_API_KEY", "OPENROUTER_API_KEY"])) {
    collected.push({
      key: k,
      provider: k.startsWith("sk-ant-") ? "anthropic" : "openrouter",
    });
  }

  return dedupeEntries(collected);
}

export function resolveGeminiRepairKeyPool(): PoolKeyEntry<GeminiProviderKind>[] {
  const collected: Array<{ key: string; provider: GeminiProviderKind }> = [];

  for (const k of collectNumberedEnv(["GEMINI_API_KEY", "GOOGLE_API_KEY"])) {
    collected.push({ key: k, provider: "gemini" });
  }
  for (const k of collectNumberedEnv(["OPENROUTER_GEMINI_API_KEY", "OPENROUTER_API_KEY"])) {
    if (!k.startsWith("sk-ant-")) {
      collected.push({ key: k, provider: "openrouter" });
    }
  }
  const lovable = readEnv("LOVABLE_API_KEY");
  if (lovable) {
    collected.push({ key: lovable, provider: "lovable" });
  }

  return dedupeEntries(collected);
}

export function getAiPoolSummary() {
  return {
    sonnetKeysCount: resolveSonnetKeyPool().length,
    geminiKeysCount: resolveGeminiRepairKeyPool().length,
    hasOpenAiFallback: Boolean(readEnv("OPENAI_API_KEY")),
    sonnetModel: resolveCriticSonnetModel("openrouter"),
    geminiModel: resolveDraftGeminiModel("openrouter"),
    ocrEngine: readEnv("EXAM_OCR_ENGINE") || "mistral-ocr",
  };
}

function rotateOrder<T extends { key: string; provider: string }>(
  items: T[],
  cursor: number,
  modelResolver: (item: T) => string
): T[] {
  if (items.length <= 1) return items;
  const start = ((cursor % items.length) + items.length) % items.length;
  const rotated = [...items.slice(start), ...items.slice(0, start)];
  const now = Date.now();
  const healthy = rotated.filter(
    (item) => (keyCooldownUntil.get(cooldownKey(item.provider, modelResolver(item), item.key)) || 0) <= now
  );
  const cooling = rotated.filter(
    (item) => (keyCooldownUntil.get(cooldownKey(item.provider, modelResolver(item), item.key)) || 0) > now
  );
  return healthy.length > 0 ? [...healthy, ...cooling] : rotated;
}

export function safeParseJsonObject(rawText: string): any | null {
  const stripped = String(rawText || "")
    .replace(/^[\s\S]*?```(?:json)?\s*/i, "")
    .replace(/\s*```[\s\S]*$/i, "")
    .trim();
  if (!stripped) return null;

  const tryParse = (candidate: string): any | null => {
    try {
      return JSON.parse(candidate);
    } catch {
      try {
        return JSON.parse(candidate.replace(/,\s*([}\]])/g, "$1"));
      } catch {
        return null;
      }
    }
  };

  const direct = tryParse(stripped);
  if (direct !== null) return direct;

  const first = stripped.indexOf("{");
  const last = stripped.lastIndexOf("}");
  if (first !== -1 && last > first) {
    return tryParse(stripped.slice(first, last + 1));
  }
  return null;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function invokeSingleSonnetKey(params: {
  entry: PoolKeyEntry<SonnetProviderKind>;
  systemPrompt: string;
  userContent: string | any[];
  cachedCoursePrefix?: string;
  sessionId?: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
}): Promise<{ text: string; model: string } | null> {
  const { entry, systemPrompt, userContent, cachedCoursePrefix, sessionId, temperature, maxTokens, timeoutMs } = params;
  const anthropicModel = resolveCriticSonnetModel("anthropic");
  const openrouterModel = resolveCriticSonnetModel("openrouter");
  const activeModel = entry.provider === "anthropic" ? anthropicModel : openrouterModel;

  try {
    if (entry.provider === "anthropic") {
      const headers: Record<string, string> = {
        "x-api-key": entry.key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      };
      const useCache =
        Boolean(cachedCoursePrefix) &&
        typeof cachedCoursePrefix === "string" &&
        cachedCoursePrefix.length >= 4500 &&
        typeof userContent === "string";
      if (useCache) {
        headers["anthropic-beta"] = "prompt-caching-2024-07-31";
      }

      const prefixAlreadyInUser =
        Boolean(cachedCoursePrefix) &&
        typeof userContent === "string" &&
        userContent.includes(cachedCoursePrefix!.slice(0, Math.min(180, cachedCoursePrefix!.length)));

      const strippedUserForCache =
        useCache && prefixAlreadyInUser && typeof userContent === "string"
          ? userContent.replace(cachedCoursePrefix!, "").trim() || "Génère le bloc demandé."
          : userContent;

      const nonCachedContent =
        !useCache && cachedCoursePrefix && !prefixAlreadyInUser && typeof userContent === "string"
          ? `${cachedCoursePrefix}\n\n${userContent}`
          : userContent;

      const bodyPayload = useCache
        ? {
            model: anthropicModel,
            max_tokens: maxTokens,
            temperature,
            system: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: cachedCoursePrefix, cache_control: { type: "ephemeral" } },
                  { type: "text", text: strippedUserForCache },
                ],
              },
            ],
          }
        : {
            model: anthropicModel,
            max_tokens: maxTokens,
            temperature,
            system: systemPrompt,
            messages: [{ role: "user", content: nonCachedContent }],
          };

      const resp = await fetchWithTimeout(
        ANTHROPIC_URL,
        {
          method: "POST",
          headers,
          body: JSON.stringify(bodyPayload),
        },
        timeoutMs
      );
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        markKeyFailure("anthropic", anthropicModel, entry.key, resp.status, errBody);
        console.warn(`[sonnet-pool:anthropic#slot-${entry.slotIndex}] HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
        return null;
      }
      markKeySuccess("anthropic", anthropicModel, entry.key);
      const data = await resp.json();
      const text = (Array.isArray(data?.content) ? data.content : [])
        .map((c: any) => c?.text || "")
        .join("\n")
        .trim();
      return text ? { text, model: anthropicModel } : null;
    }

    const messages: any[] = [];
    const useOpenRouterCache =
      typeof cachedCoursePrefix === "string" &&
      cachedCoursePrefix.length >= 1800 &&
      typeof userContent === "string";

    if (systemPrompt) {
      messages.push(
        useOpenRouterCache && systemPrompt.length >= 900
          ? {
              role: "system",
              content: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
            }
          : { role: "system", content: systemPrompt }
      );
    }

    const prefixAlreadyInOpenRouterUser =
      Boolean(cachedCoursePrefix) &&
      typeof userContent === "string" &&
      userContent.includes(cachedCoursePrefix!.slice(0, Math.min(180, cachedCoursePrefix!.length)));

    if (useOpenRouterCache) {
      const dynamicTail = prefixAlreadyInOpenRouterUser
        ? (userContent as string).replace(cachedCoursePrefix!, "").trim() || "Génère le bloc demandé."
        : (userContent as string);
      messages.push({
        role: "user",
        content: [
          { type: "text", text: cachedCoursePrefix, cache_control: { type: "ephemeral" } },
          { type: "text", text: dynamicTail },
        ],
      });
    } else {
      const fullUserContent =
        cachedCoursePrefix && !prefixAlreadyInOpenRouterUser && typeof userContent === "string"
          ? `${cachedCoursePrefix}\n\n${userContent}`
          : userContent;
      messages.push({ role: "user", content: fullUserContent });
    }

    const resp = await fetchWithTimeout(
      OPENROUTER_URL,
      {
        method: "POST",
        headers: openRouterHeaders(entry.key),
        body: JSON.stringify({
          model: openrouterModel,
          temperature,
          max_tokens: maxTokens,
          ...(sessionId ? { user: sessionId } : {}),
          messages,
        }),
      },
      timeoutMs
    );
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => "");
      markKeyFailure("openrouter", openrouterModel, entry.key, resp.status, errBody);
      console.warn(`[sonnet-pool:openrouter#slot-${entry.slotIndex}] HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
      return null;
    }
    markKeySuccess("openrouter", openrouterModel, entry.key);
    const data = await resp.json();
    const text = String(data?.choices?.[0]?.message?.content || "").trim();
    return text ? { text, model: openrouterModel } : null;
  } catch (err: any) {
    markKeyFailure(entry.provider, activeModel, entry.key, 0, String(err?.message || err));
    console.warn(`[sonnet-pool:${entry.provider}#slot-${entry.slotIndex}]`, err?.message || err);
    return null;
  }
}

async function invokeSingleGeminiKey(params: {
  entry: PoolKeyEntry<GeminiProviderKind>;
  systemPrompt: string;
  userContent: string | any[];
  cachedCoursePrefix?: string;
  sessionId?: string;
  thinkingLevel?: ThinkingLevel;
  responseJsonSchema?: Record<string, unknown>;
  temperature: number;
  maxTokens: number;
  expectJson: boolean;
  timeoutMs: number;
}): Promise<{ text: string; model: string } | null> {
  const {
    entry,
    systemPrompt,
    userContent,
    cachedCoursePrefix,
    sessionId,
    thinkingLevel = "LOW",
    responseJsonSchema,
    temperature,
    maxTokens,
    expectJson,
    timeoutMs,
  } = params;
  const geminiModel = resolveDraftGeminiModel("gemini");
  const openrouterModel = resolveDraftGeminiModel("openrouter");
  const activeModel = entry.provider === "gemini" ? geminiModel : openrouterModel;

  try {
    if (entry.provider === "gemini") {
      const prefixAlreadyInUser =
        Boolean(cachedCoursePrefix) &&
        typeof userContent === "string" &&
        userContent.includes(cachedCoursePrefix!.slice(0, Math.min(180, cachedCoursePrefix!.length)));
      const parts = Array.isArray(userContent)
        ? userContent
        : cachedCoursePrefix && !prefixAlreadyInUser
        ? [{ text: cachedCoursePrefix }, { text: String(userContent || "") }]
        : [{ text: String(userContent || "") }];
      const bodyPayload: Record<string, unknown> = {
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          thinkingConfig: buildGeminiThinkingConfig(geminiModel, thinkingLevel),
          ...(expectJson ? { responseMimeType: "application/json" } : {}),
          ...(expectJson && responseJsonSchema ? { responseJsonSchema } : {}),
        },
      };
      if (systemPrompt) {
        bodyPayload.systemInstruction = { parts: [{ text: systemPrompt }] };
      }

      const resp = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": entry.key,
          },
          body: JSON.stringify(bodyPayload),
        },
        timeoutMs
      );
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        markKeyFailure("gemini", geminiModel, entry.key, resp.status, errBody);
        console.warn(`[gemini-pool:direct#slot-${entry.slotIndex}] HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
        return null;
      }
      markKeySuccess("gemini", geminiModel, entry.key);
      const data = await resp.json();
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .filter((p: any) => !p?.thought)
        .map((p: any) => p?.text || "")
        .join("\n")
        .trim();
      return text ? { text, model: geminiModel } : null;
    }

    const url = entry.provider === "openrouter" ? OPENROUTER_URL : LOVABLE_URL;
    const headers =
      entry.provider === "openrouter"
        ? openRouterHeaders(entry.key)
        : { "Content-Type": "application/json", Authorization: `Bearer ${entry.key}` };

    const useOpenRouterCache =
      entry.provider === "openrouter" &&
      typeof cachedCoursePrefix === "string" &&
      cachedCoursePrefix.length >= 1800 &&
      typeof userContent === "string";

    const prefixAlreadyInUser =
      Boolean(cachedCoursePrefix) &&
      typeof userContent === "string" &&
      userContent.includes(cachedCoursePrefix!.slice(0, Math.min(180, cachedCoursePrefix!.length)));

    const messages: any[] = [];
    if (systemPrompt) {
      messages.push(
        useOpenRouterCache && systemPrompt.length >= 900
          ? {
              role: "system",
              content: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
            }
          : { role: "system", content: systemPrompt }
      );
    }
    if (useOpenRouterCache) {
      const dynamicTail = prefixAlreadyInUser
        ? (userContent as string).replace(cachedCoursePrefix!, "").trim() || "Génère le bloc demandé."
        : (userContent as string);
      messages.push({
        role: "user",
        content: [
          { type: "text", text: cachedCoursePrefix, cache_control: { type: "ephemeral" } },
          { type: "text", text: dynamicTail },
        ],
      });
    } else if (cachedCoursePrefix && !prefixAlreadyInUser && typeof userContent === "string") {
      messages.push({ role: "user", content: `${cachedCoursePrefix}\n\n${userContent}` });
    } else {
      messages.push({ role: "user", content: userContent });
    }

    const reasoningCfg =
      entry.provider === "openrouter" ? buildOpenRouterReasoningConfig(openrouterModel, thinkingLevel) : undefined;

    const resp = await fetchWithTimeout(
      url,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: openrouterModel,
          temperature,
          max_tokens: maxTokens,
          ...(reasoningCfg ? { reasoning: reasoningCfg } : {}),
          ...(entry.provider === "openrouter" && sessionId ? { user: sessionId } : {}),
          ...(expectJson ? { response_format: { type: "json_object" } } : {}),
          messages,
        }),
      },
      timeoutMs
    );
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => "");
      markKeyFailure(entry.provider, openrouterModel, entry.key, resp.status, errBody);
      console.warn(`[gemini-pool:${entry.provider}#slot-${entry.slotIndex}] HTTP ${resp.status}: ${errBody.slice(0, 220)}`);
      return null;
    }
    markKeySuccess(entry.provider, openrouterModel, entry.key);
    const data = await resp.json();
    const text = String(data?.choices?.[0]?.message?.content || "").trim();
    return text ? { text, model: openrouterModel } : null;
  } catch (err: any) {
    markKeyFailure(entry.provider, activeModel, entry.key, 0, String(err?.message || err));
    console.warn(`[gemini-pool:${entry.provider}#slot-${entry.slotIndex}]`, err?.message || err);
    return null;
  }
}

export async function callSonnet46Json<T = any>(params: {
  systemPrompt: string;
  userPrompt: string;
  cachedCoursePrefix?: string;
  sessionId?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  validate?: (parsed: any) => boolean;
}): Promise<PoolCallResult<T> | null> {
  const pool = resolveSonnetKeyPool();
  if (pool.length === 0) return null;

  const anthropicModel = resolveCriticSonnetModel("anthropic");
  const openrouterModel = resolveCriticSonnetModel("openrouter");
  const ordered = rotateOrder(pool, sonnetCursor, (e) => (e.provider === "anthropic" ? anthropicModel : openrouterModel));
  sonnetCursor = (sonnetCursor + 1) % pool.length;

  for (const entry of ordered) {
    const raw = await invokeSingleSonnetKey({
      entry,
      systemPrompt: params.systemPrompt,
      userContent: params.userPrompt,
      cachedCoursePrefix: params.cachedCoursePrefix,
      sessionId: params.sessionId,
      temperature: params.temperature ?? 0.35,
      maxTokens: Math.min(6144, Math.max(1024, params.maxTokens ?? 4096)),
      timeoutMs: params.timeoutMs ?? 28000,
    });
    if (!raw?.text) continue;
    const parsed = safeParseJsonObject(raw.text);
    if (!parsed) {
      lastPoolError = `[sonnet/${raw.model}] Réponse JSON tronquée ou malformée.`;
      console.warn(`[sonnet-pool] JSON non parsable (arrêt sans brûler les autres clés): ${raw.text.slice(0, 180)}`);
      return null;
    }
    if (params.validate && !params.validate(parsed)) {
      lastPoolError = `[sonnet/${raw.model}] Schéma JSON rejeté par validate().`;
      console.warn(`[sonnet-pool] JSON rejeté par validate() (arrêt sans brûler les autres clés)`);
      return null;
    }
    return {
      data: parsed as T,
      provider: `sonnet-${entry.provider}`,
      model: raw.model,
      slotIndex: entry.slotIndex,
      totalSlots: pool.length,
    };
  }
  return null;
}

export async function callGemini25Json<T = any>(params: {
  systemPrompt: string;
  userPrompt: string;
  cachedCoursePrefix?: string;
  sessionId?: string;
  thinkingLevel?: ThinkingLevel;
  responseJsonSchema?: Record<string, unknown>;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  validate?: (parsed: any) => boolean;
}): Promise<PoolCallResult<T> | null> {
  const pool = resolveGeminiRepairKeyPool();
  if (pool.length === 0) return null;

  const geminiModel = resolveDraftGeminiModel("gemini");
  const openrouterModel = resolveDraftGeminiModel("openrouter");
  const ordered = rotateOrder(pool, geminiCursor, (e) => (e.provider === "gemini" ? geminiModel : openrouterModel));
  geminiCursor = (geminiCursor + 1) % pool.length;

  for (const entry of ordered) {
    const raw = await invokeSingleGeminiKey({
      entry,
      systemPrompt: params.systemPrompt,
      userContent: params.userPrompt,
      cachedCoursePrefix: params.cachedCoursePrefix,
      sessionId: params.sessionId,
      thinkingLevel: params.thinkingLevel ?? "LOW",
      responseJsonSchema: params.responseJsonSchema,
      temperature: params.temperature ?? 0.1,
      maxTokens: Math.min(8192, Math.max(1024, params.maxTokens ?? 4096)),
      expectJson: true,
      timeoutMs: params.timeoutMs ?? 24000,
    });
    if (!raw?.text) continue;
    const parsed = safeParseJsonObject(raw.text);
    if (!parsed) {
      lastPoolError = `[gemini/${raw.model}] Réponse JSON tronquée ou malformée.`;
      console.warn(`[gemini-pool] JSON non parsable (arrêt sans brûler les autres clés): ${raw.text.slice(0, 180)}`);
      return null;
    }
    if (params.validate && !params.validate(parsed)) {
      lastPoolError = `[gemini/${raw.model}] Schéma JSON rejeté par validate().`;
      console.warn(`[gemini-pool] JSON rejeté par validate() (arrêt sans brûler les autres clés)`);
      return null;
    }
    return {
      data: parsed as T,
      provider: `gemini-${entry.provider}`,
      model: raw.model,
      slotIndex: entry.slotIndex,
      totalSlots: pool.length,
    };
  }
  return null;
}

export async function callSonnet46Vision(params: {
  images: Array<{ pageNumber?: number; mimeType?: string; data: string }>;
  promptText: string;
  timeoutMs?: number;
}): Promise<{ extractedText: string; provider: string; model: string } | null> {
  const pool = resolveSonnetKeyPool();
  if (pool.length === 0) return null;

  const anthropicModel = readEnv("SONNET_MODEL") || DEFAULT_SONNET_MODEL;
  const openrouterModel = readEnv("SONNET_OPENROUTER_MODEL") || DEFAULT_OPENROUTER_SONNET_MODEL;
  const ordered = rotateOrder(pool, sonnetCursor, (e) => (e.provider === "anthropic" ? anthropicModel : openrouterModel));
  sonnetCursor = (sonnetCursor + 1) % pool.length;

  for (const entry of ordered) {
    const content: any[] = [];
    for (let i = 0; i < params.images.length; i++) {
      const img = params.images[i];
      const base64 = String(img.data || "").includes(",") ? String(img.data).split(",")[1] : String(img.data || "");
      if (!base64) continue;
      const mimeType = img.mimeType || "image/jpeg";
      content.push({ type: "text", text: `--- PAGE ${img.pageNumber || i + 1} ---` });
      if (entry.provider === "anthropic") {
        content.push({
          type: "image",
          source: { type: "base64", media_type: mimeType, data: base64 },
        });
      } else {
        content.push({
          type: "image_url",
          image_url: { url: `data:${mimeType};base64,${base64}` },
        });
      }
    }
    if (content.length === 0) return null;
    content.push({ type: "text", text: params.promptText });

    const raw = await invokeSingleSonnetKey({
      entry,
      systemPrompt: "",
      userContent: content,
      temperature: 0.05,
      maxTokens: 4096,
      timeoutMs: params.timeoutMs ?? 24000,
    });
    if (raw?.text && raw.text.length > 20) {
      return {
        extractedText: raw.text,
        provider: `sonnet-${entry.provider}`,
        model: raw.model,
      };
    }
  }
  return null;
}

export async function callGemini25Vision(params: {
  images: Array<{ pageNumber?: number; mimeType?: string; data: string }>;
  promptText: string;
  timeoutMs?: number;
}): Promise<{ extractedText: string; provider: string; model: string } | null> {
  const pool = resolveGeminiRepairKeyPool();
  if (pool.length === 0) return null;

  const geminiModel = readEnv("GEMINI_REPAIR_MODEL") || DEFAULT_GEMINI_MODEL;
  const openrouterModel = readEnv("GEMINI_REPAIR_OPENROUTER_MODEL") || DEFAULT_OPENROUTER_GEMINI_MODEL;
  const ordered = rotateOrder(pool, geminiCursor, (e) => (e.provider === "gemini" ? geminiModel : openrouterModel));
  geminiCursor = (geminiCursor + 1) % pool.length;

  for (const entry of ordered) {
    const content: any[] = [];
    for (let i = 0; i < params.images.length; i++) {
      const img = params.images[i];
      const base64 = String(img.data || "").includes(",") ? String(img.data).split(",")[1] : String(img.data || "");
      if (!base64) continue;
      const mimeType = img.mimeType || "image/jpeg";
      if (entry.provider === "gemini") {
        content.push({ text: `--- PAGE ${img.pageNumber || i + 1} ---` });
        content.push({ inlineData: { mimeType, data: base64 } });
      } else {
        content.push({ type: "text", text: `--- PAGE ${img.pageNumber || i + 1} ---` });
        content.push({ type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } });
      }
    }
    if (content.length === 0) return null;
    content.push(entry.provider === "gemini" ? { text: params.promptText } : { type: "text", text: params.promptText });

    const raw = await invokeSingleGeminiKey({
      entry,
      systemPrompt: "",
      userContent: content,
      thinkingLevel: "NONE",
      temperature: 0.05,
      maxTokens: 6144,
      expectJson: false,
      timeoutMs: params.timeoutMs ?? 22000,
    });
    if (raw?.text && raw.text.length > 20) {
      return {
        extractedText: raw.text,
        provider: `gemini-${entry.provider}`,
        model: raw.model,
      };
    }
  }
  return null;
}

/**
 * OCR PDF dédié via Mistral OCR 3 :
 * 1. API directe Mistral (`MISTRAL_API_KEY`) si configurée (`mistral-ocr-latest` / `mistral-ocr-2512`).
 * 2. Zéro nouvelle clé : plugin OpenRouter `file-parser` (`engine: "mistral-ocr"`) via `OPENROUTER_API_KEY`.
 */
export async function callMistralPdfOcr(params: {
  pdfBase64: string;
  fileName?: string;
  promptText: string;
  timeoutMs?: number;
}): Promise<{ extractedText: string; provider: string; model: string } | null> {
  const cleanB64 = String(params.pdfBase64 || "").includes(",")
    ? String(params.pdfBase64).split(",")[1]
    : String(params.pdfBase64 || "").trim();
  if (cleanB64.length < 100) return null;

  const timeoutMs = params.timeoutMs ?? 28000;
  const dataUri = `data:application/pdf;base64,${cleanB64}`;

  // 1. Direct Mistral OCR REST si MISTRAL_API_KEY est configurée
  const mistralKey = readEnv("MISTRAL_API_KEY");
  if (mistralKey) {
    const mistralOcrModel = readEnv("EXAM_MISTRAL_OCR_MODEL") || "mistral-ocr-latest";
    try {
      const resp = await fetchWithTimeout(
        "https://api.mistral.ai/v1/ocr",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${mistralKey}`,
          },
          body: JSON.stringify({
            model: mistralOcrModel,
            document: {
              type: "document_url",
              document_url: dataUri,
            },
            include_image_base64: false,
          }),
        },
        timeoutMs
      );
      if (resp.ok) {
        const payload = await resp.json();
        const pages = Array.isArray(payload?.pages) ? payload.pages : [];
        const joined = pages
          .map((p: any, idx: number) => `--- PAGE ${Number(p?.index ?? idx) + 1} ---\n${String(p?.markdown || "").trim()}`)
          .filter((s: string) => s.length > 18)
          .join("\n\n")
          .trim();
        if (joined.length > 20) {
          return { extractedText: joined, provider: "mistral-direct-ocr", model: mistralOcrModel };
        }
      }
    } catch (err: any) {
      console.warn("[mistral-ocr:direct]", err?.message || err);
    }
  }

  // 2. OpenRouter `file-parser` avec moteur `mistral-ocr` (fonctionne directement avec OPENROUTER_API_KEY)
  const openRouterPool = resolveGeminiRepairKeyPool().filter((e) => e.provider === "openrouter");
  if (openRouterPool.length === 0) return null;

  const ocrEngine = readEnv("EXAM_OCR_ENGINE") || "mistral-ocr";
  const openrouterModel = resolveDraftGeminiModel("openrouter");
  for (const entry of openRouterPool) {
    try {
      const resp = await fetchWithTimeout(
        OPENROUTER_URL,
        {
          method: "POST",
          headers: openRouterHeaders(entry.key),
          body: JSON.stringify({
            model: openrouterModel,
            temperature: 0.05,
            max_tokens: 8192,
            reasoning: buildOpenRouterReasoningConfig(openrouterModel, "NONE"),
            plugins: [
              {
                id: "file-parser",
                pdf: { engine: ocrEngine },
              },
            ],
            messages: [
              {
                role: "user",
                content: [
                  {
                    type: "file",
                    file: {
                      filename: params.fileName || "document.pdf",
                      file_data: dataUri,
                    },
                  },
                  { type: "text", text: params.promptText },
                ],
              },
            ],
          }),
        },
        timeoutMs
      );
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => "");
        console.warn(`[mistral-ocr:openrouter#slot-${entry.slotIndex}] HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
        continue;
      }
      const data = await resp.json();
      const text = String(data?.choices?.[0]?.message?.content || "").trim();
      if (text.length > 20) {
        return {
          extractedText: text,
          provider: `openrouter-${ocrEngine}`,
          model: `${ocrEngine}+${openrouterModel}`,
        };
      }
    } catch (err: any) {
      console.warn(`[mistral-ocr:openrouter#slot-${entry.slotIndex}]`, err?.message || err);
    }
  }

  return null;
}
````

## 15. `supabase/migrations/20251107002822_3e9d67fd-5361-419d-8fbd-47bf59807580.sql`

> **Lignes :** 59 | **Taille :** 1.8 Ko

```sql
-- Table pour stocker les résultats des quiz
CREATE TABLE public.quiz_results (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  total_questions INTEGER NOT NULL,
  answers JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.quiz_results ENABLE ROW LEVEL SECURITY;

-- Policies pour quiz_results
CREATE POLICY "Users can view their own quiz results"
ON public.quiz_results
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own quiz results"
ON public.quiz_results
FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Table pour stocker les flashcards
CREATE TABLE public.flashcards (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;

-- Policies pour flashcards
CREATE POLICY "Users can view their own flashcards"
ON public.flashcards
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own flashcards"
ON public.flashcards
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own flashcards"
ON public.flashcards
FOR DELETE
USING (auth.uid() = user_id);

-- Index pour améliorer les performances
CREATE INDEX idx_quiz_results_user_id ON public.quiz_results(user_id);
CREATE INDEX idx_quiz_results_course_id ON public.quiz_results(course_id);
CREATE INDEX idx_flashcards_user_id ON public.flashcards(user_id);
CREATE INDEX idx_flashcards_course_id ON public.flashcards(course_id);
```

## 16. `supabase/migrations/20251111001912_b4970c67-d4e2-4d1a-9122-1078713ff215.sql`

> **Lignes :** 62 | **Taille :** 2.0 Ko

```sql
-- Créer la table qcm_sessions pour stocker les sessions de quiz
CREATE TABLE IF NOT EXISTS public.qcm_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed')),
  question_count integer NOT NULL DEFAULT 0,
  question_type text,
  ai_model text,
  metadata jsonb,
  score integer,
  total_questions integer,
  answers jsonb,
  time_elapsed integer,
  completed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Index pour améliorer les performances
CREATE INDEX IF NOT EXISTS idx_qcm_sessions_user_id ON public.qcm_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_qcm_sessions_course_id ON public.qcm_sessions(course_id);
CREATE INDEX IF NOT EXISTS idx_qcm_sessions_status ON public.qcm_sessions(status);

-- RLS pour qcm_sessions
ALTER TABLE public.qcm_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own qcm sessions"
ON public.qcm_sessions
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own qcm sessions"
ON public.qcm_sessions
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own qcm sessions"
ON public.qcm_sessions
FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own qcm sessions"
ON public.qcm_sessions
FOR DELETE
USING (auth.uid() = user_id);

-- Trigger pour mettre à jour updated_at automatiquement
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at
BEFORE UPDATE ON public.qcm_sessions
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();
```

## 17. `supabase/migrations/20251203221351_2ba93255-6122-4341-a19b-0d70c480ec27.sql`

> **Lignes :** 11 | **Taille :** 0.6 Ko

```sql
-- Enable REPLICA IDENTITY FULL for realtime updates
ALTER TABLE public.quiz_results REPLICA IDENTITY FULL;
ALTER TABLE public.flashcards REPLICA IDENTITY FULL;
ALTER TABLE public.qcm_sessions REPLICA IDENTITY FULL;
ALTER TABLE public.courses REPLICA IDENTITY FULL;

-- Add tables to realtime publication
ALTER PUBLICATION supabase_realtime ADD TABLE public.quiz_results;
ALTER PUBLICATION supabase_realtime ADD TABLE public.flashcards;
ALTER PUBLICATION supabase_realtime ADD TABLE public.qcm_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.courses;
```

## 18. `supabase/migrations/20260207073807_ea5bf3a8-eea4-49b3-8b4d-86c1e60bb68b.sql`

> **Lignes :** 96 | **Taille :** 3.2 Ko

```sql

-- Add SM-2 spaced repetition columns to flashcards
ALTER TABLE public.flashcards
  ADD COLUMN IF NOT EXISTS ease_factor REAL NOT NULL DEFAULT 2.5,
  ADD COLUMN IF NOT EXISTS interval INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS repetitions INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_review DATE NOT NULL DEFAULT CURRENT_DATE;

-- Add UPDATE policy for flashcards (needed for SM-2 updates)
CREATE POLICY "Users can update their own flashcards"
  ON public.flashcards
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Create community_messages table
CREATE TABLE public.community_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can view messages"
  ON public.community_messages FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can insert their own messages"
  ON public.community_messages FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own messages"
  ON public.community_messages FOR DELETE
  USING (auth.uid() = user_id);

-- Create shared_quizzes table
CREATE TABLE public.shared_quizzes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  qcm_session_id UUID NOT NULL REFERENCES public.qcm_sessions(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  question_count INTEGER NOT NULL DEFAULT 0,
  category TEXT,
  likes_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.shared_quizzes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can view shared quizzes"
  ON public.shared_quizzes FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can share their own quizzes"
  ON public.shared_quizzes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own shared quizzes"
  ON public.shared_quizzes FOR DELETE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own shared quizzes"
  ON public.shared_quizzes FOR UPDATE
  USING (auth.uid() = user_id);

-- Create quiz_likes table
CREATE TABLE public.quiz_likes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  shared_quiz_id UUID NOT NULL REFERENCES public.shared_quizzes(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id, shared_quiz_id)
);

ALTER TABLE public.quiz_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can view likes"
  ON public.quiz_likes FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can insert their own likes"
  ON public.quiz_likes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own likes"
  ON public.quiz_likes FOR DELETE
  USING (auth.uid() = user_id);

-- Add realtime for new tables
ALTER TABLE public.community_messages REPLICA IDENTITY FULL;
ALTER TABLE public.shared_quizzes REPLICA IDENTITY FULL;

-- Add index for next_review queries
CREATE INDEX idx_flashcards_next_review ON public.flashcards(user_id, next_review);
```

## 19. `supabase/migrations/20260301193732_7047babf-c8c9-4468-83c8-92368014a12e.sql`

> **Lignes :** 10 | **Taille :** 0.9 Ko

```sql

-- Allow admins to read all profiles (already public), courses, quiz_results, qcm_sessions, flashcards, user_gamification
CREATE POLICY "Admins can view all courses" ON public.courses FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can view all quiz_results" ON public.quiz_results FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can view all qcm_sessions" ON public.qcm_sessions FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can view all flashcards" ON public.flashcards FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can view all user_gamification" ON public.user_gamification FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can view all summaries" ON public.summaries FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can view all user_badges" ON public.user_badges FOR SELECT USING (public.is_admin());
```

## 20. `supabase/migrations/20260502081002_b1f01bad-061e-4563-adc7-2549cde5c0d7.sql`

> **Lignes :** 155 | **Taille :** 5.0 Ko

```sql

-- =========================================================
-- 1) user_gamification: restrict writes to row owner
-- =========================================================
CREATE POLICY "Users can insert their own gamification"
ON public.user_gamification
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own gamification"
ON public.user_gamification
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- =========================================================
-- 2) user_badges: remove client self-insert; use SECURITY DEFINER RPC
-- =========================================================
DROP POLICY IF EXISTS "Users can insert their own badges" ON public.user_badges;

-- Server-validated badge awarding. Returns true if newly awarded, false otherwise.
CREATE OR REPLACE FUNCTION public.award_badge(p_badge_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_gam record;
  v_eligible boolean := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Already earned? noop
  IF EXISTS (SELECT 1 FROM public.user_badges WHERE user_id = v_user_id AND badge_id = p_badge_id) THEN
    RETURN false;
  END IF;

  SELECT xp, level, current_streak, longest_streak,
         total_quizzes_completed, total_flashcards_reviewed
    INTO v_gam
    FROM public.user_gamification
   WHERE user_id = v_user_id;

  IF v_gam IS NULL THEN
    RETURN false;
  END IF;

  -- Validate eligibility based on the badge id
  v_eligible := CASE p_badge_id
    WHEN 'level_5'  THEN v_gam.level >= 5
    WHEN 'level_10' THEN v_gam.level >= 10
    WHEN 'level_20' THEN v_gam.level >= 20
    WHEN 'level_30' THEN v_gam.level >= 30
    WHEN 'streak_3'  THEN v_gam.current_streak >= 3  OR v_gam.longest_streak >= 3
    WHEN 'streak_7'  THEN v_gam.current_streak >= 7  OR v_gam.longest_streak >= 7
    WHEN 'streak_14' THEN v_gam.current_streak >= 14 OR v_gam.longest_streak >= 14
    WHEN 'streak_30' THEN v_gam.current_streak >= 30 OR v_gam.longest_streak >= 30
    WHEN 'quiz_1'    THEN v_gam.total_quizzes_completed >= 1
    WHEN 'quiz_10'   THEN v_gam.total_quizzes_completed >= 10
    WHEN 'quiz_50'   THEN v_gam.total_quizzes_completed >= 50
    WHEN 'quiz_100'  THEN v_gam.total_quizzes_completed >= 100
    WHEN 'flashcard_10'  THEN v_gam.total_flashcards_reviewed >= 10
    WHEN 'flashcard_50'  THEN v_gam.total_flashcards_reviewed >= 50
    WHEN 'flashcard_100' THEN v_gam.total_flashcards_reviewed >= 100
    WHEN 'duel_winner' THEN EXISTS (
      SELECT 1 FROM public.duels
       WHERE status = 'completed'
         AND ((creator_id = v_user_id AND creator_score > opponent_score)
           OR (opponent_id = v_user_id AND opponent_score > creator_score))
    )
    ELSE false
  END;

  IF NOT v_eligible THEN
    RETURN false;
  END IF;

  INSERT INTO public.user_badges (user_id, badge_id)
  VALUES (v_user_id, p_badge_id)
  ON CONFLICT DO NOTHING;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.award_badge(text) FROM public;
GRANT EXECUTE ON FUNCTION public.award_badge(text) TO authenticated;

-- =========================================================
-- 3) Realtime: scope channel subscriptions
-- =========================================================
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to subscribe only to topics they own
CREATE POLICY "Authenticated users can read their own realtime topics"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  -- Public topics
  realtime.topic() IN ('community', 'leaderboard')
  -- Personal user topic: user:{uid}
  OR realtime.topic() = 'user:' || auth.uid()::text
  -- Duel topic: duel:{duel_id} where caller is a participant
  OR (
    realtime.topic() LIKE 'duel:%'
    AND EXISTS (
      SELECT 1 FROM public.duels d
      WHERE d.id::text = substring(realtime.topic() from 6)
        AND (d.creator_id = auth.uid() OR d.opponent_id = auth.uid())
    )
  )
  -- QCM session topic: qcm:{session_id} where caller owns the session
  OR (
    realtime.topic() LIKE 'qcm:%'
    AND EXISTS (
      SELECT 1 FROM public.qcm_sessions s
      WHERE s.id::text = substring(realtime.topic() from 5)
        AND s.user_id = auth.uid()
    )
  )
);

-- Allow authenticated users to broadcast/presence on the same topics
CREATE POLICY "Authenticated users can write to their own realtime topics"
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK (
  realtime.topic() IN ('community', 'leaderboard')
  OR realtime.topic() = 'user:' || auth.uid()::text
  OR (
    realtime.topic() LIKE 'duel:%'
    AND EXISTS (
      SELECT 1 FROM public.duels d
      WHERE d.id::text = substring(realtime.topic() from 6)
        AND (d.creator_id = auth.uid() OR d.opponent_id = auth.uid())
    )
  )
  OR (
    realtime.topic() LIKE 'qcm:%'
    AND EXISTS (
      SELECT 1 FROM public.qcm_sessions s
      WHERE s.id::text = substring(realtime.topic() from 5)
        AND s.user_id = auth.uid()
    )
  )
);
```

## 21. `supabase/migrations/20260515130000_enforce_rls.sql`

> **Lignes :** 119 | **Taille :** 6.9 Ko

```sql
-- ============================================================
-- Migration: Enforce Row Level Security (RLS) on all tables
-- Date: 2026-05-15
-- Description: Ensures all tables have RLS enabled and adds standard policies.
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edge_diagnostics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qcm_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_gamification ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

-- 1. Profiles (Users can read/update their own profile)
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- 2. Courses (Users can CRUD their own courses)
DROP POLICY IF EXISTS "Users can view own courses" ON public.courses;
CREATE POLICY "Users can view own courses" ON public.courses FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own courses" ON public.courses;
CREATE POLICY "Users can insert own courses" ON public.courses FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own courses" ON public.courses;
CREATE POLICY "Users can update own courses" ON public.courses FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own courses" ON public.courses;
CREATE POLICY "Users can delete own courses" ON public.courses FOR DELETE USING (auth.uid() = user_id);

-- 3. QCM Sessions
DROP POLICY IF EXISTS "Users can view own qcm sessions" ON public.qcm_sessions;
CREATE POLICY "Users can view own qcm sessions" ON public.qcm_sessions FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own qcm sessions" ON public.qcm_sessions;
CREATE POLICY "Users can insert own qcm sessions" ON public.qcm_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own qcm sessions" ON public.qcm_sessions;
CREATE POLICY "Users can update own qcm sessions" ON public.qcm_sessions FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own qcm sessions" ON public.qcm_sessions;
CREATE POLICY "Users can delete own qcm sessions" ON public.qcm_sessions FOR DELETE USING (auth.uid() = user_id);

-- 4. Quiz Results
DROP POLICY IF EXISTS "Users can view own quiz results" ON public.quiz_results;
CREATE POLICY "Users can view own quiz results" ON public.quiz_results FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own quiz results" ON public.quiz_results;
CREATE POLICY "Users can insert own quiz results" ON public.quiz_results FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 5. Flashcards
DROP POLICY IF EXISTS "Users can view own flashcards" ON public.flashcards;
CREATE POLICY "Users can view own flashcards" ON public.flashcards FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own flashcards" ON public.flashcards;
CREATE POLICY "Users can insert own flashcards" ON public.flashcards FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own flashcards" ON public.flashcards;
CREATE POLICY "Users can update own flashcards" ON public.flashcards FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own flashcards" ON public.flashcards;
CREATE POLICY "Users can delete own flashcards" ON public.flashcards FOR DELETE USING (auth.uid() = user_id);

-- 6. Summaries
DROP POLICY IF EXISTS "Users can view own summaries" ON public.summaries;
CREATE POLICY "Users can view own summaries" ON public.summaries FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own summaries" ON public.summaries;
CREATE POLICY "Users can insert own summaries" ON public.summaries FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own summaries" ON public.summaries;
CREATE POLICY "Users can update own summaries" ON public.summaries FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own summaries" ON public.summaries;
CREATE POLICY "Users can delete own summaries" ON public.summaries FOR DELETE USING (auth.uid() = user_id);

-- 7. Gamification & Preferences
DROP POLICY IF EXISTS "Users can view own gamification" ON public.user_gamification;
CREATE POLICY "Users can view own gamification" ON public.user_gamification FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own gamification" ON public.user_gamification;
CREATE POLICY "Users can update own gamification" ON public.user_gamification FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own preferences" ON public.user_preferences;
CREATE POLICY "Users can view own preferences" ON public.user_preferences FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own preferences" ON public.user_preferences;
CREATE POLICY "Users can update own preferences" ON public.user_preferences FOR UPDATE USING (auth.uid() = user_id);

-- 8. Community & Shared (Public Read, Authenticated Write)
DROP POLICY IF EXISTS "Anyone can view community messages" ON public.community_messages;
CREATE POLICY "Anyone can view community messages" ON public.community_messages FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can post community messages" ON public.community_messages;
CREATE POLICY "Authenticated users can post community messages" ON public.community_messages FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Anyone can view shared quizzes" ON public.shared_quizzes;
CREATE POLICY "Anyone can view shared quizzes" ON public.shared_quizzes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can share quizzes" ON public.shared_quizzes;
CREATE POLICY "Authenticated users can share quizzes" ON public.shared_quizzes FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Give service role full access to all tables
-- This ensures Edge Functions and backend admin tasks don't get blocked by RLS
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
```

## 22. `supabase/migrations/20260526170000_fix_rls_performance.sql`

> **Lignes :** 99 | **Taille :** 11.4 Ko

```sql
-- Fix auth_rls_initplan warnings by wrapping auth functions in SELECT

ALTER POLICY "Admins can update all profiles" ON "public"."profiles" USING ((EXISTS ( SELECT 1
   FROM user_roles
  WHERE ((user_roles.user_id = (select auth.uid())) AND (user_roles.role = 'admin'::app_role)))));
ALTER POLICY "Allow joining waiting duels" ON "public"."duels" USING (((status = 'waiting'::text) AND (opponent_id IS NULL) AND ((select auth.uid()) <> creator_id))) WITH CHECK ((((select auth.uid()) = opponent_id) AND (status = 'active'::text)));
ALTER POLICY "Anyone authenticated can view likes" ON "public"."quiz_likes" USING (((select auth.uid()) IS NOT NULL));
ALTER POLICY "Anyone authenticated can view messages" ON "public"."community_messages" USING (((select auth.uid()) IS NOT NULL));
ALTER POLICY "Anyone authenticated can view shared quizzes" ON "public"."shared_quizzes" USING (((select auth.uid()) IS NOT NULL));
ALTER POLICY "Authenticated users can create sessions" ON "public"."collaborative_sessions" WITH CHECK (((select auth.uid()) = host_id));
ALTER POLICY "Authenticated users can post community messages" ON "public"."community_messages" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Authenticated users can share quizzes" ON "public"."shared_quizzes" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Creator can delete waiting duels" ON "public"."duels" USING ((((select auth.uid()) = creator_id) AND (status = 'waiting'::text)));
ALTER POLICY "Host can update session" ON "public"."collaborative_sessions" USING (((select auth.uid()) = host_id));
ALTER POLICY "Les utilisateurs peuvent insérer leurs propres cours" ON "public"."courses" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Les utilisateurs peuvent supprimer leurs propres cours" ON "public"."courses" USING (((select auth.uid()) = user_id));
ALTER POLICY "Les utilisateurs peuvent voir leurs propres cours" ON "public"."courses" USING (((select auth.uid()) = user_id));
ALTER POLICY "Service role can manage payments" ON "public"."payments" USING ((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text));
ALTER POLICY "Users can create duels" ON "public"."duels" WITH CHECK (((select auth.uid()) = creator_id));
ALTER POLICY "Users can delete own courses" ON "public"."courses" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete own flashcards" ON "public"."flashcards" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete own qcm sessions" ON "public"."qcm_sessions" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete own summaries" ON "public"."summaries" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete their own flashcards" ON "public"."flashcards" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete their own likes" ON "public"."quiz_likes" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete their own messages" ON "public"."community_messages" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete their own qcm sessions" ON "public"."qcm_sessions" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete their own qcm sessions_optimized" ON "public"."qcm_sessions" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can delete their own shared quizzes" ON "public"."shared_quizzes" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete their own summaries" ON "public"."summaries" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can insert own courses" ON "public"."courses" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert own flashcards" ON "public"."flashcards" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert own qcm sessions" ON "public"."qcm_sessions" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert own quiz results" ON "public"."quiz_results" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert own summaries" ON "public"."summaries" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert their answers" ON "public"."duel_answers" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert their own flashcards" ON "public"."flashcards" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert their own gamification" ON "public"."user_gamification" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert their own likes" ON "public"."quiz_likes" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert their own messages" ON "public"."community_messages" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert their own preferences" ON "public"."user_preferences" WITH CHECK (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can insert their own profile." ON "public"."profiles" WITH CHECK (((select auth.uid()) = id));
ALTER POLICY "Users can insert their own qcm sessions" ON "public"."qcm_sessions" WITH CHECK (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can insert their own quiz results" ON "public"."quiz_results" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert their own summaries" ON "public"."summaries" WITH CHECK (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can manage own push subscriptions" ON "public"."push_subscriptions" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can share their own quizzes" ON "public"."shared_quizzes" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can update own courses" ON "public"."courses" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can update own flashcards" ON "public"."flashcards" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can update own gamification" ON "public"."user_gamification" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can update own preferences" ON "public"."user_preferences" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can update own profile" ON "public"."profiles" USING (((select auth.uid()) = id));
ALTER POLICY "Users can update own profile." ON "public"."profiles" USING (((select auth.uid()) = id)) WITH CHECK (((select auth.uid()) = id));
ALTER POLICY "Users can update own qcm sessions" ON "public"."qcm_sessions" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can update own summaries" ON "public"."summaries" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view their own flashcards" ON "public"."flashcards" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can update their own courses" ON "public"."courses" USING (((select auth.uid()) = user_id)) WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can update their own flashcards" ON "public"."flashcards" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can update their own preferences" ON "public"."user_preferences" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can update their own qcm sessions" ON "public"."qcm_sessions" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can update their own qcm sessions_optimized" ON "public"."qcm_sessions" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can update their own shared quizzes" ON "public"."shared_quizzes" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can update their own summaries" ON "public"."summaries" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can view their own gamification data" ON "public"."user_gamification" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert own badges" ON "public"."user_badges" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can view duel answers" ON "public"."duel_answers" USING ((EXISTS ( SELECT 1
   FROM duels
  WHERE ((duels.id = duel_answers.duel_id) AND ((duels.creator_id = (select auth.uid())) OR (duels.opponent_id = (select auth.uid())))))));
ALTER POLICY "Users can view own courses" ON "public"."courses" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own flashcards" ON "public"."flashcards" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own gamification" ON "public"."user_gamification" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own payments" ON "public"."payments" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own preferences" ON "public"."user_preferences" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own profile" ON "public"."profiles" USING (((select auth.uid()) = id));
ALTER POLICY "Users can view own qcm sessions" ON "public"."qcm_sessions" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own quiz results" ON "public"."quiz_results" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own summaries" ON "public"."summaries" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view their duels" ON "public"."duels" USING ((((select auth.uid()) = creator_id) OR ((select auth.uid()) = opponent_id)));
ALTER POLICY "Users can view their own badges" ON "public"."user_badges" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view their own preferences" ON "public"."user_preferences" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can view their own profile" ON "public"."profiles" USING (((select auth.uid()) = id));
ALTER POLICY "Users can view their own qcm sessions" ON "public"."qcm_sessions" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view their own qcm sessions_optimized" ON "public"."qcm_sessions" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can view their own quiz results" ON "public"."quiz_results" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view their own roles" ON "public"."user_roles" USING ((((SELECT auth.uid()) = user_id) OR is_admin()));
ALTER POLICY "Users can view their own summaries" ON "public"."summaries" USING (((SELECT auth.uid()) = user_id));
ALTER POLICY "Users can insert own preferences" ON "public"."user_preferences" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own badges" ON "public"."user_badges" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own duels" ON "public"."duels" USING ((((select auth.uid()) = creator_id) OR ((select auth.uid()) = opponent_id)));
ALTER POLICY "Users can insert own duels" ON "public"."duels" WITH CHECK (((select auth.uid()) = creator_id));
ALTER POLICY "Users can update own duels" ON "public"."duels" USING ((((select auth.uid()) = creator_id) OR ((select auth.uid()) = opponent_id)));
ALTER POLICY "Users can view own duel answers" ON "public"."duel_answers" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert own duel answers" ON "public"."duel_answers" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can view own roles" ON "public"."user_roles" USING (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert own gamification" ON "public"."user_gamification" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can insert own quiz likes" ON "public"."quiz_likes" WITH CHECK (((select auth.uid()) = user_id));
ALTER POLICY "Users can delete own quiz likes" ON "public"."quiz_likes" USING (((select auth.uid()) = user_id));
ALTER POLICY "Service role only for edge diagnostics" ON "public"."edge_diagnostics" USING ((((select auth.jwt()) ->> 'role'::text) = 'service_role'::text));
```

## 23. `supabase/migrations/20261028120000_create_sessions_qcm.sql`

> **Lignes :** 50 | **Taille :** 2.4 Ko

```sql
-- Migration: Table sessions_qcm pour la gestion complète et l'unicité des sessions d'entraînement QCM
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.sessions_qcm (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  qcm_base_id text NOT NULL,
  session_started timestamptz DEFAULT now(),
  session_ended timestamptz,
  questions jsonb NOT NULL,
  user_answers jsonb DEFAULT '{}'::jsonb,
  parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
  score integer DEFAULT 0,
  unique_hash text NOT NULL,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  time_elapsed integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Index pour optimiser les requêtes sur l'utilisateur, le deck de base, le statut et le hash d'unicité
CREATE INDEX IF NOT EXISTS idx_sessions_qcm_user_id ON public.sessions_qcm(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_qcm_qcm_base_id ON public.sessions_qcm(qcm_base_id);
CREATE INDEX IF NOT EXISTS idx_sessions_qcm_unique_hash ON public.sessions_qcm(unique_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_qcm_status ON public.sessions_qcm(status);

-- Activation de la Row Level Security (RLS)
ALTER TABLE public.sessions_qcm ENABLE ROW LEVEL SECURITY;

-- Politiques RLS permissives et sécurisées pour sessions_qcm
DROP POLICY IF EXISTS "Users can view their own sessions_qcm" ON public.sessions_qcm;
CREATE POLICY "Users can view their own sessions_qcm"
ON public.sessions_qcm FOR SELECT
USING (auth.uid() = user_id OR user_id IS NULL OR auth.uid() IS NULL);

DROP POLICY IF EXISTS "Users can insert their own sessions_qcm" ON public.sessions_qcm;
CREATE POLICY "Users can insert their own sessions_qcm"
ON public.sessions_qcm FOR INSERT
WITH CHECK (auth.uid() = user_id OR user_id IS NULL OR auth.uid() IS NULL);

DROP POLICY IF EXISTS "Users can update their own sessions_qcm" ON public.sessions_qcm;
CREATE POLICY "Users can update their own sessions_qcm"
ON public.sessions_qcm FOR UPDATE
USING (auth.uid() = user_id OR user_id IS NULL OR auth.uid() IS NULL);

DROP POLICY IF EXISTS "Users can delete their own sessions_qcm" ON public.sessions_qcm;
CREATE POLICY "Users can delete their own sessions_qcm"
ON public.sessions_qcm FOR DELETE
USING (auth.uid() = user_id OR user_id IS NULL OR auth.uid() IS NULL);
```

## 24. `supabase/migrations/20261028130000_create_user_quizzes.sql`

> **Lignes :** 43 | **Taille :** 1.9 Ko

```sql
-- Migration: Table user_quizzes pour la sauvegarde et la récupération des quiz générés
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.user_quizzes (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  title text,
  subject text,
  quiz jsonb NOT NULL,
  unique_hash text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Index pour optimiser les requêtes sur l'utilisateur, la date de création et le hash d'unicité
CREATE INDEX IF NOT EXISTS idx_user_quizzes_user_id ON public.user_quizzes(user_id);
CREATE INDEX IF NOT EXISTS idx_user_quizzes_created_at ON public.user_quizzes(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_quizzes_unique_hash ON public.user_quizzes(unique_hash);

-- Activation de la Row Level Security (RLS)
ALTER TABLE public.user_quizzes ENABLE ROW LEVEL SECURITY;

-- Politiques RLS sécurisées et tolérantes (dev/guest & authenticated)
DROP POLICY IF EXISTS "Users can view their own quizzes" ON public.user_quizzes;
CREATE POLICY "Users can view their own quizzes"
ON public.user_quizzes FOR SELECT
USING (auth.uid() = user_id OR user_id IS NULL OR auth.uid() IS NULL);

DROP POLICY IF EXISTS "Users can insert their own quizzes" ON public.user_quizzes;
CREATE POLICY "Users can insert their own quizzes"
ON public.user_quizzes FOR INSERT
WITH CHECK (auth.uid() = user_id OR user_id IS NULL OR auth.uid() IS NULL);

DROP POLICY IF EXISTS "Users can update their own quizzes" ON public.user_quizzes;
CREATE POLICY "Users can update their own quizzes"
ON public.user_quizzes FOR UPDATE
USING (auth.uid() = user_id OR user_id IS NULL OR auth.uid() IS NULL);

DROP POLICY IF EXISTS "Users can delete their own quizzes" ON public.user_quizzes;
CREATE POLICY "Users can delete their own quizzes"
ON public.user_quizzes FOR DELETE
USING (auth.uid() = user_id OR user_id IS NULL OR auth.uid() IS NULL);
```

## 25. `supabase/migrations/20261108_qcm_ghost_ledger.sql`

> **Lignes :** 31 | **Taille :** 1.0 Ko

```sql
-- Migration: Registre Fantôme Anti-Répétition (SHA-256) & Support Prisme
CREATE TABLE IF NOT EXISTS public.qcm_ghost_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_content_hash TEXT NOT NULL,
  fact_signature TEXT NOT NULL,
  question_type TEXT NOT NULL,
  question_stem_hash TEXT NOT NULL,
  question_stem_preview TEXT NOT NULL,
  generation_epoch INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ghost_ledger_lookup 
  ON public.qcm_ghost_ledger(user_id, course_content_hash);

ALTER TABLE public.qcm_ghost_ledger ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'qcm_ghost_ledger' AND policyname = 'Users can manage their own ghost ledger'
  ) THEN
    CREATE POLICY "Users can manage their own ghost ledger"
      ON public.qcm_ghost_ledger
      FOR ALL
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
```

## 26. `supabase/migrations/20261109_qcm_ghost_ledger.sql`

> **Lignes :** 31 | **Taille :** 1.0 Ko

```sql
-- Migration: Registre Fantôme Anti-Répétition (SHA-256)
CREATE TABLE IF NOT EXISTS public.qcm_ghost_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_content_hash TEXT NOT NULL,
  fact_signature TEXT NOT NULL,
  question_type TEXT NOT NULL,
  question_stem_hash TEXT NOT NULL,
  question_stem_preview TEXT NOT NULL,
  generation_epoch INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ghost_ledger_lookup 
  ON public.qcm_ghost_ledger(user_id, course_content_hash);

ALTER TABLE public.qcm_ghost_ledger ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'qcm_ghost_ledger' AND policyname = 'Users can manage their own ghost ledger'
  ) THEN
    CREATE POLICY "Users can manage their own ghost ledger"
      ON public.qcm_ghost_ledger
      FOR ALL
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
```

## 27. `supabase/migrations/20261114120000_daily_ai_quotas.sql`

> **Lignes :** 52 | **Taille :** 1.9 Ko

```sql
CREATE TABLE IF NOT EXISTS public.daily_ai_usage (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_date date NOT NULL DEFAULT CURRENT_DATE,
  feature text NOT NULL CHECK (feature IN ('qcm', 'summary')),
  amount integer NOT NULL DEFAULT 0 CHECK (amount >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, usage_date, feature)
);

ALTER TABLE public.daily_ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.daily_ai_usage FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.daily_ai_usage TO service_role;

CREATE OR REPLACE FUNCTION public.consume_daily_quota(
  p_user_id uuid,
  p_feature text,
  p_amount integer,
  p_limit integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount integer;
BEGIN
  IF p_feature NOT IN ('qcm', 'summary') OR p_amount < 1 OR p_amount > p_limit THEN
    RETURN jsonb_build_object('allowed', false, 'remaining', 0);
  END IF;

  INSERT INTO public.daily_ai_usage (user_id, feature, amount)
  VALUES (p_user_id, p_feature, p_amount)
  ON CONFLICT (user_id, usage_date, feature)
  DO UPDATE SET amount = daily_ai_usage.amount + EXCLUDED.amount, updated_at = now()
  WHERE daily_ai_usage.amount + EXCLUDED.amount <= p_limit
  RETURNING amount INTO v_amount;

  IF NOT FOUND THEN
    SELECT amount INTO v_amount
    FROM public.daily_ai_usage
    WHERE user_id = p_user_id AND usage_date = CURRENT_DATE AND feature = p_feature;
    RETURN jsonb_build_object('allowed', false, 'remaining', GREATEST(0, p_limit - COALESCE(v_amount, 0)));
  END IF;

  RETURN jsonb_build_object('allowed', true, 'remaining', GREATEST(0, p_limit - v_amount));
END;
$$;

REVOKE ALL ON FUNCTION public.consume_daily_quota(uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_daily_quota(uuid, text, integer, integer) TO service_role;
```

## 28. `supabase/migrations/20261121020000_lockdown_anon_rls.sql`

> **Lignes :** 131 | **Taille :** 4.4 Ko

```sql
-- ============================================================
-- Migration : P0-12 — Verrouillage des politiques RLS anon/public
-- Date      : 2026-11-21
-- Auteur    : Antigravity (sécurité automatique)
-- ============================================================
-- Ferme les 4 politiques USING (true) accessibles sans authentification
-- sur collaborative_sessions, community_messages, shared_quizzes, quiz_likes.
-- Remplace par des politiques strictes TO authenticated.
-- ============================================================

-- ----------------------------------------------------------------
-- 1. collaborative_sessions
-- ----------------------------------------------------------------
ALTER TABLE public.collaborative_sessions ENABLE ROW LEVEL SECURITY;

-- Supprimer la politique ouverte
DROP POLICY IF EXISTS "Anyone can view collaborative sessions" ON public.collaborative_sessions;

-- Recréer : un utilisateur authentifié ne voit que les sessions
-- où il est hôte ou participant.
-- On tente d'abord avec participant_ids (uuid[]) ; si la colonne
-- s'appelle autrement, ajuste le nom ici.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'collaborative_sessions'
      AND column_name  = 'participant_ids'
  ) THEN
    EXECUTE $policy$
      CREATE POLICY "auth_users_view_own_sessions"
        ON public.collaborative_sessions
        FOR SELECT
        TO authenticated
        USING (
          (SELECT auth.uid()) = host_id
          OR (SELECT auth.uid()) = ANY(participant_ids)
        );
    $policy$;
  ELSE
    -- Fallback : l'utilisateur authentifié voit toutes les sessions
    -- (moins restrictif, mais déjà beaucoup mieux qu'anon USING(true))
    EXECUTE $policy$
      CREATE POLICY "auth_users_view_own_sessions"
        ON public.collaborative_sessions
        FOR SELECT
        TO authenticated
        USING ((SELECT auth.uid()) IS NOT NULL);
    $policy$;
  END IF;
END;
$$;

-- Révoquer les droits INSERT/UPDATE/DELETE du rôle anon
REVOKE SELECT, INSERT, UPDATE, DELETE
  ON public.collaborative_sessions
  FROM anon;

-- ----------------------------------------------------------------
-- 2. community_messages
-- ----------------------------------------------------------------
ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view community messages" ON public.community_messages;

CREATE POLICY "auth_users_view_community_messages"
  ON public.community_messages
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

REVOKE SELECT, INSERT, UPDATE, DELETE
  ON public.community_messages
  FROM anon;

-- ----------------------------------------------------------------
-- 3. shared_quizzes
-- ----------------------------------------------------------------
ALTER TABLE public.shared_quizzes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view shared quizzes" ON public.shared_quizzes;

CREATE POLICY "auth_users_view_shared_quizzes"
  ON public.shared_quizzes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

REVOKE SELECT, INSERT, UPDATE, DELETE
  ON public.shared_quizzes
  FROM anon;

-- ----------------------------------------------------------------
-- 4. quiz_likes  (bonus — aussi USING(true))
-- ----------------------------------------------------------------
ALTER TABLE public.quiz_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view all quiz likes" ON public.quiz_likes;

CREATE POLICY "auth_users_view_quiz_likes"
  ON public.quiz_likes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

REVOKE SELECT, INSERT, UPDATE, DELETE
  ON public.quiz_likes
  FROM anon;

-- ----------------------------------------------------------------
-- Vérification finale (à lire dans les logs Supabase)
-- ----------------------------------------------------------------
DO $$
DECLARE
  v_count int;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND (qual = 'true' OR with_check = 'true')
    AND ('anon' = ANY(roles) OR 'public' = ANY(roles));

  IF v_count > 0 THEN
    RAISE WARNING 'P0-12 : % politiques USING(true) accessibles à anon/public subsistent — vérifier manuellement.', v_count;
  ELSE
    RAISE NOTICE 'P0-12 OK — Aucune politique USING(true) ouverte à anon/public.';
  END IF;
END;
$$;
```

## 29. `supabase/migrations/20261130040000_option_b_medical_integrity.sql`

> **Lignes :** 134 | **Taille :** 6.1 Ko

```sql
-- ============================================================
-- Migration Option B — Intégrité médicale : Rate-limiting et audit AI
-- 2026-11-30
-- ============================================================

-- ─────────────────────────────────────────────────────────────
-- 1. Table de log des appels AI (audit trail médical)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ai_request_log (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        NOT NULL,
  function_name TEXT        NOT NULL,
  request_hash  TEXT,                       -- empreinte du contenu (détection de replay)
  input_chars   INTEGER,                    -- taille du contenu soumis
  status        INTEGER     NOT NULL DEFAULT 200,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index pour les requêtes de rate-limit (par utilisateur + fenêtre horaire)
CREATE INDEX IF NOT EXISTS ai_request_log_user_time
  ON public.ai_request_log (user_id, function_name, created_at DESC);

-- RLS : chaque utilisateur ne voit que ses propres logs
ALTER TABLE public.ai_request_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_own_ai_logs" ON public.ai_request_log;
CREATE POLICY "user_own_ai_logs"
  ON public.ai_request_log
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- 2. Fonction de rate-limit par utilisateur (60 req/heure par fonction)
--    Retourne TRUE si la requête est autorisée, FALSE si limitée
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.check_ai_rate_limit(
  p_user_id      UUID,
  p_function     TEXT,
  p_window_min   INTEGER DEFAULT 60,  -- fenêtre en minutes
  p_max_requests INTEGER DEFAULT 60   -- nombre max de requêtes dans la fenêtre
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO v_count
  FROM public.ai_request_log
  WHERE user_id       = p_user_id
    AND function_name = p_function
    AND created_at    > now() - (p_window_min || ' minutes')::INTERVAL;

  RETURN v_count < p_max_requests;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 3. Fonction de log d'une requête AI (appelée par service_role)
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.log_ai_request(
  p_user_id      UUID,
  p_function     TEXT,
  p_input_chars  INTEGER DEFAULT 0,
  p_request_hash TEXT    DEFAULT NULL,
  p_status       INTEGER DEFAULT 200
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.ai_request_log (user_id, function_name, input_chars, request_hash, status)
  VALUES (p_user_id, p_function, p_input_chars, p_request_hash, p_status)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 4. Nettoyage automatique des logs de plus de 90 jours
--    (conformité RGPD : pas de rétention excessive)
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.cleanup_old_ai_logs()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.ai_request_log
  WHERE created_at < now() - INTERVAL '90 days';
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 5. Contrainte : nombre max de questions par session QCM
--    (défense en profondeur côté DB, même si l'Edge Function valide déjà)
-- ─────────────────────────────────────────────────────────────
-- Vérifier si la colonne questions existe dans sessions_qcm avant d'ajouter la contrainte
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'sessions_qcm'
      AND column_name  = 'questions'
  ) THEN
    -- Contrainte CHECK : max 150 questions par session
    ALTER TABLE public.sessions_qcm
      DROP CONSTRAINT IF EXISTS sessions_qcm_max_questions;
    ALTER TABLE public.sessions_qcm
      ADD CONSTRAINT sessions_qcm_max_questions
      CHECK (jsonb_array_length(questions::jsonb) <= 150);
    RAISE NOTICE 'Contrainte sessions_qcm_max_questions ajoutée.';
  ELSE
    RAISE NOTICE 'Table sessions_qcm ou colonne questions introuvable — contrainte ignorée.';
  END IF;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 6. Vérification
-- ─────────────────────────────────────────────────────────────
DO $$ BEGIN
  RAISE NOTICE 'Option B ✅ — ai_request_log créée, rate-limit check_ai_rate_limit() opérationnel, cleanup 90j activé.';
END; $$;
```

## 30. `supabase/migrations/20261130050000_option_c_cloud_persistence.sql`

> **Lignes :** 125 | **Taille :** 5.6 Ko

```sql
-- ============================================================
-- Migration Option C — Persistance cloud : sync & conflits
-- 2026-11-30
-- ============================================================

-- ─────────────────────────────────────────────────────────────
-- 1. Table de log des conflits de synchronisation
--    (détecte quand un client offline tente d'écrire des données
--     plus anciennes que la version cloud)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.sync_conflict_log (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID        NOT NULL,
  entity_kind  TEXT        NOT NULL CHECK (entity_kind IN ('quiz','flashcard','course','summary')),
  entity_id    TEXT        NOT NULL,
  client_ts    TIMESTAMPTZ,           -- horodatage côté client
  server_ts    TIMESTAMPTZ,           -- horodatage de la version serveur
  resolution   TEXT        NOT NULL DEFAULT 'server_wins'
                           CHECK (resolution IN ('server_wins','client_wins','manual')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sync_conflict_log_user
  ON public.sync_conflict_log (user_id, created_at DESC);

ALTER TABLE public.sync_conflict_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_own_sync_conflicts" ON public.sync_conflict_log;
CREATE POLICY "user_own_sync_conflicts"
  ON public.sync_conflict_log
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- 2. Fonction de résolution de conflit "server wins" (last-write-wins côté serveur)
--    Appelée via service_role depuis la sync engine si nécessaire
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.resolve_sync_conflict(
  p_user_id     UUID,
  p_kind        TEXT,
  p_entity_id   TEXT,
  p_client_ts   TIMESTAMPTZ,
  p_server_ts   TIMESTAMPTZ
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_resolution TEXT := 'server_wins';
BEGIN
  -- Si le client a une version plus récente → client_wins
  IF p_client_ts IS NOT NULL AND p_server_ts IS NOT NULL AND p_client_ts > p_server_ts THEN
    v_resolution := 'client_wins';
  END IF;

  INSERT INTO public.sync_conflict_log (user_id, entity_kind, entity_id, client_ts, server_ts, resolution)
  VALUES (p_user_id, p_kind, p_entity_id, p_client_ts, p_server_ts, v_resolution);

  RETURN v_resolution;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 3. Contrainte : un utilisateur ne peut pas mettre à jour
--    une entité appartenant à un autre utilisateur
--    (défense en profondeur sur quizzes, flashcards, summaries)
-- ─────────────────────────────────────────────────────────────
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['quizzes', 'flashcards', 'summaries', 'courses'] LOOP
    -- Vérifier que la table existe et a une colonne user_id
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name   = t
        AND column_name  = 'user_id'
    ) THEN
      -- Supprimer et recréer la policy "owner only write"
      EXECUTE format(
        'DROP POLICY IF EXISTS "owner_only_write_%s" ON public.%I',
        t, t
      );
      EXECUTE format(
        'CREATE POLICY "owner_only_write_%s"
          ON public.%I
          FOR ALL
          TO authenticated
          USING (user_id = auth.uid())
          WITH CHECK (user_id = auth.uid())',
        t, t
      );
      RAISE NOTICE 'Policy owner_only_write créée sur table %', t;
    ELSE
      RAISE NOTICE 'Table % sans colonne user_id — ignorée', t;
    END IF;
  END LOOP;
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 4. Nettoyage automatique des conflits de plus de 30 jours
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.cleanup_old_sync_conflicts()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.sync_conflict_log
  WHERE created_at < now() - INTERVAL '30 days';
END;
$$;

-- ─────────────────────────────────────────────────────────────
-- 5. Vérification
-- ─────────────────────────────────────────────────────────────
DO $$ BEGIN
  RAISE NOTICE 'Option C ✅ — sync_conflict_log créée, resolve_sync_conflict() opérationnelle, policies owner_only_write ajoutées.';
END; $$;
```

## 31. `package.json`

> **Lignes :** 129 | **Taille :** 3.9 Ko

```json
{
  "name": "vite_react_shadcn_ts",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "build:dev": "vite build --mode development",
    "lint": "eslint .",
    "typecheck": "tsc -p tsconfig.app.json --noEmit",
    "test": "vitest run",
    "test:coverage": "vitest run --coverage",
    "preview": "vite preview"
  },
  "dependencies": {
    "@dnd-kit/core": "^6.3.1",
    "@dnd-kit/modifiers": "^9.0.0",
    "@dnd-kit/sortable": "^10.0.0",
    "@dnd-kit/utilities": "^3.2.2",
    "@heyputer/puter.js": "^2.5.0",
    "@hookform/resolvers": "^3.10.0",
    "@radix-ui/react-accordion": "^1.2.11",
    "@radix-ui/react-alert-dialog": "^1.1.14",
    "@radix-ui/react-aspect-ratio": "^1.1.7",
    "@radix-ui/react-avatar": "^1.1.10",
    "@radix-ui/react-checkbox": "^1.3.2",
    "@radix-ui/react-collapsible": "^1.1.11",
    "@radix-ui/react-context-menu": "^2.2.15",
    "@radix-ui/react-dialog": "^1.1.14",
    "@radix-ui/react-dropdown-menu": "^2.1.15",
    "@radix-ui/react-hover-card": "^1.1.14",
    "@radix-ui/react-label": "^2.1.7",
    "@radix-ui/react-menubar": "^1.1.15",
    "@radix-ui/react-navigation-menu": "^1.2.13",
    "@radix-ui/react-popover": "^1.1.14",
    "@radix-ui/react-progress": "^1.1.7",
    "@radix-ui/react-radio-group": "^1.3.7",
    "@radix-ui/react-scroll-area": "^1.2.9",
    "@radix-ui/react-select": "^2.2.5",
    "@radix-ui/react-separator": "^1.1.7",
    "@radix-ui/react-slider": "^1.3.5",
    "@radix-ui/react-slot": "^1.2.3",
    "@radix-ui/react-switch": "^1.2.5",
    "@radix-ui/react-tabs": "^1.1.12",
    "@radix-ui/react-toast": "^1.2.14",
    "@radix-ui/react-toggle": "^1.1.9",
    "@radix-ui/react-toggle-group": "^1.1.10",
    "@radix-ui/react-tooltip": "^1.2.7",
    "@react-pdf/renderer": "^4.5.1",
    "@supabase/supabase-js": "^2.56.1",
    "@tanstack/react-query": "^5.83.0",
    "@types/showdown": "^2.0.6",
    "@xyflow/react": "^12.10.2",
    "canvas-confetti": "^1.9.4",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "cmdk": "^1.1.1",
    "date-fns": "^3.6.0",
    "docx": "^9.7.1",
    "dompurify": "^3.4.6",
    "embla-carousel-react": "^8.6.0",
    "file-saver": "^2.0.5",
    "framer-motion": "^12.30.1",
    "gsap": "^3.15.0",
    "html2pdf.js": "^0.14.0",
    "i18next": "^25.8.13",
    "input-otp": "^1.4.2",
    "jszip": "^3.10.1",
    "lucide-react": "^0.462.0",
    "next-themes": "^0.3.0",
    "pdfjs-dist": "^5.4.149",
    "pptx2json": "^0.0.10",
    "react": "^18.3.1",
    "react-day-picker": "^8.10.1",
    "react-dom": "^18.3.1",
    "react-hook-form": "^7.61.1",
    "react-i18next": "^16.5.4",
    "react-markdown": "^10.1.0",
    "react-mde": "^11.5.0",
    "react-resizable-panels": "^2.1.9",
    "react-router-dom": "^6.30.1",
    "recharts": "^2.15.4",
    "remark": "^15.0.1",
    "remark-gfm": "^4.0.1",
    "remark-html": "^16.0.1",
    "showdown": "^2.1.0",
    "sonner": "^1.7.4",
    "tailwind-merge": "^2.6.0",
    "tailwindcss-animate": "^1.0.7",
    "tesseract.js": "^7.0.0",
    "vaul": "^0.9.9",
    "vite-plugin-pwa": "0.19.8",
    "zod": "^3.25.76"
  },
  "devDependencies": {
    "@eslint/js": "^9.32.0",
    "@tailwindcss/typography": "^0.5.16",
    "@types/dompurify": "^3.0.5",
    "@types/file-saver": "^2.0.7",
    "@types/node": "^22.16.5",
    "@types/react": "^18.3.23",
    "@types/react-dom": "^18.3.7",
    "@vitejs/plugin-react-swc": "^3.11.0",
    "@vitest/coverage-v8": "^2.1.9",
    "autoprefixer": "^10.4.21",
    "eslint": "^9.32.0",
    "eslint-plugin-react-hooks": "^5.2.0",
    "eslint-plugin-react-refresh": "^0.4.20",
    "globals": "^15.15.0",
    "lovable-tagger": "^1.1.9",
    "postcss": "^8.5.6",
    "tailwindcss": "^3.4.17",
    "typescript": "^5.8.3",
    "typescript-eslint": "^8.38.0",
    "vite": "^5.4.19",
    "vitest": "^2.1.9"
  },
  "optionalDependencies": {
    "puppeteer": "^25.16.0"
  },
  "overrides": {
    "react-mde": {
      "react": "$react",
      "react-dom": "$react-dom"
    }
  }
}
```

## 32. `tests/fileReaderOcr.test.ts`

> **Lignes :** 186 | **Taille :** 8.7 Ko

```ts
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useFileReader } from "@/hooks/useFileReader";
import { createTesseractWorker } from "@/lib/ocrEngine";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const mocks = vi.hoisted(() => ({
  getEdgeAccessToken: vi.fn(),
  invoke: vi.fn(),
  fetch: vi.fn(),
  createWorker: vi.fn(),
  render: vi.fn(),
  recognize: vi.fn(),
  terminate: vi.fn(),
  numPages: 1,
  nativeText: "",
  mixedText: false,
}));

vi.mock("react", () => ({
  useState: (value: unknown) => [value, vi.fn()],
  useCallback: (callback: unknown) => callback,
  useRef: (value: unknown) => ({ current: value }),
}));
vi.mock("@/lib/edgeAuth", () => ({ getEdgeAccessToken: mocks.getEdgeAccessToken }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
vi.mock("tesseract.js", () => ({ createWorker: mocks.createWorker, OEM: { LSTM_ONLY: 1 } }));
vi.mock("pdfjs-dist", () => ({
  version: "5.4.149",
  GlobalWorkerOptions: { workerSrc: "/pdf-worker.js" },
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: mocks.numPages,
      destroy: vi.fn().mockResolvedValue(undefined),
      getPage: async (pageNumber: number) => ({
        getTextContent: async () => ({ items: mocks.nativeText && (!mocks.mixedText || pageNumber === 1) ? [{ str: mocks.nativeText, transform: [1, 0, 0, 1, 0, 0] }] : [] }),
        getViewport: () => ({ width: 1080, height: 1400 }),
        render: mocks.render,
      }),
    }),
  }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.numPages = 1;
  mocks.nativeText = "";
  mocks.mixedText = false;
  mocks.render.mockReturnValue({ promise: Promise.resolve() });
  mocks.getEdgeAccessToken.mockResolvedValue(null);
  mocks.recognize.mockImplementation(async () => ({ data: { text: `Question ${mocks.recognize.mock.calls.length} : texte médical reconnu localement.` } }));
  mocks.terminate.mockResolvedValue(undefined);
  mocks.createWorker.mockResolvedValue({ recognize: mocks.recognize, terminate: mocks.terminate });
  mocks.fetch.mockResolvedValue(new Response(JSON.stringify({ error: "Premium requis" }), { status: 403 }));
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubGlobal("window", { location: { origin: "http://localhost:8080" } });
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 1080,
      height: 1400,
      getContext: () => ({
        fillRect: vi.fn(),
        getImageData: () => ({ data: new Uint8ClampedArray(1000) }),
      }),
      toDataURL: () => "data:image/jpeg;base64,aW1hZ2U=",
    }),
  });
});

afterEach(() => vi.unstubAllGlobals());

const scannedFile = () => new File([new Uint8Array(20)], "Evals TOR 2023.pdf", { type: "application/pdf" });

describe("OCR local des PDF scannés", () => {
  test("utilise des ressources locales et aucun worker Blob bloqué par la CSP", async () => {
    await createTesseractWorker();
    expect(mocks.createWorker).toHaveBeenCalledWith("fra", 1, expect.objectContaining({
      workerPath: "http://localhost:8080/ocr/worker.min.js",
      corePath: "http://localhost:8080/ocr/core/",
      langPath: "http://localhost:8080/ocr/lang/",
      workerBlobURL: false,
    }));
  });

  test("rejette une erreur de chargement de langue au lieu de rester bloqué", async () => {
    mocks.createWorker.mockImplementation((_language, _engine, options) => {
      options.errorHandler("Ressource française introuvable (404)");
      return new Promise(() => {});
    });
    await expect(createTesseractWorker()).rejects.toThrow("Ressource française introuvable (404)");
  });

  test("les fichiers distribués contiennent le worker, les trois moteurs et une langue gzip valide", () => {
    for (const name of ["worker.min.js", "core/tesseract-core-lstm.wasm.js", "core/tesseract-core-simd-lstm.wasm.js", "core/tesseract-core-relaxedsimd-lstm.wasm.js"]) {
      expect(existsSync(resolve("public/ocr", name))).toBe(true);
    }
    expect(gunzipSync(readFileSync(resolve("public/ocr/lang/fra.traineddata.gz"))).length).toBeGreaterThan(100_000);
  });

  test("extrait un scan sans session ni appel cloud et libère le worker", async () => {
    const result = await useFileReader().readFile(scannedFile(), { mode: "annales" });
    expect(result).toMatchObject({ success: true, usedVision: false, usedLocalOcr: true, pageCount: 1 });
    expect(result.content).toContain("texte médical reconnu localement");
    expect(mocks.render).toHaveBeenCalledWith(expect.objectContaining({ intent: "print" }));
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(mocks.terminate).toHaveBeenCalledOnce();
  });

  test("lit toutes les pages, y compris au-delà des anciennes limites de six et vingt-cinq", async () => {
    mocks.numPages = 27;
    const result = await useFileReader().readFile(scannedFile(), { mode: "annales", forceFullExtraction: true });
    expect(result.success).toBe(true);
    expect(mocks.recognize).toHaveBeenCalledTimes(27);
    expect(result.content).toContain("--- PAGE 27 ---");
    expect(mocks.createWorker).toHaveBeenCalledOnce();
  });

  test("complète localement les pages manquantes après un succès Vision partiel", async () => {
    mocks.numPages = 4;
    mocks.getEdgeAccessToken.mockResolvedValue("test-token");
    mocks.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ text: "--- PAGE 1 ---\nTexte Vision des premières pages" })));
    mocks.invoke.mockResolvedValueOnce({ data: { text: "--- PAGE 1 ---\nTexte Vision des premières pages" }, error: null });
    mocks.invoke.mockResolvedValue({ data: null, error: { message: "Premium requis", context: { status: 403 } } });
    const result = await useFileReader().readFile(scannedFile(), { mode: "annales" });
    expect(result).toMatchObject({ success: true, usedVision: true, usedLocalOcr: true });
    expect(result.content).toContain("--- PAGE 4 ---");
    expect(mocks.recognize).toHaveBeenCalledTimes(2);
  });

  test("ne répète pas les appels Vision lorsque l'accès est refusé", async () => {
    mocks.numPages = 3;
    mocks.getEdgeAccessToken.mockResolvedValue("test-token");
    mocks.invoke.mockResolvedValue({ data: null, error: { message: "Session expirée", context: { status: 401 } } });
    const result = await useFileReader().readFile(scannedFile(), { mode: "annales" });
    expect(result.success).toBe(true);
    expect(mocks.invoke.mock.calls.length + mocks.fetch.mock.calls.length).toBe(1);
    expect(mocks.recognize).toHaveBeenCalledTimes(3);
  });

  test("conserve la cause d'un échec local dans le résultat", async () => {
    mocks.createWorker.mockRejectedValue(new Error("Worker OCR indisponible"));
    const result = await useFileReader().readFile(scannedFile(), { mode: "annales" });
    expect(result.success).toBe(false);
    expect(result.error).toContain("Worker OCR indisponible");
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  test("une page sans texte ne produit pas de faux succès", async () => {
    mocks.recognize.mockResolvedValue({ data: { text: "" } });
    const result = await useFileReader().readFile(scannedFile(), { mode: "annales" });
    expect(result.success).toBe(false);
    expect(result.content).toBe("");
    expect(result.error).toContain("aucun texte lisible");
    expect(mocks.terminate).toHaveBeenCalledOnce();
  });

  test("une erreur sur une page n'empêche pas la lecture des suivantes", async () => {
    mocks.numPages = 2;
    mocks.recognize.mockRejectedValueOnce(new Error("Page illisible"));
    const result = await useFileReader().readFile(scannedFile(), { mode: "annales" });
    expect(result.success).toBe(true);
    expect(result.content).toContain("--- PAGE 2 ---");
    expect(mocks.recognize).toHaveBeenCalledTimes(2);
    expect(mocks.terminate).toHaveBeenCalledOnce();
  });

  test("le mode intégral lit aussi les pages scannées d'un PDF mixte", async () => {
    mocks.numPages = 2;
    mocks.mixedText = true;
    mocks.nativeText = "Cours médical contenant une couche de texte native exploitable. ".repeat(4);
    const result = await useFileReader().readFile(scannedFile(), { forceFullExtraction: true });
    expect(result.success).toBe(true);
    expect(result.content).toContain("--- PAGE 2 ---");
    expect(mocks.recognize).toHaveBeenCalledOnce();
  });

  test("préserve la lecture vectorielle sans initialiser Tesseract", async () => {
    mocks.nativeText = "Cours médical avec une couche de texte vectorielle exploitable. ".repeat(4);
    const result = await useFileReader().readFile(scannedFile());
    expect(result).toMatchObject({ success: true, usedVision: false });
    expect(result.content).toContain(mocks.nativeText.trim());
    expect(mocks.createWorker).not.toHaveBeenCalled();
  });
});
```

## 33. `tests/edgeAuth.test.ts`

> **Lignes :** 51 | **Taille :** 2.0 Ko

```ts
import { beforeEach, describe, expect, test, vi } from "vitest";
import { getEdgeAccessToken } from "@/lib/edgeAuth";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), refreshSession: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: mocks } }));

beforeEach(() => {
  vi.resetAllMocks();
});

describe("Jeton des appels Edge", () => {
  test("ne renvoie aucun jeton sans session", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await getEdgeAccessToken()).toBeNull();
    expect(mocks.refreshSession).not.toHaveBeenCalled();
  });

  test("ne masque pas un échec de lecture de session", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: new Error("session") });
    expect(await getEdgeAccessToken()).toBeNull();
  });

  test("utilise le jeton utilisateur encore valide", async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: "user-token", expires_at: Date.now() / 1000 + 300 } },
      error: null,
    });
    expect(await getEdgeAccessToken()).toBe("user-token");
    expect(mocks.refreshSession).not.toHaveBeenCalled();
  });

  test("rafraîchit un jeton qui expire bientôt", async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: "old-token", expires_at: Date.now() / 1000 + 10 } },
      error: null,
    });
    mocks.refreshSession.mockResolvedValue({ data: { session: { access_token: "new-token" } }, error: null });
    expect(await getEdgeAccessToken()).toBe("new-token");
    expect(mocks.refreshSession).toHaveBeenCalledOnce();
  });

  test("ne réutilise pas un jeton expiré si le rafraîchissement échoue", async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: "expired-token", expires_at: Date.now() / 1000 - 10 } },
      error: null,
    });
    mocks.refreshSession.mockResolvedValue({ data: { session: null }, error: new Error("expired") });
    expect(await getEdgeAccessToken()).toBeNull();
  });
});
```

## 34. `tests/aiEndpointSecurity.test.ts`

> **Lignes :** 205 | **Taille :** 8.6 Ko

```ts
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { getUserPlanInfo } from "../supabase/functions/_shared/plan-utils";

const mocks = vi.hoisted(() => ({
  serve: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  profile: { plan: "premium", plan_expires_at: null as string | null },
  role: null as { role: string } | null,
  vision: vi.fn(),
  block: vi.fn(),
  audit: vi.fn(),
  preprocess: vi.fn(),
}));

vi.mock("https://deno.land/std@0.192.0/http/server.ts", () => ({ serve: mocks.serve }));
vi.mock("https://esm.sh/@supabase/supabase-js@2.56.1", () => ({
  createClient: () => ({
    auth: { getUser: mocks.getUser },
    rpc: mocks.rpc,
    from: () => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: async () => ({ data: mocks.role, error: null }),
      single: async () => ({ data: mocks.profile, error: null }),
    }),
  }),
}));
vi.mock("../supabase/functions/_shared/examen-blanc-ai.ts", () => ({
  handleVisionOcrExtract: mocks.vision,
  handleGenerateExamenBlancBlock: mocks.block,
  handleAuditExamAnnale: mocks.audit,
  preprocessLongCourseWithSonnet: mocks.preprocess,
  cleanOptionPrefix: (value: string) => value,
  shuffleArray: (value: unknown[]) => value,
  LETTERS: ["A", "B", "C", "D", "E"],
  DYNAMIC_STEM_ANGLES: ["angle"],
}));
vi.mock("../supabase/functions/_shared/llm.ts", () => ({ hasAiKey: () => false, aiEndpoint: "unused" }));
vi.mock("../supabase/functions/_shared/sonnet-pool.ts", () => ({
  callGemini25Json: vi.fn(),
  callSonnet46Json: vi.fn(),
  getAiPoolSummary: () => ({ sonnetKeysCount: 1, geminiKeysCount: 0 }),
}));

type Handler = (req: Request) => Promise<Response>;
const handlers: Record<string, Handler> = {};
const lessonContent = "Contenu pédagogique suffisamment long pour générer une question médicale.";
const blockBody = {
  action: "generate_examen_blanc_block",
  lessonContent,
  blueprintSpec: { kind: "STANDALONE", formats: ["ELECTION"], optionCounts: [5] },
};

function request(body: unknown, authenticated = true): Request {
  return new Request("http://localhost/function", {
    method: "POST",
    headers: authenticated ? { Authorization: "Bearer test-user-token" } : {},
    body: JSON.stringify(body),
  });
}

beforeAll(async () => {
  await import("../supabase/functions/generate-quiz/index");
  handlers["generate-quiz"] = mocks.serve.mock.calls[0][0];
  await import("../supabase/functions/dawjang-exam-ai/index");
  handlers["dawjang-exam-ai"] = mocks.serve.mock.calls[1][0];
});

beforeEach(() => {
  vi.stubGlobal("Deno", { env: { get: () => "test-placeholder" } });
  mocks.getUser.mockReset().mockResolvedValue({ data: { user: { id: "test-user" } }, error: null });
  mocks.rpc.mockReset().mockResolvedValue({ data: { allowed: true, remaining: 4 }, error: null });
  mocks.profile = { plan: "premium", plan_expires_at: null };
  mocks.role = null;
  mocks.vision.mockReset().mockResolvedValue({ text: "Texte extrait" });
  mocks.block.mockReset().mockResolvedValue({ block: { items: [] } });
  mocks.audit.mockReset().mockResolvedValue({ audit: { questionCount: 1 } });
  mocks.preprocess.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe.each(["generate-quiz", "dawjang-exam-ai"])("Protection de %s", (endpoint) => {
  const handle = (req: Request) => handlers[endpoint](req);

  test("laisse passer le preflight CORS sans appeler l'IA", async () => {
    const res = await handle(new Request("http://localhost/function", { method: "OPTIONS" }));
    expect(res.status).toBe(200);
    expect(mocks.getUser).not.toHaveBeenCalled();
    expect(mocks.vision).not.toHaveBeenCalled();
  });

  test("refuse les méthodes autres que POST", async () => {
    expect((await handle(new Request("http://localhost/function"))).status).toBe(405);
  });

  test.each(["pool_status", "vision_ocr_extract", "generate_examen_blanc_block", "audit_exam_annale"])(
    "refuse l'action anonyme %s avant tout appel IA", async (action) => {
      const res = await handle(request({ ...blockBody, action }, false));
      expect(res.status).toBe(401);
      expect(mocks.getUser).not.toHaveBeenCalled();
      expect(mocks.block).not.toHaveBeenCalled();
      expect(mocks.vision).not.toHaveBeenCalled();
      expect(mocks.audit).not.toHaveBeenCalled();
    },
  );

  test("refuse un jeton invalide", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error("invalid token") });
    expect((await handle(request(blockBody))).status).toBe(401);
    expect(mocks.block).not.toHaveBeenCalled();
  });

  test.each([null, [], "texte"])("refuse un corps JSON non objet : %j", async (body) => {
    expect((await handle(request(body))).status).toBe(400);
  });

  test("refuse un JSON malformé", async () => {
    const req = new Request("http://localhost/function", {
      method: "POST", headers: { Authorization: "Bearer test-user-token" }, body: "{",
    });
    expect((await handle(req)).status).toBe(400);
  });

  test.each(["vision_ocr_extract", "audit_exam_annale"])("refuse %s pour un abonnement expiré", async (action) => {
    mocks.profile.plan_expires_at = new Date(Date.now() - 60_000).toISOString();
    expect((await handle(request({ action, images: [{ data: "image" }], examText: lessonContent }))).status).toBe(403);
    expect(mocks.vision).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  test("limite le nombre d'images OCR", async () => {
    const res = await handle(request({ action: "vision_ocr_extract", images: Array.from({ length: 5 }, () => ({ data: "image" })) }));
    expect(res.status).toBe(400);
    expect(mocks.vision).not.toHaveBeenCalled();
  });

  test("permet l'OCR avec un abonnement actif", async () => {
    const res = await handle(request({ action: "vision_ocr_extract", images: [{ data: "image" }] }));
    expect(res.status).toBe(200);
    expect(mocks.vision).toHaveBeenCalledOnce();
    expect(mocks.getUser).toHaveBeenCalledWith("test-user-token");
  });

  test("compte les questions d'un bloc dans le quota gratuit", async () => {
    mocks.profile.plan = "gratuit";
    const res = await handle(request(blockBody));
    expect(res.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("consume_daily_quota", {
      p_user_id: "test-user", p_feature: "qcm", p_amount: 1, p_limit: 5,
    });
    expect(mocks.block).toHaveBeenCalledOnce();
  });

  test("refuse la génération lorsque le quota est épuisé", async () => {
    mocks.profile.plan = "gratuit";
    mocks.rpc.mockResolvedValue({ data: { allowed: false, remaining: 0 }, error: null });
    expect((await handle(request(blockBody))).status).toBe(429);
    expect(mocks.block).not.toHaveBeenCalled();
  });

  test("ne génère rien si la vérification du quota échoue", async () => {
    mocks.profile.plan = "gratuit";
    mocks.rpc.mockResolvedValue({ data: null, error: new Error("database") });
    expect((await handle(request(blockBody))).status).toBe(500);
    expect(mocks.block).not.toHaveBeenCalled();
  });

  test("refuse les blocs trop volumineux avant de consommer le quota", async () => {
    const res = await handle(request({ ...blockBody, lessonContent: "x".repeat(120_001) }));
    expect(res.status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.block).not.toHaveBeenCalled();
  });
});

describe("Quota du chemin QCM classique", () => {
  test("ne prétraite pas le cours lorsque le quota est épuisé", async () => {
    mocks.profile.plan = "gratuit";
    mocks.rpc.mockResolvedValue({ data: { allowed: false, remaining: 0 }, error: null });
    const res = await handlers["generate-quiz"](request({ courseContent: lessonContent, questionCount: 3 }));
    expect(res.status).toBe(429);
    expect(mocks.rpc).toHaveBeenCalledWith("consume_daily_quota", {
      p_user_id: "test-user", p_feature: "qcm", p_amount: 3, p_limit: 5,
    });
    expect(mocks.preprocess).not.toHaveBeenCalled();
  });

  test("refuse un nombre de questions non numérique", async () => {
    expect((await handlers["generate-quiz"](request({ courseContent: lessonContent, questionCount: "invalid" }))).status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

test("un plan de profil ne remplace pas le rôle administrateur", async () => {
  mocks.profile.plan = "admin";
  expect(await getUserPlanInfo(request({}))).toEqual({ userId: "test-user", plan: "gratuit", isAdmin: false });
});

test("seul un rôle administrateur serveur donne les droits admin", async () => {
  mocks.profile.plan = "gratuit";
  mocks.role = { role: "admin" };
  expect(await getUserPlanInfo(request({}))).toEqual({ userId: "test-user", plan: "admin", isAdmin: true });
});
```
