import { AppShell } from "@/components/layout/AppShell";
import { PreventiveMaintenanceAI } from "@/components/maintenance/PreventiveMaintenanceAI";
import { TicketCard } from "@/components/maintenance/TicketCard";
import { getAllTickets } from "@/lib/db/queries";
import { requirePermission } from "@/lib/auth/session";
import { canManageTickets } from "@/lib/auth/permissions";
import { getServerLocale } from "@/lib/i18n/server";
import { getMessages } from "@/lib/i18n/messages";
import { interpolate } from "@/lib/i18n/format";

export const dynamic = "force-dynamic";

export default async function MaintenancePage() {
  const user = await requirePermission("maintenance");
  const tickets = getAllTickets();
  const active = tickets.filter(
    (t) => !["completed", "cancelled"].includes(t.status),
  ).length;

  const locale = await getServerLocale();
  const messages = getMessages(locale);

  return (
    <AppShell
      activePath="/maintenance"
      title={messages.nav.maintenance}
      description={interpolate(messages.pages.maintenanceDescription, {
        active,
      })}
    >
      <div className="space-y-6">
        <PreventiveMaintenanceAI canCreateTicket={canManageTickets(user.role)} compact />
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
