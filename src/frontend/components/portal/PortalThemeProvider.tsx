
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

type Theme = "light" | "dark";

type ThemeContextValue = {
  theme: Theme;
  mounted: boolean;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
};

const STORAGE_KEY = "ds-studio-portal-theme";

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(theme: Theme) {
  const root = document.documentElement;

  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

export function usePortalTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error(
      "usePortalTheme must be used inside PortalThemeProvider"
    );
  }

  return context;
}

export default function PortalThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [theme, setCurrentTheme] = useState<Theme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);

    const initialTheme: Theme =
      saved === "light" || saved === "dark"
        ? saved
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";

    applyTheme(initialTheme);
    setCurrentTheme(initialTheme);
    setMounted(true);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    applyTheme(next);
    localStorage.setItem(STORAGE_KEY, next);
    setCurrentTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setCurrentTheme((current) => {
      const next = current === "dark" ? "light" : "dark";

      applyTheme(next);
      localStorage.setItem(STORAGE_KEY, next);

      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        mounted,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
