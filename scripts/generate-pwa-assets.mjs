// scripts/generate-pwa-assets.mjs
// Génère tous les assets PWA & Open Graph officiels de DawJang à partir du SVG vectoriel du Dragon "D".
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(process.cwd());
const PUBLIC_DIR = path.join(ROOT, "public");

// Tracé vectoriel officiel du Dragon "D" (identique à DawJangDragonIcon dans HippocampusLogo.tsx)
const DRAGON_PATHS = `
  <path d="M 278 268 L 446 268 L 394 344 L 394 378 C 365 424, 326 438, 278 426 Z" />
  <path fill-rule="evenodd" clip-rule="evenodd" d="M 279 464 C 332 480, 386 456, 418 396 L 474 294 L 516 178 L 518 280 L 578 182 L 560 310 C 618 336, 666 372, 686 402 L 672 408 C 684 420, 692 430, 696 436 L 678 444 C 724 508, 728 594, 700 678 C 662 596, 616 536, 558 496 L 534 482 L 554 536 C 502 514, 448 514, 408 532 L 408 590 C 348 566, 296 520, 279 464 Z M 455 446 C 464 426, 482 408, 498 398 C 506 414, 504 432, 490 444 C 478 450, 464 450, 455 446 Z" />
  <path d="M 490 546 L 560 568 L 555 596 L 512 584 L 502 612 L 473 602 Z" />
  <path d="M 472 624 L 545 650 L 536 678 L 494 662 L 484 690 L 454 678 Z" />
  <path d="M 278 518 C 338 602, 418 676, 514 720 C 498 750, 482 774, 464 793 L 278 793 Z" />
  <path d="M 588 528 C 634 574, 672 642, 686 704 C 648 756, 580 788, 496 793 C 548 724, 582 636, 588 528 Z" />
`;

/**
 * Construit un SVG carré plein bord (full-bleed) pour icône PWA / Apple Touch Icon.
 * - maskable = true : respecte la zone de sécurité W3C (cercle central 60 % du côté)
 * - maskable = false : cadrage optique ~68 % de la hauteur
 */
function buildAppIconSvg({ size, maskable = false, roundedPreview = false }) {
  // BBox réel du Dragon "D" : x in [278..728] (w=450, cx=503), y in [178..793] (h=615, cy=485.5)
  const targetHeight = size * (maskable ? 0.54 : 0.67);
  const scale = targetHeight / 615;
  const cx = size / 2;
  const cy = size / 2;
  const tx = cx - 503 * scale;
  const ty = cy - 485.5 * scale;
  const rx = roundedPreview ? Math.round(size * 0.22) : 0;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <radialGradient id="dj-glow" cx="72%" cy="22%" r="78%">
      <stop offset="0%" stop-color="#C96442" stop-opacity="0.22" />
      <stop offset="55%" stop-color="#1E1C1A" stop-opacity="0.06" />
      <stop offset="100%" stop-color="#141312" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="dj-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1B1917" />
      <stop offset="100%" stop-color="#11100F" />
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${rx}" fill="url(#dj-bg)" />
  <rect width="${size}" height="${size}" rx="${rx}" fill="url(#dj-glow)" />
  <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(6)})" fill="#FAF8F5">
    ${DRAGON_PATHS}
  </g>
</svg>`;
}

/**
 * Construit le favicon SVG adaptatif (clair/sombre) dans public/favicon.svg.
 */
function buildFaviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="240 160 510 660">
  <style>
    .mark { fill: #141312; }
    @media (prefers-color-scheme: dark) {
      .mark { fill: #FAF8F5; }
    }
  </style>
  <g class="mark">${DRAGON_PATHS}</g>
</svg>
`;
}

/**
 * Construit la carte Open Graph 1200x630 (partages WhatsApp / LinkedIn / X / iMessage).
 */
