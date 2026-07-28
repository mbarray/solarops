"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SunPhase } from "@/lib/solar/daytime";
import { useRefreshInterval } from "@/components/i18n/RefreshIntervalProvider";
import {
  nextCloudFactor,
  simulateStationOutput,
  irradianceFromPoa,
} from "@/lib/solar/fleet-sim";
import { moroccoLocalHour } from "@/lib/solar/morocco-time";
import type { Station, StationSolarConfig, StationStatus } from "@/types";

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

function toLiveReading(
  m: ReturnType<typeof simulateStationOutput>,
  cloudFactor: number,
): StationLiveReading {
  return {
    powerKw: m.current_output_kw,
    irradiance: m.irradiance,
    ghi: m.ghi,
    dni: m.dni,
    dhi: m.dhi,
    efficiency: m.efficiency,
    status: m.status,
    cloudFactor,
    cloudCoverPct: m.cloudCoverPct,
    elevationDeg: m.elevationDeg,
    phase: m.phase,
    isDaytime: m.isDaytime,
  };
}

export function useStationSolarSimulation(
  station: Station,
  solarConfig?: StationSolarConfig | null,
) {
  const { intervalMs } = useRefreshInterval();
  const baseStatus = useRef(station.status);
  const cloudRef = useRef<number | undefined>(undefined);

  const [live, setLive] = useState<StationLiveReading>(() => {
    const cloud = nextCloudFactor(station.id, undefined, moroccoLocalHour());
    cloudRef.current = cloud;
    const m = simulateStationOutput(station, station.status, new Date(), cloud, {
      performanceRatio: solarConfig?.performance_ratio,
      healthFactor: solarConfig?.health_factor,
    });
    return toLiveReading(m, cloud);
  });

  useEffect(() => {
    baseStatus.current = station.status;
  }, [station.status]);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const hour = moroccoLocalHour(now);
      const cloud = nextCloudFactor(station.id, cloudRef.current, hour);
      cloudRef.current = cloud;
      const m = simulateStationOutput(
        station,
        baseStatus.current,
        now,
        cloud,
        {
          performanceRatio: solarConfig?.performance_ratio,
          healthFactor: solarConfig?.health_factor,
        },
      );
      setLive(toLiveReading(m, cloud));
    };

    tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [station, solarConfig?.performance_ratio, solarConfig?.health_factor, intervalMs]);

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
        return {
          ...prev,
          powerKw: update.power_output_kw,
          efficiency: update.efficiency,
          status: update.status,
          irradiance: poa,
          ghi,
          dni,
          dhi,
          isDaytime: poa > 20,
        };
      });
    },
    [],
  );

  return { live, applyTelemetry };
}
