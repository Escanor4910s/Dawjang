# ENGINE_STRICT_RULES — Compilateur Dual Universel de Synthèses (`rem-v3-dual`)

Ce fichier fait loi pour tout développeur humain ou agent IA intervenant sur le générateur et le lecteur de synthèses DawJang. Les tests CI (`tests/summaryAntiSabotage.test.ts`) bloquent toute régression violant ces règles.

---

## 1. Un seul moteur souverain (Zéro architecture parallèle)

- **Point d'entrée unique frontend :** `src/lib/summaryCompilerClient.ts` (`compileSummaryStrict`).
- **Point d'entrée unique backend :** `supabase/functions/summary-compiler/index.ts` (`verify_jwt = true` obligatoire dans `supabase/config.toml`).
- **Contrat de données unique :** `supabase/functions/_shared/summary-core/schema.ts` (`schemaVersion: "rem-v3-dual"`).
- **Isolation absolue Mode 1 / Mode 2 :**
  - **Branche A (`objectives_verbatim`)** retourne directement après la Passe 0 + lots Mode 1 (calibrage Bloom `cognitiveScope`, `courseNuances` sans jargon d'examen/QCM).
  - **Branche B (`drive_objective_strategy`)** exécute Passe 1 Forensique sur 100 % du cours (`questionLedger` → réconciliation déterministe `objectiveHits` + `outsideObjectiveHits`), Passe 2 (`objectives` + `outsideObjectiveBlocks` en parallèle) et Passe 3 Arsenal Jour J (`confrontationMatrix` optionnelle + `strategicTraps` + `operationalPlaybook` obligatoire ≥ 3 étapes).
- **Interdiction absolue** d'ajouter, réactiver ou chaîner depuis `src/pages/GenerateSummary.tsx` :
  - `buildDeterministicObjectiveSection`
  - `buildFallbackObjectiveSection`
  - `generateExhaustiveObjectivesSummary`
  - `executeArgonDualStagePipeline`
  - `generateMasterMedicalSummary`
  - `executeDualModelMedicalPipeline`
  - `verifyObjectivesSlideWithAI` (aucun appel IA caché lors de l'import d'un fichier)
  - Toute troncature de contexte de type `maxChars: 1850`.

## 2. Politique absolue : « Fail Loudly, Zero Fake Fallback »

- Si l'API LLM échoue, dépasse le quota ou renvoie un document rejeté par le Quality Gate (`HTTP 422 QUALITY_GATE_FAILED`), le moteur **DOIT** renvoyer une erreur explicite à l'utilisateur (`notify.error(...)`) et **NE DOIT JAMAIS** fabriquer, sauvegarder ni ouvrir un faux résumé de secours.
- L'audit forensique (`examForensics`) ne peut avoir le statut `"matched"` **QUE** si de vrais fichiers d'annales ont été fournis et contiennent de vraies questions concordantes consignées dans `questionLedger`. Sans correspondance réelle, le statut obligatoire est `"no_matching_questions"` ou `"no_exams_provided"`, et tous les `examHits` / `citedExamRef` sont verrouillés à vide côté serveur.

## 3. Universalité 100 % agnostique des disciplines

- Aucun profil statique de spécialité ne doit être injecté par le compilateur.
- La Passe 0 déduit dynamiquement `discipline`, `archetype` (9 archétypes universels), `structureSource`, `expectedAxes`, `cognitiveScope` et `mappedRefs` à partir du support fourni.
- `courseNuances` (Mode 1) et `strategicTraps` (Mode 2) autorisent `min(0)`.
- Les formules mathématiques et chimiques sont rédigées en **Unicode lisible** (`×`, `÷`, `≤`, `≥`, `↑`, `↓`, `²`, `³`, `α`, `β`, `→`) sans commandes LaTeX brutes (`\frac`, `\text`, `\alpha`, etc.).

## 4. Transport multimodal PDF sécurisé (zéro-RAM & anti-IDOR)

- PDF `≤ 20 Mo` : déposé temporairement dans le bucket `course-files` sous `${userId}/compiler-tmp/${uuid}.pdf` (`courseStoragePath`), vérifié côté serveur (`storagePath.startsWith(`${userId}/`)`), transmis par URL signée HTTPS temporaire (zéro-RAM Deno) sur OpenRouter ou Gemini Files API si clé native configurée, puis supprimé dans `finally`.
- Textes bruts (DOCX/PPTX/collé) : découpés en `[DIAPO N]` ou `[SECTION N]` avec suppression générique des pieds de page récurrents (`> 40 %` des segments).

## 5. Quality Gate universel bloquant

Toute sortie finale passe par `validateCompiledSummaryV3` (`supabase/functions/_shared/summary-core/quality-gate.ts`) qui bloque (`HTTP 422`) :
- les phrases génériques / remplissages IA interdits (`BANNED_TEMPLATE_PHRASE`) ;
- les pièges portant uniquement sur la mécanique d'un format de QCM (`FORMAT_ONLY_TRAP`) ;
- les commandes LaTeX brutes (`RAW_LATEX_LEAK`) et astérisques orphelins (`RAW_ARTIFACT_LEAK`) ;
- les `sourceRefs` hors bornes (`< 1` ou `> totalSourceUnits`) y compris sur `outsideObjectiveBlocks`, `confrontationMatrix` et `operationalPlaybook` ;
- les numéros d'objectifs dupliqués (`DUPLICATE_OBJECTIVE`) ;
- toute fuite de jargon d'annales en Mode 1 (`MODE1_EXAM_JARGON_LEAK`) ;
- toute preuve d'annale fabriquée (`MODE2_FAKE_EXAM_EVIDENCE`), matrice placeholder (`MODE2_PLACEHOLDER_MATRIX`) ou démarche opérationnelle absente (`MODE2_MISSING_PLAYBOOK`) en Mode 2 ;
- l'absence d'ancrage lexical vérifiable (`checkLexicalGrounding`, tolérant aux radicaux ≥ 5 caractères).

## 6. Rendu natif, rétrocompatibilité v2 & court-circuit des anciens sanitizers

- Les documents `rem-v3-dual` sont rendus bloc par bloc via `src/components/synthesis/RemDocumentRenderer.tsx` (avec sommaire unifié `getRemDocumentHeadings` et mode révision active).
- Les anciennes fiches `rem-v2-universal` déjà sauvegardées en base sont rejetées proprement par `isCompiledSummaryDocument` et retombent sans erreur sur leur Markdown déjà sauvegardé (`htmlContent`), tandis que `isRemV2UniversalMarkdown` court-circuite les anciens sanitizers pour les deux versions (`rem-v2` et `rem-v3`).
- Tous les lecteurs et exporteurs PDF/Word (`ObjectivesRenderer.tsx`, `argonPdfExport.ts`, `wordEngine.ts`) filtrent systématiquement les directives `@SYNTHESE_META_*`.

## 7. Commandes de validation obligatoires avant toute merge

```bash
npm run typecheck
npx vitest run
npm run build
```
