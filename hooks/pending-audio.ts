import { Platform } from 'react-native';
import type { RecordedAudio } from './useRecorder';

const STORE = 'recordings';
const KEY = 'pending';

async function openStore(): Promise<IDBDatabase | null> {
  if (Platform.OS !== 'web' || typeof indexedDB === 'undefined') return null;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('memoria-pending-audio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Die Aufnahme konnte nicht für ein Neuladen gesichert werden. Bitte die Vorschau geöffnet lassen.'));
  });
}

// Serialize writes and deletion so an older pending write cannot resurrect audio
// after a successful transcription.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.catch(() => undefined).then(work);
  queue = result;
  return result;
}

export function savePendingAudio(audio: RecordedAudio | null): Promise<void> {
  return enqueue(async () => {
    const db = await openStore();
    if (!db) return;
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        if (audio) store.put(audio, KEY);
        else store.delete(KEY);
        tx.oncomplete = () => resolve();
        tx.onabort = tx.onerror = () => reject(new Error('Die Aufnahme konnte nicht für ein Neuladen gesichert werden. Bitte die Vorschau geöffnet lassen.'));
      });
    } finally {
      db.close();
    }
  });
}

export function loadPendingAudio(): Promise<RecordedAudio | null> {
  return enqueue(async () => {
    const db = await openStore();
    if (!db) return null;
    try {
      return await new Promise<RecordedAudio | null>((resolve, reject) => {
        const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
        request.onsuccess = () => {
          const audio = request.result as RecordedAudio | undefined;
          resolve(audio && typeof audio.base64 === 'string' && typeof audio.mimeType === 'string' ? audio : null);
        };
        request.onerror = () => reject(new Error('Die zwischengespeicherte Aufnahme konnte nicht geladen werden.'));
      });
    } finally {
      db.close();
    }
  });
}
