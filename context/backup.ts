import { z } from 'zod';
import type { ChatMessage, Note } from './MemoriaContext';
import { emptyProfile, normalizeProfile, PROFILE_KEYS, type UserProfile } from './profile';
import { readTasks, type TodoTask } from './todos';

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
const id = z.string().min(1).max(200);
const date = z.string().max(40).refine(value => Number.isFinite(Date.parse(value)));
const entry = z.object({ id, text: z.string().max(1000000), summary: z.string().max(1000000), createdAt: date });
const note = z.object({
  id, title: z.string().min(1).max(1000), category: z.string().max(200),
  entries: z.array(entry).max(50000), createdAt: date, updatedAt: date,
});
const chat = z.object({
  id, role: z.enum(['user', 'assistant']), content: z.string().max(1000000), createdAt: date,
  sourceIds: z.array(id).max(10000).optional(), todoIds: z.array(id).max(10000).optional(),
  usedProfile: z.boolean().optional(),
});
const todo = z.object({
  id, title: z.string().min(1).max(300), listName: z.string().min(1).max(80),
  dueDate: z.string().nullable(), dueTime: z.string().nullable(),
  deadlineText: z.string().max(300), createdAt: date, completedAt: date.nullable(),
});
const envelope = z.object({
  format: z.literal('memoria-backup'), version: z.literal(1), exportedAt: date,
  data: z.object({
    notes: z.array(note).max(50000), chat: z.array(chat).max(50000),
    profile: z.unknown(), todos: z.array(todo).max(50000),
    draft: z.string().max(1000000).nullable(),
  }).strict(),
}).strict();

export type BackupData = { notes: Note[]; chat: ChatMessage[]; profile: UserProfile; todos: TodoTask[]; draft: string | null };
export type Backup = { format: 'memoria-backup'; version: 1; exportedAt: string; data: BackupData };

function byteLength(text: string) {
  // Hermes versions do not all provide TextEncoder.
  let size = 0;
  for (const char of text) {
    const point = char.codePointAt(0)!;
    size += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (size > MAX_BACKUP_BYTES) break;
  }
  return size;
}
function unique(values: { id: string }[]) {
  if (new Set(values.map(value => value.id)).size !== values.length) throw new Error('Die Datei enthält doppelte Kennungen.');
}
export function parseBackup(text: string): Backup {
  try {
    if (text.length > MAX_BACKUP_BYTES || byteLength(text) > MAX_BACKUP_BYTES) throw new Error('size');
    const value = envelope.parse(JSON.parse(text.replace(/^\uFEFF/, '')));
    const profile = normalizeProfile(value.data.profile);
    const todos = readTasks(JSON.stringify(value.data.todos));
    unique(value.data.notes); unique(value.data.chat);
    for (const n of value.data.notes) unique(n.entries);
    return { ...value, data: { ...value.data, profile, todos } };
  } catch {
    throw new Error('Diese Datei ist kein gültiges Memoria-Backup der Version 1 (maximal 25 MB). Es wurde nichts verändert.');
  }
}
export function makeBackup(data: BackupData): Backup {
  // Validate exports too: never silently export incomplete or unreadable data.
  return parseBackup(JSON.stringify({ format: 'memoria-backup', version: 1, exportedAt: new Date().toISOString(), data }));
}
export const emptyData = (): BackupData => ({ notes: [], chat: [], profile: emptyProfile(), todos: [], draft: null });
const content = <T extends { id: string }>(value: T) => JSON.stringify({ ...value, id: '' });
function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
/** Preserve both versions on collision; repeated imports stay idempotent. */
function mergeRecords<T extends { id: string }>(local: T[], incoming: T[]) {
  const items = [...local], mapping = new Map<string, string>();
  const byId = new Map(local.map(item => [item.id, item]));
  for (const item of incoming) {
    let key = item.id;
    const existing = byId.get(key);
    if (existing && content(existing) !== content(item)) {
      const base = `${item.id.slice(0, 150)}~import-${hash(content(item))}`;
      key = base;
      let suffix = 1;
      while (byId.has(key) && content(byId.get(key)!) !== content(item)) key = `${base}-${suffix++}`;
    }
    mapping.set(item.id, key);
    if (!byId.has(key)) {
      const added = { ...item, id: key };
      items.push(added); byId.set(key, added);
    }
  }
  return { items, mapping };
}

export function mergeBackup(local: BackupData, incoming: BackupData): BackupData {
  const notes = mergeRecords(local.notes, incoming.notes);
  const todos = mergeRecords(local.todos, incoming.todos);
  const remapped = incoming.chat.map(message => ({
    ...message,
    ...(message.sourceIds ? { sourceIds: message.sourceIds.map(value => notes.mapping.get(value) ?? value) } : {}),
    ...(message.todoIds ? { todoIds: message.todoIds.map(value => todos.mapping.get(value) ?? value) } : {}),
  }));
  const messages = mergeRecords(local.chat, remapped).items;
  const profile = normalizeProfile(local.profile);
  const addField = (label: string, value: string) => {
    const cleanLabel = label.slice(0, 80);
    if (profile.customFields.some(field => field.label === cleanLabel && field.value === value)) return;
    if (profile.customFields.length >= 30) throw new Error('Das zusammengeführte Profil hätte mehr als 30 freie Felder. Bitte sichere deine Daten und reduziere zuerst die Profilfelder. Nichts wurde importiert.');
    let key = `import-${hash(`${cleanLabel}:${value}`)}`;
    while (profile.customFields.some(field => field.id === key)) key += 'x';
    profile.customFields.push({ id: key, label: cleanLabel, value });
  };
  const labels: Record<typeof PROFILE_KEYS[number], string> = {
    name: 'Name', birthday: 'Geburtstag', weddingAnniversary: 'Hochzeitstag',
    partnerName: 'Partner/in', motherName: 'Mutter', fatherName: 'Vater',
  };
  for (const key of PROFILE_KEYS) {
    if (!profile[key]) profile[key] = incoming.profile[key];
    else if (incoming.profile[key] && profile[key] !== incoming.profile[key]) addField(`Import: ${labels[key]}`, incoming.profile[key]);
  }
  for (const field of incoming.profile.customFields) {
    const same = profile.customFields.find(value => value.id === field.id);
    if (!same && !profile.customFields.some(value => value.label === field.label && value.value === field.value)) {
      if (profile.customFields.length >= 30) throw new Error('Es sind maximal 30 Profilfelder möglich. Nichts wurde importiert.');
      profile.customFields.push({ ...field });
    } else if (same && (same.label !== field.label || same.value !== field.value)) addField(`Import: ${field.label}`, field.value);
  }
  // Preserve both text drafts without overwriting the current one.
  const draft = !local.draft ? incoming.draft : !incoming.draft || local.draft.includes(incoming.draft)
    ? local.draft : `${local.draft}\n\n--- Importierter Entwurf ---\n${incoming.draft}`;
  return makeBackup({ notes: notes.items, todos: todos.items, chat: messages, profile, draft }).data;
}
