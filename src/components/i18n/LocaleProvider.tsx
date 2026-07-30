"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getMessages, DEFAULT_LOCALE } from "@/lib/i18n/messages";
import { interpolate } from "@/lib/i18n/format";
import type { Locale, StationStatus, VisualizationMessages } from "@/lib/i18n/types";
import type { SunPhase } from "@/lib/solar/daytime";

const STORAGE_KEY = "solarops-locale";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  messages: VisualizationMessages;
  t: (
    section: keyof VisualizationMessages,
    key: string,
    vars?: Record<string, string | number>,
  ) => string;
  phaseLabel: (phase: SunPhase) => string;
  statusLabel: (status: string) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function readStoredLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "en" || stored === "fr" ? stored : DEFAULT_LOCALE;
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    setLocaleState(readStoredLocale());
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    localStorage.setItem(STORAGE_KEY, locale);
    document.cookie = `${STORAGE_KEY}=${locale};path=/;max-age=31536000;SameSite=Lax`;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
  }, []);

  const messages = useMemo(() => getMessages(locale), [locale]);

  const t = useCallback(
    (
      section: keyof VisualizationMessages,
      key: string,
      vars?: Record<string, string | number>,
    ) => {
      const group = messages[section] as Record<string, string>;
      const template = group[key] ?? key;
      return vars ? interpolate(template, vars) : template;
    },
    [messages],
  );

  const phaseLabel = useCallback(
    (phase: SunPhase) => messages.sunPhase[phase],
    [messages],
  );

  const statusLabel = useCallback(
    (status: string) => {
      const key = status as StationStatus;
      return messages.status[key] ?? status.replace(/_/g, " ");
    },
    [messages],
  );

  const value = useMemo(
    () => ({ locale, setLocale, messages, t, phaseLabel, statusLabel }),
    [locale, setLocale, messages, t, phaseLabel, statusLabel],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used within LocaleProvider");
  }
  return ctx;
}
