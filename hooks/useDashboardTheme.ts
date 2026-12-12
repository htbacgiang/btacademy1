import { useEffect, useState, useCallback } from "react";

export type DashboardTheme = "light" | "dark";

export const DASHBOARD_THEME_STORAGE_KEY = "btacademy-dashboard-theme";
export const DASHBOARD_THEME_EVENT = "btacademy-dashboard-theme-change";

const applyThemeToDocument = (theme: DashboardTheme) => {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark", "dashboard-dark");
    root.setAttribute("data-dashboard-theme", "dark");
  } else {
    root.classList.remove("dark", "dashboard-dark");
    root.setAttribute("data-dashboard-theme", "light");
  }
};

export const clearDashboardThemeFromDocument = () => {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.remove("dark", "dashboard-dark");
  root.removeAttribute("data-dashboard-theme");
};

export const readStoredDashboardTheme = (): DashboardTheme => {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(DASHBOARD_THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light") {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return "light";
};

const useDashboardTheme = () => {
  const [theme, setThemeState] = useState<DashboardTheme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const initial = readStoredDashboardTheme();
    setThemeState(initial);
    applyThemeToDocument(initial);
    setMounted(true);

    const handleStorage = (e: StorageEvent) => {
      if (e.key === DASHBOARD_THEME_STORAGE_KEY && (e.newValue === "dark" || e.newValue === "light")) {
        setThemeState(e.newValue);
        applyThemeToDocument(e.newValue);
      }
    };

    const handleCustomChange = (e: Event) => {
      const next = (e as CustomEvent<DashboardTheme>).detail;
      if (next === "dark" || next === "light") {
        setThemeState(next);
        applyThemeToDocument(next);
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(DASHBOARD_THEME_EVENT, handleCustomChange);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(DASHBOARD_THEME_EVENT, handleCustomChange);
      // Khi rời khỏi trang dashboard sang trang công khai, trả về light mode
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/dashboard")) {
        clearDashboardThemeFromDocument();
      }
    };
  }, []);

  const setTheme = useCallback((next: DashboardTheme) => {
    setThemeState(next);
    applyThemeToDocument(next);
    try {
      window.localStorage.setItem(DASHBOARD_THEME_STORAGE_KEY, next);
      window.dispatchEvent(new CustomEvent<DashboardTheme>(DASHBOARD_THEME_EVENT, { detail: next }));
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  return {
    theme,
    isDark: theme === "dark",
    mounted,
    setTheme,
    toggleTheme,
  };
};

export default useDashboardTheme;
