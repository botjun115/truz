"use client";

import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/hooks/useNotifications";
import {
  bindNotificationSoundUnlock,
  syncNotificationSounds,
} from "@/lib/notificationSound";

export function NotificationSoundListener() {
  const { user, status } = useAuth();
  const { notifications, loading } = useNotifications();
  useEffect(() => bindNotificationSoundUnlock(), []);

  useEffect(() => {
    if (status !== "authenticated" || !user || loading) return;
    syncNotificationSounds(user.id, notifications);
  }, [status, user, loading, notifications]);

  return null;
}
