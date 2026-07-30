import { cookies } from "next/headers";
import type { Locale } from "./types";
import { DEFAULT_LOCALE } from "./messages";

export async function getServerLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get("solarops-locale")?.value;
  return value === "en" || value === "fr" ? value : DEFAULT_LOCALE;
}
