export const MAX_POST_PHOTOS = 30;
export const MAX_MOMENT_CARDS = MAX_POST_PHOTOS - 2;

export type CaptureSlot = "start" | "end" | `moment-${number}`;

export function momentSlot(index: number): CaptureSlot {
  return `moment-${index}`;
}

export function momentIndex(slot: CaptureSlot): number | null {
  if (slot === "start" || slot === "end") return null;
  const match = /^moment-(\d+)$/.exec(slot);
  if (!match) return null;
  const index = Number(match[1]);
  return Number.isInteger(index) && index > 0 ? index : null;
}

export function buildCaptureSlots(momentCount: number): CaptureSlot[] {
  const count = Math.max(0, Math.min(MAX_MOMENT_CARDS, momentCount));
  const moments = Array.from({ length: count }, (_, index) => momentSlot(index + 1));
  return ["start", ...moments, "end"];
}

export function captureSlotLabel(slot: CaptureSlot): string {
  if (slot === "start") return "START";
  if (slot === "end") return "END";
  const index = momentIndex(slot) ?? 1;
  return `MOMENT ${String(index).padStart(2, "0")}`;
}

export function isLiveCaptureSlot(slot: CaptureSlot): boolean {
  return slot === "start" || slot === "end";
}

export function isMomentSlot(slot: CaptureSlot): boolean {
  return momentIndex(slot) !== null;
}
