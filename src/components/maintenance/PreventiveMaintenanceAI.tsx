"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { fr, enUS } from "date-fns/locale";
import {
  findCoveringTicket,
  type PreventiveMaintenanceReport,
} from "@/lib/ai/preventive-maintenance";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ScheduleRecommendationForm } from "@/components/maintenance/ScheduleRecommendationForm";
import { cn } from "@/lib/utils";
import { interpolate } from "@/lib/i18n/format";
import type { MaintenanceTicket } from "@/types";
import {
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
  TicketPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/i18n/LocaleProvider";

function riskBarColor(level: string): string {
  switch (level) {
    case "critical":
      return "bg-red-500";
    case "high":
      return "bg-amber-500";
    case "medium":
      return "bg-yellow-500/80";
    default:
      return "bg-emerald-500";
  }
}

export function PreventiveMaintenanceAI({
  canCreateTicket,
  compact = false,
  technicians = [],
  tickets = [],
  onTicketCreated,
}: {
  canCreateTicket: boolean;
  compact?: boolean;
  technicians?: Array<{ name: string }>;
  /** Live maintenance tickets — used to replace Schedule with ticket status. */
  tickets?: MaintenanceTicket[];
  onTicketCreated?: () => void;
}) {
  const router = useRouter();
  const { messages, statusLabel, locale } = useLocale();
  const m = messages.maintenanceAi;
  const t = messages.tickets;
  const dateLocale = locale === "fr" ? fr : enUS;

  const [report, setReport] = useState<PreventiveMaintenanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [schedulingRecId, setSchedulingRecId] = useState<string | null>(null);
  const [scheduledRecIds, setScheduledRecIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showMethodology, setShowMethodology] = useState(!compact);
  const [bulkBusy, setBulkBusy] = useState(false);

  const load = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(null);
      try {
        const q = force ? "?force=1" : "";
        const res = await fetch(`/api/maintenance/ai${q}`, {
          headers: { "Accept-Language": locale },
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? m.loadError);
        }
        setReport(await res.json());
      } catch (e) {
        setError(e instanceof Error ? e.message : m.loadError);
      } finally {
        setLoading(false);
      }
    },
    [m.loadError, locale],
  );

  useEffect(() => {
    load(false);
  }, [load]);

  // After completing work on /tasks or /maintenance, refresh AI risk on focus.
  useEffect(() => {
    const onFocus = () => {
      void load(true);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  async function forceScan() {
    setLoading(true);
    try {
      const res = await fetch("/api/maintenance/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_scan" }),
      });
      if (!res.ok) throw new Error(m.loadError);
      setReport(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : m.loadError);
    } finally {
      setLoading(false);
    }
  }

  async function bulkSchedule() {
    setBulkBusy(true);
    try {
      const res = await fetch("/api/maintenance/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bulk_schedule" }),
      });
      if (!res.ok) throw new Error(m.loadError);
      router.refresh();
      await load(true);
    } finally {
      setBulkBusy(false);
    }
  }

  const stations = compact
    ? (report?.stations.filter((s) => s.risk_level !== "low").slice(0, 3) ?? [])
    : (report?.stations ?? []);

  return (
    <section className="rounded-xl border border-violet-500/25 bg-gradient-to-br from-violet-950/40 to-slate-900/80 p-6 ring-1 ring-inset ring-violet-500/20">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-violet-300">
            <Brain className="h-5 w-5" />
            <h2 className="text-lg font-semibold text-white">{m.title}</h2>
          </div>
          <p className="mt-1 text-sm text-slate-400">{m.subtitle}</p>
          <p className="mt-1 text-xs text-slate-500">{m.backgroundNote}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {compact ? (
            <Link
              href="/maintenance/ai"
              className="rounded-lg border border-violet-500/40 px-3 py-1.5 text-sm text-violet-200 hover:bg-violet-500/10"
            >
              {m.viewFull}
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => forceScan()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-sm text-violet-200 hover:bg-violet-500/20 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {m.forceScan}
          </button>
          {canCreateTicket && !compact ? (
            <button
              type="button"
              onClick={bulkSchedule}
              disabled={bulkBusy || loading}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600/90 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-50"
            >
              <TicketPlus className="h-4 w-4" />
              {m.bulkSchedule}
            </button>
          ) : null}
        </div>
      </div>

      {!compact ? (
        <button
          type="button"
          onClick={() => setShowMethodology((v) => !v)}
          className="mt-4 flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2 text-left text-sm text-slate-300"
        >
          {m.methodologyTitle}
          {showMethodology ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>
      ) : null}
      {showMethodology && !compact ? (
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          {m.methodologyBody}
        </p>
      ) : null}

      {successMessage ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {successMessage}
          </span>
          <Link
            href="/maintenance"
            className="font-medium text-amber-300 hover:text-amber-200"
          >
            {m.scheduleSuccessLink} →
          </Link>
        </div>
      ) : null}

      {loading && !report ? (
        <p className="mt-6 text-sm text-slate-500">{m.scanning}</p>
      ) : null}

      {error ? <p className="mt-6 text-sm text-red-400">{error}</p> : null}

      {report ? (
        <>
          <div className="mt-5 rounded-lg border border-slate-800 bg-slate-950/50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">
              {m.fleetInsight} · {report.model}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {m.lastRun}{" "}
              {formatDistanceToNow(new Date(report.generated_at), {
                addSuffix: true,
                locale: dateLocale,
              })}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">
              {report.fleet_summary}
            </p>
            {report.data_sources?.length ? (
              <p className="mt-3 text-xs text-slate-500">
                {m.dataSources}: {report.data_sources.join(" · ")}
              </p>
            ) : null}
          </div>

          <div className="mt-6 space-y-4">
            {stations.map((station) => (
              <div
                key={station.station_id}
                className="rounded-lg border border-slate-800 bg-slate-900/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-medium text-white">
                      {station.station_name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {m.riskScore} {station.risk_score}/100
                    </p>
                  </div>
                  <StatusBadge
                    status={station.risk_level}
                    label={statusLabel(station.risk_level)}
                  />
                </div>

                {station.ai_summary ? (
                  <p className="mt-2 text-xs leading-relaxed text-violet-200/90">
                    <span className="font-medium text-violet-300">
                      {m.stationAi}:{" "}
                    </span>
                    {station.ai_summary}
                  </p>
                ) : null}

                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      riskBarColor(station.risk_level),
                    )}
                    style={{ width: `${station.risk_score}%` }}
                  />
                </div>

                {station.factors.length > 0 ? (
                  <ul className="mt-3 space-y-1 text-xs text-slate-400">
                    {(compact
                      ? station.factors.slice(0, 2)
                      : station.factors.slice(0, 5)
                    ).map((f) => (
                      <li key={f.label}>
                        <span className="text-slate-300">{f.label}</span> (
                        {f.impact > 0 ? "+" : ""}
                        {f.impact}) — {f.detail}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {station.recommendations.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    {(compact
                      ? station.recommendations.slice(0, 1)
                      : station.recommendations
                    ).map((rec) => {
                      const covering = findCoveringTicket(
                        tickets.filter(
                          (ticket) =>
                            Number(ticket.station_id) ===
                            Number(station.station_id),
                        ),
                        rec.category,
                      );
                      const isScheduled =
                        scheduledRecIds.has(rec.id) || Boolean(covering);
                      const isOpen = schedulingRecId === rec.id;
                      const coveringStatus = covering?.status;

                      return (
                        <div
                          key={rec.id}
                          className="rounded-md border border-slate-800 bg-slate-950/40 px-3 py-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-slate-200">
                                {rec.title}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {rec.description}
                              </p>
                              {covering ? (
                                <p className="mt-1 text-xs text-amber-300/90">
                                  {interpolate(t.ticketRef, {
                                    id: covering.id,
                                  })}{" "}
                                  · {statusLabel(covering.status)}
                                  {covering.assigned_to
                                    ? ` · ${covering.assigned_to}`
                                    : ""}
                                </p>
                              ) : null}
                            </div>
                            {canCreateTicket ? (
                              isScheduled ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300 ring-1 ring-sky-500/30">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {coveringStatus
                                    ? statusLabel(coveringStatus)
                                    : t.statusScheduled}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSchedulingRecId((id) =>
                                      id === rec.id ? null : rec.id,
                                    )
                                  }
                                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-600/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-500"
                                >
                                  <TicketPlus className="h-3.5 w-3.5" />
                                  {isOpen ? t.cancel : m.schedule}
                                </button>
                              )
                            ) : null}
                          </div>

                          {canCreateTicket && isOpen && !isScheduled ? (
                            <ScheduleRecommendationForm
                              stationId={station.station_id}
                              recommendation={rec}
                              technicians={technicians}
                              onCancel={() => setSchedulingRecId(null)}
                              onScheduled={() => {
                                setSchedulingRecId(null);
                                setScheduledRecIds((prev) =>
                                  new Set(prev).add(rec.id),
                                );
                                setSuccessMessage(
                                  interpolate(m.scheduleSuccess, {
                                    station: station.station_name,
                                  }),
                                );
                                onTicketCreated?.();
                                router.refresh();
                              }}
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-emerald-500/90">{m.noActions}</p>
                )}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
