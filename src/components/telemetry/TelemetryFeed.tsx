"use client";

import { useTelemetry } from "@/hooks/useTelemetry";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { RefreshIntervalControl } from "@/components/ui/RefreshIntervalControl";
import { formatKw, cn } from "@/lib/utils";
import type { TelemetryEvent } from "@/types";
import { useState } from "react";
import { Activity, CloudSun, Radio, Wifi } from "lucide-react";

export function TelemetryFeed() {
  const { messages } = useLocale();
  const t = messages.telemetry;
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const { status, lastEvent } = useTelemetry({
    onEvent: (event) => {
      setEvents((prev) => [event, ...prev].slice(0, 80));
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <RefreshIntervalControl />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatusCard
          icon={Wifi}
          label={t.stream}
          value={
            status === "connected"
              ? messages.dashboard.liveTelemetry
              : status === "connecting"
                ? messages.dashboard.connecting
                : messages.dashboard.streamOffline
          }
          accent={
            status === "connected"
              ? "emerald"
              : status === "connecting"
                ? "amber"
                : "red"
          }
        />
        <StatusCard
          icon={CloudSun}
          label={t.source}
          value={t.sourceValue}
          accent="blue"
        />
        <StatusCard
          icon={Activity}
          label={t.eventsReceived}
          value={String(events.length)}
          accent="amber"
        />
      </div>

      {lastEvent && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-400">
            {t.latestReading}
          </p>
          <p className="mt-2 text-lg font-semibold text-white">
            {lastEvent.station_name} — {formatKw(lastEvent.power_output_kw)}
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {lastEvent.irradiance.toFixed(0)} W/m² ·{" "}
            {lastEvent.temperature.toFixed(1)}°C ·{" "}
            {lastEvent.efficiency.toFixed(1)}%
          </p>
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-slate-900/50">
        <div className="border-b border-slate-800 px-4 py-3">
          <h2 className="flex items-center gap-2 font-medium text-white">
            <Radio className="h-4 w-4 text-amber-400" />
            {t.eventStream}
          </h2>
        </div>
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-800">
          {events.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">{t.connectingFeed}</p>
          ) : (
            events.map((event, i) => (
              <div
                key={`${event.timestamp}-${event.station_id}-${i}`}
                className="px-4 py-3"
              >
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm font-medium text-white">
                    {event.station_name}
                  </p>
                  <p className="text-sm text-amber-400">
                    {formatKw(event.power_output_kw)}
                  </p>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {new Date(event.timestamp).toLocaleTimeString()} ·{" "}
                  {formatKw(event.fleet_output_kw)}
                  {event.inverter_id ? ` · ${event.inverter_id}` : ""}
                </p>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/5 p-5">
        <h3 className="font-medium text-white">{t.pipelineTitle}</h3>
        <p className="mt-2 text-sm text-slate-400">{t.pipelineBody}</p>
      </div>
    </div>
  );
}

function StatusCard({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  accent: "emerald" | "amber" | "red" | "blue";
}) {
  const accents = {
    emerald: "text-emerald-400 bg-emerald-500/10 ring-emerald-500/20",
    amber: "text-amber-400 bg-amber-500/10 ring-amber-500/20",
    red: "text-red-400 bg-red-500/10 ring-red-500/20",
    blue: "text-blue-400 bg-blue-500/10 ring-blue-500/20",
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-lg ring-1",
            accents[accent],
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs text-slate-500">{label}</p>
          <p className="text-sm font-semibold text-white">{value}</p>
        </div>
      </div>
    </div>
  );
}
