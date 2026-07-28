import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserBySessionToken } from "./users";
import {
  canAccess,
  permissionForPath,
  type Permission,
} from "./permissions";
import type { Role, UserPublic } from "@/types";

export const SESSION_COOKIE = "solarops_session";

export async function getSessionToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value;
}

export async function getCurrentUser(): Promise<UserPublic | null> {
  const token = await getSessionToken();
  if (!token) return null;
  return getUserBySessionToken(token);
}

export async function requireUser(): Promise<UserPublic> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePermission(
  permission: Permission,
): Promise<UserPublic> {
  const user = await requireUser();
  if (!canAccess(user.role, permission)) redirect("/");
  return user;
}

export async function requireUserForPath(
  activePath: string,
): Promise<UserPublic> {
  const user = await requireUser();
  const permission = permissionForPath(activePath);
  if (permission && !canAccess(user.role, permission)) redirect("/");
  return user;
}

export function getSessionTokenFromRequest(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }

  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/(?:^|;\s*)solarops_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function getUserFromRequest(
  request: Request,
): Promise<UserPublic | null> {
  const token = getSessionTokenFromRequest(request);
  if (!token) return null;
  return getUserBySessionToken(token);
}

export function requireApiRole(user: UserPublic | null, roles: Role[]) {
  if (!user) return { error: "Unauthorized", status: 401 as const };
  if (!roles.includes(user.role))
    return { error: "Forbidden", status: 403 as const };
  return null;
}
