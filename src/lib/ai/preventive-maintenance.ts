import type {
  Alert,
  MaintenanceTicket,
  Station,
  StationSolarConfig,
  TicketPriority,
} from "@/types";

export type MaintenanceRiskLevel = "low" | "medium" | "high" | "critical";

export interface PreventiveRecommendation {
  id: string;
  title: string;
  description: string;
  priority: TicketPriority;
  suggested_days: number;
  category: "cleaning" | "inspection" | "inverter" | "electrical" | "structural";
}

export interface RiskFactor {
  label: string;
  impact: number;
  detail: string;
}

export interface StationPreventiveInsight {
  station_id: number;
  station_name: string;
  risk_score: number;
  risk_level: MaintenanceRiskLevel;
  factors: RiskFactor[];
  recommendations: PreventiveRecommendation[];
  ai_summary?: string;
}

export interface PreventiveMaintenanceReport {
  generated_at: string;
  model: string;
  fleet_summary: string;
  data_sources?: string[];
  stations: StationPreventiveInsight[];
}

export interface PreventiveAnalysisInput {
  station: Station;
  config?: StationSolarConfig | null;
  alerts: Alert[];
  tickets: MaintenanceTicket[];
  readingEfficiencyAvg?: number;
  readingPerformanceRatio?: number;
}

function daysSince(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / (24 * 60 * 60 * 1000)));
}

function riskLevel(score: number): MaintenanceRiskLevel {
  if (score >= 75) return "critical";
  if (score >= 55) return "high";
  if (score >= 35) return "medium";
  return "low";
}

function recId(stationId: number, title: string): string {
  return `${stationId}-${title.toLowerCase().replace(/\s+/g, "-").slice(0, 40)}`;
}

export function analyzeStationPreventive(
  input: PreventiveAnalysisInput,
): StationPreventiveInsight {
  const { station, config, alerts, tickets, readingEfficiencyAvg, readingPerformanceRatio } =
    input;

  const factors: RiskFactor[] = [];
  let score = 0;

  const sinceMaint = daysSince(station.last_maintenance_at);
  if (sinceMaint != null) {
    if (sinceMaint > 180) {
      factors.push({
        label: "Maintenance overdue",
        impact: 28,
        detail: `${sinceMaint} days since last service (target ≤ 90)`,
      });
      score += 28;
    } else if (sinceMaint > 90) {
      factors.push({
        label: "Maintenance due soon",
        impact: 16,
        detail: `${sinceMaint} days since last service`,
      });
      score += 16;
    }
  } else {
    factors.push({
      label: "Unknown maintenance history",
      impact: 12,
      detail: "No last_maintenance_at recorded",
    });
    score += 12;
  }

  if (station.status === "degraded") {
    factors.push({
      label: "Degraded operation",
      impact: 22,
      detail: "Station flagged degraded — output below healthy baseline",
    });
    score += 22;
  }

  if (station.status === "offline") {
    factors.push({
      label: "Offline asset",
      impact: 30,
      detail: "No production — corrective path likely required",
    });
    score += 30;
  }

  const health = config?.health_factor ?? 1;
  if (health > 0 && health < 0.85) {
    const impact = Math.round((1 - health) * 40);
    factors.push({
      label: "Plant health factor",
      impact,
      detail: `Health factor ${(health * 100).toFixed(0)}% (inverter/string losses)`,
    });
    score += impact;
  }

  const soiling = config?.soiling_loss_pct ?? 3;
  if (soiling >= 5) {
    factors.push({
      label: "Soiling exposure",
      impact: 14,
      detail: `${soiling}% soiling loss in model — Agadir basin dust & Chergui winds`,
    });
    score += 14;
  } else if (soiling >= 4) {
    factors.push({ label: "Moderate soiling", impact: 8, detail: `${soiling}% modeled soiling` });
    score += 8;
  }

  const degradation = config?.degradation_pct ?? 3;
  if (degradation >= 6) {
    factors.push({
      label: "Module aging",
      impact: 10,
      detail: `${degradation}% annual degradation — verify IV curves on sample strings`,
    });
    score += 10;
  }

  if (station.efficiency > 0 && station.efficiency < 72) {
    factors.push({
      label: "Low live efficiency",
      impact: 18,
      detail: `Current efficiency ${station.efficiency.toFixed(1)}% vs fleet target ~85%`,
    });
    score += 18;
  }

  if (readingPerformanceRatio != null && readingPerformanceRatio < 0.82) {
    factors.push({
      label: "Telemetry underperformance",
      impact: 15,
      detail: `Recent output/irradiance ratio ${(readingPerformanceRatio * 100).toFixed(0)}% of expected PR`,
    });
    score += 15;
  }

  if (readingEfficiencyAvg != null && readingEfficiencyAvg < 70) {
    factors.push({
      label: "Historical output drift",
      impact: 12,
      detail: `24h average load ${readingEfficiencyAvg.toFixed(1)}% of capacity`,
    });
    score += 12;
  }

  const openAlerts = alerts.filter(
    (a) => a.station_id === station.id && a.status !== "resolved",
  );
  for (const alert of openAlerts) {
    const impact =
      alert.severity === "critical" ? 20 : alert.severity === "warning" ? 12 : 6;
    factors.push({
      label: `Open alert: ${alert.type}`,
      impact,
      detail: alert.title,
    });
    score += impact;
  }

  const openPreventive = tickets.filter(
    (t) =>
      t.station_id === station.id &&
      t.type === "preventive" &&
      !["completed", "cancelled"].includes(t.status),
  );
  if (openPreventive.length > 0) {
    score = Math.max(0, score - 8);
    factors.push({
      label: "Preventive work in flight",
      impact: -8,
      detail: `${openPreventive.length} open preventive ticket(s) already scheduled`,
    });
  }

  score = Math.min(100, Math.max(0, score));

  const recommendations: PreventiveRecommendation[] = [];

  if (soiling >= 4 || sinceMaint == null || sinceMaint > 120) {
    recommendations.push({
      id: recId(station.id, "panel-cleaning"),
      title: "Preventive panel cleaning & visual inspection",
      description:
        "Remove dust and pollen buildup; inspect mounts and wiring at combiner level. Typical yield recovery 3–7% in Souss-Massa season.",
      priority: soiling >= 5 ? "high" : "medium",
      suggested_days: 14,
      category: "cleaning",
    });
  }

  if (station.status === "degraded" || health < 0.85) {
    recommendations.push({
      id: recId(station.id, "inverter-diagnostic"),
      title: "Inverter & string diagnostic (preventive)",
      description:
        "Download event logs, compare MPPT trackers, measure string I-V on lowest-performing sectors before fault escalates.",
      priority: health < 0.78 ? "high" : "medium",
      suggested_days: 7,
      category: "inverter",
    });
  }

  if (sinceMaint != null && sinceMaint > 90) {
    recommendations.push({
      id: recId(station.id, "quarterly-inspection"),
      title: "Quarterly electrical safety & thermal scan",
      description:
        "Torque checks on DC terminals, IR thermography on modules and combiners, verify grounding continuity.",
      priority: sinceMaint > 180 ? "high" : "medium",
      suggested_days: 21,
      category: "inspection",
    });
  }

  const hotSpot = openAlerts.some((a) => a.type.includes("hot") || a.type.includes("panel"));
  if (hotSpot) {
    recommendations.push({
      id: recId(station.id, "hotspot-followup"),
      title: "Hot-spot & PID mitigation follow-up",
      description:
        "Re-scan flagged rows with handheld IR camera; isolate affected strings and plan module replacement if ΔT > 10°C.",
      priority: "high",
      suggested_days: 5,
      category: "structural",
    });
  }

  if (config?.tracking_type === "single_axis") {
    recommendations.push({
      id: recId(station.id, "tracker-lubrication"),
      title: "Single-axis tracker preventive service",
      description:
        "Verify slew drive lubrication, stow limits, and tracking error vs GHI — misalignment causes 2–4% annual loss.",
      priority: "medium",
      suggested_days: 30,
      category: "electrical",
    });
  }

  if (recommendations.length === 0 && score >= 20) {
    recommendations.push({
      id: recId(station.id, "baseline-audit"),
      title: "Baseline performance audit",
      description:
        "Compare expected vs actual daily energy; update performance ratio and health factor in asset register.",
      priority: "low",
      suggested_days: 45,
      category: "inspection",
    });
  }

  const deduped = recommendations.filter(
    (r, i, arr) => arr.findIndex((x) => x.id === r.id) === i,
  );

  return {
    station_id: station.id,
    station_name: station.name,
    risk_score: score,
    risk_level: riskLevel(score),
    factors: factors.sort((a, b) => b.impact - a.impact),
    recommendations: deduped.sort((a, b) => {
      const p = { critical: 0, high: 1, medium: 2, low: 3 };
      return p[a.priority] - p[b.priority];
    }),
  };
}

