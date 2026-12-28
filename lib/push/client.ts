import { auth } from "@/lib/firebase/firebase";
import { readPushSupport, readNotificationPermission } from "@/lib/push/support";
import { readVapidPublicKey, vapidPublicKeyToUint8Array } from "@/lib/push/vapid";

const SW_URL = "/sw.js";
const SW_SCOPE = "/";
const SUBSCRIBE_URL = "/api/push/subscribe";

export class PushClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PushClientError";
  }
}

export interface PushClientState {
  supportMessage: string;
  supported: boolean;
  permission: NotificationPermission | "unsupported";
  vapidConfigured: boolean;
  browserSubscribed: boolean;
  savedOnServer: boolean;
  statusLabel: string;
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    throw new PushClientError("このブラウザはService Workerに対応していません。");
  }
  return navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
}

async function currentRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration(SW_SCOPE);
  if (existing) return existing;
  return registerPushServiceWorker();
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await currentRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

async function readIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new PushClientError("ログインしていないため、Push通知を設定できません。");
  }
  return user.getIdToken();
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown };
    if (typeof body.message === "string" && body.message.trim()) {
      return body.message;
    }
  } catch {
    // Use the fallback message when the API body is not JSON.
  }
  return fallback;
}

async function requestSubscriptionApi(
  method: "GET" | "POST" | "DELETE",
  subscription: PushSubscription,
): Promise<Response> {
  const idToken = await readIdToken();
  const payload = subscription.toJSON();
  const url =
    method === "GET"
      ? `${SUBSCRIBE_URL}?endpoint=${encodeURIComponent(subscription.endpoint)}`
      : SUBSCRIBE_URL;

  try {
    return await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${idToken}`,
        ...(method === "GET" ? {} : { "Content-Type": "application/json" }),
      },
      body: method === "GET" ? undefined : JSON.stringify(payload),
    });
  } catch {
    throw new PushClientError("購読情報を保存するサーバーに接続できませんでした。");
  }
}

async function saveSubscriptionOnServer(subscription: PushSubscription): Promise<void> {
  const response = await requestSubscriptionApi("POST", subscription);
  if (!response.ok) {
    throw new PushClientError(
      await readErrorMessage(
        response,
        "購読情報を保存できませんでした。Push通知は有効にしていません。",
      ),
    );
  }
}

async function deleteSubscriptionOnServer(subscription: PushSubscription): Promise<void> {
  const response = await requestSubscriptionApi("DELETE", subscription);
  if (!response.ok) {
    throw new PushClientError(
      await readErrorMessage(response, "サーバー側の購読情報を削除できませんでした。"),
    );
  }
}

async function isSubscriptionSaved(subscription: PushSubscription): Promise<boolean> {
  const response = await requestSubscriptionApi("GET", subscription);
  if (!response.ok) return false;
  try {
    const body = (await response.json()) as { saved?: unknown };
    return body.saved === true;
  } catch {
    return false;
  }
}

export async function readPushClientState(): Promise<PushClientState> {
  const support = readPushSupport();
  const permission = readNotificationPermission();
  const vapidConfigured = Boolean(readVapidPublicKey());
  let browserSubscribed = false;
  let savedOnServer = false;

  if (support.supported) {
    try {
      const subscription = await currentSubscription();
      browserSubscribed = Boolean(subscription);
      if (subscription) {
        savedOnServer = await isSubscriptionSaved(subscription);
      }
    } catch {
      browserSubscribed = false;
      savedOnServer = false;
    }
  }

  let statusLabel = "Push通知はオフです。";
  if (!support.supported) {
    statusLabel = support.message;
  } else if (!vapidConfigured) {
    statusLabel = "Push通知の公開鍵が設定されていません。";
  } else if (permission === "denied") {
    statusLabel = "通知が拒否されています。ブラウザの設定から変更できます。";
  } else if (browserSubscribed && savedOnServer) {
    statusLabel = "Push通知はオンです。";
  } else if (browserSubscribed) {
    statusLabel =
      "ブラウザでは購読されていますが、サーバー保存が完了していないためPush通知はオフです。";
  } else if (permission === "granted") {
    statusLabel = "通知は許可されていますが、Push購読はまだ完了していません。";
  }

  return {
    supportMessage: support.message,
    supported: support.supported,
    permission,
    vapidConfigured,
    browserSubscribed,
    savedOnServer,
    statusLabel,
  };
}

export async function subscribeToPushNotifications(): Promise<void> {
  const support = readPushSupport();
  if (!support.supported) {
    throw new PushClientError(support.message);
  }

  const vapidPublicKey = readVapidPublicKey();
  if (!vapidPublicKey) {
    throw new PushClientError("Push通知の公開鍵が設定されていません。");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new PushClientError(
      permission === "denied"
        ? "通知が拒否されています。ブラウザの設定から変更できます。"
        : "通知が許可されなかったため、Push通知は有効にしていません。",
    );
  }

  const registration = await registerPushServiceWorker();
  await navigator.serviceWorker.ready;

  const applicationServerKey = vapidPublicKeyToUint8Array(vapidPublicKey);
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as BufferSource,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("push service not available") || message.includes("push service error")) {
        throw new PushClientError(
          "このブラウザではPushサービスを利用できません。AndroidではChrome、iPhoneではホーム画面に追加したTruzで許可してください。",
        );
      }
      throw new PushClientError("Push購読を登録できませんでした。");
    }
  }

  try {
    await saveSubscriptionOnServer(subscription);
  } catch (error) {
    await subscription.unsubscribe().catch(() => undefined);
    throw error;
  }
}

export async function unsubscribeFromPushNotifications(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  await deleteSubscriptionOnServer(subscription);
  await subscription.unsubscribe();
}
