import { Redis } from "@upstash/redis";

export type RedisDocument<T> = {
  version: number;
  payload: T;
};

let client: Redis | null | undefined;

/** Upstash Redis REST env from Vercel Marketplace (or classic KV_* aliases). */
export function redisDurableConfigured(): boolean {
  return Boolean(
    (process.env.UPSTASH_REDIS_REST_URL &&
      process.env.UPSTASH_REDIS_REST_TOKEN) ||
      (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN),
  );
}

function getRedis(): Redis | null {
  if (!redisDurableConfigured()) return null;
  if (client !== undefined) return client;
  try {
    if (
      process.env.UPSTASH_REDIS_REST_URL &&
      process.env.UPSTASH_REDIS_REST_TOKEN
    ) {
      client = Redis.fromEnv();
    } else {
      client = new Redis({
        url: process.env.KV_REST_API_URL!,
        token: process.env.KV_REST_API_TOKEN!,
      });
    }
  } catch (error) {
    console.error("Upstash Redis init failed", error);
    client = null;
  }
  return client;
}

function asDocument<T>(value: unknown): RedisDocument<T> | null {
  let cur: unknown = value;
  // Lua SET of JSON text can leave a string the SDK returns unparsed,
  // or double-encoded JSON — unwrap up to two levels.
  for (let i = 0; i < 2 && typeof cur === "string"; i++) {
    try {
      cur = JSON.parse(cur);
    } catch {
      break;
    }
  }
  if (cur == null) return null;
  if (
    typeof cur === "object" &&
    cur !== null &&
    "payload" in cur &&
    "version" in cur
  ) {
    const doc = cur as RedisDocument<T>;
    return {
      version: Number(doc.version) || 1,
      payload: doc.payload,
    };
  }
  return { version: 1, payload: cur as T };
}

export async function readRedisDocument<T>(
  key: string,
): Promise<RedisDocument<T> | null> {
  const redis = getRedis();
  if (!redis) return null;
  const value = await redis.get(key);
  return asDocument<T>(value);
}

function nxSucceeded(created: unknown): boolean {
  if (created === true) return true;
  if (typeof created === "string" && created.toUpperCase() === "OK") {
    return true;
  }
  return false;
}

/**
 * Optimistic write. Returns false when the expected version no longer matches
 * (or when a first-write races another creator). Callers retry like Blob etags.
 */
export async function writeRedisDocument<T>(
  key: string,
  payload: T,
  expectedVersion: number | undefined,
  opts?: { force?: boolean },
): Promise<{ ok: true; version: number } | { ok: false }> {
  const redis = getRedis();
  if (!redis) throw new Error("Redis durable store is not configured");

  const nextVersion =
    expectedVersion == null ? 1 : Number(expectedVersion) + 1;
  const doc: RedisDocument<T> = { version: nextVersion, payload };

  if (opts?.force) {
    await redis.set(key, doc);
    return { ok: true, version: nextVersion };
  }

  const current = asDocument<T>(await redis.get(key));

  if (expectedVersion == null) {
    if (current) return { ok: false };
    const created = await redis.set(key, doc, { nx: true });
    if (nxSucceeded(created)) {
      return { ok: true, version: nextVersion };
    }
    return { ok: false };
  }

  if (!current || Number(current.version) !== Number(expectedVersion)) {
    return { ok: false };
  }

  // Atomic compare-and-set. ARGV[2] is JSON text; asDocument unwraps on read.
  const script = `
    local raw = redis.call('GET', KEYS[1])
    if not raw then return 0 end
    local decoded = raw
    if type(raw) == 'string' then
      local ok, parsed = pcall(cjson.decode, raw)
      if ok then decoded = parsed end
    end
    if type(decoded) ~= 'table' then return 0 end
    if tonumber(decoded['version']) ~= tonumber(ARGV[1]) then return 0 end
    redis.call('SET', KEYS[1], ARGV[2])
    return 1
  `;
  const swapped = await redis.eval(script, [key], [
    String(expectedVersion),
    JSON.stringify(doc),
  ]);
  if (Number(swapped) === 1) {
    return { ok: true, version: nextVersion };
  }
  return { ok: false };
}
