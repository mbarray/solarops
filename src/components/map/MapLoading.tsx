"use client";

import { useLocale } from "@/components/i18n/LocaleProvider";

export function MapLoading() {
  const { messages } = useLocale();
  return (
    <div className="flex h-[calc(100vh-14rem)] min-h-[480px] items-center justify-center rounded-xl border border-slate-800 bg-slate-900/50 text-sm text-slate-400">
      {messages.pages.mapLoading}
    </div>
  );
}
