import { AppShell } from "@/components/layout/AppShell";
import { AlertRow } from "@/components/alerts/AlertRow";
import { getAllAlerts } from "@/lib/db/queries";
import { requirePermission } from "@/lib/auth/session";
import { canManageAlerts } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const user = await requirePermission("alerts");
  const alerts = getAllAlerts();
  const openCount = alerts.filter((a) => a.status === "open").length;
  const criticalCount = alerts.filter(
    (a) => a.status === "open" && a.severity === "critical",
  ).length;

  return (
    <AppShell
      activePath="/alerts"
      title="Alerts"
      description={`${openCount} open · ${criticalCount} critical`}
    >
      <div className="space-y-3">
        {alerts.map((alert) => (
          <AlertRow
            key={alert.id}
            alert={alert}
            canManage={canManageAlerts(user.role)}
          />
        ))}
      </div>
    </AppShell>
  );
}
