import { NextResponse } from "next/server";
import {
  getAllAlerts,
  getAllStations,
  getAllTickets,
  getStationById,
  getStationReadings,
} from "@/lib/db/queries";
import { ensureDirectoryLoaded } from "@/lib/db/directory-store";
import { getUserFromRequest, requireApiRole } from "@/lib/auth/session";
import { ensurePlantHardware } from "@/lib/solar/plant-hardware";
import { buildPlantTwinLive } from "@/lib/solar/twin-live";
import {
  DEVICE_COMM_PROTOCOLS,
  INVERTER_MEASUREMENT_POINTS,
  MPPT_MEASUREMENT_POINTS,
  PV_HARDWARE_DOC,
  STRING_MEASUREMENT_POINTS,
  TYPICAL_ALARM_CODES,
  WEATHER_MEASUREMENT_POINTS,
  WEATHER_SENSOR_CATALOG,
} from "@/lib/solar/pv-hardware-config";

export async function GET(request: Request) {
  const user = await getUserFromRequest(request);
  const denied = requireApiRole(user, ["admin", "operator", "technician"]);
  if (denied) {
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }
  await ensureDirectoryLoaded();

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const view = searchParams.get("view");

  if (view === "hardware-config") {
    return NextResponse.json({
      schema_ref: PV_HARDWARE_DOC,
      weather_sensors: WEATHER_SENSOR_CATALOG,
      measurements: {
        inverter: INVERTER_MEASUREMENT_POINTS,
        mppt: MPPT_MEASUREMENT_POINTS,
        string: STRING_MEASUREMENT_POINTS,
        weather: WEATHER_MEASUREMENT_POINTS,
      },
      alarm_codes: TYPICAL_ALARM_CODES,
      communication: DEVICE_COMM_PROTOCOLS,
      resources: [
        "/api/stations?view=hardware-config",
        "/api/stations?id={id}&view=hardware",
        "/api/stations?id={id}&view=twin",
        "/api/stations?id={id}&view=inverters",
        "/api/stations?id={id}&view=alarms",
      ],
    });
  }

  if (id) {
    const station = getStationById(Number(id));
    if (!station) {
      return NextResponse.json({ error: "Station not found" }, { status: 404 });
    }
    const hardware = ensurePlantHardware(station);

    if (view === "hardware") {
      return NextResponse.json({ hardware });
    }

    if (view === "twin" || view === "inverters" || view === "alarms") {
      const [alerts, tickets] = await Promise.all([
        getAllAlerts(),
        getAllTickets(),
      ]);
      const twin = buildPlantTwinLive({
        station,
        hardware,
        live: {
          powerKw: station.current_output_kw,
          irradiance: 0,
          ghi: 0,
          dni: 0,
          dhi: 0,
          efficiency: station.efficiency,
          status: station.status,
        },
        alerts,
        tickets,
      });

      if (view === "inverters") {
        return NextResponse.json({
          plant_id: station.id,
          inverters: hardware.inverters,
          live: twin.inverters,
        });
      }
      if (view === "alarms") {
        return NextResponse.json({
          plant_id: station.id,
          alarms: twin.alarms,
        });
      }
      return NextResponse.json({ hardware, twin });
    }

    const readings = getStationReadings(Number(id));
    return NextResponse.json({
      station: { ...station, hardware },
      readings,
    });
  }

  return NextResponse.json(
    getAllStations().map((s) => ({
      ...s,
      hardware: ensurePlantHardware(s),
    })),
  );
}
