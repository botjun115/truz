"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase/firebase";
import { subscribeNotifications } from "@/lib/notifications";
import type { AppNotification } from "@/types/notification";

export function useNotifications(): {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
} {
  const { user, status } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== "authenticated" || !user) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    return subscribeNotifications(
      db,
      user.id,
      (next) => {
        setNotifications(next);
        setLoading(false);
      },
      () => {
        setError("通知を読み込めませんでした。");
        setLoading(false);
      },
    );
  }, [status, user]);

  return {
    notifications,
    unreadCount: notifications.filter((notification) => !notification.read).length,
    loading,
    error,
  };
}
