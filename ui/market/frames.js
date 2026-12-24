/* Bar lengths as they are typed: 30s, 5m, 1h, 500t (trades), 2000v (contracts), 20r (ticks of range). */

const LONGEST = 432e5; // half a day, in milliseconds

export function parseFrame(text) {
  const m = /^(\d{1,6})(s|m|h|t|v|r)$/.exec(String(text).trim().toLowerCase());
  if (!m || !+m[1]) return null;
  const unit = { s: 1e3, m: 6e4, h: 36e5 }[m[2]];
  if (!unit) return { kind: m[2], n: +m[1], id: m[0] };
  return m[1] * unit <= LONGEST ? { kind: 'time', n: m[1] * unit, id: m[0] } : null;
}
