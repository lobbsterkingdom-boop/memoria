import { MAX_BACKUP_BYTES } from '@/context/backup';

export async function selectBackupFile(): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.style.display = 'none';
    document.body.appendChild(input);
    const cleanup = () => { input.remove(); };
    input.addEventListener('cancel', () => { cleanup(); resolve(null); }, { once: true });
    input.addEventListener('change', async () => {
      try {
        const file = input.files?.[0];
        if (!file) { resolve(null); return; }
        if (file.size > MAX_BACKUP_BYTES) throw new Error('Die Backupdatei darf höchstens 25 MB groß sein.');
        resolve({ name: file.name, text: await file.text() });
      } catch (error) { reject(error); } finally { cleanup(); }
    }, { once: true });
    input.click();
  });
}
export async function saveBackupFile(text: string, name: string): Promise<string> {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link);
  link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'Download gestartet. Bewahre die JSON-Datei für dein neues Smartphone sicher auf.';
}
