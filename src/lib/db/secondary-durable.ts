/**
 * Non-Blob durable JSON documents: Upstash Redis first, then Edge Config.
 */
import {
  edgeDurableConfigured,
  edgeDurableWritable,
  readEdgeDocument,
  readEdgeDocumentFenced,
  writeEdgeDocument,
} from "@/lib/db/edge-durable";
import {
  readRedisDocument,
  redisDurableConfigured,
  writeRedisDocument,
} from "@/lib/db/redis-durable";

export function secondaryDurableConfigured(): boolean {
  return redisDurableConfigured() || edgeDurableConfigured();
}

export function secondaryDurableWritable(): boolean {
  return redisDurableConfigured() || edgeDurableWritable();
}

export async function readSecondaryDocument<T>(
  key: string,
): Promise<{ version: number; payload: T; digest?: string } | null> {
  if (redisDurableConfigured()) {
    const fromRedis = await readRedisDocument<T>(key);
    if (fromRedis) return fromRedis;
    // One-time migration: seed Redis from Edge Config only when Redis has no
    // key yet. Never force-overwrite — a transient Redis miss must not clobber
    // newer Redis state with a stale Edge snapshot.
    if (edgeDurableConfigured()) {
      const fromEdge = await readEdgeDocument<T>(key);
      if (fromEdge) {
        const migrated = await writeRedisDocument(key, fromEdge.payload, undefined, {
          force: false,
        });
        if (!migrated.ok) {
          // Another isolate created the Redis key first — use that.
          return readRedisDocument<T>(key);
        }
        return readRedisDocument<T>(key);
      }
    }
    return null;
  }
  if (edgeDurableConfigured()) {
    const fenced = await readEdgeDocumentFenced<T>(key);
    if (!fenced) {
      return readEdgeDocument<T>(key);
    }
    if (!fenced.doc) return null;
    return { ...fenced.doc, digest: fenced.digest };
  }
  return null;
}

export async function writeSecondaryDocument<T>(
  key: string,
  payload: T,
  expectedVersion: number | undefined,
  opts?: { force?: boolean; digest?: string },
): Promise<{ ok: true; version: number } | { ok: false }> {
  if (redisDurableConfigured()) {
    return writeRedisDocument(key, payload, expectedVersion, opts);
  }
  if (edgeDurableWritable()) {
    return writeEdgeDocument(key, payload, expectedVersion, opts);
  }
  if (edgeDurableConfigured() && !edgeDurableWritable()) {
    throw new Error(
      "Edge Config free write quota exhausted. Accept Upstash terms and add Redis — directory CRUD cannot save until then.",
    );
  }
  throw new Error("No secondary durable store configured");
}
