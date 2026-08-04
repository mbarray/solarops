"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  CircuitBoard,
  CloudSun,
  Gauge,
  HeartPulse,
  Network,
  PlugZap,
  Server,
  Wrench,
  Zap,
} from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { ensurePlantHardware } from "@/lib/solar/plant-hardware";
import {
  buildPlantTwinLive,
  type InverterLive,
  type MpptLive,
  type PlantTwinLive,
  type TwinLiveInputs,
} from "@/lib/solar/twin-live";
import { formatKw } from "@/lib/utils";
import type { Alert, MaintenanceTicket, Station } from "@/types";
import type {
  AssetOperationalState,
  InverterConfig,
  MpptConfig,
} from "@/types/plant-hardware";

function statusTone(status: AssetOperationalState): string {
  switch (status) {
    case "online":
      return "text-emerald-400";
    case "standby":
      return "text-sky-400";
    case "fault":
      return "text-rose-400";
    case "maintenance":
      return "text-amber-400";
    default:
      return "text-slate-400";
  }
}

function TreeToggle({
  open,
  onClick,
  label,
}: {
  open: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded text-left text-sm text-slate-200 hover:text-amber-300"
      aria-expanded={open}
    >
      {open ? (
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
      ) : (
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
      )}
      <span>{label}</span>
    </button>
  );
}

