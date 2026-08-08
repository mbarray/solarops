"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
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

function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "fr";
}

function readCookieLocale(): Locale | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|; )solarops-locale=(en|fr)/);
  return match ? (match[1] as Locale) : null;
}

function readStoredLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  const fromCookie = readCookieLocale();
  if (fromCookie) return fromCookie;
  const stored = localStorage.getItem(STORAGE_KEY);
  return isLocale(stored) ? stored : DEFAULT_LOCALE;
}

function persistLocale(locale: Locale) {
  if (typeof document !== "undefined") {
    document.cookie = `${STORAGE_KEY}=${locale};path=/;max-age=31536000;SameSite=Lax`;
    document.documentElement.lang = locale;
  }
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(STORAGE_KEY, locale);
  }
}

export function LocaleProvider({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const hydratedMismatch = useRef(false);

  // Prefer cookie (server) over localStorage so RSC titles match client UI.
  useEffect(() => {
    const fromCookie = readCookieLocale();
    const fromStorage =
      typeof window !== "undefined"
        ? localStorage.getItem(STORAGE_KEY)
        : null;
    const stored =
      fromCookie ?? (isLocale(fromStorage) ? fromStorage : DEFAULT_LOCALE);

    if (stored !== initialLocale) {
      persistLocale(stored);
      setLocaleState(stored);
      if (!hydratedMismatch.current) {
        hydratedMismatch.current = true;
        router.refresh();
      }
      return;
    }

    // Keep localStorage aligned with the server cookie.
    persistLocale(initialLocale);
  }, [initialLocale, router]);

  useEffect(() => {
    persistLocale(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    persistLocale(next);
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
      const station = messages.status[status as StationStatus];
      if (station) return station;

      const map: Record<string, string> = {
        open: messages.tickets.statusOpen,
        scheduled: messages.tickets.statusScheduled,
        in_progress: messages.tickets.statusInProgress,
        completed: messages.tickets.statusCompleted,
        cancelled: messages.tickets.statusCancelled,
        low: messages.tickets.priorityLow,
        medium: messages.tickets.priorityMedium,
        high: messages.tickets.priorityHigh,
        critical: messages.tickets.priorityCritical,
        acknowledged: messages.alerts.statusAcknowledged,
        resolved: messages.alerts.statusResolved,
        warning: messages.alerts.severityWarning,
        info: messages.alerts.severityInfo,
        pending: messages.tasks.statusPending,
        corrective: messages.tickets.typeCorrective,
        preventive: messages.tickets.typePreventive,
        inspection: messages.tickets.typeInspection,
        admin: messages.auth.roleAdmin,
        operator: messages.auth.roleOperator,
        technician: messages.auth.roleTechnician,
        standby: messages.hardware.statusStandby,
        fault: messages.hardware.statusFault,
      };

      // Alert "open" shares key with tickets — prefer ticket label (same in both langs intent)
      if (status === "open") return messages.tickets.statusOpen;

      return map[status] ?? status.replace(/_/g, " ");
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
