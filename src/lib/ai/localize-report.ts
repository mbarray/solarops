import {
  buildFleetSummary,
  dataSourcesForLocale,
  type PreventiveMaintenanceReport,
} from "@/lib/ai/preventive-maintenance";
import { buildStationAiSummary } from "@/lib/ai/station-summary";
import { localizeDemoText } from "@/lib/demo/constants";
import type { Locale } from "@/lib/i18n/types";

/** Static FR ↔ EN pairs used by the preventive engine (labels + titles). */
const STATIC_PAIRS: Array<{ fr: string; en: string }> = [
  { fr: "Maintenance en retard", en: "Maintenance overdue" },
  { fr: "Maintenance à planifier", en: "Maintenance due soon" },
  { fr: "Historique de maintenance inconnu", en: "Unknown maintenance history" },
  { fr: "Fonctionnement dégradé", en: "Degraded operation" },
  { fr: "Actif hors ligne", en: "Offline asset" },
  { fr: "Facteur de santé centrale", en: "Plant health factor" },
  { fr: "Encrassement élevé", en: "Soiling exposure" },
  { fr: "Encrassement modéré", en: "Moderate soiling" },
  { fr: "Vieillissement modules", en: "Module aging" },
  { fr: "Faible efficacité live", en: "Low live efficiency" },
  { fr: "Sous-performance télémétrie", en: "Telemetry underperformance" },
  { fr: "Dérive de production", en: "Historical output drift" },
  { fr: "Travaux préventifs en cours", en: "Preventive work in flight" },
  { fr: "Intervention récente", en: "Recent service completed" },
  {
    fr: "Aucune date de dernière maintenance enregistrée",
    en: "No last_maintenance_at recorded",
  },
  {
    fr: "Centrale dégradée — production sous le seuil sain",
    en: "Station flagged degraded — output below healthy baseline",
  },
  {
    fr: "Aucune production — intervention corrective probable",
    en: "No production — corrective path likely required",
  },
  {
    fr: "Maintenance clôturée récemment — risque préventif réduit",
    en: "Maintenance recently completed — preventive risk reduced",
  },
  {
    fr: "Nettoyage préventif des panneaux & inspection visuelle",
    en: "Preventive panel cleaning & visual inspection",
  },
  {
    fr: "Retirer poussière et pollen ; inspecter supports et câblage au niveau des combineurs. Gain typique 3–7 % en saison Souss-Massa.",
    en: "Remove dust and pollen buildup; inspect mounts and wiring at combiner level. Typical yield recovery 3–7% in Souss-Massa season.",
  },
  {
    fr: "Diagnostic préventif onduleurs & strings",
    en: "Inverter & string diagnostic (preventive)",
  },
  {
    fr: "Télécharger les journaux, comparer les trackers MPPT, mesurer I-V sur les secteurs les plus faibles avant escalade.",
    en: "Download event logs, compare MPPT trackers, measure string I-V on lowest-performing sectors before fault escalates.",
  },
  {
    fr: "Contrôle électrique trimestriel & scan thermique",
    en: "Quarterly electrical safety & thermal scan",
  },
  {
    fr: "Contrôle de couple DC, thermographie IR modules/combineurs, continuité de mise à la terre.",
    en: "Torque checks on DC terminals, IR thermography on modules and combiners, verify grounding continuity.",
  },
  {
    fr: "Suivi points chauds & mitigation PID",
    en: "Hot-spot & PID mitigation follow-up",
  },
  {
    fr: "Rescanner les rangées signalées en IR ; isoler les strings concernés et planifier le remplacement si ΔT > 10 °C.",
    en: "Re-scan flagged rows with handheld IR camera; isolate affected strings and plan module replacement if ΔT > 10°C.",
  },
  {
    fr: "Entretien préventif trackers mono-axe",
    en: "Single-axis tracker preventive service",
  },
  {
    fr: "Vérifier lubrification des réducteurs, limites de stow et erreur de suivi vs GHI — un mauvais alignement coûte 2–4 %/an.",
    en: "Verify slew drive lubrication, stow limits, and tracking error vs GHI — misalignment causes 2–4% annual loss.",
  },
  { fr: "Audit de performance de base", en: "Baseline performance audit" },
  {
    fr: "Comparer énergie attendue vs réelle ; mettre à jour le PR et le facteur de santé dans le registre actifs.",
    en: "Compare expected vs actual daily energy; update performance ratio and health factor in asset register.",
  },
  { fr: "Encrassement panneau", en: "Panel soiling" },
  { fr: "Efficacité dégradée", en: "Degraded efficiency" },
  {
    fr: "Dernier nettoyage il y a plus de 180 jours — pertes estimées élevées.",
    en: "Last cleaning over 180 days ago — high estimated losses.",
  },
  {
    fr: "Efficacité actuelle ~76 % vs cible parc.",
    en: "Current efficiency ~76% vs fleet target.",
  },
  {
    fr: "Nettoyage des panneaux — Biougra 01",
    en: "Panel cleaning — Biougra 01",
  },
  {
    fr: "Planifier un nettoyage complet des modules pour récupérer la production perdue par encrassement.",
    en: "Schedule a full module wash to recover production lost to soiling.",
  },
  {
    fr: "Priorité haute : nettoyer Biougra 01 sous 7 jours.",
    en: "High priority: clean Biougra 01 within 7 days.",
  },
  {
    fr: "Scénario démo : une seule recommandation IA (nettoyage Biougra 01) et une alerte ouverte (Inezgane 01).",
    en: "Demo scenario: one AI recommendation (Biougra 01 cleaning) and one open alert (Inezgane 01).",
  },
];

