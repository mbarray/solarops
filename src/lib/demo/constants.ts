import type { Locale } from "@/lib/i18n/types";
import type { Alert, AlertSeverity } from "@/types";
import { moroccoCalendarDay } from "@/lib/solar/morocco-time";

/** Stable demo alert ids — same across serverless instances. */
export const DEMO_ALERT_ID = 1;
export const DEMO_ALERT_MIN = 5;
export const DEMO_ALERT_MAX = 8;

type DemoAlertTemplate = {
  id: number;
  station_id: number;
  station_name: string;
  severity: AlertSeverity;
  type: string;
  title: string;
  message: string;
  titleEn: string;
  messageEn: string;
};

/**
 * Fleet alert catalog (8 distinct cases). Count shown per day is 5–8
 * (deterministic from Morocco calendar day so the board does not flicker).
 */
export const DEMO_ALERT_TEMPLATES: DemoAlertTemplate[] = [
  {
    id: 1,
    station_id: 6,
    station_name: "Inezgane 01",
    severity: "warning",
    type: "low_output",
    title: "Production sous le seuil attendu",
    message:
      "Production 24 % sous la prévision aux heures de pointe d’irradiance — Inezgane 01.",
    titleEn: "Output below expected threshold",
    messageEn:
      "Output 24% below forecast during peak irradiance hours — Inezgane 01.",
  },
  {
    id: 2,
    station_id: 3,
    station_name: "Biougra 01",
    severity: "critical",
    type: "inverter_fault",
    title: "Défaut onduleur INV-02",
    message:
      "Onduleur INV-02 hors service (code E035) — perte estimée ~90 kW AC.",
    titleEn: "Inverter INV-02 fault",
    messageEn:
      "Inverter INV-02 offline (code E035) — estimated loss ~90 kW AC.",
  },
  {
    id: 3,
    station_id: 1,
    station_name: "Agadir 01",
    severity: "warning",
    type: "string_underperformance",
    title: "String sous-performante détectée",
    message:
      "MPPT-1 / String S3 à ~62 % de la médiane des strings voisines.",
    titleEn: "Underperforming string detected",
    messageEn:
      "MPPT-1 / String S3 at ~62% of the median of neighbouring strings.",
  },
  {
    id: 4,
    station_id: 9,
    station_name: "Tiznit 01",
    severity: "critical",
    type: "communication_loss",
    title: "Perte de communication SCADA",
    message:
      "Aucune télémétrie depuis 18 minutes — lien modem / routeur à vérifier.",
    titleEn: "SCADA communication loss",
    messageEn:
      "No telemetry for 18 minutes — modem / router link should be checked.",
  },
  {
    id: 5,
    station_id: 7,
    station_name: "Taroudant 01",
    severity: "info",
    type: "soiling",
    title: "Encrassement élevé estimé",
    message:
      "Indice d’encrassement ~18 % — nettoyage recommandé sous 14 jours.",
    titleEn: "High soiling estimated",
    messageEn:
      "Soiling index ~18% — cleaning recommended within 14 days.",
  },
  {
    id: 6,
    station_id: 4,
    station_name: "Dcheira 01",
    severity: "warning",
    type: "temperature",
    title: "Surchauffe armoire onduleur",
    message:
      "Température armoire 58 °C (seuil 52 °C) — ventilation à inspecter.",
    titleEn: "Inverter cabinet overheating",
    messageEn:
      "Cabinet temperature 58°C (threshold 52°C) — inspect ventilation.",
  },
  {
    id: 7,
    station_id: 2,
    station_name: "Aourir 01",
    severity: "warning",
    type: "grid_voltage",
    title: "Tension réseau hors bande",
    message:
      "Tension AC phase L2 à 253 V — risque de limitation onduleur.",
    titleEn: "Grid voltage out of band",
    messageEn:
      "AC phase L2 at 253 V — inverter curtailment risk.",
  },
  {
    id: 8,
    station_id: 8,
    station_name: "Temsia 01",
    severity: "info",
    type: "maintenance_due",
    title: "Maintenance préventive échue",
    message:
      "Dernière maintenance il y a plus de 180 jours — inspection planifiée suggérée.",
    titleEn: "Preventive maintenance overdue",
    messageEn:
      "Last maintenance over 180 days ago — scheduled inspection suggested.",
  },
];

/** @deprecated Prefer DEMO_ALERT_TEMPLATES[0] — kept for older imports. */
export const DEMO_ALERT = {
  station_id: DEMO_ALERT_TEMPLATES[0].station_id,
  severity: DEMO_ALERT_TEMPLATES[0].severity,
  type: DEMO_ALERT_TEMPLATES[0].type,
  title: DEMO_ALERT_TEMPLATES[0].title,
  message: DEMO_ALERT_TEMPLATES[0].message,
  status: "open" as const,
};

