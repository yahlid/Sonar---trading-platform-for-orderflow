/* What is known about the markets. */

export const MARKETS = {
  NQ: 'E-mini Nasdaq-100',
  MNQ: 'Micro E-mini Nasdaq-100',
  ES: 'E-mini S&P 500',
  MES: 'Micro E-mini S&P 500',
  CL: 'Crude Oil',
  GC: 'Gold',
};

export const TICK_VALUE = { NQ: 5, MNQ: 0.5, ES: 12.5, MES: 1.25, CL: 10, GC: 10, MCL: 1, MGC: 1 }; // dollars per tick and contract

/* The small contract of the same market, worth a tenth. */
export const MICRO = { NQ: 'MNQ', ES: 'MES', CL: 'MCL', GC: 'MGC' };
