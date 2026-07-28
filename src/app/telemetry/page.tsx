import { AppShell } from "@/components/layout/AppShell";
import { TelemetryFeed } from "@/components/telemetry/TelemetryFeed";
import { requirePermission } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function TelemetryPage() {
  await requirePermission("telemetry");
  return (
    <AppShell
      activePath="/telemetry"
      title="Live Telemetry"
      description="MQTT ingestion and WebSocket stream from inverters"
    >
      <TelemetryFeed />
    </AppShell>
  );
}
