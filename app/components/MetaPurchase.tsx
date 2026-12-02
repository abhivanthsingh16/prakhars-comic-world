"use client";

import { useEffect } from "react";

declare global {
  interface Window {
    fbq?: (...args: any[]) => void;
  }
}

export default function MetaPurchase({ orderId, value }: { orderId: string; value: number }) {
  useEffect(() => {
    if (!orderId || !Number.isFinite(value) || value <= 0) return;
    const key = `meta-purchase-${orderId}`;
    if (window.sessionStorage.getItem(key)) return;
    if (typeof window.fbq !== "function") return;
    window.fbq("track", "Purchase", {
      content_name: "The Alien Friend Lin",
      content_type: "product",
      content_ids: ["the-alien-friend-lin"],
      value,
      currency: "INR",
    });
    window.sessionStorage.setItem(key, "1");
  }, [orderId, value]);

  return null;
}
