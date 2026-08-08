"use client";

import { useMemo, useState } from "react";
import { TicketCard } from "@/components/maintenance/TicketCard";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { MaintenanceTicket, TechnicianTask } from "@/types";

export function TicketListWithAssigneeFilter({
  tickets,
  tasksByTicket,
  technicians,
  canManage,
  onBoardSynced,
  onRefreshRequest,
}: {
  tickets: MaintenanceTicket[];
  tasksByTicket: Record<string, TechnicianTask[]>;
  technicians: Array<{ name: string }>;
  canManage: boolean;
  onBoardSynced?: (payload: {
    ticket: MaintenanceTicket;
    tasks: TechnicianTask[];
  }) => void;
  onRefreshRequest?: () => void | Promise<void>;
}) {
  const { messages } = useLocale();
  const [filterName, setFilterName] = useState("");

  const filtered = useMemo(() => {
    if (!filterName) return tickets;
    return tickets.filter((ticket) => {
      if (ticket.assigned_to === filterName) return true;
      const assignments = tasksByTicket[String(Number(ticket.id))] ?? [];
      return assignments.some((task) => task.technician_name === filterName);
    });
  }, [tickets, tasksByTicket, filterName]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block text-xs text-slate-400">
          {messages.tasks.filterByTechnician}
          <select
            value={filterName}
            onChange={(e) => setFilterName(e.target.value)}
            className="mt-1.5 block min-w-[220px] rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/30"
          >
            <option value="">{messages.tasks.allTechnicians}</option>
            {technicians.map((tech) => (
              <option key={tech.name} value={tech.name}>
                {tech.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => void onRefreshRequest?.()}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
        >
          {messages.common.refresh}
        </button>
      </div>

      <div className="space-y-4">
        {filtered.length === 0 ? (
          <p className="text-sm text-slate-500">{messages.pages.tasksEmpty}</p>
        ) : (
          filtered.map((ticket) => (
            <TicketCard
              key={ticket.id}
              ticket={ticket}
              assignments={tasksByTicket[String(Number(ticket.id))] ?? []}
              canManage={canManage}
              technicians={technicians}
              onSynced={onBoardSynced}
            />
          ))
        )}
      </div>
    </div>
  );
}
