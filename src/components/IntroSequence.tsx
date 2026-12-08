import { useCallback, useEffect, useMemo, useRef, useState } from "react";

interface IntroSequenceProps {
  onRevealStart: () => void;
  onComplete: () => void;
}

/**
 * "Typeset → Handoff" intro.
 *
 * 1. Letters of the name rise out of a baseline mask while a counter runs 000→100.
 * 2. The dark panel wipes upward and the name itself glides (FLIP) into the exact
 *    spot of the hero heading, so the intro never "disappears" — it becomes the page.
 *
 * Runs once per browser session; reduced-motion users skip it entirely.
 */

const FIRST = "Pavithran";
const LAST = "G.";
const COUNT_MS = 1350;
const HANDOFF_MS = 950;
const SESSION_KEY = "pg-intro-seen";
const EASE_IN_OUT = "cubic-bezier(0.76, 0, 0.24, 1)";

function useLocalTime() {
  return useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      }).format(new Date());
    } catch {
      return "";
    }
  }, []);
}

export function IntroSequence({ onRevealStart, onComplete }: IntroSequenceProps) {
  const [phase, setPhase] = useState<"type" | "handoff">("type");
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const ruleRef = useRef<HTMLSpanElement>(null);
  const stateRef = useRef({ revealed: false, done: false, handoff: false });
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef(0);
  const localTime = useLocalTime();

  const finish = useCallback(() => {
    if (stateRef.current.done) return;
    stateRef.current.done = true;
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* storage unavailable */
    }
    onComplete();
  }, [onComplete]);

  const reveal = useCallback(() => {
    if (stateRef.current.revealed) return;
    stateRef.current.revealed = true;
    onRevealStart();
  }, [onRevealStart]);

  const handoff = useCallback(
    (fast = false) => {
      if (stateRef.current.handoff) return;
      stateRef.current.handoff = true;
      cancelAnimationFrame(rafRef.current);
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];

      if (countRef.current) countRef.current.textContent = "100";
      if (ruleRef.current) ruleRef.current.style.transform = "scaleX(1)";
      setPhase("handoff");
      reveal();

      const duration = fast ? 600 : HANDOFF_MS;
      const panel = panelRef.current;
      const name = nameRef.current;

      panel?.animate(
        [{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 100% 0)" }],
        { duration, easing: EASE_IN_OUT, fill: "forwards" }
      );

      // FLIP the intro name onto the hero heading.
      const target = document.querySelector<HTMLElement>(".hero-section .hero-name");
      if (name && target) {
        const from = name.getBoundingClientRect();
        const to = target.getBoundingClientRect();
        const onScreen = to.bottom > 0 && to.top < window.innerHeight;
        if (onScreen && from.width > 0) {
          const scale = to.height / from.height;
          const dx = to.left + to.width / 2 - (from.left + from.width / 2);
          const dy = to.top + to.height / 2 - (from.top + from.height / 2);
          name.animate(
            [
              { transform: "translate3d(0,0,0) scale(1)" },
              { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})` },
            ],
            { duration, easing: EASE_IN_OUT, fill: "forwards" }
          );
        } else {
          name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: duration * 0.5, fill: "forwards" });
        }
      }

      timersRef.current.push(window.setTimeout(finish, duration + 20));
    },
    [finish, reveal]
  );

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let seen = false;
    try {
      seen = sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      /* ignore */
    }
    if (reduced || seen) {
      reveal();
      finish();
      return;
    }

    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      rootRef.current?.classList.add("is-ready");

      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min((now - t0) / COUNT_MS, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        if (countRef.current) countRef.current.textContent = String(Math.round(eased * 100)).padStart(3, "0");
        if (ruleRef.current) ruleRef.current.style.transform = `scaleX(${eased})`;
        if (p < 1) rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      timersRef.current.push(window.setTimeout(() => handoff(), COUNT_MS + 120));
    };

    // Wait for the display font so letters don't swap mid-animation (capped).
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    Promise.race([fontsReady, new Promise((r) => setTimeout(r, 700))]).then(start);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handoff(true);
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      timersRef.current.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("keydown", onKey);
    };
  }, [finish, handoff, reveal]);

  let letterIndex = 0;
  const renderWord = (word: string, className: string) => (
    <span className={className}>
      {word.split("").map((ch) => {
        const i = letterIndex++;
        return (
          <span className="intro-letter-mask" key={`${ch}-${i}`}>
            <span className="intro-letter" style={{ animationDelay: `${i * 42}ms` }}>
              {ch}
            </span>
          </span>
        );
      })}
    </span>
  );

  return (
    <div
      ref={rootRef}
      className={`intro ${phase === "handoff" ? "is-handoff" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Intro"
    >
      <div ref={panelRef} className="intro-panel" aria-hidden="true">
        <div className="intro-meta intro-meta--top">
          <span>Pavithran G</span>
          <span className="intro-meta-center">Portfolio — Ed. 2026</span>
          <span>{localTime ? `${localTime} IST · Tamil Nadu` : "Tamil Nadu, IN"}</span>
        </div>

        <div className="intro-meta intro-meta--bottom">
          <span className="intro-count">
            <span ref={countRef}>000</span>
          </span>
          <span className="intro-rule">
            <span ref={ruleRef} className="intro-rule-fill" />
          </span>
          <span>Backend · AI Systems</span>
        </div>
      </div>

      <div className="intro-name-stage" aria-hidden="true">
        <div ref={nameRef} className="name-mark intro-name">
          {renderWord(FIRST, "name-mark-first")}
          {renderWord(LAST, "name-mark-last")}
        </div>
      </div>

      <button type="button" className="intro-skip" onClick={() => handoff(true)}>
        Skip
      </button>
    </div>
  );
}
