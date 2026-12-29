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

type AudioContextConstructor = typeof AudioContext;

let audioContext: AudioContext | null = null;
let soundBuffer: AudioBuffer | null = null;
let loadPromise: Promise<AudioBuffer | null> | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let unlocked = false;
let primedUserId: string | null = null;
const heardIds = new Set<string>();

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") return null;
  return window.AudioContext ?? (window as Window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext ?? null;
}

function getAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;
  if (!audioContext) audioContext = new Ctor();
  return audioContext;
}

function clearMediaSession(): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
  } catch {
    // Ignore browsers that reject media session updates.
  }
}

async function loadSoundBuffer(): Promise<AudioBuffer | null> {
  if (soundBuffer) return soundBuffer;
  if (!loadPromise) {
    loadPromise = (async () => {
      const context = getAudioContext();
      if (!context) return null;
      const response = await fetch(SOUND_SRC);
      if (!response.ok) return null;
      const data = await response.arrayBuffer();
      soundBuffer = await context.decodeAudioData(data.slice(0));
      return soundBuffer;
    })().catch(() => {
      loadPromise = null;
      return null;
    });
  }
  return loadPromise;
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
  const context = getAudioContext();
  if (!context) return;
  void context
    .resume()
    .then(() => {
      unlocked = context.state === "running";
      if (unlocked) void loadSoundBuffer();
    })
    .catch(() => undefined);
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
  const context = getAudioContext();
  if (!context) return;
  try {
    if (context.state !== "running") await context.resume();
    const buffer = await loadSoundBuffer();
    if (!buffer) return;
    try {
      currentSource?.stop();
    } catch {
      // The previous source may already have ended.
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start(0);
    currentSource = source;
    unlocked = context.state === "running";
    clearMediaSession();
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
