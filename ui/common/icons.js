/* Every icon in the app, drawn for it. */

import { button, make } from './dom.js';

export const ICONS = {
  chart: 'M7 4v3M7 16v4M4.5 7h5v9h-5zM17 3v5M17 14v5M14.5 8h5v6h-5z',
  heat: 'M3 5h12M18 5h3M3 9.5h5M11 9.5h10M3 14h15M3 18.5h8M14 18.5h7',
  tpo: 'M4 3v18M4 5h4M4 8.2h9M4 11.4h16M4 14.6h12M4 17.8h6',
  indicators: 'M3 18l5-7 4 4 4.5-9L21 11',
  settings: ['M3 7h8M17 7h4M3 17h3M12 17h9', 14, 7, 9, 17],
  alert: 'M6 17v-6a6 6 0 0 1 12 0v6l1.8 2H4.2zM10 21.5h4',
  replay: 'M5 6v5h5M5.4 10.6a7.5 7.5 0 1 1-.6 4.4M11 11v5l4-2.5z',
  layout: 'M3.5 5h17v14h-17zM12.5 5v14M12.5 12h8',
  camera: 'M3.5 8h4L9 5.5h6L16.5 8h4v11h-17zM12 10.2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  theme: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 3.5v17M12 8l5-1.8M12 12h8.5M12 16l5 1.8',
  data: 'M4 20v-4M9.3 20v-8M14.6 20V8M20 20V4',
  update: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14',
  dom: 'M12 3.5v17M5 5.5h4.5M3 9.8h6.5M6.5 14.2h3M4 18.5h5.5M14.5 5.5H18M14.5 9.8h6M14.5 14.2h4.5M14.5 18.5H21',
  tape: 'M4 5h6M4 9.7h6M4 14.3h6M4 19h6M14 5h6M14 9.7h3M14 14.3h5M14 19h2',
  events: 'M13.5 3L6 13.5h5L10.5 21 18 10.5h-5z',
  news: 'M4 5h13v14.5H6.5A2.5 2.5 0 0 1 4 17zM17 9.5h3.5V17a2.5 2.5 0 0 1-2.5 2.5h-1.5M7.5 9h6M7.5 12.5h6M7.5 16h3.5',
  journal: 'M6 3.5h12.5v17H6zM9.5 3.5v17M12.5 8h3M12.5 11.5h3',
  more: 'M7 10l5 5 5-5',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  star: 'M12 3.8l2.5 5.3 5.8.7-4.3 4 1.1 5.7-5.1-2.8-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z',
  next: 'M9 5l7 7-7 7',
  latest: 'M5 6l6 6-6 6M12 6l6 6-6 6',
  enlarge: 'M4 9.5V4h5.5M20 14.5V20h-5.5M4 4l6 6M20 20l-6-6',
  sound: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11',
  mute: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9.5l5 5M20.5 9.5l-5 5',
  reset: 'M5 5v5h5M5.5 9.5A7.5 7.5 0 1 1 4.7 14',
  copy: 'M8.5 8.5H19V20H8.5zM15.5 8.5V4H5v11.5h3.5',
  folder: 'M3.5 6h6l2 2.5h9V19h-17z',
  trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.3 10.5v6M13.7 10.5v6',
  pen: 'M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5zM13.5 7l3.5 3.5',
  foot: 'M4 4h16v16H4zM12 4v16M4 9.3h16M4 14.6h16',
  imb: 'M4 6h7M4 10.5h7M4 15h7M14 10.5h6M14 15h6M17 19.5h3M4 19.5h7',
  stack: 'M4 5h9M4 9h9M4 13h16v6.5H4z',
  bubbles: ['M9 6a5 5 0 1 0 0 10A5 5 0 0 0 9 6z', 17.5, 16.5, 18, 7],
  absorb: 'M4 6h16M12 20V10M8.5 13.5L12 10l3.5 3.5',
  orders: 'M4 6h12M4 10h5M4 14h16v3.5H4z',
  profile: 'M8 3v18M8 5h4M8 8.2h8M8 11.4h12M8 14.6h7M8 17.8h3M8 8.2H5M8 11.4H3M8 14.6H6',
  vwap: 'M3 15c4 0 4-7 9-7s5 5 9 3M3 19.5h2M7 19.5h2M11 19.5h2M15 19.5h2M19 19.5h2',
  levels: 'M3 6h12M18 6h3M3 12h12M18 12h3M3 18h12M18 18h3',
  prints: 'M5 4v4h9V4zM5 16v4h11v-4zM5 10.5v3h3v-3z',
  volume: 'M5 20v-6M9.7 20V9M14.3 20v-8M19 20V5',
  delta: 'M3 12h18M6 12V6M10 12v5M14 12V4M18 12v7',
  cvd: 'M3 17c3 0 3-4 6-4s3 3 5.5 0S18 6 21 6',
  stats: 'M4 5h16v14H4zM4 9.7h16M4 14.3h16M9.3 5v14M14.7 5v14',
  arrowhead: 'M6 3.5l12.5 7.5-5.5 1.300L10.5 18z',
  eraser: 'M9 19.500L4 14.5 14 4.500l6 6-9 9zM9 9.500l6 6M9 19.500h11',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.600l2.2 2.200M16.2 16.200l2.2 2.200M5.6 18.400l2.2-2.200M16.2 7.800l2.2-2.2',
  dots: 'M5 12h.1M12 12h.1M19 12h.1',
  grip: 'M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1',
  undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-4',
  redo: 'M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h4',
  front: 'M12 4v13M7 9l5-5 5 5M5 20h14',
  back: 'M12 20V7M7 15l5 5 5-5M5 4h14',
  bookmark: 'M6.5 4h11v16l-5.5-4.500L6.5 20z',
  tree: 'M4 5h6M4 5v14M4 12h6M4 19h6M13 5h7M13 12h7M13 19h7',
  status: 'M4 6h16M4 10h11M4 14h16M4 18h8',
  axes: 'M6 3.5V18h14.5M6 3.500L3.800 6M6 3.500L8.200 6M20.500 18L18 15.800M20.500 18L18 20.200',
  canvas: 'M4 5h16v14H4zM4 14l4.500-4 4 3.500 2.500-2L20 15',
  trade: 'M3.500 16.500l5-5 4 3.500 7.500-8M15 7h5v5',
  up: 'M7 14l5-5 5 5',
  left: 'M15 5l-7 7 7 7',
  minus: 'M5 12h14',
  cross: 'M12 3v7M12 14v7M3 12h7M14 12h7',
  lines: ['M7 17L17 7', 5.6, 18.4, 18.4, 5.6],
  fib: 'M4 5h16M4 10h16M4 14h16M4 19h16',
  patterns: ['M5 17.5L9 7.5M10.7 7.7l3.2 6.8M15.7 14.5L19 6.5', 4.5, 19, 9.7, 6, 14.7, 16, 19.5, 5],
  forecast: 'M4 5h16v7H4zM4 12v7h16v-7M12 9.5V7M10.6 8.2L12 6.8l1.4 1.4M9 15.5h6',
  brush: 'M20 4c-5 2-9.5 6-11 9.5l2.5 2.5C15 14.5 19 9.5 20 4zM8.5 14.5c-3 0-3 3.5-5 4.5 3 1.5 7 .5 7-2.5',
  text: 'M5 7V4.5h14V7M12 4.5v15M9.5 19.5h5',
  smile: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM8.3 14a4.3 4.3 0 0 0 7.4 0M9 9.5v1M15 9.5v1',
  ruler: 'M3.5 15.5l12-12 5 5-12 12zM7 12l2 2M10 9l2.5 2.5M13 6l2 2',
  zoom: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20.5 20.5M10.5 7.8v5.4M7.8 10.5h5.4',
  magnet: 'M5 4h4.5v8a2.5 2.5 0 0 0 5 0V4H19v8a7 7 0 0 1-14 0zM5 8h4.5M14.5 8H19',
  keep: 'M4 16l1-4L13.5 3.5l3 3L8 15zM13.5 15.5h7v5h-7zM15 15.5V14a2 2 0 0 1 4 0v1.5',
  lock: 'M5.5 11h13v9.5h-13zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5',
  unlock: 'M5.5 11h13v9.5h-13zM8.5 11V8a3.5 3.5 0 0 1 6.7-1.4M12 14.5v2.5',
  eye: 'M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  hide: 'M4 4l16 16M9.5 6.4A9 9 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.5M6 8.3A16.5 16.5 0 0 0 2.5 12S6 18 12 18a9.5 9.5 0 0 0 4-.9M10 10.2a2.5 2.5 0 0 0 3.7 3.5',
};

const SVG = 'http://www.w3.org/2000/svg';
export function icon(name, all = ICONS) {
  const [path, ...at] = [all[name]].flat(),
    s = document.createElementNS(SVG, 'svg'),
    add = (tag, o) => {
      const e = document.createElementNS(SVG, tag);
      for (const k in o) e.setAttribute(k, o[k]);
      s.append(e);
    };
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icon');
  s.setAttribute('aria-hidden', 'true');
  if (path) add('path', { d: path });
  for (let i = 0; i < at.length; i += 2) add('circle', { cx: at[i], cy: at[i + 1], r: 1.9 });
  return s;
}

/* A button with an icon and a word. Where there is little room only the icon shows. */
export const iconButton = (name, label, f, props) => {
  const b = button('', f, { title: label, ariaLabel: label, ...props });
  b.append(icon(name), make('span', { textContent: label }));
  return b;
};
