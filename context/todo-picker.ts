import { isProfileDate, normalizeProfileDate } from './profile';

export function pickerDate(value: string): string | null {
  const normalized = normalizeProfileDate(value);
  if (!normalized || !isProfileDate(normalized)) return null;
  const [day, month, year] = normalized.split('.');
  return `${year}-${month}-${day}`;
}

export function formatPickerTime(hour: number, minute: number): string {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 ||
      !Number.isInteger(minute) || minute < 0 || minute > 59) {
    throw new Error('Ungültige Uhrzeit.');
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Clockwise from twelve; coordinates relative to the measured clock face. */
export function clockValueAt(x: number, y: number, size: number, mode: 'hour' | 'minute'): number {
  if (!Number.isFinite(size) || size <= 0 || !Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Ungültige Uhrposition.');
  }
  const dx = x - size / 2, dy = y - size / 2;
  const angle = (Math.atan2(dx, -dy) + 2 * Math.PI) % (2 * Math.PI);
  if (mode === 'minute') return Math.round(angle * 60 / (2 * Math.PI)) % 60;
  const hour = Math.round(angle * 12 / (2 * Math.PI)) % 12;
  const inner = Math.hypot(dx, dy) < size * 0.31;
  return inner ? (hour === 0 ? 0 : hour + 12) : (hour === 0 ? 12 : hour);
}

/** Page coordinates share the frame returned by View.measure, including scroll offset. */
export function draggedClockValue(
  pageX: number, pageY: number, frame: { x: number; y: number; size: number }, mode: 'hour' | 'minute',
): number | null {
  const x = pageX - frame.x, y = pageY - frame.y;
  const value = clockValueAt(x, y, frame.size, mode);
  // The pivot has no meaningful angle. Keep the previous value while crossing it.
  return Math.hypot(x - frame.size / 2, y - frame.size / 2) < frame.size * 0.08 ? null : value;
}
