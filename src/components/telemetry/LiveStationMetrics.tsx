"use client";

import { useMemo } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DaytimePowerChart } from "@/components/telemetry/DaytimePowerChart";
import type { StationLiveReading } from "@/hooks/useLiveStation";
import {
  buildTodayPowerProfile,
  patchProfileWithLiveReading,
} from "@/lib/solar/daytime";
import { formatKw, formatPercent, cn } from "@/lib/utils";
import type { Station, StationSolarConfig } from "@/types";
import { Moon, Radio, Sun } from "lucide-react";
import type { ConnectionStatus } from "@/hooks/useTelemetry";

function ConnectionIndicator({
  status,
  labels,
}: {
  status: ConnectionStatus;
  labels: { live: string; connecting: string; disconnected: string };
}) {
  const label =
    status === "connected"
      ? labels.live
      : status === "connecting"
        ? labels.connecting
        : labels.disconnected;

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
      {label}
    </span>
  );
}

export function LiveStationMetrics({
  station: initialStation,
  hourlyProfile,
  solarConfig,
  cloudFactor: weatherCloudFactor = 1,
  live,
  wsStatus = "connecting",
}: {
  station: Station;
  hourlyProfile: Array<{ hour: number; power_kw: number; irradiance: number }>;
  solarConfig?: StationSolarConfig | null;
  cloudFactor?: number;
  live: StationLiveReading;
  wsStatus?: ConnectionStatus;
}) {
  const { messages, phaseLabel, t, statusLabel } = useLocale();
  const lat = initialStation.latitude ?? 30.4278;
  const lng = initialStation.longitude ?? -9.5981;

  const healthFactor =
    initialStation.status === "degraded"
      ? (solarConfig?.health_factor ?? 0.78)
      : 1;

  const dayProfile = useMemo(() => {
    const profile = buildTodayPowerProfile({
      hourlyPeaks: hourlyProfile,
      lat,
      lng,
      capacityKw: initialStation.capacity_kw,
      performanceRatio: solarConfig?.performance_ratio ?? 0.82,
      healthFactor,
      cloudFactor: live.cloudFactor * weatherCloudFactor,
    });
    return patchProfileWithLiveReading(profile, {
      powerKw: live.powerKw,
      irradiance: live.irradiance,
    });
  }, [
    hourlyProfile,
    lat,
    lng,
    initialStation.capacity_kw,
    solarConfig,
    healthFactor,
    live.cloudFactor,
    live.powerKw,
    live.irradiance,
    weatherCloudFactor,
  ]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ConnectionIndicator
          status={wsStatus}
          labels={{
            live: messages.metrics.live,
            connecting: messages.metrics.connecting,
            disconnected: messages.metrics.disconnected,
          }}
        />
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
            live.isDaytime
              ? "bg-amber-500/10 text-amber-300 ring-amber-500/30"
              : "bg-indigo-500/10 text-indigo-300 ring-indigo-500/30",
          )}
        >
          {live.isDaytime ? (
            <Sun className="h-3 w-3" />
          ) : (
            <Moon className="h-3 w-3" />
          )}
          {t("metrics", "sunPhaseElevation", {
            phase: phaseLabel(live.phase),
            elevation: live.elevationDeg,
          })}
        </span>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={live.status} label={statusLabel(live.status)} />
          {!live.isDaytime && (
            <span className="text-xs text-slate-500">
              {messages.metrics.nightNote}
            </span>
          )}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">
              {messages.metrics.currentOutput}
            </p>
            <p className="mt-1 text-xl font-semibold text-white transition-all duration-700 ease-out">
              {formatKw(live.powerKw)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{messages.metrics.capacity}</p>
            <p className="mt-1 text-xl font-semibold text-white">
              {formatKw(initialStation.capacity_kw)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">
              {messages.metrics.efficiency}
            </p>
            <p className="mt-1 text-xl font-semibold text-white transition-all duration-700 ease-out">
              {formatPercent(live.efficiency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{messages.metrics.ghiNow}</p>
            <p className="mt-1 text-xl font-semibold text-white transition-all duration-700 ease-out">
              {live.ghi > 0 ? `${live.ghi} W/m²` : "0 W/m²"}
            </p>
          </div>
        </div>
      </div>

      <DaytimePowerChart
        profile={dayProfile}
        capacityKw={initialStation.capacity_kw}
        stationId={initialStation.id}
        lat={lat}
        lng={lng}
        liveNowKw={live.powerKw}
      />
    </>
  );
}
