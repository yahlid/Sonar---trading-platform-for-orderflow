/* What the browser keeps for this app. */

export const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem('tidemark.' + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('tidemark.' + k, JSON.stringify(v));
    } catch {
      /* storage off: settings last until reload */
    }
  },
};
