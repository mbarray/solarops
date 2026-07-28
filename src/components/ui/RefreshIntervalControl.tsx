"use client";

import { RefreshCw } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useRefreshInterval } from "@/components/i18n/RefreshIntervalProvider";
import { REFRESH_INTERVAL_OPTIONS } from "@/lib/refresh-interval";
import { cn } from "@/lib/utils";

export function RefreshIntervalControl({ className }: { className?: string }) {
  const { seconds, setSeconds } = useRefreshInterval();
  const { t } = useLocale();

  return (
    <label
      className={cn(
        "inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-2 py-1",
        className,
      )}
    >
      <RefreshCw className="ms-1 h-3.5 w-3.5 text-slate-500" aria-hidden />
      <span className="text-xs text-slate-500">{t("common", "refresh")}</span>
      <select
        value={seconds}
        onChange={(e) => setSeconds(Number(e.target.value))}
        className="cursor-pointer rounded-md border-0 bg-transparent py-1 pe-6 ps-1 text-xs font-medium text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-500/40"
        aria-label={t("common", "refreshAria")}
      >
        {REFRESH_INTERVAL_OPTIONS.map((option) => (
          <option key={option} value={option} className="bg-slate-900 text-white">
            {t("common", "refreshSeconds", { seconds: option })}
          </option>
        ))}
      </select>
    </label>
  );
}
