import { useEffect, useRef } from "react";

/**
 * Living topographic map: a slowly drifting noise terrain rendered as contour
 * lines (marching squares). Every 5th line is an "index contour", like a real
 * survey map. The cursor raises a soft hill that the lines flow around.
 *
 * Perf: low-res grid, ≤30fps, one path per level, paused off-screen / hidden tab,
 * static single frame for reduced motion.
 */

// --- compact 2D simplex noise (seeded) ---
function createNoise2D(seed = 7) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = seed;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = [
    [1, 1], [-1, 1], [1, -1], [-1, -1],
    [1, 0], [-1, 0], [0, 1], [0, -1],
  ];
  const F2 = 0.5 * (Math.sqrt(3) - 1);
  const G2 = (3 - Math.sqrt(3)) / 6;

  return (xin: number, yin: number) => {
    const s2 = (xin + yin) * F2;
    const i = Math.floor(xin + s2);
    const j = Math.floor(yin + s2);
    const t = (i + j) * G2;
    const x0 = xin - (i - t);
    const y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255;
    const jj = j & 255;
    let n = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) {
      const g = grad[perm[ii + perm[jj]] & 7];
      t0 *= t0;
      n += t0 * t0 * (g[0] * x0 + g[1] * y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) {
      const g = grad[perm[ii + i1 + perm[jj + j1]] & 7];
      t1 *= t1;
      n += t1 * t1 * (g[0] * x1 + g[1] * y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) {
      const g = grad[perm[ii + 1 + perm[jj + 1]] & 7];
      t2 *= t2;
      n += t2 * t2 * (g[0] * x2 + g[1] * y2);
    }
    return 70 * n; // ~[-1, 1]
  };
}

const LEVELS = 14;
const FRAME_MS = 1000 / 30;

export function ContourFieldCanvas({ className = "hero-contour-canvas" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const noise = createNoise2D(11);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    let w = 0;
    let h = 0;
    let cell = 14;
    let cols = 0;
    let rows = 0;
    let field = new Float32Array(0);
    let raf = 0;
    let last = 0;
    let visible = true;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0, strength: 0, target: 0 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = host.clientWidth;
      h = host.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = w < 768 ? 18 : 14;
      cols = Math.ceil(w / cell) + 1;
      rows = Math.ceil(h / cell) + 1;
      field = new Float32Array(cols * rows);
    };

    const sample = (time: number) => {
      const t = time * 0.000045;
      const sc = 1 / 520;
      const pr = Math.max(w, h) * 0.16;
      const pr2 = pr * pr;
      for (let y = 0; y < rows; y++) {
        const py = y * cell;
        for (let x = 0; x < cols; x++) {
          const px = x * cell;
          let v =
            noise(px * sc + t, py * sc - t * 0.6) * 0.62 +
            noise(px * sc * 2.1 - t * 0.8, py * sc * 2.1 + 31.7) * 0.28 +
            noise(px * sc * 4.3 + 91.3, py * sc * 4.3 + t) * 0.1;
          if (pointer.strength > 0.001) {
            const dx = px - pointer.x;
            const dy = py - pointer.y;
            v += pointer.strength * 0.55 * Math.exp(-(dx * dx + dy * dy) / pr2);
          }
          field[y * cols + x] = v;
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.lineJoin = "round";
      for (let l = 0; l < LEVELS; l++) {
        const iso = -0.75 + (l / (LEVELS - 1)) * 1.6;
        const isIndex = l % 5 === 2;
        ctx.beginPath();
        for (let y = 0; y < rows - 1; y++) {
          for (let x = 0; x < cols - 1; x++) {
            const i = y * cols + x;
            const a = field[i];
            const b = field[i + 1];
            const c = field[i + cols + 1];
            const d = field[i + cols];
            const code = (a > iso ? 8 : 0) | (b > iso ? 4 : 0) | (c > iso ? 2 : 0) | (d > iso ? 1 : 0);
            if (code === 0 || code === 15) continue;
            const x0 = x * cell;
            const y0 = y * cell;
            // edge interpolation points
            const top = () => [x0 + cell * ((iso - a) / (b - a)), y0];
            const right = () => [x0 + cell, y0 + cell * ((iso - b) / (c - b))];
            const bottom = () => [x0 + cell * ((iso - d) / (c - d)), y0 + cell];
            const left = () => [x0, y0 + cell * ((iso - a) / (d - a))];
            let s1: number[] | null = null;
            let s2: number[] | null = null;
            let s3: number[] | null = null;
            let s4: number[] | null = null;
            switch (code) {
              case 1: case 14: s1 = left(); s2 = bottom(); break;
              case 2: case 13: s1 = bottom(); s2 = right(); break;
              case 3: case 12: s1 = left(); s2 = right(); break;
              case 4: case 11: s1 = top(); s2 = right(); break;
              case 5: s1 = left(); s2 = top(); s3 = bottom(); s4 = right(); break;
              case 6: case 9: s1 = top(); s2 = bottom(); break;
              case 7: case 8: s1 = left(); s2 = top(); break;
              case 10: s1 = left(); s2 = bottom(); s3 = top(); s4 = right(); break;
            }
            if (s1 && s2) {
              ctx.moveTo(s1[0], s1[1]);
              ctx.lineTo(s2[0], s2[1]);
            }
            if (s3 && s4) {
              ctx.moveTo(s3[0], s3[1]);
              ctx.lineTo(s4[0], s4[1]);
            }
          }
        }
        ctx.lineWidth = isIndex ? 1.1 : 0.7;
        ctx.strokeStyle = isIndex ? "rgba(236, 233, 224, 0.16)" : "rgba(236, 233, 224, 0.065)";
        ctx.stroke();
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < FRAME_MS) return;
      last = now;
      pointer.x += (pointer.tx - pointer.x) * 0.08;
      pointer.y += (pointer.ty - pointer.y) * 0.08;
      pointer.strength += (pointer.target - pointer.strength) * 0.05;
      sample(now);
      draw();
    };

    const start = () => {
      if (reduced || raf || !visible || document.hidden) return;
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    resize();
    sample(performance.now());
    draw();
    start();

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (pointer.target === 0) {
        pointer.x = x;
        pointer.y = y;
      }
      pointer.tx = x;
      pointer.ty = y;
      pointer.target = y >= 0 && y <= r.height ? 1 : 0;
    };
    const onLeave = () => {
      pointer.target = 0;
    };
    if (finePointer && !reduced) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("mouseleave", onLeave);
    }

    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible) start();
      else stop();
    });
    io.observe(host);

    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resize();
        sample(performance.now());
        draw();
      });
    });
    ro.observe(host);

    return () => {
      stop();
      cancelAnimationFrame(resizeRaf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
