import { Fragment, useEffect, useMemo, useRef, type CSSProperties } from "react";

interface ScrollRevealTextProps {
  /** Plain text; wrap emphasis in **double asterisks**. */
  text: string;
  className?: string;
}

/**
 * Scroll-linked reading reveal: words brighten from dim to full as the
 * paragraph travels up the viewport. One CSS variable (--p) is updated per
 * frame; each word derives its own opacity in CSS — no per-word JS.
 */
export function ScrollRevealText({ text, className = "" }: ScrollRevealTextProps) {
  const ref = useRef<HTMLParagraphElement>(null);

  const words = useMemo(() => {
    const out: { w: string; bold: boolean }[] = [];
    text.split(/(\*\*[^*]+\*\*)/g).forEach((chunk) => {
      const bold = chunk.startsWith("**") && chunk.endsWith("**");
      const clean = bold ? chunk.slice(2, -2) : chunk;
      clean.split(/\s+/).filter(Boolean).forEach((w) => out.push({ w, bold }));
    });
    return out;
  }, [text]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--p", "1");
      return;
    }

    let raf = 0;
    let done = false;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.min(Math.max((vh * 0.88 - r.top) / (r.height + vh * 0.3), 0), 1);
      el.style.setProperty("--p", p.toFixed(3));
      if (p >= 1 && !done) {
        done = true; // fully read — stop listening
        window.removeEventListener("scroll", onScroll);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    const io = new IntersectionObserver(([entry]) => {
      if (done) return;
      if (entry?.isIntersecting) {
        window.addEventListener("scroll", onScroll, { passive: true });
        update();
      } else {
        window.removeEventListener("scroll", onScroll);
      }
    });
    io.observe(el);

    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <p ref={ref} className={`srt ${className}`} style={{ "--n": words.length } as CSSProperties}>
      {words.map(({ w, bold }, i) => (
        <Fragment key={i}>
          <span className="srt-word" style={{ "--i": i } as CSSProperties}>
            {bold ? <strong>{w}</strong> : w}
          </span>{" "}
        </Fragment>
      ))}
    </p>
  );
}
