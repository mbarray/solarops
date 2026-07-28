"use client";

import Link from "next/link";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import type { Station } from "@/types";
import { AGADIR_CENTER, STATUS_MARKER_COLORS } from "@/lib/geo/agadir";
import { formatKw, formatPercent } from "@/lib/utils";
import "leaflet/dist/leaflet.css";

export function FleetMap({ stations }: { stations: Station[] }) {
  const mappable = stations.filter((s) => s.latitude && s.longitude);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 ring-1 ring-slate-800/50">
      <MapContainer
        center={[AGADIR_CENTER.lat, AGADIR_CENTER.lng]}
        zoom={9}
        className="h-[calc(100vh-14rem)] min-h-[480px] w-full z-0"
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {mappable.map((station) => (
          <CircleMarker
            key={station.id}
            center={[station.latitude!, station.longitude!]}
            radius={10}
            pathOptions={{
              color: STATUS_MARKER_COLORS[station.status] ?? "#94a3b8",
              fillColor: STATUS_MARKER_COLORS[station.status] ?? "#94a3b8",
              fillOpacity: 0.85,
              weight: 2,
            }}
          >
            <Popup>
              <div className="min-w-[180px] space-y-1 text-sm text-slate-800">
                <p className="font-semibold">{station.name}</p>
                <p className="text-xs text-slate-600">{station.location}</p>
                <p>
                  <span className="font-medium">Output:</span>{" "}
                  {formatKw(station.current_output_kw)}
                </p>
                <p>
                  <span className="font-medium">Efficiency:</span>{" "}
                  {formatPercent(station.efficiency)}
                </p>
                <p className="capitalize">
                  <span className="font-medium">Status:</span> {station.status}
                </p>
                <Link
                  href={`/stations/${station.id}`}
                  className="mt-2 inline-block text-xs font-medium text-amber-700 hover:underline"
                >
                  View station →
                </Link>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
