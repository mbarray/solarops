"use client";

import dynamic from "next/dynamic";
import type { Station } from "@/types";

const FleetMap = dynamic(
  () => import("@/components/map/FleetMap").then((m) => m.FleetMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[calc(100vh-14rem)] min-h-[480px] items-center justify-center rounded-xl border border-slate-800 bg-slate-900/50 text-sm text-slate-400">
        Loading map…
      </div>
    ),
  }
);

export function MapView({ stations }: { stations: Station[] }) {
  return <FleetMap stations={stations} />;
}
