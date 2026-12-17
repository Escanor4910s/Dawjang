import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { cn } from "@/lib/utils";

export interface ThemeToggleProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  className?: string;
  minimal?: boolean;
  hideNativeTitle?: boolean;
}

export const ThemeToggle = React.forwardRef<HTMLButtonElement, ThemeToggleProps>(
  ({ className, minimal = false, hideNativeTitle = false, onClick, ...props }, ref) => {
    const { theme, setTheme } = useTheme();

    const isDark =
      theme === "dark" ||
      (theme === "system" &&
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    const toggleTheme = () => {
      setTheme(isDark ? "light" : "dark");
    };

    const label = isDark ? "Passer en thème clair" : "Passer en thème sombre";

    return (
      <button
        ref={ref}
        type="button"
        {...props}
        onClick={(e) => {
          onClick?.(e);
          toggleTheme();
        }}
        aria-label={label}
        title={hideNativeTitle ? undefined : label}
        className={cn(
          minimal
            ? "group relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-foreground/75 hover:bg-foreground/[0.07] hover:text-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            : "group relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-transparent hover:border-border bg-transparent hover:bg-secondary text-muted-foreground hover:text-primary transition-[background-color,border-color,color] duration-150",
          className
        )}
      >
        <Sun
          className={cn(
            "rotate-0 scale-100 transition-transform duration-200 dark:-rotate-90 dark:scale-0",
            minimal ? "h-[19px] w-[19px]" : "h-3.5 w-3.5"
          )}
          strokeWidth={minimal ? 1.8 : 2}
        />
        <Moon
          className={cn(
            "absolute rotate-90 scale-0 transition-transform duration-200 dark:rotate-0 dark:scale-100",
            minimal ? "h-[19px] w-[19px]" : "h-3.5 w-3.5"
          )}
          strokeWidth={minimal ? 1.8 : 2}
        />
      </button>
    );
  }
);
ThemeToggle.displayName = "ThemeToggle";

export default ThemeToggle;
