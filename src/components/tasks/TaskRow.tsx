"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { formatLocalizedDateTime } from "@/lib/i18n/date";
import { ticketStatusAfterTaskUpdate } from "@/lib/ops/ticket-status";
import type { MaintenanceTicket, TechnicianTask } from "@/types";

export function TaskRow({
  task: taskProp,
  ticketStatus: ticketStatusProp = "scheduled",
  canManage = false,
  onSynced,
}: {
  task: TechnicianTask;
  ticketStatus?: string;
  canManage?: boolean;
  onSynced?: (payload: {
    task: TechnicianTask;
    ticket?: MaintenanceTicket | null;
  }) => void;
}) {
  const { messages, locale, statusLabel } = useLocale();
  const t = messages.tasks;
  const ticketMsg = messages.tickets;

  const [task, setTask] = useState(taskProp);
  const [ticketStatus, setTicketStatus] = useState(ticketStatusProp);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setTask(taskProp);
  }, [taskProp]);

  useEffect(() => {
    setTicketStatus(ticketStatusProp);
  }, [ticketStatusProp]);

  async function patchStatus(next: "in_progress" | "completed") {
    const previousTask = task;
    const previousTicketStatus = ticketStatus;
    const nextTicketStatus = ticketStatusAfterTaskUpdate(next);

    setError("");
    setTask({ ...task, status: next });
    setTicketStatus(nextTicketStatus);
    setBusy(true);

    // Notify parent immediately so the ticket header badge moves too.
    onSynced?.({
      task: { ...task, status: next },
      ticket: {
        id: Number(task.ticket_id),
        status: nextTicketStatus,
      } as MaintenanceTicket,
    });

    try {
      const res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, status: next }),
        credentials: "same-origin",
      });
      const data = (await res.json().catch(() => null)) as {
        task?: TechnicianTask;
        ticket?: MaintenanceTicket | null;
        error?: string;
      } | null;

      if (!res.ok || !data?.task) {
        setTask(previousTask);
        setTicketStatus(previousTicketStatus);
        setError(data?.error ?? messages.common.updateFailed);
        onSynced?.({
          task: previousTask,
          ticket: {
            id: Number(previousTask.ticket_id),
            status: previousTicketStatus,
          } as MaintenanceTicket,
        });
        return;
      }

      setTask(data.task);
      if (data.ticket?.status) setTicketStatus(data.ticket.status);
      onSynced?.({ task: data.task, ticket: data.ticket });
    } catch {
      setTask(previousTask);
      setTicketStatus(previousTicketStatus);
      setError(messages.common.updateFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={task.status} label={statusLabel(task.status)} />
          <StatusBadge
            status={ticketStatus}
            label={`${messages.nav.maintenance}: ${statusLabel(ticketStatus)}`}
          />
          <span className="text-xs text-slate-500">{task.technician_name}</span>
        </div>
        <p className="mt-1 text-xs font-medium text-amber-200/90">
          Ticket #{task.ticket_id}: {statusLabel(ticketStatus)}
        </p>
        <h3 className="mt-2 font-medium text-white">{task.title}</h3>
        <p className="mt-1 text-xs text-slate-500">
          {task.station_name} · {task.ticket_title}
        </p>
        {task.notes && (
          <p className="mt-1 text-sm text-slate-400">{task.notes}</p>
        )}
        {task.due_date && (
          <p className="mt-2 text-xs text-slate-500">
            {t.due} {formatLocalizedDateTime(task.due_date, locale)}
          </p>
        )}
        <p className="mt-1 text-xs text-slate-500">
          {ticketMsg.assignedAt}:{" "}
          {formatLocalizedDateTime(task.created_at, locale)}
        </p>
        {error ? <p className="mt-2 text-xs text-red-400">{error}</p> : null}
      </div>

      {canManage && task.status !== "completed" && (
        <div className="flex shrink-0 gap-2">
          {task.status === "pending" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void patchStatus("in_progress")}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-500 disabled:opacity-50"
            >
              {busy ? "…" : t.start}
            </button>
          ) : null}
          {task.status === "in_progress" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void patchStatus("completed")}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
            >
              {busy ? "…" : t.complete}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
