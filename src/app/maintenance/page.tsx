import { AppShell } from "@/components/layout/AppShell";
import { MaintenanceBoard } from "@/components/maintenance/MaintenanceBoard";
import { AssignmentProcessGuide } from "@/components/ops/AssignmentProcessGuide";
import { getActiveTickets, getAllTasks } from "@/lib/db/queries";
import { listTechnicianOptions } from "@/lib/db/directory-db";
import { requirePermission } from "@/lib/auth/session";
import { canManageTickets } from "@/lib/auth/permissions";
import { getServerLocale } from "@/lib/i18n/server";
import { connection } from "next/server";

export const dynamic = "force-dynamic";

export default async function MaintenancePage() {
  await connection();
  const user = await requirePermission("maintenance");
  const locale = await getServerLocale();
  const [tickets, tasks, technicians] = await Promise.all([
    getActiveTickets(locale),
    getAllTasks(undefined, locale),
    listTechnicianOptions(),
  ]);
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
