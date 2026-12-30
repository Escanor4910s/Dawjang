import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_STUDIO_THEME,
  getSavedStudioTheme,
  saveStudioTheme,
  type StudioThemeId,
} from "@/lib/studioThemes";

type Theme = "dark" | "light" | "system";

type ThemeProviderProps = {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolvedMode: "light" | "dark";
  studioTheme: StudioThemeId;
  setStudioTheme: (studioTheme: StudioThemeId) => void;
};

const initialState: ThemeProviderState = {
  theme: "system",
  setTheme: () => null,
  resolvedMode: "light",
  studioTheme: DEFAULT_STUDIO_THEME,
  setStudioTheme: () => null,
};

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

function computeResolvedMode(theme: Theme): "light" | "dark" {
  if (theme === "dark") return "dark";
  if (theme === "light") return "light";
  if (typeof window !== "undefined") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "light";
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = "vite-ui-theme",
  ...props
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(
    () => (localStorage.getItem(storageKey) as Theme) || defaultTheme
  );
  const [studioTheme, setStudioThemeState] = useState<StudioThemeId>(getSavedStudioTheme);
  const [resolvedMode, setResolvedMode] = useState<"light" | "dark">(() =>
    computeResolvedMode(theme)
  );

  useEffect(() => {
    const root = window.document.documentElement;
    const apply = () => {
      const nextMode = computeResolvedMode(theme);
      root.classList.remove("light", "dark");
      root.classList.add(nextMode);
      setResolvedMode(nextMode);
    };

    apply();

    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme]);

  const setTheme = useCallback(
    (nextTheme: Theme) => {
      localStorage.setItem(storageKey, nextTheme);
      setThemeState(nextTheme);
    },
    [storageKey]
  );

  const setStudioTheme = useCallback((nextStudioTheme: StudioThemeId) => {
    saveStudioTheme(nextStudioTheme);
    setStudioThemeState(nextStudioTheme);
    const root = window.document.documentElement;
    if (root.getAttribute("data-landing") !== "true") {
      root.setAttribute("data-studio-theme", nextStudioTheme);
    }
    window.dispatchEvent(
      new CustomEvent("dawjang-studio-theme-changed", { detail: nextStudioTheme })
    );
  }, []);

  const value = useMemo<ThemeProviderState>(
    () => ({
      theme,
      setTheme,
      resolvedMode,
      studioTheme,
      setStudioTheme,
    }),
    [theme, setTheme, resolvedMode, studioTheme, setStudioTheme]
  );

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext);

  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }

  return context;
};
