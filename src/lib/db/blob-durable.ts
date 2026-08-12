/** Shared helpers for durable stores (Blob, Redis, Edge Config). */

import { edgeDurableConfigured } from "@/lib/db/edge-durable";
import { redisDurableConfigured } from "@/lib/db/redis-durable";

let blobForcedLocal = false;

export function durableBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN) && !blobForcedLocal;
}

/** True when any cross-isolate durable backend is available. */
export function durableStoreConfigured(): boolean {
  return (
    durableBlobConfigured() ||
    redisDurableConfigured() ||
    edgeDurableConfigured()
  );
}

export function forceLocalBlobFallback(reason: unknown): void {
  if (blobForcedLocal) return;
  blobForcedLocal = true;
  const fallback = redisDurableConfigured()
    ? "Upstash Redis"
    : edgeDurableConfigured()
      ? "Edge Config"
      : "in-process/SQLite";
  console.error(
    `Vercel Blob unavailable — using ${fallback} durable fallback for this process`,
    reason,
  );
}

export function isBlobUnavailableError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /403|Forbidden|store is blocked|store has been suspended|suspended|Failed to fetch blob|BlobAccessError/i.test(
    msg,
  );
}
