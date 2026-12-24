/** Two fingers on a canvas: calls onPinch(factor, clientX, clientY) as they spread or close, and onStart when the second one lands. */
export function pinch(canvas, onStart, onPinch) {
  const fingers = new Map();
  const spread = () => { const [a, b] = [...fingers.values()]; return { size: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  let before;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    if (e.isPrimary) fingers.clear();
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { before = spread(); onStart(); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size !== 2) return;
    const now = spread();
    if (before.size > 0 && now.size > 0) onPinch(now.size / before.size, now.x, now.y);
    before = now;
  });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, (e) => fingers.delete(e.pointerId));
  return () => fingers.size > 1;
}
