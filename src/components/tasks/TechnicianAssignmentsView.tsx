"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TaskRow } from "@/components/tasks/TaskRow";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { interpolate } from "@/lib/i18n/format";
import { ticketStatusFromTasks } from "@/lib/ops/ticket-status";
import type { MaintenanceTicket, TechnicianTask, UserPublic } from "@/types";
import { User } from "lucide-react";

export function TechnicianAssignmentsView({
  tasks: initialTasks,
  tickets: initialTickets,
  technicians,
  currentUser,
}: {
  tasks: TechnicianTask[];
  tickets: MaintenanceTicket[];
  technicians: Array<{ name: string }>;
  currentUser: UserPublic;
}) {
  const { messages, statusLabel } = useLocale();
  const t = messages.tickets;
  const taskMsg = messages.tasks;

  const [tasks, setTasks] = useState(initialTasks);
  const [tickets, setTickets] = useState(initialTickets);

  const lockedToSelf = currentUser.role === "technician";
  const [filterName, setFilterName] = useState(
    lockedToSelf ? currentUser.name : "",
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
      setTickets(allTickets);
      setTasks(allTasks);
    } catch {
      // keep current view
    }
  }, []);

  useEffect(() => {
    setTasks(initialTasks);
    setTickets(initialTickets);
  }, [initialTasks, initialTickets]);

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

  const ticketById = useMemo(
    () => new Map(tickets.map((ticket) => [Number(ticket.id), ticket])),
    [tickets],
  );

  const filteredTasks = useMemo(() => {
    if (!filterName) return tasks;
    return tasks.filter((task) => task.technician_name === filterName);
  }, [tasks, filterName]);

  const byTechnician = useMemo(() => {
    const map = new Map<string, TechnicianTask[]>();
    for (const task of filteredTasks) {
      const list = map.get(task.technician_name) ?? [];
      list.push(task);
      map.set(task.technician_name, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filteredTasks]);

  const canManageTask = (task: TechnicianTask) =>
    currentUser.role === "admin" ||
    currentUser.role === "operator" ||
    task.technician_name === currentUser.name;

  function handleSynced(payload: {
    task: TechnicianTask;
    ticket?: MaintenanceTicket | null;
  }) {
    setTasks((prev) =>
      prev.map((item) =>
        Number(item.id) === Number(payload.task.id) ? payload.task : item,
      ),
    );
    if (payload.ticket) {
      setTickets((prev) => {
        const id = Number(payload.ticket!.id);
        const exists = prev.some((item) => Number(item.id) === id);
        if (!exists) return [...prev, payload.ticket as MaintenanceTicket];
        return prev.map((item) =>
          Number(item.id) === id
            ? { ...item, ...payload.ticket, id: item.id }
            : item,
        );
      });
    }
    // Pull authoritative Blob state so maintenance ↔ tasks stay aligned.
    void refreshFromApi();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {!lockedToSelf ? (
          <label className="block text-xs text-slate-400">
            {taskMsg.filterByTechnician}
            <select
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              className="mt-1.5 block min-w-[220px] rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/30"
            >
              <option value="">{taskMsg.allTechnicians}</option>
              {technicians.map((tech) => (
                <option key={tech.name} value={tech.name}>
                  {tech.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="inline-flex items-center gap-2 text-sm text-slate-400">
            <User className="h-4 w-4 text-amber-400" />
            {currentUser.name}
          </p>
        )}
        <button
          type="button"
          onClick={() => void refreshFromApi()}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
        >
          {messages.common.refresh}
        </button>
      </div>

      {byTechnician.length === 0 ? (
        <p className="text-sm text-slate-500">
          {filterName
            ? interpolate(taskMsg.noAssignmentsFor, { name: filterName })
            : messages.pages.tasksEmpty}
        </p>
      ) : (
        byTechnician.map(([techName, techTasks]) => {
          const groups = new Map<number, TechnicianTask[]>();
          for (const task of techTasks) {
            const ticketId = Number(task.ticket_id);
            const list = groups.get(ticketId) ?? [];
            list.push(task);
            groups.set(ticketId, list);
          }

          return (
            <section key={techName} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <h2 className="flex items-center gap-2 text-lg font-medium text-white">
                  <User className="h-4 w-4 text-amber-400" />
                  {techName}
                </h2>
                <p className="text-xs text-slate-500">
                  {interpolate(t.assignmentProgress, {
                    done: techTasks.filter((x) => x.status === "completed")
                      .length,
                    total: techTasks.length,
                  })}
                </p>
              </div>

              {[...groups.entries()].map(([ticketId, ticketTasks]) => {
                const ticket = ticketById.get(ticketId);
                const derivedStatus =
                  ticket?.status ??
                  ticketStatusFromTasks(ticketTasks, "scheduled");
                return (
                  <div
                    key={`${techName}-${ticketId}`}
                    className="rounded-xl border border-slate-800 bg-slate-900/30 p-4"
                  >
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">
                          {interpolate(t.ticketRef, { id: ticketId })}
                          {ticket?.station_name
                            ? ` · ${ticket.station_name}`
                            : ""}
                        </p>
                        <h3 className="mt-1 font-medium text-white">
                          {ticket?.title ?? ticketTasks[0]?.ticket_title}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {ticket ? (
                          <StatusBadge
                            status={ticket.priority}
                            label={statusLabel(ticket.priority)}
                          />
                        ) : null}
                        <StatusBadge
                          status={derivedStatus}
                          label={statusLabel(derivedStatus)}
                        />
                        <Link
                          href="/maintenance"
                          className="text-xs text-amber-400 hover:text-amber-300"
                        >
                          {messages.nav.maintenance} →
                        </Link>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {ticketTasks.map((task) => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          ticketStatus={derivedStatus}
                          canManage={canManageTask(task)}
                          onSynced={handleSynced}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })
      )}
    </div>
  );
}
