import { sha256Hex } from './hash';
import { addDays, validDay } from './todo-time';

type Profile = {
  birthday: string;
  weddingAnniversary: string;
  customFields: { id: string; label: string; value: string }[];
};

export function sameProfileEvent(
  event: { eventDate: string; evidence: string; title: string },
  candidate: { eventDate: string; evidence: string; usedProfile: boolean },
  profile?: Profile,
): boolean {
  if (!candidate.usedProfile || event.eventDate !== candidate.eventDate) return false;
  if (event.evidence === candidate.evidence) return true;
  return Boolean(
    profile?.customFields.some(
      (f) =>
        event.title.startsWith(`${f.label}:`) &&
        event.evidence === f.value &&
        (candidate.evidence === f.label || candidate.evidence === `${f.label}: ${f.value}`),
    ),
  );
}

/** Explicit annual profile dates are calendar facts, not a generative task. */
export function profileEvents(profile: Profile | undefined, today: string) {
  if (!profile) return [];
  const fields = [
    { id: 'birthday', label: 'Dein Geburtstag', value: profile.birthday },
    { id: 'wedding', label: 'Dein Hochzeitstag', value: profile.weddingAnniversary },
    ...profile.customFields.filter((f) => /geburtstag|hochzeitstag|jahrestag/i.test(f.label)),
  ];
  return fields.flatMap((field) => {
    const parts = field.value.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (!parts) return [];
    const monthDay = `${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
    if (!validDay(`${parts[3]}-${monthDay}`)) return [];
    let year = Math.max(Number(today.slice(0, 4)), Number(parts[3]));
    let eventDate = `${year}-${monthDay}`;
    if (eventDate < today) eventDate = `${++year}-${monthDay}`;
    if (!validDay(eventDate) || eventDate > addDays(today, 7)) return [];
    const when =
      eventDate === today
        ? 'heute'
        : eventDate === addDays(today, 1)
          ? 'morgen'
          : `am ${parts[1].padStart(2, '0')}.${parts[2].padStart(2, '0')}.`;
    return [
      {
        id: sha256Hex(`profile:${field.id}:${eventDate}`).slice(0, 20),
        title: `${field.label}: ${when}`,
        message: `${field.label} ist ${when}. Möchtest du etwas vorbereiten oder gratulieren?`,
        eventDate,
        evidence: field.value,
        sourceIds: [] as string[],
        todoIds: [] as string[],
        usedProfile: true,
      },
    ];
  });
}
