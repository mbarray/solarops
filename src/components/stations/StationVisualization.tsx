"use client";

import Link from "next/link";
import { ArrowLeft, Calendar, Layers, MapPin } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { RefreshIntervalControl } from "@/components/ui/RefreshIntervalControl";
import { LiveStationMetrics } from "@/components/telemetry/LiveStationMetrics";
import { PlantHardwareTree } from "@/components/stations/PlantHardwareTree";
import { StationEquipmentCard } from "@/components/stations/StationEquipmentCard";
import { WeatherPanel } from "@/components/stations/WeatherPanel";
import { useLiveStation } from "@/hooks/useLiveStation";
import { useTelemetry } from "@/hooks/useTelemetry";
import { formatLocalizedDate } from "@/lib/i18n/date";
import type {
  Alert,
  MaintenanceTicket,
  Station,
  StationSolarConfig,
  WeatherObservation,
} from "@/types";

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
  const { live, applyTelemetry } = useLiveStation(station);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [aRes, tRes] = await Promise.all([
          fetch("/api/alerts"),
          fetch("/api/tickets"),
        ]);
        if (!aRes.ok || !tRes.ok) return;
        const [aData, tData] = await Promise.all([aRes.json(), tRes.json()]);
        if (cancelled) return;
        const alertList = Array.isArray(aData)
          ? aData
          : Array.isArray(aData?.alerts)
            ? aData.alerts
            : [];
        const ticketList = Array.isArray(tData)
          ? tData
          : Array.isArray(tData?.tickets)
            ? tData.tickets
            : [];
        setAlerts(
          alertList.filter(
            (a: Alert) => Number(a.station_id) === Number(station.id),
          ),
        );
        setTickets(
          ticketList.filter(
            (t: MaintenanceTicket) =>
              Number(t.station_id) === Number(station.id),
          ),
        );
      } catch {
        /* twin still works without ops feed */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [station.id]);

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

  const twinLive = useMemo(
    () => ({
      powerKw: live.powerKw,
      irradiance: live.irradiance,
      ghi: live.ghi,
      dni: live.dni,
      dhi: live.dhi,
      efficiency: live.efficiency,
      status: live.status,
    }),
    [live],
  );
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
          <StationEquipmentCard station={station} />
          <PlantHardwareTree
            station={station}
            liveInputs={twinLive}
            alerts={alerts}
            tickets={tickets}
          />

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
