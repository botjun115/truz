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
