"use client";

import Link from "next/link";
import { Activity, AlertTriangle, Bell, Wrench } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { StatCard } from "@/components/ui/StatCard";
import { SeverityBadge } from "@/components/ui/StatusBadge";
import { interpolate } from "@/lib/i18n/format";
import { formatPercent } from "@/lib/utils";
import type { Alert, DashboardStats, MaintenanceTicket } from "@/types";

export function DashboardOpsPanels({
  stats,
  openAlerts,
  activeTickets,
}: {
  stats: DashboardStats;
  openAlerts: Alert[];
  activeTickets: MaintenanceTicket[];
}) {
  const { messages } = useLocale();
  const d = messages.dashboard;

  return (
    <>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <StatCard
          label={d.openAlerts}
          value={String(stats.openAlerts)}
          subtext={interpolate(d.criticalCount, {
            count: stats.criticalAlerts,
          })}
          icon={Bell}
          accent={stats.criticalAlerts > 0 ? "red" : "amber"}
        />
        <StatCard
          label={d.avgEfficiency}
          value={formatPercent(stats.avgEfficiency)}
          subtext={interpolate(d.ticketsTasks, {
            tickets: stats.openTickets,
            tasks: stats.pendingTasks,
          })}
          icon={Activity}
          accent="blue"
        />
      </div>

      <section className="mt-8 max-w-md">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-medium text-white">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            {d.activeAlerts}
          </h2>
          <Link
            href="/alerts"
            className="text-sm text-amber-400 hover:text-amber-300"
          >
            {d.viewAll}
          </Link>
        </div>
        <div className="space-y-3">
          {openAlerts.length === 0 ? (
            <p className="text-sm text-slate-500">{d.noOpenAlerts}</p>
          ) : (
            openAlerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-lg border border-slate-800 bg-slate-900/50 p-3"
              >
                <div className="flex items-center gap-2">
                  <SeverityBadge
                    severity={alert.severity}
                    label={
                      (
                        {
                          critical: messages.alerts.severityCritical,
                          warning: messages.alerts.severityWarning,
                          info: messages.alerts.severityInfo,
                        } as Record<string, string>
                      )[alert.severity] ?? alert.severity
                    }
                  />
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
            {d.activeMaintenance}
          </h2>
          <Link
            href="/maintenance"
            className="text-sm text-amber-400 hover:text-amber-300"
          >
            {d.viewAll}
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
              <p className="mt-2 text-xs text-amber-400">
                {(
                  {
                    open: messages.tickets.statusOpen,
                    scheduled: messages.tickets.statusScheduled,
                    in_progress: messages.tickets.statusInProgress,
                    completed: messages.tickets.statusCompleted,
                    cancelled: messages.tickets.statusCancelled,
                  } as Record<string, string>
                )[ticket.status] ?? ticket.status}
                {" · "}
                {(
                  {
                    low: messages.tickets.priorityLow,
                    medium: messages.tickets.priorityMedium,
                    high: messages.tickets.priorityHigh,
                    critical: messages.tickets.priorityCritical,
                  } as Record<string, string>
                )[ticket.priority] ?? ticket.priority}
              </p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
