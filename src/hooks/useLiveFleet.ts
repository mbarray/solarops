"use client";

import { useCallback, useState } from "react";
import type { Station, StationStatus } from "@/types";

export interface LiveStation extends Station {
  irradiance?: number;
}

/** Fleet state driven only by live telemetry events (no client-side solar sim). */
export function useLiveFleet(initialStations: Station[]) {
  const [stations, setStations] = useState<LiveStation[]>(initialStations);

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
