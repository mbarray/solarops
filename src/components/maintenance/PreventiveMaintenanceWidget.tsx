import Link from "next/link";
import { Brain } from "lucide-react";
import { getLatestPreventiveReport } from "@/lib/db/queries";
import { isReportStale } from "@/lib/ai/run-preventive-scan";
import { getServerLocale } from "@/lib/i18n/server";
import { getMessages } from "@/lib/i18n/messages";

export async function PreventiveMaintenanceWidget() {
  const locale = await getServerLocale();
  const m = getMessages(locale).maintenanceAi;
  const report = getLatestPreventiveReport();
  const top = report?.stations
    .filter((s) => s.risk_level === "critical" || s.risk_level === "high")
    .slice(0, 3);

  return (
    <section className="rounded-xl border border-violet-500/30 bg-violet-950/20 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-violet-300">
          <Brain className="h-5 w-5" />
          <h2 className="font-medium text-white">{m.title}</h2>
        </div>
        <Link
          href="/maintenance/ai"
          className="text-xs font-medium text-amber-400 hover:text-amber-300"
        >
          {m.viewFull} →
        </Link>
      </div>
      {!report ? (
        <p className="mt-3 text-sm text-slate-400">{m.scanning}</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-300 line-clamp-3">{report.fleet_summary}</p>
          {isReportStale(report.generated_at) ? (
            <p className="mt-2 text-xs text-amber-500/90">{m.backgroundNote}</p>
          ) : null}
          {top && top.length > 0 ? (
            <ul className="mt-3 space-y-1 text-xs text-slate-400">
              {top.map((s) => (
                <li key={s.station_id}>
                  {s.station_name} — {m.riskScore} {s.risk_score}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
