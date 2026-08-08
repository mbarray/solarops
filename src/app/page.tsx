import { AppShell } from "@/components/layout/AppShell";
import { LiveDashboardStats } from "@/components/telemetry/LiveDashboardStats";
import { DashboardOpsPanels } from "@/components/dashboard/DashboardOpsPanels";
import {
  getAllStations,
  getAllAlerts,
  getDashboardStats,
  getAllTickets,
} from "@/lib/db/queries";
import { getServerLocale } from "@/lib/i18n/server";
import { PreventiveMaintenanceWidget } from "@/components/maintenance/PreventiveMaintenanceWidget";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const locale = await getServerLocale();

  const stats = await getDashboardStats();
  const stations = getAllStations();
  const openAlerts = (await getAllAlerts("open", locale)).slice(0, 4);
  const activeTickets = (await getAllTickets(undefined, locale))
    .filter((t) => !["completed", "cancelled"].includes(t.status))
    .slice(0, 3);

  return (
    <AppShell
      activePath="/"
      titleKey="pages.dashboardTitle"
      descriptionKey="pages.dashboardDescription"
    >
      <LiveDashboardStats initialStats={stats} initialStations={stations} />

      <div className="mt-8">
        <PreventiveMaintenanceWidget />
      </div>

      <DashboardOpsPanels
        stats={stats}
        openAlerts={openAlerts}
        activeTickets={activeTickets}
      />
    </AppShell>
  );
}
