"use client";

import type { ReactNode } from "react";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { RefreshIntervalProvider } from "@/components/i18n/RefreshIntervalProvider";

export function ClientProviders({ children }: { children: ReactNode }) {
  return (
    <LocaleProvider>
      <RefreshIntervalProvider>{children}</RefreshIntervalProvider>
    </LocaleProvider>
  );
}
