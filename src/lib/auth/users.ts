import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db/index";
import { hashPassword, verifyPassword } from "./password";
import type { Role, User, UserPublic } from "@/types";

const SESSION_DAYS = 7;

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
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as
    | User
    | undefined;
  return row ? toPlain(row) : undefined;
}

export function getUserById(id: number): User | undefined {
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as
    | User
    | undefined;
  return row ? toPlain(row) : undefined;
}

export function getAllUsers(): UserPublic[] {
  const db = getDb();
  return toPlain(
    db.prepare("SELECT id, email, name, role, created_at FROM users ORDER BY name").all() as UserPublic[],
  );
}

export function createSession(userId: number): string {
  const db = getDb();
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();

  db.prepare(
    "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
  ).run(token, userId, expiresAt);

  return token;
}

export function deleteSession(token: string): void {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

export function getUserBySessionToken(token: string): UserPublic | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > datetime('now')`,
    )
    .get(token) as UserPublic | undefined;

  return row ? toPlain(row) : null;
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
