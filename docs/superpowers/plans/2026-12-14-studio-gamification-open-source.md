# DawJang Studio — Gamification 100 % Open-Source (Option A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the watermarked Rive Free `.riv` runtime with a 100 % open-source, zero-watermark full-body animated Dragon puppet engine (`GSAP 3.15` + `Framer Motion 12` + 13 anatomical WebP sprites + live SVG face/FX), modal-less video-game frosted-backdrop celebrations with a multi-wave center confetti geyser and flying XP orbs, metallic enamel badge medallions, and 4 distinct mode scripts (Dashboard Living Welcome, QCM/Flashcards anti-farming combos, 3-Act Duel Arena, and Solemn Examen Blanc Verdict) across 100 % of DawJang Studio.

**Architecture:** Port the calibrated 500×500 anatomical rig from `rive/dawjang-dragon/scene.rml` into a native GPU-composited SVG/WebP puppet (`DawJangDragonPuppet.tsx`) orchestrated by GSAP timelines and randomized autonomous micro-behaviors (`dragonChoreography.ts`), keeping `DawJangDragonRive.tsx` as a thin zero-WASM façade so all 13 studio routes keep working without import churn. Centralize celebration staging in `DragonAnnouncerStage.tsx` (modal-less full-viewport `backdrop-blur-xl` + `confettiGeyser.ts`) and `XpOrbFlightLayer.tsx`, driven by an ordered sequential queue (`Verdict → Evolution/Level-Up → Badge`) in `useGamification.ts` + `dragonEventBus.ts`.