type Pattern = {
  fr: RegExp;
  en: RegExp;
  toFr: (m: RegExpMatchArray) => string;
  toEn: (m: RegExpMatchArray) => string;
};

const PATTERNS: Pattern[] = [
  {
    fr: /^(\d+) jours depuis la dernière intervention \(cible ≤ 90\)$/,
    en: /^(\d+) days since last service \(target ≤ 90\)$/,
    toFr: (m) =>
      `${m[1]} jours depuis la dernière intervention (cible ≤ 90)`,
    toEn: (m) => `${m[1]} days since last service (target ≤ 90)`,
  },
  {
    fr: /^(\d+) jours depuis la dernière intervention$/,
    en: /^(\d+) days since last service$/,
    toFr: (m) => `${m[1]} jours depuis la dernière intervention`,
    toEn: (m) => `${m[1]} days since last service`,
  },
  {
    fr: /^Facteur de santé (\d+) % \(pertes onduleur\/string\)$/,
    en: /^Health factor (\d+)% \(inverter\/string losses\)$/,
    toFr: (m) => `Facteur de santé ${m[1]} % (pertes onduleur/string)`,
    toEn: (m) => `Health factor ${m[1]}% (inverter/string losses)`,
  },
  {
    fr: /^([\d.]+) % de pertes par encrassement — poussière du bassin d’Agadir et vents de Chergui$/,
    en: /^([\d.]+)% soiling loss in model — Agadir basin dust & Chergui winds$/,
    toFr: (m) =>
      `${m[1]} % de pertes par encrassement — poussière du bassin d’Agadir et vents de Chergui`,
    toEn: (m) =>
      `${m[1]}% soiling loss in model — Agadir basin dust & Chergui winds`,
  },
  {
    fr: /^([\d.]+) % d’encrassement modélisé$/,
    en: /^([\d.]+)% modeled soiling$/,
    toFr: (m) => `${m[1]} % d’encrassement modélisé`,
    toEn: (m) => `${m[1]}% modeled soiling`,
  },
  {
    fr: /^([\d.]+) % de dégradation annuelle — vérifier les courbes I-V$/,
    en: /^([\d.]+)% annual degradation — verify IV curves on sample strings$/,
    toFr: (m) =>
      `${m[1]} % de dégradation annuelle — vérifier les courbes I-V`,
    toEn: (m) =>
      `${m[1]}% annual degradation — verify IV curves on sample strings`,
  },
  {
    fr: /^Efficacité actuelle ([\d.]+) % vs cible parc ~85 %$/,
    en: /^Current efficiency ([\d.]+)% vs fleet target ~85%$/,
    toFr: (m) => `Efficacité actuelle ${m[1]} % vs cible parc ~85 %`,
    toEn: (m) => `Current efficiency ${m[1]}% vs fleet target ~85%`,
  },
  {
    fr: /^Ratio production\/irradiance récent (\d+) % du PR attendu$/,
    en: /^Recent output\/irradiance ratio (\d+)% of expected PR$/,
    toFr: (m) =>
      `Ratio production/irradiance récent ${m[1]} % du PR attendu`,
    toEn: (m) => `Recent output/irradiance ratio ${m[1]}% of expected PR`,
  },
  {
    fr: /^Charge moyenne 24 h ([\d.]+) % de la capacité$/,
    en: /^24h average load ([\d.]+)% of capacity$/,
    toFr: (m) => `Charge moyenne 24 h ${m[1]} % de la capacité`,
    toEn: (m) => `24h average load ${m[1]}% of capacity`,
  },
  {
    fr: /^(\d+) ticket\(s\) préventif\(s\) déjà planifié\(s\)$/,
    en: /^(\d+) open preventive ticket\(s\) already scheduled$/,
    toFr: (m) => `${m[1]} ticket(s) préventif(s) déjà planifié(s)`,
    toEn: (m) => `${m[1]} open preventive ticket(s) already scheduled`,
  },
  {
    fr: /^Alerte ouverte : (.+)$/,
    en: /^Open alert: (.+)$/,
    toFr: (m) => `Alerte ouverte : ${m[1]}`,
    toEn: (m) => `Open alert: ${m[1]}`,
  },
];

