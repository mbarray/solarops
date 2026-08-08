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
  revalidatePath("/");
  revalidatePath("/stations");
  revalidatePath("/map");
  revalidatePath("/alerts");
  revalidatePath("/maintenance");
  revalidatePath("/maintenance/ai");
  revalidatePath("/tasks");
  revalidatePath("/telemetry");
  revalidatePath("/admin/users");
}
