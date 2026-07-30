import type { Locale, VisualizationMessages } from "../types";
import { en } from "./en";
import { fr } from "./fr";

const CATALOG: Record<Locale, VisualizationMessages> = { en, fr };

export function getMessages(locale: Locale = "fr"): VisualizationMessages {
  return CATALOG[locale] ?? fr;
}

export const LOCALES: Locale[] = ["fr", "en"];

export const DEFAULT_LOCALE: Locale = "fr";
