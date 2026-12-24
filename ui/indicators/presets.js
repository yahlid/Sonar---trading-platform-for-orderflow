/* Indicators that come with the app. */

export const PRESETS = {
  EMA: `const length = input('Length', 21);\nplot('EMA', ema(close, length), {color: '#e6cf73'});`,
  SMA: `const length = input('Length', 50);\nplot('SMA', sma(close, length), {color: '#8fb4e0'});`,
  'Bollinger bands': `const length = input('Length', 20);\nconst width = input('Deviations', 2);\nconst mid = sma(close, length), dev = stdev(close, length);\nplot('Middle', mid, {color: '#929990'});\nplot('Upper', map(mid, (m, i) => m + width * dev[i]), {color: '#8fb4e0'});\nplot('Lower', map(mid, (m, i) => m - width * dev[i]), {color: '#8fb4e0'});`,
  'High / low channel': `const length = input('Length', 20);\nplot('High', highest(high, length), {color: '#62bfa6', style: 'step'});\nplot('Low', lowest(low, length), {color: '#e58d5c', style: 'step'});`,
  RSI: `pane('below');\nconst length = input('Length', 14);\nconst up = map(close, (c, i) => i ? Math.max(0, c - close[i - 1]) : NaN);\nconst down = map(close, (c, i) => i ? Math.max(0, close[i - 1] - c) : NaN);\nconst a = rma(up, length), b = rma(down, length);\nplot('RSI', map(a, (u, i) => u + b[i] ? 100 * u / (u + b[i]) : 50), {color: '#b9a3e3'});\nlevel(70); level(30);`,
  MACD: `pane('below');\nconst fast = ema(close, input('Fast', 12)), slow = ema(close, input('Slow', 26));\nconst macd = map(fast, (f, i) => f - slow[i]);\nconst signal = ema(macd, input('Signal', 9));\nplot('Difference', map(macd, (m, i) => m - signal[i]), {style: 'bars'});\nplot('MACD', macd, {color: '#e6cf73'});\nplot('Signal', signal, {color: '#8fb4e0'});`,
  ATR: `pane('below');\nconst length = input('Length', 14);\nconst range = map(close, (c, i) => i ? Math.max(high[i], close[i - 1]) - Math.min(low[i], close[i - 1]) : high[i] - low[i]);\nplot('ATR', rma(range, length), {color: '#e6cf73'});`,
  'Delta spikes': `// Marks bars whose delta is unusually large for recent trading.\nconst length = input('Length', 50);\nconst size = input('Times normal', 3);\nconst normal = sma(map(delta, Math.abs), length);\nfor (let i = 1; i < count; i++) {\n  if (Math.abs(delta[i]) < size * normal[i - 1]) continue;\n  if (delta[i] > 0) mark(i, {at: 'below', color: '#62bfa6', text: 'D+'});\n  if (delta[i] < 0) mark(i, {at: 'above', color: '#e58d5c', text: 'D-'});\n}`,
  'Delta divergence': `// New high with sellers in control, or new low with buyers in control.\nconst length = input('Lookback', 20);\nconst top = highest(high, length), bottom = lowest(low, length);\nfor (let i = length; i < count; i++) {\n  if (high[i] >= top[i] && delta[i] < 0) mark(i, {at: 'above', color: '#e58d5c', text: 'Div'});\n  if (low[i] <= bottom[i] && delta[i] > 0) mark(i, {at: 'below', color: '#62bfa6', text: 'Div'});\n}`,
  'Trades per bar': `pane('below');\n// How fast the tape is moving. Needs individual trades, so older history is blank.\nplot('Trades', trades, {style: 'bars', up: '#8fb4e0'});\nplot('Average', sma(trades, input('Length', 20)), {color: '#e6cf73'});`,
};

export const BLANK = `// Every bar has: time, open, high, low, close, volume, delta, buy, sell, trades\nconst length = input('Length', 10);\nplot('My line', ema(close, length), {color: '#e6cf73'});`;

export const LIMIT = 6000;
