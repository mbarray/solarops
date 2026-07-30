import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatKw(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)} MW`;
  return `${value.toFixed(1)} kW`;
}

/** Always display as MW — matches chart axis when values are stored in kW */
export function formatMw(valueKw: number): string {
  const mw = valueKw / 1000;
  if (mw >= 10) return `${mw.toFixed(0)} MW`;
  if (mw >= 1) return `${mw.toFixed(1)} MW`;
  return `${mw.toFixed(2)} MW`;
}

export function formatChartAxisMw(valueKw: number): string {
  const mw = valueKw / 1000;
  if (mw >= 1) return `${mw.toFixed(1)}`;
  return mw.toFixed(2);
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
    case "in_progress":
    case "acknowledged":
      return "amber";
    case "offline":
    case "critical":
    case "open":
      return "red";
    case "high":
      return "amber";
    case "medium":
      return "amber";
    case "low":
      return "green";
    case "maintenance":
    case "pending":
      return "blue";
    default:
      return "slate";
  }
}
