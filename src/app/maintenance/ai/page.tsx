import { AppShell } from "@/components/layout/AppShell";
import { PreventiveMaintenanceAI } from "@/components/maintenance/PreventiveMaintenanceAI";
import { requirePermission } from "@/lib/auth/session";
import { canManageTickets } from "@/lib/auth/permissions";
import { listTechnicianOptions } from "@/lib/db/directory-db";
import { getActiveTickets } from "@/lib/db/queries";
import { getServerLocale } from "@/lib/i18n/server";
import { getPreventiveReport } from "@/lib/ai/run-preventive-scan";
import { connection } from "next/server";

export const dynamic = "force-dynamic";

export default async function MaintenanceAiPage() {
  await connection();
  const user = await requirePermission("maintenance");
  const locale = await getServerLocale();
  const [technicians, tickets] = await Promise.all([
    listTechnicianOptions(),
    getActiveTickets(locale),
  ]);

  await getPreventiveReport({ locale }).catch(() => null);

  return (
    <AppShell
      activePath="/maintenance"
      titleKey="maintenanceAi.title"
      descriptionKey="maintenanceAi.subtitle"
    >
      <PreventiveMaintenanceAI
        canCreateTicket={canManageTickets(user.role)}
        technicians={technicians}
        tickets={tickets}
      />
    </AppShell>
  );
}
