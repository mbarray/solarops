"use client";

import type { ComponentType } from "react";
import {
  Cloud,
  Droplets,
  Moon,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { StationLiveReading } from "@/hooks/useStationSolarSimulation";
import type { StationSolarConfig, WeatherObservation } from "@/types";
import { cn } from "@/lib/utils";

function trackingLabel(
  type: string,
  labels: {
    single_axis: string;
    dual_axis: string;
    fixed: string;
  },
): string {
  if (type === "single_axis") return labels.single_axis;
  if (type === "dual_axis") return labels.dual_axis;
  return labels.fixed;
}

export function WeatherPanel({
  observations,
  config,
  source,
  live,
}: {
  observations: WeatherObservation[];
  config?: StationSolarConfig | null;
  source?: string | null;
  lat?: number;
  lng?: number;
  live: StationLiveReading;
}) {
  const { messages, phaseLabel, t } = useLocale();
  const latest = observations[observations.length - 1];

  const trackingLabels = {
    single_axis: messages.weather.trackingSingleAxis,
    dual_axis: messages.weather.trackingDualAxis,
    fixed: messages.weather.trackingFixed,
  };

  if (!latest) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 text-sm text-slate-400">
        {messages.weather.noData}{" "}
        <span className="text-slate-500">{messages.weather.noDataHint}</span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-slate-300">
          {messages.weather.title}
        </h3>
        <span
          className={cn(
            "inline-flex items-center gap-1 text-xs",
            live.isDaytime ? "text-amber-400" : "text-indigo-400",
          )}
        >
          {live.isDaytime ? (
            <Sun className="h-3 w-3" />
          ) : (
            <Moon className="h-3 w-3" />
          )}
          {phaseLabel(live.phase)}
        </span>
      </div>

      <p className="mt-2 text-xs text-slate-500">
        {t("weather", "sunElevationNote", { elevation: live.elevationDeg })}
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Metric
          icon={Sun}
          label={messages.weather.ghiNow}
          value={`${live.ghi} W/m²`}
          live
        />
        <Metric
          icon={Sun}
          label={messages.weather.dniDhi}
          value={`${live.dni} / ${live.dhi}`}
          live
        />
        <Metric
          icon={Thermometer}
          label={messages.weather.ambient}
          value={`${latest.ambient_temp_c?.toFixed(1) ?? "—"} °C`}
        />
        <Metric
          icon={Droplets}
          label={messages.weather.humidity}
          value={`${Math.round(latest.humidity_pct ?? 0)} %`}
        />
        <Metric
          icon={Wind}
          label={messages.weather.wind}
          value={`${latest.wind_speed_ms?.toFixed(1) ?? "—"} m/s`}
        />
        <Metric
          icon={Cloud}
          label={messages.weather.cloudCover}
          value={`${live.cloudCoverPct} %`}
          live
        />
      </dl>

      {config && (
        <div className="mt-4 border-t border-slate-800 pt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {messages.weather.plantConfig}
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-400">
            <div>
              {messages.weather.tiltAzimuth}: {config.tilt_deg}° / {config.azimuth_deg}°
            </div>
            <div>
              {messages.weather.pr}: {(config.performance_ratio * 100).toFixed(0)}%
            </div>
            <div>
              {messages.weather.tracking}:{" "}
              {trackingLabel(config.tracking_type, trackingLabels)}
            </div>
            <div>
              {messages.weather.moduleEff}:{" "}
              {(config.module_efficiency * 100).toFixed(0)}%
            </div>
          </dl>
        </div>
      )}

      <p className="mt-3 text-xs text-slate-600 capitalize">
        {messages.weather.archive}: {source?.replace("-", " ") ?? "—"}
      </p>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  live = false,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  live?: boolean;
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 h-4 w-4 text-amber-500/80" />
      <div>
        <dt className="text-slate-500">{label}</dt>
        <dd
          className={cn(
            "font-medium text-white tabular-nums",
            live && "transition-all duration-700 ease-out",
          )}
        >
          {value}
        </dd>
      </div>
    </div>
  );
}
