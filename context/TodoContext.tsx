import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { createStorageSession } from './local-storage';
import { useGetRecommendations } from '@/lib/api';
import { uid, useMemoria } from './MemoriaContext';
import { fingerprint, getTimeContext, localDate, normalizeTodo, readTasks, todayTasks, PersonalRecommendation, TodoProposal, TodoTask } from './todos';
import { allowTodoNotifications, notificationsSupported, syncTodoNotifications } from '@/hooks/todo-notifications';

type Cache = { signature: string; generatedAt: number; recommendations: PersonalRecommendation[]; warning?: string };
type Ctx = {
  ready: boolean; loadError: string | null; error: string | null; tasks: TodoTask[]; lists: string[]; today: string; dailyTasks: TodoTask[];
  addTasks: (tasks: TodoProposal[]) => Promise<void>; updateTask: (id: string, task: TodoProposal) => Promise<void>;
  toggleTask: (id: string) => Promise<void>; deleteTask: (id: string) => Promise<void>; reload: () => Promise<void>;
  recommendations: PersonalRecommendation[]; insightsLoading: boolean; insightsError: string | null; refreshRecommendations: () => Promise<void>;
  notificationEnabled: boolean; notificationBusy: boolean; notificationError: string | null; notificationSupported: boolean;
  setNotifications: (enabled: boolean) => Promise<void>;
};
const Context = createContext<Ctx | null>(null);
const TASKS_KEY = 'memoria.todos.v1', PUSH_KEY = 'memoria.todo-notifications.v1', CACHE_KEY = 'memoria.insights.v1';
const message = (error: unknown) => error instanceof Error ? error.message : 'Bitte versuche es erneut.';

