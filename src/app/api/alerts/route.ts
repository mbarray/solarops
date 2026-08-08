import { NextResponse } from "next/server";
import {
  assignAlertToTechnician,
  closeAlertWithoutTicket,
  getAllAlerts,
  updateAlertStatus,
} from "@/lib/db/queries";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";
import { getServerLocale } from "@/lib/i18n/server";
import { revalidateOpsPages } from "@/lib/ops/revalidate-ops";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const locale = await getServerLocale();
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") ?? undefined;
  return NextResponse.json(await getAllAlerts(status, locale));
}

/**
 * Alert process:
 * - action "assign" | status "acknowledged" + assignee/date → create Maintenance ticket
 * - action "close" | status "resolved" → close alert (no new ticket)
 */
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
    assigned_to?: string;
    scheduled_date?: string;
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

  const locale = await getServerLocale();
  const action = body.action;
  const wantsAssign =
    action === "assign" ||
    (body.status === "acknowledged" &&
      Boolean(body.assigned_to?.trim() && body.scheduled_date));
  const wantsClose =
    action === "close" ||
    body.status === "resolved" ||
    action === "resolve";

  if (wantsAssign) {
    if (!body.assigned_to?.trim() || !body.scheduled_date) {
      return NextResponse.json(
        { error: "assigned_to and scheduled_date required to assign work" },
        { status: 400 },
      );
    }
    const result = await assignAlertToTechnician({
      id: Number(id),
      assigned_to: body.assigned_to.trim(),
      scheduled_date: body.scheduled_date,
      notes: body.notes,
      locale,
    });
    if (!result) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }
    revalidateOpsPages();
    return NextResponse.json(result);
  }

  if (wantsClose) {
    const alert = await closeAlertWithoutTicket(Number(id), locale);
    if (!alert) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }
    revalidateOpsPages();
    return NextResponse.json({ alert });
  }

  if (body.status) {
    const alert = await updateAlertStatus(Number(id), body.status, locale);
    if (!alert) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }
    revalidateOpsPages();
    return NextResponse.json({ alert });
  }

  return NextResponse.json(
    { error: "Use action assign (with technician) or close" },
    { status: 400 },
  );
}
