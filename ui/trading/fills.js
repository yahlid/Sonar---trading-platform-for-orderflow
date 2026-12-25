/* Practice trading: what an order would have got from the trades and the waiting orders that really came in.
   Everything here is only calculated. Nothing knows how to reach a broker.
   s: one practice account in one market
     lots    what you hold: [{ side, n, p, t }], all on the same side
     orders  what waits: { id, kind: 'lmt' | 'stp' | 'stplmt', side, n, p, past, ahead, role: '' | 'sl' | 'tp', moved }
     plan    what happens to the stop by itself: { be: { after, plus } | null, trail: { after, by } | null }
     best    the best price since you got in
     closed  told about every finished piece, linked: one filled order takes the other waiting ones away */

let made = 0;

export const newAccount = closed => ({ lots: [], orders: [], plan: {}, best: null, linked: false, ms: 0, closed });

export const held = s => s.lots.reduce((a, l) => a + l.n, 0);
export const sideOf = s => s.lots[0]?.side || 0;
export const average = s => s.lots.reduce((a, l) => a + l.p * l.n, 0) / (held(s) || 1);
export const attached = (s, role) => s.orders.find(o => o.role === role);
export const sizeOf = (s, o) => (o.role ? held(s) : o.n);

export function addOrder(s, o) {
  const order = { id: ++made, past: 0, ahead: 0, role: '', ...o };
  s.orders.push(order);
  return order;
}
export const drop = (s, o) => (s.orders = s.orders.filter(q => q !== o));

/* ---- getting in and out ---- */

/* Contracts change hands at p: first against what you hold, the rest is new. `fresh` is told when a position starts. */
export function trade(s, side, n, p, t, fresh) {
  while (n && sideOf(s) === -side) {
    const lot = s.lots[0],
      k = Math.min(n, lot.n);
    s.closed({ side: lot.side, n: k, p1: lot.p, t1: lot.t, p2: p, t2: t });
    lot.n -= k;
    n -= k;
    if (!lot.n) s.lots.shift();
  }
  if (!s.lots.length) {
    s.orders = s.orders.filter(o => !o.role);
    s.plan = {};
    s.best = null;
  }
  if (!n) return;
  const first = !s.lots.length,
    same = s.lots.find(l => l.p === p && l.t === t);
  if (same) same.n += n;
  else s.lots.push({ side, n, p, t });
  if (first) {
    s.best = p;
    fresh?.();
  }
}

/* What n contracts get at once from the orders waiting on the other side: [[price, contracts]]. When there are not enough of them,
   the rest gets the last price seen there. limit: the worst price that is still good. */
export function walk(levels, side, n, limit = side * Infinity) {
  const out = [];
  for (const [p, size] of levels) {
    if (!n || (p - limit) * side > 0) break;
    const k = Math.min(n, size);
    out.push([p, k]);
    n -= k;
  }
  if (n && limit === side * Infinity && out.length) out.at(-1)[1] += n;
  return out;
}

/* ---- one trade of the market ---- */

/* A stop gets the price on the other side of the market: a step past the trade, unless that trade itself was on this side. */
const stopPrice = (o, p, by) => {
  const q = by === o.side ? p : p + o.side;
  return o.side > 0 ? Math.max(o.p, q) : Math.min(o.p, q);
};

function filled(s, o, p, t, fresh) {
  const n = sizeOf(s, o);
  drop(s, o);
  if (!o.role && s.linked) s.orders = s.orders.filter(q => q.role);
  trade(s, o.side, n, p, t, fresh);
}

/* by: 1 a buyer took it, -1 a seller. A limit order fills when price goes through it, or when more traded at its price than waited there
   before you. waiting(p): how much waits at a price. */
export function onTrade(s, [t, p, size, by], fresh, waiting = () => 0) {
  for (const o of [...s.orders]) {
    if (!s.orders.includes(o)) continue; // gone because another one filled
    if (o.kind === 'lmt') {
      const past = (o.p - p) * o.side;
      if (past === 0 && by !== o.side) o.ahead -= size;
      if (past > 0 || o.ahead + sizeOf(s, o) <= 0) filled(s, o, o.p, t, fresh);
    } else if ((p - o.p) * o.side >= 0) {
      const q = stopPrice(o, p, by),
        limit = o.p + o.side * o.past;
      if (o.kind === 'stp' || (limit - q) * o.side >= 0) filled(s, o, q, t, fresh);
      else Object.assign(o, { kind: 'lmt', p: limit, ahead: waiting(limit) });
    }
  }
  if (s.lots.length) follow(s, p);
}

/* ---- the stop that moves by itself ---- */
export const evenPrice = (s, plus = 0) =>
  sideOf(s) > 0 ? Math.ceil(average(s) - 1e-9) + plus : Math.floor(average(s) + 1e-9) - plus;

/* Puts the stop at p, but never further away than it is. */
export function raiseStop(s, p) {
  const side = sideOf(s),
    now = attached(s, 'sl');
  if (now) {
    if ((p - now.p) * side <= 0) return false;
    now.p = p;
  } else addOrder(s, { kind: 'stp', side: -side, p, role: 'sl' });
  return true;
}

function follow(s, p) {
  const side = sideOf(s),
    { be, trail } = s.plan;
  if ((p - s.best) * side > 0) s.best = p;
  const far = (s.best - average(s)) * side;
  if (be && far >= be.after && (p - evenPrice(s, be.plus)) * side > 0) {
    raiseStop(s, evenPrice(s, be.plus));
    s.plan.be = null; // once
  }
  if (trail && far >= trail.after && (p - s.best) * side > -trail.by) raiseStop(s, s.best - side * trail.by);
}
