import { ETH_MONTHS } from './constants';

/** Gregorian y/m/d -> Julian Day Number (integer arithmetic, no time-zone surprises). */
function jdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

export interface EthDate { day: number; month: number; monthName: string; year: number }

/** Gregorian calendar date -> Ethiopian calendar date. */
export function toEthiopian(y: number, m: number, d: number): EthDate {
  const j = jdn(y, m, d);
  const r = (j - 1723856) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year = 4 * Math.floor((j - 1723856) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  return { day: (n % 30) + 1, month, monthName: ETH_MONTHS[month - 1], year };
}

/** "2026-12-13" (or a Date / ISO timestamp) -> "4 Tahsas 2019". Returns '' for empty input. */
export function ethDate(input: unknown): string {
  if (input === null || input === undefined || input === '') return '';
  const s = String(input);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  let y: number, mo: number, d: number;
  if (m && s.length <= 10) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else {
    const dt = input instanceof Date ? input : new Date(s);
    if (Number.isNaN(dt.getTime())) return s;
    y = dt.getFullYear(); mo = dt.getMonth() + 1; d = dt.getDate(); // the viewer's local day
  }
  const e = toEthiopian(y, mo, d);
  return `${e.day} ${e.monthName} ${e.year}`;
}

/** Date and time of a timestamp: "4 Tahsas 2019, 3:41 PM". */
export function ethDateTime(input: unknown): string {
  const dt = new Date(String(input));
  if (Number.isNaN(dt.getTime())) return String(input ?? '');
  return `${ethDate(dt)}, ${dt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}
