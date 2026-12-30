export const COLLECTIONS = {
  users: "users",
  quests: "quests",
  feed: "feed",
  notifications: "notifications",
  follows: "follows",
  followRequests: "followRequests",
  likes: "likes",
  profileShares: "profileShares",
  profileComments: "profileComments",
  teams: "teams",
  teamMembers: "teamMembers",
  teamInvites: "teamInvites",
  teamDays: "teamDays",
  teamCompletions: "teamCompletions",
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];

export const userDocPath = (userId: string): string => `${COLLECTIONS.users}/${userId}`;

export const questDocPath = (questId: string): string => `${COLLECTIONS.quests}/${questId}`;

export const userNotificationsPath = (userId: string): string =>
  `${COLLECTIONS.users}/${userId}/${COLLECTIONS.notifications}`;

export const userPushSubscriptionsPath = (userId: string): string =>
  `${COLLECTIONS.users}/${userId}/pushSubscriptions`;

export const postCommentsPath = (postId: string): string =>
  `${COLLECTIONS.feed}/${postId}/comments`;

export const likeDocId = (postId: string, userId: string): string =>
  `${postId}_${userId}`;

export const teamMemberDocId = (teamId: string, uid: string): string =>
  `${teamId}_${uid}`;

export const teamInviteDocId = (teamId: string, toUid: string): string =>
  `${teamId}_${toUid}`;

export const teamDayDocId = (teamId: string, yyyymmdd: string): string =>
  `${teamId}_${yyyymmdd}`;

export const teamCompletionDocId = (
  teamId: string,
  yyyymmdd: string,
  uid: string,
): string => `${teamId}_${yyyymmdd}_${uid}`;
