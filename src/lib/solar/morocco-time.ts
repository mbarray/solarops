/** Morocco (Africa/Casablanca) — UTC+1 year-round */
export const MOROCCO_UTC_OFFSET_H = 1;

/** Build a Date for a given local hour in Morocco on the reference day */
export function dateAtMoroccoHour(hour: number, ref = new Date()): Date {
  const y = ref.getFullYear();
  const m = ref.getMonth();
  const d = ref.getDate();
  return new Date(Date.UTC(y, m, d, hour - MOROCCO_UTC_OFFSET_H, 0, 0, 0));
}

/** Current fractional hour in Morocco local time */
export function moroccoLocalHour(now = new Date()): number {
  return (
    now.getUTCHours() +
    MOROCCO_UTC_OFFSET_H +
    now.getUTCMinutes() / 60 +
    now.getUTCSeconds() / 3600
  );
}

/** Extract Morocco local hour (0–23) from an ISO timestamp */
export function moroccoHourFromIso(iso: string): number {
  const d = new Date(iso);
  return (d.getUTCHours() + MOROCCO_UTC_OFFSET_H + 24) % 24;
}
