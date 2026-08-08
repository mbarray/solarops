"use client";

import { cn, formatKw, formatPercent } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { Station } from "@/types";
import Link from "next/link";
import { MapPin, ChevronRight, Sun } from "lucide-react";

export function StationCard({
  station,
  live = false,
}: {
  station: Station & { irradiance?: number };
  live?: boolean;
}) {
  const { messages, statusLabel } = useLocale();
  const outputRatio =
    station.capacity_kw > 0
      ? (station.current_output_kw / station.capacity_kw) * 100
      : 0;

  return (
    <Link
      href={`/stations/${station.id}`}
      className="group block rounded-xl border border-slate-800 bg-slate-900/50 p-5 transition-colors hover:border-slate-700 hover:bg-slate-900"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium text-white group-hover:text-amber-400">
            {station.name}
          </h3>
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <MapPin className="h-3 w-3 shrink-0" />
            {station.location}
          </p>
        </div>
        <StatusBadge
          status={station.status}
          label={statusLabel(station.status)}
        />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div>
          <p className="text-xs text-slate-500">{messages.metrics.currentOutput}</p>
          <p
            className={cn(
              "mt-0.5 text-sm font-medium text-white tabular-nums",
              live && "transition-all duration-700 ease-out",
            )}
          >
            {formatKw(station.current_output_kw)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{messages.metrics.capacity}</p>
          <p className="mt-0.5 text-sm font-medium text-white tabular-nums">
            {formatKw(station.capacity_kw)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{messages.metrics.efficiency}</p>
          <p
            className={cn(
              "mt-0.5 text-sm font-medium text-white tabular-nums",
              live && "transition-all duration-700 ease-out",
            )}
          >
            {formatPercent(station.efficiency)}
          </p>
        </div>
      </div>

      {live && station.irradiance != null && (
        <p className="mt-3 flex items-center justify-center gap-1 text-[10px] text-slate-500">
          <Sun className="h-3 w-3 text-amber-500/70" />
          <span className="tabular-nums transition-all duration-700 ease-out">
            {station.irradiance} W/m² POA
          </span>
        </p>
      )}

      <div className="mt-4">
        <div className="flex justify-between text-xs text-slate-500">
          <span>{messages.metrics.load}</span>
          <span className="tabular-nums transition-all duration-700 ease-out">
            {outputRatio.toFixed(0)}%
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-700 ease-out",
              station.status === "online"
                ? "bg-emerald-500"
                : station.status === "degraded"
                  ? "bg-amber-500"
                  : "bg-slate-600",
            )}
            style={{ width: `${Math.min(outputRatio, 100)}%` }}
          />
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end text-xs text-slate-500 group-hover:text-amber-400">
        {messages.station.viewDetails}
        <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
      </div>
    </Link>
  );
}
