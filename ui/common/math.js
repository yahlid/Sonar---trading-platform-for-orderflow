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
