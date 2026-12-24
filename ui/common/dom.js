/* Making and finding parts of the page. */

export const $ = id => document.getElementById(id);

export const make = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

export const button = (label, onclick, props = {}) =>
  make('button', { type: 'button', textContent: label, onclick, ...props });
