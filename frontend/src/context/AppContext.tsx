import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { Language, translations } from "@/i18n/translations";

export type DatePreset = "30d" | "90d" | "180d" | "12m" | "24m" | "custom";
export type ReferenceMode = "simulation" | "live";
export type ThemeMode = "light" | "dark";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: "success" | "error" | "info";
}

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof translations)[Language];
  theme: ThemeMode;
  toggleTheme: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (v: boolean) => void;
  referenceMode: ReferenceMode;
  setReferenceMode: (m: ReferenceMode) => void;
  referenceDate: string;
  datePreset: DatePreset;
  setDatePreset: (preset: DatePreset) => void;
  startDate: string;
  endDate: string;
  setCustomRange: (start: string, end: string) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;
}

export const SIMULATION_START_DATE = "2024-12-01";
export const SIMULATION_REFERENCE_DATE = "2026-11-30";

function getIstanbulToday(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Istanbul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "12";
    const d = parts.find((p) => p.type === "day")?.value ?? "08";
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function subtractDays(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

function computePresetRange(preset: DatePreset, refDate: string): { start: string; end: string } {
  const end = refDate;
  switch (preset) {
    case "30d":
      return { start: subtractDays(end, 29), end };
    case "90d":
      return { start: subtractDays(end, 89), end };
    case "180d":
      return { start: subtractDays(end, 179), end };
    case "12m":
      return { start: subtractDays(end, 364), end };
    case "24m":
    default:
      return { start: SIMULATION_START_DATE, end };
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window === "undefined") return "en";
    try {
      const stored = localStorage.getItem("pharma-lang");
      return stored === "tr" ? "tr" : "en";
    } catch {
      return "en";
    }
  });

  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === "undefined") return "dark";
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
  });

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [referenceMode, setReferenceModeState] = useState<ReferenceMode>("simulation");
  const [datePreset, setDatePresetState] = useState<DatePreset>("90d");

  const referenceDate =
    referenceMode === "simulation" ? SIMULATION_REFERENCE_DATE : getIstanbulToday();

  const [startDate, setStartDate] = useState<string>(() =>
    computePresetRange("90d", SIMULATION_REFERENCE_DATE).start
  );
  const [endDate, setEndDate] = useState<string>(() => SIMULATION_REFERENCE_DATE);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem("pharma-lang", language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("pharma-theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  }, []);

  const setReferenceMode = useCallback(
    (mode: ReferenceMode) => {
      setReferenceModeState(mode);
      const nextRef = mode === "simulation" ? SIMULATION_REFERENCE_DATE : getIstanbulToday();
      if (datePreset !== "custom") {
        const range = computePresetRange(datePreset, nextRef);
        setStartDate(range.start);
        setEndDate(range.end);
      }
    },
    [datePreset]
  );

  const setDatePreset = useCallback(
    (preset: DatePreset) => {
      setDatePresetState(preset);
      if (preset !== "custom") {
        const range = computePresetRange(preset, referenceDate);
        setStartDate(range.start);
        setEndDate(range.end);
      }
    },
    [referenceDate]
  );

  const setCustomRange = useCallback((start: string, end: string) => {
    setDatePresetState("custom");
    setStartDate(start);
    setEndDate(end);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        t: translations[language],
        theme,
        toggleTheme,
        sidebarCollapsed,
        setSidebarCollapsed,
        mobileMenuOpen,
        setMobileMenuOpen,
        referenceMode,
        setReferenceMode,
        referenceDate,
        datePreset,
        setDatePreset,
        startDate,
        endDate,
        setCustomRange,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
