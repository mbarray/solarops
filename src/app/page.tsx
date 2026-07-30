import { AppShell } from "@/components/layout/AppShell";
import { StatCard } from "@/components/ui/StatCard";
import { LiveDashboardStats } from "@/components/telemetry/LiveDashboardStats";
import { SeverityBadge } from "@/components/ui/StatusBadge";
import {
  getAllStations,
  getAllAlerts,
  getDashboardStats,
  getAllTickets,
} from "@/lib/db/queries";
import { formatPercent } from "@/lib/utils";
import { Bell, Wrench, Activity, AlertTriangle } from "lucide-react";
import Link from "next/link";
import { PreventiveMaintenanceWidget } from "@/components/maintenance/PreventiveMaintenanceWidget";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  const stats = getDashboardStats();
  const stations = getAllStations();
  const openAlerts = getAllAlerts("open").slice(0, 4);
  const activeTickets = getAllTickets().filter(
    (t) => !["completed", "cancelled"].includes(t.status),
  ).slice(0, 3);

  return (
    <AppShell
      activePath="/"
      title="Operations Dashboard"
      description="Real-time overview of your solar fleet"
    >
      <LiveDashboardStats initialStats={stats} initialStations={stations} />

      <div className="mt-8">
        <PreventiveMaintenanceWidget />
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Open Alerts"
          value={String(stats.openAlerts)}
          subtext={`${stats.criticalAlerts} critical`}
          icon={Bell}
          accent={stats.criticalAlerts > 0 ? "red" : "amber"}
        />
        <StatCard
          label="Avg Efficiency"
          value={formatPercent(stats.avgEfficiency)}
          subtext={`${stats.openTickets} open tickets · ${stats.pendingTasks} pending tasks`}
          icon={Activity}
          accent="blue"
        />
      </div>

      <section className="mt-8 max-w-md">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-medium text-white">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              Active Alerts
            </h2>
            <Link
              href="/alerts"
              className="text-sm text-amber-400 hover:text-amber-300"
            >
              View all
            </Link>
          </div>
          <div className="space-y-3">
            {openAlerts.length === 0 ? (
              <p className="text-sm text-slate-500">No open alerts</p>
            ) : (
              openAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-lg border border-slate-800 bg-slate-900/50 p-3"
                >
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={alert.severity} />
                  </div>
                  <p className="mt-2 text-sm font-medium text-white">
                    {alert.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {alert.station_name}
                  </p>
                </div>
              ))
            )}
          </div>
      </section>

      <section className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-medium text-white">
            <Wrench className="h-4 w-4 text-amber-400" />
            Active Maintenance
          </h2>
          <Link
            href="/maintenance"
            className="text-sm text-amber-400 hover:text-amber-300"
          >
            View all
          </Link>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          {activeTickets.map((ticket) => (
            <div
              key={ticket.id}
              className="rounded-xl border border-slate-800 bg-slate-900/50 p-4"
            >
              <p className="text-xs text-slate-500">{ticket.station_name}</p>
              <p className="mt-1 font-medium text-white">{ticket.title}</p>
              <p className="mt-2 text-xs capitalize text-amber-400">
                {ticket.status.replace(/_/g, " ")} · {ticket.priority}
              </p>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