function buildOgImageSvg() {
  const scale = 270 / 615;
  const tx = 112 - 278 * scale;
  const ty = 180 - 178 * scale;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="og-warm" cx="85%" cy="18%" r="65%">
      <stop offset="0%" stop-color="#C96442" stop-opacity="0.16" />
      <stop offset="100%" stop-color="#FAF8F5" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="og-card" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1B1917" />
      <stop offset="100%" stop-color="#121110" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="#FAF8F5" />
  <rect width="1200" height="630" fill="url(#og-warm)" />
  <rect x="36" y="36" width="1128" height="558" rx="34" fill="#FFFFFF" stroke="#E5E2DC" stroke-width="2" />

  <!-- Emblème Dragon DawJang -->
  <rect x="86" y="132" width="268" height="366" rx="36" fill="url(#og-card)" />
  <g transform="translate(${(tx + 12).toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(6)})" fill="#FAF8F5">
    ${DRAGON_PATHS}
  </g>

  <!-- Contenu éditorial -->
  <rect x="408" y="148" width="256" height="38" rx="19" fill="#FAF3EE" stroke="#E8C6B8" stroke-width="1.5" />
  <text x="536" y="172" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="15.5" font-weight="700" letter-spacing="1.2" fill="#B84F2D">STUDIO ACADÉMIQUE IA</text>

  <text x="408" y="268" font-family="Georgia, Times New Roman, serif" font-size="84" font-weight="700" fill="#141312">DawJang</text>
  <path d="M 412 288 Q 490 276, 574 288" fill="none" stroke="#C96442" stroke-width="5" stroke-linecap="round" />

  <text x="408" y="352" font-family="Segoe UI, Arial, sans-serif" font-size="27" font-weight="500" fill="#46433E">QCM docimologiques · Synthèses structurées</text>
  <text x="408" y="392" font-family="Segoe UI, Arial, sans-serif" font-size="27" font-weight="500" fill="#46433E">Smart Flashcards FSRS-6 · Examens blancs</text>

  <!-- Pills modules -->
  <rect x="408" y="446" width="152" height="44" rx="14" fill="#141312" />
  <text x="484" y="474" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="600" fill="#FAF8F5">Mode hors-ligne</text>

  <rect x="574" y="446" width="166" height="44" rx="14" fill="#F2EFE9" stroke="#E2DDD4" stroke-width="1.5" />
  <text x="657" y="474" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="600" fill="#2A2724">Mobile &amp; Desktop</text>

  <rect x="754" y="446" width="152" height="44" rx="14" fill="#F2EFE9" stroke="#E2DDD4" stroke-width="1.5" />
  <text x="830" y="474" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="600" fill="#2A2724">FSRS-6 natif</text>
</svg>`;
}

/**
 * Emballe plusieurs buffers PNG (16x16, 32x32, 48x48) dans un vrai fichier Windows .ico (format PNG-in-ICO standard).
 */
function buildIcoFromPngs(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, buffer } of entries) {
    const dir = Buffer.alloc(16);
    dir.writeUInt8(size >= 256 ? 0 : size, 0);
    dir.writeUInt8(size >= 256 ? 0 : size, 1);
    dir.writeUInt8(0, 2); // color palette
    dir.writeUInt8(0, 3); // reserved
    dir.writeUInt16LE(1, 4); // color planes
    dir.writeUInt16LE(32, 6); // bits per pixel
    dir.writeUInt32LE(buffer.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.buffer)]);
}

async function main() {
  const targets = [
    { file: "pwa-192x192.png", svg: buildAppIconSvg({ size: 192, maskable: false }) },
    { file: "pwa-512x512.png", svg: buildAppIconSvg({ size: 512, maskable: false }) },
    { file: "pwa-maskable-192x192.png", svg: buildAppIconSvg({ size: 192, maskable: true }) },
    { file: "pwa-maskable-512x512.png", svg: buildAppIconSvg({ size: 512, maskable: true }) },
    { file: "apple-touch-icon.png", svg: buildAppIconSvg({ size: 180, maskable: false }) },
    { file: "favicon.png", svg: buildAppIconSvg({ size: 64, maskable: false, roundedPreview: true }) },
    { file: "og-image.png", svg: buildOgImageSvg() },
  ];

  for (const { file, svg } of targets) {
    const outPath = path.join(PUBLIC_DIR, file);
    await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(outPath);
    const stat = fs.statSync(outPath);
    console.log(`Generated ${file} (${stat.size} bytes)`);
  }

  // Favicon SVG adaptatif
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon.svg"), buildFaviconSvg(), "utf8");
  console.log("Generated favicon.svg");

  // Favicon ICO multi-résolutions (16, 32, 48)
  const icoSizes = [16, 32, 48];
  const icoEntries = [];
  for (const size of icoSizes) {
    const svg = buildAppIconSvg({ size, maskable: false, roundedPreview: true });
    const buffer = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
    icoEntries.push({ size, buffer });
  }
  const icoBuffer = buildIcoFromPngs(icoEntries);
  fs.writeFileSync(path.join(PUBLIC_DIR, "favicon.ico"), icoBuffer);
  console.log(`Generated favicon.ico (${icoBuffer.length} bytes)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
