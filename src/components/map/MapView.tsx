"use client";

import dynamic from "next/dynamic";
import { useCallback } from "react";
import { useLiveFleet } from "@/hooks/useLiveFleet";
import { useTelemetry } from "@/hooks/useTelemetry";
import { MapLoading } from "@/components/map/MapLoading";
import type { Station, TelemetryEvent } from "@/types";

const FleetMap = dynamic(
  () => import("@/components/map/FleetMap").then((m) => m.FleetMap),
  {
    ssr: false,
    loading: () => <MapLoading />,
  },
);

export function MapView({ stations: initialStations }: { stations: Station[] }) {
  const { stations, applyTelemetry } = useLiveFleet(initialStations);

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

  return <FleetMap stations={stations} />;
}
