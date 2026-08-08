"use client";

import { Cpu, Zap } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import {
  dcCapacityKwp,
  normalizeEquipment,
  totalMpptCount,
} from "@/lib/solar/equipment";
import { formatKw } from "@/lib/utils";
import type { Station } from "@/types";

export function StationEquipmentCard({ station }: { station: Station }) {
  const { messages } = useLocale();
  const e = messages.equipment;
  const equipment = normalizeEquipment(
    station.equipment,
    station.capacity_kw,
    station.panel_count,
  );
  const dcKwp = dcCapacityKwp(station.panel_count, equipment.panel_wp);

  const rows = [
    { label: e.panels, value: String(station.panel_count) },
    { label: e.panelWp, value: `${equipment.panel_wp} W` },
    { label: e.dcCapacity, value: `${dcKwp} kWp` },
    { label: e.acCapacity, value: formatKw(station.capacity_kw) },
    { label: e.panelsPerString, value: String(equipment.panels_per_string) },
    { label: e.strings, value: String(equipment.string_count) },
    { label: e.inverters, value: String(equipment.inverter_count) },
    { label: e.mpptPerInverter, value: String(equipment.mppt_per_inverter) },
    { label: e.totalMppt, value: String(totalMpptCount(equipment)) },
    {
      label: e.inverterRated,
      value: formatKw(equipment.inverter_rated_kw),
    },
  ];

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
      <div className="flex items-center gap-2">
        <Cpu className="h-4 w-4 text-amber-400" />
        <h3 className="text-sm font-medium text-slate-300">{e.title}</h3>
      </div>
      <p className="mt-1 text-xs text-slate-500">{e.hint}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        {rows.map((row) => (
          <div
            key={row.label}
            className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-3 py-2"
          >
            <dt className="text-xs text-slate-500">{row.label}</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-white">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
        <Zap className="h-3.5 w-3.5 text-amber-500/80" />
        {e.dcSummary
          .replace("{panels}", String(station.panel_count))
          .replace("{strings}", String(equipment.string_count))
          .replace("{inverters}", String(equipment.inverter_count))}
      </p>
    </div>
  );
}
