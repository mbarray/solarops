import { AppShell } from "@/components/layout/AppShell";
import { PreventiveMaintenanceAI } from "@/components/maintenance/PreventiveMaintenanceAI";
import { TicketCard } from "@/components/maintenance/TicketCard";
import { getAllTickets } from "@/lib/db/queries";
import { requirePermission } from "@/lib/auth/session";
import { canManageTickets } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";

export default async function MaintenancePage() {
  const user = await requirePermission("maintenance");
  const tickets = getAllTickets();
  const active = tickets.filter(
    (t) => !["completed", "cancelled"].includes(t.status),
  ).length;

  return (
    <AppShell
      activePath="/maintenance"
      title="Maintenance"
      description={`${active} active tickets · preventive & corrective work orders`}
    >
      <div className="space-y-6">
        <PreventiveMaintenanceAI canCreateTicket={canManageTickets(user.role)} />
        <div className="space-y-4">
        {tickets.map((ticket) => (
          <TicketCard
            key={ticket.id}
            ticket={ticket}
            canManage={canManageTickets(user.role)}
          />
        ))}
        </div>
      </div>
    </AppShell>
  );
}
