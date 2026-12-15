import { useEffect, useRef } from "react";

/**
 * Survey crosshair over the hero contour map: two hairlines follow the cursor
 * and a small readout shows live coordinates + a pseudo elevation.
 * Desktop only; all updates are transforms/textContent inside one rAF.
 */
const BASE_LAT = 11.3628;
const BASE_LON = 77.8547;

export function HeroHud() {
  const rootRef = useRef<HTMLDivElement>(null);
  const hRef = useRef<HTMLDivElement>(null);
  const vRef = useRef<HTMLDivElement>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const latRef = useRef<HTMLSpanElement>(null);
  const lonRef = useRef<HTMLSpanElement>(null);
  const elevRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const host = root?.closest<HTMLElement>(".hero-section");
    if (!root || !host) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced) return;

    let raf = 0;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let active = false;

    const render = () => {
      raf = 0;
      x += (tx - x) * 0.22;
      y += (ty - y) * 0.22;
      const r = host.getBoundingClientRect();
      if (hRef.current) hRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      if (vRef.current) vRef.current.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      if (tagRef.current) {
        const flipX = x > r.width - 220;
        const flipY = y > r.height - 90;
        tagRef.current.style.transform = `translate3d(${(x + (flipX ? -196 : 16)).toFixed(1)}px, ${(y + (flipY ? -64 : 16)).toFixed(1)}px, 0)`;
      }
      const nx = x / Math.max(r.width, 1) - 0.5;
      const ny = y / Math.max(r.height, 1) - 0.5;
      if (latRef.current) latRef.current.textContent = `${(BASE_LAT - ny * 0.08).toFixed(4)}° N`;
      if (lonRef.current) lonRef.current.textContent = `${(BASE_LON + nx * 0.12).toFixed(4)}° E`;
      if (elevRef.current) {
        const elev = 312 + 96 * Math.sin(x * 0.011) * Math.cos(y * 0.013) + 40 * Math.sin((x + y) * 0.004);
        elevRef.current.textContent = `${Math.round(elev)} m`;
      }
      if (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3) raf = requestAnimationFrame(render);
    };

    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const inside = e.clientY >= r.top && e.clientY <= r.bottom;
      if (inside !== active) {
        active = inside;
        root.classList.toggle("is-active", inside);
        if (inside) {
          x = e.clientX - r.left;
          y = e.clientY - r.top;
        }
      }
      if (!inside) return;
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      if (!raf) raf = requestAnimationFrame(render);
    };
    const onLeave = () => {
      active = false;
      root.classList.remove("is-active");
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <div ref={rootRef} className="hero-hud" aria-hidden="true">
      <div ref={hRef} className="hero-hud-line hero-hud-line--h" />
      <div ref={vRef} className="hero-hud-line hero-hud-line--v" />
      <div ref={tagRef} className="hero-hud-tag">
        <span ref={latRef}>11.3628° N</span>
        <span ref={lonRef}>77.8547° E</span>
        <span className="hero-hud-elev">
          ELEV <span ref={elevRef}>312 m</span>
        </span>
      </div>
      <span className="hero-hud-corner hero-hud-corner--tl" />
      <span className="hero-hud-corner hero-hud-corner--tr" />
      <span className="hero-hud-corner hero-hud-corner--bl" />
      <span className="hero-hud-corner hero-hud-corner--br" />
    </div>
  );
}
