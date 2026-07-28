"use client";

import { SeverityBadge, StatusBadge } from "@/components/ui/StatusBadge";
import type { Alert } from "@/types";
import { formatDistanceToNow } from "date-fns";
import { useRouter } from "next/navigation";

export function AlertRow({
  alert,
  canManage = false,
}: {
  alert: Alert;
  canManage?: boolean;
}) {
  const router = useRouter();

  async function handleAction(status: string) {
    await fetch("/api/alerts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: alert.id, status }),
    });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={alert.severity} />
          <StatusBadge status={alert.status} />
          <span className="text-xs text-slate-500">{alert.type.replace(/_/g, " ")}</span>
        </div>
        <h3 className="mt-2 font-medium text-white">{alert.title}</h3>
        {alert.message && (
          <p className="mt-1 text-sm text-slate-400">{alert.message}</p>
        )}
        <p className="mt-2 text-xs text-slate-500">
          {alert.station_name} ·{" "}
          {formatDistanceToNow(new Date(alert.created_at), { addSuffix: true })}
        </p>
      </div>

      {canManage && alert.status !== "resolved" && (
        <div className="flex shrink-0 gap-2">
          {alert.status === "open" && (
            <button
              onClick={() => handleAction("acknowledged")}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              Acknowledge
            </button>
          )}
          <button
            onClick={() => handleAction("resolved")}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500"
          >
            Resolve
          </button>
        </div>
      )}
    </div>
  );
}
