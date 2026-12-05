"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { trackMetaEvent } from "../../lib/meta-pixel";


const gallery = [
  { src: "/images/Cover.webp", alt: "The Alien Friend Lin comic book cover", label: "Book cover" },
  { src: "/sample/Page1.webp", alt: "A preview page from The Alien Friend Lin", label: "Inside the comic" },
  { src: "/images/mars-landing.webp", alt: "Lin and Leo arrive on Mars and open the spaceship door to explore the planet", label: "Landing on Mars" },
  { src: "/images/Chapter2.webp", alt: "Artwork from Lin and Leo: Journey to Mars", label: "Journey to Mars" },
];

export default function StorePage() {
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    trackMetaEvent("ViewContent", { content_name: "The Alien Friend Lin", content_type: "product", content_ids: ["the-alien-friend-lin"], value: 299, currency: "INR" });
  }, []);

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-950 via-blue-950 to-black pt-20 text-white sm:pt-24">
      <section className="mx-auto max-w-6xl px-3 pb-10 sm:px-6 sm:pb-14">
        <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-16">
          <div>
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/70 p-2 shadow-2xl sm:rounded-3xl sm:p-4">
              <div className="relative mx-auto h-[min(70vw,290px)] w-full max-w-[360px] sm:h-[460px]">
                <Image src={gallery[activeImage].src} alt={gallery[activeImage].alt} fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-contain" />
              </div>
              <span className="absolute bottom-3 left-3 rounded-full border border-white/15 bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur sm:bottom-5 sm:left-5 sm:px-4 sm:py-2">{gallery[activeImage].label}</span>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2 sm:mt-4 sm:gap-3">
              {gallery.map((item, index) => (
                <button key={item.src} type="button" onClick={() => setActiveImage(index)} aria-label={`Show ${item.label}`} aria-pressed={activeImage === index} className={`relative aspect-[5/4] overflow-hidden rounded-lg border-2 bg-slate-900 p-0 transition sm:rounded-xl sm:p-1 ${activeImage === index ? "border-yellow-400" : "border-white/10 hover:border-white/40"}`}>
                  <Image src={item.src} alt="" fill sizes="25vw" className="object-contain sm:p-1" />
                </button>
              ))}
            </div>
          </div>
          <div className="lg:sticky lg:top-28">
            <span className="inline-flex rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-300 sm:px-4 sm:py-2 sm:text-xs sm:tracking-[0.2em]">The first Lin and Leo adventure</span>
            <h1 className="mt-2 text-xl font-black leading-tight sm:mt-6 sm:text-4xl">The Alien Friend <span className="text-cyan-400">Lin</span></h1>
            <p className="mt-1.5 text-[11px] leading-[1.45rem] text-slate-300 sm:mt-5 sm:text-base sm:leading-7">Meet Lin, an alien child, and Leo, a human boy. Their friendship takes them on two exciting adventures filled with imagination, discovery and fun.</p>
            <div className="mt-3 flex flex-wrap items-end gap-2 sm:mt-7"><span className="text-2xl font-black text-yellow-400 sm:text-3xl">₹299</span><span className="pb-1 text-xs text-slate-400">Inclusive of all taxes</span></div>
            <p className="mt-0.5 text-[11px] text-slate-400">Paperback · 74 full-colour pages</p>
            <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-2.5 sm:mt-8 sm:rounded-2xl sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="text-sm font-semibold sm:text-base">Quantity</span>
                <div className="flex items-center rounded-full border border-white/20 bg-slate-950">
                  <button type="button" onClick={() => setQuantity(v => Math.max(1, v - 1))} disabled={quantity === 1} aria-label="Decrease quantity" className="h-9 w-9 text-lg disabled:opacity-30">−</button>
                  <span className="min-w-7 text-center text-sm font-bold tabular-nums">{quantity}</span>
                  <button type="button" onClick={() => setQuantity(v => Math.min(10, v + 1))} disabled={quantity === 10} aria-label="Increase quantity" className="h-11 w-11 text-xl disabled:opacity-30">+</button>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 sm:mt-5 sm:pt-4"><span className="text-slate-300">Subtotal</span><span className="text-xl font-bold sm:text-2xl">₹{299 * quantity}</span></div>
              <Link href={`/checkout?quantity=${quantity}`} className="mt-2 flex w-full items-center justify-center rounded-full bg-yellow-400 px-6 py-2 text-sm font-extrabold text-black transition hover:scale-[1.02] hover:bg-yellow-300 sm:mt-5 sm:py-4 sm:text-base">Buy Now</Link>
              <p className="mt-2 text-center text-[10px] leading-4 text-slate-400 sm:text-xs">Shipping charges are calculated separately at checkout.</p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] sm:mt-8 sm:gap-4 sm:text-sm">
              <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5"><span className="font-bold text-cyan-300">2 adventures</span><span className="ml-1 text-slate-400">· One comic</span></div>
              <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5"><span className="font-bold text-cyan-300">Ages 6+</span><span className="ml-1 text-slate-400">· Young readers</span></div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
