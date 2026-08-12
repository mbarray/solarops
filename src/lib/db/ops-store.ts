import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import {
  durableBlobConfigured,
  durableStoreConfigured,
  forceLocalBlobFallback,
  isBlobUnavailableError,
} from "@/lib/db/blob-durable";
import { getDb } from "@/lib/db/index";
import { getCachedDirectory } from "@/lib/db/directory-store";
import {
  readSecondaryDocument,
  secondaryDurableConfigured,
  writeSecondaryDocument,
} from "@/lib/db/secondary-durable";
import type { PreventiveMaintenanceReport } from "@/lib/ai/preventive-maintenance";
import type {
  Alert,
  AlertStatus,
  MaintenanceTicket,
  TechnicianTask,
} from "@/types";

const OPS_PATH = "ops/assignments.json";
const OPS_REDIS_KEY = "solarops_ops_assignments";
const MAX_SAVE_ATTEMPTS = 8;

export type AlertOverride = {
  status: AlertStatus;
  resolved_at?: string | null;
  ticket_id?: number | null;
};

export type OpsState = {
  version: 1;
  tickets: MaintenanceTicket[];
  tasks: TechnicianTask[];
  nextTicketId: number;
  nextTaskId: number;
  /** Durable alert status — SQLite alerts reset on each serverless cold start. */
  alertOverrides: Record<string, AlertOverride>;
  /** When true, UI shows the demo AI report + durable alert fleet. */
  demoMode?: boolean;
  /** Durable AI report so demo / serverless cold starts keep one case. */
  preventiveReport?: PreventiveMaintenanceReport | null;
  /**
   * Durable demo alert fleet (full rows). Survives Vercel cold starts where
   * SQLite is re-seeded. Prefer this over legacy `demoAlert`.
   */
  demoAlerts?: Alert[] | null;
  /**
   * Legacy single demo alert — migrated into `demoAlerts` on load.
   * @deprecated
   */
  demoAlert?: Alert | null;
  /** When true, skip auto-heal of the alert fleet (after clear-all). */
  alertsCleared?: boolean;
};

type LoadedOps = {
  state: OpsState;
  /** Undefined when the blob does not exist yet (first write has no ifMatch). */
  etag: string | undefined;
};

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function blobEnabled(): boolean {
  return durableBlobConfigured();
}

function secondaryEnabled(): boolean {
  return secondaryDurableConfigured();
}

/** In-memory fallback when durable backends are unavailable (local single-process). */
let memoryState: OpsState | null = null;
let secondaryDocVersion: number | undefined;

async function streamToText(stream: ReadableStream): Promise<string> {
  return new Response(stream).text();
}

/**
 * Blob get() returns weak ETags (`W/"…"`). ifMatch only accepts the strong form.
 */
function strongEtag(etag: string | undefined): string | undefined {
  if (!etag) return undefined;
  return etag.startsWith("W/") ? etag.slice(2) : etag;
}

function stationName(stationId: number): string | undefined {
  const cached = getCachedDirectory();
  if (cached) {
    return cached.stations.find((s) => Number(s.id) === Number(stationId))
      ?.name;
  }
  const db = getDb();
  const row = db
    .prepare("SELECT name FROM stations WHERE id = ?")
    .get(stationId) as { name: string } | undefined;
  return row?.name;
}

function normalizeAlert(alert: Alert): Alert {
  return {
    ...alert,
    id: Number(alert.id),
    station_id: Number(alert.station_id),
    ticket_id: alert.ticket_id ? Number(alert.ticket_id) : null,
  };
}

function normalizeDemoAlerts(parsed: OpsState): Alert[] | null {
  if (parsed.demoAlerts === null) return null;
  if (Array.isArray(parsed.demoAlerts) && parsed.demoAlerts.length > 0) {
    return parsed.demoAlerts.map(normalizeAlert);
  }
  if (parsed.demoAlert) {
    return [normalizeAlert(parsed.demoAlert)];
  }
  return parsed.demoAlerts ?? null;
}

