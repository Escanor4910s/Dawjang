// scripts/pack-dragon-lottie.mjs
// Assemble les clips JSON (assets/lottie-src/*.json) et la State Machine DragonSM
// en un unique binaire compressé public/lottie/dawjang-dragon.lottie (100 % gratuit, MIT),
// et copie dotlottie-player.wasm localement pour 100 % compatibilité CSP + PWA hors-ligne.
// Usage : node scripts/pack-dragon-lottie.mjs

import fs from "node:fs";
import path from "node:path";
import { DotLottie } from "@dotlottie/dotlottie-js";

const SRC_DIR = path.resolve("assets/lottie-src");
const OUT_DIR = path.resolve("public/lottie");
const OUT_FILE = path.join(OUT_DIR, "dawjang-dragon.lottie");
const WASM_SRC = path.resolve(
  "node_modules/@lottiefiles/dotlottie-web/dist/dotlottie-player.wasm"
);
const WASM_DEST = path.join(OUT_DIR, "dotlottie-player.wasm");

const CLIPS = [
  { id: "dragon_idle", file: "dragon_idle.json" },
  { id: "dragon_greeting", file: "dragon_greeting.json" },
  { id: "dragon_focus", file: "dragon_focus.json" },
  { id: "dragon_celebrate", file: "dragon_celebrate.json" },
  { id: "dragon_wrong", file: "dragon_wrong.json" },
  { id: "dragon_streak", file: "dragon_streak.json" },
  { id: "dragon_resting", file: "dragon_resting.json" },
  { id: "dragon_levelup", file: "dragon_levelup.json" },
];

async function main() {
  const dotLottie = new DotLottie({ generator: "DawJang Studio 2.0" });

  let added = 0;
  for (const clip of CLIPS) {
    const fullPath = path.join(SRC_DIR, clip.file);
    if (!fs.existsSync(fullPath)) continue;
    const data = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    dotLottie.addAnimation({ id: clip.id, data });
    added += 1;
  }

  if (added === 0) {
    console.error(`Aucun fichier JSON trouvé dans ${SRC_DIR}`);
    process.exit(1);
  }

  const smPath = path.join(SRC_DIR, "dragon_sm.json");
  if (fs.existsSync(smPath)) {
    const smRaw = JSON.parse(fs.readFileSync(smPath, "utf8"));
    dotLottie.addStateMachine({ id: "DragonSM", data: smRaw });
    console.log("✔ State Machine DragonSM intégrée");
  }

  await dotLottie.build();
  const buffer = Buffer.from(await dotLottie.toArrayBuffer());
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, buffer);
  console.log(
    `✔ ${OUT_FILE} généré (${added} clips, ${(buffer.length / 1024).toFixed(1)} Ko)`
  );

  if (fs.existsSync(WASM_SRC)) {
    fs.copyFileSync(WASM_SRC, WASM_DEST);
    console.log(
      `✔ ${WASM_DEST} copié (${(fs.statSync(WASM_DEST).size / 1024).toFixed(1)} Ko)`
    );
  } else {
    console.warn(`⚠ WASM introuvable à ${WASM_SRC}`);
  }
}

main().catch((err) => {
  console.error("Erreur lors du packaging dotLottie :", err);
  process.exit(1);
});
