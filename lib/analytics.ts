export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";

const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]+$/;

export type AnalyticsEnvironment = "production" | "development";

type GtagCommand = (...args: unknown[]) => void;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: GtagCommand;
  }
}

export function getGaMeasurementId(): string | null {
  return MEASUREMENT_ID_PATTERN.test(GA_MEASUREMENT_ID) ? GA_MEASUREMENT_ID : null;
}

export function analyticsEnvironment(): AnalyticsEnvironment {
  return process.env.NODE_ENV === "production" ? "production" : "development";
}

/**
 * Production loads when the measurement ID is set.
 * Development stays off unless NEXT_PUBLIC_GA_DEBUG=true, so local traffic is not mixed in.
 */
export function shouldLoadAnalytics(): boolean {
  if (!getGaMeasurementId()) return false;
  if (analyticsEnvironment() === "production") return true;
  return process.env.NEXT_PUBLIC_GA_DEBUG === "true";
}

let configured = false;
let lastTrackedPath = "";
let lastTrackedAt = 0;

function installGtag(): GtagCommand {
  window.dataLayer = window.dataLayer ?? [];
  if (typeof window.gtag !== "function") {
    window.gtag = function gtag() {
      // gtag.js consumes the Arguments object queued by the official snippet.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    } as GtagCommand;
  }
  return window.gtag;
}

export function initAnalytics(): void {
  if (configured || typeof window === "undefined" || !shouldLoadAnalytics()) return;

  const measurementId = getGaMeasurementId();
  if (!measurementId) return;

  const gtag = installGtag();
  const environment = analyticsEnvironment();
  gtag("js", new Date());
  gtag("config", measurementId, {
    send_page_view: false,
    debug_mode: environment === "development",
    app_environment: environment,
  });
  configured = true;
}

export function trackPageView(pagePath: string): void {
  if (typeof window === "undefined" || !shouldLoadAnalytics()) return;

  initAnalytics();
  if (typeof window.gtag !== "function") return;

  const now = Date.now();
  if (pagePath === lastTrackedPath && now - lastTrackedAt < 1000) return;
  lastTrackedPath = pagePath;
  lastTrackedAt = now;

  const measurementId = getGaMeasurementId();
  if (!measurementId) return;

  window.gtag("event", "page_view", {
    send_to: measurementId,
    page_path: pagePath,
    page_location: `${window.location.origin}${pagePath}`,
    page_title: document.title,
    app_environment: analyticsEnvironment(),
  });
}
