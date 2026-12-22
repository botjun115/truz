import { db } from "@/lib/firebase/firebase";
import {
  deleteAllNotifications,
  deleteNotification,
  subscribeNotifications,
} from "@/lib/notifications";
import type { AppNotification } from "@/types/notification";

export const NotificationService = {
  listNotifications(userId: string): Promise<AppNotification[]> {
    return new Promise((resolve, reject) => {
      const unsubscribe = subscribeNotifications(
        db,
        userId,
        (notifications) => {
          unsubscribe();
          resolve(notifications);
        },
        () => {
          unsubscribe();
          reject(new Error("通知を読み込めませんでした。"));
        },
      );
    });
  },
  deleteNotification(userId: string, notificationId: string): Promise<void> {
    return deleteNotification(db, userId, notificationId);
  },
  deleteAllNotifications(userId: string, notifications: AppNotification[]): Promise<void> {
    return deleteAllNotifications(db, userId, notifications);
  },
};
