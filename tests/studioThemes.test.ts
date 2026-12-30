import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_STUDIO_THEME,
  STUDIO_THEMES,
  STUDIO_THEME_MAP,
  isLandingOrPublicMarketingRoute,
  isStudioThemeId,
} from "../src/lib/studioThemes";

const ROOT = path.resolve(__dirname, "..");
const readProjectFile = (rel: string) =>
  fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("DawJang Studio Color Theme System (7 curated themes + strict Landing isolation)", () => {
  it("defines 7 curated 2026 Studio themes with complete light/dark previews and banner palettes", () => {
    expect(STUDIO_THEMES).toHaveLength(7);
    const ids = STUDIO_THEMES.map((t) => t.id);
    expect(ids).toEqual([
      "gemini",
      "claude",
      "vercel",
      "linear",
      "emerald",
      "nordic",
      "crimson",
    ]);
    expect(DEFAULT_STUDIO_THEME).toBe("gemini");

    for (const theme of STUDIO_THEMES) {
      expect(isStudioThemeId(theme.id)).toBe(true);
      expect(STUDIO_THEME_MAP[theme.id]).toBeDefined();
      expect(theme.previewLight).toHaveLength(4);
      expect(theme.previewDark).toHaveLength(4);
      expect(theme.swatchHex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(theme.banner.bgStopsLight).toHaveLength(2);
      expect(theme.banner.bgStopsDark).toHaveLength(2);
    }
    expect(isStudioThemeId("nonexistent")).toBe(false);
  });

  it("strictly isolates the Landing page (/) from all Studio routes", () => {
    expect(isLandingOrPublicMarketingRoute("/")).toBe(true);
    expect(isLandingOrPublicMarketingRoute("")).toBe(true);
    expect(isLandingOrPublicMarketingRoute("///")).toBe(true);

    const studioRoutes = [
      "/dashboard",
      "/qcm",
      "/library",
      "/summaries",
      "/flashcards",
      "/smart-flashcards",
      "/examen-blanc",
      "/settings",
      "/subscription",
    ];
    for (const route of studioRoutes) {
      expect(isLandingOrPublicMarketingRoute(route)).toBe(false);
    }
  });

  it("declares Light and Dark CSS custom properties for all 7 themes in index.css guarded by :not([data-landing=\"true\"])", () => {
    const css = readProjectFile("src/index.css");

    for (const theme of STUDIO_THEMES) {
      expect(css).toContain(
        `html[data-studio-theme="${theme.id}"]:not([data-landing="true"])`
      );
      expect(css).toContain(
        `html.dark[data-studio-theme="${theme.id}"]:not([data-landing="true"])`
      );
    }

    // Mobile drawer and Examen Blanc root must consume semantic tokens instead of hardcoded warm hexes
    expect(css).not.toMatch(/background-color:\s*#F7F5F0\s*!important/i);
    expect(css).not.toMatch(/background-color:\s*#171514\s*!important/i);
  });

  it("syncs data-landing and data-studio-theme cleanly in App.tsx and keeps Index.tsx / landing.css untouched", () => {
    const appSrc = readProjectFile("src/App.tsx");
    expect(appSrc).toContain("StudioThemeScopeSync");
    expect(appSrc).toContain("isLandingOrPublicMarketingRoute");
    expect(appSrc).toContain('root.setAttribute("data-landing", "true")');
    expect(appSrc).toContain('root.removeAttribute("data-studio-theme")');
    expect(appSrc).toContain('root.setAttribute("data-studio-theme", studioTheme)');

    const indexSrc = readProjectFile("src/pages/Index.tsx");
    const landingCss = readProjectFile("src/styles/landing.css");
    expect(indexSrc).not.toContain("data-studio-theme");
    expect(landingCss).not.toContain("data-studio-theme");
  });

  it("wires Settings.tsx to the real ThemeProvider (not next-themes) and renders the 7-theme gallery", () => {
    const settingsSrc = readProjectFile("src/pages/Settings.tsx");
    expect(settingsSrc).not.toContain('from "next-themes"');
    expect(settingsSrc).toContain('from "@/components/ThemeProvider"');
    expect(settingsSrc).toContain("STUDIO_THEMES");
    expect(settingsSrc).toContain("setStudioTheme");
    expect(settingsSrc).toContain("Palette de couleur du Studio");
  });

  it("exposes 1-click Studio theme switchers in AppSidebar and Dashboard", () => {
    const sidebarSrc = readProjectFile("src/components/AppSidebar.tsx");
    expect(sidebarSrc).toContain("STUDIO_THEMES");
    expect(sidebarSrc).toContain("setStudioTheme");

    const dashboardSrc = readProjectFile("src/pages/Dashboard.tsx");
    expect(dashboardSrc).toContain("STUDIO_THEME_MAP");
    expect(dashboardSrc).toContain("setStudioTheme");
  });

  it("contains zero hardcoded warm beige/brown shell surface leaks in core Studio chrome", () => {
    const shellFiles = [
      "src/components/Layout.tsx",
      "src/components/ui/sidebar.tsx",
      "src/components/AppSidebar.tsx",
      "src/pages/Dashboard.tsx",
      "src/components/dashboard/SessionFocusCard.tsx",
      "src/components/dashboard/MomentumCompanionCard.tsx",
      "src/components/quiz/ConstructeurQCM.tsx",
      "src/components/generation/LiveGenerationOrb.tsx",
      "src/components/ui/toaster.tsx",
      "src/components/SplashScreen.tsx",
    ];

    const forbiddenSurfaceHexes = [
      "#FAF8F5",
      "#FAF9F5",
      "#F4F0E8",
      "#F2EDE4",
      "#DFD8CA",
      "#EAE4DC",
      "#11100F",
      "#151413",
      "#161514",
      "#161413",
      "#171615",
      "#1A1917",
    ];

    for (const rel of shellFiles) {
      const content = readProjectFile(rel);
      for (const hex of forbiddenSurfaceHexes) {
        expect(
          content.toUpperCase().includes(hex),
          `${rel} still contains hardcoded surface hex ${hex}`
        ).toBe(false);
      }
    }
  });
});
