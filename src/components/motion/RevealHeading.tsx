import { useRef, type CSSProperties } from "react";
import { motion, useInView, useReducedMotion, useScroll, useTransform } from "motion/react";

interface RevealHeadingProps {
  label?: string;
  main?: string;
  accent?: string;
  className?: string;
}

/**
 * Section label + heading. The label's rule draws in, then each word of the
 * heading rises out of its own mask — the same motion language as the intro.
 */
export function RevealHeading({ label, main = "", accent, className = "" }: RevealHeadingProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -12% 0px" });
  const reduced = useReducedMotion();
  const numeral = label?.match(/^\s*(\d{2})/)?.[1];
  // Giant outlined numeral drifts slower than the page (parallax depth).
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const numeralY = useTransform(scrollYProgress, [0, 1], ["35%", "-35%"]);

  const words = [
    ...main.split(/\s+/).filter(Boolean).map((w) => ({ w, accent: false })),
    ...(accent ? accent.split(/\s+/).filter(Boolean).map((w) => ({ w, accent: true })) : []),
  ];

  return (
    <div ref={ref} className={`section-head ${inView ? "is-in" : ""} ${className}`}>
      {numeral && (
        <motion.span className="section-numeral" aria-hidden="true" style={reduced ? undefined : { y: numeralY }}>
          {numeral}
        </motion.span>
      )}
      {label && <span className="section-label">{label}</span>}
      <h2 className="section-heading" aria-label={[main, accent].filter(Boolean).join(" ")}>
        {words.map(({ w, accent: isAccent }, i) => (
          <span className="rh-mask" key={`${w}-${i}`} aria-hidden="true">
            <span
              className={`rh-word ${isAccent ? "accent" : ""}`}
              style={{ "--i": i } as CSSProperties}
            >
              {w}
            </span>
            {i < words.length - 1 ? " " : null}
          </span>
        ))}
      </h2>
    </div>
  );
}
