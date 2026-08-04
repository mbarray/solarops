"use client";

import { useCallback, useState } from "react";
import type { SunPhase } from "@/lib/solar/daytime";
import { getSunPhase } from "@/lib/solar/daytime";
import { irradianceFromPoa } from "@/lib/solar/fleet-sim";
import { solarElevationDeg } from "@/lib/solar/model";
import { moroccoLocalHour } from "@/lib/solar/morocco-time";
import type { Station, StationStatus } from "@/types";

export interface StationLiveReading {
  powerKw: number;
  irradiance: number;
  ghi: number;
  dni: number;
  dhi: number;
  efficiency: number;
  status: StationStatus;
  cloudFactor: number;
  cloudCoverPct: number;
  elevationDeg: number;
  phase: SunPhase;
  isDaytime: boolean;
}

function readingFromStation(station: Station): StationLiveReading {
  const lat = station.latitude ?? 30.4278;
  const lng = station.longitude ?? -9.5981;
  const now = new Date();
  const elevationDeg = Math.round(solarElevationDeg(lat, lng, now) * 10) / 10;
  const phase = getSunPhase(elevationDeg, moroccoLocalHour(now));
  const poa = 0;
  const { ghi, dni, dhi } = irradianceFromPoa(poa);

  return {
    powerKw: station.current_output_kw,
    irradiance: poa,
    ghi,
    dni,
    dhi,
    efficiency: station.efficiency,
    status: station.status,
    cloudFactor: 1,
    cloudCoverPct: 0,
    elevationDeg,
    phase,
    isDaytime: elevationDeg > 0,
  };
}

/** Station live metrics from telemetry events only (no client solar sim loop). */
export function useLiveStation(station: Station) {
  const [live, setLive] = useState<StationLiveReading>(() =>
    readingFromStation(station),
  );

  const applyTelemetry = useCallback(
    (update: {
      power_output_kw: number;
      efficiency: number;
      status: StationStatus;
      irradiance?: number;
    }) => {
      setLive((prev) => {
        const poa = update.irradiance ?? prev.irradiance;
        const { ghi, dni, dhi } = irradianceFromPoa(poa);
        const lat = station.latitude ?? 30.4278;
        const lng = station.longitude ?? -9.5981;
        const now = new Date();
        const elevationDeg =
          Math.round(solarElevationDeg(lat, lng, now) * 10) / 10;
        const phase = getSunPhase(elevationDeg, moroccoLocalHour(now));
        return {
          ...prev,
          powerKw: update.power_output_kw,
          efficiency: update.efficiency,
          status: update.status,
          irradiance: poa,
          ghi,
          dni,
          dhi,
          elevationDeg,
          phase,
          isDaytime: poa > 20 || elevationDeg > 0,
          cloudCoverPct: prev.cloudCoverPct,
          cloudFactor: prev.cloudFactor,
        };
      });
    },
    [station.latitude, station.longitude],
  );

  return { live, applyTelemetry };
}
