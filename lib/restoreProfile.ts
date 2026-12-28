import { collection, getDocs, query, where, type Firestore } from "firebase/firestore";
import { loadUserAvatar } from "@/lib/publicAvatar";
import { loadUserPrivacy } from "@/lib/privacy";
import type { UserProfile } from "@/types/profile";

export async function restoreProfileFromAccount(
  db: Firestore,
  uid: string,
): Promise<Partial<UserProfile> | null> {
  const snapshot = await getDocs(query(collection(db, "usernames"), where("uid", "==", uid)));
  let reservedName = "";
  snapshot.forEach((nameDoc) => {
    const name = nameDoc.data().name;
    if (!reservedName && typeof name === "string" && name.trim()) {
      reservedName = name.trim();
    }
  });

  const [avatarPublicUrl, isPrivate] = await Promise.all([
    loadUserAvatar(db, uid),
    loadUserPrivacy(db, uid),
  ]);

  if (!reservedName && !avatarPublicUrl) return null;

  return {
    name: reservedName || "You",
    avatarPublicUrl,
    isPrivate,
  };
}
