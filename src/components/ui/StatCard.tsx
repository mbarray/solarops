import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = "amber",
}: {
  label: string;
  value: string;
  subtext?: string;
  icon: LucideIcon;
  accent?: "amber" | "emerald" | "red" | "blue";
}) {
  const accents = {
    amber: "text-amber-400 bg-amber-500/10 ring-amber-500/20",
    emerald: "text-emerald-400 bg-emerald-500/10 ring-emerald-500/20",
    red: "text-red-400 bg-red-500/10 ring-red-500/20",
    blue: "text-blue-400 bg-blue-500/10 ring-blue-500/20",
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 ring-1 ring-slate-800/50">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-slate-400">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-white">
            {value}
          </p>
          {subtext && (
            <p className="mt-1 text-xs text-slate-500">{subtext}</p>
          )}
        </div>
        <div
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-lg ring-1",
            accents[accent],
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
