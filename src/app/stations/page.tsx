import { AppShell } from "@/components/layout/AppShell";
import { LiveStationsGrid } from "@/components/stations/LiveStationsGrid";
import { getAllStations } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export default function StationsPage() {
  const stations = getAllStations();

  return (
    <AppShell
      activePath="/stations"
      title="Solar Stations"
      description={`${stations.length} stations in your fleet`}
    >
      <LiveStationsGrid initialStations={stations} />
    </AppShell>
  );
}
