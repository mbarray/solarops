import type { Locale, VisualizationMessages } from "../types";
import { en } from "./en";

export function getMessages(_locale: Locale = "en"): VisualizationMessages {
  return en;
}
