import { AdminDirectoryManager } from "@/components/admin/AdminDirectoryManager";
import { AdminRoleGuide } from "@/components/admin/AdminRoleGuide";
import { AppShell } from "@/components/layout/AppShell";
import { requirePermission } from "@/lib/auth/session";
import { listStations, listUsers } from "@/lib/db/directory-db";
import type { UserPublic } from "@/types";
import { connection } from "next/server";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  // Ensure every request hits Redis — never serve a cached RSC shell.
  await connection();
  const user = await requirePermission("users");
  const [stations, directoryUsers] = await Promise.all([
    listStations(),
    listUsers(),
  ]);
  const users: UserPublic[] = directoryUsers.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    created_at: u.created_at,
  }));

  return (
    <AppShell
      activePath="/admin/users"
      titleKey="pages.usersTitle"
      descriptionKey="pages.usersDescription"
    >
      <AdminDirectoryManager
        initialStations={stations}
        initialUsers={users}
        currentUserId={user.id}
      />

      <AdminRoleGuide />
    </AppShell>
  );
}
