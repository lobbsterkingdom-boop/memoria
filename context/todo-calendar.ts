import { localDate, validISODate, type TodoTask } from './todos';

function monthStart(month: string): Date {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !validISODate(`${month}-01`)) {
    throw new Error('Ungültiger Kalendermonat.');
  }
  // Local noon avoids UTC-date shifts and daylight-saving transitions at midnight.
  return new Date(`${month}-01T12:00:00`);
}

/** Six complete weeks, Monday first, using local calendar days (not 24h intervals). */
export function calendarDays(month: string): string[] {
  const start = monthStart(month);
  const leading = (start.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start);
    date.setDate(1 - leading + i);
    return localDate(date);
  });
}

export function shiftMonth(month: string, offset: number): string {
  const date = monthStart(month);
  if (!Number.isInteger(offset)) throw new Error('Ungültiger Monatsschritt.');
  date.setMonth(date.getMonth() + offset);
  return localDate(date).slice(0, 7);
}

/** Deadlines determine placement; completing a task never moves it to another day. */
export function tasksOnDay(tasks: TodoTask[], day: string): TodoTask[] {
  return tasks.filter(task => task.dueDate === day).sort((a, b) =>
    Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt)) ||
    (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
    a.title.localeCompare(b.title, 'de-DE'));
}
