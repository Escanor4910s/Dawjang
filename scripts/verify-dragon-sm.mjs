import fs from "node:fs";
import path from "node:path";

// Vérifie la State Machine DragonSM contre le vrai dotlottie-player.wasm (Node pur, sans DOM).
// Usage : node scripts/verify-dragon-sm.mjs  (code de sortie 1 si une transition échoue)
import { fileURLToPath } from "node:url";
const WORKSPACE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wasmPath = path.join(WORKSPACE, "public/lottie/dotlottie-player.wasm");
const lottiePath = path.join(WORKSPACE, "public/lottie/dawjang-dragon.lottie");
const dotLottiePkg = await import(
  `file:///${path.join(WORKSPACE, "node_modules/@lottiefiles/dotlottie-web/dist/index.js").replace(/\\/g, "/")}`
);

const wasmBytes = fs.readFileSync(wasmPath);
const lottieBytes = fs.readFileSync(lottiePath);

globalThis.fetch = async (url) => {
  if (String(url).includes("dotlottie-player.wasm")) {
    return new Response(wasmBytes, {
      status: 200,
      headers: { "Content-Type": "application/wasm" },
    });
  }
  return new Response(lottieBytes, {
    status: 200,
    headers: { "Content-Type": "application/octet-stream" },
  });
};

globalThis.devicePixelRatio = 1;
const rafQueue = new Map();
let rafSeq = 0;
let fakeNow = 0;
globalThis.performance = { now: () => fakeNow };
globalThis.requestAnimationFrame = (cb) => {
  const id = ++rafSeq;
  rafQueue.set(id, cb);
  return id;
};
globalThis.cancelAnimationFrame = (id) => {
  rafQueue.delete(id);
};

function pumpFrames(count = 1, dtMs = 16.67) {
  for (let i = 0; i < count; i++) {
    fakeNow += dtMs;
    const batch = [...rafQueue.values()];
    rafQueue.clear();
    for (const cb of batch) cb(fakeNow);
  }
}

function makeCanvas(w = 128, h = 128) {
  const ctx = {
    clearRect() {},
    putImageData() {},
    createImageData(cw, ch) {
      return { data: new Uint8ClampedArray(cw * ch * 4), width: cw, height: ch };
    },
    drawImage() {},
    save() {},
    restore() {},
    scale() {},
  };
  return {
    width: w,
    height: h,
    clientWidth: w,
    clientHeight: h,
    getContext() {
      return ctx;
    },
    getBoundingClientRect() {
      return { width: w, height: h, left: 0, top: 0, right: w, bottom: h };
    },
    addEventListener() {},
    removeEventListener() {},
    style: {},
  };
}

globalThis.ImageData = class ImageData {
  constructor(data, width, height) {
    this.data = data;
    this.width = width;
    this.height = height;
  }
};
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
};
globalThis.IntersectionObserver = class {
  observe() {}
  disconnect() {}
};
globalThis.document = {
  createElement: () => makeCanvas(),
  visibilityState: "visible",
  addEventListener() {},
  removeEventListener() {},
};
globalThis.window = globalThis;

const { DotLottie } = dotLottiePkg;
DotLottie.setWasmUrl("http://local/dotlottie-player.wasm");

const dl = new DotLottie({
  canvas: makeCanvas(128, 128),
  data: lottieBytes.buffer.slice(lottieBytes.byteOffset, lottieBytes.byteOffset + lottieBytes.byteLength),
  autoplay: false,
  loop: true,
});

await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error("Timed out waiting for load")), 10000);
  dl.addEventListener("load", () => {
    clearTimeout(t);
    resolve();
  });
  dl.addEventListener("loadError", (e) => {
    clearTimeout(t);
    reject(new Error("loadError: " + JSON.stringify(e)));
  });
});

dl.stateMachineLoad("DragonSM");
dl.stateMachineStart();
console.log("Started! status:", dl.stateMachineGetStatus(), "state:", dl.stateMachineGetCurrentState());

const EXPECTED_STATE = {
  0: "idle",
  1: "greeting",
  2: "focus",
  3: "focus",
  4: "celebrate",
  5: "wrong",
  6: "wrong",
  7: "streak",
  8: "celebrate",
  9: "resting",
  10: "levelUp",
};

