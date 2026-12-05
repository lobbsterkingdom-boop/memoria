import type { ClientTime, PersonalRecommendation, TodoProposal, TodoTask } from '@/lib/api';
import { isProfileDate, normalizeProfileDate } from './profile';
export type { ClientTime, PersonalRecommendation, TodoProposal, TodoTask };

export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function getTimeContext(date = new Date()): ClientTime {
  return { now: date.toISOString(), localDate: localDate(date), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
}
export function validISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return isProfileDate(normalizeProfileDate(value));
}
export function normalizeTodo(proposal: TodoProposal): TodoProposal {
  const { title, listName, dueDate, dueTime, deadlineText } = proposal;
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 300 ||
      typeof listName !== 'string' || !listName.trim() || listName.trim().length > 80) {
    throw new Error('Bitte ergänze Aufgabe und Themenliste (maximal 300 bzw. 80 Zeichen).');
  }
  let day: string | null = null;
  if (dueDate) {
    const german = normalizeProfileDate(dueDate);
    if (!isProfileDate(german)) throw new Error('Bitte prüfe das Enddatum, z. B. 14.06.2027.');
    const [d, m, y] = german.split('.');
    day = `${y}-${m}-${d}`;
  }
  const time = dueTime?.trim() || null;
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Bitte gib die Uhrzeit als HH:MM an.');
  return { title: title.trim(), listName: listName.trim(), dueDate: day, dueTime: time, deadlineText: String(deadlineText ?? '').slice(0, 300) };
}
export function todayTasks(tasks: TodoTask[], today = localDate()): TodoTask[] {
  return tasks.filter(t => t.completedAt
    ? localDate(new Date(t.completedAt)) === today
    : !t.dueDate || t.dueDate <= today
  ).sort((a, b) => Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt)) ||
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || (a.dueTime ?? '').localeCompare(b.dueTime ?? ''));
}
export function readTasks(raw: string | null): TodoTask[] {
  if (!raw) return [];
  const values: unknown = JSON.parse(raw);
  if (!Array.isArray(values)) throw new Error('Die gespeicherten To-dos haben ein ungültiges Format.');
  const ids = new Set<string>();
  return values.map(t => {
    if (!t || typeof t.id !== 'string' || ids.has(t.id) || !Number.isFinite(Date.parse(t.createdAt)) ||
        (t.completedAt !== null && !Number.isFinite(Date.parse(t.completedAt)))) throw new Error('Ein gespeichertes To-do konnte nicht gelesen werden.');
    ids.add(t.id);
    return { ...normalizeTodo(t), id: t.id, createdAt: t.createdAt, completedAt: t.completedAt };
  });
}
export function fingerprint(value: unknown): string {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}
/** Rolling two-week morning schedule, kept below iOS pending-notification limits. */
export function morningPlan(tasks: TodoTask[], recommendations: PersonalRecommendation[], now = new Date()) {
  const result: { id: string; date: Date; body: string }[] = [];
  for (let offset = 0; offset < 14; offset++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 8);
    if (date <= now) continue;
    const day = localDate(date);
    const count = tasks.filter(t => !t.completedAt && (!t.dueDate || t.dueDate <= day)).length;
    const tomorrow = localDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
    const tips = recommendations.filter(r => r.eventDate >= day && r.eventDate <= tomorrow).length;
    if (count || tips) result.push({
      id: `memoria-todos-${day}`, date,
      body: `${count} offene ${count === 1 ? 'Aufgabe' : 'Aufgaben'}${tips ? ` und ${tips} persönliche Hinweise` : ''}. Deine Tagesübersicht wartet in Memoria.`,
    });
  }
  return result;
}
