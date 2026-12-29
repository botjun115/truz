const WELCOME_BACK_KEY = "truz-welcome-back-v1";
const listeners = new Set<() => void>();

function emitWelcomeBackChange(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeWelcomeBack(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function markWelcomeBackPending(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(WELCOME_BACK_KEY, "1");
    emitWelcomeBackChange();
  } catch {
    // Ignore storage access errors; the feed can open without the greeting.
  }
}

export function isWelcomeBackPending(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(WELCOME_BACK_KEY) === "1";
  } catch {
    return false;
  }
}

export function getWelcomeBackServerSnapshot(): boolean {
  return false;
}

export function clearWelcomeBackPending(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(WELCOME_BACK_KEY);
    emitWelcomeBackChange();
  } catch {
    // Ignore storage access errors.
  }
}
