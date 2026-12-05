import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { MAX_BACKUP_BYTES } from '@/context/backup';

export async function selectBackupFile(): Promise<{ name: string; text: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  const file = new File(asset.uri);
  try {
    if ((asset.size ?? file.size) > MAX_BACKUP_BYTES) throw new Error('Die Backupdatei darf höchstens 25 MB groß sein.');
    return { name: asset.name, text: await file.text() };
  } finally {
    // The picker copied this file into our cache, never delete the user's original.
    if (file.uri.startsWith(Paths.cache.uri) && file.exists) file.delete();
  }
}
export async function saveBackupFile(text: string, name: string): Promise<string> {
  if (!await Sharing.isAvailableAsync()) throw new Error('Das Teilen von Dateien ist auf diesem Gerät nicht verfügbar.');
  const file = new File(Paths.cache, name);
  try {
    file.create({ overwrite: true });
    file.write(text);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Memoria-Backup sichern' });
    return 'Datei zum Sichern oder Teilen bereitgestellt. Bitte prüfe, ob du sie am gewünschten Ort gespeichert hast.';
  } finally {
    if (file.exists) file.delete();
  }
}
