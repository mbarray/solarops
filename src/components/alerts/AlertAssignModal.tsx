"use client";

import { FormEvent, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toScheduleIso } from "@/lib/i18n/date";
import type { Alert, MaintenanceTicket, TechnicianTask } from "@/types";
import { CalendarClock, X } from "lucide-react";

function defaultDateValue(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AlertAssignModal({
  alert,
  technicians,
  onClose,
  onAssigned,
}: {
  alert: Alert;
  technicians: Array<{ name: string }>;
  onClose: () => void;
  onAssigned: (payload: {
    alert: Alert;
    ticket: MaintenanceTicket;
    tasks: TechnicianTask[];
  }) => void;
}) {
  const { messages } = useLocale();
  const a = messages.alerts;
  const t = messages.tickets;

  const [scheduledDate, setScheduledDate] = useState(defaultDateValue);
  const [assignedTo, setAssignedTo] = useState(technicians[0]?.name ?? "");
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
      const res = await fetch("/api/alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          id: alert.id,
          action: "assign",
          assigned_to: assignedTo,
          scheduled_date: toScheduleIso(scheduledDate),
          notes: notes.trim() || undefined,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        alert?: Alert;
        ticket?: MaintenanceTicket;
        tasks?: TechnicianTask[];
      } | null;

      if (!res.ok || !data?.alert || !data.ticket) {
        setError(data?.error ?? a.assignError);
        setLoading(false);
        return;
      }

      setLoading(false);
      onAssigned({
        alert: data.alert,
        ticket: data.ticket,
        tasks: data.tasks ?? [],
      });
    } catch {
      setError(a.assignError);
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="alert-assign-title"
        className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="mb-1 flex items-center gap-2 text-sm font-medium text-amber-200">
              <CalendarClock className="h-4 w-4" />
              <span id="alert-assign-title">{a.assignWorkTitle}</span>
            </div>
            <p className="text-sm text-slate-300">{alert.title}</p>
            <p className="mt-1 text-xs text-slate-500">{alert.station_name}</p>
            <p className="mt-2 text-xs text-slate-400">{a.assignWorkHint}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-50"
            aria-label={t.cancel}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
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
              onClick={onClose}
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
              {loading ? t.saving : a.confirmAssign}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
