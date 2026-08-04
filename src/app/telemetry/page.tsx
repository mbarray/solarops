import { AppShell } from "@/components/layout/AppShell";
import { TelemetryFeed } from "@/components/telemetry/TelemetryFeed";
import { requirePermission } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function TelemetryPage() {
  await requirePermission("telemetry");

  return (
    <AppShell
      activePath="/telemetry"
      titleKey="pages.telemetryTitle"
      descriptionKey="pages.telemetryDescription"
    >
      <TelemetryFeed />
    </AppShell>
  );
}
