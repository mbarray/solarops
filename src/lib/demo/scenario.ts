import type { PreventiveMaintenanceReport } from "@/lib/ai/preventive-maintenance";
import {
  buildDemoAlert,
  buildDemoAlerts,
  DEMO_ALERT,
  DEMO_ALERT_ID,
  DEMO_ALERT_MIN,
} from "@/lib/demo/constants";
import { getDb } from "@/lib/db/index";
import {
  loadOpsState,
  saveOpsState,
  withOpsState,
  type OpsState,
} from "@/lib/db/ops-store";
import type { Locale } from "@/lib/i18n/types";
import type { Alert } from "@/types";

export {
  DEMO_ALERT,
  DEMO_ALERT_ID,
  buildDemoAlert,
  buildDemoAlerts,
};

function invalidatePreventiveReports() {
  getDb().prepare("DELETE FROM preventive_ai_reports").run();
}

/** One AI preventive recommendation (Biougra 01 cleaning). */
export function buildDemoPreventiveReport(
  locale: Locale = "fr",
): PreventiveMaintenanceReport {
  const fr = locale !== "en";
  return {
    generated_at: new Date().toISOString(),
    model: "solarops-demo-fleet-alerts",
    locale,
    fleet_summary: fr
      ? "Scénario démo : une recommandation IA (nettoyage Biougra 01) et une flotte d’alertes ouvertes sur le parc."
      : "Demo scenario: one AI recommendation (Biougra 01 cleaning) and a fleet of open alerts across the park.",
    data_sources: fr
      ? ["Télémétrie", "Météo", "Historique maintenance"]
      : ["Telemetry", "Weather", "Maintenance history"],
    stations: [
      {
        station_id: 3,
        station_name: "Biougra 01",
        risk_score: 78,
        risk_level: "critical",
        factors: [
          {
            label: fr ? "Encrassement panneau" : "Panel soiling",
            impact: 32,
            detail: fr
              ? "Dernier nettoyage il y a plus de 180 jours — pertes estimées élevées."
              : "Last cleaning over 180 days ago — high estimated losses.",
          },
          {
            label: fr ? "Efficacité dégradée" : "Degraded efficiency",
            impact: 24,
            detail: fr
              ? "Efficacité actuelle ~76 % vs cible parc."
              : "Current efficiency ~76% vs fleet target.",
          },
        ],
        recommendations: [
          {
            id: "biougra-01-cleaning",
            title: fr
              ? "Nettoyage des panneaux — Biougra 01"
              : "Panel cleaning — Biougra 01",
            description: fr
              ? "Planifier un nettoyage complet des modules pour récupérer la production perdue par encrassement."
              : "Schedule a full module wash to recover production lost to soiling.",
            priority: "high",
            suggested_days: 7,
            category: "cleaning",
          },
        ],
        ai_summary: fr
          ? "Priorité haute : nettoyer Biougra 01 sous 7 jours."
          : "High priority: clean Biougra 01 within 7 days.",
      },
    ],
  };
}

