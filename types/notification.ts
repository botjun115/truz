export type NotificationType =
  | "comment"
  | "follow"
  | "follow_request"
  | "follow_accepted"
  | "like"
  | "quest_checkin"
  | "team_invite"
  | "team_goal"
  | "team_complete"
  | "team_remind";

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
