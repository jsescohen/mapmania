import { accent, moving } from './settings.js';

const play = (el, frames, options) => { if (moving() && el) el.animate(frames, { easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards', ...options }); };
export const fadeIn = (el) => play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
export const pop = (el) => play(el, [{ scale: 0.86, opacity: 0.3 }, { scale: 1.04, opacity: 1, offset: 0.6 }, { scale: 1 }], { duration: 260 });
export const shake = (el) => play(el, [0, -9, 8, -6, 4, 0].map((x) => ({ translate: `${x}px 0` })), { duration: 320, easing: 'linear' });
export const burst = (el) => play(el, [{ scale: 2.1, opacity: 0 }, { scale: 1, opacity: 1, offset: 0.35 }, { scale: 0.94, opacity: 1 }], { duration: 600 });
export const rise = (list, gap = 22) => [...list].forEach((el, i) => play(el, [{ translate: '0 16px', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 320, delay: i * gap }));
export const grow = (bar, i = 0) => play(bar, [{ width: 0 }, {}], { duration: 650, delay: 150 + i * 60 });

/** Counts a number up from 0. */
export function countUp(el, value) {
  const show = (n) => { el.textContent = Math.round(n).toLocaleString('en-US'); };
  show(value);
  if (!moving() || !value) return;
  const began = performance.now(), time = 850;
  const step = (now) => {
    if (!el.isConnected) return;
    const t = Math.max(0, Math.min(1, (now - began) / time));
    show(value * (1 - (1 - t) ** 3));
    if (t < 1) requestAnimationFrame(step);
  };
  show(0);
  requestAnimationFrame(step);
}

export function confetti() {
  if (!moving()) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  const w = canvas.width = innerWidth, tall = canvas.height = innerHeight, ctx = canvas.getContext('2d');
  document.body.append(canvas);
  const colors = [accent(), accent(), '#ffffff', '#8a8a8a'];
  const bits = Array.from({ length: 150 }, (_, i) => ({
    x: i % 2 ? 0 : w, y: tall * 0.75, vx: (i % 2 ? 1 : -1) * (180 + Math.random() * w * 0.55), vy: -(350 + Math.random() * tall * 0.95),
    size: 5 + Math.random() * 7, spin: Math.random() * 12 - 6, color: colors[i % colors.length],
  }));
  const began = performance.now();
  let before = began;
  const step = (now) => {
    const dt = Math.max(0, Math.min(0.05, (now - before) / 1000)), age = (now - began) / 1000;
    before = now;
    ctx.clearRect(0, 0, w, tall);
    ctx.globalAlpha = Math.max(0, Math.min(1, (3 - age) * 1.5));
    for (const b of bits) {
      b.vy += 900 * dt; b.vx *= 1 - 0.9 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      ctx.save();
      ctx.translate(b.x, b.y); ctx.rotate(b.spin * age); ctx.scale(1, Math.cos(b.spin * age * 1.7));
      ctx.fillStyle = b.color; ctx.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
      ctx.restore();
    }
    if (age < 3) requestAnimationFrame(step); else canvas.remove();
  };
  requestAnimationFrame(step);
}
