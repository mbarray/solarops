"use client";

import { FormEvent, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { toScheduleIso } from "@/lib/i18n/date";
import { CalendarClock } from "lucide-react";

function defaultDateValue(suggestedDays = 14): string {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, suggestedDays));
  d.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ScheduleRecommendationForm({
  stationId,
  recommendation,
  technicians,
  onCancel,
  onScheduled,
}: {
  stationId: number;
  recommendation: {
    id: string;
    title: string;
    description: string;
    priority: string;
    suggested_days: number;
  };
  technicians: Array<{ name: string }>;
  onCancel: () => void;
  onScheduled: (ticketId: number) => void;
}) {
  const { messages } = useLocale();
  const t = messages.tickets;

  const [scheduledDate, setScheduledDate] = useState(() =>
    defaultDateValue(recommendation.suggested_days),
  );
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
      const res = await fetch("/api/maintenance/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          station_id: stationId,
          title: recommendation.title,
          description: recommendation.description,
          priority: recommendation.priority,
          suggested_days: recommendation.suggested_days,
          scheduled_date: toScheduleIso(scheduledDate),
          assigned_to: assignedTo,
          notes: notes.trim() || undefined,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
        ticket?: { id: number };
      } | null;

      if (!res.ok || !data?.ticket) {
        setError(data?.error ?? t.scheduleError);
        setLoading(false);
        return;
      }

      onScheduled(data.ticket.id);
    } catch {
      setError(t.scheduleError);
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4"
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
