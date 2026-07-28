export const REFRESH_INTERVAL_MIN = 5;
export const REFRESH_INTERVAL_MAX = 300;
export const REFRESH_INTERVAL_STEP = 5;
export const REFRESH_INTERVAL_STORAGE_KEY = "solarops-refresh-sec";
export const DEFAULT_REFRESH_SEC = 5;

export const REFRESH_INTERVAL_OPTIONS = Array.from(
  { length: (REFRESH_INTERVAL_MAX - REFRESH_INTERVAL_MIN) / REFRESH_INTERVAL_STEP + 1 },
  (_, i) => REFRESH_INTERVAL_MIN + i * REFRESH_INTERVAL_STEP,
);

export function isRefreshIntervalSeconds(value: number): boolean {
  return REFRESH_INTERVAL_OPTIONS.includes(value);
}

export function refreshIntervalMs(seconds: number): number {
  return seconds * 1000;
}

export function readStoredRefreshSeconds(): number {
  if (typeof window === "undefined") return DEFAULT_REFRESH_SEC;
  const stored = Number(localStorage.getItem(REFRESH_INTERVAL_STORAGE_KEY));
  return isRefreshIntervalSeconds(stored) ? stored : DEFAULT_REFRESH_SEC;
}
