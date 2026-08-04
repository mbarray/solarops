"use client";

import { FormEvent, useMemo, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toScheduleIso } from "@/lib/i18n/date";
import type { MaintenanceTicket, TechnicianTask } from "@/types";
import { CalendarClock } from "lucide-react";

function defaultDateValue(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  d.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ScheduleTicketForm({
  ticket,
  technicians,
  onCancel,
  onScheduled,
}: {
  ticket: MaintenanceTicket;
  technicians: Array<{ name: string }>;
  onCancel: () => void;
  onScheduled: (payload: {
    ticket: MaintenanceTicket;
    tasks: TechnicianTask[];
  }) => void;
}) {
  const { messages } = useLocale();
  const t = messages.tickets;

  const initialAssignee = useMemo(() => {
    if (
      ticket.assigned_to &&
      technicians.some((tech) => tech.name === ticket.assigned_to)
    ) {
      return ticket.assigned_to;
    }
    return technicians[0]?.name ?? "";
  }, [ticket.assigned_to, technicians]);

  const [scheduledDate, setScheduledDate] = useState(defaultDateValue);
  const [assignedTo, setAssignedTo] = useState(initialAssignee);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!assignedTo) {
      setError(t.selectTechnician);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/tickets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: ticket.id,
          action: "schedule",
          scheduled_date: toScheduleIso(scheduledDate),
          assigned_to: assignedTo,
          notes: notes.trim() || undefined,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        ticket?: MaintenanceTicket;
        tasks?: TechnicianTask[];
      } | null;

      if (!res.ok || !data?.ticket) {
        setError(data?.error ?? t.scheduleError);
        setLoading(false);
        return;
      }

      onScheduled({ ticket: data.ticket, tasks: data.tasks ?? [] });
    } catch {
      setError(t.scheduleError);
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4"
    >
      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-amber-200">
        <CalendarClock className="h-4 w-4" />
        {t.scheduleTitle}
      </div>

      {error && (
        <p className="mb-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400 ring-1 ring-red-500/20">
          {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-slate-400">
          {t.scheduledDate}
          <input
            type="datetime-local"
            required
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/30"
          />
        </label>

        <label className="block text-xs text-slate-400">
          {t.assignee}
          <select
            required
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/30"
          >
            {technicians.length === 0 && (
              <option value="">{t.selectTechnician}</option>
            )}
            {technicians.map((tech) => (
              <option key={tech.name} value={tech.name}>
                {tech.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="mt-3 block text-xs text-slate-400">
        {t.notes}
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder={t.notesPlaceholder}
          className="mt-1.5 w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-600 focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/30"
        />
      </label>

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-50"
        >
          {t.cancel}
        </button>
        <button
          type="submit"
          disabled={loading || !assignedTo}
          className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-500 disabled:opacity-50"
        >
          {loading ? t.saving : t.confirmSchedule}
        </button>
      </div>
    </form>
  );
}
