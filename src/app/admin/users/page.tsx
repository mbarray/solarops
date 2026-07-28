import { AppShell } from "@/components/layout/AppShell";
import { getAllUsers } from "@/lib/auth/users";
import { requirePermission } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  await requirePermission("users");
  const users = getAllUsers();

  return (
    <AppShell
      activePath="/admin/users"
      title="User Management"
      description="Admin-only — fleet access control"
    >
      <div className="overflow-hidden rounded-xl border border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-900/80 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 bg-slate-900/30">
            {users.map((user) => (
              <tr key={user.id}>
                <td className="px-4 py-3 font-medium text-white">{user.name}</td>
                <td className="px-4 py-3 text-slate-400">{user.email}</td>
                <td className="px-4 py-3 capitalize text-amber-400">{user.role}</td>
                <td className="px-4 py-3 text-slate-500">
                  {new Date(user.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        <h2 className="font-medium text-white">Role permissions</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-3 text-sm">
          <div>
            <dt className="font-medium text-purple-400">Admin</dt>
            <dd className="mt-1 text-slate-400">
              Full access — dashboard, stations, alerts, maintenance, telemetry, user management
            </dd>
          </div>
          <div>
            <dt className="font-medium text-blue-400">Operator</dt>
            <dd className="mt-1 text-slate-400">
              Supervise operations — manage alerts and maintenance tickets, view telemetry
            </dd>
          </div>
          <div>
            <dt className="font-medium text-emerald-400">Technician</dt>
            <dd className="mt-1 text-slate-400">
              Field work — view stations, start and complete assigned tasks
            </dd>
          </div>
        </dl>
      </div>
    </AppShell>
  );
}
