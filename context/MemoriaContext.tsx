import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createStorageSession } from './local-storage';
import { ConsentModal, LoadErrorScreen, StorageBanner } from '@/components/kit';
import { emptyProfile, normalizeProfile, UserProfile } from './profile';

export type Category = 'Menschen' | 'Alltag' | 'Arbeit' | 'Wissen';
export const CATEGORIES: Category[] = ['Menschen', 'Alltag', 'Arbeit', 'Wissen'];

export interface Entry {
  id: string;
  text: string;
  createdAt: string;
  summary: string;
}
export interface Note {
  id: string;
  title: string;
  category: string;
  entries: Entry[];
  createdAt: string;
  updatedAt: string;
}
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sourceIds?: string[];
  usedProfile?: boolean;
  todoIds?: string[];
  createdAt: string;
}

const KEYS = {
  notes: 'memoria.notes.v1',
  consent: 'memoria.consent.v1',
  chat: 'memoria.chat.v1',
  draft: 'memoria.draft.v1',
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

interface Ctx {
  profile: UserProfile;
  saveProfile: (profile: UserProfile) => Promise<void>;
  profileOpen: boolean;
  openProfile: () => void;
  closeProfile: () => void;
  ready: boolean;
  notes: Note[];
  consent: boolean;
  requireConsent: (fn: () => void) => void;
  revokeConsent: () => void;
  findNoteByTopic: (topic: string) => Note | undefined;
  addEntry: (args: { topic: string; category: string; text: string; summary: string }) => Promise<Note>;
  renameNote: (id: string, title: string) => { ok: boolean; error?: string };
  setNoteCategory: (id: string, category: string) => void;
  updateEntry: (noteId: string, entryId: string, text: string) => void;
  deleteEntry: (noteId: string, entryId: string) => void;
  deleteNote: (id: string) => void;
  chat: ChatMessage[];
  pushChat: (m: ChatMessage) => void;
  clearChat: () => void;
  draft: string | null;
  setDraft: (text: string | null) => void;
  storageError: string | null;
}

const MemoriaContext = createContext<Ctx | null>(null);

export function MemoriaProvider({ children }: { children: React.ReactNode }) {
  const storage = useMemo(createStorageSession, []);
  const [profile, setProfile] = useState(emptyProfile);
  const [profileOpen, setProfileOpen] = useState(false);
  const openProfile = useCallback(() => setProfileOpen(true), []);
  const closeProfile = useCallback(() => setProfileOpen(false), []);
  const [ready, setReady] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [consent, setConsent] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [draft, setDraftState] = useState<string | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const pending = useRef<(() => void) | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<{ message: string; retry: () => void } | null>(null);
  const writeBlocked = useRef(true);

  const load = useCallback(async () => {
    setLoadError(null);
    setReady(false);
    writeBlocked.current = true;
    try {
      const [n, c, h, d, p] = await Promise.all([
        storage.getItem(KEYS.notes),
        storage.getItem(KEYS.consent),
        storage.getItem(KEYS.chat),
        storage.getItem(KEYS.draft),
        storage.getItem('memoria.profile.v1'),
      ]);
      let parsedNotes: Note[] = [];
      if (n) {
        const p = JSON.parse(n);
        if (!Array.isArray(p)) throw new Error('Unerwartetes Format');
        parsedNotes = p;
      }
      let parsedChat: ChatMessage[] = [];
      if (h) {
        try {
          const pc = JSON.parse(h);
          if (Array.isArray(pc)) parsedChat = pc;
        } catch {
          setStorageError({ message: 'Der Chat-Verlauf konnte nicht gelesen werden. Deine Erinnerungen sind davon nicht betroffen.', retry: () => setStorageError(null) });
        }
      }
      notesRef.current = parsedNotes;
      setNotes(parsedNotes);
      setConsent(c === 'yes');
      setChat(parsedChat);
      setDraftState(d);
      setProfile(p ? normalizeProfile(JSON.parse(p)) : emptyProfile());
      writeBlocked.current = false;
      setReady(true);
    } catch (e) {
      setLoadError(
        `Deine gespeicherten Daten konnten nicht geladen werden${e instanceof Error && e.message ? ` (${e.message})` : ''}. ` +
          'Es wurde nichts überschrieben oder gelöscht.',
      );
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveProfile = useCallback(async (next: UserProfile) => {
    if (writeBlocked.current) throw new Error('Deine gespeicherten Daten wurden noch nicht vollständig geladen.');
    const clean = normalizeProfile(next);
    await storage.setItem('memoria.profile.v1', JSON.stringify(clean));
    setProfile(clean);
  }, []);

  const notesRef = useRef<Note[]>([]);

  const reportWrite = useCallback((what: string, retry: () => void) => (e: unknown) => {
    setStorageError({
      message: `${what} konnte nicht auf dem Gerät gespeichert werden${e instanceof Error && e.message ? ` (${e.message})` : ''}.`,
      retry,
    });
  }, []);

  const writeNotes = useCallback(async (next: Note[]) => {
    if (writeBlocked.current) throw new Error('Speicher wurde nicht korrekt geladen');
    await storage.setItem(KEYS.notes, JSON.stringify(next));
  }, []);

  const persistLatestNotes = useCallback((): void => {
    setStorageError(null);
    writeNotes(notesRef.current).catch(reportWrite('Deine Änderung', persistLatestNotes));
  }, [writeNotes, reportWrite]);

  const mutateNotes = useCallback(
    (fn: (prev: Note[]) => Note[]) => {
      const next = fn(notesRef.current);
      notesRef.current = next;
      setNotes(next);
      writeNotes(next).catch(reportWrite('Deine Änderung', persistLatestNotes));
    },
    [writeNotes, reportWrite, persistLatestNotes],
  );

  const findNoteByTopic = useCallback((topic: string) => {
    const t = topic.trim().toLocaleLowerCase('de-DE');
    return notesRef.current.find((n) => n.title.trim().toLocaleLowerCase('de-DE') === t);
  }, []);

  const addEntry: Ctx['addEntry'] = useCallback(
    async ({ topic, category, text, summary }) => {
      const now = new Date().toISOString();
      const entry: Entry = { id: uid(), text, summary, createdAt: now };
      const existing = findNoteByTopic(topic);
      const result: Note = existing
        ? { ...existing, entries: [...existing.entries, entry], updatedAt: now }
        : { id: uid(), title: topic.trim(), category, entries: [entry], createdAt: now, updatedAt: now };
      const next = existing
        ? notesRef.current.map((n) => (n.id === existing.id ? result : n))
        : [result, ...notesRef.current];
      await writeNotes(next); // throws on failure; state untouched
      notesRef.current = next;
      setNotes(next);
      return result;
    },
    [findNoteByTopic, writeNotes],
  );

  const renameNote: Ctx['renameNote'] = useCallback(
    (id, title) => {
      const clean = title.trim();
      if (!clean) return { ok: false, error: 'Der Name darf nicht leer sein.' };
      const clash = findNoteByTopic(clean);
      if (clash && clash.id !== id) return { ok: false, error: `Es gibt bereits eine Erinnerung namens „${clash.title}“.` };
      mutateNotes((prev) => prev.map((n) => (n.id === id ? { ...n, title: clean, updatedAt: new Date().toISOString() } : n)));
      return { ok: true };
    },
    [findNoteByTopic, mutateNotes],
  );

  const setNoteCategory = useCallback(
    (id: string, category: string) => mutateNotes((prev) => prev.map((n) => (n.id === id ? { ...n, category } : n))),
    [mutateNotes],
  );

  const updateEntry = useCallback(
    (noteId: string, entryId: string, text: string) =>
      mutateNotes((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? { ...n, updatedAt: new Date().toISOString(), entries: n.entries.map((e) => (e.id === entryId ? { ...e, text, summary: excerpt(text) } : e)) }
            : n,
        ),
      ),
    [mutateNotes],
  );

  const deleteEntry = useCallback(
    (noteId: string, entryId: string) =>
      mutateNotes((prev) =>
        prev
          .map((n) => (n.id === noteId ? { ...n, entries: n.entries.filter((e) => e.id !== entryId) } : n))
          .filter((n) => n.entries.length > 0),
      ),
    [mutateNotes],
  );

  const deleteNote = useCallback((id: string) => mutateNotes((prev) => prev.filter((n) => n.id !== id)), [mutateNotes]);

  const chatRef = useRef<ChatMessage[]>([]);
  chatRef.current = chat;
  const persistChat = useCallback((): void => {
    setStorageError(null);
    const data = chatRef.current;
    const op = data.length ? storage.setItem(KEYS.chat, JSON.stringify(data)) : storage.removeItem(KEYS.chat);
    op.catch(reportWrite('Der Chat-Verlauf', persistChat));
  }, [reportWrite]);

  const pushChat = useCallback((m: ChatMessage) => {
    const next = [...chatRef.current, m];
    chatRef.current = next;
    setChat(next);
    persistChat();
  }, [persistChat]);

  const clearChat = useCallback(() => {
    chatRef.current = [];
    setChat([]);
    persistChat();
  }, [persistChat]);

  const draftRef = useRef<string | null>(null);
  const persistDraft = useCallback((): void => {
    const t = draftRef.current;
    const op = t === null ? storage.removeItem(KEYS.draft) : storage.setItem(KEYS.draft, t);
    op.then(() => setStorageError((e) => (e?.retry === persistDraft ? null : e)))
      .catch(reportWrite('Dein Entwurf', persistDraft));
  }, [reportWrite]);

  const setDraft = useCallback((text: string | null) => {
    draftRef.current = text;
    setDraftState(text);
    persistDraft();
  }, [persistDraft]);

  const consentRef = useRef(consent);
  consentRef.current = consent;
  const requireConsent = useCallback((fn: () => void) => {
    if (consentRef.current) fn();
    else {
      pending.current = fn;
      setConsentOpen(true);
    }
  }, []);

  const persistConsent = (): void => {
    setStorageError(null);
    storage.setItem(KEYS.consent, 'yes').catch(reportWrite('Deine Zustimmung', persistConsent));
  };

  const accept = () => {
    setConsent(true);
    consentRef.current = true;
    persistConsent();
    setConsentOpen(false);
    const fn = pending.current;
    pending.current = null;
    fn?.();
  };

  const revokeConsent = useCallback(() => {
    setConsent(false);
    storage.removeItem(KEYS.consent).catch(reportWrite('Der Widerruf', () => setStorageError(null)));
  }, [reportWrite]);

  const value = useMemo<Ctx>(
    () => ({
      profile, saveProfile, profileOpen, openProfile, closeProfile,
      ready, notes, consent, requireConsent, revokeConsent, findNoteByTopic, addEntry, renameNote, setNoteCategory,
      updateEntry, deleteEntry, deleteNote, chat, pushChat, clearChat, draft, setDraft,
      storageError: storageError?.message ?? null,
    }),
    [profile, saveProfile, profileOpen, openProfile, closeProfile, ready, notes, consent, requireConsent, revokeConsent, findNoteByTopic, addEntry, renameNote, setNoteCategory,
      updateEntry, deleteEntry, deleteNote, chat, pushChat, clearChat, draft, setDraft, storageError],
  );

  return (
    <MemoriaContext.Provider value={value}>
      {loadError ? <LoadErrorScreen message={loadError} onRetry={load} /> : children}
      {storageError && !loadError ? (
        <StorageBanner message={storageError.message} onRetry={storageError.retry} onDismiss={() => setStorageError(null)} />
      ) : null}
      <ConsentModal
        visible={consentOpen}
        onAccept={accept}
        onCancel={() => {
          pending.current = null;
          setConsentOpen(false);
        }}
      />
    </MemoriaContext.Provider>
  );
}

export function useMemoria() {
  const ctx = useContext(MemoriaContext);
  if (!ctx) throw new Error('useMemoria must be used inside MemoriaProvider');
  return ctx;
}

export function excerpt(text: string, max = 140) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut) + ' …';
}

export function latestEntryDate(n: Note) {
  return n.entries.reduce((max, e) => (e.createdAt > max ? e.createdAt : max), n.createdAt);
}
