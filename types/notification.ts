export type NotificationType =
  | "comment"
  | "follow"
  | "follow_request"
  | "follow_accepted"
  | "like";

export interface AppNotification {
  id: string;
  type: NotificationType;
  actorId: string;
  actorName: string;
  postId: string;
  text: string;
  read: boolean;
  createdAt: number;
}