function MpptBranch({
  mppt,
  live,
  stringLabel,
}: {
  mppt: MpptConfig;
  live?: MpptLive;
  stringLabel: string;
}) {
  const { messages, statusLabel } = useLocale();
  const [open, setOpen] = useState(false);
  const power = live?.measurements.power ?? 0;
  return (
    <li className="ml-3 border-l border-slate-800 pl-3">
      <TreeToggle
        open={open}
        onClick={() => setOpen((v) => !v)}
        label={`${mppt.name} · ${mppt.strings.length} ${stringLabel} · ${formatKw(power)} ${messages.metrics.live}`}
      />
      <span
        className={`ml-2 text-xs ${statusTone(live?.status ?? mppt.status)}`}
      >
        {statusLabel(live?.status ?? mppt.status)}
        {live ? ` · H${live.health.health_score}` : ""}
      </span>
      {open ? (
        <ul className="mt-1 space-y-1 text-xs text-slate-400">
          {live ? (
            <li className="ml-2 text-slate-500">
              {live.measurements.voltage} V · {live.measurements.current} A ·{" "}
              {formatKw(live.measurements.power)}
            </li>
          ) : null}
          {mppt.strings.map((str) => {
            const sl = live?.strings.find((s) => s.string_id === str.id);
            return (
              <li key={str.id} className="ml-2 flex flex-wrap gap-x-2">
                <span className="text-slate-300">{str.id}</span>
                <span>
                  {str.module_count} {messages.hardware.modShort} ·{" "}
                  {str.string_power_kwp} kWp
                </span>
                {sl ? (
                  <span className="text-amber-300/90">
                    {formatKw(sl.measurements.power)} ·{" "}
                    {sl.measurements.current} A · {sl.measurements.temperature}
                    °C
                  </span>
                ) : null}
                <span className={statusTone(sl?.status ?? str.status)}>
                  {statusLabel(sl?.status ?? str.status)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

function InverterBranch({
  inverter,
  live,
  mpptLabel,
  stringLabel,
}: {
  inverter: InverterConfig;
  live?: InverterLive;
  mpptLabel: string;
  stringLabel: string;
}) {
  const { statusLabel } = useLocale();
  const [open, setOpen] = useState(false);
  const ac = live?.measurements.ac_power ?? 0;
  return (
    <li className="rounded-lg border border-slate-800/80 bg-slate-950/30 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <TreeToggle
          open={open}
          onClick={() => setOpen((v) => !v)}
          label={`${inverter.name} · ${inverter.model}`}
        />
        <span className="text-xs tabular-nums text-slate-500">
          {formatKw(ac)} AC · {inverter.mppt_count} {mpptLabel}
        </span>
        <span
          className={`text-xs ${statusTone(live?.status ?? inverter.status)}`}
        >
          {statusLabel(live?.status ?? inverter.status)}
        </span>
        {live ? (
          <span className="text-xs text-emerald-400/90">
            H{live.health.health_score}
          </span>
        ) : null}
      </div>
      {open ? (
        <div className="mt-2 space-y-2 text-xs text-slate-500">
          <p>
            {inverter.manufacturer} · S/N {inverter.serial_number} ·{" "}
            {inverter.protocol.replaceAll("_", " ")} · {inverter.ip_address}
          </p>
          {live ? (
            <p className="text-slate-400">
              DC {formatKw(live.measurements.dc_power)} · AC{" "}
              {formatKw(live.measurements.ac_power)} · η{" "}
              {live.measurements.efficiency}% · PF{" "}
              {live.measurements.power_factor} · f{" "}
              {live.measurements.frequency} Hz
            </p>
          ) : null}
          <ul className="space-y-1.5">
            {inverter.mppts.map((mppt) => (
              <MpptBranch
                key={mppt.id}
                mppt={mppt}
                live={live?.mppts.find((m) => m.mppt_id === mppt.id)}
                stringLabel={stringLabel}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}

export function PlantHardwareTree({
  station,
  liveInputs,
  alerts = [],
  tickets = [],
}: {
  station: Station;
  liveInputs?: TwinLiveInputs;
  alerts?: Alert[];
  tickets?: MaintenanceTicket[];
}) {
  const { messages, statusLabel } = useLocale();
  const h = messages.hardware;
  const hardware = ensurePlantHardware(station);
  const [showInverters, setShowInverters] = useState(true);
  const [showInfra, setShowInfra] = useState(true);
  const [showAlarms, setShowAlarms] = useState(true);

  const twin: PlantTwinLive = useMemo(
    () =>
      buildPlantTwinLive({
        station,
        hardware,
        live: liveInputs ?? {
          powerKw: station.current_output_kw,
          irradiance: 0,
          ghi: 0,
          dni: 0,
          dhi: 0,
          efficiency: station.efficiency,
          status: station.status,
        },
        alerts,
        tickets,
      }),
    [station, hardware, liveInputs, alerts, tickets],
  );

  const mod = hardware.module_spec;
  const openAlarms = twin.alarms.filter((a) => !a.resolved);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
      <div className="flex items-center gap-2">
        <Network className="h-4 w-4 text-amber-400" />
        <h3 className="text-sm font-medium text-slate-300">{h.title}</h3>
      </div>
      <p className="mt-1 text-xs text-slate-500">{h.hint}</p>
      <p className="mt-1 text-[11px] text-slate-600">
        {hardware.schema_ref} · v{hardware.version} · {hardware.timezone} · DC{" "}
        {hardware.installed_power_kwp} kWp · AC {formatKw(station.capacity_kw)}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
          <p className="text-slate-500">{h.livePower}</p>
          <p className="mt-0.5 font-medium tabular-nums text-amber-300">
            {formatKw(twin.kpis.ac_power_kw)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
          <p className="text-slate-500">{h.health}</p>
          <p className="mt-0.5 font-medium tabular-nums text-white">
            {twin.plant_health.health_score}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
          <p className="text-slate-500">{h.pr}</p>
          <p className="mt-0.5 font-medium tabular-nums text-white">
            {(twin.kpis.performance_ratio * 100).toFixed(0)}%
          </p>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
          <p className="text-slate-500">{h.openAlarms}</p>
          <p className="mt-0.5 font-medium tabular-nums text-white">
            {twin.kpis.open_alarms}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
          <p className="text-slate-500">{h.inverters}</p>
          <p className="mt-0.5 font-medium tabular-nums text-white">
            {hardware.totals.inverter_count}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
          <p className="text-slate-500">{h.mppts}</p>
          <p className="mt-0.5 font-medium tabular-nums text-white">
            {hardware.totals.mppt_count}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
          <p className="text-slate-500">{h.strings}</p>
          <p className="mt-0.5 font-medium tabular-nums text-white">
            {hardware.totals.string_count}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-2.5 py-2">
          <p className="text-slate-500">{h.modules}</p>
          <p className="mt-0.5 font-medium tabular-nums text-white">
            {hardware.totals.module_count}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div className="rounded-lg border border-slate-800/80 px-3 py-2">
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <Zap className="h-3.5 w-3.5 text-amber-500/80" />
            <span>{h.moduleSpec}</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {mod.manufacturer} {mod.model} · {mod.technology} ·{" "}
            {mod.rated_power_w} W · η {mod.efficiency_pct}%
          </p>
        </div>

        <div className="rounded-lg border border-slate-800/80 px-3 py-2">
          <TreeToggle
            open={showInfra}
            onClick={() => setShowInfra((v) => !v)}
            label={h.balanceOfPlant}
          />
          {showInfra ? (
            <ul className="mt-2 space-y-2 text-xs text-slate-400">
              <li className="flex items-start gap-2">
                <PlugZap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>
                  {hardware.grid_connection.name} ·{" "}
                  {hardware.grid_connection.voltage_kv} kV · export{" "}
                  {formatKw(hardware.grid_connection.export_limit_kw)}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Server className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>
                  {hardware.transformer.name} ·{" "}
                  {hardware.transformer.rated_power_kva} kVA
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CircuitBoard className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>
                  {hardware.ac_board.name} · {hardware.ac_board.rated_current_a}{" "}
                  A
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Gauge className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>
                  {hardware.energy_meter.name} ·{" "}
                  {formatKw(twin.energy_meter.active_power_kw)}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CloudSun className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>
                  {hardware.weather_station.name} · GHI{" "}
                  {twin.weather.measurements.ghi} · POA{" "}
                  {twin.weather.measurements.poa} W/m² · Tmod{" "}
                  {twin.weather.measurements.module_temperature}°C
                </span>
              </li>
              <li className="flex items-start gap-2 text-slate-500">
                <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {h.battery}: {hardware.battery_storage?.name ?? h.notInstalled}{" "}
                  · {h.evChargers}:{" "}
                  {hardware.ev_chargers?.length
                    ? `${hardware.ev_chargers.length}`
                    : h.notInstalled}
                </span>
              </li>
            </ul>
          ) : null}
        </div>

        <div>
          <TreeToggle
            open={showInverters}
            onClick={() => setShowInverters((v) => !v)}
            label={`${h.inverterTree} (${hardware.inverters.length})`}
          />
          {showInverters ? (
            <ul className="mt-2 space-y-2">
              {hardware.inverters.map((inv) => (
                <InverterBranch
                  key={inv.id}
                  inverter={inv}
                  live={twin.inverters.find((i) => i.inverter_id === inv.id)}
                  mpptLabel={h.mppts}
                  stringLabel={h.strings}
                />
              ))}
            </ul>
          ) : null}
        </div>

        <div className="rounded-lg border border-slate-800/80 px-3 py-2">
          <TreeToggle
            open={showAlarms}
            onClick={() => setShowAlarms((v) => !v)}
            label={`${h.alarms} (${openAlarms.length})`}
          />
          {showAlarms ? (
            <ul className="mt-2 space-y-2 text-xs">
              {openAlarms.length === 0 ? (
                <li className="text-slate-500">{h.noAlarms}</li>
              ) : (
                openAlarms.slice(0, 8).map((a) => (
                  <li
                    key={a.alarm_id}
                    className="flex items-start gap-2 text-slate-400"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>
                      <span className="text-slate-300">{a.code}</span> ·{" "}
                      {a.asset_type}/{a.asset_id} · {a.message}
                    </span>
                  </li>
                ))
              )}
              {twin.maintenance.length > 0 ? (
                <li className="mt-2 border-t border-slate-800 pt-2">
                  <p className="mb-1 flex items-center gap-1.5 text-slate-400">
                    <Wrench className="h-3.5 w-3.5" />
                    {h.maintenance}
                  </p>
                  <ul className="space-y-1">
                    {twin.maintenance.slice(0, 5).map((t) => (
                      <li key={t.ticket_id} className="text-slate-500">
                        #{t.ticket_id} · {t.title} · {statusLabel(t.status)}
                      </li>
                    ))}
                  </ul>
                </li>
              ) : null}
              <li className="flex items-center gap-1.5 pt-1 text-slate-500">
                <HeartPulse className="h-3.5 w-3.5" />
                {h.availability}: {twin.kpis.availability_pct}% · CF{" "}
                {twin.kpis.capacity_factor_pct}%
              </li>
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
