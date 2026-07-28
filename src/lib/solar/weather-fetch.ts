import { AGADIR_CENTER } from "@/lib/geo/agadir";
import { clearSkyGhi } from "./model";

export interface HourlyWeather {
  timestamp: string;
  ghi: number;
  dni: number;
  dhi: number;
  ambientTempC: number;
  humidityPct: number;
  windSpeedMs: number;
  cloudCoverPct: number;
}

export interface WeatherFetchResult {
  observations: HourlyWeather[];
  source: "open-meteo" | "clear-sky-model";
  latitude: number;
  longitude: number;
  region: string;
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Fetch hourly solar + weather from Open-Meteo (free, no API key) */
export async function fetchRegionalWeather(
  days = 7,
  lat = AGADIR_CENTER.lat,
  lng = AGADIR_CENTER.lng,
): Promise<WeatherFetchResult> {
  const end = new Date();
  const start = new Date(end.getTime() - (days - 1) * 86400000);

  const url = new URL("https://archive-api.open-meteo.com/v1/archive");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lng));
  url.searchParams.set("start_date", formatDate(start));
  url.searchParams.set("end_date", formatDate(end));
  url.searchParams.set(
    "hourly",
    [
      "shortwave_radiation",
      "direct_radiation",
      "diffuse_radiation",
      "temperature_2m",
      "relative_humidity_2m",
      "wind_speed_10m",
      "cloud_cover",
    ].join(","),
  );
  url.searchParams.set("timezone", "Africa/Casablanca");

  try {
    const res = await fetch(url.toString(), { next: { revalidate: 0 } });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);

    const data = (await res.json()) as {
      hourly: {
        time: string[];
        shortwave_radiation: number[];
        direct_radiation: number[];
        diffuse_radiation: number[];
        temperature_2m: number[];
        relative_humidity_2m: number[];
        wind_speed_10m: number[];
        cloud_cover: number[];
      };
    };

    const h = data.hourly;
    const observations: HourlyWeather[] = h.time.map((time, i) => ({
      timestamp: new Date(time).toISOString(),
      ghi: h.shortwave_radiation[i] ?? 0,
      dni: h.direct_radiation[i] ?? 0,
      dhi: h.diffuse_radiation[i] ?? 0,
      ambientTempC: h.temperature_2m[i] ?? 20,
      humidityPct: h.relative_humidity_2m[i] ?? 50,
      windSpeedMs: h.wind_speed_10m[i] ?? 0,
      cloudCoverPct: h.cloud_cover[i] ?? 0,
    }));

    return {
      observations,
      source: "open-meteo",
      latitude: lat,
      longitude: lng,
      region: "souss-massa",
    };
  } catch (err) {
    console.warn("[weather] Open-Meteo fetch failed, using clear-sky model:", err);
    return generateClearSkyWeather(days, lat, lng);
  }
}

/** Physics-based fallback when offline or API unavailable */
export function generateClearSkyWeather(
  days: number,
  lat: number,
  lng: number,
): WeatherFetchResult {
  const observations: HourlyWeather[] = [];
  const end = new Date();
  end.setMinutes(0, 0, 0);

  for (let d = days - 1; d >= 0; d--) {
    for (let hour = 0; hour < 24; hour++) {
      const ts = new Date(end);
      ts.setDate(ts.getDate() - d);
      ts.setHours(hour, 0, 0, 0);

      const ghi = clearSkyGhi(lat, lng, ts);
      const cloud = 10 + Math.random() * 25;
      const cloudFactor = 1 - cloud / 200;
      const adjustedGhi = ghi * cloudFactor;
      const dni = adjustedGhi * 0.72;
      const dhi = adjustedGhi - dni;

      const month = ts.getMonth();
      const ambient =
        month >= 5 && month <= 8
          ? 24 + Math.random() * 8
          : 16 + Math.random() * 10;

      observations.push({
        timestamp: ts.toISOString(),
        ghi: Math.round(adjustedGhi),
        dni: Math.round(Math.max(0, dni)),
        dhi: Math.round(Math.max(0, dhi)),
        ambientTempC: Math.round(ambient * 10) / 10,
        humidityPct: Math.round(40 + Math.random() * 35),
        windSpeedMs: Math.round((2 + Math.random() * 6) * 10) / 10,
        cloudCoverPct: Math.round(cloud),
      });
    }
  }

  return {
    observations,
    source: "clear-sky-model",
    latitude: lat,
    longitude: lng,
    region: "souss-massa",
  };
}
