"use client";

import { useTelemetry } from "@/hooks/useTelemetry";
import { formatKw } from "@/lib/utils";
import type { TelemetryEvent } from "@/types";
import { useState } from "react";
import { Activity, Radio, Server, Wifi } from "lucide-react";
import { cn } from "@/lib/utils";

export function TelemetryFeed() {
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const { status, lastEvent } = useTelemetry({
    onEvent: (event) => {
      setEvents((prev) => [event, ...prev].slice(0, 50));
    },
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatusCard
          icon={Wifi}
          label="WebSocket"
          value={status}
          accent={
            status === "connected"
              ? "emerald"
              : status === "connecting"
                ? "amber"
                : "red"
          }
        />
        <StatusCard
          icon={Server}
          label="Hub Port"
          value="3001"
          accent="blue"
        />
        <StatusCard
          icon={Activity}
          label="Events Received"
          value={String(events.length)}
          accent="amber"
        />
      </div>

      {lastEvent && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-emerald-400">
            Latest reading
          </p>
          <p className="mt-2 text-lg font-semibold text-white">
            {lastEvent.station_name} — {formatKw(lastEvent.power_output_kw)}
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {lastEvent.irradiance.toFixed(0)} W/m² · {lastEvent.temperature.toFixed(1)}°C ·{" "}
            {lastEvent.efficiency.toFixed(1)}% efficiency
          </p>
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-slate-900/50">
        <div className="border-b border-slate-800 px-4 py-3">
          <h2 className="flex items-center gap-2 font-medium text-white">
            <Radio className="h-4 w-4 text-amber-400" />
            Event Stream
          </h2>
        </div>
        <div className="max-h-96 overflow-y-auto divide-y divide-slate-800">
          {events.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              Waiting for telemetry… Start the hub and simulator to see live data.
            </p>
          ) : (
            events.map((event, i) => (
              <div key={`${event.timestamp}-${event.station_id}-${i}`} className="px-4 py-3">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm font-medium text-white">
                    {event.station_name}
                  </p>
                  <p className="text-sm text-amber-400">
                    {formatKw(event.power_output_kw)}
                  </p>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {new Date(event.timestamp).toLocaleTimeString()} · fleet{" "}
                  {formatKw(event.fleet_output_kw)}
                  {event.inverter_id ? ` · ${event.inverter_id}` : ""}
                </p>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        <h3 className="font-medium text-white">Quick Start</h3>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-300">
{`# Terminal 1 — Next.js app
npm run dev

# Terminal 2 — MQTT + WebSocket hub
npm run telemetry:hub

# Terminal 3 — Simulated inverters
npm run telemetry:simulate`}
        </pre>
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
          <p className="text-sm font-semibold capitalize text-white">{value}</p>
        </div>
      </div>
    </div>
  );
}
