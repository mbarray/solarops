import { NextResponse } from "next/server";
import {
  getLatestWeather,
  getStationSolarConfig,
} from "@/lib/db/queries";
import { requirePermission } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await requirePermission("stations");

  const { searchParams } = new URL(request.url);
  const stationId = searchParams.get("station_id");
  const region = searchParams.get("region") ?? "souss-massa";
  const limit = Number(searchParams.get("limit") ?? 24);

  const weather = getLatestWeather(region, limit).reverse();
  const config = stationId
    ? getStationSolarConfig(Number(stationId))
    : undefined;

  return NextResponse.json({
    region,
    observations: weather,
    solar_config: config ?? null,
    source: weather[0]?.source ?? null,
  });
}
