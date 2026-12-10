"use client";
import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Home-page motion layer. Premium personality: slow, decelerating, no overshoot.
// Elements opt in with classes: .hm-hero-item, .hm-blob, .hm-logo, .hm-reveal, .hm-parallax
export default function HomeMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const ease = "power3.out";

    const ctx = gsap.context(() => {
      // Hero entrance: staggered, 80ms apart
      gsap.from(".hm-hero-item", { y: 28, opacity: 0, duration: 0.8, ease, stagger: 0.09, delay: 0.1 });

      // Ambient: drifting colour blobs + floating logo
      gsap.utils.toArray(".hm-blob").forEach((el, i) => {
        gsap.to(el, {
          x: i % 2 ? -60 : 60, y: i % 2 ? 40 : -40, scale: 1.15,
          duration: 9 + i * 2, ease: "sine.inOut", repeat: -1, yoyo: true,
        });
      });
      gsap.to(".hm-logo", { y: -8, duration: 3.2, ease: "sine.inOut", repeat: -1, yoyo: true });

      // Hero content drifts up slower than the page as you scroll away
      gsap.to(".hm-parallax", {
        yPercent: 12, opacity: 0.35, ease: "none",
        scrollTrigger: { trigger: ".hm-parallax", start: "top top", end: "bottom top", scrub: true },
      });

      // Section headings + story reveal once as they enter
      ScrollTrigger.batch(".hm-reveal", {
        start: "top 88%", once: true,
        onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 0.7, ease, stagger: 0.1, overwrite: true }),
      });
      gsap.set(".hm-reveal", { opacity: 0, y: 24 });
    });

    return () => ctx.revert();
  }, []);

  return null;
}
