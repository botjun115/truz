"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/Feedback/EmptyState";
import { Header } from "@/components/Header/Header";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useNotificationPhotos } from "@/hooks/useNotificationPhotos";
import { useNotifications } from "@/hooks/useNotifications";
import { db } from "@/lib/firebase/firebase";
import {
  clearPendingNotificationOpen,
  deleteAllNotifications,
  deleteNotification,
  markNotificationRead,
  notificationDestinationExists,
  notificationMessage,
  notificationOpenTarget,
  rememberPendingNotificationOpen,
} from "@/lib/notifications";
import { formatTimeAgo } from "@/utils/time";
import type { AppNotification } from "@/types/notification";

interface NotificationGroup {
  label: string;
  items: AppNotification[];
}

function startOfLocalDay(timestamp: number): number {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function notificationDateLabel(createdAt: number, now: number): string {
  if (!createdAt) return "日付不明";
  const today = startOfLocalDay(now);
  const createdDay = startOfLocalDay(createdAt);
  if (createdDay === today) return "今日";
  if (createdDay === today - 24 * 60 * 60 * 1000) return "昨日";
  const date = new Date(createdAt);
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function groupNotifications(notifications: AppNotification[]): NotificationGroup[] {
  const now = Date.now();
  const groups: NotificationGroup[] = [];
  for (const notification of notifications) {
    const label = notificationDateLabel(notification.createdAt, now);
    const current = groups[groups.length - 1];
    if (current && current.label === label) {
      current.items.push(notification);
      continue;
    }
    groups.push({ label, items: [notification] });
  }
  return groups;
}

export function NotificationsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { notifications, loading, error } = useNotifications();
  const avatars = useAuthorAvatars(notifications.map((notification) => notification.actorId));
  const photos = useNotificationPhotos(notifications, user?.id ?? null, avatars);
  const groups = useMemo(() => groupNotifications(notifications), [notifications]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingAll, setDeletingAll] = useState(false);

  const openNotification = async (notification: AppNotification) => {
    if (!user || busyId || deletingAll) return;
    const target = notificationOpenTarget(notification);
    if (!target) {
      setActionError("移動先を開けませんでした。");
      return;
    }
    setBusyId(notification.id);
    setActionError(null);
    try {
      const exists = await notificationDestinationExists(db, notification);
      if (!exists) {
        setActionError("移動先を開けませんでした。");
        return;
      }
      if (!notification.read) {
        await markNotificationRead(db, user.id, notification.id);
      }
      rememberPendingNotificationOpen(notification.id, target);
      router.push(
        target.kind === "post"
          ? ROUTES.post(target.targetId)
          : target.kind === "home"
            ? ROUTES.home
            : target.kind === "team"
              ? target.targetId === "list"
                ? ROUTES.team
                : ROUTES.teamDetail(target.targetId)
              : ROUTES.userProfile(target.targetId),
      );
    } catch {
      clearPendingNotificationOpen();
      setActionError("移動先を開けませんでした。");
    } finally {
      setBusyId(null);
    }
  };

  const removeNotification = async (notificationId: string) => {
    if (!user || busyId || deletingAll) return;
    setBusyId(notificationId);
    setActionError(null);
    try {
      await deleteNotification(db, user.id, notificationId);
    } catch {
      setActionError("通知を削除できませんでした。");
    } finally {
      setBusyId(null);
    }
  };

  const removeAllNotifications = async () => {
    if (!user || deletingAll || notifications.length === 0) return;
    setDeletingAll(true);
    setActionError(null);
    try {
      await deleteAllNotifications(db, user.id, notifications);
    } catch {
      setActionError("通知を削除できませんでした。");
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="page-shell">
      <Header
        title="通知"
        right={
          notifications.length > 0 ? (
            <button
              type="button"
              onClick={() => void removeAllNotifications()}
              disabled={deletingAll}
              className="px-2 py-1 text-xs font-semibold text-soft disabled:opacity-50"
            >
              すべて削除
            </button>
          ) : null
        }
      />
      <main className="page-content pb-24">
        {error ? (
          <p className="px-5 pt-5 text-sm text-danger">{error}</p>
        ) : null}
        {actionError ? (
          <p className="px-5 pt-5 text-sm text-danger">{actionError}</p>
        ) : null}
        {loading && notifications.length === 0 ? (
          <p className="px-5 pt-8 text-sm text-soft">読み込み中…</p>
        ) : null}
        {!loading && !error && notifications.length === 0 ? (
          <EmptyState
            icon={<Bell size={32} strokeWidth={1.6} />}
            title="通知はありません"
          />
        ) : null}
        {groups.map((group) => (
          <section key={group.label}>
            <h2 className="px-5 pb-1 pt-5 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
              {group.label}
            </h2>
            <ul>
              {group.items.map((notification) => {
                const relatedPhotos = photos[notification.id] ?? [];
                return (
                <li key={notification.id} className="border-b border-line">
                  <div
                    className={`flex items-start gap-2 px-5 py-4 ${
                      notification.read ? "" : "bg-surface-2/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void openNotification(notification)}
                      disabled={busyId !== null || deletingAll}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left disabled:opacity-60"
                    >
                      <ProfileAvatar
                        name={notification.actorName}
                        avatarDataUrl={avatars[notification.actorId] ?? null}
                        size={44}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="block truncate text-sm font-semibold text-ink">
                            {notification.actorName}
                          </span>
                          {!notification.read ? (
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                              aria-label="未読"
                            />
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-sm text-ink">
                          {notificationMessage(notification)}
                        </span>
                        {notification.type === "comment" && notification.text ? (
                          <span className="mt-1 block truncate text-sm text-soft">
                            {notification.text}
                          </span>
                        ) : null}
                        <span className="mt-1 block text-[11px] text-faint">
                          {notification.createdAt ? formatTimeAgo(notification.createdAt) : "たった今"}
                        </span>
                      </span>
                      {relatedPhotos.length > 0 ? (
                        <span className="flex shrink-0 gap-1">
                          {relatedPhotos.slice(0, 2).map((photoUrl) => (
                            <img
                              key={photoUrl}
                              src={photoUrl}
                              alt=""
                              className="h-11 w-11 rounded-md object-cover"
                            />
                          ))}
                        </span>
                      ) : null}
                    </button>
                    <button
                      type="button"
                      aria-label="通知を削除"
                      onClick={() => void removeNotification(notification.id)}
                      disabled={busyId !== null || deletingAll}
                      className="mt-1 rounded-full p-2 text-faint disabled:opacity-50"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </li>
                );
              })}
            </ul>
          </section>
        ))}
      </main>
      <NavigationBar />
    </div>
  );
}
