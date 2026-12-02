"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

declare global {
  interface Window {
    fbq?: (...args: any[]) => void;
    _fbq?: (...args: any[]) => void;
  }
}

const PIXEL_ID = "2401187293960175";

function MetaPixelTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastPageView = useRef("");

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!window.fbq) {
      const fbq = function (...args: any[]) {
        const fn = fbq as any;
        if (fn.callMethod) fn.callMethod.apply(fn, args);
        else fn.queue.push(args);
      } as any;
      fbq.queue = [];
      fbq.loaded = true;
      fbq.version = "2.0";
      window.fbq = fbq;
      window._fbq = fbq;

      const script = document.createElement("script");
      script.async = true;
      script.src = "https://connect.facebook.net/en_US/fbevents.js";
      script.onload = () => {
        // The queued init and PageView calls are flushed by the Meta script.
      };
      document.head.appendChild(script);
      fbq("init", PIXEL_ID);
    }

    const currentUrl = pathname + (searchParams?.toString() ? `?${searchParams.toString()}` : "");
    if (lastPageView.current !== currentUrl) {
      window.fbq?.("track", "PageView");
      lastPageView.current = currentUrl;
    }
  }, [pathname, searchParams]);

  return null;
}

export default function MetaPixel() {
  return (
    <Suspense fallback={null}>
      <MetaPixelTracker />
    </Suspense>
  );
}
