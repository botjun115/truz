"use client";

import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase/firebase";
import {
  markOpenedNotificationReadIfMatched,
  type NotificationOpenTarget,
} from "@/lib/notifications";

export function useConfirmOpenedNotification(
  displayed: boolean,
  target: NotificationOpenTarget | null,
): void {
  const { user } = useAuth();

  const kind = target?.kind ?? null;
  const targetId = target?.targetId ?? null;

  useEffect(() => {
    if (!displayed || !kind || !targetId || !user) return;
    void markOpenedNotificationReadIfMatched(db, user.id, { kind, targetId }).catch(
      () => undefined,
    );
  }, [displayed, kind, targetId, user]);
}
