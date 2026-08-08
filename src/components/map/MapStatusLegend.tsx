"use client";

import { useLocale } from "@/components/i18n/LocaleProvider";
import { STATUS_MARKER_COLORS } from "@/lib/geo/agadir";
import type { StationStatus } from "@/lib/i18n/types";

export function MapStatusLegend() {
  const { messages, statusLabel } = useLocale();

  return (
    <div className="mb-4 flex flex-wrap gap-4 text-xs">
      {Object.entries(STATUS_MARKER_COLORS).map(([status, color]) => (
        <span key={status} className="flex items-center gap-1.5 text-slate-400">
          <span
            className="h-2.5 w-2.5 rounded-full ring-1 ring-white/10"
            style={{ backgroundColor: color }}
          />
          {messages.status[status as StationStatus] ?? statusLabel(status)}
        </span>
      ))}
    </div>
  );
}
