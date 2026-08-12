import { DEMO_USERS } from "@/lib/auth/demo-users";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import type { DirectoryState } from "./types";

/**
 * Ensure demo accounts exist after empty/corrupt directory recovery.
 *
 * Never overwrite admin edits (name/role/password). Missing demos are only
 * inserted when the directory has no users yet, or when none of the demo
 * emails are present — so deliberate deletes stick across page loads.
 */
export function syncCanonicalDemoUsers(state: DirectoryState): boolean {
  let changed = false;
  const byEmail = new Map(
    state.users.map((u) => [u.email.trim().toLowerCase(), u] as const),
  );
  const anyDemoPresent = DEMO_USERS.some((demo) =>
    byEmail.has(demo.email.toLowerCase()),
  );
  const shouldSeedMissing = state.users.length === 0 || !anyDemoPresent;

  for (const demo of DEMO_USERS) {
    const email = demo.email.toLowerCase();
    const existing = byEmail.get(email);

    if (!existing) {
      if (!shouldSeedMissing) continue;
      const created = {
        id: state.nextUserId++,
        email,
        password_hash: hashPassword(demo.password),
        name: demo.name,
        role: demo.role,
        created_at: new Date().toISOString(),
      };
      state.users.push(created);
      byEmail.set(email, created);
      changed = true;
      continue;
    }

    const hash = existing.password_hash ?? "";
    const malformed = !hash.includes(":") || hash.split(":")[0]!.length < 8;
    if (malformed) {
      existing.password_hash = hashPassword(demo.password);
      changed = true;
    }
  }

  return changed;
}

/** One-shot repair when an admin explicitly needs demo passwords reset. */
export function forceResetDemoUserPasswords(state: DirectoryState): boolean {
  let changed = false;
  const byEmail = new Map(
    state.users.map((u) => [u.email.trim().toLowerCase(), u] as const),
  );
  for (const demo of DEMO_USERS) {
    const existing = byEmail.get(demo.email.toLowerCase());
    if (!existing) continue;
    if (!verifyPassword(demo.password, existing.password_hash)) {
      existing.password_hash = hashPassword(demo.password);
      changed = true;
    }
  }
  return changed;
}

/** Restore any missing demo accounts (admin "reset demo" / recovery). */
export function seedMissingDemoUsers(state: DirectoryState): boolean {
  let changed = false;
  const byEmail = new Map(
    state.users.map((u) => [u.email.trim().toLowerCase(), u] as const),
  );
  for (const demo of DEMO_USERS) {
    const email = demo.email.toLowerCase();
    if (byEmail.has(email)) continue;
    const created = {
      id: state.nextUserId++,
      email,
      password_hash: hashPassword(demo.password),
      name: demo.name,
      role: demo.role,
      created_at: new Date().toISOString(),
    };
    state.users.push(created);
    byEmail.set(email, created);
    changed = true;
  }
  return changed;
}
