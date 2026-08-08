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
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { navItemsForRole } from "@/lib/auth/permissions";
import type { UserPublic } from "@/types";
import { UserMenu } from "./UserMenu";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { NAV_LABEL_KEY } from "@/lib/i18n/nav";
import type { Permission } from "@/lib/auth/permissions";
import { AlbarrayLogo } from "@/components/brand/AlbarrayLogo";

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

const STORAGE_KEY = "solarops-sidebar-collapsed";

export function Sidebar({
  activePath,
  user,
}: {
  activePath: string;
  user: UserPublic;
}) {
  const { messages } = useLocale();
  const navItems = navItemsForRole(user.role);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "1") setCollapsed(true);
    } catch {
      /* ignore */
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  return (
    <aside
      className={cn(
        "sticky top-0 z-40 flex h-dvh shrink-0 flex-col border-r border-slate-800 bg-slate-950 transition-[width] duration-200 ease-out",
        collapsed ? "w-[4.25rem]" : "w-64",
      )}
    >
      <div
        className={cn(
          "border-b border-slate-800",
          collapsed ? "px-2 py-3" : "px-4 py-4",
        )}
      >
        {collapsed ? (
          <Link
            href="/"
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-white p-1.5 ring-1 ring-slate-200/70"
            title="Albarray Consulting"
          >
            <img
              src="/brand/albarray-mark.svg"
              alt="Albarray"
              width={32}
              height={32}
              className="h-7 w-7"
            />
          </Link>
        ) : (
          <>
            <AlbarrayLogo className="w-full" size="md" />
            <p className="mt-2 text-center text-[11px] tracking-wide text-slate-500">
              SolarOps · {messages.nav.platformTagline}
            </p>
          </>
        )}
      </div>

      <div className={cn(collapsed ? "px-2 pt-3" : "px-4 pt-4")}>
        <button
          type="button"
          onClick={toggleCollapsed}
          className={cn(
            "flex w-full items-center rounded-lg border border-slate-800 bg-slate-900/60 text-slate-400 transition-colors hover:border-slate-700 hover:bg-slate-900 hover:text-amber-300",
            collapsed ? "justify-center px-2 py-2" : "justify-between gap-2 px-3 py-2",
          )}
          aria-expanded={!collapsed}
          aria-label={
            collapsed ? messages.common.expandSidebar : messages.common.collapseSidebar
          }
          title={
            collapsed ? messages.common.expandSidebar : messages.common.collapseSidebar
          }
        >
          {!collapsed ? (
            <span className="text-xs font-medium">
              {messages.common.collapseSidebar}
            </span>
          ) : null}
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4 shrink-0" />
          ) : (
            <PanelLeftClose className="h-4 w-4 shrink-0" />
          )}
        </button>
      </div>

      <div className={cn(collapsed ? "px-2 pt-3" : "px-4 pt-4")}>
        <LocaleSwitcher
          className={cn(collapsed ? "w-full justify-center" : "w-full justify-center")}
          compact={collapsed}
        />
      </div>

      <nav className={cn("flex-1 space-y-1", collapsed ? "p-2" : "p-4")}>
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
              title={label}
              className={cn(
                "flex items-center rounded-lg text-sm font-medium transition-colors",
                collapsed
                  ? "justify-center px-2 py-2.5"
                  : "gap-3 px-3 py-2.5",
                active
                  ? "bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/20"
                  : "text-slate-400 hover:bg-slate-900 hover:text-slate-200",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed ? <span className="truncate">{label}</span> : null}
            </Link>
          );
        })}
      </nav>

      <div
        className={cn(
          "border-t border-slate-800",
          collapsed ? "p-2" : "p-4",
        )}
      >
        <UserMenu user={user} collapsed={collapsed} />
      </div>
    </aside>
  );
}
