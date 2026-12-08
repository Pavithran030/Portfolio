import { useEffect, useRef } from "react";

interface NodePoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  radius: number;
  color: string;
  alpha: number;
  phase: number;
}

interface SynapsePulse {
  fromIdx: number;
  toIdx: number;
  t: number;
  speed: number;
  color: string;
}

const NODE_COLORS = [
  "16, 185, 129", // Emerald (#10b981)
  "6, 182, 212",  // Cyber Cyan (#06b6d4)
  "16, 185, 129", // Emerald weighted
  "245, 158, 11", // Solar Amber accent (#f59e0b)
];

export function NeuralFieldCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let isVisible = true;
    let isDocHidden = document.hidden;
    let nodes: NodePoint[] = [];
    let pulses: SynapsePulse[] = [];

    const pointer = { x: -9999, y: -9999, targetX: -9999, targetY: -9999, active: false };

    const initScene = () => {
      const parent = canvas.parentElement;
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isMobile = width <= 768;
      const targetCount = isMobile ? 28 : Math.min(68, Math.max(38, Math.round((width * height) / 24000)));

      nodes = Array.from({ length: targetCount }, (_, i) => {
        const z = 0.35 + (i % 5) * 0.16;
        const speed = (0.14 + (i % 4) * 0.05) * z;
        const angle = (i * 2.39996) % (Math.PI * 2);
        const colorIdx = i % 9 === 0 ? 3 : i % 3 === 0 ? 1 : 0;
        return {
          x: ((i * 137.5) % 100) * (width / 100) + (Math.random() - 0.5) * 40,
          y: ((i * 293.3) % 100) * (height / 100) + (Math.random() - 0.5) * 40,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          z,
          radius: 1.15 + z * 1.35,
          color: NODE_COLORS[colorIdx],
          alpha: 0.28 + z * 0.48,
          phase: i * 0.7,
        };
      });

      const pulseCount = isMobile ? 2 : 5;
      pulses = Array.from({ length: pulseCount }, (_, i) => ({
        fromIdx: (i * 7) % Math.max(1, nodes.length),
        toIdx: (i * 7 + 3) % Math.max(1, nodes.length),
        t: (i * 0.23) % 1,
        speed: 0.008 + (i % 3) * 0.003,
        color: i % 3 === 0 ? "245, 158, 11" : i % 2 === 0 ? "6, 182, 212" : "16, 185, 129",
      }));
    };

    const drawFrame = (time: number, staticOnly = false) => {
      ctx.clearRect(0, 0, width, height);

      const maxDist = width <= 768 ? 118 : 155;
      const maxDistSq = maxDist * maxDist;
      const pointerRadius = 175;
      const pointerRadiusSq = pointerRadius * pointerRadius;

      // Ease pointer smoothly
      if (pointer.active) {
        pointer.x += (pointer.targetX - pointer.x) * 0.14;
        pointer.y += (pointer.targetY - pointer.y) * 0.14;
      }

      // Update positions
      if (!staticOnly) {
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          n.x += n.vx;
          n.y += n.vy;

          if (n.x < -20) n.x = width + 20;
          else if (n.x > width + 20) n.x = -20;
          if (n.y < -20) n.y = height + 20;
          else if (n.y > height + 20) n.y = -20;

          if (pointer.active) {
            const dx = n.x - pointer.x;
            const dy = n.y - pointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq > 1 && distSq < pointerRadiusSq) {
              const dist = Math.sqrt(distSq);
              const push = (1 - dist / pointerRadius) * 0.32 * n.z;
              n.x += (dx / dist) * push;
              n.y += (dy / dist) * push;
            }
          }
        }
      }

      // Draw neural edges
      ctx.lineWidth = 0.85;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < maxDistSq) {
            const ratio = 1 - Math.sqrt(distSq) / maxDist;
            const edgeAlpha = ratio * 0.18 * Math.min(a.z, b.z);
            ctx.strokeStyle = `rgba(${a.color}, ${edgeAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        // Pointer proximity filaments
        if (pointer.active) {
          const dxp = a.x - pointer.x;
          const dyp = a.y - pointer.y;
          const pDistSq = dxp * dxp + dyp * dyp;
          if (pDistSq < pointerRadiusSq) {
            const ratio = 1 - Math.sqrt(pDistSq) / pointerRadius;
            ctx.strokeStyle = `rgba(6, 182, 212, ${(ratio * 0.32).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }

      // Traveling synapse pulses
      if (!staticOnly && nodes.length > 2) {
        for (let i = 0; i < pulses.length; i++) {
          const p = pulses[i];
          const a = nodes[p.fromIdx];
          const b = nodes[p.toIdx];
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > maxDistSq * 2.2) {
            // Re-seed pulse onto a nearby connected pair
            p.fromIdx = (p.fromIdx + 3) % nodes.length;
            let bestIdx = (p.fromIdx + 1) % nodes.length;
            let bestDist = Infinity;
            const src = nodes[p.fromIdx];
            for (let k = 0; k < nodes.length; k++) {
              if (k === p.fromIdx) continue;
              const d2 = (nodes[k].x - src.x) ** 2 + (nodes[k].y - src.y) ** 2;
              if (d2 < bestDist) {
                bestDist = d2;
                bestIdx = k;
              }
            }
            p.toIdx = bestIdx;
            p.t = 0;
            continue;
          }

          p.t += p.speed;
          if (p.t >= 1) {
            p.fromIdx = p.toIdx;
            p.toIdx = (p.toIdx + 1 + (i % 4)) % nodes.length;
            p.t = 0;
          }

          const px = a.x + dx * p.t;
          const py = a.y + dy * p.t;
          ctx.fillStyle = `rgba(${p.color}, 0.85)`;
          ctx.beginPath();
          ctx.arc(px, py, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw nodes with gentle breathing pulse
      const tSec = time * 0.0015;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const pulseScale = staticOnly ? 1 : 0.88 + 0.18 * Math.sin(tSec + n.phase);
        const r = n.radius * pulseScale;

        // Soft outer halo for bright foreground nodes
        if (n.z > 0.72) {
          ctx.fillStyle = `rgba(${n.color}, ${(n.alpha * 0.22).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(n.x, n.y, r * 3.1, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${n.color}, ${n.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const startLoop = () => {
      if (prefersReducedMotion || rafId || !isVisible || isDocHidden) return;
      const tick = (now: number) => {
        if (!isVisible || isDocHidden) {
          rafId = 0;
          return;
        }
        drawFrame(now, false);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    initScene();
    if (prefersReducedMotion) {
      drawFrame(0, true);
    } else {
      startLoop();
    }

    const host = canvas.parentElement;
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = canvas.getBoundingClientRect();
      pointer.targetX = e.clientX - rect.left;
      pointer.targetY = e.clientY - rect.top;
      if (!pointer.active) {
        pointer.x = pointer.targetX;
        pointer.y = pointer.targetY;
        pointer.active = true;
      }
    };
    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);

    const onVisibility = () => {
      isDocHidden = document.hidden;
      if (isDocHidden) stopLoop();
      else startLoop();
    };
    document.addEventListener("visibilitychange", onVisibility);

    let io: IntersectionObserver | null = null;
    if (host && "IntersectionObserver" in window) {
      io = new IntersectionObserver(
        (entries) => {
          isVisible = entries[0]?.isIntersecting ?? true;
          if (isVisible) startLoop();
          else stopLoop();
        },
        { threshold: 0.01 }
      );
      io.observe(host);
    }

    let resizeRaf = 0;
    const onResize = () => {
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeRaf = window.requestAnimationFrame(() => {
        initScene();
        if (prefersReducedMotion) drawFrame(0, true);
      });
    };
    const ro = host && "ResizeObserver" in window ? new ResizeObserver(onResize) : null;
    if (ro && host) ro.observe(host);
    else window.addEventListener("resize", onResize);

    return () => {
      stopLoop();
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mouseleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      io?.disconnect();
      ro?.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="hero-neural-canvas" aria-hidden="true" />;
}
