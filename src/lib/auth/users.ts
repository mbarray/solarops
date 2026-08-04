import { getDb } from "@/lib/db/index";
import { getCachedDirectory } from "@/lib/db/directory-store";
import { hashPassword, verifyPassword } from "./password";
import {
  createSignedSessionToken,
  verifySignedSessionToken,
} from "./signed-session";
import type { Role, User, UserPublic } from "@/types";

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function toPublic(user: User): UserPublic {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    created_at: user.created_at,
  };
}

export function getUserByEmail(email: string): User | undefined {
  const normalized = email.trim().toLowerCase();
  const cached = getCachedDirectory();
  if (cached) {
    const user = cached.users.find((u) => u.email === normalized);
    return user ? toPlain(user) : undefined;
  }
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(normalized) as User | undefined;
  return row ? toPlain(row) : undefined;
}

export function getUserById(id: number): User | undefined {
  const cached = getCachedDirectory();
  if (cached) {
    const user = cached.users.find((u) => Number(u.id) === Number(id));
    return user ? toPlain(user) : undefined;
  }
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as
    | User
    | undefined;
  return row ? toPlain(row) : undefined;
}

export function getAllUsers(): UserPublic[] {
  const cached = getCachedDirectory();
  if (cached) {
    return toPlain(
      [...cached.users]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(toPublic),
    );
  }
  const db = getDb();
  return toPlain(
    db
      .prepare(
        "SELECT id, email, name, role, created_at FROM users ORDER BY name",
      )
      .all() as UserPublic[],
  );
}

export function createSession(user: UserPublic): string {
  // Signed cookie payload — no shared DB required (critical on Vercel).
  return createSignedSessionToken(user);
}

export function deleteSession(_token: string): void {
  // Sessions are stateless; logout clears the cookie only.
}

export function getUserBySessionToken(token: string): UserPublic | null {
  return verifySignedSessionToken(token);
}

export function authenticate(
  email: string,
  password: string,
): UserPublic | null {
  const user = getUserByEmail(email.trim().toLowerCase());
  if (!user || !verifyPassword(password, user.password_hash)) return null;
  return toPublic(user);
}

export function seedUsers(): void {
  const db = getDb();
  const count = (
    db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number }
  ).count;
  if (count > 0) return;

  const insert = db.prepare(
    "INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)",
  );

  const users: Array<[string, string, string, Role]> = [
    ["youssef@solarops.com", hashPassword("admin123"), "Youssef El Amrani", "admin"],
    ["nadia@solarops.com", hashPassword("operator123"), "Nadia El Fassi", "operator"],
    ["mehdi@solarops.com", hashPassword("tech123"), "Mehdi Alaoui", "technician"],
    ["salma@solarops.com", hashPassword("tech123"), "Salma Idrissi", "technician"],
    ["karim@solarops.com", hashPassword("tech123"), "Karim Tazi", "technician"],
  ];

  for (const u of users) {
    insert.run(...u);
  }
}
