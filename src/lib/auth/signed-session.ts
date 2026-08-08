import { createHmac, timingSafeEqual } from "node:crypto";
import type { Role, UserPublic } from "@/types";

const SESSION_DAYS = 7;

type SessionPayload = {
  id: number;
  email: string;
  name: string;
  role: Role;
  exp: number;
};

function sessionSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.SOLAROPS_SESSION_SECRET ||
    "solarops-demo-session-secret"
  );
}

function sign(body: string): string {
  return createHmac("sha256", sessionSecret()).update(body).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Stateless signed session — works across Vercel serverless instances. */
export function createSignedSessionToken(user: UserPublic): string {
  const payload: SessionPayload = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function verifySignedSessionToken(token: string): UserPublic | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  if (!safeEqual(sig, sign(body))) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as SessionPayload;
    if (!payload?.email || !payload?.role || !payload?.exp) return null;
    if (payload.exp < Date.now()) return null;
    return {
      id: payload.id,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      created_at: "",
    };
  } catch {
    return null;
  }
}
