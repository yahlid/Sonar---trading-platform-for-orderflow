/* Everything the server sent about the open market. */

/* D is the market data every chart shares. S and O are the state and settings of whichever chart is being worked on. */
export const market = {
  tick: 0.25,
  root: '',
  contract: '',
  day: [570, 960],
  trades: [],
  minutes: [],
  ms: 0,
  bids: [],
  asks: [],
  news: [],
  newsNote: '',
  last: null,
};

Object.assign(market, { book: [], depth: new Map(), low: Infinity, high: -Infinity, bid: null, ask: null });

Object.assign(market, { events: [], ices: new Map(), log: [] }); // log: exactly as received, for replay
