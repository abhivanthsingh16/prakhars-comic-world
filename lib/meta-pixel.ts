"use client";

const PIXEL_ID = "2401187293960175";
const PIXEL_SCRIPT = "https://connect.facebook.net/en_US/fbevents.js";

type MetaPixelFunction = ((...args: any[]) => void) & {
  callMethod?: (...args: any[]) => void;
  queue: any[];
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: MetaPixelFunction;
    _fbq?: MetaPixelFunction;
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
    const fbq: MetaPixelFunction = function (...args: any[]) {
      if (fbq.callMethod) fbq.callMethod.apply(fbq, args);
      else fbq.queue.push(args);
    };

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
