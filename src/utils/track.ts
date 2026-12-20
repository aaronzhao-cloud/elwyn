/**
 * Tiny GA4 event wrapper. Safe to call in the browser even when gtag is blocked.
 * Naming rules and the full funnel event list live in the project's tracking doc.
 */
export type TrackParams = Record<string, unknown>;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function track(name: string, params: TrackParams = {}): void {
  try {
    if (typeof window === 'undefined') return;
    const g = window.gtag;
    if (typeof g === 'function') g('event', name, { transport_type: 'beacon', ...params });
  } catch {
    /* analytics must never break the page */
  }
}

/** Sends an event once per browser session for the given key (prevents duplicate purchase events on retry/reload). */
export function trackOnce(key: string, name: string, params: TrackParams = {}): void {
  try {
    const k = `elwyn_tracked_${key}`;
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
  } catch {
    /* private mode */
  }
  track(name, params);
}
