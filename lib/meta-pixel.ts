"use client";

const PIXEL_ID = "2401187293960175";
const PIXEL_SCRIPT = "https://connect.facebook.net/en_US/fbevents.js";

declare global {
  interface Window {
    fbq?: ((...args: any[]) => void) & { callMethod?: (...args: any[]) => void; queue?: any[]; loaded?: boolean; version?: string };
    _fbq?: Window["fbq"];
    __metaPixelInitialized?: boolean;
  }
}

/**
 * Install the standard Meta Pixel queue before any page-level event can fire.
 * This avoids losing ViewContent / InitiateCheckout when their effects run
 * before the root layout's MetaPixel effect.
 */
export function ensureMetaPixel() {
  if (typeof window === "undefined") return;

  if (!window.fbq) {
    const fbq = function (...args: any[]) {
      const fn = fbq as typeof fbq & { callMethod?: (...args: any[]) => void; queue: any[] };
      if (fn.callMethod) fn.callMethod.apply(fn, args);
      else fn.queue.push(args);
    } as typeof window.fbq & { queue: any[]; loaded: boolean; version: string };

    fbq.queue = [];
    fbq.loaded = true;
    fbq.version = "2.0";
    window.fbq = fbq;
    window._fbq = fbq;
  }

  if (!window.__metaPixelInitialized) {
    window.fbq?.("init", PIXEL_ID);
    window.__metaPixelInitialized = true;
  }

  if (!document.querySelector(`script[src="${PIXEL_SCRIPT}"]`)) {
    const script = document.createElement("script");
    script.async = true;
    script.src = PIXEL_SCRIPT;
    document.head.appendChild(script);
  }
}

export function trackMetaEvent(eventName: string, parameters?: Record<string, unknown>) {
  ensureMetaPixel();
  window.fbq?.("track", eventName, parameters);
}
