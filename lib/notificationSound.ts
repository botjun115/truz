import type { AppNotification, NotificationType } from "@/types/notification";

const SOUND_SRC = "/sounds/tuuti.mp4";
const SETTING_KEY = "truz-notification-sound-v1";
const SETTING_EVENT = "truz-notification-sound";
const VIBRATION_PATTERN = [70, 40, 70];

const SOUND_TYPES: ReadonlySet<NotificationType> = new Set([
  "comment",
  "like",
  "follow",
  "follow_request",
  "follow_accepted",
  "quest_checkin",
  "team_invite",
  "team_goal",
  "team_complete",
  "team_remind",
]);

type AudioContextConstructor = typeof AudioContext;

let audioContext: AudioContext | null = null;
let soundBuffer: AudioBuffer | null = null;
let loadPromise: Promise<AudioBuffer | null> | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let fallbackAudio: HTMLAudioElement | null = null;
let lastPlayedAt = 0;
let primedUserId: string | null = null;
const heardKeys = new Set<string>();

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

function notificationHeardKey(notification: AppNotification): string {
  return `${notification.id}:${notification.createdAt}`;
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

function vibrateForNotification(): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(VIBRATION_PATTERN);
  } catch {
    // Ignore browsers that reject vibration.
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

async function playHtmlFallback(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    if (!fallbackAudio) {
      fallbackAudio = new Audio(SOUND_SRC);
      fallbackAudio.preload = "auto";
      fallbackAudio.setAttribute("playsinline", "true");
    }
    fallbackAudio.pause();
    fallbackAudio.currentTime = 0;
    clearMediaSession();
    await fallbackAudio.play();
    clearMediaSession();
    window.setTimeout(clearMediaSession, 250);
    return true;
  } catch {
    return false;
  }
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
  if (typeof window === "undefined") return;
  const context = getAudioContext();
  if (!context) return;
  void context
    .resume()
    .then(() => {
      if (context.state === "running") void loadSoundBuffer();
    })
    .catch(() => undefined);
}

export function bindNotificationSoundUnlock(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onGesture = () => unlockNotificationSound();
  const onVisible = () => {
    if (document.visibilityState === "visible") unlockNotificationSound();
  };
  window.addEventListener("pointerdown", onGesture, { passive: true });
  window.addEventListener("keydown", onGesture);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.removeEventListener("pointerdown", onGesture);
    window.removeEventListener("keydown", onGesture);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export async function playNotificationSound(): Promise<void> {
  if (typeof window === "undefined" || !isNotificationSoundEnabled()) return;
  const now = Date.now();
  if (now - lastPlayedAt < 800) return;
  lastPlayedAt = now;
  vibrateForNotification();
  if (await playHtmlFallback()) return;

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
    clearMediaSession();
  } catch {
    // The original file remains the source for the next attempt.
  }
}

export function syncNotificationSounds(
  userId: string,
  notifications: AppNotification[],
): void {
  if (primedUserId !== userId) {
    heardKeys.clear();
    for (const notification of notifications) heardKeys.add(notificationHeardKey(notification));
    primedUserId = userId;
    return;
  }

  const fresh = notifications.filter(
    (notification) =>
      !heardKeys.has(notificationHeardKey(notification)) && SOUND_TYPES.has(notification.type),
  );
  for (const notification of notifications) heardKeys.add(notificationHeardKey(notification));
  if (fresh.length === 0 || !isNotificationSoundEnabled()) return;
  void playNotificationSound();
}
