'use client';

// GSAP, loaded only when a screen actually animates. Every animation is skipped for people who ask their
// device for reduced motion, and reverted on unmount (gsap.context) so nothing leaks between screens.

import { useEffect } from 'react';

let loading;
export function loadMotion() {
  if (!loading) {
    loading = Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('gsap/MotionPathPlugin'), import('gsap/SplitText')]).then(([g, st, mp, sp]) => {
      const gsap = g.gsap || g.default;
      gsap.registerPlugin(st.ScrollTrigger, mp.MotionPathPlugin, sp.SplitText);
      gsap.ticker.lagSmoothing(0); // on a slow phone, finish on time instead of stretching the animation
      return { gsap, ScrollTrigger: st.ScrollTrigger, SplitText: sp.SplitText };
    });
  }
  return loading;
}

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// setup(({ gsap, ScrollTrigger }) => void) runs once the library is ready, scoped to ref's element.
export function useMotion(ref, setup, deps = []) {
  useEffect(() => {
    if (reducedMotion()) return undefined;
    let dead = false, ctx;
    loadMotion().then((m) => {
      if (dead || !ref.current) return;
      ctx = m.gsap.context(() => setup(m), ref);
    }).catch(() => {});
    return () => { dead = true; ctx?.revert(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