**Tech Stack:** React 18, TypeScript 5.8, Vite 5, Tailwind CSS v3.4.17, `framer-motion` ^12.30.1, `gsap` ^3.15.0, `canvas-confetti` ^1.9.4, Web Audio API, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-studio-gamification-open-source-design.md`

---

## Global Constraints

- **Landing Page Strictly Untouched:** Never modify `/`, `Landing.tsx`, `Index.tsx`, or any public marketing route (`/about`, `/tarifs`, `/terms`, `/privacy`, `/auth`).
- **Zero Rive WASM / Zero Watermark:** No runtime file in `src/` may import `@rive-app/react-webgl2` or `@rive-app/webgl2/*.wasm`; production `dist/assets/` must contain zero `rive-*.wasm` files.
- **Zero New Dependencies:** Use only already-installed `framer-motion`, `gsap`, `canvas-confetti`, and native Web/SVG/Canvas APIs.
- **No Supabase Schema Changes:** All persistence stays client-side or uses existing Supabase tables/RPCs unchanged.
- **Tailwind CSS v3.4.17 Only:** Never use Tailwind v4 utilities (`shadow-xs`, `bg-primary/12`, `bg-emerald-500/18`, `bg-card/98`, `bg-background/78`, `no-scrollbar`, `backdrop-blur-xs`, `hover:opacity-92`).
- **Motion & Anti-AI-Slop Discipline:** GPU-only `transform` and `opacity` (no `transition: all`, no animating `width`/`height`/`top`/`left`, no `scale(0)` entry, no `ease-in` on UI entrances), hover effects gated with `@media (hover: hover) and (pointer: fine)` where applicable, full `prefers-reduced-motion` graceful fallback, semantic theme tokens across all 7 Studio themes (light & dark), zero emoji-as-UI-icon, zero neon purple-blue gradients.
- **Windows PowerShell 5.1 Shell:** Never chain terminal commands with bare `&&` or `||`; use `;` or separate calls.

## Review Focus

1. **Accidental backdrop dismiss during modal-less Tier 3 entrance:** Clicking rapidly on QCM/Exam submit must not dismiss a freshly opened modal-less blurred-backdrop celebration before the student sees it; enforce a 450 ms click-guard on backdrop click (`DragonAnnouncerStage.tsx`, tested in Task 4).
2. **Simultaneous Verdict + Level-Up + Badge unlock collision:** Completing an Exam or Duel that also levels up and unlocks a badge must queue in exact narrative order `Verdict → Evolution/Level-Up → Badge` (cap 3) with zero swallowed level-up and zero double Verdict (`useGamification.ts` + `dragonEventBus.ts`, tested in Task 4).
3. **QCM retry / "Refaire à zéro" XP & combo farming:** Retrying an already-answered question or resetting a series in `ConstructeurQCM` must never award duplicate XP or inflate answer combos (`useQcmSeriesStore.ts`, tested in Task 7).
4. **GSAP / confetti / `setTimeout` memory & animation leaks on rapid route unmount:** Navigating away mid-choreography or mid-geyser must immediately revert GSAP contexts (`gsap.context().revert()`) and cancel pending confetti wave timers so nothing fires on an unmounted route (`dragonChoreography.ts` & `confettiGeyser.ts`, tested in Tasks 2 & 3).
5. **Clinical Silence leakage between Exam setup/archives and active Exam:** Opening `/examen-blanc` studio/archives must NOT suppress intentional Dragon previews or post-submission Jury Verdicts, while `activeView === "exam"` (`ExamenBlanc.tsx`) and `phase === "running"` (`Exams.tsx`) MUST enforce strict silence and show the sleeping-Dragon pill (`dragonEventBus.ts`, tested in Tasks 1 & 8).

---

## File Structure Map

| File | Action | Responsibility |
| --- | --- | --- |
| `public/images/dragon-rig/*.webp` (13 files) | Create (copy from `rive/dawjang-dragon/assets/`) | Local transparent anatomical Dragon parts + evolution gear & props |
| `src/contexts/DragonRiveContext.tsx` | Modify | Zero-WASM sprite preloader preserving `DragonRiveProvider` / `useDragonRiveFile` exports |
| `src/lib/dragonAudio.ts` | Modify | Add `clash` (Duel intro) & `juryStamp` (Exam verdict) Web Audio cues |
| `src/lib/dragonEventBus.ts` | Modify | Add `greeting` stance, `examVerdict` / `duelVerdict` kinds, Verdict/Badge payload fields, dynamic `setExamSilentMode` override, expanded `triggerDragonDemo` variants |
| `src/lib/dragonChoreography.ts` | Create | GSAP 3.15 skeletal timeline builder (12 full-body stances + randomized autonomous living micro-behaviors + tap burst + stage visual scaling) |
| `src/components/mascot/DawJangDragonPuppet.tsx` | Create | 500×500 layered anatomical WebP + clipped SVG face/eyes/mouth/fire/halo/props rig with Framer Motion springs, IntersectionObserver pause, reduced-motion fallback |
| `src/components/mascot/DawJangDragonRive.tsx` | Modify | Thin zero-WASM façade delegating directly to `DawJangDragonPuppet` |
| `src/components/mascot/DawJangDragonMascot.tsx` | Modify | Add `greeting` quips + pass `size` hint so `xs`/`sm` skip micro-behaviors cleanly |
| `src/lib/confettiGeyser.ts` | Create | Multi-wave bottom-center Confetti Geyser engine (`levelUp`, `evolution`, `combo`, `duelVictory`, `examHonors`, `badgeUnlock`) with timer cancellation |
| `src/components/mascot/XpOrbFlightLayer.tsx` | Create | Portal-mounted GPU Bezier XP orb flight layer targeting `[data-dragon-xp-target="true"]` |
| `src/components/Layout.tsx` | Modify | Mount `<XpOrbFlightLayer />` globally in Studio layout |
| `src/components/mascot/DragonCompanionMedallion.tsx` | Modify | Mark `data-dragon-xp-target="true"` + absorption micro-bounce on XP orb arrival |
| `src/components/mascot/DragonAnnouncerStage.tsx` | Modify | Modal-less frosted-backdrop Tier 3 stage (Dragon + volumetric rays + BadgeMedallion / Jury Stamp / Duel Scoreboard + Geyser + 450 ms click-guard) + combo geyser wiring |
| `src/hooks/useGamification.ts` | Modify | Emit ordered sequential events (`Verdict → Evolution/Level-Up → Badge`), promote all 6 badge rarities to Tier 3 modal-less reveal, add `emitXpOrbFlight` trigger, avoid duplicate Exam/Duel verdicts |
| `src/components/gamification/BadgeMedallion.tsx` | Create | Beveled metallic/enamel 6-rarity SVG medallions with hover sheen & 3D pointer tilt |
| `src/components/gamification/BadgeDisplay.tsx` | Modify | Delegate `DistinctionHeraldicEmblem` to `BadgeMedallion`, upgrade Panthéon live demo playground with Duel/Exam/Evolution/Combo+Geyser/12-stance triggers |
| `src/components/dashboard/DashboardHeroBanner.tsx` | Modify | Promote Dragon to freestanding `96–112px` living stage + first-session `greeting` choreography + `data-dragon-xp-target="true"` |
| `src/pages/Dashboard.tsx` | Modify | Emit XP orbs on daily goal checks + pass session-greeting trigger cleanly |
| `src/types/quiz.ts` | Modify | Add optional `rewardedQuestionIds?: string[]` to `QuizSeriesSession` |
| `src/hooks/useQcmSeriesStore.ts` | Modify | Wire anti-farming `recordStudyAction` for `qcm_answer` (including nuanced QRM partial scores) & `qcm_session_complete`, plus examMode silent batch verdict |
| `src/components/quiz/ConstructeurQCM.tsx` | Modify | Emit XP orb coordinates on answer validation + connect silent examMode hook |
| `src/pages/Quiz.tsx` | Modify | Emit XP orb flight on correct answers |
| `src/components/duel/DuelArenaChoreography.tsx` | Create | Reusable 3-act Duel theatre (`DuelIntroClash`, `DuelMomentumBar`, modal-less `emitDuelVerdict`) |
| `src/pages/Duels.tsx` | Modify | Integrate `DuelArenaChoreography` + replace raw `localStorage.setItem` XP hack with `recordStudyAction({ type: "duel_complete", won })` |
| `src/pages/DuelGame.tsx` | Modify | Integrate `DuelArenaChoreography` + replace `addXP(...)` with `recordStudyAction({ type: "duel_complete", won })` + Rematch → `/duels` |
| `src/pages/ExamenBlanc.tsx` | Modify | Toggle `setExamSilentMode(activeView === "exam")` + emit modal-less Jury Verdict on copy submission |
| `src/pages/Exams.tsx` | Modify | Toggle `setExamSilentMode(phase === "running")` + wire `recordStudyAction({ type: "examen_blanc_complete", scorePercent })` + emit modal-less Jury Verdict |
| `tests/riveDragonGamification.test.ts` | Modify | Migrate obsolete Rive WASM / modal-box / 13-mood grep checks to new zero-WASM Puppet invariants |
| `tests/studioGamificationOverhaul.test.ts` | Create | Dedicated unit tests for `confettiGeyser`, `dragonChoreography`, sequential Tier 3 queueing, QCM anti-farming & QRM scoring, Duel verdict, and Exam dynamic silence |

---

### Task 1: Local Dragon Rig Assets, Zero-WASM Context, Event Bus Extensions & Audio Cues

**Files:**
- Create: `public/images/dragon-rig/*.webp` (13 files copied from `rive/dawjang-dragon/assets/`)
- Modify: `src/contexts/DragonRiveContext.tsx:1-138`
- Modify: `src/lib/dragonAudio.ts:4-208`
- Modify: `src/lib/dragonEventBus.ts:1-499`
- Test: `tests/studioGamificationOverhaul.test.ts`

**Interfaces:**
- Consumes: `rive/dawjang-dragon/assets/*.webp`
- Produces:
  - `DRAGON_RIG_ASSET_PATHS: Record<string, string>` and `DRAGON_RIG_BASE_PATH = "/images/dragon-rig"` from `src/contexts/DragonRiveContext.tsx`
  - `DragonRiveProvider`, `useDragonRiveFile`, `initLocalRiveWasm` (no-op shim), `verifyRiveAssetUrl` (returns `Promise<boolean>`), `resetRiveAssetVerificationCache` from `src/contexts/DragonRiveContext.tsx` (zero `@rive-app/*` imports)
  - `DragonSoundCue` extended with `"clash" | "juryStamp"` in `src/lib/dragonAudio.ts`
  - `DragonStance` extended with `"greeting"` (`normalizeDragonStance("greeting") === "greeting"`)
  - `DragonEventKind` extended with `"examVerdict" | "duelVerdict"`
  - `ExamMention = "major" | "admis" | "consolider"` and `DuelOutcome = "victory" | "defeat" | "draw"`
  - `DragonAnnouncementEvent` optional metadata: `examScore20?: number`, `examMention?: ExamMention`, `duelOutcome?: DuelOutcome`, `duelMyScore?: number`, `duelOpponentScore?: number`, `badgeCategory?: string`, `badgeTier?: number`, `badgeId?: string`, `primaryActionLabel?: string`, `onPrimaryActionId?: string`
  - `setExamSilentMode(active: boolean | null)` & `isExamSilentRoute(pathname?: string)` supporting dynamic active-exam toggling (`document.body.dataset.examSilentMode = "true" | "false"`) while preserving static path evaluation when `pathname` is explicitly passed
  - `triggerDragonDemo` extended `demoVariant?: "combo" | "wrong" | "evolution" | "duelVictory" | "examMajor" | "badgeUnlock"`

- [ ] **Step 1: Copy all 13 anatomical WebP sprites to `public/images/dragon-rig/`**

Run PowerShell copy command from `rive/dawjang-dragon/assets/*.webp` to `public/images/dragon-rig/` and verify exactly 13 `.webp` files exist.

- [ ] **Step 2: Write failing tests in `tests/studioGamificationOverhaul.test.ts`**

Add tests asserting:
1. All 13 expected WebP files exist in `public/images/dragon-rig/`.
2. `DragonRiveContext.tsx` contains zero `@rive-app` or `rive.wasm` references.
3. `normalizeDragonStance("greeting") === "greeting"`.
4. `playDragonSound("clash")` and `playDragonSound("juryStamp")` execute safely in Node (return `false` when disabled / no AudioContext, never throw).
5. `isExamSilentRoute("/examen-blanc") === true` and `isExamSilentRoute("/exams/123") === true` (static check), while dynamic `setExamSilentMode(false)` unlocks silence when `isExamSilentRoute()` is called with no `pathname` argument on `/examen-blanc`, and `setExamSilentMode(true)` locks silence.
6. `triggerDragonDemo(3, 2, 7, "Externe des Hôpitaux", { demoVariant: "examMajor" })` emits `kind: "examVerdict"`, `examMention: "major"`, `soundCue: "juryStamp"`, and `{ demoVariant: "duelVictory" }` emits `kind: "duelVerdict"`, `duelOutcome: "victory"`, `soundCue: "clash"`.

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts`
Expected: FAIL on missing exports/cues/variants.

- [ ] **Step 4: Implement `DragonRiveContext.tsx`, `dragonAudio.ts`, and `dragonEventBus.ts`**

- Rewrite `src/contexts/DragonRiveContext.tsx` with zero `@rive-app` imports; preload core anatomical sprites via `Image` objects in browser; expose `DRAGON_RIG_ASSET_PATHS` and backwards-compatible `DragonRiveProvider` / `useDragonRiveFile` (`status: "success"`, `riveFile: null`).
- Add `"clash"` (punchy metallic sawtooth+triangle impact chord) and `"juryStamp"` (solemn low brass thud + crisp crystalline confirmation) to `src/lib/dragonAudio.ts`.
- Extend `src/lib/dragonEventBus.ts` with `"greeting"`, `"examVerdict"`, `"duelVerdict"`, metadata fields, `QUIP_POOLS` entries for `examVerdict` and `duelVerdict`, dynamic `setExamSilentMode` (`"true"` / `"false"` / delete on `null`), and new `triggerDragonDemo` variants (`duelVictory`, `examMajor`, `badgeUnlock`).

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts`
Expected: PASS.

---

### Task 2: Full-Body Open-Source Dragon Puppet Engine & Zero-WASM Façade

**Files:**
- Create: `src/lib/dragonChoreography.ts`
- Create: `src/components/mascot/DawJangDragonPuppet.tsx`
- Modify: `src/components/mascot/DawJangDragonRive.tsx:1-447`
- Modify: `src/components/mascot/DawJangDragonMascot.tsx:108-299`
- Test: `tests/studioGamificationOverhaul.test.ts`

**Interfaces:**
- Consumes: `DRAGON_RIG_ASSET_PATHS` from `DragonRiveContext.tsx`, `normalizeDragonStance` & `DragonMood` / `DragonProp` / `DragonStageNumber` from `dragonEventBus.ts`, `playDragonSound` from `dragonAudio.ts`
- Produces:
  - `DRAGON_AUTONOMOUS_BEHAVIORS: readonly ["curiousTilt", "wingStretch", "playfulHop", "emberSneeze", "glanceAndDoubleBlink", "happyTailWag"]`
  - `pickNextAutonomousBehavior(last: AutonomousBehavior | null, rng?: () => number): AutonomousBehavior` (never repeats `last` consecutively)
  - `STAGE_WING_SCALES: Record<DragonStageNumber, number>` (`{ 1: 0.88, 2: 0.98, 3: 1.08, 4: 1.16, 5: 1.24 }`)
  - `createDragonRigTimeline(refs: DragonRigRefs, stance: NormalizedDragonStance, options: { stage: DragonStageNumber; isSpeaking: boolean; allowMicroBehaviors: boolean }): () => void` (returns cleanup calling `ctx.revert()` + clearing micro-behavior timers)
  - `playDragonTapReaction(refs: DragonRigRefs): void`
  - `DawJangDragonPuppet` React component (`viewBox="0 0 500 500"`, `data-dragon-runtime="puppet"`, `data-dragon-stance`, `data-dragon-stage`)
  - `DawJangDragonRive` thin façade preserving all existing props (`DRAGON_MOOD_INDEX` with 14 keys including `greeting`, `DRAGON_STATIC_HERO_SRC`, `DEFAULT_DRAGON_RIV_SRC`, `resetRiveBinaryCache`, zero `@rive-app` imports)

- [ ] **Step 1: Add failing tests in `tests/studioGamificationOverhaul.test.ts`**

Assert:
1. `pickNextAutonomousBehavior` never returns the same behavior twice in a row across 50 iterations.
2. `STAGE_WING_SCALES` strictly increases from stage 1 (`0.88`) to stage 5 (`1.24`).
3. `DRAGON_MOOD_INDEX` has 14 keys including `"greeting"`.
4. `DawJangDragonRive.tsx` has zero `@rive-app` imports and delegates to `DawJangDragonPuppet`.
5. `createDragonRigTimeline` cleanup function executes cleanly with no leaked timers when immediately invoked (Review Focus #4).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts`
Expected: FAIL on missing `dragonChoreography` module & 14 keys.

- [ ] **Step 3: Implement `src/lib/dragonChoreography.ts`**

Build the GSAP 3.15 skeletal animation controller using `gsap.context(...)`:
- Asynchronous organic breathing (torso `scaleY`/`y`, wings lagged +0.18 s, tail lagged +0.32 s, head gentle bob, inverse ground shadow).
- All 12 distinct full-body stance choreographies (`idle`, `greeting`, `focus`, `forging`, `celebrate`, `wrongWince`, `skeptical`, `streakFire`, `proudCoach`, `resting`, `levelUp`, `trumpetFanfare`-via-prop) with anticipation squash, stretch, wing/tail follow-through, eyelid blink scheduler, lip-sync mouth switching when `isSpeaking`, fire-breath pulsation strictly on `streakFire`, Zzz float on `resting`, halo levitation on stage 5.
- Autonomous living micro-behavior loop (3.8 s–8.2 s randomized interval, disabled when `!allowMicroBehaviors` so `xs`/`sm` thumbnails stay ultra-light).
- Immediate `playDragonTapReaction` (joyful belly-hop + wing flap + spark pop) and clean `ctx.revert()` + `clearTimeout` teardown.

- [ ] **Step 4: Implement `src/components/mascot/DawJangDragonPuppet.tsx`, rewrite `DawJangDragonRive.tsx` as zero-WASM façade, and update `DawJangDragonMascot.tsx`**

- Reconstruct the exact 500×500 layered hierarchy from `rive/dawjang-dragon/scene.rml` (`GroundShadow`, `AuraNode`, `TailPivot`, `FarWingPivot`, `NearWingPivot`, `FarArmPivot`, `TorsoSprite`, `NearArmPivot`, `Stage2CrestGem`, `Stage3Scarf`, `PropStethoscope`, `HeadPivot` → `HeadSprite` + `<clipPath>` eyes/lids/pupils/happy arcs + independent eyebrows + 7 mouth visemes + `FireBreathNode` + `Stage4Crown` + `Stage5Halo`, `PropFrontAnchor` for `trumpet`/`checklist`/`trophy`/`fireTorch`, and local `EmoteFxLayer` particles).
- Add Framer Motion `useSpring` soft full-body lean on pointer hover (only when `interactive && allowMicroBehaviors`) and `IntersectionObserver` + `document.visibilityState` pause when offscreen.
- Render `DRAGON_STATIC_HERO_SRC` (`/images/dragon-v2-hero.webp`) cleanly under `prefers-reduced-motion`.
- In `DawJangDragonMascot.tsx`, add `greeting` quips and pass `compact={size === "xs" || size === "sm"}` down to `DawJangDragonRive` / `DawJangDragonPuppet`.

- [ ] **Step 5: Run tests + typecheck**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts; npm run typecheck`
Expected: PASS with 0 TS errors.

---

### Task 3: Multi-Wave Confetti Geyser Engine & Flying XP Orbs Layer

**Files:**
- Create: `src/lib/confettiGeyser.ts`
- Create: `src/components/mascot/XpOrbFlightLayer.tsx`
- Modify: `src/components/Layout.tsx:1-179`
- Modify: `src/components/mascot/DragonCompanionMedallion.tsx:1-106`
- Test: `tests/studioGamificationOverhaul.test.ts`

**Interfaces:**
- Consumes: `canvas-confetti`, `framer-motion`
- Produces:
  - `ConfettiGeyserPreset = "levelUp" | "evolution" | "combo" | "comboMajor" | "duelVictory" | "examHonors" | "examAdmis" | "badgeUnlock" | "badgeRare"`
  - `fireConfettiGeyser(preset: ConfettiGeyserPreset, options?: { colors?: string[]; reducedMotion?: boolean }): () => void` (returns cancellation fn clearing scheduled wave timers)
  - `cancelActiveConfettiGeysers(): void`
  - `emitXpOrbFlight(payload: { amount: number; originX?: number; originY?: number; tone?: "emerald" | "gold" }): void`
  - `XpOrbFlightLayer` portal component mounted in `Layout.tsx`
  - `data-dragon-xp-target="true"` attribute + absorption pulse listener on `DragonCompanionMedallion.tsx`

- [ ] **Step 1: Add failing tests in `tests/studioGamificationOverhaul.test.ts`**

Assert:
1. `fireConfettiGeyser("levelUp")` schedules 3 distinct waves starting with vertical upward column (`angle: 90`, `origin.y >= 0.85`, `startVelocity >= 55`) and calling the returned cancel function prevents delayed waves 2 & 3 from firing (Review Focus #4).
2. `fireConfettiGeyser("evolution", { reducedMotion: true })` fires 0 confetti calls.
3. `emitXpOrbFlight` safely dispatches custom event without throwing in Node and notifies subscribed listeners with clamped orb count (`3..6`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts`
Expected: FAIL on missing `confettiGeyser` and `XpOrbFlightLayer`.

- [ ] **Step 3: Implement `src/lib/confettiGeyser.ts` and `src/components/mascot/XpOrbFlightLayer.tsx`**

- Implement multi-wave ballistic center-upward geyser presets in `confettiGeyser.ts` with `zIndex: 95`, `disableForReducedMotion: true`, and full timer registry cleanup.
- Implement `XpOrbFlightLayer.tsx` via `createPortal(..., document.body)` using GPU `transform` keyframes along a quadratic curve from `(originX, originY)` (or viewport bottom-center fallback) to the first visible `[data-dragon-xp-target="true"]` element, dispatching `"dawjang-xp-orb-landed"` on impact; no-op under `prefers-reduced-motion`.
- Mount `<XpOrbFlightLayer />` inside `Layout.tsx` right next to `<DragonAnnouncerStage />` and add `data-dragon-xp-target="true"` + 220 ms spring absorption pulse to `DragonCompanionMedallion.tsx`.

- [ ] **Step 4: Run tests + typecheck**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts; npm run typecheck`
Expected: PASS.

---

### Task 4: Modal-less Video-Game Celebration Stage & Sequential Queueing

**Files:**
- Modify: `src/components/mascot/DragonAnnouncerStage.tsx:1-706`
- Modify: `src/hooks/useGamification.ts:870-1210`
- Test: `tests/studioGamificationOverhaul.test.ts`

**Interfaces:**
- Consumes: `DawJangDragonRive` (Puppet façade), `fireConfettiGeyser` + `cancelActiveConfettiGeysers`, `BadgeMedallion` (or prop hook finalized in Task 5; use clean import or temporary inline until Task 5 — better: build `BadgeMedallion` before/alongside or wire clean render slot), `emitXpOrbFlight`, `DragonAnnouncementEvent` extended fields
- Produces:
  - Modal-less Tier 3 full-viewport blurred-backdrop celebration renderer in `DragonAnnouncerStage.tsx` (zero `bg-card` modal box, `backdrop-blur-xl`, volumetric radial glow, 240–290 px floating Dragon, 450 ms backdrop click-guard, Jury Stamp + animated `/20` roll-up for `examVerdict`, Duel Trophy scoreboard for `duelVerdict`, rotating Medallion spotlight for `badge`, 3-beat Evolution staging for `evolution`)
  - `shouldAllowBackdropDismiss(openedAt: number, now: number): boolean` exported helper (`now - openedAt >= 450`)
  - Ordered sequential event emission in `useGamification.ts` (`Verdict → Evolution/Level-Up → Badge` for all 6 rarities; no duplicate `perfectExam`/`duelVictory` when pages emit dedicated verdicts; `emitXpOrbFlight` triggered on positive XP awards)

- [ ] **Step 1: Add failing tests in `tests/studioGamificationOverhaul.test.ts`**

Assert:
1. `shouldAllowBackdropDismiss(1000, 1200) === false` and `shouldAllowBackdropDismiss(1000, 1450) === true` (Review Focus #1).
2. `DragonAnnouncerStage.tsx` has zero Tier 3 SaaS card box (`rounded-[28px] border border-border bg-card`) and uses modal-less `backdrop-blur-xl` + `fireConfettiGeyser`.
3. In `useGamification.ts`, completing a study action that triggers both a Level-Up and a Bronze badge emits **both** events sequentially (Level-Up Tier 3 + Badge Tier 3 — Review Focus #2), and all 6 badge rarities map to Tier 3 badge unlock announcements.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts`
Expected: FAIL.

- [ ] **Step 3: Refactor `DragonAnnouncerStage.tsx` and `useGamification.ts`**

- Replace Mode 3 modal card box in `DragonAnnouncerStage.tsx` with the modal-less video-game frosted-backdrop stage:
  - Full-viewport `backdrop-blur-xl bg-slate-950/45 dark:bg-black/60` with 450 ms `tier3OpenedAtRef` click-guard.
  - Translucent rotating volumetric rays + expanding energy ring behind the freestanding `h-[240px] w-[240px] sm:h-[290px] sm:w-[290px]` Dragon.
  - Dedicated floating HUD sub-layouts for:
    - `evolution` / `levelUp`: 3-beat stage transition (`Stade X → Stade Y`), floating XP progress line, `fireConfettiGeyser("evolution" | "levelUp")`.
    - `examVerdict`: animated wax/ink Jury Stamp (`MENTION MAJOR` / `ADMIS` / `À CONSOLIDER`) + rolling `/20` score counter + `fireConfettiGeyser("examHonors" | "examAdmis")` (none for `consolider`).
    - `duelVerdict`: Duel Trophy/Salute floating scoreboard (`VOUS X – Y ADVERSAIRE`) + `fireConfettiGeyser("duelVictory")` on win.
    - `badge`: floating giant `BadgeMedallion` rotating beside/above Dragon + `fireConfettiGeyser("badgeUnlock" | "badgeRare")`.
  - Fire `fireConfettiGeyser("combo")` on Mode 2a 5× combo and `fireConfettiGeyser("comboMajor")` on 8×/10×+ combos, cancelling active geysers on unmount.
- Refactor `useGamification.ts` emission block (`recordStudyAction`):
  - Emit `emitXpOrbFlight({ amount: xpAwarded })` on non-silent positive XP gain.
  - Replace mutually-exclusive `if/else if` for Tier 3 with sequential non-mutually-exclusive emissions ordered `evolution / levelUp` then each newly unlocked badge (all 6 rarities at Tier 3, capped cleanly by queue).
  - Add optional `deferVerdictToPage?: boolean` on `StudyActionPayload` so `ExamenBlanc.tsx`, `Exams.tsx`, `Duels.tsx`, and `DuelGame.tsx` emit their rich Verdict first before calling `recordStudyAction` (guaranteeing exact queue order: **Verdict → Evolution/Level-Up → Badge**).

- [ ] **Step 4: Run tests + typecheck**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts; npm run typecheck`
Expected: PASS.

---

### Task 5: Collectible Metallic/Enamel Badge Medallions & Panthéon Playground Overhaul

**Files:**
- Create: `src/components/gamification/BadgeMedallion.tsx`
- Modify: `src/components/gamification/BadgeDisplay.tsx:140-410` and Atelier Demo section
- Modify: `src/components/mascot/DragonAnnouncerStage.tsx` (render `<BadgeMedallion size="xl" />` inside Tier 3 `badge` reveal)
- Test: `tests/studioGamificationOverhaul.test.ts` & `tests/qcmV5Overhaul.test.ts`

**Interfaces:**
- Consumes: `BadgeRarity`, `renderBadgeIcon`
- Produces:
  - `BadgeMedallion` component (`rarity`, `category`, `tier`, `unlocked`, `size: "sm" | "md" | "lg" | "xl"`, `interactiveTilt?: boolean`, `sheen?: boolean`) with 6 multi-stop metallic bevel gradients, embossed inner ring, contrast-safe enamel center, `@media (hover: hover)` specular diagonal sheen, and 3D Framer Motion spring tilt on detail view
  - `DistinctionHeraldicEmblem` preserved inside `BadgeDisplay.tsx` delegating directly to `BadgeMedallion` (100 % compatible with `tests/qcmV5Overhaul.test.ts`)

- [ ] **Step 1: Add failing test in `tests/studioGamificationOverhaul.test.ts`**

Assert `BadgeMedallion.tsx` defines multi-stop `<linearGradient>` metallic specs for all 6 rarities (`bronze`, `argent`, `or`, `platine`, `obsidienne`, `celeste`), gates hover sheen properly, and `BadgeDisplay.tsx` includes demo buttons for `Verdict Duel`, `Verdict Examen Blanc`, and `Évolution sans modale` while retaining `DistinctionHeraldicEmblem`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `BadgeMedallion.tsx`, wire into `BadgeDisplay.tsx` & `DragonAnnouncerStage.tsx`**

- Build `BadgeMedallion.tsx` with distinct silhouette geometry per rarity (`bronze` coin, `argent` beveled octagon, `or` crested shield, `platine` faceted diamond, `obsidienne` crowned escutcheon, `celeste` 8-point sovereign star with golden halo), metallic specular highlight gradients, engraved roman tier numeral, and hardware-accelerated diagonal sheen sweep.
- Replace inline `DistinctionHeraldicEmblem` SVG body in `BadgeDisplay.tsx` with `<BadgeMedallion />` and enrich the Panthéon Atelier test bar with one-click live previews for **Combo ×5 + Geyser**, **Évolution (sans modale)**, **Victoire Duel**, **Verdict Examen (Major)**, **Déblocage Badge**, plus the full-body expression toggles including `Accueil (greeting)`.
- Wire `<BadgeMedallion size="xl" interactiveTilt sheen />` into `DragonAnnouncerStage.tsx`'s Tier 3 `badge` showcase.

- [ ] **Step 4: Run tests + typecheck**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts tests/qcmV5Overhaul.test.ts; npm run typecheck`
Expected: PASS.

---

### Task 6: Dashboard Living Welcome & Freestanding Dragon Stage

**Files:**
- Modify: `src/components/dashboard/DashboardHeroBanner.tsx:100-660`
- Modify: `src/pages/Dashboard.tsx` (daily goals XP orb origin & greeting sync)
- Test: `tests/studioGamificationOverhaul.test.ts`

**Interfaces:**
- Consumes: `DawJangDragonMascot` (`size="lg"`, `mood="greeting"`, full-body micro-behaviors enabled), `emitXpOrbFlight`, `fireConfettiGeyser`
- Produces:
  - `DASHBOARD_GREETING_SESSION_KEY = "dawjang_dragon_greeted_session_v1"`
  - Freestanding `96px` mobile / `112px` desktop Dragon stage inside `DashboardHeroBanner.tsx` (unclipped, interactive tap + live speech bubble + `greeting` full-body wave on first session arrival)
  - `data-dragon-xp-target="true"` on the Dashboard banner XP meter/badge with spring absorption feedback

- [ ] **Step 1: Add failing test in `tests/studioGamificationOverhaul.test.ts`**

Assert `DashboardHeroBanner.tsx` renders `DawJangDragonMascot` at `size="lg"`, uses `DASHBOARD_GREETING_SESSION_KEY` for first-session `greeting` choreography, exposes `data-dragon-xp-target="true"`, and stays free of Tailwind v4 classes.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts`
Expected: FAIL.

- [ ] **Step 3: Upgrade `DashboardHeroBanner.tsx` and wire XP orbs in `Dashboard.tsx`**

- Redesign the Dragon presence inside `DashboardHeroBanner.tsx` from the cramped 40 px circular button into a freestanding `h-24 w-24 sm:h-28 sm:w-28` living companion stage anchored cleanly alongside the greeting/XP header across all 4 banner themes (`studio`, `botanical`, `terracotta`, `mineral`) and all 7 Studio themes.
- On first mount per browser session (`!sessionStorage.getItem(DASHBOARD_GREETING_SESSION_KEY)`), trigger `mood="greeting"` for 3.2 s with a contextual welcome speech bubble (streak / FSRS due / daily protocol status), then transition smoothly into the contextual living idle mood (`streakFire`, `skeptical`, `proudCoach`, or `idle`) with autonomous full-body micro-behaviors active.
- In `Dashboard.tsx`, emit `emitXpOrbFlight` when checking a daily objective, and fire a mini celebratory confetti burst when completing the entire daily protocol.

- [ ] **Step 4: Run tests + typecheck**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts; npm run typecheck`
Expected: PASS.

---

### Task 7: `/qcm` ConstructeurQCM Full Gamification Wiring & Anti-Farming

**Files:**
- Modify: `src/types/quiz.ts` (`rewardedQuestionIds?: string[]` on `QuizSeriesSession`)
- Modify: `src/hooks/useQcmSeriesStore.ts` (anti-farming helper + `recordStudyAction` wiring)
- Modify: `src/components/quiz/ConstructeurQCM.tsx` (XP orb coordinates + silent examMode sync)
- Modify: `src/pages/Quiz.tsx` (XP orb flight on correct answer)
- Test: `tests/studioGamificationOverhaul.test.ts`

**Interfaces:**
- Consumes: `recordStudyAction` (`useGamification.ts`), `emitXpOrbFlight` (`XpOrbFlightLayer.tsx`), `setExamSilentMode`, `emitDragonEvent`
- Produces:
  - `evaluateQcmGamificationOutcome(params: { questionId: string; rewardedQuestionIds: string[]; isCorrect: boolean; discordanceScore?: number; examMode: boolean }): { shouldReward: boolean; effectiveCorrect: boolean; partialCredit: boolean; resetCombo: boolean; nextRewardedIds: string[] }` pure exported helper from `src/hooks/useQcmSeriesStore.ts`

- [ ] **Step 1: Add failing tests in `tests/studioGamificationOverhaul.test.ts`**

Assert `evaluateQcmGamificationOutcome` covers all Review Focus #3 cases:
1. First correct answer on `q1` → `shouldReward: true`, `effectiveCorrect: true`, `nextRewardedIds: ["q1"]`.
2. Retrying `q1` (already in `rewardedQuestionIds`) → `shouldReward: false`, `nextRewardedIds` unchanged (anti-farming!).
3. QRM partial `discordanceScore = 0.5` → `shouldReward: true`, `partialCredit: true`, `resetCombo: false` (does not break combo or trigger harsh `wrongWince`).
4. QRM partial `discordanceScore = 0.2` → `shouldReward: true`, `partialCredit: true`, `resetCombo: true`.
5. `examMode: true` → `shouldReward: false` per question (deferred cleanly to `finishActiveSeries` batch completion).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement anti-farming & gamification wiring in `src/types/quiz.ts`, `useQcmSeriesStore.ts`, `ConstructeurQCM.tsx`, and `Quiz.tsx`**

- Add `rewardedQuestionIds?: string[]` to `QuizSeriesSession` (preserved across `retryQuestion` and `resetSeriesAnswers` so "Refaire à zéro" resets user choices without allowing XP/combo farming!).
- Export and wire `evaluateQcmGamificationOutcome` into `submitQuestionAnswer` and `finishActiveSeries` in `useQcmSeriesStore.ts`:
  - Training mode: call `recordStudyAction({ type: "qcm_answer", correct, subjectKey })` + `emitXpOrbFlight` on first reward; on series completion call `recordStudyAction({ type: "qcm_session_complete", scorePercent, questionCount, notifyMilestone: true })` (promoting ≥ 90 % / 100 % to modal-less celebration with Confetti Geyser).
  - Exam mode in `ConstructeurQCM`: toggle `setExamSilentMode(examMode && activeTab === "passation" && !showDebrief)` and emit a single `qcm_session_complete` + modal-less verdict on `finishActiveSeries`.
- Add `emitXpOrbFlight` on correct answers in `src/pages/Quiz.tsx`.

- [ ] **Step 4: Run tests + typecheck**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts; npm run typecheck`
Expected: PASS.

---

### Task 8: 3-Act Duel Arena Choreography, Solemn Exam Protocol & Full Verification Gate

**Files:**
- Create: `src/components/duel/DuelArenaChoreography.tsx`
- Modify: `src/pages/Duels.tsx` (integrate 3-act Duel theatre + fix raw `USER_GAMIFICATION_KEY` XP write)
- Modify: `src/pages/DuelGame.tsx` (integrate 3-act Duel theatre + replace `addXP` with `recordStudyAction({ type: "duel_complete" })` + Rematch → `/duels`)
- Modify: `src/pages/ExamenBlanc.tsx` (dynamic `setExamSilentMode(activeView === "exam")` + modal-less Jury Verdict)
- Modify: `src/pages/Exams.tsx` (dynamic `setExamSilentMode(phase === "running")` + `recordStudyAction({ type: "examen_blanc_complete" })` + modal-less Jury Verdict)
- Modify: `tests/riveDragonGamification.test.ts:219-356` (migrate obsolete Rive WASM / modal-box / 13-mood static grep assertions to Puppet invariants)
- Test: `tests/studioGamificationOverhaul.test.ts` & full test suite

**Interfaces:**
- Consumes: `DawJangDragonMascot`, `emitDragonEvent`, `setExamSilentMode`, `recordStudyAction`, `playDragonSound`, `fireConfettiGeyser`
- Produces:
  - `resolveExamMention(scoreOutOf20: number): ExamMention` (`>= 16` → `"major"`, `>= 12` → `"admis"`, `< 12` → `"consolider"`)
  - `emitExamJuryVerdict(params: { scorePercent: number; level: number; rankTitle: string; xpDelta?: number; subjectLabel?: string }): void`
  - `emitDuelArenaVerdict(params: { myScore: number; opponentScore: number; opponentName: string; level: number; rankTitle: string; xpDelta?: number }): void`
  - `DuelIntroClash` (Act 1 modal-less blurred-backdrop 3-2-1-CLASH skippable overlay)
  - `DuelLiveMomentumHud` (Act 2 tug-of-war bar + live reacting Dragon + under-5s urgency pulse)

- [ ] **Step 1: Add failing tests in `tests/studioGamificationOverhaul.test.ts`**

Assert:
1. `resolveExamMention(16.0) === "major"`, `resolveExamMention(15.9) === "admis"`, `resolveExamMention(12.0) === "admis"`, `resolveExamMention(11.9) === "consolider"`.
2. `emitExamJuryVerdict` emits `tier: 3`, `kind: "examVerdict"`, `bypassExamSilence: true`, `soundCue: "juryStamp"`, with `mood: "trumpetFanfare"` for Major, `"celebrate"` for Admis, and `"proudCoach"` + `prop: "stethoscope"` for À consolider.
3. `emitDuelArenaVerdict` emits `tier: 3`, `kind: "duelVerdict"`, `duelOutcome: "victory"` + `prop: "trophy"` when `myScore > opponentScore`, and `"proudCoach"` on defeat/draw.
4. `Duels.tsx` no longer directly mutates `localStorage.setItem(USER_GAMIFICATION_KEY, ...)` and calls `recordStudyAction({ type: "duel_complete" })`.
5. `ExamenBlanc.tsx` and `Exams.tsx` both call `setExamSilentMode` and `emitExamJuryVerdict`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/studioGamificationOverhaul.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `DuelArenaChoreography.tsx` and integrate into `Duels.tsx`, `DuelGame.tsx`, `ExamenBlanc.tsx`, and `Exams.tsx`**

- Build `src/components/duel/DuelArenaChoreography.tsx` containing `DuelIntroClash`, `DuelLiveMomentumHud`, `emitDuelArenaVerdict`, `resolveExamMention`, and `emitExamJuryVerdict`.
- Wire `Duels.tsx` (Act 1 Clash when entering `arena`, Act 2 Momentum HUD during battle, Act 3 `emitDuelArenaVerdict` + `recordStudyAction({ type: "duel_complete", won, deferVerdictToPage: true })`, removing the raw `localStorage.setItem(USER_GAMIFICATION_KEY)` block).
- Wire `DuelGame.tsx` (Act 1 Clash on duel start, Act 2 Momentum HUD, Act 3 `emitDuelArenaVerdict` + `recordStudyAction({ type: "duel_complete", won, deferVerdictToPage: true })`, Rematch button navigating cleanly to `/duels`).
- Wire `ExamenBlanc.tsx` (`useEffect` toggling `setExamSilentMode(activeView === "exam")` with cleanup `setExamSilentMode(null)`, emitting `emitExamJuryVerdict` + `recordStudyAction({ type: "examen_blanc_complete", scorePercent, deferVerdictToPage: true })` on copy submission).
- Wire `Exams.tsx` (`useEffect` toggling `setExamSilentMode(phase === "running")` with cleanup `setExamSilentMode(null)`, emitting `emitExamJuryVerdict` + `recordStudyAction({ type: "examen_blanc_complete", scorePercent, deferVerdictToPage: true })` on entering `"report"` phase once per session).
- Migrate obsolete Rive WASM / modal-box / 13-mood grep lines in `tests/riveDragonGamification.test.ts` to assert the zero-WASM Puppet architecture (14 moods, 13 local `public/images/dragon-rig/*.webp`, zero `@rive-app` imports in `DragonRiveContext.tsx` & `DawJangDragonRive.tsx`, modal-less `backdrop-blur-xl` in `DragonAnnouncerStage.tsx`).

- [ ] **Step 4: Run full automated verification gate**

Run:
1. `npm run lint` → Expected: `0` errors, `0` warnings.
2. `npm run typecheck` → Expected: `0` errors.
3. `npx vitest run` → Expected: 100 % suites & tests passing.
4. `npm run build` → Expected: clean build, verify `dist/images/dragon-rig/` has 13 WebPs and `dist/assets/` has **0** `rive-*.wasm` files.

- [ ] **Step 5: Live browser visual verification**

Start the Vite dev server (`npm run dev` on `http://localhost:8080/`) and visually inspect via the `browser` subagent:
- Dashboard arrival (freestanding 112 px living Dragon performing `greeting`, zero Rive watermark/splash)
- Panthéon Atelier (new beveled metallic/enamel `BadgeMedallion`s + triggering modal-less **Évolution**, **Verdict Duel**, **Verdict Examen Major**, and **Combo ×5 + Geyser** — verifying blurred backdrop, zero modal box, visible confetti geyser)
- Both light & dark themes, desktop + mobile viewports, zero console errors, zero Landing Page changes.
