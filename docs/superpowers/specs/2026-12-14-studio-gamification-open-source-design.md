# DawJang Studio — Refonte Gamification 100 % Open-Source (Option A)

**Date :** 2026-12-14  
**Périmètre :** 100 % du Studio DawJang (authentifié) — **excluant strictement la Landing Page (`/`) et les routes publiques marketing**.  
**Approche retenue par le produit :** **Option A** — Moteur Marionnette corps entier 100 % natif et open-source (`Framer Motion 12` + `GSAP 3.15` + SVG/WebP articulé + Geyser Confettis Canvas), zéro runtime `.riv` (suppression définitive du filigrane / splash Rive gratuit, coût 0 €), scènes de célébration sans modale sur arrière-plan flouté façon jeu vidéo, scripts dédiés par mode (Dashboard, QCM/Flashcards, Duel, Examen Blanc) et refonte tactile des médaillons de badges.

---

## 1. Intention & Pourquoi

Aujourd'hui, la gamification du Studio souffre de quatre défauts majeurs identifiés à l'usage :
1. **Filigrane et blocage Rive gratuit** : `DawJangDragonRive.tsx` exécute `public/rive/dawjang-dragon.riv` via `@rive-app/react-webgl2`, ce qui impose le splash screen / filigrane Rive à chaque chargement (retirable uniquement via l'abonnement payant Rive Cadet à 9 $/mois).
2. **Mascotte perçue comme statique / robotique** : un simple suivi des yeux sur la souris ne constitue pas une animation vivante. L'étudiant attend une présence vivante, expressive de tout le corps (respiration organique, ailes, queue, bras, sauts *squash-and-stretch*, mimiques spontanées imprévisibles et émotions humaines chaleureuses de niveau Duolingo).
3. **Célébrations enfermées dans des cartes modales SaaS** : dans `DragonAnnouncerStage.tsx`, les moments forts (Niveau 3 : évolution, level up, examen magistral) s'affichent dans une boîte rectangulaire `bg-card border rounded-[28px]` avec une salve de confettis timide — au lieu d'une mise en scène de jeu vidéo libre sur **arrière-plan flouté pur** accompagnée d'un **geyser de confettis** qui jaillit du centre vers le haut avant de retomber.
4. **Expérience trop uniforme entre les modes** : l'arrivée sur le Dashboard manque d'un accueil vivant immédiat, les **Duels** (`DuelGame.tsx`) n'ont pas de véritable script d'arène théâtral, les **Examens Blancs** (`ExamenBlanc.tsx`) manquent d'une cérémonie de verdict solennelle distincte après remise de copie, et les **badges** (`BadgeDisplay.tsx`) restent trop plats.

---

## 2. Objectifs, Non-objectifs & Anti-objectifs

### Objectifs
- **Zéro filigrane, zéro coût récurrent, chargement instantané (< 30 ms)** : aucune lecture runtime de `.riv` ni chargement WASM Rive.
- **Marionnette DawJang articulée corps entier** réutilisant les 13 pièces anatomiques WebP haute définition détourées déjà validées (`rive/dawjang-dragon/assets/` copiées dans `public/images/dragon-rig/`) + couches vectorielles SVG vivantes (yeux avec paupières clippées, sourcils indépendants, 7 visèmes de bouche, souffle de feu, gemme poitrail, auréole céleste, particules d'étincelles), animées par **GSAP 3.15** (timelines organiques corps entier + comportements autonomes) et **Framer Motion 12** (ressorts d'interaction et orchestration de scènes).
- **Scènes Niveau 3 sans modale (Jeu Vidéo)** : floutage plein écran de l'application vivante en arrière-plan (`backdrop-blur`), zéro carte/cadre SaaS autour du Dragon, rayonnement volumétrique doux derrière la mascotte flottante, **Geyser de confettis physique multi-salves** jaillissant du centre-bas vers le haut puis retombant, typographie cinétique flottante lisible en mode clair comme sombre, et bouton tactile flottant `Continuer`.
- **Geyser de confettis calibré** : déclenché sur les *level ups*, évolutions, séries parfaites, victoires en Duel, mentions Examen Blanc, et combos majeurs (5× mini-fontaine, 10×+ geyser complet).
- **Orbes XP animés** : particules lumineuses volant vers le médaillon Dragon/barre XP lors des gains d'XP en entraînement.
- **4 scripts distincts** couvrant tout le Studio :
  1. **Accueil vivant Dashboard** (salut corps entier à la première arrivée de session + réactions contextuelles selon flamme/FSRS/protocole du jour + micro-célébrations d'objectifs).
  2. **Entraînement QCM & Flashcards** (combos progressifs, geyser sur 5×/10×/100 %, coaching bienveillant sur erreur, barre de verdict affinée).
  3. **Arène de Duel** (`DuelGame.tsx` : introduction Clash 3-2-1, jauge de momentum en direct avec réactions du Dragon selon l'avantage, cérémonie finale Victoire KO / Défaite honorable sans modale).
  4. **Protocole Examen Blanc** (`ExamenBlanc.tsx` / `ExamMode.tsx` : silence clinique absolu pendant l'épreuve avec pastille Dragon endormi, puis cérémonie de verdict solennelle sans modale avec tampon de jury, compteur de note animé et chorégraphie adaptée à la mention).
- **Refonte des médaillons de badges** : 6 niveaux de rareté (`bronze`, `argent`, `or`, `platine`, `obsidienne`, `celeste`) en médaillons métalliques/émaillés vectoriels avec relief, reflet spéculaire diagonal au survol, inclinaison 3D douce et révélation cinématique sans modale au déblocage.
- **Compatibilité 100 % rétrocompatible** : conserver les props et contrats existants (`DawJangDragonMascot`, `DawJangDragonRive` en façade fine vers le moteur marionnette, `dragonEventBus`, `useGamification`, `DragonCompanionMedallion`, `DragonPageCompanionStrip`, les 7 thèmes Studio clair & sombre, et `prefers-reduced-motion`).

### Non-objectifs
- **Ne jamais modifier la Landing Page (`/`)** ni les routes marketing publiques (`/about`, `/tarifs`, `/terms`, `/privacy`, `/auth`).
- **Ne pas contourner ni pirater le filigrane Rive** : on remplace proprement le runtime `.riv` par un moteur 100 % open-source.
- **Ne pas installer de nouvelles dépendances lourdes** : `framer-motion` (12.30), `gsap` (3.15) et `canvas-confetti` (1.9.4) sont déjà dans `package.json`.
- **Ne pas modifier le schéma Supabase ni les règles de calcul d'XP / quotas journaliers (`DAILY_XP_CAP`, `PRESTIGE_RANKS`)**.

### Anti-objectifs (ce qui ferait échouer la refonte)
- **Zéro AI Slop** : pas de dégradés violet-bleu néon, pas d'emojis utilisés comme icônes UI, pas de cartes imbriquées, pas de `transition: all`, pas d'animations `scale(0)` ni `ease-in` lentes.
- **Zéro gêne pendant l'étude ou l'examen** : les animations de combo/XP ne bloquent jamais le clic sur la question suivante ; l'Examen Blanc reste strictement silencieux jusqu'à la remise de copie ; `prefers-reduced-motion` réduit automatiquement tous les mouvements à des fondus propres.
- **Zéro bruit de performance** : uniquement `transform` et `opacity` sur le DOM/SVG, pauses automatiques hors écran (`IntersectionObserver` / `document.visibilityState`), nettoyage complet des contextes GSAP (`gsap.context().revert()`) au démontage.

---

## 3. Approches étudiées & Décision

| Approche | Résumé | Compromis | Statut |
| --- | --- | --- | --- |
| **Option A** *(Retenue)* | Moteur Marionnette natif open-source (`Framer Motion` + `GSAP` + 13 pièces WebP + visage/FX SVG) + Geyser `canvas-confetti` + Scènes sans modale + 4 scripts Studio + Médaillons métalliques. | Tout vit dans React/Vite ; 0 filigrane, 0 €, contrôle total sur chaque membre, 5 stades et 12 chorégraphies. Le MCP Framer n'est pas utilisé au runtime. | **Choisie par l'utilisateur** |
| **Option B** | Option A + projet de planche visuelle synchronisé dans `talla's Workspace` via MCP Framer. | Ajoute une étape documentaire dans Framer sans enrichir le runtime React. | Écartée |
| **Option C** | Animations Lottie open-source pré-enregistrées + Framer Motion. | Clips rigides non réactifs aux 5 stades, accessoires, clics et combos dynamiques. | Écartée |

---

## 4. Architecture Détaillée

### 4.1 Assets anatomiques locaux (Zéro Rive au runtime)
Copier les 13 fichiers WebP détourés de `rive/dawjang-dragon/assets/` (~171 Ko total) vers `public/images/dragon-rig/` :
- Corps : `part_tail.webp`, `part_wing_far.webp`, `part_wing_near.webp`, `part_torso.webp`, `part_arm_far.webp`, `part_arm_near.webp`, `part_head.webp`
- Évolution & accessoires : `stage3_scarf.webp`, `stage4_crown.webp`, `prop_stethoscope.webp`, `prop_checklist.webp`, `prop_trophy.webp`, `prop_trumpet.webp`

Conserver `public/images/dragon-v2-hero.webp` comme visuel statique accessible (`prefers-reduced-motion`) et retirer le préchargement réseau `.riv` / WASM Rive du chemin critique dans `DragonRiveContext.tsx` (qui reste un provider léger de préchargement des sprites WebP du rig afin de préserver les imports existants sans casser aucun appelant).

### 4.2 Moteur Marionnette Corps Entier (`DawJangDragonPuppet.tsx` + `src/lib/dragonChoreography.ts`)
Rendu dans un `<svg viewBox="0 0 500 500" overflow="visible">` en reprenant les pivots et géométries déjà calibrés dans `rive/dawjang-dragon/scene.rml` :
- **Hiérarchie articulée (arrière → avant)** :
  1. `GroundShadow` (ellipse douce au sol, se rétrécit quand le Dragon saute)
  2. `AuraNode` (halo radial teinté selon le stade / thème Studio)
  3. `TailPivot` (pivot hanche `(198, 380)` — *follow-through* décalé)
  4. `FarWingPivot` & `NearWingPivot` (pivots épaules `(282, 294)` & `(200, 298)` — échelle évolutive par stade `0.88 → 1.24`)
  5. `FarArmPivot` (pivot `(290, 306)`)
  6. `TorsoGroup` (`part_torso.webp` + respiration squash/stretch)
  7. `NearArmPivot` (pivot `(220, 300)` — salut, poing levé, applaudissement)
  8. Équipements de cou/poitrail : `Stage2CrestGem` (Stade 2+), `Stage3Scarf` (Stade 3+), `PropStethoscope`
  9. `HeadPivot` (pivot cou `(240, 222)`) contenant :
     - `HeadSprite` (`part_head.webp`)
     - `FaceGroup` (sourcils indépendants, yeux vectoriels avec `<clipPath>` exacts de la sclère pour des paupières 0 débordement + yeux joyeux `^ ^` + pupilles avec reflets, 7 visèmes de bouche dont `isSpeaking` lip-sync dynamique)
     - `FireBreathNode` (flamme multicouche + braises, strictement actif sur `streakFire` / `duelClash`)
     - `Stage4Crown` (Stade 4+ ou `prop="crown"`)
     - `Stage5Halo` (Stade 5 — auréole dorée en lévitation indépendante + particules orbitales)
  10. `PropFrontGroup` (`trumpet`, `checklist`, `trophy`, `fireTorch` animé)
  11. `EmoteFxLayer` (particules locales SVG : gouttes d'empathie hors cornes, notes/étoiles de trompette, étincelles d'éternuement de braise, éclats de tap, Zzz flottants sur `resting`)

- **Vie organique & non robotique (GSAP 3.15)** :
  - **Respiration multicouche asynchrone** : torse (2.8 s), ailes déphasées (+0.18 s), queue déphasée (+0.32 s), tête micro-balancement.
  - **Planificateur de micro-comportements autonomes** (actif uniquement sur les instances visibles `size >= "md"`, tirage pseudo-aléatoire sans répétition consécutive toutes les 3.8 s à 8.2 s) :
    - `curiousTilt` (penche la tête, hausse un sourcil, fouette la queue)
    - `wingStretch` (étire les deux ailes avec frémissement fier)
    - `playfulHop` (petite flexion d'anticipation puis bond léger + amorti)
    - `emberSneeze` (recul tête + petit éternuement mignon de 3 braises dorées)
    - `glanceAndDoubleBlink` (saccade du regard + double clignement organique)
    - `happyTailWag` (double remuement vif de queue + léger déhanchement)
  - **12 chorégraphies complètes corps entier** : `idle`, `greeting` *(nouveau — arrivée vivante avec grand coucou du bras droit)*, `focus`, `forging`, `celebrate` *(bond complet + ailes + poings + yeux `^ ^`)*, `trumpetFanfare`, `streakFire` *(torse bombé + ailes ouvertes + souffle de feu)*, `wrongWince` *(affaissement compatissant + hochement bienveillant)*, `skeptical` *(sourcil haussé + posture de côté + tapotement de queue)*, `proudCoach`, `resting` *(respiration lente + paupières mi-closes + Zzz)*, `levelUp` *(charge énergétique → lévitation triomphante → déploiement d'ailes)*.
  - **Interaction naturelle** : au clic/tap, le Dragon réagit avec tout le corps (sautillement joyeux + battement d'ailes + éclat d'étincelles + petit son cristallin) ; le suivi du pointeur (optionnel sur grand format) incline doucement tête + torse + ailes via ressorts (`useSpring`) plutôt que de bouger uniquement les pupilles.
  - **Performance** : les miniatures (`size="xs"` / `"sm"`, ex. médaillon de sidebar ou pastille examen) exécutent uniquement la respiration douce + clignement (pas de micro-comportements coûteux ni suivi souris global), et toute instance hors écran se met en pause via `IntersectionObserver`.

- **Façade rétrocompatible** : `DawJangDragonRive.tsx` délègue directement à `DawJangDragonPuppet.tsx` en conservant sa signature de props (`stage`, `mood`, `prop`, `isSpeaking`, `triggerType`, `burstNonce`, `lookX`, `lookY`, `accentHex`, `interactive`, `locked`, `onTap`, `onRuntimeChange` rapportant `"vector"` pour la compatibilité de type, `data-dragon-runtime="puppet"`). `"greeting"` devient une stance officielle de `DragonMood` / `DRAGON_MOOD_INDEX` (14 clés au total).

### 4.3 Moteur Geyser de Confettis & Orbes XP (`src/lib/confettiGeyser.ts` + `src/components/mascot/XpOrbFlightLayer.tsx`)
1. **`confettiGeyser.ts`** (construit sur `canvas-confetti`, z-index `90`, `disableForReducedMotion: true`, respect du cycle de vie via annulation propre au démontage) :
   - `fireConfettiGeyser(preset)` :
     - **`"levelUp"` / `"evolution"`** :
       - Salve 1 (`t=0 ms`) : jet vertical concentré depuis le bas-centre (`origin: { x: 0.5, y: 0.90 }`, `angle: 90`, `spread: 38`, `startVelocity: 64`, `gravity: 0.92`, `ticks: 240`, `particleCount: 55`) qui monte en colonne jusqu'au sommet.
       - Salve 2 (`t=170 ms`) : éclosion en gerbe large à mi-hauteur (`origin: { x: 0.5, y: 0.50 }`, `spread: 115`, `startVelocity: 42`, `scalar: 1.12`, `particleCount: 70`) qui se disperse et retombe lentement en pluie.
       - Salve 3 (`t=380 ms`) : panaches symétriques gauche/droite (`x: 0.36` & `0.64`, `y: 0.84`) + étoiles dorées (`shapes: ["star", "circle", "square"]`).
     - **`"combo"`** : mini-geyser central rapide à 5× (`32` particules) ; double-salve ascendante dès 8×/10×+.
     - **`"duelVictory"`** : geyser d'arène or + émeraude + corail en 3 salves rapides.
     - **`"examHonors"`** : geyser solennel émeraude & or pour mention Major (≥ 16/20), gerbe sobre pour Admis (12–15.9/20).
     - **`"badgeUnlock"`** : éclatement radial centré aux couleurs de la rareté du médaillon débloqué (intensité graduée : éclat net pour Bronze/Argent, geyser complet pour Or/Platine/Obsidienne/Céleste).
2. **`XpOrbFlightLayer.tsx`** (portail `document.body`, `pointer-events-none`) :
   - Écoute un événement léger (`emitXpOrbFlight({ amount, originX, originY })`) et lance 3 à 6 orbes lumineuses (`transform` GPU pur) le long d'une courbe quadratique vers `[data-dragon-xp-target="true"]` (médaillon Dragon sidebar / barre XP Dashboard), déclenchant un bref rebond d'absorption à l'arrivée.

### 4.4 Scène de Célébration Sans Modale & File d'Orchestration (`DragonAnnouncerStage.tsx`)
Remplacement complet du **Mode 3** (Niveau 3 : `levelUp`, `evolution`, `perfectExam`, `examVerdict`, `duelVictory`, `duelVerdict`, `badge`) :
- **Zéro carte modale, zéro cadre `bg-card`, zéro boîte SaaS.**
- **Arrière-plan flouté façon jeu vidéo** : couche plein écran `fixed inset-0 z-[80]` avec `backdrop-blur-xl` + voile atmosphérique translucide léger (`bg-slate-950/42 dark:bg-black/58`) qui laisse deviner le Studio flouté derrière.
- **Scène libre centrée** :
  - Rayonnement volumétrique radial doux + anneau d'énergie expansif derrière le personnage (aucun contour de boîte).
  - **Dragon géant libre (`240px` mobile / `290px` desktop)** flottant directement dans l'espace (avec lévitation douce et chorégraphie en 3 temps pour l'évolution : charge → métamorphose avec flash d'aura → déploiement triomphant).
  - Pour un déblocage de badge : le **médaillon métallique géant** (`BadgeMedallion`) tourne et s'illumine juste à côté / au-dessus du Dragon.
  - **Typographie cinétique flottante** (sans boîte opaque) : pilule fine de catégorie, titre serif grand format blanc/ivoire à contraste garanti (`text-white drop-shadow`), sous-titre de la mascotte, ruban flottant épuré (`Stade 1 → Stade 2` ou note `/20` animée + tampon de jury ou score Duel + `+XP` + barre de progression fine translucide).
  - **Actions flottantes** : bouton principal tactile 3D (`Continuer` ou `Consulter le corrigé` / `Revanche`) + contrôle son discret en coin supérieur droit + fermeture `Échap` ou clic sur l'arrière-plan flouté (après 450 ms de garde anti-clic accidentel).
- **Règles d'éligibilité et de file séquentielle *(Décision d'architecture)*** :
  - **Badges** : les **6 raretés** (`bronze` → `celeste`) déclenchent toutes la révélation sans modale sur fond flouté au déblocage en direct, avec intensité de particules calibrée selon la rareté.
  - **Empilement multi-événements** : au lieu d'un `if / else if` exclusif qui écrase un level-up ou un verdict, `useGamification.ts` émet désormais dans l'ordre narratif strict dans la file Niveau 3 (`tier3QueueRef`, plafond 3 scènes) : **1. Verdict (Examen Blanc ou Duel) → 2. Évolution / Level-Up → 3. Nouveau Badge**. Les pages Examen Blanc et Duel émettent leur Verdict via le schéma étendu de `DragonAnnouncementEvent` (`examScore20`, `examMention`, `duelOutcome`, `duelMyScore`, `duelOpponentScore`, `badgeMeta`), et `useGamification` n'émet plus de doublon `perfectExam` / `duelVictory` pour ces actions afin d'éviter toute double superposition.
- **Mode 2 (Fanfare Jalon) & Mode 1 (Verdict QCM/Combo)** : conservés fluides et non-bloquants, enrichis avec la marionnette corps entier + geyser léger sur combos 5×/10×+.

### 4.5 Les 4 Scripts de Gamification par Mode du Studio
1. **Dashboard — Accueil Vivant (`Dashboard.tsx` + `DashboardHeroBanner.tsx`) *(Décision d'architecture)*** :
   - **Promotion de la scène Dragon dans la bannière** : au lieu d'enfermer le Dragon dans une pastille ronde de 36–44 px (`size="sm"`), `DashboardHeroBanner.tsx` lui offre une **scène libre sans découpe (`96px` mobile / `112px` desktop, `size="lg"`)** posée directement dans la bannière (compatible avec les 4 thèmes de bannière et les 7 thèmes Studio). Cela active réellement les micro-comportements autonomes (`curiousTilt`, `wingStretch`, `playfulHop`, `emberSneeze`, `happyTailWag`) dès l'écran d'accueil !
   - À la première entrée de session (`sessionStorage`), la bannière lance la chorégraphie `greeting` (grand coucou du bras droit + saut d'accueil + bulle contextuelle adaptée à l'heure, la flamme de garde et les FSRS dus).
   - Chaque objectif quotidien coché émet des **orbes XP** ; boucler le protocole du jour déclenche une mini-fanfare + gerbe de confettis.
   - Le médaillon XP de la bannière et de la sidebar porte `data-dragon-xp-target="true"` pour recevoir les orbes XP avec un micro-rebond.
2. **Entraînement QCM & Flashcards (`ConstructeurQCM.tsx` + `useQcmSeriesStore.ts`, `Quiz.tsx`, `Flashcards.tsx`, `SmartFlashcardsPage.tsx`) *(Décision d'architecture)*** :
   - **Câblage complet de `/qcm` (`ConstructeurQCM` + `useQcmSeriesStore`)** avec garde anti-farming : chaque `QuizSeriesSession` conserve un ensemble `rewardedQuestionIds` pour que `retryQuestion` et « Refaire à zéro » ne puissent jamais redistribuer deux fois XP/combo sur une question déjà récompensée.
   - **Barème QRM partiel** (`0 < discordanceScore < 1`) : attribue un retour pédagogique positif (`+4 XP`, pas de `wrongWince` dramatique) ; le combo parfait n'est réinitialisé que si `discordanceScore < 0.5`.
   - **Mode Examen intégré dans `ConstructeurQCM`** : silence pendant la passation, puis émission unique de `qcm_session_complete` + cérémonie de verdict à `finishActiveSeries` (zéro collision avec le cooldown 1,2 s de `qcm_answer`).
   - **Entraînement classique** : réponse juste → orbe XP + verdict vif ; paliers **3×** (flamme), **5×** (mini-geyser + `streakFire`), **8× / 10×+** (geyser complet + `trumpetFanfare`) ; fin de série ≥ 90 % ou parfaite → scène sans modale avec geyser ; réponse fausse → `wrongWince` corps entier (cooldown 5,5 s).
3. **Arène de Duel (`Duels.tsx` ET `DuelGame.tsx` via `src/components/duel/DuelArenaChoreography.tsx`) *(Décision d'architecture)*** :
   - **Unification des deux arènes** : `Duels.tsx` (`/duels`, arène intégrée active depuis la sidebar) et `DuelGame.tsx` (`/duel/:duelId`, multijoueur Supabase) partagent le même composant théâtral 3 actes **`DuelArenaChoreography.tsx`** :
     - **Acte 1 — Intro Clash** : superposition floutée sans modale (1,8 s, passable au clic), `VOUS` vs `ADVERSAIRE`, Dragon en `streakFire`, décompte `3 · 2 · 1 · CLASH !` avec onde de choc.
     - **Acte 2 — Combat en direct** : barre de *momentum* (tug-of-war score joueur vs adversaire) + Dragon d'arène réagissant en temps réel (`focus` à égalité, `streakFire` en avance ou combo ≥ 3, `encourage` en retard, pulsation d'urgence sous 5 s).
     - **Acte 3 — Verdict d'Arène (sans modale)** : Victoire → Dragon + trophée (`prop="trophy"`, `mood="celebrate"`) + **geyser d'arène** + `+95 XP` ; Défaite/Égalité → salut sportif (`mood="proudCoach"`) + `+35 XP`.
   - **Correction XP & Revanche** : suppression de l'écriture brute `localStorage.setItem(USER_GAMIFICATION_KEY, ...)` dans `Duels.tsx` et remplacement de `addXP(...)` dans `DuelGame.tsx` par `recordStudyAction({ type: "duel_complete", won })`. Le bouton **Revanche** relance immédiatement une manche locale dans `Duels.tsx` et redirige proprement vers `/duels` dans `DuelGame.tsx` (respect strict : zéro changement de schéma Supabase).
4. **Protocole Examen Blanc (`ExamenBlanc.tsx` ET `Exams.tsx` — `ExamMode.tsx` non routé ignoré) *(Décision d'architecture)*** :
   - **Acte 1 — Silence Clinique Actif** : `setExamSilentMode(true)` est activé uniquement pendant l'épreuve en cours (`activeView === "exam"` dans `ExamenBlanc.tsx` et `phase === "running"` dans `Exams.tsx`) et relâché dès le retour en atelier/archives ou lors du verdict (tout en préservant `isExamSilentRoute("/examen-blanc") === true` et `isExamSilentRoute("/exams/123") === true` pour les tests existants). Durant l'épreuve : zéro confettis, zéro son intrusif, uniquement la pastille Dragon `resting` (`Silence clinique actif`).
   - **Acte 2 — Cérémonie de Verdict à la remise de copie (sans modale)** :
     - Branchée sur **`ExamenBlanc.tsx`** ET **`Exams.tsx`** (qui appelle désormais `recordStudyAction({ type: "examen_blanc_complete", scorePercent })`).
     - Arrière-plan flouté solennel, tampon de jury animé (`MENTION MAJOR` ≥ 16/20 · `ADMIS` 12–15,9/20 · `À CONSOLIDER` < 12/20), compteur de note animé (`0.0 → X.X / 20`), chorégraphie Dragon dédiée (`trumpetFanfare` + geyser émeraude-or pour Major ; `celebrate` + gerbe sobre pour Admis ; `proudCoach` + stéthoscope sans confettis pour À consolider), puis bouton `Consulter le corrigé détaillé`.

### 4.6 Refonte des Badges & Atelier du Panthéon (`BadgeDisplay.tsx` + `BadgeMedallion.tsx`)
- Création d'un composant dédié `src/components/gamification/BadgeMedallion.tsx` pour les 6 raretés (`bronze`, `argent`, `or`, `platine`, `obsidienne`, `celeste`), ré-exporté / utilisé par `DistinctionHeraldicEmblem` dans `BadgeDisplay.tsx` pour préserver 100 % la rétrocompatibilité :
  - Formes héraldiques distinctes par rareté avec **dégradés métalliques multi-stops**, biseau interne gravé, cœur émaillé contrasté, reflet spéculaire diagonal au survol (`@media (hover: hover)`), et micro-inclinaison 3D au pointeur dans la vue détail.
  - État verrouillé élégant (métal gravé mat + cadenas discret + anneau de progression réel, jamais illisible).
  - Déblocage en direct : déclenche une scène sans modale sur fond flouté présentant le médaillon agrandi + le Dragon + `fireConfettiGeyser("badgeUnlock")`.
- Dans l'Atelier du Dragon du Panthéon (`BadgeDisplay.tsx`) : mise à jour des boutons de simulation temps réel pour permettre de tester en un clic :
  - **Combo ×5 + Geyser**, **Série conclue**, **Scène Évolution (sans modale)**, **Verdict Duel**, **Verdict Examen Blanc (Major)**, ainsi que les expressions corps entier du Dragon.

---

## 5. Décisions laissées au constructeur & Garde-fous techniques

- **Décisions techniques fixées pour le plan d'implémentation *(incluant résolutions du relecteur)*** :
  - **Migration propre des assertions statiques obsolètes** : dans `tests/riveDragonGamification.test.ts`, migrer les vérifications grep propres à l'ancien runtime Rive/modale (`rive.wasm`, `useRiveFile`, `onRiveReady`, `max-h-[90dvh]`, compteur 13 humeurs) vers les nouveaux invariants du moteur marionnette zéro-WASM (`DawJangDragonPuppet`, zéro import Rive au runtime, 14 humeurs avec `greeting`, scène sans modale `backdrop-blur`), tout en conservant 100 % des tests comportementaux et en ajoutant des tests dédiés pour le geyser, les chorégraphies, l'anti-farming QCM, la file de cérémonies, le script Duel et le verdict Examen Blanc.
  - **Zéro WASM Rive dans le bundle de production** : aucun module runtime n'importe `@rive-app/react-webgl2` (Vite ne génère plus `dist/assets/rive-*.wasm`). Les fichiers sources `rive/` et `public/rive/dawjang-dragon.riv` restent simplement archivés sans être chargés.
  - **Respect strict de Tailwind CSS v3.4.17** (aucune classe v4 comme `shadow-xs`, `bg-primary/12`, `backdrop-blur-xs`).
  - **Sons Web Audio (`dragonAudio.ts`)** : ajout de 2 cues courts (`clash` pour l'intro Duel et `juryStamp` pour le tampon Examen Blanc), tous soumis au bouton Mute existant.
- **Laissez-passer de vérification (fin de chantier)** :
  - `npm run lint` (`0` erreur, `0` warning), `npm run typecheck` (`0` erreur), `npx vitest run` (100 % vert), `npm run build` (vert, zéro `rive-*.wasm` dans `dist/`), et vérification visuelle en navigateur live sur `http://localhost:8080/` (Dashboard accueil vivant, Scène Évolution sans modale + Geyser confettis, Panthéon & nouveaux médaillons, QCM combo, Duel & Examen Blanc).
