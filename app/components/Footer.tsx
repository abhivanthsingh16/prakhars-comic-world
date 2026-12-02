"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Footer() {
  const pathname = usePathname();
  if (pathname === "/checkout") return null;

  return (
    <footer className="border-t border-white/10 bg-gradient-to-b from-slate-950 to-black">

      <div className="mx-auto max-w-7xl px-6 py-20">

        <div className="grid gap-12 lg:grid-cols-[1.5fr_0.8fr_1.4fr]">

          {/* Brand */}

          <div>

            <h2 className="text-4xl font-black text-yellow-400">
              Prakhar's
            </h2>

            <h3 className="text-2xl font-bold text-white">
              Comic World
            </h3>

            <p className="mt-6 max-w-sm leading-8 text-slate-400">
              Inspiring young readers through imagination,
              adventure, creativity and unforgettable stories.
            </p>

          </div>

          {/* Explore */}

          <div>

            <h3 className="mb-6 text-xl font-bold text-white">
              Explore
            </h3>

            <div className="space-y-4">

              <Link href="/" className="block text-slate-400 hover:text-yellow-400 transition">
                Home
              </Link>

              <Link href="/store" className="block text-slate-400 hover:text-yellow-400 transition">
                Store
              </Link>

              <Link href="/privacy-policy" className="block text-slate-400 hover:text-yellow-400 transition">
                Privacy Policy
              </Link>

            </div>

          </div>

          {/* Contact */}

          <div>
            <h3 className="mb-6 text-xl font-bold text-white">
              Contact
            </h3>

            <div className="space-y-5">
              <div>
                <p className="mb-2 text-sm font-semibold text-cyan-300">Email</p>
                <a
                  href="mailto:abhivanthsingh16@gmail.com"
                  className="break-all text-slate-400 transition hover:text-yellow-400"
                >
                  abhivanthsingh16@gmail.com
                </a>
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold text-cyan-300">Instagram</p>
                <a
                  href="https://www.instagram.com/lin.and.leo?avpt=bWFweXZtOTU1Z2Fy&utm_source=qr"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 transition hover:text-yellow-400"
                >
                  @lin.and.leo
                </a>
              </div>
            </div>
          </div>

        </div>

        <div className="mt-16 border-t border-white/10 pt-8">

          <div className="flex flex-col items-center justify-between gap-4 text-sm text-slate-500 lg:flex-row">

            <p>
              © 2026 Prakhar's Comic World. All Rights Reserved.
            </p>

            <p>
              Made with ❤️ for young readers around the world.
            </p>

          </div>

        </div>

      </div>

    </footer>
  );
}