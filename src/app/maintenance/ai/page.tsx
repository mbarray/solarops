import { AppShell } from "@/components/layout/AppShell";
import { PreventiveMaintenanceAI } from "@/components/maintenance/PreventiveMaintenanceAI";
import { requirePermission } from "@/lib/auth/session";
import { canManageTickets } from "@/lib/auth/permissions";
import { getServerLocale } from "@/lib/i18n/server";
import { getMessages } from "@/lib/i18n/messages";
import { getPreventiveReport } from "@/lib/ai/run-preventive-scan";

export const dynamic = "force-dynamic";

export default async function MaintenanceAiPage() {
  const user = await requirePermission("maintenance");
  const locale = await getServerLocale();
  const messages = getMessages(locale);

  await getPreventiveReport({ locale }).catch(() => null);

  return (
    <AppShell
      activePath="/maintenance"
      title={messages.maintenanceAi.title}
      description={messages.maintenanceAi.subtitle}
    >
      <PreventiveMaintenanceAI canCreateTicket={canManageTickets(user.role)} />
    </AppShell>
  );
}
