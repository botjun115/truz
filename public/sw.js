const DEFAULT_TITLE = "Litras";
const DEFAULT_BODY = "新しい通知があります";
const DEFAULT_URL = "/notifications";

function safeAppUrl(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return DEFAULT_URL;
  }
  if (
    value === "/" ||
    value === "/notifications" ||
    value === "/profile" ||
    value === "/team" ||
    value.startsWith("/team/") ||
    value.startsWith("/post/") ||
    value.startsWith("/profile/")
  ) {
    return value;
  }
  return DEFAULT_URL;
}

function readPushPayload(event) {
  if (!event.data) return {};
  try {
    const parsed = event.data.json();
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    const text = event.data.text();
    return text ? { body: text } : {};
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  const payload = readPushPayload(event);
  const title =
    typeof payload.title === "string" && payload.title.trim()
      ? payload.title.trim()
      : DEFAULT_TITLE;
  const body =
    typeof payload.body === "string" && payload.body.trim()
      ? payload.body.trim()
      : DEFAULT_BODY;
  const url = safeAppUrl(payload.url);

  const tag =
    typeof payload.tag === "string" && payload.tag.trim()
      ? payload.tag.trim().slice(0, 64)
      : undefined;
  const image =
    typeof payload.image === "string" && payload.image.startsWith("https://")
      ? payload.image
      : undefined;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const visibleClients = windowClients.filter(
        (client) => client.visibilityState === "visible" || client.focused,
      );
      if (visibleClients.length > 0) {
        for (const client of visibleClients) {
          client.postMessage({ type: "TRUZ_PLAY_CUSTOM_SOUND" });
        }
        return;
      }

      await self.registration.showNotification(title, {
        body,
        icon: image || "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        image,
        tag,
        vibrate: [70, 40, 70],
        data: { url },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeAppUrl(event.notification.data && event.notification.data.url);

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windowClients) {
        if ("focus" in client) {
          await client.focus();
          client.postMessage({ type: "TRUZ_PUSH_OPEN", url });
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
