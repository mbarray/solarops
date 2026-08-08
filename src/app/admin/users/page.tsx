import { AdminDirectoryManager } from "@/components/admin/AdminDirectoryManager";
import { AdminRoleGuide } from "@/components/admin/AdminRoleGuide";
import { AppShell } from "@/components/layout/AppShell";
import { getAllUsers } from "@/lib/auth/users";
import { requirePermission } from "@/lib/auth/session";
import { ensureDirectoryLoaded } from "@/lib/db/directory-store";
import { getAllStations } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const user = await requirePermission("users");
  await ensureDirectoryLoaded();
  const users = getAllUsers();
  const stations = getAllStations();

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
