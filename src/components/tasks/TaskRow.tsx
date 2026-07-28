"use client";

import { StatusBadge } from "@/components/ui/StatusBadge";
import type { TechnicianTask } from "@/types";
import { format } from "date-fns";
import { useRouter } from "next/navigation";

export function TaskRow({
  task,
  canManage = false,
}: {
  task: TechnicianTask;
  canManage?: boolean;
}) {
  const router = useRouter();

  async function handleComplete() {
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: task.id, status: "completed" }),
    });
    router.refresh();
  }

  async function handleStart() {
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: task.id, status: "in_progress" }),
    });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={task.status} />
          <span className="text-xs text-slate-500">{task.technician_name}</span>
        </div>
        <h3 className="mt-2 font-medium text-white">{task.title}</h3>
        <p className="mt-1 text-xs text-slate-500">
          {task.station_name} · {task.ticket_title}
        </p>
        {task.notes && (
          <p className="mt-1 text-sm text-slate-400">{task.notes}</p>
        )}
        {task.due_date && (
          <p className="mt-2 text-xs text-slate-500">
            Due {format(new Date(task.due_date), "MMM d, yyyy HH:mm")}
          </p>
        )}
      </div>

      {canManage && task.status !== "completed" && (
        <div className="flex shrink-0 gap-2">
          {task.status === "pending" && (
            <button
              onClick={handleStart}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              Start
            </button>
          )}
          <button
            onClick={handleComplete}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500"
          >
            Complete
          </button>
        </div>
      )}
    </div>
  );
}
