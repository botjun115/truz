import {
  doc,
  onSnapshot,
  type Firestore,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { COLLECTIONS, teamCompletionDocId } from "@/lib/firebase/collections";
import type { TeamCompletion } from "@/types/team";

function readDate(value: unknown): Date | null {
  if (value && typeof value === "object" && "toDate" in value) {
    const toDate = (value as Timestamp).toDate;
    if (typeof toDate === "function") {
      const date = toDate.call(value);
      if (date instanceof Date && !Number.isNaN(date.getTime())) return date;
    }
  }
  return null;
}

export function readTeamCompletion(id: string, data: Record<string, unknown>): TeamCompletion | null {
  if (typeof data.teamId !== "string" || !data.teamId) return null;
  if (typeof data.date !== "string" || !data.date) return null;
  if (typeof data.uid !== "string" || !data.uid) return null;
  if (typeof data.videoUrl !== "string" || !data.videoUrl.startsWith("https://")) return null;
  return {
    id,
    teamId: data.teamId,
    date: data.date,
    uid: data.uid,
    videoUrl: data.videoUrl,
    createdAt: readDate(data.createdAt),
  };
}

export function subscribeTeamCompletions(
  db: Firestore,
  teamId: string,
  yyyymmdd: string,
  memberIds: string[],
  onChange: (completions: Record<string, TeamCompletion>) => void,
  onError: () => void,
): Unsubscribe {
  if (!teamId || !yyyymmdd || memberIds.length === 0) {
    onChange({});
    return () => undefined;
  }

  const current: Record<string, TeamCompletion> = {};
  const stops = memberIds.map((memberId) =>
    onSnapshot(
      doc(db, COLLECTIONS.teamCompletions, teamCompletionDocId(teamId, yyyymmdd, memberId)),
      (snapshot) => {
        if (!snapshot.exists()) {
          delete current[memberId];
          onChange({ ...current });
          return;
        }
        const completion = readTeamCompletion(snapshot.id, snapshot.data());
        if (!completion || completion.teamId !== teamId || completion.uid !== memberId) {
          delete current[memberId];
          onChange({ ...current });
          return;
        }
        current[memberId] = completion;
        onChange({ ...current });
      },
      () => onError(),
    ),
  );

  return () => {
    for (const stop of stops) stop();
  };
}

export async function submitTeamCompletion(input: {
  teamId: string;
  videoUrl: string;
  idToken: string;
}): Promise<void> {
  const response = await fetch("/api/team/complete", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      teamId: input.teamId,
      videoUrl: input.videoUrl,
    }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (response.ok) return;
  const message =
    payload && typeof payload === "object" && typeof (payload as { message?: unknown }).message === "string"
      ? (payload as { message: string }).message
      : "達成を保存できませんでした。";
  throw new Error(message);
}
