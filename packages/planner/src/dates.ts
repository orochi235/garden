export type Unit = 'days' | 'weeks' | 'months';

export interface Offset {
  amount: number; // signed: positive = after, negative = before
  unit: Unit;
}

/** Add a signed offset to an ISO date. Months clamp to the last day of the target month. */
export function addOffset(isoDate: string, offset: Offset): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (offset.unit === 'days') {
    return formatISO(new Date(Date.UTC(y, m - 1, d + offset.amount)));
  }
  if (offset.unit === 'weeks') {
    return formatISO(new Date(Date.UTC(y, m - 1, d + offset.amount * 7)));
  }
  const totalMonths = y * 12 + (m - 1) + offset.amount;
  const newY = Math.floor(totalMonths / 12);
  const newM = totalMonths - newY * 12; // 0..11
  const lastDay = new Date(Date.UTC(newY, newM + 1, 0)).getUTCDate();
  const newD = Math.min(d, lastDay);
  return `${pad4(newY)}-${pad2(newM + 1)}-${pad2(newD)}`;
}

/** Whether `text` is a real calendar date written YYYY-MM-DD. */
export function isDate(text: string): boolean {
  // An impossible date rolls over to another one, so it doesn't come back unchanged.
  return (
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(text) && addOffset(text, { amount: 0, unit: 'days' }) === text
  );
}

/** Whether `text` is a real day of the year written MM-DD, 02-29 included. */
export function isMonthDay(text: string): boolean {
  return isDate(`2028-${text}`); // a leap year
}

/** '2 weeks after last frost', '18 days before transplant', 'on first frost'. */
export function relative(days: number, event: string): string {
  if (days === 0) return `on ${event}`;
  const size = Math.abs(days);
  const [count, unit] = size % 7 === 0 ? [size / 7, 'week'] : [size, 'day'];
  return `${count} ${unit}${count === 1 ? '' : 's'} ${days < 0 ? 'before' : 'after'} ${event}`;
}

function formatISO(dt: Date): string {
  return `${pad4(dt.getUTCFullYear())}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}
function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}
function pad4(n: number): string {
  return n.toString().padStart(4, '0');
}
