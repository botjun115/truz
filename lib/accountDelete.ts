import { auth } from "@/lib/firebase/firebase";
import { clearDeletedAccountStorage } from "@/lib/profileStorage";

export async function deleteOwnAccount(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("ログインしていないため、アカウントを削除できません。");
  }

  const token = await user.getIdToken();
  const response = await fetch("/api/account/delete", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    throw new Error("アカウントを削除できませんでした。");
  }

  clearDeletedAccountStorage(user.uid);
  window.location.assign("/");
}
