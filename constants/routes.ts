export const ROUTES = {
  home: "/",
  profile: "/profile",
  editProfile: "/profile/edit",
  userProfile: (userId: string) => `/profile/${encodeURIComponent(userId)}`,
  post: (postId: string) => `/post/${encodeURIComponent(postId)}`,
  sharePost: (postId: string) => `/s/${encodeURIComponent(postId)}`,
  camera: "/camera",
  quest: "/quest",
  share: "/share",
  search: "/search",
  notifications: "/notifications",
  settings: "/settings",
  team: "/team",
  teamDetail: (teamId: string) => `/team/${encodeURIComponent(teamId)}`,
} as const;

export type RouteKey = keyof typeof ROUTES;
export type AppRoute = (typeof ROUTES)[RouteKey];
