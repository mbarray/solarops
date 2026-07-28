import { NextResponse } from "next/server";
import { getAllTasks, getTaskById, updateTaskStatus } from "@/lib/db/queries";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") ?? undefined;
  let tasks = getAllTasks(status);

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
    return NextResponse.json({ error: "id and status required" }, { status: 400 });
  }

  if (user!.role === "technician") {
    const task = getTaskById(Number(id));
    if (!task || task.technician_name !== user!.name) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const task = updateTaskStatus(Number(id), status);
  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }
  return NextResponse.json(task);
}
