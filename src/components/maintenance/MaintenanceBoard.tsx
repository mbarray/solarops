"use client";

import { useCallback, useEffect, useState } from "react";
import { PreventiveMaintenanceAI } from "@/components/maintenance/PreventiveMaintenanceAI";
import { TicketListWithAssigneeFilter } from "@/components/maintenance/TicketAssigneeFilter";
import type { MaintenanceTicket, TechnicianTask } from "@/types";

function buildTasksByTicket(tasks: TechnicianTask[]) {
  const map: Record<string, TechnicianTask[]> = {};
  for (const task of tasks) {
    const key = String(Number(task.ticket_id));
    (map[key] ??= []).push(task);
  }
  return map;
}

/**
 * Shared client board so AI recommendations and ticket list stay in sync
 * when a technician starts/completes work.
 */
export function MaintenanceBoard({
  tickets: initialTickets,
  tasks: initialTasks,
  technicians,
  canManage,
}: {
  tickets: MaintenanceTicket[];
  tasks: TechnicianTask[];
  technicians: Array<{ name: string }>;
  canManage: boolean;
}) {
  const [tickets, setTickets] = useState(initialTickets);
  const [tasksByTicket, setTasksByTicket] = useState(() =>
    buildTasksByTicket(initialTasks),
  );

  const refreshFromApi = useCallback(async () => {
    try {
      const [ticketsRes, tasksRes] = await Promise.all([
        fetch("/api/tickets", { credentials: "same-origin" }),
        fetch("/api/tasks", { credentials: "same-origin" }),
      ]);
      if (!ticketsRes.ok || !tasksRes.ok) return;
      const allTickets = (await ticketsRes.json()) as MaintenanceTicket[];
      const allTasks = (await tasksRes.json()) as TechnicianTask[];
      const visible = allTickets
        .filter((ticket) => ticket.status !== "cancelled")
        .sort((a, b) => {
          const rank = (status: string) =>
            status === "completed" ? 1 : status === "open" ? 2 : 0;
          return (
            rank(a.status) - rank(b.status) ||
            b.created_at.localeCompare(a.created_at)
          );
        });
      setTickets(visible);
      setTasksByTicket(buildTasksByTicket(allTasks));
    } catch {
      // keep current board
    }
  }, []);

  useEffect(() => {
    setTickets(initialTickets);
    setTasksByTicket(buildTasksByTicket(initialTasks));
  }, [initialTickets, initialTasks]);

  useEffect(() => {
    void refreshFromApi();
    const onFocus = () => void refreshFromApi();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshFromApi();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshFromApi]);

  function handleSynced(payload: {
    ticket: MaintenanceTicket;
    tasks: TechnicianTask[];
  }) {
    const id = Number(payload.ticket.id);
    const key = String(id);
    setTasksByTicket((prev) => ({ ...prev, [key]: payload.tasks }));
    setTickets((prev) => {
      const exists = prev.some((item) => Number(item.id) === id);
      if (!exists) return [payload.ticket, ...prev];
      return prev.map((item) =>
        Number(item.id) === id ? payload.ticket : item,
      );
    });
    void refreshFromApi();
  }

  return (
    <>
      <PreventiveMaintenanceAI
        canCreateTicket={canManage}
        technicians={technicians}
        tickets={tickets}
        compact
        onTicketCreated={() => void refreshFromApi()}
      />
      <TicketListWithAssigneeFilter
        tickets={tickets}
        tasksByTicket={tasksByTicket}
        technicians={technicians}
        canManage={canManage}
        onBoardSynced={handleSynced}
        onRefreshRequest={refreshFromApi}
      />
    </>
  );
}
