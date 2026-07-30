import {
  analyzeStationPreventive,
  buildFleetSummary,
  readingPerformanceMetrics,
  type PreventiveMaintenanceReport,
  type StationPreventiveInsight,
} from "@/lib/ai/preventive-maintenance";
import { enrichReportWithLlm } from "@/lib/ai/llm-summary";
import { buildStationAiSummary } from "@/lib/ai/station-summary";
import {
  getAllAlerts,
  getAllStations,
  getAllTickets,
  getLatestPreventiveReport,
  savePreventiveReport,
  getStationReadings,
  getStationSolarConfig,
} from "@/lib/db/queries";
import type { Locale } from "@/lib/i18n/types";

const CACHE_TTL_MS = 30 * 60 * 1000;

export function isReportStale(generatedAt: string): boolean {
  return Date.now() - new Date(generatedAt).getTime() > CACHE_TTL_MS;
}

export async function runPreventiveScan(options?: {
  stationId?: number;
  locale?: Locale;
  useLlm?: boolean;
}): Promise<PreventiveMaintenanceReport> {
  const locale = options?.locale ?? "fr";
  const stations = getAllStations().filter((s) =>
    options?.stationId ? s.id === options.stationId : true,
  );
  const alerts = getAllAlerts();
  const tickets = getAllTickets();

  const insights: StationPreventiveInsight[] = stations.map((station) => {
    const config = getStationSolarConfig(station.id);
    const readings = getStationReadings(station.id, 48);
    const pr = config?.performance_ratio ?? 0.82;
    const metrics = readingPerformanceMetrics(
      readings.map((r) => ({
        power_output_kw: r.power_output_kw,
        irradiance: r.irradiance,
        capacity_kw: station.capacity_kw,
      })),
      station.capacity_kw,
      pr,
    );

    const insight = analyzeStationPreventive({
      station,
      config,
      alerts,
      tickets,
      readingEfficiencyAvg: metrics.efficiencyAvg,
      readingPerformanceRatio: metrics.performanceRatio,
    });

    return {
      ...insight,
      ai_summary: buildStationAiSummary(insight, locale),
    };
  });

  insights.sort((a, b) => b.risk_score - a.risk_score);

  let report: PreventiveMaintenanceReport = {
    generated_at: new Date().toISOString(),
    model: "solarops-predictive-v1",
    fleet_summary: buildFleetSummary(insights, locale),
    data_sources: [
      "station telemetry (48h)",
      "open alerts",
      "maintenance history",
      "PV plant config (PR, soiling, health)",
    ],
    stations: insights,
  };

  if (options?.useLlm !== false) {
    report = await enrichReportWithLlm(report, locale);
  }

  if (!options?.stationId) {
    savePreventiveReport(report);
  }

  return report;
}

export async function getPreventiveReport(options?: {
  force?: boolean;
  stationId?: number;
  locale?: Locale;
}): Promise<PreventiveMaintenanceReport> {
  if (!options?.force && !options?.stationId) {
    const cached = getLatestPreventiveReport();
    if (cached && !isReportStale(cached.generated_at)) {
      return cached;
    }
  }

  return runPreventiveScan({
    stationId: options?.stationId,
    locale: options?.locale,
  });
}
