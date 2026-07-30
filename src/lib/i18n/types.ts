import type { SunPhase } from "@/lib/solar/daytime";

export type Locale = "en" | "fr";

export interface LocaleMeta {
  code: Locale;
  label: string;
  dir: "ltr" | "rtl";
}

export type NavPermissionKey =
  | "dashboard"
  | "stations"
  | "map"
  | "alerts"
  | "maintenance"
  | "tasks"
  | "telemetry"
  | "users";

export type StationStatus = "online" | "offline" | "degraded" | "maintenance";

export interface VisualizationMessages {
  common: {
    language: string;
    refresh: string;
    refreshAria: string;
    refreshSeconds: string;
    english: string;
    french: string;
  };
  nav: {
    dashboard: string;
    stations: string;
    fleetMap: string;
    alerts: string;
    maintenance: string;
    technicianTasks: string;
    liveTelemetry: string;
    users: string;
    platformTagline: string;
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
  maintenanceAi: {
    title: string;
    subtitle: string;
    refresh: string;
    scanning: string;
    fleetInsight: string;
    riskScore: string;
    schedule: string;
    noActions: string;
    loadError: string;
    lastRun: string;
    backgroundNote: string;
    methodologyTitle: string;
    methodologyBody: string;
    dataSources: string;
    forceScan: string;
    bulkSchedule: string;
    viewFull: string;
    stationAi: string;
  };
  pages: {
    maintenanceDescription: string;
  };
}
