function readString(value) {
  return String(value || "").trim();
}

function readNumber(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

export function trackEvent(name, payload = {}) {
  const eventName = readString(name);
  if (!eventName) {
    return;
  }

  const eventPayload = {
    name: eventName,
    payload,
    createdAt: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    const globalWindow = window;
    if (!Array.isArray(globalWindow.dataLayer)) {
      globalWindow.dataLayer = [];
    }

    globalWindow.dataLayer.push(eventPayload);
    globalWindow.dispatchEvent(new CustomEvent("medicore:telemetry", { detail: eventPayload }));
  }
}

export function trackBookingEvent(name, payload = {}) {
  trackEvent(`booking_${readString(name)}`, payload);
}

export function trackSearchEvent(payload = {}) {
  trackEvent("search_used", {
    query: readString(payload.query),
    resultsCount: readNumber(payload.resultsCount, 0),
    hasError: Boolean(payload.hasError),
  });
}
