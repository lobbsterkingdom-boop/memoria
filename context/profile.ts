import type { UserProfile } from '@/lib/api';

export type { UserProfile };
export const PROFILE_KEYS = ['name', 'birthday', 'weddingAnniversary', 'partnerName', 'motherName', 'fatherName'] as const;

export function emptyProfile(): UserProfile {
  return { name: '', birthday: '', weddingAnniversary: '', partnerName: '', motherName: '', fatherName: '', customFields: [] };
}

export function isProfileDate(value: string): boolean {
  if (!value) return true;
  if (!/^\d{2}\.\d{2}\.\d{4}$/.test(value)) return false;
  const [day, month, year] = value.split('.').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return year > 0 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Accept common unambiguous input; persist the existing German date format. */
export function normalizeProfileDate(value: string): string {
  const raw = value.trim().replace(/\s+/g, '');
  if (!raw) return '';
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return `${iso[3].padStart(2, '0')}.${iso[2].padStart(2, '0')}.${iso[1]}`;
  const separated = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (separated) return `${separated[1].padStart(2, '0')}.${separated[2].padStart(2, '0')}.${separated[3]}`;
  const missingSecondSeparator = raw.match(/^(\d{1,2})[./-](\d{1,2})(\d{4})$/);
  if (missingSecondSeparator) return `${missingSecondSeparator[1].padStart(2, '0')}.${missingSecondSeparator[2].padStart(2, '0')}.${missingSecondSeparator[3]}`;
  if (/^[\d./-]+$/.test(raw)) {
    const digits = raw.replace(/[./-]/g, '');
    if (/^\d{8}$/.test(digits)) return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
  }
  return raw;
}

/** Validate persisted data as well as edits before allowing a write. */
export function normalizeProfile(value: unknown): UserProfile {
  if (!value || typeof value !== 'object') throw new Error('Ungültiges Profilformat.');
  const p = value as Record<string, unknown>;
  const result = emptyProfile();
  for (const key of PROFILE_KEYS) {
    const dateField = key === 'birthday' || key === 'weddingAnniversary';
    if (typeof p[key] !== 'string' || p[key].length > (dateField ? 32 : 200)) {
      throw new Error('Bitte prüfe deine Profilangaben.');
    }
    result[key] = dateField ? normalizeProfileDate(p[key]) : p[key].trim();
  }
  if (!isProfileDate(result.birthday)) {
    throw new Error('Bitte prüfe deinen Geburtstag: Gib ein gültiges Datum ein, z. B. 14.03.1988.');
  }
  if (!isProfileDate(result.weddingAnniversary)) {
    throw new Error('Bitte prüfe deinen Hochzeitstag: Gib ein gültiges Datum ein, z. B. 22.06.2015.');
  }
  if (!Array.isArray(p.customFields) || p.customFields.length > 30) {
    throw new Error('Es sind bis zu 30 eigene Felder möglich.');
  }
  const ids = new Set<string>();
  for (const field of p.customFields) {
    if (!field || typeof field.id !== 'string' || !field.id.trim() || field.id.length > 100 ||
        typeof field.label !== 'string' || typeof field.value !== 'string') {
      throw new Error('Ein eigenes Feld ist ungültig.');
    }
    if (ids.has(field.id)) throw new Error('Eigene Felder benötigen eindeutige Kennungen.');
    ids.add(field.id);
    const label = field.label.trim();
    const text = field.value.trim();
    if (!label && !text) continue;
    if (!label || !text) throw new Error('Bitte ergänze bei eigenen Feldern sowohl Bezeichnung als auch Inhalt.');
    if (label.length > 80 || text.length > 2000) throw new Error('Ein eigenes Feld ist zu lang.');
    result.customFields.push({ id: field.id, label, value: text });
  }
  return result;
}
