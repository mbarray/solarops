import { AppShell } from "@/components/layout/AppShell";
import { AlertsBoard } from "@/components/alerts/AlertsBoard";
import { AssignmentProcessGuide } from "@/components/ops/AssignmentProcessGuide";
import { getAllAlerts, getAllTasks, getAllTickets } from "@/lib/db/queries";
import { getAllUsers } from "@/lib/auth/users";
import { requirePermission } from "@/lib/auth/session";
import { canManageAlerts } from "@/lib/auth/permissions";
import { getServerLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const user = await requirePermission("alerts");
  const locale = await getServerLocale();
  const [alerts, tickets, tasks] = await Promise.all([
    getAllAlerts(undefined, locale),
    getAllTickets(undefined, locale),
    getAllTasks(undefined, locale),
  ]);
  const technicians = getAllUsers()
    .filter((u) => u.role === "technician")
    .map((u) => ({ name: u.name }));
  const openCount = alerts.filter((a) => a.status === "open").length;
  const criticalCount = alerts.filter(
    (a) => a.status === "open" && a.severity === "critical",
  ).length;

  return (
    <AppShell
      activePath="/alerts"
      titleKey="pages.alertsTitle"
      descriptionKey="pages.alertsDescription"
      descriptionVars={{ open: openCount, critical: criticalCount }}
    >
      <div className="space-y-4">
        <AssignmentProcessGuide variant="alerts" />
        <AlertsBoard
          alerts={alerts}
          tickets={tickets}
          tasks={tasks}
          technicians={technicians}
          canManage={canManageAlerts(user.role)}
        />
      </div>
    </AppShell>
  );
}
