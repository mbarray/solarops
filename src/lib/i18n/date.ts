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
