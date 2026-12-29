import { auth, db } from "@/lib/firebase/firebase";
import { recordProfileShare } from "@/lib/profileShares";
import type { SharePayload } from "@/lib/share";

function creditCompletedShare() {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  void recordProfileShare(db, uid).catch(() => undefined);
}

export function canUseNativeShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

export async function sendShareAndCredit(payload: SharePayload): Promise<boolean> {
  if (!canUseNativeShare()) return false;
  try {
    await navigator.share({
      title: payload.title,
      text: payload.text,
      url: payload.url,
    });
    creditCompletedShare();
    return true;
  } catch {
    return false;
  }
}
