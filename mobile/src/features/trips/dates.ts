// Trip dates are calendar days ("2026-03-12"), not moments: they are worked out in UTC so a phone's
// time zone or daylight saving can never move a day.

import { formatCount } from '../../components/formatCount';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 86_400_000;

interface Parts {
  year: number;
  month: number; // 0-11
  day: number;
}

function parse(iso: string): Parts {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month: month - 1, day };
}

const toUtc = ({ year, month, day }: Parts) => Date.UTC(year, month, day);

/** The calendar day of a Date as the user sees it on their phone. */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The local midnight of a calendar day, for the system date picker's starting value. */
export function fromIsoDate(iso: string): Date {
  const { year, month, day } = parse(iso);
  return new Date(year, month, day);
}

/** "Days" count the first and last day, so a 4-day trip from the 12th ends on the 15th. */
export function endDate(startIso: string, days: number): string {
  const end = new Date(toUtc(parse(startIso)) + (days - 1) * DAY_MS);
  return `${end.getUTCFullYear()}-${String(end.getUTCMonth() + 1).padStart(2, '0')}-${String(end.getUTCDate()).padStart(2, '0')}`;
}

/** The date of day N of a trip ("2026-03-13" for day 2 of a trip starting on the 12th). */
export function dayDate(startIso: string, dayNumber: number): string {
  return endDate(startIso, dayNumber);
}

/** DESIGN.md Layout: "12–15 Mar"; the year only when it isn't the current one; both years across a year end. */
export function formatTripDates(startIso: string, days: number, today: Date = new Date()): string {
  const start = parse(startIso);
  const end = parse(endDate(startIso, days));
  const startText = `${start.day} ${MONTHS[start.month]}`;
  if (start.year !== end.year) {
    return `${startText} ${start.year} – ${end.day} ${MONTHS[end.month]} ${end.year}`;
  }
  const year = start.year === today.getFullYear() ? '' : ` ${start.year}`;
  if (days === 1) {
    return `${startText}${year}`;
  }
  if (start.month === end.month) {
    return `${start.day}–${end.day} ${MONTHS[start.month]}${year}`;
  }
  return `${startText} – ${end.day} ${MONTHS[end.month]}${year}`;
}

/** "Fri 13 Mar" */
export function formatWeekdayDate(iso: string): string {
  const parts = parse(iso);
  const weekday = WEEKDAYS[new Date(toUtc(parts)).getUTCDay()];
  return `${weekday} ${parts.day} ${MONTHS[parts.month]}`;
}

/** My Trips' countdown tag (DESIGN.md): "In 104 days", "Tomorrow", "Today", "On now", "Ended" or "No dates yet". */
export function countdown(startIso: string | null, days: number, todayIso: string): string {
  if (!startIso) {
    return 'No dates yet';
  }
  const until = Math.round((toUtc(parse(startIso)) - toUtc(parse(todayIso))) / DAY_MS);
  if (until > 1) {
    return `In ${formatCount(until)} days`;
  }
  if (until === 1) {
    return 'Tomorrow';
  }
  if (until === 0) {
    return 'Today';
  }
  return endDate(startIso, days) >= todayIso ? 'On now' : 'Ended';
}
