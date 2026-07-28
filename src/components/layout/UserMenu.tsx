"use client";

import { useRouter } from "next/navigation";
import type { UserPublic } from "@/types";
import { LogOut, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";

const roleColors = {
  admin: "bg-purple-500/10 text-purple-400 ring-purple-500/30",
  operator: "bg-blue-500/10 text-blue-400 ring-blue-500/30",
  technician: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/30",
};

export function UserMenu({ user }: { user: UserPublic }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch {
      window.location.href = "/login";
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-white">{user.name}</p>
        <p className="truncate text-xs text-slate-500">{user.email}</p>
        <span
          className={cn(
            "mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset",
            roleColors[user.role],
          )}
        >
          <User className="h-3 w-3 shrink-0" />
          {user.role}
        </span>
      </div>

      <button
        type="button"
        onClick={handleLogout}
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:border-slate-600 hover:bg-slate-800 hover:text-white disabled:opacity-50"
      >
        <LogOut className="h-4 w-4 shrink-0" />
        {loading ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
