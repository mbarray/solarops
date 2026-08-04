"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Tooltip,
  useMap,
} from "react-leaflet";
import { latLngBounds } from "leaflet";
import type { Station } from "@/types";
import { AGADIR_CENTER, STATUS_MARKER_COLORS } from "@/lib/geo/agadir";
import { formatKw, formatPercent } from "@/lib/utils";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { cn } from "@/lib/utils";
import "leaflet/dist/leaflet.css";

type Basemap = "satellite" | "relief";

const BASEMAPS: Record<
  Basemap,
  {
    url: string;
    attribution: string;
    maxZoom: number;
    /** Label / roads overlays (satellite hybrid — place names like relief). */
    overlays?: Array<{ url: string; attribution?: string; maxZoom?: number }>;
  }
> = {
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxZoom: 19,
    overlays: [
      {
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        attribution: "Labels &copy; Esri",
        maxZoom: 19,
      },
      {
        url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
        attribution: "Roads &copy; Esri",
        maxZoom: 19,
      },
    ],
  },
  relief: {
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution:
      'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="http://viewfinderpanoramas.org">SRTM</a> | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
    maxZoom: 17,
  },
};

/** Fit once to station locations — ignore live power/status updates so zoom stays put. */
function FitStationBounds({ stations }: { stations: Station[] }) {
  const map = useMap();
  const fittedKeyRef = useRef<string | null>(null);

  const locationKey = stations
    .filter((s) => s.latitude != null && s.longitude != null)
    .map((s) => `${s.id}:${s.latitude}:${s.longitude}`)
    .sort()
    .join("|");

  useEffect(() => {
    if (!locationKey || fittedKeyRef.current === locationKey) return;

    const points = stations
      .filter((s) => s.latitude != null && s.longitude != null)
      .map((s) => [s.latitude!, s.longitude!] as [number, number]);
    if (points.length === 0) return;

    fittedKeyRef.current = locationKey;
    map.fitBounds(latLngBounds(points), { padding: [48, 48], maxZoom: 11 });
  }, [map, locationKey, stations]);

  return null;
}

export function FleetMap({ stations }: { stations: Station[] }) {
  const { messages, statusLabel } = useLocale();
  const [basemap, setBasemap] = useState<Basemap>("satellite");
  const mappable = stations.filter(
    (s) => s.latitude != null && s.longitude != null,
  );
  const layer = BASEMAPS[basemap];

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-800 ring-1 ring-slate-800/50">
      <div className="absolute right-3 top-3 z-[1000] flex overflow-hidden rounded-lg border border-slate-700 bg-slate-950/90 shadow-lg backdrop-blur">
        <button
          type="button"
          onClick={() => setBasemap("satellite")}
          className={cn(
            "px-3 py-1.5 text-xs font-medium transition-colors",
            basemap === "satellite"
              ? "bg-amber-500 text-slate-950"
              : "text-slate-300 hover:bg-slate-800 hover:text-white",
          )}
        >
          {messages.pages.mapSatellite}
        </button>
        <button
          type="button"
          onClick={() => setBasemap("relief")}
          className={cn(
            "px-3 py-1.5 text-xs font-medium transition-colors",
            basemap === "relief"
              ? "bg-amber-500 text-slate-950"
              : "text-slate-300 hover:bg-slate-800 hover:text-white",
          )}
        >
          {messages.pages.mapRelief}
        </button>
      </div>

      <MapContainer
        center={[AGADIR_CENTER.lat, AGADIR_CENTER.lng]}
        zoom={9}
        className="h-[calc(100vh-14rem)] min-h-[480px] w-full z-0 [&_.station-label]:border-0 [&_.station-label]:bg-slate-950/85 [&_.station-label]:px-2 [&_.station-label]:py-0.5 [&_.station-label]:text-[11px] [&_.station-label]:font-medium [&_.station-label]:text-white [&_.station-label]:shadow-md [&_.station-label]:before:hidden"
        scrollWheelZoom
      >
        <TileLayer
          key={`${basemap}-base`}
          attribution={layer.attribution}
          url={layer.url}
          maxZoom={layer.maxZoom}
        />
        {layer.overlays?.map((overlay, index) => (
          <TileLayer
            key={`${basemap}-overlay-${index}`}
            url={overlay.url}
            attribution={overlay.attribution}
            maxZoom={overlay.maxZoom ?? layer.maxZoom}
            zIndex={200 + index}
          />
        ))}
        <FitStationBounds stations={mappable} />

        {mappable.map((station) => (
          <CircleMarker
            key={station.id}
            center={[station.latitude!, station.longitude!]}
            radius={10}
            pathOptions={{
              color: "#ffffff",
              fillColor: STATUS_MARKER_COLORS[station.status] ?? "#94a3b8",
              fillOpacity: 0.95,
              weight: 2,
            }}
          >
            <Tooltip
              permanent
              direction="top"
              offset={[0, -12]}
              className="station-label"
            >
              {station.name}
            </Tooltip>
            <Popup>
              <div className="min-w-[180px] space-y-1 text-sm text-slate-800">
                <p className="font-semibold">{station.name}</p>
                <p className="text-xs text-slate-600">{station.location}</p>
                <p>
                  <span className="font-medium">
                    {messages.metrics.currentOutput}:
                  </span>{" "}
                  {formatKw(station.current_output_kw)}
                </p>
                <p>
                  <span className="font-medium">
                    {messages.metrics.efficiency}:
                  </span>{" "}
                  {formatPercent(station.efficiency)}
                </p>
                <p>
                  <span className="font-medium">
                    {messages.station.status}:
                  </span>{" "}
                  {statusLabel(station.status)}
                </p>
                <Link
                  href={`/stations/${station.id}`}
                  className="mt-2 inline-block text-xs font-medium text-amber-700 hover:underline"
                >
                  {messages.station.details} →
                </Link>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
