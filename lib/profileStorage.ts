import type { UserProfile } from "@/types/profile";

const STORAGE_KEY = "truz-profile-v1";

export const DEFAULT_PROFILE: UserProfile = {
  id: "user_me",
  name: "You",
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
    typeof p.isPrivate === "boolean" &&
    (p.theme === "dark" || p.theme === "light" || p.theme === "system") 
    
  );
}

export function hasStoredProfile(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadProfile(): UserProfile {
  if (typeof window === "undefined") return DEFAULT_PROFILE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed: unknown = JSON.parse(raw);
    if (isUserProfile(parsed)) return parsed;
    return DEFAULT_PROFILE;
  } catch {
    return DEFAULT_PROFILE;
  }
}

/**
 * UserProfile全体をJSONで保存。
 * 成功でtrue、容量超過などで失敗した場合はfalse(呼び出し側が通知できるように)。
 */
export function saveProfile(profile: UserProfile): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}