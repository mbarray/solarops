import { AppShell } from "@/components/layout/AppShell";
import { StationVisualization } from "@/components/stations/StationVisualization";
import {
  getStationById,
  getStationHourlyProfile,
  getStationSolarConfig,
  getLatestWeather,
} from "@/lib/db/queries";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function StationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const station = getStationById(Number(id));
  if (!station) notFound();

  const hourlyProfile = getStationHourlyProfile(Number(id));
  const weather = getLatestWeather("souss-massa", 24);
  const solarConfig = getStationSolarConfig(Number(id));
  const latestWeather = weather[weather.length - 1];
  const cloudFactor =
    latestWeather && latestWeather.cloud_cover_pct != null
      ? 1 - latestWeather.cloud_cover_pct / 100
      : 1;

  const lat = station.latitude ?? 30.4278;
  const lng = station.longitude ?? -9.5981;

  return (
    <AppShell
      activePath="/stations"
      title={station.name}
      description={station.location}
    >
      <StationVisualization
        station={station}
        hourlyProfile={hourlyProfile}
        solarConfig={solarConfig}
        weather={weather}
        weatherSource={latestWeather?.source}
        cloudFactor={cloudFactor}
        lat={lat}
        lng={lng}
      />
    </AppShell>
  );
}