function applyStaticPairs(value: string, locale: Locale): string {
  let out = value;
  for (const pair of STATIC_PAIRS) {
    if (locale === "en") {
      if (out.includes(pair.fr)) out = out.split(pair.fr).join(pair.en);
    } else if (out.includes(pair.en)) {
      out = out.split(pair.en).join(pair.fr);
    }
  }
  return out;
}

function applyPatterns(value: string, locale: Locale): string {
  for (const p of PATTERNS) {
    const mFr = value.match(p.fr);
    if (mFr) return locale === "en" ? p.toEn(mFr) : p.toFr(mFr);
    const mEn = value.match(p.en);
    if (mEn) return locale === "en" ? p.toEn(mEn) : p.toFr(mEn);
  }
  return value;
}

/** Translate AI copy without changing any numeric calculation inputs. */
export function localizeAiFragment(
  value: string | null | undefined,
  locale: Locale,
): string {
  if (value == null) return "";
  let out = localizeDemoText(value, locale) ?? value;
  out = applyPatterns(out, locale);
  out = applyStaticPairs(out, locale);
  return out;
}

/**
 * Re-label an existing preventive report for another UI language.
 * Keeps risk_score, risk_level, impacts, priorities, and recommendation ids identical.
 */
export function localizePreventiveReport(
  report: PreventiveMaintenanceReport,
  locale: Locale,
): PreventiveMaintenanceReport {
  if ((report.locale ?? "fr") === locale) return report;

  const stations = report.stations.map((station) => {
    const factors = station.factors.map((factor) => ({
      ...factor,
      label: localizeAiFragment(factor.label, locale),
      detail: localizeAiFragment(factor.detail, locale),
    }));
    const recommendations = station.recommendations.map((rec) => ({
      ...rec,
      title: localizeAiFragment(rec.title, locale),
      description: localizeAiFragment(rec.description, locale),
    }));
    const next = {
      ...station,
      factors,
      recommendations,
    };
    return {
      ...next,
      ai_summary: buildStationAiSummary(next, locale),
    };
  });

  return {
    ...report,
    locale,
    // Drop LLM prose so language switch does not invent a new summary.
    model: report.model.replace(/\+llm$/, ""),
    fleet_summary: buildFleetSummary(stations, locale),
    data_sources: dataSourcesForLocale(locale),
    stations,
  };
}
