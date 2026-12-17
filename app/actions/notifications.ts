"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { markAllRead } from "@/lib/notifications";

/** "Mark all as read": saves the time for this signed-in person only. */
export async function markNotificationsReadAction() {
  const user = await getCurrentUser();
  if (!user) return;
  await markAllRead(user.id);
  revalidatePath("/", "layout");
}
