import type {
  Alert,
  MaintenanceTicket,
  Station,
  StationSolarConfig,
  TicketPriority,
} from "@/types";
import type { Locale } from "@/lib/i18n/types";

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
  locale?: Locale;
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
  locale?: Locale;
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

function recId(stationId: number, key: string): string {
  return `${stationId}-${key}`;
}

function tr(locale: Locale, fr: string, en: string): string {
  return locale === "en" ? en : fr;
}

const CATEGORY_MATCH: Record<
  PreventiveRecommendation["category"],
  RegExp
> = {
  cleaning: /clean|nettoyage|panel|panneau|soiling|encrass|visual inspect|inspection visuelle/i,
  inverter: /inverter|ondul|string|mppt|diagnostic/i,
  inspection: /inspect|therm|trimestr|quarterly|électrique|electrical|safety/i,
  electrical: /tracker|électrique|electrical|lubr/i,
  structural: /hot.?spot|pid|structural|point chaud/i,
};

/** Find open/recent work that already covers an AI recommendation category. */
export function findCoveringTicket(
  stationTickets: MaintenanceTicket[],
  category: PreventiveRecommendation["category"],
  withinDays = 60,
): MaintenanceTicket | undefined {
  const pattern = CATEGORY_MATCH[category];
  const cutoff = Date.now() - withinDays * 24 * 60 * 60 * 1000;

  return stationTickets.find((ticket) => {
    if (ticket.status === "cancelled") return false;
    const text = `${ticket.title} ${ticket.description ?? ""}`;
    if (!pattern.test(text)) return false;
    if (!["completed", "cancelled"].includes(ticket.status)) return true;
    if (!ticket.completed_at) return false;
    return new Date(ticket.completed_at).getTime() >= cutoff;
  });
}

/** Open or recently completed work that already covers an AI recommendation. */
function isRecommendationCovered(
  stationTickets: MaintenanceTicket[],
  category: PreventiveRecommendation["category"],
  withinDays = 60,
): boolean {
  return Boolean(findCoveringTicket(stationTickets, category, withinDays));
}