export function buildFleetSummary(
  stations: StationPreventiveInsight[],
  locale: "en" | "fr" = "fr",
): string {
  if (stations.length === 0) {
    return locale === "fr" ? "Aucune centrale dans le parc." : "No stations in fleet.";
  }
  const critical = stations.filter((s) => s.risk_level === "critical").length;
  const high = stations.filter((s) => s.risk_level === "high").length;
  const top = [...stations].sort((a, b) => b.risk_score - a.risk_score).slice(0, 3);
  const names = top.map((s) => `${s.station_name} (${s.risk_score})`).join(", ");

  if (locale === "en") {
    return `AI preventive scan: ${critical} critical and ${high} high-risk sites. Priority focus: ${names}. Schedule cleaning and inverter diagnostics before peak summer irradiance.`;
  }
  return `Analyse préventive IA : ${critical} site(s) critique(s) et ${high} à risque élevé. Priorité : ${names}. Planifier nettoyage et diagnostic onduleurs avant le pic estival.`;
}

export function readingPerformanceMetrics(
  readings: Array<{ power_output_kw: number; irradiance: number; capacity_kw: number }>,
  capacityKw: number,
  performanceRatio: number,
): { efficiencyAvg: number; performanceRatio: number } {
  if (readings.length === 0 || capacityKw <= 0) {
    return { efficiencyAvg: 0, performanceRatio: 1 };
  }

  let effSum = 0;
  let ratioSum = 0;
  let ratioCount = 0;

  for (const r of readings) {
    effSum += (r.power_output_kw / capacityKw) * 100;
    if (r.irradiance > 100) {
      const expected = (r.irradiance / 1000) * capacityKw * performanceRatio;
      if (expected > 0) {
        ratioSum += r.power_output_kw / expected;
        ratioCount++;
      }
    }
  }

  return {
    efficiencyAvg: effSum / readings.length,
    performanceRatio: ratioCount > 0 ? ratioSum / ratioCount : 1,
  };
}
