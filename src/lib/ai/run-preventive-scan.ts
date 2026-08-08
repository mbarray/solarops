import {
  analyzeStationPreventive,
  buildFleetSummary,
  dataSourcesForLocale,
  readingPerformanceMetrics,
  type PreventiveMaintenanceReport,
  type StationPreventiveInsight,
} from "@/lib/ai/preventive-maintenance";
import { localizePreventiveReport } from "@/lib/ai/localize-report";
import { enrichReportWithLlm } from "@/lib/ai/llm-summary";
import { buildStationAiSummary } from "@/lib/ai/station-summary";
import { buildDemoPreventiveReport } from "@/lib/demo/scenario";
import {
  getAllAlerts,
  getAllStations,
  getAllTickets,
  getLatestPreventiveReport,
  isDemoMode,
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

  // Keep the single-case demo until demo mode is turned off.
  // UI matches live tickets to hide/replace Schedule with ticket status.
  if ((await isDemoMode()) && !options?.stationId) {
    const report = buildDemoPreventiveReport(locale);
    await savePreventiveReport(report);
    return report;
  }

  const stations = getAllStations().filter((s) =>
    options?.stationId ? s.id === options.stationId : true,
  );
  const alerts = await getAllAlerts();
  const tickets = await getAllTickets();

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
      locale,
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
    locale,
    fleet_summary: buildFleetSummary(insights, locale),
    data_sources: dataSourcesForLocale(locale),
    stations: insights,
  };

  if (options?.useLlm !== false) {
    report = await enrichReportWithLlm(report, locale);
  }

  if (!options?.stationId) {
    await savePreventiveReport(report);
  }

  return report;
}

export async function getPreventiveReport(options?: {
  force?: boolean;
  stationId?: number;
  locale?: Locale;
}): Promise<PreventiveMaintenanceReport> {
  const locale = options?.locale ?? "fr";

  if (!options?.force && !options?.stationId) {
    const cached = await getLatestPreventiveReport();
    if (cached) {
      const fresh =
        (await isDemoMode()) || !isReportStale(cached.generated_at);
      if (fresh) {
        // Language switch must only re-label text — scores/impacts stay identical.
        const localized = localizePreventiveReport(cached, locale);
        if ((cached.locale ?? "fr") !== locale) {
          await savePreventiveReport(localized);
        }
        return localized;
      }
    }
  }

  return runPreventiveScan({
    stationId: options?.stationId,
    locale,
  });
}
