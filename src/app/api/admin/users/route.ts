import { NextResponse } from "next/server";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";
import {
  createUser,
  deleteUser,
  listUsers,
  updateUser,
} from "@/lib/db/directory-db";
import { revalidateDirectoryPages } from "@/lib/ops/revalidate-ops";
import type { Role, UserPublic } from "@/types";

const CREATABLE_ROLES: Role[] = ["admin", "operator", "technician"];

function toPublic(user: {
  id: number;
  email: string;
  name: string;
  role: Role;
  created_at: string;
}): UserPublic {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    created_at: user.created_at,
  };
}

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const users = await listUsers();
  return NextResponse.json({
    users: users.map(toPublic),
  });
}

export async function POST(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  let body: {
    name?: string;
    email?: string;
    role?: Role;
    password?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = body.name?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const role = body.role;
  const password = body.password ?? "";

  if (!name || !email || !role || !password) {
    return NextResponse.json(
      { error: "Name, email, role, and password are required" },
      { status: 400 },
    );
  }
  if (!CREATABLE_ROLES.includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters" },
      { status: 400 },
    );
  }
  if (!email.includes("@")) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  try {
    const created = await createUser({
      name,
      email,
      role,
      password_hash: hashPassword(password),
    });
    revalidateDirectoryPages();
    return NextResponse.json({ user: toPublic(created) }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create user";
    const status = message.includes("already exists") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(request: Request) {
  const actor = await getUserFromRequest(request);
  const denied = requireApiRole(actor, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  let body: {
    id?: number;
    name?: string;
    email?: string;
    lookupEmail?: string;
    role?: Role;
    password?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const id = Number(body.id);
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const lookupEmail = body.lookupEmail?.trim().toLowerCase() || undefined;
  const role = body.role;
  const password = body.password?.trim() ?? "";

  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
  }
  if (!name || !email || !role) {
    return NextResponse.json(
      { error: "Name, email, and role are required" },
      { status: 400 },
    );
  }
  if (!CREATABLE_ROLES.includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }
  if (!email.includes("@")) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }
  if (password && password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters" },
      { status: 400 },
    );
  }

  try {
    const updated = await updateUser(id, {
      name,
      email,
      role,
      password_hash: password ? hashPassword(password) : undefined,
      lookup_email: lookupEmail,
    });
    if (!updated) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    revalidateDirectoryPages();
    return NextResponse.json({ user: toPublic(updated) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not update user";
    const status =
      message.includes("already exists") || message.includes("last admin")
        ? 400
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: Request) {
  const actor = await getUserFromRequest(request);
  const denied = requireApiRole(actor, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  const email = searchParams.get("email")?.trim().toLowerCase() || undefined;
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
  }

  try {
    const deleted = await deleteUser(id, { actorId: actor!.id, email });
    if (!deleted) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    revalidateDirectoryPages();
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not delete user";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
