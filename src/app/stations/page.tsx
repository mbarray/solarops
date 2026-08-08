import { AppShell } from "@/components/layout/AppShell";
import { LiveStationsGrid } from "@/components/stations/LiveStationsGrid";
import { getAllStations } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export default async function StationsPage() {
  const stations = getAllStations();

  return (
    <AppShell
      activePath="/stations"
      titleKey="pages.stationsTitle"
      descriptionKey="pages.stationsDescription"
      descriptionVars={{ count: stations.length }}
    >
      <LiveStationsGrid initialStations={stations} />
    </AppShell>
  );
}
