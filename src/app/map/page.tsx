import { AppShell } from "@/components/layout/AppShell";
import { MapView } from "@/components/map/MapView";
import { MapStatusLegend } from "@/components/map/MapStatusLegend";
import { getAllStations } from "@/lib/db/queries";
import { requirePermission } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function MapPage() {
  await requirePermission("map");
  const stations = getAllStations();
  const mapped = stations.filter((s) => s.latitude && s.longitude).length;

  return (
    <AppShell
      activePath="/map"
      titleKey="pages.mapTitle"
      descriptionKey="pages.mapDescription"
      descriptionVars={{ count: mapped }}
    >
      <MapStatusLegend />
      <MapView stations={stations} />
    </AppShell>
  );
}
