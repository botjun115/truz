import "server-only";

import { sendNotification, setVapidDetails } from "web-push";
import { ServerConfigError } from "@/lib/server/errors";

export interface WebPushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface WebPushResult {
  statusCode: number;
  expired: boolean;
}

let configured = false;

function configureWebPush(): void {
  if (configured) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? "";
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:push@truz.dev";
  if (!publicKey || !privateKey) {
    throw new ServerConfigError("VAPID keys are not configured.", "vapid-not-configured");
  }
  if (publicKey.startsWith("NEXT_PUBLIC_") || privateKey.includes("BEGIN")) {
    throw new ServerConfigError("VAPID key format is invalid.", "vapid-not-configured");
  }
  setVapidDetails(subject, publicKey, privateKey);
  configured = true;
}

export async function sendWebPush(
  target: WebPushTarget,
  payload: string,
): Promise<WebPushResult> {
  configureWebPush();
  try {
    const response = await sendNotification(
      {
        endpoint: target.endpoint,
        keys: {
          p256dh: target.p256dh,
          auth: target.auth,
        },
      },
      payload,
      { TTL: 60 * 60 },
    );
    return { statusCode: response.statusCode, expired: false };
  } catch (error) {
    const statusCode =
      error && typeof error === "object" && "statusCode" in error
        ? Number((error as { statusCode?: unknown }).statusCode)
        : 0;
    return {
      statusCode: Number.isFinite(statusCode) ? statusCode : 0,
      expired: statusCode === 404 || statusCode === 410,
    };
  }
}
