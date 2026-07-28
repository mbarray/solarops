"use client";

import { useCallback, useMemo } from "react";
import { StationCard } from "@/components/stations/StationCard";
import { RefreshIntervalControl } from "@/components/ui/RefreshIntervalControl";
import { useFleetSolarSimulation } from "@/hooks/useFleetSolarSimulation";
import { useTelemetry } from "@/hooks/useTelemetry";
import type { Station, TelemetryEvent } from "@/types";

export function LiveStationsGrid({
  initialStations,
}: {
  initialStations: Station[];
}) {
  const { stations, applyTelemetry } = useFleetSolarSimulation(initialStations);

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

  useTelemetry({ onEvent: handleEvent });

  const sorted = useMemo(
    () =>
      [...stations].sort((a, b) => b.current_output_kw - a.current_output_kw),
    [stations],
  );

  return (
    <>
      <div className="mb-4 flex justify-end">
        <RefreshIntervalControl />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {sorted.map((station) => (
        <StationCard key={station.id} station={station} live />
      ))}
      </div>
    </>
  );
}
