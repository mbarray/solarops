"use client";

import Link from "next/link";
import { ArrowLeft, Calendar, Layers, MapPin } from "lucide-react";
import { RefreshIntervalControl } from "@/components/ui/RefreshIntervalControl";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { LiveStationMetrics } from "@/components/telemetry/LiveStationMetrics";
import { WeatherPanel } from "@/components/stations/WeatherPanel";
import { useStationSolarSimulation } from "@/hooks/useStationSolarSimulation";
import { useTelemetry } from "@/hooks/useTelemetry";
import { formatLocalizedDate } from "@/lib/i18n/date";
import type { Station, StationSolarConfig, WeatherObservation } from "@/types";
import { useCallback } from "react";

export function StationVisualization({
  station,
  hourlyProfile,
  solarConfig,
  weather,
  weatherSource,
  cloudFactor,
  lat,
  lng,
}: {
  station: Station;
  hourlyProfile: Array<{ hour: number; power_kw: number; irradiance: number }>;
  solarConfig?: StationSolarConfig | null;
  weather: WeatherObservation[];
  weatherSource?: string | null;
  cloudFactor: number;
  lat: number;
  lng: number;
}) {
  const { messages, locale } = useLocale();
  const { live, applyTelemetry } = useStationSolarSimulation(station, solarConfig);

  const handleTelemetry = useCallback(
    (event: {
      power_output_kw: number;
      efficiency: number;
      status: Station["status"];
      irradiance: number;
    }) => {
      applyTelemetry({
        power_output_kw: event.power_output_kw,
        efficiency: event.efficiency,
        status: event.status,
        irradiance: event.irradiance,
      });
    },
    [applyTelemetry],
  );

  const { status: wsStatus } = useTelemetry({
    stationId: station.id,
    onEvent: handleTelemetry,
  });

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/stations"
          className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-amber-400"
        >
          <ArrowLeft className="h-4 w-4" />
          {messages.station.backToStations}
        </Link>
        <RefreshIntervalControl />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <LiveStationMetrics
            station={station}
            hourlyProfile={hourlyProfile}
            solarConfig={solarConfig}
            cloudFactor={cloudFactor}
            live={live}
            wsStatus={wsStatus}
          />
        </div>

        <div className="space-y-4">
          <WeatherPanel
            observations={weather}
            config={solarConfig}
            source={weatherSource}
            lat={lat}
            lng={lng}
            live={live}
          />

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <h3 className="text-sm font-medium text-slate-300">
              {messages.station.details}
            </h3>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                <div>
                  <dt className="text-slate-500">{messages.station.location}</dt>
                  <dd className="text-white">{station.location}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                <div>
                  <dt className="text-slate-500">
                    {messages.station.commissioned}
                  </dt>
                  <dd className="text-white">
                    {formatLocalizedDate(station.commissioned_at, locale)}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Layers className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                <div>
                  <dt className="text-slate-500">
                    {messages.station.lastMaintenance}
                  </dt>
                  <dd className="text-white">
                    {formatLocalizedDate(station.last_maintenance_at, locale)}
                  </dd>
                </div>
              </div>
              {station.latitude != null && station.longitude != null && (
                <div>
                  <dt className="text-slate-500">
                    {messages.station.coordinates}
                  </dt>
                  <dd className="text-white tabular-nums">
                    {station.latitude.toFixed(4)}, {station.longitude.toFixed(4)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </div>
    </>
  );
}
