"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRefreshInterval } from "@/components/i18n/RefreshIntervalProvider";
import type { Station, StationStatus } from "@/types";
import { simulateFleet, type SimulatedStation } from "@/lib/solar/fleet-sim";

export function useFleetSolarSimulation(initialStations: Station[]) {
  const { intervalMs } = useRefreshInterval();
  const baseStatuses = useRef(
    new Map(initialStations.map((s) => [s.id, s.status] as const)),
  );
  const cloudFactors = useRef(new Map<number, number>());
  const [stations, setStations] = useState<SimulatedStation[]>(() =>
    simulateFleet(initialStations, baseStatuses.current, cloudFactors.current)
      .stations,
  );

  useEffect(() => {
    baseStatuses.current = new Map(
      initialStations.map((s) => [s.id, s.status] as const),
    );
  }, [initialStations]);

  useEffect(() => {
    const tick = () => {
      setStations((prev) => {
        const seed = prev.map(
          ({
            id,
            name,
            location,
            capacity_kw,
            panel_count,
            commissioned_at,
            last_maintenance_at,
            latitude,
            longitude,
            created_at,
          }) => ({
            id,
            name,
            location,
            capacity_kw,
            status: baseStatuses.current.get(id) ?? "online",
            current_output_kw: 0,
            efficiency: 0,
            panel_count,
            commissioned_at,
            last_maintenance_at,
            latitude,
            longitude,
            created_at,
          }),
        );
        const result = simulateFleet(
          seed,
          baseStatuses.current,
          cloudFactors.current,
        );
        cloudFactors.current = result.cloudFactors;
        return result.stations;
      });
    };

    tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  const applyTelemetry = useCallback(
    (update: {
      station_id: number;
      power_output_kw: number;
      efficiency: number;
      status: StationStatus;
      irradiance?: number;
    }) => {
      setStations((prev) =>
        prev.map((s) =>
          s.id === update.station_id
            ? {
                ...s,
                current_output_kw: update.power_output_kw,
                efficiency: update.efficiency,
                status: update.status,
                irradiance: update.irradiance ?? s.irradiance,
              }
            : s,
        ),
      );
    },
    [],
  );

  return { stations, applyTelemetry };
}
