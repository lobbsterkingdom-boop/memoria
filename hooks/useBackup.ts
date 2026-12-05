import { useRef, useState } from 'react';
import { useIsMutating } from '@tanstack/react-query';
import { useMemoria } from '@/context/MemoriaContext';
import { useTodos } from '@/context/TodoContext';
import { parseBackup, type Backup } from '@/context/backup';
import { exportBackup, restoreBackup } from '@/context/local-storage';
import { saveBackupFile, selectBackupFile } from './backup-file';

export function useBackup(onRestored: () => void) {
  const memoria = useMemoria();
  const todos = useTodos();
  const mutations = useIsMutating();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ fileName: string; backup: Backup } | null>(null);
  const preview = selected ? {
    fileName: selected.fileName, exportedAt: selected.backup.exportedAt,
    notes: selected.backup.data.notes.length,
    entries: selected.backup.data.notes.reduce((count, note) => count + note.entries.length, 0),
    todos: selected.backup.data.todos.length, chat: selected.backup.data.chat.length,
    hasProfile: Object.entries(selected.backup.data.profile).some(([, value]) => value.length > 0),
  } : null;
  const run = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(null); setStatus(null);
    try {
      if (!memoria.ready || !todos.ready || memoria.storageError || todos.error) {
        throw new Error('Bitte behebe zuerst den Speicherfehler und warte, bis alle Daten geladen sind.');
      }
      if (mutations) throw new Error('Memoria verarbeitet gerade eine Anfrage. Bitte warte, bis sie abgeschlossen ist.');
      await fn();
    } catch (e) { setError(e instanceof Error ? e.message : 'Die Datei konnte nicht verarbeitet werden. Bitte erneut versuchen.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return {
    busy, error, status, preview,
    exportData: () => run(async () => {
      const backup = await exportBackup();
      const name = `Memoria-Backup-${backup.exportedAt.replace(/[:.]/g, '-')}.json`;
      setStatus(await saveBackupFile(JSON.stringify(backup), name));
    }),
    selectImport: () => run(async () => {
      setSelected(null);
      const file = await selectBackupFile();
      if (file) setSelected({ fileName: file.name, backup: parseBackup(file.text) });
    }),
    cancelImport: () => { if (!lock.current) { setSelected(null); setError(null); } },
    confirmImport: () => run(async () => {
      if (!selected) return;
      // Revalidate the entire payload before any storage mutation.
      await restoreBackup(parseBackup(JSON.stringify(selected.backup)));
      setSelected(null);
      onRestored();
    }),
  };
}
