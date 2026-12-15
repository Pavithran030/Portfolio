import { useEffect } from "react";

const MAGNETIC = ".hero-btn, .hero-social-link, .back-to-top, .btn-submit, .profile-social-btn";
const SPOTLIGHT = ".achievement-card, .skill-card-item, .stat-card, .timeline-card, .contact-link-row, .achievement-stat";

/**
 * Desktop-only pointer micro-interactions, all delegated / cheap:
 *  - magnetic pull on primary controls (uses the CSS `translate` property so it
 *    never fights existing `transform` hover/active styles)
 *  - a soft spotlight that follows the cursor across cards (CSS vars --mx/--my)
 */
export function useInteractiveMotion(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced) return;

    // ---- Magnetic ----
    const cleanups: Array<() => void> = [];
    document.querySelectorAll<HTMLElement>(MAGNETIC).forEach((el) => {
      const strength = el.classList.contains("hero-social-link") || el.classList.contains("profile-social-btn") ? 0.4 : 0.25;
      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * strength;
        const dy = (e.clientY - (r.top + r.height / 2)) * strength;
        el.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
      };
      const onLeave = () => {
        const from = el.style.translate || "0px 0px";
        el.style.translate = "";
        el.animate([{ translate: from }, { translate: "0px 0px" }], {
          duration: 650,
          easing: "cubic-bezier(0.2, 0.7, 0, 1)",
        });
      };
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerleave", onLeave);
      cleanups.push(() => {
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerleave", onLeave);
        el.style.translate = "";
      });
    });

    // ---- Page-wide cursor light: a small fixed layer that follows the pointer.
    // Its dot texture is counter-shifted so the dots stay locked to the viewport
    // (reads as a hidden grid being uncovered). Only ~560px repaints per frame.
    const light = document.querySelector<HTMLElement>(".cursor-light");
    const LIGHT = 560;
    light?.classList.add("is-on");

    // ---- Spotlight (delegated) ----
    let raf = 0;
    let lastEvent: PointerEvent | null = null;
    const paint = () => {
      raf = 0;
      const e = lastEvent;
      if (!e) return;
      if (light) {
        const lx = e.clientX - LIGHT / 2;
        const ly = e.clientY - LIGHT / 2;
        light.style.transform = `translate3d(${lx}px, ${ly}px, 0)`;
        light.style.backgroundPosition = `${-lx}px ${-ly}px`;
      }
      const card = (e.target as HTMLElement | null)?.closest?.<HTMLElement>(SPOTLIGHT);
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    const onPointer = (e: PointerEvent) => {
      lastEvent = e;
      if (!raf) raf = requestAnimationFrame(paint);
    };
    document.addEventListener("pointermove", onPointer, { passive: true });

    return () => {
      cleanups.forEach((fn) => fn());
      light?.classList.remove("is-on");
      document.removeEventListener("pointermove", onPointer);
      cancelAnimationFrame(raf);
    };
  }, [enabled]);
}