export function analyzeStationPreventive(
  input: PreventiveAnalysisInput,
): StationPreventiveInsight {
  const {
    station,
    config,
    alerts,
    tickets,
    readingEfficiencyAvg,
    readingPerformanceRatio,
  } = input;
  const locale: Locale = input.locale ?? "fr";

  const factors: RiskFactor[] = [];
  let score = 0;

  // Prefer completed ops tickets (Blob) over seed SQLite dates — serverless
  // SQLite does not reliably keep last_maintenance_at across instances.
  const stationTicketsEarly = tickets.filter(
    (t) => Number(t.station_id) === Number(station.id),
  );
  const latestTicketService = stationTicketsEarly
    .filter((t) => t.status === "completed" && t.completed_at)
    .map((t) => t.completed_at as string)
    .sort()
    .at(-1);
  const effectiveLastMaint =
    [station.last_maintenance_at, latestTicketService]
      .filter((v): v is string => Boolean(v))
      .sort()
      .at(-1) ?? null;

  const sinceMaint = daysSince(effectiveLastMaint);
  if (sinceMaint != null) {
    if (sinceMaint > 180) {
      factors.push({
        label: tr(locale, "Maintenance en retard", "Maintenance overdue"),
        impact: 28,
        detail: tr(
          locale,
          `${sinceMaint} jours depuis la dernière intervention (cible ≤ 90)`,
          `${sinceMaint} days since last service (target ≤ 90)`,
        ),
      });
      score += 28;
    } else if (sinceMaint > 90) {
      factors.push({
        label: tr(locale, "Maintenance à planifier", "Maintenance due soon"),
        impact: 16,
        detail: tr(
          locale,
          `${sinceMaint} jours depuis la dernière intervention`,
          `${sinceMaint} days since last service`,
        ),
      });
      score += 16;
    }
  } else {
    factors.push({
      label: tr(locale, "Historique de maintenance inconnu", "Unknown maintenance history"),
      impact: 12,
      detail: tr(
        locale,
        "Aucune date de dernière maintenance enregistrée",
        "No last_maintenance_at recorded",
      ),
    });
    score += 12;
  }

  if (station.status === "degraded") {
    factors.push({
      label: tr(locale, "Fonctionnement dégradé", "Degraded operation"),
      impact: 22,
      detail: tr(
        locale,
        "Centrale dégradée — production sous le seuil sain",
        "Station flagged degraded — output below healthy baseline",
      ),
    });
    score += 22;
  }

  if (station.status === "offline") {
    factors.push({
      label: tr(locale, "Actif hors ligne", "Offline asset"),
      impact: 30,
      detail: tr(
        locale,
        "Aucune production — intervention corrective probable",
        "No production — corrective path likely required",
      ),
    });
    score += 30;
  }

  const health = config?.health_factor ?? 1;
  if (health > 0 && health < 0.85) {
    const impact = Math.round((1 - health) * 40);
    factors.push({
      label: tr(locale, "Facteur de santé centrale", "Plant health factor"),
      impact,
      detail: tr(
        locale,
        `Facteur de santé ${(health * 100).toFixed(0)} % (pertes onduleur/string)`,
        `Health factor ${(health * 100).toFixed(0)}% (inverter/string losses)`,
      ),
    });
    score += impact;
  }

  const soiling = config?.soiling_loss_pct ?? 3;
  if (soiling >= 5) {
    factors.push({
      label: tr(locale, "Encrassement élevé", "Soiling exposure"),
      impact: 14,
      detail: tr(
        locale,
        `${soiling} % de pertes par encrassement — poussière du bassin d’Agadir et vents de Chergui`,
        `${soiling}% soiling loss in model — Agadir basin dust & Chergui winds`,
      ),
    });
    score += 14;
  } else if (soiling >= 4) {
    factors.push({
      label: tr(locale, "Encrassement modéré", "Moderate soiling"),
      impact: 8,
      detail: tr(
        locale,
        `${soiling} % d’encrassement modélisé`,
        `${soiling}% modeled soiling`,
      ),
    });
    score += 8;
  }

  const degradation = config?.degradation_pct ?? 3;
  if (degradation >= 6) {
    factors.push({
      label: tr(locale, "Vieillissement modules", "Module aging"),
      impact: 10,
      detail: tr(
        locale,
        `${degradation} % de dégradation annuelle — vérifier les courbes I-V`,
        `${degradation}% annual degradation — verify IV curves on sample strings`,
      ),
    });
    score += 10;
  }

  if (station.efficiency > 0 && station.efficiency < 72) {
    factors.push({
      label: tr(locale, "Faible efficacité live", "Low live efficiency"),
      impact: 18,
      detail: tr(
        locale,
        `Efficacité actuelle ${station.efficiency.toFixed(1)} % vs cible parc ~85 %`,
        `Current efficiency ${station.efficiency.toFixed(1)}% vs fleet target ~85%`,
      ),
    });
    score += 18;
  }

  if (readingPerformanceRatio != null && readingPerformanceRatio < 0.82) {
    factors.push({
      label: tr(locale, "Sous-performance télémétrie", "Telemetry underperformance"),
      impact: 15,
      detail: tr(
        locale,
        `Ratio production/irradiance récent ${(readingPerformanceRatio * 100).toFixed(0)} % du PR attendu`,
        `Recent output/irradiance ratio ${(readingPerformanceRatio * 100).toFixed(0)}% of expected PR`,
      ),
    });
    score += 15;
  }

  if (readingEfficiencyAvg != null && readingEfficiencyAvg < 70) {
    factors.push({
      label: tr(locale, "Dérive de production", "Historical output drift"),
      impact: 12,
      detail: tr(
        locale,
        `Charge moyenne 24 h ${readingEfficiencyAvg.toFixed(1)} % de la capacité`,
        `24h average load ${readingEfficiencyAvg.toFixed(1)}% of capacity`,
      ),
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
      label: tr(locale, `Alerte ouverte : ${alert.type}`, `Open alert: ${alert.type}`),
      impact,
      detail: alert.title,
    });
    score += impact;
  }

  const stationTickets = stationTicketsEarly;
  const openPreventive = stationTickets.filter(
    (t) =>
      (t.type === "preventive" || t.type === "inspection") &&
      !["completed", "cancelled"].includes(t.status),
  );
  if (openPreventive.length > 0) {
    score = Math.max(0, score - 8);
    factors.push({
      label: tr(locale, "Travaux préventifs en cours", "Preventive work in flight"),
      impact: -8,
      detail: tr(
        locale,
        `${openPreventive.length} ticket(s) préventif(s) déjà planifié(s)`,
        `${openPreventive.length} open preventive ticket(s) already scheduled`,
      ),
    });
  }

  const recentService = stationTickets.some(
    (t) =>
      t.status === "completed" &&
      t.completed_at != null &&
      Date.now() - new Date(t.completed_at).getTime() < 45 * 24 * 60 * 60 * 1000,
  );
  if (recentService || (sinceMaint != null && sinceMaint <= 14)) {
    score = Math.max(0, score - 18);
    factors.push({
      label: tr(locale, "Intervention récente", "Recent service completed"),
      impact: -18,
      detail: tr(
        locale,
        "Maintenance clôturée récemment — risque préventif réduit",
        "Maintenance recently completed — preventive risk reduced",
      ),
    });
  }

  score = Math.min(100, Math.max(0, score));

  const recommendations: PreventiveRecommendation[] = [];

  if (
    (soiling >= 4 || sinceMaint == null || sinceMaint > 120) &&
    !isRecommendationCovered(stationTickets, "cleaning")
  ) {
    recommendations.push({
      id: recId(station.id, "panel-cleaning"),
      title: tr(
        locale,
        "Nettoyage préventif des panneaux & inspection visuelle",
        "Preventive panel cleaning & visual inspection",
      ),
      description: tr(
        locale,
        "Retirer poussière et pollen ; inspecter supports et câblage au niveau des combineurs. Gain typique 3–7 % en saison Souss-Massa.",
        "Remove dust and pollen buildup; inspect mounts and wiring at combiner level. Typical yield recovery 3–7% in Souss-Massa season.",
      ),
      priority: soiling >= 5 ? "high" : "medium",
      suggested_days: 14,
      category: "cleaning",
    });
  }

  if (
    (station.status === "degraded" || health < 0.85) &&
    !isRecommendationCovered(stationTickets, "inverter")
  ) {
    recommendations.push({
      id: recId(station.id, "inverter-diagnostic"),
      title: tr(
        locale,
        "Diagnostic préventif onduleurs & strings",
        "Inverter & string diagnostic (preventive)",
      ),
      description: tr(
        locale,
        "Télécharger les journaux, comparer les trackers MPPT, mesurer I-V sur les secteurs les plus faibles avant escalade.",
        "Download event logs, compare MPPT trackers, measure string I-V on lowest-performing sectors before fault escalates.",
      ),
      priority: health < 0.78 ? "high" : "medium",
      suggested_days: 7,
      category: "inverter",
    });
  }

  if (
    sinceMaint != null &&
    sinceMaint > 90 &&
    !isRecommendationCovered(stationTickets, "inspection")
  ) {
    recommendations.push({
      id: recId(station.id, "quarterly-inspection"),
      title: tr(
        locale,
        "Contrôle électrique trimestriel & scan thermique",
        "Quarterly electrical safety & thermal scan",
      ),
      description: tr(
        locale,
        "Contrôle de couple DC, thermographie IR modules/combineurs, continuité de mise à la terre.",
        "Torque checks on DC terminals, IR thermography on modules and combiners, verify grounding continuity.",
      ),
      priority: sinceMaint > 180 ? "high" : "medium",
      suggested_days: 21,
      category: "inspection",
    });
  }

  const hotSpot = openAlerts.some(
    (a) => a.type.includes("hot") || a.type.includes("panel"),
  );
  if (hotSpot) {
    recommendations.push({
      id: recId(station.id, "hotspot-followup"),
      title: tr(
        locale,
        "Suivi points chauds & mitigation PID",
        "Hot-spot & PID mitigation follow-up",
      ),
      description: tr(
        locale,
        "Rescanner les rangées signalées en IR ; isoler les strings concernés et planifier le remplacement si ΔT > 10 °C.",
        "Re-scan flagged rows with handheld IR camera; isolate affected strings and plan module replacement if ΔT > 10°C.",
      ),
      priority: "high",
      suggested_days: 5,
      category: "structural",
    });
  }

  if (config?.tracking_type === "single_axis") {
    recommendations.push({
      id: recId(station.id, "tracker-lubrication"),
      title: tr(
        locale,
        "Entretien préventif trackers mono-axe",
        "Single-axis tracker preventive service",
      ),
      description: tr(
        locale,
        "Vérifier lubrification des réducteurs, limites de stow et erreur de suivi vs GHI — un mauvais alignement coûte 2–4 %/an.",
        "Verify slew drive lubrication, stow limits, and tracking error vs GHI — misalignment causes 2–4% annual loss.",
      ),
      priority: "medium",
      suggested_days: 30,
      category: "electrical",
    });
  }

  if (recommendations.length === 0 && score >= 20) {
    recommendations.push({
      id: recId(station.id, "baseline-audit"),
      title: tr(locale, "Audit de performance de base", "Baseline performance audit"),
      description: tr(
        locale,
        "Comparer énergie attendue vs réelle ; mettre à jour le PR et le facteur de santé dans le registre actifs.",
        "Compare expected vs actual daily energy; update performance ratio and health factor in asset register.",
      ),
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
  locale: Locale = "fr",
): string {
  if (stations.length === 0) {
    return locale === "fr"
      ? "Aucune centrale dans le parc."
      : "No stations in fleet.";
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

export function dataSourcesForLocale(locale: Locale): string[] {
  if (locale === "en") {
    return [
      "station telemetry (48h)",
      "open alerts",
      "maintenance history",
      "PV plant config (PR, soiling, health)",
    ];
  }
  return [
    "télémétrie centrale (48 h)",
    "alertes ouvertes",
    "historique de maintenance",
    "config PV (PR, encrassement, santé)",
  ];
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
