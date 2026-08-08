"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertRow } from "@/components/alerts/AlertRow";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { Alert, MaintenanceTicket, TechnicianTask } from "@/types";

/**
 * Live alerts board — same pattern as MaintenanceBoard:
 * polls tickets/tasks so alert status follows linked work.
 */
export function AlertsBoard({
  alerts: initialAlerts,
  tickets: initialTickets,
  tasks: initialTasks,
  technicians,
  canManage,
}: {
  alerts: Alert[];
  tickets: MaintenanceTicket[];
  tasks: TechnicianTask[];
  technicians: Array<{ name: string }>;
  canManage: boolean;
}) {
  const { messages } = useLocale();
  const [alerts, setAlerts] = useState(initialAlerts);
  const [tickets, setTickets] = useState(initialTickets);
  const [tasks, setTasks] = useState(initialTasks);

  const refreshFromApi = useCallback(async () => {
    try {
      const [alertsRes, ticketsRes, tasksRes] = await Promise.all([
        fetch("/api/alerts", { credentials: "same-origin" }),
        fetch("/api/tickets", { credentials: "same-origin" }),
        fetch("/api/tasks", { credentials: "same-origin" }),
      ]);
      if (alertsRes.ok) {
        setAlerts((await alertsRes.json()) as Alert[]);
      }
      if (ticketsRes.ok) {
        setTickets((await ticketsRes.json()) as MaintenanceTicket[]);
      }
      if (tasksRes.ok) {
        setTasks((await tasksRes.json()) as TechnicianTask[]);
      }
    } catch {
      // keep current board
    }
  }, []);

  useEffect(() => {
    setAlerts(initialAlerts);
    setTickets(initialTickets);
    setTasks(initialTasks);
  }, [initialAlerts, initialTickets, initialTasks]);

  useEffect(() => {
    void refreshFromApi();
    const onFocus = () => void refreshFromApi();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshFromApi();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => void refreshFromApi(), 8000);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [refreshFromApi]);

  function ticketFor(alert: Alert): MaintenanceTicket | undefined {
    if (!alert.ticket_id) return undefined;
    return tickets.find((t) => Number(t.id) === Number(alert.ticket_id));
  }

  function tasksFor(alert: Alert): TechnicianTask[] {
    const ticket = ticketFor(alert);
    if (!ticket) return [];
    return tasks.filter((t) => Number(t.ticket_id) === Number(ticket.id));
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void refreshFromApi()}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
        >
          {messages.common.refresh}
        </button>
      </div>

      {alerts.length === 0 ? (
        <p className="text-sm text-slate-500">{messages.pages.alertsEmpty}</p>
      ) : (
        alerts.map((alert) => (
          <AlertRow
            key={alert.id}
            alert={alert}
            linkedTicket={ticketFor(alert)}
            linkedTasks={tasksFor(alert)}
            canManage={canManage}
            technicians={technicians}
            onChanged={(next) => {
              setAlerts((prev) =>
                prev.map((item) =>
                  Number(item.id) === Number(next.id) ? next : item,
                ),
              );
              void refreshFromApi();
            }}
          />
        ))
      )}
    </div>
  );
}
