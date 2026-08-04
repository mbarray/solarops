import { cn, statusColor } from "@/lib/utils";

const colorMap = {
  green: "bg-emerald-500/15 text-emerald-400 ring-emerald-500/30",
  amber: "bg-amber-500/15 text-amber-400 ring-amber-500/30",
  red: "bg-red-500/15 text-red-400 ring-red-500/30",
  blue: "bg-blue-500/15 text-blue-400 ring-blue-500/30",
  slate: "bg-slate-500/15 text-slate-400 ring-slate-500/30",
};

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const color = statusColor(status);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        colorMap[color],
        className,
      )}
    >
      {label ?? status.replace(/_/g, " ")}
    </span>
  );
}

export function SeverityBadge({
  severity,
  label,
}: {
  severity: string;
  label?: string;
}) {
  const color = statusColor(severity);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ring-1 ring-inset",
        colorMap[color],
      )}
    >
      {label ?? severity}
    </span>
  );
}
