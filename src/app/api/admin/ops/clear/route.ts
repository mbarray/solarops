import { NextResponse } from "next/server";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";
import { clearAllOpsWork } from "@/lib/demo/scenario";
import { revalidateOpsPages } from "@/lib/ops/revalidate-ops";

/** Admin-only: delete every alert, maintenance ticket, and technician task. */
export async function POST(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  await clearAllOpsWork();
  revalidateOpsPages();

  return NextResponse.json({
    ok: true,
    alerts: 0,
    tickets: 0,
    tasks: 0,
  });
}
