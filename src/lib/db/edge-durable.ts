/**
 * Vercel Edge Config durable JSON documents.
 *
 * NOTE: Hobby Edge Config has a very low monthly write cap. Prefer Upstash
 * Redis for directory/ops writes. Edge Config is treated as read-mostly and
 * writes are disabled process-wide after a 429 rate limit.
 */

export type EdgeDocument<T> = {
  version: number;
  payload: T;
};

/** Process-local latch after Edge Config write quota is exhausted. */
let edgeWritesBlocked = false;
let edgeWritesBlockReason: string | undefined;

function edgeWriteToken(): string | undefined {
  // Never use custom VERCEL_* names — that prefix is reserved on Vercel.
  return (
    process.env.SOLAROPS_EDGE_WRITE_TOKEN ||
    process.env.EDGE_CONFIG_WRITE_TOKEN ||
    process.env.VERCEL_API_TOKEN
  );
}

function edgeTeamId(): string | undefined {
  return (
    process.env.SOLAROPS_TEAM_ID ||
    process.env.VERCEL_TEAM_ID ||
    process.env.VERCEL_ORG_ID
  );
}

export function edgeDurableConfigured(): boolean {
  return Boolean(process.env.EDGE_CONFIG_ID && edgeWriteToken());
}

/** False when Hobby write quota is exhausted or writes are explicitly disabled. */
export function edgeDurableWritable(): boolean {
  if (process.env.SOLAROPS_DISABLE_EDGE_WRITES === "1") return false;
  if (edgeWritesBlocked) return false;
  return edgeDurableConfigured();
}

export function getEdgeWritesBlockReason(): string | undefined {
  return edgeWritesBlockReason;
}

function teamQuery(extra?: Record<string, string>): string {
  const params = new URLSearchParams();
  const teamId = edgeTeamId();
  if (teamId) params.set("teamId", teamId);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) params.set(k, v);
  }
  const q = params.toString();
  return q ? `?${q}` : "";
}

function authHeaders(): HeadersInit {
  return {
    Authorization: `Bearer ${edgeWriteToken()}`,
    "Content-Type": "application/json",
    "Cache-Control": "no-cache",
  };
}

function asDocument<T>(value: unknown): EdgeDocument<T> | null {
  if (value == null) return null;
  if (
    typeof value === "object" &&
    value !== null &&
    "payload" in value &&
    "version" in value
  ) {
    const doc = value as EdgeDocument<T>;
    return {
      version: Number(doc.version) || 1,
      payload: doc.payload,
    };
  }
  return { version: 1, payload: value as T };
}

async function fetchDigest(): Promise<string | undefined> {
  const id = process.env.EDGE_CONFIG_ID!;
  const res = await fetch(
    `https://api.vercel.com/v1/edge-config/${id}${teamQuery({
      _ts: String(Date.now()),
    })}`,
    { headers: authHeaders(), cache: "no-store" },
  );
  if (res.status === 401 || res.status === 403) {
    console.error("Edge Config digest unauthorized", res.status);
    return undefined;
  }
  if (!res.ok) return undefined;
  const json = (await res.json()) as { digest?: string };
  return json.digest;
}

export async function readEdgeDocument<T>(
  key: string,
): Promise<EdgeDocument<T> | null> {
  if (!edgeDurableConfigured()) return null;
  const id = process.env.EDGE_CONFIG_ID!;
  const res = await fetch(
    `https://api.vercel.com/v1/edge-config/${id}/item/${encodeURIComponent(key)}${teamQuery(
      { _ts: String(Date.now()) },
    )}`,
    { headers: authHeaders(), cache: "no-store" },
  );
  if (res.status === 404) return null;
  if (res.status === 401 || res.status === 403) {
    console.error(
      "Edge Config read unauthorized — durable store unavailable",
      res.status,
      (await res.text()).slice(0, 200),
    );
    return null;
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `Edge Config read failed ${res.status}: ${body.slice(0, 200)}`,
    );
  }
  const json = (await res.json()) as { value?: unknown };
  return asDocument<T>(json.value);
}

/**
 * Read item + digest as one fenced snapshot. Digests before/after the item
 * read must match so we never pair a fresh digest with a stale payload.
 */
export async function readEdgeDocumentFenced<T>(
  key: string,
): Promise<{ doc: EdgeDocument<T> | null; digest: string } | null> {
  if (!edgeDurableConfigured()) return null;

  for (let attempt = 0; attempt < 6; attempt++) {
    const digestBefore = await fetchDigest();
    if (!digestBefore) {
      await new Promise((r) => setTimeout(r, 20 * (attempt + 1)));
      continue;
    }
    const doc = await readEdgeDocument<T>(key);
    const digestAfter = await fetchDigest();
    if (digestAfter === digestBefore) {
      return { doc, digest: digestBefore };
    }
    await new Promise((r) => setTimeout(r, 20 * (attempt + 1)));
  }
  return null;
}

export async function writeEdgeDocument<T>(
  key: string,
  payload: T,
  expectedVersion: number | undefined,
  opts?: { force?: boolean; digest?: string },
): Promise<{ ok: true; version: number } | { ok: false }> {
  if (!edgeDurableConfigured()) {
    throw new Error("Edge Config durable store is not configured");
  }
  if (!edgeDurableWritable()) {
    throw new Error(
      edgeWritesBlockReason ||
        "Edge Config writes are disabled. Add Upstash Redis (SOLAROPS directory store).",
    );
  }

  const id = process.env.EDGE_CONFIG_ID!;
  const nextVersion =
    expectedVersion == null ? 1 : Number(expectedVersion) + 1;
  const doc: EdgeDocument<T> = { version: nextVersion, payload };
  const operation =
    expectedVersion == null && !opts?.force ? "create" : "upsert";

  let digest = opts?.digest;
  if (!opts?.force) {
    if (!digest) {
      const fenced = await readEdgeDocumentFenced<T>(key);
      if (!fenced) return { ok: false };
      digest = fenced.digest;
      const current = fenced.doc;
      if (expectedVersion == null) {
        if (current) return { ok: false };
      } else if (
        !current ||
        Number(current.version) !== Number(expectedVersion)
      ) {
        return { ok: false };
      }
    }
    if (operation === "upsert" && !digest) return { ok: false };
  }

  const res = await fetch(
    `https://api.vercel.com/v1/edge-config/${id}/items${teamQuery()}`,
    {
      method: "PATCH",
      headers: {
        ...authHeaders(),
        ...(digest ? { "If-Match": digest } : {}),
      },
      body: JSON.stringify({
        items: [{ operation, key, value: doc }],
      }),
    },
  );

  if (res.ok) return { ok: true, version: nextVersion };

  const body = await res.text();
  if (
    res.status === 429 ||
    /rate_limited|too many requests|api-global-config-update/i.test(body)
  ) {
    edgeWritesBlocked = true;
    edgeWritesBlockReason =
      "Edge Config free write quota exhausted (HTTP 429). Add Upstash Redis for directory persistence — Edge Config writes are blocked until the quota resets.";
    throw new Error(edgeWritesBlockReason);
  }
  if (
    res.status === 409 ||
    res.status === 412 ||
    /exist|conflict|already|mismatch|precondition|digest/i.test(body)
  ) {
    return { ok: false };
  }
  throw new Error(
    `Edge Config write failed ${res.status}: ${body.slice(0, 200)}`,
  );
}
