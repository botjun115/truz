import "server-only";

export interface PushNotificationRecord {
  type: string;
  actorId: string;
  actorName: string;
  postId: string;
  text: string;
}

function safePath(value: string): string {
  return encodeURIComponent(value).replaceAll("%2F", "");
}

export function pushMessageForNotification(
  notificationId: string,
  notification: PushNotificationRecord,
  imageUrl?: string | null,
): { title: string; body: string; url: string; tag: string; image?: string } {
  const title = notification.actorName.trim().slice(0, 40) || "Litras";
  let body = "新しい通知があります";
  let url = "/notifications";
  if (notification.type === "comment") {
    body = "あなたの投稿にコメントしました";
    if (notification.postId) url = `/post/${safePath(notification.postId)}`;
  } else if (notification.type === "like") {
    body = "あなたの投稿にいいねしました";
    if (notification.postId) url = `/post/${safePath(notification.postId)}`;
  } else if (notification.type === "follow") {
    body = "フォローされました";
    if (notification.actorId) url = `/profile/${safePath(notification.actorId)}`;
  } else if (notification.type === "follow_request") {
    body = "フォローリクエストが届きました";
    if (notification.actorId) url = `/profile/${safePath(notification.actorId)}`;
  } else if (notification.type === "follow_accepted") {
    body = "フォローリクエストを承認しました";
    if (notification.actorId) url = `/profile/${safePath(notification.actorId)}`;
  } else if (notification.type === "quest_checkin") {
    body = notification.text.trim().slice(0, 80) || "ちゃんとやってる？";
    url = "/";
  } else if (notification.type === "team_invite") {
    body = notification.text.trim().slice(0, 80) || "チームに招待されました";
    url = "/team";
  } else if (
    notification.type === "team_goal" ||
    notification.type === "team_complete" ||
    notification.type === "team_remind"
  ) {
    body = notification.text.trim().slice(0, 80) || "チームの通知があります";
    url = notification.postId ? `/team/${safePath(notification.postId)}` : "/team";
  }
  const image =
    typeof imageUrl === "string" && imageUrl.startsWith("https://") ? imageUrl : undefined;
  return {
    title,
    body,
    url,
    tag: notificationId.slice(0, 64),
    ...(image ? { image } : {}),
  };
}
