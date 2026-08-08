import type { Locale } from "@/lib/i18n/types";
import type { StationPreventiveInsight } from "@/lib/ai/preventive-maintenance";

export function buildStationAiSummary(
  insight: StationPreventiveInsight,
  locale: Locale = "fr",
): string {
  const top = insight.factors[0];
  const rec = insight.recommendations[0];

  const levelFr: Record<string, string> = {
    low: "faible",
    medium: "moyen",
    high: "élevé",
    critical: "critique",
  };
  const levelEn: Record<string, string> = {
    low: "low",
    medium: "medium",
    high: "high",
    critical: "critical",
  };

  if (locale === "en") {
    if (insight.risk_level === "low") {
      return `${insight.station_name} is within normal preventive thresholds. Continue routine monitoring.`;
    }
    const driver = top ? `${top.label} (${top.detail})` : "operational drift";
    const action = rec ? `Suggested action: ${rec.title}.` : "";
    return `Risk score ${insight.risk_score}/100 (${levelEn[insight.risk_level]}). Main driver: ${driver}. ${action}`;
  }

  if (insight.risk_level === "low") {
    return `${insight.station_name} : seuils préventifs normaux. Poursuivre la surveillance de routine.`;
  }
  const driver = top ? `${top.label} — ${top.detail}` : "dérive opérationnelle";
  const action = rec ? `Action suggérée : ${rec.title}.` : "";
  return `Score ${insight.risk_score}/100 (${levelFr[insight.risk_level]}). Facteur principal : ${driver}. ${action}`;
}
