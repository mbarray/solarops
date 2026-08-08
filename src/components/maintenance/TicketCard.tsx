"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ScheduleTicketForm } from "@/components/maintenance/ScheduleTicketForm";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { interpolate } from "@/lib/i18n/format";
import { formatLocalizedDateTime } from "@/lib/i18n/date";
import type { MaintenanceTicket, TechnicianTask } from "@/types";
import { formatDistanceToNow } from "date-fns";
import { fr as frLocale, enUS } from "date-fns/locale";
import { Calendar, ClipboardList, Clock, User } from "lucide-react";

export function TicketCard({
  ticket,
  assignments = [],
  canManage = false,
  technicians = [],
  onSynced,
}: {
  ticket: MaintenanceTicket;
  assignments?: TechnicianTask[];
  canManage?: boolean;
  technicians?: Array<{ name: string }>;
  onSynced?: (payload: {
    ticket: MaintenanceTicket;
    tasks: TechnicianTask[];
  }) => void;
}) {
  const { messages, locale, statusLabel } = useLocale();
  const t = messages.tickets;
  const [scheduling, setScheduling] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [error, setError] = useState("");
  const dateLocale = locale === "fr" ? frLocale : enUS;

  const displayStatus = ticket.status;
  const needsSchedule =
    displayStatus === "open" ||
    (!ticket.assigned_to && assignments.length === 0);

  async function advanceStatus(next: "in_progress" | "completed") {
    setAdvancing(true);
    setError("");

    const optimisticTasks = assignments.map((task) =>
      task.status === "completed"
        ? task
        : {
            ...task,
            status: (next === "completed"
              ? "completed"
              : "in_progress") as TechnicianTask["status"],
            completed_at: next === "completed" ? new Date().toISOString() : null,
          },
    );
    onSynced?.({
      ticket: { ...ticket, status: next },
      tasks: optimisticTasks,
    });

    try {
      const res = await fetch("/api/tickets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: ticket.id, status: next }),
        credentials: "same-origin",
      });
      const data = (await res.json().catch(() => null)) as {
        ticket?: MaintenanceTicket;
        tasks?: TechnicianTask[];
        error?: string;
      } | null;

      if (!res.ok || !data?.ticket) {
        setError(data?.error ?? t.scheduleError);
        onSynced?.({ ticket, tasks: assignments });
        return;
      }

      onSynced?.({ ticket: data.ticket, tasks: data.tasks ?? optimisticTasks });
    } catch {
      setError(t.scheduleError);
      onSynced?.({ ticket, tasks: assignments });
    } finally {
      setAdvancing(false);
    }
  }

  const doneCount = assignments.filter((a) => a.status === "completed").length;

  let action: { label: string; next: "in_progress" | "completed" } | null =
    null;
  if (displayStatus === "scheduled") {
    action = { label: t.startWork, next: "in_progress" };
  } else if (displayStatus === "in_progress") {
    action = { label: t.complete, next: "completed" };
  }

  const assignedAt =
    ticket.assigned_at ??
    (ticket.assigned_to
      ? assignments[0]?.created_at ?? ticket.created_at
      : null);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">
              {interpolate(t.ticketRef, { id: ticket.id })}
            </span>
            <StatusBadge
              status={ticket.priority}
              label={statusLabel(ticket.priority)}
            />
            <StatusBadge
              status={displayStatus}
              label={statusLabel(displayStatus)}
            />
            <span className="text-xs text-slate-500">
              {statusLabel(ticket.type)}
            </span>
          </div>
          <h3 className="mt-2 font-medium text-white">{ticket.title}</h3>
          {ticket.description && (
            <p className="mt-1 text-sm text-slate-400">{ticket.description}</p>
          )}
          {error ? <p className="mt-2 text-sm text-red-400">{error}</p> : null}
        </div>

        {canManage &&
        !["completed", "cancelled"].includes(displayStatus) ? (
          needsSchedule ? (
            <button
              type="button"
              onClick={() => setScheduling((v) => !v)}
              className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-500"
            >
              {scheduling ? t.cancel : t.schedule}
            </button>
          ) : action ? (
            <button
              type="button"
              onClick={() => void advanceStatus(action.next)}
              disabled={advancing}
              className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-500 disabled:opacity-50"
            >
              {advancing ? t.saving : action.label}
            </button>
          ) : null
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
        <span className="font-medium text-slate-400">{ticket.station_name}</span>
        {ticket.assigned_to ? (
          <span className="flex items-center gap-1">
            <User className="h-3 w-3" />
            {ticket.assigned_to}
          </span>
        ) : (
          <span className="flex items-center gap-1 text-amber-500/80">
            <User className="h-3 w-3" />
            {t.unassigned}
          </span>
        )}
        {ticket.scheduled_date ? (
          <span className="flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {t.scheduledDate}:{" "}
            {formatLocalizedDateTime(ticket.scheduled_date, locale)}
          </span>
        ) : null}
        {assignedAt ? (
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {t.assignedAt}: {formatLocalizedDateTime(assignedAt, locale)}
          </span>
        ) : null}
        <span>
          {t.created}{" "}
          {formatDistanceToNow(new Date(ticket.created_at), {
            addSuffix: true,
            locale: dateLocale,
          })}
        </span>
      </div>

      <div className="mt-4 rounded-lg border border-slate-800/80 bg-slate-950/40 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">
            <ClipboardList className="h-3.5 w-3.5" />
            {t.assignments}
          </p>
          {assignments.length > 0 ? (
            <p className="text-xs text-slate-500">
              {interpolate(t.assignmentProgress, {
                done: doneCount,
                total: assignments.length,
              })}
            </p>
          ) : null}
        </div>

        {assignments.length === 0 ? (
          <p className="text-xs text-slate-500">{t.noAssignments}</p>
        ) : (
          <ul className="space-y-2">
            {assignments.map((task) => (
              <li
                key={`${task.id}-${task.status}`}
                className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-slate-800 bg-slate-900/60 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      status={task.status}
                      label={statusLabel(task.status)}
                    />
                    <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                      <User className="h-3 w-3 text-slate-500" />
                      {task.technician_name}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-200">{task.title}</p>
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                    {task.due_date ? (
                      <span>
                        {t.dueAt}:{" "}
                        {formatLocalizedDateTime(task.due_date, locale)}
                      </span>
                    ) : null}
                    <span>
                      {t.assignedAt}:{" "}
                      {formatLocalizedDateTime(task.created_at, locale)}
                    </span>
                  </p>
                </div>
                <Link
                  href="/tasks"
                  className="shrink-0 text-xs text-amber-400 hover:text-amber-300"
                >
                  {messages.nav.technicianTasks} →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {canManage && scheduling && needsSchedule && (
        <ScheduleTicketForm
          ticket={ticket}
          technicians={technicians}
          onCancel={() => setScheduling(false)}
          onScheduled={(payload) => {
            setScheduling(false);
            onSynced?.(payload);
          }}
        />
      )}
    </div>
  );
}
