import type { LocaleMeta } from "./types";

export const DEFAULT_LOCALE = "en" as const;

export const EN_LOCALE: LocaleMeta = {
  code: "en",
  label: "English",
  dir: "ltr",
};

export function localeMeta(): LocaleMeta {
  return EN_LOCALE;
}
