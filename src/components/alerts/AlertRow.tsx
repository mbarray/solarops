"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SeverityBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { AlertAssignModal } from "@/components/alerts/AlertAssignModal";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { interpolate } from "@/lib/i18n/format";
import { formatLocalizedDateTime } from "@/lib/i18n/date";
import { alertStatusForTicket } from "@/lib/ops/status-sync";
import type { Alert, MaintenanceTicket, TechnicianTask } from "@/types";
import { formatDistanceToNow } from "date-fns";
import { fr as frLocale, enUS } from "date-fns/locale";

export function AlertRow({
  alert: alertProp,
  linkedTicket,
  linkedTasks = [],
  canManage = false,
  technicians = [],
  onChanged,
}: {
  alert: Alert;
  linkedTicket?: MaintenanceTicket;
  linkedTasks?: TechnicianTask[];
  canManage?: boolean;
  technicians?: Array<{ name: string }>;
  onChanged?: (alert: Alert) => void;
}) {
  const { messages, locale, statusLabel } = useLocale();
  const a = messages.alerts;
  const dateLocale = locale === "fr" ? frLocale : enUS;

  const [alert, setAlert] = useState(alertProp);
  const [assignOpen, setAssignOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Derive display status from linked ticket (same sync model as maintenance ↔ tasks).
  const derivedStatus =
    (linkedTicket && alertStatusForTicket(linkedTicket.status)) || alert.status;
  const displayAlert: Alert = {
    ...alert,
    status: derivedStatus,
    ticket_id: linkedTicket?.id ?? alert.ticket_id ?? null,
    resolved_at:
      derivedStatus === "resolved"
        ? alert.resolved_at ?? linkedTicket?.completed_at ?? null
        : null,
  };

  useEffect(() => {
    setAlert(alertProp);
  }, [alertProp]);

  async function closeAlert() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id: alert.id, action: "close" }),
      });
      const data = (await res.json().catch(() => null)) as {
        alert?: Alert;
        error?: string;
      } | null;
      if (!res.ok || !data?.alert) {
        setError(data?.error ?? a.assignError);
        return;
      }
      setAlert(data.alert);
      onChanged?.(data.alert);
    } catch {
      setError(a.assignError);
    } finally {
      setBusy(false);
    }
  }

  const isOpen = displayAlert.status === "open" && !displayAlert.ticket_id;
  const isAcknowledged =
    displayAlert.status === "acknowledged" || Boolean(displayAlert.ticket_id);
  const primaryTask = linkedTasks[0];
  const ticketActive =
    linkedTicket &&
    !["completed", "cancelled"].includes(linkedTicket.status);

  return (
    <>
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge
              severity={displayAlert.severity}
              label={statusLabel(displayAlert.severity)}
            />
            <StatusBadge
              status={displayAlert.status}
              label={statusLabel(displayAlert.status)}
            />
            <span className="text-xs text-slate-500">
              {displayAlert.type.replace(/_/g, " ")}
            </span>
          </div>
          <h3 className="mt-2 font-medium text-white">{displayAlert.title}</h3>
          {displayAlert.message && (
            <p className="mt-1 text-sm text-slate-400">{displayAlert.message}</p>
          )}
          <p className="mt-2 text-xs text-slate-500">
            {displayAlert.station_name} ·{" "}
            {formatDistanceToNow(new Date(displayAlert.created_at), {
              addSuffix: true,
              locale: dateLocale,
            })}
          </p>

          {linkedTicket ? (
            <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/maintenance"
                  className="text-xs font-medium text-amber-400 hover:text-amber-300"
                >
                  {interpolate(a.linkedTicket, { id: linkedTicket.id })} →
                </Link>
                <StatusBadge
                  status={linkedTicket.status}
                  label={`${messages.nav.maintenance}: ${statusLabel(linkedTicket.status)}`}
                />
                {primaryTask ? (
                  <StatusBadge
                    status={primaryTask.status}
                    label={`${messages.nav.technicianTasks}: ${statusLabel(primaryTask.status)}`}
                  />
                ) : null}
              </div>
              {linkedTicket.assigned_to ? (
                <p className="mt-1 text-xs text-slate-400">
                  {linkedTicket.assigned_to}
                  {primaryTask ? ` · ${statusLabel(primaryTask.status)}` : ""}
                </p>
              ) : null}
              {(linkedTicket.scheduled_date ||
                linkedTicket.assigned_at ||
                primaryTask?.created_at) && (
                <p className="mt-1 text-xs text-slate-500">
                  {linkedTicket.scheduled_date
                    ? `${messages.tickets.scheduledDate}: ${formatLocalizedDateTime(linkedTicket.scheduled_date, locale)}`
                    : null}
                  {linkedTicket.scheduled_date &&
                  (linkedTicket.assigned_at || primaryTask?.created_at)
                    ? " · "
                    : null}
                  {linkedTicket.assigned_at || primaryTask?.created_at
                    ? `${messages.tickets.assignedAt}: ${formatLocalizedDateTime(
                        linkedTicket.assigned_at ?? primaryTask!.created_at,
                        locale,
                      )}`
                    : null}
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500">{a.linkedTicketHint}</p>
            </div>
          ) : null}

          {error ? <p className="mt-2 text-xs text-red-400">{error}</p> : null}
        </div>

        {canManage && displayAlert.status !== "resolved" && (
          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
            {isOpen ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setAssignOpen(true);
                  }}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-500"
                >
                  {a.assignWork}
                </button>
                <button
                  type="button"
                  onClick={() => void closeAlert()}
                  disabled={busy}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-50"
                >
                  {busy ? "…" : a.closeWithoutTicket}
                </button>
              </>
            ) : isAcknowledged ? (
              <>
                {ticketActive ? (
                  <Link
                    href="/tasks"
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-center text-xs font-medium text-white transition-colors hover:bg-amber-500"
                  >
                    {messages.nav.technicianTasks} →
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => void closeAlert()}
                  disabled={busy}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
                >
                  {busy
                    ? "…"
                    : ticketActive
                      ? a.closeAndCancelWork
                      : a.resolve}
                </button>
              </>
            ) : null}
          </div>
        )}
      </div>

      {assignOpen && (
        <AlertAssignModal
          alert={displayAlert}
          technicians={technicians}
          onClose={() => setAssignOpen(false)}
          onAssigned={({ alert: next }) => {
            setAlert(next);
            setAssignOpen(false);
            setError("");
            onChanged?.(next);
          }}
        />
      )}
    </>
  );
}