const failures = [];
let tested = 0;

for (let from = 0; from <= 10; from++) {
  for (let to = 0; to <= 10; to++) {
    dl.stateMachineSetNumericInput("moodIndex", from);
    pumpFrames(2, 16.67);
    const sFrom = dl.stateMachineGetCurrentState();

    dl.stateMachineSetNumericInput("moodIndex", to);
    pumpFrames(2, 16.67);
    const sTo = dl.stateMachineGetCurrentState();
    tested++;
    if (sFrom !== EXPECTED_STATE[from] || sTo !== EXPECTED_STATE[to]) {
      failures.push({ from, sFrom, expFrom: EXPECTED_STATE[from], to, sTo, expTo: EXPECTED_STATE[to] });
    }
  }
}

console.log(`Tested ${tested} mood pairs. Failures: ${failures.length}`);
if (failures.length > 0) {
  console.log("Sample failures:", JSON.stringify(failures.slice(0, 15), null, 2));
}

// Check celebrate full playback & OnComplete behavior!
dl.stateMachineSetNumericInput("moodIndex", 0);
pumpFrames(2, 16.67);
console.log("\n--- Testing celebrate one-shot playback ---");
dl.stateMachineSetNumericInput("moodIndex", 4);
for (let i = 0; i < 6; i++) {
  pumpFrames(1, 16.67);
  console.log(`tick ${i}: state=${dl.stateMachineGetCurrentState()} moodIndex=${dl.stateMachineGetNumericInput("moodIndex")} frame=${dl.currentFrame.toFixed(1)} total=${dl.totalFrames}`);
}
// Advance through full celebrate duration (~2s)
pumpFrames(120, 16.67);
console.log(`after ~2s: state=${dl.stateMachineGetCurrentState()} moodIndex=${dl.stateMachineGetNumericInput("moodIndex")} frame=${dl.currentFrame.toFixed(1)}`);

// Check tap from idle and from focus
console.log("\n--- Testing tap event ---");
dl.stateMachineSetNumericInput("moodIndex", 0);
pumpFrames(2, 16.67);
console.log("idle before tap:", dl.stateMachineGetCurrentState());
dl.stateMachineFireEvent("tap");
pumpFrames(1, 16.67);
console.log("idle after tap (tick 1):", dl.stateMachineGetCurrentState());
const tapOk = dl.stateMachineGetCurrentState() === "celebrate";
pumpFrames(1, 16.67);
console.log("idle after tap (tick 2):", dl.stateMachineGetCurrentState(), "moodIndex:", dl.stateMachineGetNumericInput("moodIndex"));

// Tap from focus (moodIndex=2)
dl.stateMachineSetNumericInput("moodIndex", 2);
pumpFrames(2, 16.67);
console.log("focus before tap:", dl.stateMachineGetCurrentState());
dl.stateMachineFireEvent("tap");
pumpFrames(1, 16.67);
console.log("focus after tap (tick 1):", dl.stateMachineGetCurrentState());
pumpFrames(2, 16.67);
console.log("focus after tap (tick 3):", dl.stateMachineGetCurrentState());

// Check levelUp -> celebrate interruption
console.log("\n--- Testing levelUp -> celebrate -> resting ---");
dl.stateMachineSetNumericInput("moodIndex", 10);
pumpFrames(2, 16.67);
console.log("levelUp:", dl.stateMachineGetCurrentState(), "frame:", dl.currentFrame.toFixed(1));
dl.stateMachineSetNumericInput("moodIndex", 4);
pumpFrames(2, 16.67);
console.log("celebrate:", dl.stateMachineGetCurrentState(), "frame:", dl.currentFrame.toFixed(1));
dl.stateMachineSetNumericInput("moodIndex", 9);
pumpFrames(2, 16.67);
console.log("resting:", dl.stateMachineGetCurrentState(), "frame:", dl.currentFrame.toFixed(1));

dl.destroy();
if (failures.length > 0 || !tapOk) {
  console.error("DRAGON_SM_FAIL");
  process.exit(1);
}
console.log("DRAGON_SM_OK");
process.exit(0);
