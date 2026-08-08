import { NextResponse } from "next/server";
import {
  getAllTickets,
  scheduleTicket,
  updateTicketStatus,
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
  return NextResponse.json(await getAllTickets(status, locale));
}

export async function PATCH(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  let body: {
    id?: number;
    action?: string;
    status?: string;
    scheduled_date?: string;
    assigned_to?: string;
    notes?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { id } = body;
  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }

  if (body.action === "schedule" || body.status === "scheduled") {
    if (!body.scheduled_date || !body.assigned_to?.trim()) {
      return NextResponse.json(
        { error: "scheduled_date and assigned_to required" },
        { status: 400 },
      );
    }

    const updated = await scheduleTicket({
      id: Number(id),
      scheduled_date: body.scheduled_date,
      assigned_to: body.assigned_to.trim(),
      notes: body.notes,
    });
    if (!updated) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }
    revalidateOpsPages();
    return NextResponse.json(updated);
  }

  if (!body.status) {
    return NextResponse.json({ error: "status required" }, { status: 400 });
  }

  const updated = await updateTicketStatus(Number(id), body.status);
  if (!updated) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }
  revalidateOpsPages();
  return NextResponse.json(updated);
}
