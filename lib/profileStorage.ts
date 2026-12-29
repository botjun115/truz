import type { UserProfile } from "@/types/profile";

const STORAGE_KEY = "truz-profile-v1";
const UID_KEY = "truz-profile-uid-v1";

export const DEFAULT_PROFILE: UserProfile = {
  id: "user_me",
  name: "あなた",
  bio: "",
  avatarDataUrl: null,
  coverDataUrl: null,
  isPrivate: false,
  theme: "dark",

};

function isUserProfile(value: unknown): value is UserProfile {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === "string" &&
    typeof p.name === "string" &&
    typeof p.bio === "string" &&
    (p.avatarDataUrl === null || typeof p.avatarDataUrl === "string") &&
    (p.avatarPublicUrl === undefined ||
      p.avatarPublicUrl === null ||
      typeof p.avatarPublicUrl === "string") &&
    (p.coverDataUrl === null || typeof p.coverDataUrl === "string") &&
    (p.coverPublicUrl === undefined ||
      p.coverPublicUrl === null ||
      typeof p.coverPublicUrl === "string") &&
    typeof p.isPrivate === "boolean" &&
    (p.theme === "dark" || p.theme === "light" || p.theme === "system") 
    
  );
}

function scopedKey(uid: string): string {
  return `${STORAGE_KEY}:${uid}`;
}

function readBoundUid(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const uid = window.localStorage.getItem(UID_KEY);
    return uid && uid.trim() ? uid : null;
  } catch {
    return null;
  }
}

export function bindProfileUid(uid: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (uid) window.localStorage.setItem(UID_KEY, uid);
    else window.localStorage.removeItem(UID_KEY);
  } catch {
    // Ignore storage access errors; profile load falls back to defaults.
  }
}

function readRawProfile(uid: string | null): string | null {
  if (typeof window === "undefined") return null;
  try {
    if (uid) {
      const scoped = window.localStorage.getItem(scopedKey(uid));
      if (scoped) return scoped;

      const legacy = window.localStorage.getItem(STORAGE_KEY);
      const boundUid = readBoundUid();
      if (legacy && boundUid === uid) {
        window.localStorage.setItem(scopedKey(uid), legacy);
        return legacy;
      }
      return null;
    }

    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function hasStoredProfile(): boolean {
  return readRawProfile(readBoundUid()) !== null;
}

export function hasStoredProfileForUid(uid: string | null): boolean {
  return readRawProfile(uid) !== null;
}

export function clearDeletedAccountStorage(uid: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(scopedKey(uid));
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(UID_KEY);
  } catch {
    // Ignore storage access errors; the next session starts from defaults.
  }
}

export function loadProfileForUid(uid: string | null): UserProfile {
  if (typeof window === "undefined") return DEFAULT_PROFILE;
  try {
    const raw = readRawProfile(uid);
    if (!raw) return DEFAULT_PROFILE;
    const parsed: unknown = JSON.parse(raw);
    if (isUserProfile(parsed)) return parsed;
    return DEFAULT_PROFILE;
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function loadProfile(): UserProfile {
  return loadProfileForUid(readBoundUid());
}

/**
 * UserProfile全体をJSONで保存。
 * 成功でtrue、容量超過などで失敗した場合はfalse(呼び出し側が通知できるように)。
 */
export function saveProfile(profile: UserProfile): boolean {
  if (typeof window === "undefined") return false;
  try {
    const uid = readBoundUid();
    const payload = JSON.stringify(profile);
    if (uid) {
      window.localStorage.setItem(scopedKey(uid), payload);
    }
    window.localStorage.setItem(STORAGE_KEY, payload);
    return true;
  } catch {
    return false;
  }
}
