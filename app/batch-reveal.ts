"use client";

import { useLayoutEffect, type RefObject } from "react";
import { isMorphing } from "./photo-morph";

// GSAP is loaded once, early (see the app's first effect), so a reveal can hide its items
// before the first paint instead of flashing them.
let gsapModules: Promise<[typeof import("gsap"), typeof import("gsap/ScrollTrigger")]> | null = null;
export const loadGsap = () => (gsapModules ??= Promise.all([import("gsap"), import("gsap/ScrollTrigger")]));

// Children of `ref` fade in and rise when they reach 85% of the viewport (or of `scroller`),
// in batches: items that enter together are staggered automatically (ScrollTrigger.batch).
export function useBatchReveal(ref: RefObject<HTMLElement | null>, key: unknown, scroller?: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || key === undefined) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Coming back from a place: the list is where you left it, already in view.
    if (isMorphing()) return;
    let cleanup = () => {};
    let cancelled = false;
    loadGsap().then(([{ gsap }, { ScrollTrigger }]) => {
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const items = Array.from(root.children) as HTMLElement[];
      gsap.set(items, { autoAlpha: 0, y: 28 });
      const triggers = ScrollTrigger.batch(items, {
        scroller: scroller?.current ?? undefined,
        start: "top 85%",
        once: true,
        onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.7, ease: "power3.out", stagger: 0.09, overwrite: true }),
      });
      // Sheets slide up when they open, so positions measured now are off; measure again once
      // the slide-in has settled, which also reveals whatever is then in view.
      const settle = window.setTimeout(() => ScrollTrigger.refresh(), 450);
      cleanup = () => {
        window.clearTimeout(settle);
        triggers.forEach((trigger) => trigger.kill());
        gsap.set(items, { clearProps: "opacity,visibility,transform" });
      };
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [ref, key, scroller]);
}

