import { NextResponse } from "next/server";
import { getAllStations, getStationById, getStationReadings } from "@/lib/db/queries";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (id) {
    const station = getStationById(Number(id));
    if (!station) {
      return NextResponse.json({ error: "Station not found" }, { status: 404 });
    }
    const readings = getStationReadings(Number(id));
    return NextResponse.json({ station, readings });
  }

  return NextResponse.json(getAllStations());
}
