import type { SunPhase } from "@/lib/solar/daytime";

export type Locale = "en";

export interface LocaleMeta {
  code: Locale;
  label: string;
  dir: "ltr" | "rtl";
}

export type StationStatus = "online" | "offline" | "degraded" | "maintenance";

export interface VisualizationMessages {
  common: {
    language: string;
    refresh: string;
    refreshAria: string;
    refreshSeconds: string;
  };
  station: {
    backToStations: string;
    details: string;
    location: string;
    commissioned: string;
    lastMaintenance: string;
    coordinates: string;
  };
  status: Record<StationStatus, string>;
  chart: {
    title: string;
    subtitle: string;
    solarWindow: string;
    timeAxis: string;
    legendPv: string;
    legendNight: string;
    legendNow: string;
    legendMedian: string;
    ariaLabel: string;
  };
  metrics: {
    live: string;
    connecting: string;
    disconnected: string;
    nightNote: string;
    currentOutput: string;
    capacity: string;
    efficiency: string;
    ghiNow: string;
    sunPhaseElevation: string;
  };
  weather: {
    title: string;
    sunElevationNote: string;
    noData: string;
    noDataHint: string;
    ghiNow: string;
    dniDhi: string;
    ambient: string;
    humidity: string;
    wind: string;
    cloudCover: string;
    plantConfig: string;
    tiltAzimuth: string;
    pr: string;
    tracking: string;
    moduleEff: string;
    archive: string;
    trackingSingleAxis: string;
    trackingDualAxis: string;
    trackingFixed: string;
  };
  sunPhase: Record<SunPhase, string>;
}
