import { useEffect, useRef } from "react";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useVelocity,
} from "motion/react";

interface MarqueeProps {
  items: string[];
  /** px per second at rest */
  speed?: number;
  /** "inverted" = bone band with dark type, slightly tilted */
  variant?: "default" | "inverted";
}

/**
 * Infinite editorial ticker. Drifts slowly at rest, accelerates with scroll
 * speed and flips direction with scroll direction. Paused when off-screen.
 */
export function Marquee({ items, speed = 42, variant = "default" }: MarqueeProps) {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const visible = useRef(false);
  const width = useRef(0);
  const dir = useRef(1);

  const x = useMotionValue(0);
  const { scrollY } = useScroll();
  const velocity = useSpring(useVelocity(scrollY), { damping: 50, stiffness: 300 });

  useEffect(() => {
    const root = rootRef.current;
    const group = groupRef.current;
    if (!root || !group) return;
    const measure = () => {
      width.current = group.offsetWidth;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(group);
    const io = new IntersectionObserver(([e]) => {
      visible.current = !!e?.isIntersecting;
    });
    io.observe(root);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  useAnimationFrame((_, delta) => {
    if (reduced || !visible.current || !width.current) return;
    const v = velocity.get();
    if (v < -5) dir.current = -1;
    else if (v > 5) dir.current = 1;
    const boost = 1 + Math.min(Math.abs(v) / 600, 5);
    const w = width.current;
    let next = x.get() - dir.current * speed * boost * (delta / 1000);
    next = -((((-next) % w) + w) % w); // wrap into (-w, 0]
    x.set(next);
  });

  const group = (hidden: boolean, ref?: React.Ref<HTMLDivElement>) => (
    <div className="marquee-group" ref={ref} aria-hidden={hidden || undefined}>
      {items.map((item, i) => (
        <span className="marquee-item" key={`${item}-${i}`}>
          {item}
          <span className="marquee-sep" aria-hidden="true" />
        </span>
      ))}
    </div>
  );

  return (
    <div className={`marquee marquee--${variant}`} ref={rootRef} aria-label={items.join(", ")}>
      <motion.div className="marquee-track" style={{ x }}>
        {group(false, groupRef)}
        {group(true)}
        {group(true)}
      </motion.div>
    </div>
  );
}
