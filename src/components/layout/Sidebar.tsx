"use client";

import Link from "next/link";
import {
  LayoutDashboard,
  Sun,
  Bell,
  Wrench,
  ClipboardList,
  Radio,
  Map,
  Users,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { navItemsForRole } from "@/lib/auth/permissions";
import type { UserPublic } from "@/types";
import { UserMenu } from "./UserMenu";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { NAV_LABEL_KEY } from "@/lib/i18n/nav";
import type { Permission } from "@/lib/auth/permissions";

const ICONS = {
  dashboard: LayoutDashboard,
  stations: Sun,
  map: Map,
  alerts: Bell,
  maintenance: Wrench,
  tasks: ClipboardList,
  telemetry: Radio,
  users: Users,
} as const;

export function Sidebar({
  activePath,
  user,
}: {
  activePath: string;
  user: UserPublic;
}) {
  const { messages } = useLocale();
  const navItems = navItemsForRole(user.role);

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-950">
      <div className="flex items-center gap-3 border-b border-slate-800 px-6 py-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-500/30">
          <Zap className="h-5 w-5 text-amber-400" />
        </div>
        <div>
          <p className="text-sm font-semibold tracking-wide text-white">
            SolarOps
          </p>
          <p className="text-xs text-slate-500">{messages.nav.platformTagline}</p>
        </div>
      </div>

      <div className="px-4 pt-4">
        <LocaleSwitcher className="w-full justify-center" />
      </div>

      <nav className="flex-1 space-y-1 p-4">
        {navItems.map(({ href, permission }) => {
          const Icon = ICONS[permission as keyof typeof ICONS] ?? LayoutDashboard;
          const labelKey = NAV_LABEL_KEY[permission as Permission];
          const label = messages.nav[labelKey];
          const active =
            href === "/"
              ? activePath === "/"
              : activePath.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/20"
                  : "text-slate-400 hover:bg-slate-900 hover:text-slate-200",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <UserMenu user={user} />
      </div>
    </aside>
  );
}
