export type AnalyticsEventName = 'idea_generated' | 'strategy_changed' | 'copy_clicked';

export type AnalyticsProperties = Record<string, string | number | boolean>;

export function trackEvent(event: AnalyticsEventName, properties: AnalyticsProperties = {}): void {
  if (typeof window === 'undefined') {
    return;
  }

  const host = import.meta.env.VITE_POSTHOG_HOST as string | undefined;
  const apiKey = import.meta.env.VITE_POSTHOG_KEY as string | undefined;

  if (!host || !apiKey) {
    return;
  }

  const endpoint = `${host.replace(/\/+$/, '')}/capture/`;
  const payload = JSON.stringify({
    api_key: apiKey,
    event,
    properties: {
      ...properties,
      distinct_id: 'anonymous-local-founder',
      $current_url: window.location.href,
    },
    timestamp: new Date().toISOString(),
  });

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon(endpoint, blob);
    } else {
      void fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      });
    }
  } catch {
    // Non-blocking analytics transport
  }
}
