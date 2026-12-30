export type PushSupportReason =
  | "supported"
  | "unsupported"
  | "ios-home-screen-required"
  | "embedded-browser";

export interface PushSupportState {
  supported: boolean;
  reason: PushSupportReason;
  message: string;
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) return true;
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

function isHomeScreenApp(): boolean {
  if (typeof window === "undefined") return false;
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone =
    "standalone" in window.navigator &&
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return standalone || iosStandalone;
}

export function readPushSupport(): PushSupportState {
  if (typeof window === "undefined") {
    return {
      supported: false,
      reason: "unsupported",
      message: "この環境ではプッシュ通知を確認できません。",
    };
  }

  const hasApis =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  if (!hasApis) {
    return {
      supported: false,
      reason: "unsupported",
      message:
        "このブラウザはプッシュ通知に対応していません。AndroidではChrome、iPhoneではホーム画面に追加したLitrasを使ってください。",
    };
  }

  if (isIosDevice() && !isHomeScreenApp()) {
    return {
      supported: false,
      reason: "ios-home-screen-required",
      message:
        "iPhoneでは、Safariの共有メニューからホーム画面に追加したLitrasでのみプッシュ通知を使えます。",
    };
  }

  if (/Electron/i.test(navigator.userAgent)) {
    return {
      supported: false,
      reason: "embedded-browser",
      message:
        "このアプリ内ブラウザにはプッシュ通知の仕組みがありません。AndroidではChrome、iPhoneではホーム画面に追加したLitrasを使ってください。",
    };
  }

  return {
    supported: true,
    reason: "supported",
    message: isIosDevice()
      ? "ホーム画面のLitrasでプッシュ通知を使えます。"
      : "このブラウザでプッシュ通知を使えます。",
  };
}

export function readNotificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}
