"use client";

import { useLocale } from "@/components/i18n/LocaleProvider";

export function AdminRoleGuide() {
  const { messages } = useLocale();
  const a = messages.admin;

  return (
    <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/50 p-5">
      <h2 className="font-medium text-white">{a.rolePermissions}</h2>
      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="font-medium text-purple-400">
            {messages.auth.roleAdmin}
          </dt>
          <dd className="mt-1 text-slate-400">{a.adminDesc}</dd>
        </div>
        <div>
          <dt className="font-medium text-blue-400">
            {messages.auth.roleOperator}
          </dt>
          <dd className="mt-1 text-slate-400">{a.operatorDesc}</dd>
        </div>
        <div>
          <dt className="font-medium text-emerald-400">
            {messages.auth.roleTechnician}
          </dt>
          <dd className="mt-1 text-slate-400">{a.technicianDesc}</dd>
        </div>
      </dl>
    </div>
  );
}
