import { AppShell } from "@/components/layout/AppShell";
import { TechnicianAssignmentsView } from "@/components/tasks/TechnicianAssignmentsView";
import { getAllTasks, getAllTickets } from "@/lib/db/queries";
import { getAllUsers } from "@/lib/auth/users";
import { requirePermission } from "@/lib/auth/session";
import { getServerLocale } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const user = await requirePermission("tasks");
  const locale = await getServerLocale();
  let tasks = await getAllTasks(undefined, locale);
  const tickets = await getAllTickets(undefined, locale);
  const technicians = getAllUsers()
    .filter((u) => u.role === "technician")
    .map((u) => ({ name: u.name }));

  if (user.role === "technician") {
    tasks = tasks.filter((task) => task.technician_name === user.name);
  }

  const pending = tasks.filter((task) => task.status === "pending").length;
  const inProgress = tasks.filter(
    (task) => task.status === "in_progress",
  ).length;

  return (
    <AppShell
      activePath="/tasks"
      titleKey="pages.tasksTitle"
      descriptionKey="pages.tasksDescription"
      descriptionVars={{ pending, active: inProgress }}
    >
      <TechnicianAssignmentsView
        tasks={tasks}
        tickets={tickets}
        technicians={technicians}
        currentUser={user}
      />
    </AppShell>
  );
}
