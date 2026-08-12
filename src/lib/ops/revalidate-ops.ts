import { revalidatePath } from "next/cache";

/** Invalidate maintenance + assignments pages after ticket/task mutations. */
export function revalidateOpsPages() {
  revalidatePath("/maintenance");
  revalidatePath("/tasks");
  revalidatePath("/maintenance/ai");
  revalidatePath("/alerts");
  revalidatePath("/");
}

/** Invalidate pages that list stations or users after directory CRUD. */
export function revalidateDirectoryPages() {
  revalidatePath("/", "layout");
  revalidatePath("/stations", "page");
  revalidatePath("/map", "page");
  revalidatePath("/alerts", "page");
  revalidatePath("/maintenance", "page");
  revalidatePath("/maintenance/ai", "page");
  revalidatePath("/tasks", "page");
  revalidatePath("/telemetry", "page");
  revalidatePath("/admin/users", "page");
}
