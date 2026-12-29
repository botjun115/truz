import { auth } from "@/lib/firebase/firebase";

export async function syncQuestReminder(input: {
  questId: string;
  questName: string;
  startTimestamp: number;
  startPhotoUrl: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await fetch("/api/quest-reminders", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        questId: input.questId,
        questName: input.questName,
        startTimestamp: input.startTimestamp,
        startPhotoUrl: input.startPhotoUrl,
      }),
    });
  } catch {
    // The next app open retries reminder registration.
  }
}

export async function clearQuestReminder(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await fetch("/api/quest-reminders", {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
      },
    });
  } catch {
    // Ending the quest still succeeds if reminder cleanup is delayed.
  }
}
