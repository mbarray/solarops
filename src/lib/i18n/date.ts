import { format } from "date-fns";
import { enUS, fr } from "date-fns/locale";
import type { Locale } from "./types";

const DATE_LOCALE = { en: enUS, fr } as const;

export function formatLocalizedDate(
  iso: string | null | undefined,
  locale: Locale = "fr",
): string {
  if (!iso) return "—";
  return format(new Date(iso), "PP", { locale: DATE_LOCALE[locale] });
}

/** Always includes clock time (e.g. assignment / schedule). */
export function formatLocalizedDateTime(
  iso: string | null | undefined,
  locale: Locale = "fr",
): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return format(date, "d MMM yyyy HH:mm", { locale: DATE_LOCALE[locale] });
}

/**
 * Normalize form / API schedule values to a full ISO datetime.
 * Date-only inputs (YYYY-MM-DD) default to 09:00 local.
 */
export function toScheduleIso(value: string | null | undefined): string {
  if (!value?.trim()) return new Date().toISOString();
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}T09:00:00`).toISOString();
  }
  // datetime-local: "YYYY-MM-DDTHH:mm" — parse as local wall time
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) {
    const date = new Date(trimmed);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}
