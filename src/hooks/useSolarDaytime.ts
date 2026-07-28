"use client";

import { useEffect, useState } from "react";
import {
  getSolarConditionsAt,
  type SunInfo,
} from "@/lib/solar/daytime";

export function useSolarDaytime(
  lat: number,
  lng: number,
  cloudFactor = 1,
  intervalMs = 60_000,
): SunInfo {
  const [sun, setSun] = useState(() =>
    getSolarConditionsAt(lat, lng, new Date(), cloudFactor),
  );

  useEffect(() => {
    function tick() {
      setSun(getSolarConditionsAt(lat, lng, new Date(), cloudFactor));
    }
    tick();
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [lat, lng, cloudFactor, intervalMs]);

  return sun;
}
