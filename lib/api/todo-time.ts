export interface TimeContext { now: string; localDate: string; timeZone: string }
export function validDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function checkedTime(time?: TimeContext): TimeContext {
  if (!time) return { now: new Date().toISOString(), localDate: new Date().toISOString().slice(0, 10), timeZone: 'UTC' };
  if (!validDay(time.localDate) || !Number.isFinite(Date.parse(time.now))) throw new Error('Ungültige Zeitangabe.');
  const parts = new Intl.DateTimeFormat('en', { timeZone: time.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(time.now));
  const p = (name: string) => parts.find(v => v.type === name)?.value;
  if (`${p('year')}-${p('month')}-${p('day')}` !== time.localDate) throw new Error('Datum und Zeitzone passen nicht zusammen.');
  return time;
}
export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}
/** Resolve common German deadlines deterministically, on the user's calendar. */
export function relativeDeadline(text: string, today: string): string | null {
  const s = text.toLocaleLowerCase('de-DE');
  if (/(?:^|\W)übermorgen\b/.test(s)) return addDays(today, 2);
  if (/\bmorgen\b/.test(s)) return addDays(today, 1);
  if (/\bheute\b/.test(s)) return today;
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const names = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
  const target = names.findIndex(name => s.includes(name));
  if (s.includes('woche')) {
    const monday = addDays(today, -((weekday + 6) % 7));
    const next = /kommend|nächst/.test(s) ? 7 : 0;
    if (target >= 0) return addDays(monday, next + ((target + 6) % 7));
    if (/ende|bis|kommend|nächst/.test(s)) return addDays(monday, next + 6);
  }
  if (target >= 0) {
    let offset = (target - weekday + 7) % 7;
    if (!offset && /nächst/.test(s)) offset = 7;
    return addDays(today, offset);
  }
  return null;
}
