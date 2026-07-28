import { AppShell } from "@/components/layout/AppShell";
import { TaskRow } from "@/components/tasks/TaskRow";
import { getAllTasks } from "@/lib/db/queries";
import { requirePermission } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const user = await requirePermission("tasks");
  let tasks = getAllTasks();

  if (user.role === "technician") {
    tasks = tasks.filter((t) => t.technician_name === user.name);
  }

  const pending = tasks.filter((t) => t.status === "pending").length;
  const inProgress = tasks.filter((t) => t.status === "in_progress").length;

  return (
    <AppShell
      activePath="/tasks"
      title="Technician Tasks"
      description={
        user.role === "technician"
          ? `${pending} pending · ${inProgress} in progress · your assignments`
          : `${pending} pending · ${inProgress} in progress`
      }
    >
      <div className="space-y-3">
        {tasks.length === 0 ? (
          <p className="text-sm text-slate-500">No tasks assigned.</p>
        ) : (
          tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              canManage={
                user.role === "admin" ||
                user.role === "operator" ||
                task.technician_name === user.name
              }
            />
          ))
        )}
      </div>
    </AppShell>
  );
}
