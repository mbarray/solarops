import { AppShell } from "@/components/layout/AppShell";
import { MapView } from "@/components/map/MapView";
import { getAllStations } from "@/lib/db/queries";
import { requirePermission } from "@/lib/auth/session";
import { STATUS_MARKER_COLORS } from "@/lib/geo/agadir";

export const dynamic = "force-dynamic";

export default async function MapPage() {
  await requirePermission("map");
  const stations = getAllStations();
  const mapped = stations.filter((s) => s.latitude && s.longitude).length;

  return (
    <AppShell
      activePath="/map"
      title="Fleet Map"
      description={`Souss-Massa region · Agadir, Morocco · ${mapped} stations`}
    >
      <div className="mb-4 flex flex-wrap gap-4 text-xs">
        {Object.entries(STATUS_MARKER_COLORS).map(([status, color]) => (
          <span key={status} className="flex items-center gap-1.5 capitalize text-slate-400">
            <span
              className="h-2.5 w-2.5 rounded-full ring-1 ring-white/10"
              style={{ backgroundColor: color }}
            />
            {status}
          </span>
        ))}
      </div>

      <MapView stations={stations} />
    </AppShell>
  );
}
