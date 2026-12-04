"use client";

import { useEffect } from "react";
import { trackMetaEvent } from "../../lib/meta-pixel";

export default function MetaPurchase({ orderId, value }: { orderId: string; value: number }) {
  useEffect(() => {
    if (!orderId || !Number.isFinite(value) || value <= 0) return;
    const key = `meta-purchase-${orderId}`;
    if (window.sessionStorage.getItem(key)) return;

    trackMetaEvent("Purchase", {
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
