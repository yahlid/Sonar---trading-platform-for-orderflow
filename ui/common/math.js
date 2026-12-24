/* Small calculations. */

/* ---- numbers ---- */
export function nice(min) {
  for (let k = 1; ; k *= 10) for (const n of [1, 2, 4, 5]) if (n * k >= min) return n * k;
}

export const seek = (rows, ms, key = 0) => {
  let a = 0,
    b = rows.length;
  while (a < b) {
    const m = (a + b) >> 1;
    rows[m][key] < ms ? (a = m + 1) : (b = m);
  }
  return a;
};

export const median = a => (a.length ? a.sort((x, y) => x - y)[a.length >> 1] : 0);

export const two = n => String(n).padStart(2, '0');

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---- points ---- */
/* Whether a point lies inside a shape. */
export const inside = (pts, x, y) => {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = pts[i],
      [c, d] = pts[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) r = !r;
  }
  return r;
};

/* How far a point is from the line between a and b. */
export const offLine = (a, b, x, y) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    n = dx * dx + dy * dy,
    t = n ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / n, 0, 1) : 0;
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
};