function normalizeState(parsed: OpsState): OpsState {
  const demoAlerts = normalizeDemoAlerts(parsed);
  return {
    version: 1,
    tickets: (parsed.tickets ?? []).map((ticket) => ({
      ...ticket,
      id: Number(ticket.id),
      station_id: Number(ticket.station_id),
      assigned_at: ticket.assigned_at ?? null,
    })),
    tasks: (parsed.tasks ?? []).map((task) => ({
      ...task,
      id: Number(task.id),
      ticket_id: Number(task.ticket_id),
    })),
    nextTicketId: Number(parsed.nextTicketId) || 1,
    nextTaskId: Number(parsed.nextTaskId) || 1,
    alertOverrides: parsed.alertOverrides ?? {},
    demoMode: Boolean(parsed.demoMode),
    preventiveReport: parsed.preventiveReport ?? null,
    demoAlerts,
    demoAlert: demoAlerts?.[0] ?? null,
    alertsCleared: Boolean(parsed.alertsCleared),
  };
}

/** Bootstrap durable ops from local SQLite seed (unassigned tickets, no tasks). */
export function buildOpsStateFromSqlite(): OpsState {
  const db = getDb();
  const tickets = toPlain(
    db
      .prepare(
        `SELECT t.*, s.name as station_name FROM maintenance_tickets t
         JOIN stations s ON s.id = t.station_id
         ORDER BY t.id ASC`,
      )
      .all() as MaintenanceTicket[],
  ).map((ticket) => ({
    ...ticket,
    id: Number(ticket.id),
    station_id: Number(ticket.station_id),
    assigned_to: null,
    scheduled_date: null,
    status:
      ticket.status === "completed" || ticket.status === "cancelled"
        ? ticket.status
        : ("open" as const),
  }));

  const maxId = tickets.reduce((max, t) => Math.max(max, t.id), 0);

  return {
    version: 1,
    tickets,
    tasks: [],
    nextTicketId: maxId + 1,
    nextTaskId: 1,
    alertOverrides: {},
    demoMode: false,
    preventiveReport: null,
    demoAlerts: null,
    demoAlert: null,
    alertsCleared: false,
  };
}

function linkedTasks(state: OpsState, ticketId: number) {
  const id = Number(ticketId);
  return state.tasks.filter((task) => Number(task.ticket_id) === id);
}

function openFollowUpTicket(state: OpsState, closed: MaintenanceTicket) {
  if (state.alertsCleared) return;
  const alreadyOpen = state.tickets.some(
    (t) =>
      Number(t.station_id) === Number(closed.station_id) &&
      !["completed", "cancelled"].includes(t.status) &&
      Number(t.id) !== Number(closed.id),
  );
  if (alreadyOpen) return;

  const id = state.nextTicketId++;
  const station = closed.station_name ?? `station #${closed.station_id}`;
  state.tickets.push(
    enrichTicketStation({
      id,
      station_id: Number(closed.station_id),
      title: `Suivi — ${closed.title}`,
      description: `Nouveau ticket ouvert après clôture du ticket #${closed.id} sur ${station}.`,
      priority: closed.priority === "critical" ? "high" : "medium",
      status: "open",
      type: closed.type === "corrective" ? "inspection" : closed.type,
      assigned_to: null,
      scheduled_date: null,
      assigned_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
      station_name: closed.station_name,
    }),
  );
}

/**
 * Derive ticket status from linked tasks. Returns true if state changed.
 * Heals lost writes where a task was completed but the ticket stayed scheduled.
 */
export function reconcileTicketTaskSync(state: OpsState): boolean {
  let changed = false;
  const now = new Date().toISOString();

  for (const ticket of state.tickets) {
    if (ticket.status === "cancelled") continue;

    const linked = linkedTasks(state, ticket.id);

    // Orphan "scheduled" tickets with no assignee/tasks came from bulk
    // schedule without a technician — demote back to open.
    if (
      linked.length === 0 &&
      ticket.status === "scheduled" &&
      !ticket.assigned_to
    ) {
      ticket.status = "open";
      ticket.scheduled_date = null;
      changed = true;
      continue;
    }

    if (linked.length === 0) continue;

    const allCompleted = linked.every((task) => task.status === "completed");
    const anyInProgress = linked.some((task) => task.status === "in_progress");

    if (allCompleted) {
      if (ticket.status !== "completed") {
        ticket.status = "completed";
        ticket.completed_at = ticket.completed_at ?? now;
        if (!state.alertsCleared) {
          openFollowUpTicket(state, ticket);
        }
        changed = true;
      }
    } else if (anyInProgress) {
      if (ticket.status !== "in_progress") {
        ticket.status = "in_progress";
        ticket.completed_at = null;
        changed = true;
      }
    } else if (ticket.status !== "scheduled" && ticket.status !== "open") {
      ticket.status = ticket.assigned_to ? "scheduled" : "open";
      ticket.completed_at = null;
      changed = true;
    } else if (ticket.assigned_to && ticket.status === "open") {
      ticket.status = "scheduled";
      changed = true;
    }
  }

  return changed;
}

