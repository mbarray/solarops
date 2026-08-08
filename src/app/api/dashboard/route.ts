import { NextResponse } from "next/server";
import { getAllStations, getDashboardStats } from "@/lib/db/queries";
import { ensureDirectoryLoaded } from "@/lib/db/directory-store";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  await ensureDirectoryLoaded();
  const stats = await getDashboardStats();
  const stations = getAllStations();
  return NextResponse.json({ stats, stations });
}
