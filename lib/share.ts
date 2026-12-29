import { ROUTES } from "@/constants/routes";

export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

function appOrigin(): string {
  if (typeof window !== "undefined" && window.location.origin) {
    return window.location.origin;
  }
  return "https://www.truz.dev";
}

export function absoluteAppUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${appOrigin()}${normalized}`;
}

export function postSharePayload(input: {
  postId: string;
  authorName: string;
  text: string;
}): SharePayload {
  const snippet = input.text.trim().slice(0, 40);
  const text = snippet
    ? `${input.authorName}の投稿「${snippet}」`
    : `${input.authorName}の投稿`;
  return {
    title: `${input.authorName}の投稿`,
    text,
    url: absoluteAppUrl(ROUTES.post(input.postId)),
  };
}

export function profileSharePayload(input: {
  userId: string | null;
  name: string;
  isOwnProfile: boolean;
}): SharePayload {
  const path =
    input.userId && input.userId !== "user_me"
      ? ROUTES.userProfile(input.userId)
      : ROUTES.profile;
  return {
    title: `${input.name}のプロフィール`,
    text: `${input.name}のプロフィール`,
    url: absoluteAppUrl(path),
  };
}
