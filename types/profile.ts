export type ProfileThemePreference = "dark" | "light" | "system";

export interface UserProfile {
  id: string;
  name: string;
  bio: string;
  avatarDataUrl: string | null;
  avatarPublicUrl?: string | null;
  coverDataUrl: string | null;
  coverPublicUrl?: string | null;
  isPrivate: boolean;
  theme: ProfileThemePreference;
}