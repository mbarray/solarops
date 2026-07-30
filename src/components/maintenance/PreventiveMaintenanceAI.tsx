"use client";

import { useCallback, useEffect, useState } from "react";
import type { PreventiveMaintenanceReport } from "@/lib/ai/preventive-maintenance";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/utils";
import { Brain, Loader2, Sparkles, TicketPlus } from "lucide-react";
import { useRouter } from "next/navigation";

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

export function PreventiveMaintenanceAI({ canCreateTicket }: { canCreateTicket: boolean }) {
  const router = useRouter();
  const [report, setReport] = useState<PreventiveMaintenanceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creatingId, setCreatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/maintenance/ai");
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Analysis failed");
      }
      setReport(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createTicket(
    stationId: number,
    rec: {
      id: string;
      title: string;
      description: string;
      priority: string;
      suggested_days: number;
    },
  ) {
    setCreatingId(rec.id);
    try {
      const res = await fetch("/api/maintenance/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          station_id: stationId,
          title: rec.title,
          description: rec.description,
          priority: rec.priority,
          suggested_days: rec.suggested_days,
        }),
      });
      if (!res.ok) throw new Error("Could not create ticket");
      router.refresh();
    } finally {
      setCreatingId(null);
    }
  }

  return (
    <section className="rounded-xl border border-violet-500/25 bg-gradient-to-br from-violet-950/40 to-slate-900/80 p-6 ring-1 ring-inset ring-violet-500/20">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-violet-300">
            <Brain className="h-5 w-5" />
            <h2 className="text-lg font-semibold text-white">AI Preventive Maintenance</h2>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Predictive risk scoring from telemetry, alerts, and asset health — optional LLM
            summary when <code className="text-violet-300">OPENAI_API_KEY</code> is set.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-sm text-violet-200 hover:bg-violet-500/20 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          Refresh analysis
        </button>
      </div>

      {loading && !report ? (
        <p className="mt-6 text-sm text-slate-500">Running fleet scan…</p>
      ) : null}

      {error ? (
        <p className="mt-6 text-sm text-red-400">{error}</p>
      ) : null}

      {report ? (
        <>
          <div className="mt-5 rounded-lg border border-slate-800 bg-slate-950/50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">
              Fleet insight · {report.model}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">
              {report.fleet_summary}
            </p>
          </div>

          <div className="mt-6 space-y-4">
            {report.stations.map((station) => (
              <div
                key={station.station_id}
                className="rounded-lg border border-slate-800 bg-slate-900/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-medium text-white">{station.station_name}</h3>
                    <p className="text-xs text-slate-500">
                      Risk score {station.risk_score}/100
                    </p>
                  </div>
                  <StatusBadge status={station.risk_level} label={station.risk_level} />
                </div>

                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={cn("h-full rounded-full transition-all", riskBarColor(station.risk_level))}
                    style={{ width: `${station.risk_score}%` }}
                  />
                </div>

                {station.factors.length > 0 ? (
                  <ul className="mt-3 space-y-1 text-xs text-slate-400">
                    {station.factors.slice(0, 4).map((f) => (
                      <li key={f.label}>
                        <span className="text-slate-300">{f.label}</span> (+{f.impact}) —{" "}
                        {f.detail}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {station.recommendations.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    {station.recommendations.slice(0, 2).map((rec) => (
                      <div
                        key={rec.id}
                        className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/40 px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-200">{rec.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{rec.description}</p>
                        </div>
                        {canCreateTicket ? (
                          <button
                            type="button"
                            disabled={creatingId === rec.id}
                            onClick={() => createTicket(station.station_id, rec)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-600/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-500 disabled:opacity-50"
                          >
                            <TicketPlus className="h-3.5 w-3.5" />
                            Schedule
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-emerald-500/90">No preventive actions suggested.</p>
                )}
              </div>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
