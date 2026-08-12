import { AppShell } from "@/components/layout/AppShell";
import { TechnicianAssignmentsView } from "@/components/tasks/TechnicianAssignmentsView";
import { getAllTasks, getAllTickets } from "@/lib/db/queries";
import { listTechnicianOptions } from "@/lib/db/directory-db";
import { requirePermission } from "@/lib/auth/session";
import { getServerLocale } from "@/lib/i18n/server";
import { connection } from "next/server";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  await connection();
  const user = await requirePermission("tasks");
  const locale = await getServerLocale();
  const [allTasks, tickets, technicians] = await Promise.all([
    getAllTasks(undefined, locale),
    getAllTickets(undefined, locale),
    listTechnicianOptions(),
  ]);
  let tasks = allTasks;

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
