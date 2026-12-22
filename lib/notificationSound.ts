import type { AppNotification, NotificationType } from "@/types/notification";

const SOUND_SRC = "/sounds/tuuti.mp4";
const SETTING_KEY = "truz-notification-sound-v1";
const SETTING_EVENT = "truz-notification-sound";

const SOUND_TYPES: ReadonlySet<NotificationType> = new Set([
  "comment",
  "like",
  "follow",
  "follow_request",
  "follow_accepted",
]);

let audio: HTMLAudioElement | null = null;
let unlocked = false;
let primedUserId: string | null = null;
const heardIds = new Set<string>();

function getAudio(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio(SOUND_SRC);
    audio.preload = "auto";
  }
  return audio;
}

export function isNotificationSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(SETTING_KEY) !== "off";
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SETTING_KEY, enabled ? "on" : "off");
  window.dispatchEvent(new Event(SETTING_EVENT));
  if (enabled) {
    unlocked = true;
    void playNotificationSound();
  }
}

export function subscribeNotificationSoundSetting(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(SETTING_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(SETTING_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function unlockNotificationSound(): void {
  if (unlocked || typeof window === "undefined") return;
  const element = getAudio();
  const previousVolume = element.volume;
  element.volume = 0;
  void element
    .play()
    .then(() => {
      element.pause();
      element.currentTime = 0;
      element.volume = previousVolume || 1;
      unlocked = true;
    })
    .catch(() => {
      element.volume = previousVolume || 1;
    });
}

export function bindNotificationSoundUnlock(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onGesture = () => unlockNotificationSound();
  window.addEventListener("pointerdown", onGesture, { passive: true });
  window.addEventListener("keydown", onGesture);
  return () => {
    window.removeEventListener("pointerdown", onGesture);
    window.removeEventListener("keydown", onGesture);
  };
}

export async function playNotificationSound(): Promise<void> {
  if (typeof window === "undefined" || !isNotificationSoundEnabled()) return;
  const element = getAudio();
  element.volume = 1;
  try {
    element.currentTime = 0;
    await element.play();
  } catch {
    unlocked = false;
  }
}

export function syncNotificationSounds(
  userId: string,
  notifications: AppNotification[],
): void {
  if (primedUserId !== userId) {
    heardIds.clear();
    for (const notification of notifications) heardIds.add(notification.id);
    primedUserId = userId;
    return;
  }

  const fresh = notifications.filter(
    (notification) =>
      !heardIds.has(notification.id) && SOUND_TYPES.has(notification.type),
  );
  for (const notification of notifications) heardIds.add(notification.id);
  if (fresh.length === 0 || !isNotificationSoundEnabled() || !unlocked) return;
  void playNotificationSound();
}
