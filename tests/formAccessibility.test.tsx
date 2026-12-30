import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const ROOT = path.resolve(__dirname, "..");

const SKIP_UI_PRIMITIVES = new Set([
  path.normalize("src/components/ui/input.tsx"),
  path.normalize("src/components/ui/textarea.tsx"),
  path.normalize("src/components/ui/label.tsx"),
  path.normalize("src/components/ui/form.tsx"),
  path.normalize("src/components/ui/checkbox.tsx"),
  path.normalize("src/components/ui/radio-group.tsx"),
  path.normalize("src/components/ui/switch.tsx"),
  path.normalize("src/components/ui/select.tsx"),
  path.normalize("src/components/ui/slider.tsx"),
]);

function walkFiles(dir: string, extRegex: RegExp, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue;
      walkFiles(full, extRegex, out);
    } else if (extRegex.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe("DevTools Form Field Accessibility (id/name + associated labels)", () => {
  it("attribue automatiquement un id unique sur Input et Textarea quand ni id ni name ne sont fournis", () => {
    const inputHtml = renderToStaticMarkup(React.createElement(Input, { placeholder: "Test" }));
    const textareaHtml = renderToStaticMarkup(
      React.createElement(Textarea, { placeholder: "Note" })
    );
    expect(inputHtml).toMatch(/\bid="[^"]+"/);
    expect(textareaHtml).toMatch(/\bid="[^"]+"/);

    // Préserve l'id ou le name explicite sans doublon
    const explicitIdHtml = renderToStaticMarkup(
      React.createElement(Input, { id: "custom-field" })
    );
    expect(explicitIdHtml).toContain('id="custom-field"');
    const explicitNameHtml = renderToStaticMarkup(
      React.createElement(Input, { name: "onlyName" })
    );
    expect(explicitNameHtml).toContain('name="onlyName"');
    expect(explicitNameHtml).not.toMatch(/\bid=/);
  });

  it("n'a aucun champ natif sans id/name ni <label> orphelin sur 100% de src/", () => {
    const violations: string[] = [];
    const tsxFiles = walkFiles(path.join(ROOT, "src"), /\.tsx$/);

    for (const fullPath of tsxFiles) {
      const rel = path.relative(ROOT, fullPath);
      if (SKIP_UI_PRIMITIVES.has(path.normalize(rel))) continue;
      const txt = fs.readFileSync(fullPath, "utf8");
      const tagRegex = /<(input|textarea|select|label|Label)\b/g;
      let m: RegExpExecArray | null;
      while ((m = tagRegex.exec(txt)) !== null) {
        const tag = m[1];
        const startIdx = m.index;
        let i = startIdx + m[0].length;
        let inSingle = false;
        let inDouble = false;
        let braceDepth = 0;
        while (i < txt.length) {
          const ch = txt[i];
          if (inSingle) {
            if (ch === "'" && txt[i - 1] !== "\\") inSingle = false;
          } else if (inDouble) {
            if (ch === '"' && txt[i - 1] !== "\\") inDouble = false;
          } else if (braceDepth > 0) {
            if (ch === "{") braceDepth++;
            else if (ch === "}") braceDepth--;
            else if (ch === "'") inSingle = true;
            else if (ch === '"') inDouble = true;
          } else {
            if (ch === "'") inSingle = true;
            else if (ch === '"') inDouble = true;
            else if (ch === "{") braceDepth++;
            else if (ch === ">") break;
          }
          i++;
        }
        const whole = txt.slice(startIdx, i + 1);
        const line = txt.slice(0, startIdx).split(/\r?\n/).length;

        if (tag === "label" || tag === "Label") {
          if (!/\bhtmlFor\s*=/.test(whole) && !/\/\s*>$/.test(whole)) {
            const closeIdx = txt.indexOf(`</${tag}>`, i + 1);
            const body = closeIdx !== -1 ? txt.slice(i + 1, closeIdx) : "";
            if (!/<(input|textarea|select|Input|Textarea|Checkbox|Switch|RadioGroupItem)\b/.test(body)) {
              violations.push(`UNLINKED_LABEL ${rel}:${line}`);
            }
          }
        } else if (!/\b(id|name)\s*=/.test(whole) && !/\{\.\.\./.test(whole)) {
          violations.push(`NO_ID_NAME ${rel}:${line} <${tag}>`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("désactive la bannière Locize, sécurise le focus sur tous les overlays et interdit transition-all + console.log dans src/", () => {
    const i18nSrc = fs.readFileSync(path.join(ROOT, "src/lib/i18n.ts"), "utf8");
    expect(i18nSrc).toContain("showSupportNotice: false");

    const dockSrc = fs.readFileSync(
      path.join(ROOT, "src/components/mobile/MobileMorphDock.tsx"),
      "utf8"
    );
    expect(dockSrc).toContain("dockEl.inert = sheet !== null");
    expect(dockSrc).toContain('trigger.closest(\'[aria-hidden="true"]\')');

    for (const overlayRel of [
      "src/components/ui/dialog.tsx",
      "src/components/ui/drawer.tsx",
      "src/components/ui/sheet.tsx",
      "src/components/ui/alert-dialog.tsx",
      "src/components/NotificationsDropdown.tsx",
      "src/components/gamification/CelebrationStage.tsx",
    ]) {
      const overlaySrc = fs.readFileSync(path.join(ROOT, overlayRel), "utf8");
      expect(overlaySrc, `${overlayRel} doit évacuer le focus arrière-plan`).toContain("active.blur()");
    }

    const srcFiles = walkFiles(path.join(ROOT, "src"), /\.(ts|tsx|css)$/);
    const transitionAllHits: string[] = [];
    const consoleLogHits: string[] = [];
    for (const fullPath of srcFiles) {
      const rel = path.relative(ROOT, fullPath);
      const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (/\btransition-all\b/.test(line) || /\btransition\s*:\s*all\b/i.test(line)) {
          transitionAllHits.push(`${rel}:${idx + 1}`);
        }
        if (/\bconsole\.log\s*\(/.test(line) && !/^\s*\/\//.test(line)) {
          consoleLogHits.push(`${rel}:${idx + 1}`);
        }
      });
    }

    expect(consoleLogHits).toEqual([]);
    expect(transitionAllHits).toEqual([]);
  });

  it("interdit les animations SVG SMIL (<animate*>) et garantit une position non-static pour Framer Motion useScroll", () => {
    const smilHits: string[] = [];
    const scanDirs = [path.join(ROOT, "src"), path.join(ROOT, "public")];
    for (const dir of scanDirs) {
      if (!fs.existsSync(dir)) continue;
      for (const fullPath of walkFiles(dir, /\.(ts|tsx|svg|html)$/)) {
        const rel = path.relative(ROOT, fullPath);
        const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
        lines.forEach((line, idx) => {
          if (/<(animate|animateTransform|animateMotion|set)\b/.test(line)) {
            smilHits.push(`${rel}:${idx + 1}`);
          }
        });
      }
    }
    expect(smilHits).toEqual([]);

    const indexCss = fs.readFileSync(path.join(ROOT, "src/index.css"), "utf8");
    expect(indexCss).toMatch(/html\s*\{[^}]*position\s*:\s*relative/s);

    const sandboxSrc = fs.readFileSync(
      path.join(ROOT, "src/components/landing/MacStudioSandbox.tsx"),
      "utf8"
    );
    expect(sandboxSrc).toMatch(/id="studio-mac"[\s\S]{0,160}\brelative\b/);
  });

  it("expose des icônes PWA PNG authentiques, un apple-touch-icon et un manifeste DawJang synchronisé", () => {
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const rel of [
      "public/pwa-192x192.png",
      "public/pwa-512x512.png",
      "public/pwa-maskable-192x192.png",
      "public/pwa-maskable-512x512.png",
      "public/apple-touch-icon.png",
      "public/favicon.png",
      "public/og-image.png",
    ]) {
      const buf = fs.readFileSync(path.join(ROOT, rel));
      expect(buf.subarray(0, 8).equals(pngSignature), `${rel} doit être un vrai PNG`).toBe(true);
    }

    const icoBuf = fs.readFileSync(path.join(ROOT, "public/favicon.ico"));
    expect(icoBuf.readUInt16LE(2)).toBe(1);

    const manifest = JSON.parse(
      fs.readFileSync(path.join(ROOT, "public/manifest.webmanifest"), "utf8")
    );
    expect(manifest.short_name).toBe("DawJang");
    expect(manifest.start_url).toBe("/dashboard");
    expect(manifest.icons.map((i: { src: string }) => i.src)).toEqual([
      "/pwa-192x192.png",
      "/pwa-512x512.png",
      "/pwa-maskable-192x192.png",
      "/pwa-maskable-512x512.png",
    ]);

    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    expect(html).toContain('href="/apple-touch-icon.png"');
    expect(html).toContain('href="/favicon.svg"');
    expect(html).toContain('content="/og-image.png"');
  });
});
