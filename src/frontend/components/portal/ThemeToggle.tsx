"use client";

import { usePortalTheme } from "./PortalThemeProvider";

export default function ThemeToggle({ lang }: { lang: string }) {
  const { theme, mounted, toggleTheme } = usePortalTheme();
  const dark = theme === "dark";
  const label = lang === "es"
    ? dark ? "Activar modo claro" : "Activar modo oscuro"
    : dark ? "Enable light mode" : "Enable dark mode";
  return <button type="button" onClick={toggleTheme} disabled={!mounted}
    title={label} aria-label={label}
    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E4E7EB] bg-white text-[#64748B] transition hover:bg-[#F3F5F7] disabled:opacity-50 dark:border-white/10 dark:bg-[#1D2939] dark:text-white dark:hover:bg-white/10">
    {mounted && dark ? (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
    ) : (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/></svg>
    )}
  </button>;
}
