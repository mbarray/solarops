import { AppShell } from "@/components/layout/AppShell";
import { MaintenanceBoard } from "@/components/maintenance/MaintenanceBoard";
import { AssignmentProcessGuide } from "@/components/ops/AssignmentProcessGuide";
import { getActiveTickets, getAllTasks } from "@/lib/db/queries";
import { getAllUsers } from "@/lib/auth/users";
import { requirePermission } from "@/lib/auth/session";
import { canManageTickets } from "@/lib/auth/permissions";
import { getServerLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function MaintenancePage() {
  const user = await requirePermission("maintenance");
  const locale = await getServerLocale();
  const tickets = await getActiveTickets(locale);
  const tasks = await getAllTasks(undefined, locale);
  const technicians = getAllUsers()
    .filter((u) => u.role === "technician")
    .map((u) => ({ name: u.name }));
  const active = tickets.length;

  return (
    <AppShell
      activePath="/maintenance"
      titleKey="nav.maintenance"
      descriptionKey="pages.maintenanceDescription"
      descriptionVars={{ active }}
    >
      <div className="space-y-6">
        <AssignmentProcessGuide variant="maintenance" />
        <MaintenanceBoard
          tickets={tickets}
          tasks={tasks}
          technicians={technicians}
          canManage={canManageTickets(user.role)}
        />
      </div>
    </AppShell>
  );
}
