"use client";

import type { ReactNode } from "react";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { RefreshIntervalProvider } from "@/components/i18n/RefreshIntervalProvider";
import { PwaInstallBanner } from "@/components/pwa/PwaInstallBanner";
import { PwaRegister } from "@/components/pwa/PwaRegister";
import type { Locale } from "@/lib/i18n/types";

export function ClientProviders({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale: Locale;
}) {
  return (
    <LocaleProvider initialLocale={initialLocale}>
      <RefreshIntervalProvider>
        {children}
        <PwaRegister />
        <PwaInstallBanner />
      </RefreshIntervalProvider>
    </LocaleProvider>
  );
}
