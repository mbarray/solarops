import { NextResponse } from "next/server";
import {
  getAllTasks,
  getTaskById,
  updateTaskStatus,
} from "@/lib/db/queries";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";
import { getServerLocale } from "@/lib/i18n/server";
import { revalidateOpsPages } from "@/lib/ops/revalidate-ops";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const locale = await getServerLocale();
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") ?? undefined;
  let tasks = await getAllTasks(status, locale);

  if (user!.role === "technician") {
    tasks = tasks.filter((t) => t.technician_name === user!.name);
  }

  return NextResponse.json(tasks);
}

export async function PATCH(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const body = await request.json();
  const { id, status } = body;

  if (!id || !status) {
    return NextResponse.json(
      { error: "id and status required" },
      { status: 400 },
    );
  }

  if (user!.role === "technician") {
    const existing = await getTaskById(Number(id));
    if (!existing || existing.technician_name !== user!.name) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const updated = await updateTaskStatus(Number(id), status);
  if (!updated) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  revalidateOpsPages();
  return NextResponse.json(updated);
}