async function readBlob(): Promise<LoadedOps | null> {
  const result = await get(OPS_PATH, { access: "private", useCache: false });
  if (!result) return null;
  if (result.statusCode !== 200 || !result.stream) {
    throw new Error(`Unexpected blob status ${result.statusCode}`);
  }
  const text = await streamToText(result.stream);
  const parsed = JSON.parse(text) as OpsState;
  if (!parsed?.tickets || !Array.isArray(parsed.tasks)) {
    throw new Error("Invalid ops blob payload");
  }
  return {
    state: normalizeState(parsed),
    etag: strongEtag(result.blob.etag),
  };
}

async function writeBlob(state: OpsState, etag: string | undefined) {
  await put(OPS_PATH, JSON.stringify(state), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
    ...(etag ? { ifMatch: etag } : {}),
  });
}

async function readSecondary(): Promise<LoadedOps | null> {
  const doc = await readSecondaryDocument<OpsState>(OPS_REDIS_KEY);
  if (!doc) return null;
  if (!doc.payload?.tickets || !Array.isArray(doc.payload.tasks)) {
    throw new Error("Invalid ops secondary payload");
  }
  secondaryDocVersion = doc.version;
  return {
    state: normalizeState(doc.payload),
    etag: undefined,
  };
}

async function writeSecondary(
  state: OpsState,
  expectedVersion: number | undefined,
  force = false,
) {
  const result = await writeSecondaryDocument(
    OPS_REDIS_KEY,
    state,
    expectedVersion,
    { force },
  );
  if (!result.ok) throw new Error("SECONDARY_CAS_CONFLICT");
  secondaryDocVersion = result.version;
}

async function loadFromSecondaryOrSeed(): Promise<OpsState> {
  const loaded = await readSecondary();
  if (loaded) {
    const state = structuredClone(loaded.state);
    reconcileTicketTaskSync(state);
    memoryState = state;
    return state;
  }
  const seeded = buildOpsStateFromSqlite();
  try {
    await writeSecondary(seeded, undefined);
  } catch (error) {
    console.error("ops secondary seed write failed", error);
  }
  const raced = await readSecondary();
  if (raced) {
    const state = structuredClone(raced.state);
    reconcileTicketTaskSync(state);
    memoryState = state;
    return state;
  }
  memoryState = seeded;
  return seeded;
}

export async function loadOpsState(): Promise<OpsState> {
  if (!durableStoreConfigured()) {
    if (!memoryState) memoryState = buildOpsStateFromSqlite();
    reconcileTicketTaskSync(memoryState);
    return memoryState;
  }

  if (blobEnabled()) {
    try {
      const loaded = await readBlob();
      if (!loaded) {
        const seeded = buildOpsStateFromSqlite();
        try {
          await writeBlob(seeded, undefined);
        } catch (error) {
          if (isBlobUnavailableError(error)) {
            forceLocalBlobFallback(error);
            if (secondaryEnabled()) return loadFromSecondaryOrSeed();
          } else {
            throw error;
          }
        }
        memoryState = seeded;
        return seeded;
      }

      const state = structuredClone(loaded.state);
      reconcileTicketTaskSync(state);
      memoryState = state;
      return state;
    } catch (error) {
      if (isBlobUnavailableError(error)) {
        forceLocalBlobFallback(error);
        if (secondaryEnabled()) return loadFromSecondaryOrSeed();
      } else if (memoryState) {
        console.error("loadOpsState falling back to memory", error);
        return memoryState;
      } else {
        throw error;
      }
      if (!memoryState) {
        memoryState = buildOpsStateFromSqlite();
        reconcileTicketTaskSync(memoryState);
      }
      return memoryState;
    }
  }

  if (secondaryEnabled()) {
    return loadFromSecondaryOrSeed();
  }

  if (!memoryState) memoryState = buildOpsStateFromSqlite();
  reconcileTicketTaskSync(memoryState);
  return memoryState;
}

