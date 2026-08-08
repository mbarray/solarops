"use client";

import { useCallback, useMemo } from "react";
import { RefreshIntervalControl } from "@/components/ui/RefreshIntervalControl";
import { StatCard } from "@/components/ui/StatCard";
import { StationCard } from "@/components/stations/StationCard";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useTelemetry, type ConnectionStatus } from "@/hooks/useTelemetry";
import { useLiveFleet } from "@/hooks/useLiveFleet";
import {
  countActiveStations,
  isActiveStation,
  sumFleetOutput,
} from "@/lib/solar/live-metrics";
import { formatKw, cn } from "@/lib/utils";
import { interpolate } from "@/lib/i18n/format";
import type { DashboardStats, Station, TelemetryEvent } from "@/types";
import { Sun, Zap, Radio } from "lucide-react";

function ConnectionIndicator({
  status,
  labels,
}: {
  status: ConnectionStatus;
  labels: { live: string; connecting: string; offline: string };
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
        status === "connected" &&
          "bg-emerald-500/10 text-emerald-400 ring-emerald-500/30",
        status === "connecting" &&
          "bg-amber-500/10 text-amber-400 ring-amber-500/30",
        status === "disconnected" &&
          "bg-red-500/10 text-red-400 ring-red-500/30",
      )}
    >
      <Radio className="h-3 w-3" />
      {status === "connected"
        ? labels.live
        : status === "connecting"
          ? labels.connecting
          : labels.offline}
    </span>
  );
}

export function LiveDashboardStats({
  initialStats,
  initialStations,
}: {
  initialStats: DashboardStats;
  initialStations: Station[];
}) {
  const { messages } = useLocale();
  const d = messages.dashboard;
  const { stations, applyTelemetry } = useLiveFleet(initialStations);

  const stats = useMemo(
    () => ({
      ...initialStats,
      currentOutputKw: sumFleetOutput(stations),
      onlineStations: countActiveStations(stations),
      avgEfficiency:
        stations.length > 0
          ? stations.reduce((sum, s) => sum + s.efficiency, 0) / stations.length
          : 0,
    }),
    [initialStats, stations],
  );

  const handleEvent = useCallback(
    (event: TelemetryEvent) => {
      applyTelemetry({
        station_id: event.station_id,
        power_output_kw: event.power_output_kw,
        efficiency: event.efficiency,
        status: event.status,
        irradiance: event.irradiance,
      });
    },
    [applyTelemetry],
  );

  const { status, lastEvent } = useTelemetry({ onEvent: handleEvent });

  const runningStations = useMemo(
    () =>
      stations
        .filter(isActiveStation)
        .sort((a, b) => b.current_output_kw - a.current_output_kw),
    [stations],
  );

  const utilization =
    stats.totalCapacityKw > 0
      ? (stats.currentOutputKw / stats.totalCapacityKw) * 100
      : 0;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ConnectionIndicator
          status={status}
          labels={{
            live: d.liveTelemetry,
            connecting: d.connecting,
            offline: d.streamOffline,
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <RefreshIntervalControl />
          {lastEvent && (
            <p className="text-xs text-slate-500">
              {d.lastUpdate}: {lastEvent.station_name} ·{" "}
              {formatKw(lastEvent.power_output_kw)}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={d.activeStations}
          value={`${stats.onlineStations}/${stats.totalStations}`}
          subtext={d.producingNow}
          icon={Sun}
          accent="emerald"
        />
        <StatCard
          label={d.currentOutput}
          value={formatKw(stats.currentOutputKw)}
          subtext={interpolate(d.capacityShare, {
            pct: utilization.toFixed(0),
            capacity: formatKw(stats.totalCapacityKw),
          })}
          icon={Zap}
          accent="amber"
        />
      </div>

      <div className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-medium text-white">
            {d.runningStations}
            <span className="ms-2 text-sm font-normal text-slate-500">
              ({runningStations.length})
            </span>
          </h2>
        </div>
        {runningStations.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-500">
            {d.noProducing}
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {runningStations.map((station) => (
              <StationCard key={station.id} station={station} live />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
