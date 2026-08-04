import type { LocaleMeta } from "./types";

/** Keep aligned with `@/lib/i18n/messages` — product default is French. */
export const DEFAULT_LOCALE = "fr" as const;

export const EN_LOCALE: LocaleMeta = {
  code: "en",
  label: "English",
  dir: "ltr",
};

export function localeMeta(): LocaleMeta {
  return EN_LOCALE;
}