export async function saveOpsState(state: OpsState): Promise<void> {
  memoryState = state;
  if (!durableStoreConfigured()) return;
  try {
    if (blobEnabled()) {
      await writeBlob(state, undefined);
      return;
    }
    if (secondaryEnabled()) {
      await writeSecondary(state, secondaryDocVersion, true);
    }
  } catch (error) {
    if (isBlobUnavailableError(error)) {
      forceLocalBlobFallback(error);
      if (secondaryEnabled()) {
        await writeSecondary(state, secondaryDocVersion, true);
      }
      return;
    }
    throw error;
  }
}

/**
 * Atomically mutate durable ops state with ETag retries so concurrent
 * schedule/status updates cannot silently overwrite each other.
 */
export async function withOpsState<T>(
  mutator: (state: OpsState) => T,
): Promise<T> {
  if (!durableStoreConfigured()) {
    if (!memoryState) memoryState = buildOpsStateFromSqlite();
    const draft = structuredClone(memoryState);
    const result = mutator(draft);
    reconcileTicketTaskSync(draft);
    memoryState = draft;
    return result;
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt++) {
    let base: OpsState;
    let etag: string | undefined;
    let secondaryVersion: number | undefined;

    if (blobEnabled()) {
      try {
        const loaded = await readBlob();
        base = loaded?.state ?? buildOpsStateFromSqlite();
        etag = loaded?.etag;
      } catch (error) {
        if (isBlobUnavailableError(error)) {
          forceLocalBlobFallback(error);
          if (secondaryEnabled()) {
            const loaded = await readSecondary();
            base = loaded?.state ?? buildOpsStateFromSqlite();
            secondaryVersion = secondaryDocVersion;
          } else {
            if (!memoryState) memoryState = buildOpsStateFromSqlite();
            base = memoryState;
          }
        } else {
          throw error;
        }
      }
    } else if (secondaryEnabled()) {
      const loaded = await readSecondary();
      base = loaded?.state ?? buildOpsStateFromSqlite();
      secondaryVersion = secondaryDocVersion;
    } else {
      if (!memoryState) memoryState = buildOpsStateFromSqlite();
      const draft = structuredClone(memoryState);
      const result = mutator(draft);
      reconcileTicketTaskSync(draft);
      memoryState = draft;
      return result;
    }

    const draft = structuredClone(base!);
    const result = mutator(draft);
    reconcileTicketTaskSync(draft);

    try {
      if (blobEnabled()) {
        const useEtag = attempt < MAX_SAVE_ATTEMPTS - 1 ? etag : undefined;
        await writeBlob(draft, useEtag);
      } else if (secondaryEnabled()) {
        const force = attempt >= MAX_SAVE_ATTEMPTS - 1;
        await writeSecondary(draft, secondaryVersion, force);
      }
      memoryState = draft;
      return result;
    } catch (error) {
      lastError = error;
      if (error instanceof BlobPreconditionFailedError) {
        await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
        continue;
      }
      if (error instanceof Error && error.message === "SECONDARY_CAS_CONFLICT") {
        await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
        continue;
      }
      if (isBlobUnavailableError(error)) {
        forceLocalBlobFallback(error);
        if (secondaryEnabled()) {
          try {
            await writeSecondary(draft, secondaryDocVersion, true);
            memoryState = draft;
            return result;
          } catch (redisError) {
            console.error("ops secondary fallback write failed", redisError);
          }
        }
        memoryState = draft;
        return result;
      }
      throw error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Could not save ops state after conflicts");
}

export function enrichTicketStation(
  ticket: MaintenanceTicket,
): MaintenanceTicket {
  return {
    ...ticket,
    station_name: ticket.station_name ?? stationName(ticket.station_id),
  };
}

export function enrichTaskLinks(
  task: TechnicianTask,
  tickets: MaintenanceTicket[],
): TechnicianTask {
  const ticket = tickets.find((t) => Number(t.id) === Number(task.ticket_id));
  return {
    ...task,
    ticket_title: task.ticket_title ?? ticket?.title,
    station_name:
      task.station_name ??
      ticket?.station_name ??
      (ticket ? stationName(ticket.station_id) : undefined),
  };
}