export function TodoProvider({ children }: { children: React.ReactNode }) {
  const storage = useMemo(createStorageSession, []);
  const memoria = useMemoria();
  const api = useGetRecommendations();
  const [tasks, setTasks] = useState<TodoTask[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cache, setCache] = useState<Cache | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [notificationEnabled, setNotificationEnabled] = useState(false);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const tasksRef = useRef<TodoTask[]>([]), loaded = useRef(false);
  const writeQueue = useRef<Promise<unknown>>(Promise.resolve());
  const cacheRef = useRef<Cache | null>(null), request = useRef<Promise<void> | null>(null);
  const lastAttempt = useRef({ signature: '', at: 0 });
  const pushLock = useRef(false);
  const today = localDate();
  const signature = useMemo(() => fingerprint(['calendar-grounded-2', today, memoria.notes, memoria.profile, tasks]), [today, memoria.notes, memoria.profile, tasks]);
  const current = useRef({ signature, notes: memoria.notes, profile: memoria.profile, tasks, consent: memoria.consent, ready: false });
  current.current = { signature, notes: memoria.notes, profile: memoria.profile, tasks, consent: memoria.consent, ready: ready && memoria.ready };
  const reload = useCallback(async () => {
    loaded.current = false; setReady(false); setLoadError(null);
    try {
      const [raw, push, savedCache] = await Promise.all([storage.getItem(TASKS_KEY), storage.getItem(PUSH_KEY), storage.getItem(CACHE_KEY)]);
      const next = readTasks(raw);
      tasksRef.current = next; setTasks(next); setNotificationEnabled(push === 'true' && notificationsSupported);
      if (savedCache) {
        try {
          const c = JSON.parse(savedCache);
          if (typeof c.signature !== 'string' || typeof c.generatedAt !== 'number' || !Array.isArray(c.recommendations)) throw new Error('Format');
          cacheRef.current = c; setCache(c);
          if (typeof c.warning === 'string') setInsightsError(c.warning);
        } catch { setInsightsError('Gespeicherte Hinweise konnten nicht gelesen werden. Bitte aktualisieren.'); }
      }
      loaded.current = true; setReady(true);
    } catch (e) { setLoadError(`Deine To-dos konnten nicht geladen werden. Es wurde nichts überschrieben. ${message(e)}`); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    const timer = setInterval(() => setTick(v => v + 1), 30000);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') setTick(v => v + 1); });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  const commit = useCallback((change: (previous: TodoTask[]) => TodoTask[]): Promise<void> => {
    const operation = writeQueue.current.catch(() => {}).then(async () => {
      if (!loaded.current) throw new Error('Deine To-dos wurden noch nicht vollständig geladen.');
      const next = change(tasksRef.current);
      await storage.setItem(TASKS_KEY, JSON.stringify(next));
      tasksRef.current = next; setTasks(next); setError(null);
    });
    writeQueue.current = operation;
    return operation.catch(e => { setError(`Nicht gespeichert: ${message(e)}`); throw e; });
  }, []);
  const addTasks = useCallback((proposals: TodoProposal[]) => commit(previous => {
    if (!proposals.length) throw new Error('Bitte füge mindestens eine Aufgabe hinzu.');
    const names = previous.map(t => t.listName);
    const next = proposals.map(p => {
      const clean = normalizeTodo(p);
      clean.listName = names.find(n => n.toLocaleLowerCase('de') === clean.listName.toLocaleLowerCase('de')) ?? clean.listName;
      names.push(clean.listName);
      return { ...clean, id: uid(), createdAt: new Date().toISOString(), completedAt: null };
    });
    return [...previous, ...next];
  }), [commit]);
  const updateTask = useCallback((id: string, p: TodoProposal) => commit(previous => {
    const clean = normalizeTodo(p);
    if (!previous.some(t => t.id === id)) throw new Error('Diese Aufgabe existiert nicht mehr.');
    clean.listName = previous.find(t => t.listName.toLocaleLowerCase('de') === clean.listName.toLocaleLowerCase('de'))?.listName ?? clean.listName;
    return previous.map(t => t.id === id ? { ...t, ...clean } : t);
  }), [commit]);
  const toggleTask = useCallback((id: string) => commit(previous => previous.map(t => t.id === id
    ? { ...t, completedAt: t.completedAt ? null : new Date().toISOString() } : t)), [commit]);
  const deleteTask = useCallback((id: string) => commit(previous => previous.filter(t => t.id !== id)), [commit]);
  const fetchRef = useRef<(force?: boolean) => Promise<void>>(async () => {});
  const fetchInsights = useCallback(async (force = false): Promise<void> => {
    const ctx = current.current;
    if (!ctx.ready || !ctx.consent) return;
    if (request.current) { await request.current; if (current.current.signature !== ctx.signature) await fetchRef.current(false); return; }
    if (!force && cacheRef.current?.signature === ctx.signature && Date.now() - cacheRef.current.generatedAt < 6 * 3600000) return;
    if (!force && lastAttempt.current.signature === ctx.signature && Date.now() - lastAttempt.current.at < 15 * 60000) return;
    lastAttempt.current = { signature: ctx.signature, at: Date.now() };
    const job = (async () => {
      setInsightsLoading(true); setInsightsError(null);
      try {
        const result = await api.mutateAsync({ data: { question: 'Tagesaktuelle persönliche Hinweise', notes: ctx.notes, profile: ctx.profile,
          todos: ctx.tasks, history: [], time: getTimeContext() } });
        if (current.current.signature !== ctx.signature || !current.current.consent) return;
        const next = { signature: ctx.signature, generatedAt: Date.now(), recommendations: result.recommendations, warning: result.warning };
        await storage.setItem(CACHE_KEY, JSON.stringify(next));
        cacheRef.current = next; setCache(next);
        setInsightsError(result.warning ?? null);
      } catch (e) { setInsightsError(`Hinweise konnten nicht aktualisiert werden. ${message(e)}`); }
      finally { setInsightsLoading(false); }
    })();
    request.current = job;
    await job;
    request.current = null;
    if (current.current.signature !== ctx.signature) await fetchRef.current(false);
  }, [api.mutateAsync]);
  fetchRef.current = fetchInsights;
  useEffect(() => {
    const timer = setTimeout(() => { void fetchRef.current(false); }, 1200);
    return () => clearTimeout(timer);
  }, [signature, ready, memoria.ready, memoria.consent, tick]);
  const recommendations = useMemo(() => cache?.signature === signature
    ? cache.recommendations.filter(r => r.eventDate >= today) : [], [cache, signature, today]);
  const setNotifications = useCallback(async (enabled: boolean) => {
    if (pushLock.current) return;
    pushLock.current = true; setNotificationBusy(true); setNotificationError(null);
    try {
      if (enabled) await allowTodoNotifications();
      await syncTodoNotifications(tasksRef.current, recommendations, enabled);
      await storage.setItem(PUSH_KEY, String(enabled));
      setNotificationEnabled(enabled);
    } catch (e) {
      if (!notificationEnabled) await syncTodoNotifications([], [], false).catch(() => {});
      setNotificationError(message(e));
      throw e;
    } finally { pushLock.current = false; setNotificationBusy(false); }
  }, [recommendations, notificationEnabled]);
  useEffect(() => {
    if (!ready || !notificationEnabled || pushLock.current) return;
    void syncTodoNotifications(tasks, recommendations, true).then(() => setNotificationError(null)).catch(e => setNotificationError(message(e)));
  }, [ready, tasks, recommendations, notificationEnabled, today]);
  const value: Ctx = {
    ready, loadError, error, tasks, lists: [...new Set(tasks.map(t => t.listName))], today, dailyTasks: todayTasks(tasks, today),
    addTasks, updateTask, toggleTask, deleteTask, reload, recommendations, insightsLoading, insightsError,
    refreshRecommendations: () => fetchRef.current(true),
    notificationEnabled, notificationBusy, notificationError, notificationSupported: notificationsSupported, setNotifications,
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useTodos() {
  const context = useContext(Context);
  if (!context) throw new Error('TodoProvider fehlt.');
  return context;
}
