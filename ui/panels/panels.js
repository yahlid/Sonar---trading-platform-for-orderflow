/* The panels at the right, and the buttons that open them. */

import { toast } from '../alerts/toasts.js';
import { arrange, setAsked } from '../app/layout.js';
import { persist } from '../app/saved.js';
import { tab } from '../app/workspaces.js';
import { $, button, make } from '../common/dom.js';
import { clamp } from '../common/math.js';
import { market } from '../market/data.js';

export const PANELS = { dom: 270, news: 280, tape: 168, events: 250, journal: 300 };
export function setUpPanels() {
  for (const k of Object.keys(PANELS)) {
    const e = $(k),
      name = e.getAttribute('aria-label'),
      shift = d => {
        const r = tab().row,
          i = r.indexOf(k),
          j = clamp(i + d, 0, r.length - 1);
        r.splice(i, 1);
        r.splice(j, 0, k);
        persist();
        arrange();
      };
    $(k + 'Button').onclick = () => {
      const p = tab().panels[k];
      p.on = e.hidden;
      if (p.on) setAsked(k);
      arrange();
      if (p.on && e.hidden) {
        p.on = false;
        toast(false, `No room for ${name}`, 'Make the window wider, or show fewer charts.');
      }
      persist();
    };
    const head = make(
        'div',
        { className: 'head', title: 'Drag to move this panel' },
        make('span', { textContent: name }),
        button('‹', () => shift(-1), { ariaLabel: `Move ${name} left` }),
        button('›', () => shift(1), { ariaLabel: `Move ${name} right` }),
        button('×', () => $(k + 'Button').click(), { ariaLabel: `Hide ${name}`, title: 'Hide' }),
      ),
      grip = make('div', { className: 'grip' });
    e.prepend(head, grip);
    head.onpointerdown = d => {
      if (d.target.closest('button,select')) return;
      head.setPointerCapture(d.pointerId);
      let to = null;
      head.onpointermove = m => {
        if (Math.abs(m.clientX - d.clientX) < 12) return;
        document.querySelectorAll('.drop').forEach(q => q.classList.remove('drop', 'after'));
        const r = tab().row.filter(q => q !== k && !$(q).hidden);
        to = null;
        for (const q of r) {
          const b = $(q).getBoundingClientRect();
          if (m.clientX >= b.left && m.clientX <= b.right) {
            const after = m.clientX > b.left + b.width / 2;
            to = [q, after];
            $(q).classList.add('drop');
            $(q).classList.toggle('after', after);
          }
        }
      };
      head.onpointerup = head.onpointercancel = () => {
        head.onpointermove = null;
        document.querySelectorAll('.drop').forEach(q => q.classList.remove('drop', 'after'));
        if (!to) return;
        const r = tab().row;
        r.splice(r.indexOf(k), 1);
        r.splice(r.indexOf(to[0]) + (to[1] ? 1 : 0), 0, k);
        to = null;
        persist();
        arrange();
      };
    };
    grip.onpointerdown = d => {
      grip.setPointerCapture(d.pointerId);
      const p = tab().panels[k],
        w = p.w,
        dir = e.classList.contains('leftSide') ? 1 : -1;
      grip.onpointermove = m => {
        p.w = clamp(w + (m.clientX - d.clientX) * dir, 130, Math.min(560, innerWidth - 340));
        e.style.width = p.w + 'px';
        market.dirty = true;
      };
      grip.onpointerup = grip.onpointercancel = () => {
        grip.onpointermove = null;
        persist();
        arrange();
      };
    };
  }
}
