import Hero from "./components/Hero";
import AnimatedStars from "./components/AnimatedStars";
import ComicPreview from "./components/ComicPreview";

export default function Home() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-gradient-to-b from-slate-950 via-blue-950 to-black text-white">

      <AnimatedStars />

      <Hero />
      <ComicPreview />

    </main>
  );
}