function syncSqliteAlerts(alerts: Alert[]) {
  const db = getDb();
  db.exec("DELETE FROM alerts");
  const insert = db.prepare(
    `INSERT INTO alerts (id, station_id, severity, type, title, message, status, created_at, resolved_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const alert of alerts) {
    insert.run(
      alert.id,
      alert.station_id,
      alert.severity,
      alert.type,
      alert.title,
      alert.message,
      alert.status,
      alert.created_at,
      alert.resolved_at,
    );
  }
}

/** Apply ticket/status overrides onto a freshly built fleet. */
export function mergeAlertOverrides(
  fleet: Alert[],
  state: OpsState,
): Alert[] {
  const overrides = state.alertOverrides ?? {};
  return fleet.map((alert) => {
    const override = overrides[String(alert.id)];
    if (!override) return alert;
    return {
      ...alert,
      status: override.status,
      resolved_at: override.resolved_at ?? alert.resolved_at,
      ticket_id: override.ticket_id ?? alert.ticket_id ?? null,
    };
  });
}

export function listDemoAlerts(state: OpsState): Alert[] {
  if (Array.isArray(state.demoAlerts) && state.demoAlerts.length > 0) {
    return state.demoAlerts.map((a) => ({ ...a }));
  }
  if (state.demoAlert) return [{ ...state.demoAlert }];
  return [];
}

export function writeDemoAlertFleet(state: OpsState, alerts: Alert[]) {
  state.demoAlerts = alerts.map((a) => ({ ...a }));
  state.demoAlert = alerts[0] ? { ...alerts[0] } : null;
  state.alertsCleared = false;
}

export function buildEmptyDemoOpsState(
  report?: PreventiveMaintenanceReport,
  alerts?: Alert[],
): OpsState {
  const fleet = alerts ?? buildDemoAlerts();
  return {
    version: 1,
    tickets: [],
    tasks: [],
    nextTicketId: 1,
    nextTaskId: 1,
    alertOverrides: {},
    demoMode: true,
    preventiveReport: report ?? buildDemoPreventiveReport("fr"),
    demoAlerts: fleet,
    demoAlert: fleet[0] ?? null,
    alertsCleared: false,
  };
}

/** Wipe every alert, ticket, task, and AI demo case — empty ops board. */
export async function clearAllOpsWork(): Promise<OpsState> {
  const db = getDb();
  db.exec("DELETE FROM technician_tasks");
  db.exec("DELETE FROM maintenance_tickets");
  db.exec("DELETE FROM alerts");
  invalidatePreventiveReports();

  const ops: OpsState = {
    version: 1,
    tickets: [],
    tasks: [],
    nextTicketId: 1,
    nextTaskId: 1,
    alertOverrides: {},
    demoMode: false,
    preventiveReport: null,
    demoAlerts: null,
    demoAlert: null,
    alertsCleared: true,
  };
  await saveOpsState(ops);
  await loadOpsState();
  return ops;
}

/** Wipe tickets/tasks/alerts and leave a 5–8 alert fleet + one AI case. */
export async function resetDemoScenario(locale: Locale = "fr"): Promise<{
  alertId: number;
  alertIds: number[];
  report: PreventiveMaintenanceReport;
  ops: OpsState;
}> {
  const db = getDb();
  const report = buildDemoPreventiveReport(locale);
  const fleet = buildDemoAlerts();

  db.exec("DELETE FROM technician_tasks");
  db.exec("DELETE FROM maintenance_tickets");
  invalidatePreventiveReports();
  syncSqliteAlerts(fleet);

  db.prepare(
    `INSERT INTO preventive_ai_reports (report_json, model, generated_at) VALUES (?, ?, ?)`,
  ).run(JSON.stringify(report), report.model, report.generated_at);

  const ops = buildEmptyDemoOpsState(report, fleet);
  await saveOpsState(ops);
  await loadOpsState();

  return {
    alertId: fleet[0]?.id ?? DEMO_ALERT_ID,
    alertIds: fleet.map((a) => a.id),
    report,
    ops,
  };
}

/**
 * Optional: rebuild the durable alert fleet (admin / demo reset only).
 * Does nothing when ops were intentionally cleared.
 */
export async function ensureDemoAlertFleet(): Promise<Alert[]> {
  const current = await loadOpsState();
  if (current.alertsCleared) {
    return [];
  }
  const existingNow = listDemoAlerts(current);
  if (
    existingNow.filter((a) => a.status !== "resolved").length >= DEMO_ALERT_MIN
  ) {
    return existingNow;
  }

  return withOpsState((state) => {
    if (state.alertsCleared) return [];

    const existing = listDemoAlerts(state);
    const openOrActive = existing.filter((a) => a.status !== "resolved");
    if (openOrActive.length >= DEMO_ALERT_MIN) {
      return existing;
    }

    const fleet = mergeAlertOverrides(buildDemoAlerts(), state);
    const byId = new Map(fleet.map((a) => [Number(a.id), a]));
    for (const alert of existing) {
      if (alert.status === "resolved") continue;
      const currentAlert = byId.get(Number(alert.id));
      if (!currentAlert) {
        byId.set(Number(alert.id), alert);
      } else if (alert.ticket_id) {
        byId.set(Number(alert.id), {
          ...currentAlert,
          status: alert.status,
          resolved_at: alert.resolved_at,
          ticket_id: alert.ticket_id,
          created_at: alert.created_at,
        });
      }
    }

    const next = Array.from(byId.values()).sort((a, b) => a.id - b.id);
    state.demoMode = true;
    if (!state.preventiveReport) {
      state.preventiveReport = buildDemoPreventiveReport("fr");
    }
    writeDemoAlertFleet(state, next);
    try {
      syncSqliteAlerts(next);
    } catch {
      // Blob remains authoritative on Vercel.
    }
    return next;
  });
}
