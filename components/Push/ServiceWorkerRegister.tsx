"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { registerPushServiceWorker } from "@/lib/push/client";

function safeAppUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return null;
  }
  if (
    value === "/" ||
    value === "/notifications" ||
    value === "/profile" ||
    value.startsWith("/post/") ||
    value.startsWith("/profile/")
  ) {
    return value;
  }
  return null;
}

export function ServiceWorkerRegister() {
  const router = useRouter();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    void registerPushServiceWorker().catch(() => undefined);

    const onMessage = (event: MessageEvent) => {
      if (!event.data || event.data.type !== "TRUZ_PUSH_OPEN") return;
      const url = safeAppUrl(event.data.url);
      if (url) router.push(url);
    };

    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, [router]);

  return null;
}