function moroccoDaySeed(now = new Date()): number {
  // YYYY-MM-DD → stable integer for the Casablanca calendar day
  const day = moroccoCalendarDay(now);
  const [y, m, d] = day.split("-").map(Number);
  return y * 10000 + m * 100 + d;
}

/** Deterministic count in [DEMO_ALERT_MIN, DEMO_ALERT_MAX] for the Morocco day. */
export function demoAlertCountForToday(now = new Date()): number {
  const seed = moroccoDaySeed(now);
  const span = DEMO_ALERT_MAX - DEMO_ALERT_MIN + 1;
  return DEMO_ALERT_MIN + (seed % span);
}

/** Which template ids are active today (stable within the Morocco day). */
export function demoAlertTemplateIdsForToday(now = new Date()): number[] {
  const count = demoAlertCountForToday(now);
  const seed = moroccoDaySeed(now);
  const ranked = DEMO_ALERT_TEMPLATES.map((t, index) => ({
    id: t.id,
    rank: (seed * 17 + index * 31) % 97,
  })).sort((a, b) => a.rank - b.rank || a.id - b.id);
  return ranked
    .slice(0, count)
    .map((r) => r.id)
    .sort((a, b) => a - b);
}

function hoursAgoIso(hours: number, baseMs = Date.now()): string {
  return new Date(baseMs - hours * 3600_000).toISOString();
}

export function buildDemoAlert(
  createdAt = new Date().toISOString(),
  templateId = DEMO_ALERT_ID,
): Alert {
  const template =
    DEMO_ALERT_TEMPLATES.find((t) => t.id === templateId) ??
    DEMO_ALERT_TEMPLATES[0];
  return {
    id: template.id,
    station_id: template.station_id,
    station_name: template.station_name,
    severity: template.severity,
    type: template.type,
    title: template.title,
    message: template.message,
    status: "open",
    created_at: createdAt,
    resolved_at: null,
    ticket_id: null,
  };
}

/** Build today's durable fleet (5–8 open alerts). */
export function buildDemoAlerts(now = new Date()): Alert[] {
  const baseMs = now.getTime();
  const ids = demoAlertTemplateIdsForToday(now);
  return ids.map((id, index) =>
    buildDemoAlert(hoursAgoIso(1 + index * 2.5 + (id % 3), baseMs), id),
  );
}

const DEMO_CLEANING = {
  fr: {
    title: "Nettoyage des panneaux — Biougra 01",
    description:
      "Planifier un nettoyage complet des modules pour récupérer la production perdue par encrassement.",
  },
  en: {
    title: "Panel cleaning — Biougra 01",
    description:
      "Schedule a full module wash to recover production lost to soiling.",
  },
};

const TEXT_PAIRS: Array<{ fr: string; en: string }> = [
  ...DEMO_ALERT_TEMPLATES.flatMap((t) => [
    { fr: t.title, en: t.titleEn },
    { fr: t.message, en: t.messageEn },
  ]),
  { fr: DEMO_CLEANING.fr.title, en: DEMO_CLEANING.en.title },
  { fr: DEMO_CLEANING.fr.description, en: DEMO_CLEANING.en.description },
  {
    fr: "Priorité haute : nettoyer Biougra 01 sous 7 jours.",
    en: "High priority: clean Biougra 01 within 7 days.",
  },
  { fr: "Suivi — ", en: "Follow-up — " },
  { fr: "Notes: ", en: "Notes: " },
];

/** Translate known demo FR/EN strings (and embedded fragments) to the active locale. */
export function localizeDemoText(
  value: string | null | undefined,
  locale: Locale,
): string | null | undefined {
  if (value == null) return value;
  let out = value;

  if (locale === "en") {
    out = out.replace(
      /^Nouveau ticket ouvert après clôture du ticket #(\d+) sur (.+)\.$/,
      "New ticket opened after closing ticket #$1 at $2.",
    );
  } else {
    out = out.replace(
      /^New ticket opened after closing ticket #(\d+) at (.+)\.$/,
      "Nouveau ticket ouvert après clôture du ticket #$1 sur $2.",
    );
  }

  for (const pair of TEXT_PAIRS) {
    if (locale === "en") {
      if (out.includes(pair.fr)) out = out.split(pair.fr).join(pair.en);
    } else if (out.includes(pair.en)) {
      out = out.split(pair.en).join(pair.fr);
    }
  }

  return out;
}

export function demoAlertCopy(locale: Locale) {
  const t = DEMO_ALERT_TEMPLATES[0];
  return locale === "en"
    ? { title: t.titleEn, message: t.messageEn }
    : { title: t.title, message: t.message };
}

export function demoCleaningCopy(locale: Locale) {
  return locale === "en" ? DEMO_CLEANING.en : DEMO_CLEANING.fr;
}
