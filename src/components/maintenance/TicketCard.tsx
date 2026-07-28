"use client";

import { StatusBadge } from "@/components/ui/StatusBadge";
import type { MaintenanceTicket } from "@/types";
import { format, formatDistanceToNow } from "date-fns";
import { useRouter } from "next/navigation";
import { User, Calendar } from "lucide-react";

export function TicketCard({
  ticket,
  canManage = false,
}: {
  ticket: MaintenanceTicket;
  canManage?: boolean;
}) {
  const router = useRouter();

  async function advanceStatus() {
    const flow: Record<string, string> = {
      open: "scheduled",
      scheduled: "in_progress",
      in_progress: "completed",
    };
    const next = flow[ticket.status];
    if (!next) return;

    await fetch("/api/tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: ticket.id, status: next }),
    });
    router.refresh();
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={ticket.priority} />
            <StatusBadge status={ticket.status} />
            <span className="text-xs capitalize text-slate-500">
              {ticket.type}
            </span>
          </div>
          <h3 className="mt-2 font-medium text-white">{ticket.title}</h3>
          {ticket.description && (
            <p className="mt-1 text-sm text-slate-400">{ticket.description}</p>
          )}
        </div>
        {!canManage ? null : !["completed", "cancelled"].includes(ticket.status) && (
          <button
            onClick={advanceStatus}
            className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-500"
          >
            Advance
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
        <span className="font-medium text-slate-400">{ticket.station_name}</span>
        {ticket.assigned_to && (
          <span className="flex items-center gap-1">
            <User className="h-3 w-3" />
            {ticket.assigned_to}
          </span>
        )}
        {ticket.scheduled_date && (
          <span className="flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {format(new Date(ticket.scheduled_date), "MMM d, yyyy")}
          </span>
        )}
        <span>
          Created{" "}
          {formatDistanceToNow(new Date(ticket.created_at), {
            addSuffix: true,
          })}
        </span>
      </div>
    </div>
  );
}
