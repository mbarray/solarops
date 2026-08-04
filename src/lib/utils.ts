import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/**
 * Display power stored in kW.
 * Prefer kW; use MW only when value is ≥ 1 MW (never "0.xxx MW").
 * Always uses ASCII decimal point so FR/EN views show identical numbers.
 */
export function formatKw(value: number): string {
  if (!Number.isFinite(value)) return "0 kW";
  const abs = Math.abs(value);
  if (abs >= 1000) {
    const mw = value / 1000;
    if (Math.abs(mw) >= 10) return `${mw.toFixed(1)} MW`;
    return `${mw.toFixed(2)} MW`;
  }
  if (abs >= 100) return `${Math.round(value)} kW`;
  if (Number.isInteger(value)) return `${value} kW`;
  return `${value.toFixed(1)} kW`;
}

/** @deprecated Prefer formatKw — same smart kW/MW rules. */
export function formatMw(valueKw: number): string {
  return formatKw(valueKw);
}

/** Chart axis tick label (no unit). Uses MW numbers only when ≥ 1 MW. */
export function formatChartAxisMw(valueKw: number): string {
  if (!Number.isFinite(valueKw)) return "0";
  const abs = Math.abs(valueKw);
  if (abs >= 1000) {
    const mw = valueKw / 1000;
    return Math.abs(mw) >= 10 ? mw.toFixed(0) : mw.toFixed(1);
  }
  if (abs >= 10) return String(Math.round(valueKw));
  return valueKw.toFixed(1);
}

/** Unit label for a power scale: "kW" unless the max is ≥ 1 MW. */
export function powerUnitForScale(maxKw: number): "kW" | "MW" {
  return Math.abs(maxKw) >= 1000 ? "MW" : "kW";
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function statusColor(
  status: string,
): "green" | "amber" | "red" | "blue" | "slate" {
  switch (status) {
    case "online":
    case "completed":
    case "resolved":
      return "green";
    case "degraded":
    case "warning":
    case "scheduled":
    case "acknowledged":
    case "medium":
    case "high":
      return "amber";
    case "in_progress":
    case "maintenance":
    case "pending":
      return "blue";
    case "offline":
    case "critical":
    case "open":
      return "red";
    case "low":
      return "green";
    default:
      return "slate";
  }
}
