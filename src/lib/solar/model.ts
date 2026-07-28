import type { StationStatus } from "@/types";
import type { StationSolarConfig } from "@/types";

const DEG = Math.PI / 180;

/** Solar declination (degrees) — Cooper (1969) */
function solarDeclination(dayOfYear: number): number {
  return 23.45 * Math.sin(DEG * ((360 / 365) * (dayOfYear - 81)));
}

function dayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86400000);
}

/** Local solar time hour angle (degrees) — uses UTC instant of the Date */
function hourAngle(date: Date, longitude: number): number {
  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600;
  const solarTime = utcHours + longitude / 15;
  return (solarTime - 12) * 15;
}

export function solarElevationDeg(
  lat: number,
  lng: number,
  date: Date,
): number {
  return Math.max(0, 90 - solarZenithDeg(lat, lng, date));
}

export function solarZenithDeg(
  lat: number,
  lng: number,
  date: Date,
): number {
  const dec = solarDeclination(dayOfYear(date)) * DEG;
  const ha = hourAngle(date, lng) * DEG;
  const latRad = lat * DEG;
  const cosZen =
    Math.sin(latRad) * Math.sin(dec) +
    Math.cos(latRad) * Math.cos(dec) * Math.cos(ha);
  return Math.acos(Math.max(-1, Math.min(1, cosZen))) / DEG;
}

export function solarAzimuthDeg(
  lat: number,
  lng: number,
  date: Date,
): number {
  const zenith = solarZenithDeg(lat, lng, date) * DEG;
  const dec = solarDeclination(dayOfYear(date)) * DEG;
  const ha = hourAngle(date, lng) * DEG;
  const latRad = lat * DEG;

  const sinAz =
    -Math.sin(ha) * Math.cos(dec) /
    Math.max(0.001, Math.sin(zenith));
  const cosAz =
    (Math.sin(dec) * Math.cos(latRad) -
      Math.cos(dec) * Math.sin(latRad) * Math.cos(ha)) /
    Math.max(0.001, Math.sin(zenith));

  let az = Math.atan2(sinAz, cosAz) / DEG;
  if (az < 0) az += 360;
  return az;
}

/** Plane-of-array irradiance (W/m²) from GHI/DNI/DHI components */
export function poaIrradiance(
  ghi: number,
  dni: number,
  dhi: number,
  config: Pick<StationSolarConfig, "tilt_deg" | "azimuth_deg">,
  lat: number,
  lng: number,
  date: Date,
): number {
  if (ghi <= 0) return 0;

  const zenith = solarZenithDeg(lat, lng, date);
  if (zenith >= 90) return 0;

  const zenithRad = zenith * DEG;
  const tiltRad = config.tilt_deg * DEG;
  const surfaceAzRad = config.azimuth_deg * DEG;
  const sunAzRad = solarAzimuthDeg(lat, lng, date) * DEG;

  const cosIncidence =
    Math.cos(zenithRad) * Math.cos(tiltRad) +
    Math.sin(zenithRad) * Math.sin(tiltRad) * Math.cos(sunAzRad - surfaceAzRad);

  const beam = dni * Math.max(0, cosIncidence);
  const diffuse = dhi * ((1 + Math.cos(tiltRad)) / 2);
  const albedo = 0.22; // dry soil typical for Souss-Massa
  const ground = ghi * albedo * ((1 - Math.cos(tiltRad)) / 2);

  return Math.max(0, beam + diffuse + ground);
}

/** Module temperature estimate (°C) — Sandia NOCT-style */
export function moduleTemperatureC(
  ambientTempC: number,
  poa: number,
): number {
  return ambientTempC + (poa / 800) * 25;
}

export interface GeneratedOutput {
  powerKw: number;
  expectedKw: number;
  poaIrradiance: number;
  moduleTempC: number;
  performanceRatio: number;
}

/** Derive AC power from irradiance and plant parameters */
export function calculateStationOutput(params: {
  capacityKw: number;
  ghi: number;
  dni: number;
  dhi: number;
  ambientTempC: number;
  config: StationSolarConfig;
  lat: number;
  lng: number;
  timestamp: Date;
  operationalStatus: StationStatus;
  healthFactor?: number;
}): GeneratedOutput {
  const {
    capacityKw,
    ghi,
    dni,
    dhi,
    ambientTempC,
    config,
    lat,
    lng,
    timestamp,
    operationalStatus,
    healthFactor = 1,
  } = params;

  const trackingBoost =
    config.tracking_type === "single_axis" ? 1.12 : 1;

  const poa =
    poaIrradiance(ghi, dni, dhi, config, lat, lng, timestamp) *
    trackingBoost;

  const moduleTemp = moduleTemperatureC(ambientTempC, poa);

  // Temperature derating: −0.4 %/°C above 25 °C STC
  const tempFactor = 1 - 0.004 * Math.max(0, moduleTemp - 25);

  const soilingFactor = 1 - config.soiling_loss_pct / 100;
  const inverterFactor = 1 - config.inverter_loss_pct / 100;
  const ageFactor = 1 - config.degradation_pct / 100;

  const expectedKw =
    (poa / 1000) *
    capacityKw *
    config.performance_ratio *
    tempFactor *
    soilingFactor *
    inverterFactor *
    ageFactor;

  if (operationalStatus === "offline" || operationalStatus === "maintenance") {
    return {
      powerKw: 0,
      expectedKw: Math.round(expectedKw * 10) / 10,
      poaIrradiance: Math.round(poa * 10) / 10,
      moduleTempC: Math.round(moduleTemp * 10) / 10,
      performanceRatio: 0,
    };
  }

  let powerKw = expectedKw;

  if (operationalStatus === "degraded") {
    powerKw *= healthFactor;
  }

  // Small inverter measurement noise (±1.5 %)
  const noise = 1 + (Math.random() - 0.5) * 0.03;
  powerKw = Math.max(0, powerKw * noise);

  const performanceRatio =
    capacityKw > 0 && poa > 50
      ? Math.min(100, (powerKw / capacityKw) * 100)
      : 0;

  return {
    powerKw: Math.round(powerKw * 10) / 10,
    expectedKw: Math.round(expectedKw * 10) / 10,
    poaIrradiance: Math.round(poa * 10) / 10,
    moduleTempC: Math.round(moduleTemp * 10) / 10,
    performanceRatio: Math.round(performanceRatio * 10) / 10,
  };
}

/** Clear-sky GHI fallback when API is unavailable (Agadir-like climate) */
export function clearSkyGhi(lat: number, lng: number, date: Date): number {
  const zenith = solarZenithDeg(lat, lng, date);
  if (zenith >= 90) return 0;
  const elevation = 90 - zenith;
  // Haurwitz model scaled for high-insolation Agadir basin
  const ghi = 1090 * Math.sin(elevation * DEG) * Math.exp(-0.057 / Math.sin(Math.max(0.05, elevation * DEG)));
  return Math.max(0, ghi);
}

export function healthFactorForStatus(
  status: StationStatus,
  seededEfficiency: number,
): number {
  if (status === "degraded") {
    return Math.min(0.95, Math.max(0.55, seededEfficiency / 100));
  }
  return 1;
}
