"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { getMessages } from "@/lib/i18n/messages";
import { interpolate } from "@/lib/i18n/format";
import type { StationStatus, VisualizationMessages } from "@/lib/i18n/types";
import type { SunPhase } from "@/lib/solar/daytime";

interface LocaleContextValue {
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

const messages = getMessages("en");

export function LocaleProvider({ children }: { children: ReactNode }) {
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
    [],
  );

  const phaseLabel = useCallback(
    (phase: SunPhase) => messages.sunPhase[phase],
    [],
  );

  const statusLabel = useCallback(
    (status: string) => {
      const key = status as StationStatus;
      return messages.status[key] ?? status.replace(/_/g, " ");
    },
    [],
  );

  const value = useMemo(
    () => ({ messages, t, phaseLabel, statusLabel }),
    [t, phaseLabel, statusLabel],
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
