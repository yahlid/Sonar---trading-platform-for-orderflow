/* Taking the orders on a chart by hand: drag a line to another price, press its small buttons, place a new one with a click. */

import { armedClick, breakeven, cancelOrder, desk, flat, giveExit, moveOrder, toggleTrail } from './account.js';
import { boxed } from '../common/canvas.js';
import { chart, redraw } from '../state.js';

/* order and p: the one that is being dragged and where it is now. spot: what the pointer went down on. */
export const hand = { order: null, p: 0, spot: null };

const DO = {
  sl: () => giveExit('sl'),
  tp: () => giveExit('tp'),
  be: breakeven,
  flat,
  trail: toggleTrail,
  cancel: s => cancelOrder(s.order),
};

/* The buttons lie on top of the lines, and what was drawn last on top of the rest. */
export function deskAt(x, y) {
  if (x >= chart.geo?.pw) return null;
  if (desk.arm) return { cursor: 'aim' };
  return (chart.desk || []).findLast(b => boxed(b, x, y)) || null;
}

/* True when the press belongs to the orders and not to the chart. */
export function deskDown(x, y) {
  const s = deskAt(x, y);
  if (!s) return false;
  if (desk.arm) armedClick(Math.round(chart.geo.P(y)));
  else {
    hand.spot = s;
    if (s.order && !s.act) Object.assign(hand, { order: s.order, p: s.order.p });
  }
  return true;
}

export function deskMove(y) {
  if (!hand.order) return false;
  hand.p = Math.round(chart.geo.P(Math.max(0, Math.min(chart.geo.ph, y))));
  redraw();
  return true;
}

export function deskUp(x, y) {
  const { spot, order, p } = hand;
  if (!spot) return false;
  Object.assign(hand, { order: null, spot: null });
  if (order) moveOrder(order, p);
  else if (spot.act && boxed(spot, x, y, 2)) DO[spot.act](spot);
  redraw();
  return true;
}
