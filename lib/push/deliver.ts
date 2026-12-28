import { auth } from "@/lib/firebase/firebase";

export async function requestPushDelivery(input: {
  recipientId: string;
  notificationId: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.uid === input.recipientId || !input.notificationId) return;
  try {
    await fetch("/api/push/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        recipientId: input.recipientId,
        notificationId: input.notificationId,
      }),
    });
  } catch {
    // In-app notification remains even when Push delivery cannot be requested.
  }
}
