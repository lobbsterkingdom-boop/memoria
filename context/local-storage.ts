import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptyProfile } from './profile';
import { makeBackup, mergeBackup, type Backup } from './backup';

const KEYS = ['memoria.notes.v1', 'memoria.chat.v1', 'memoria.profile.v1', 'memoria.todos.v1', 'memoria.draft.v1'] as const;
const JOURNAL = 'memoria.restore-journal.v1';
let queue: Promise<unknown> = Promise.resolve();
let generation = 0;
function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const job = queue.catch(() => {}).then(fn);
  queue = job;
  return job;
}
async function recover() {
  const raw = await AsyncStorage.getItem(JOURNAL);
  if (!raw) return;
  const before: unknown = JSON.parse(raw);
  if (!Array.isArray(before) || before.length !== KEYS.length ||
      before.some((pair, i) => !Array.isArray(pair) || pair[0] !== KEYS[i] || !(pair[1] === null || typeof pair[1] === 'string'))) {
    throw new Error('Eine unterbrochene Wiederherstellung konnte nicht geprüft werden. Bitte keine App-Daten löschen.');
  }
  for (const [key, value] of before as [string, string | null][]) {
    if (value === null) await AsyncStorage.removeItem(key);
    else await AsyncStorage.setItem(key, value);
  }
  await AsyncStorage.removeItem(JOURNAL);
}
/** Every provider write shares the restore lock; old callbacks cannot overwrite restored data. */
export function createStorageSession() {
  const session = generation;
  const run = <T>(fn: () => Promise<T>) => enqueue(async () => {
    await recover();
    if (session !== generation) throw new Error('Die Daten wurden wiederhergestellt. Bitte öffne die Ansicht erneut.');
    return fn();
  });
  return {
    getItem: (key: string) => run(() => AsyncStorage.getItem(key)),
    setItem: (key: string, value: string) => run(() => AsyncStorage.setItem(key, value)),
    removeItem: (key: string) => run(() => AsyncStorage.removeItem(key)),
  };
}
async function snapshot() {
  const values = await AsyncStorage.multiGet([...KEYS]);
  const [notes, chat, profile, todos, draft] = values.map(([, value]) => value);
  const data = makeBackup({
    notes: notes ? JSON.parse(notes) : [], chat: chat ? JSON.parse(chat) : [],
    profile: profile ? JSON.parse(profile) : emptyProfile(),
    todos: todos ? JSON.parse(todos) : [], draft,
  });
  return { values, data };
}
export function exportBackup(): Promise<Backup> {
  return enqueue(async () => { await recover(); return (await snapshot()).data; });
}
export function restoreBackup(incoming: Backup): Promise<void> {
  return enqueue(async () => {
    await recover();
    const { values, data } = await snapshot();
    const merged = mergeBackup(data.data, incoming.data);
    const next = [JSON.stringify(merged.notes), JSON.stringify(merged.chat), JSON.stringify(merged.profile),
      JSON.stringify(merged.todos), merged.draft];
    // Journal first; startup reads roll back any interrupted multi-key write before exposing data.
    await AsyncStorage.setItem(JOURNAL, JSON.stringify(values));
    try {
      for (let i = 0; i < KEYS.length; i++) {
        const value = next[i];
        if (value === null) await AsyncStorage.removeItem(KEYS[i]);
        else await AsyncStorage.setItem(KEYS[i], value);
      }
      await AsyncStorage.removeItem(JOURNAL);
    } catch {
      try { await recover(); } catch {
        throw new Error('Wiederherstellung unterbrochen. Die Sicherheitskopie bleibt auf dem Gerät. Bitte die App neu öffnen; keine App-Daten löschen.');
      }
      throw new Error('Import fehlgeschlagen. Deine bisherigen Daten wurden wiederhergestellt.');
    }
    generation++;
  });
}
