import { format } from "date-fns";
import { enUS } from "date-fns/locale";

export function formatLocalizedDate(
  iso: string | null | undefined,
): string {
  if (!iso) return "—";
  return format(new Date(iso), "PP", { locale: enUS });
}
