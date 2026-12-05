import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { TodoEditor as Editor, type Draft, isoToGerman, longDate, shortDate } from '@/components/TodoEditor';
import { useParseTodos, useTranscribeAudio } from '@/lib/api';
import { Button, ConfirmDialog, ErrorNote, Press, useTabBottomPad, useTopPad } from '@/components/kit';
import { ScrollToTopButton } from '@/components/ScrollToTopButton';
import { BrandMark } from '@/components/Brand';
import { TodoCalendar } from '@/components/TodoCalendar';
import { useMemoria } from '@/context/MemoriaContext';
import { useTodos } from '@/context/TodoContext';
import { getTimeContext, type PersonalRecommendation, type TodoProposal, type TodoTask } from '@/context/todos';
import { useColors } from '@/hooks/useColors';
import { errorText, formatDuration, useRecorder, type RecordedAudio } from '@/hooks/useRecorder';
import { fonts } from '@/constants/fonts';

type Colors = ReturnType<typeof useColors>;
type EditorState = { mode: 'new' | 'edit'; taskId?: string; drafts: Draft[]; source: 'ai' | 'manual' | 'edit' } | null;

function dueLabel(t: TodoTask, today: string) {
  if (!t.dueDate) return { text: 'Ohne Datum', tone: 'muted' as const };
  const time = t.dueTime ? `, ${t.dueTime}` : '';
  if (t.dueDate < today) return { text: `Überfällig seit ${shortDate(t.dueDate)}${time}`, tone: 'late' as const };
  if (t.dueDate === today) return { text: `Heute${time}`, tone: 'today' as const };
  return { text: `${shortDate(t.dueDate)}${time}`, tone: 'muted' as const };
}
const toDraft = (p: TodoProposal): Draft => ({ title: p.title, listName: p.listName, date: isoToGerman(p.dueDate), time: p.dueTime ?? '', deadlineText: p.deadlineText ?? '' });

export default function TodosScreen() {
  const colors = useColors();
  const top = useTopPad();
  const bottom = useTabBottomPad();
  const todos = useTodos();
  const { requireConsent, consent, openProfile, notes } = useMemoria();
  const parse = useParseTodos();
  const transcribe = useTranscribeAudio();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [view, setView] = useState<'today' | 'lists' | 'calendar'>('today');
  const [input, setInput] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [pendingAudio, setPendingAudio] = useState<RecordedAudio | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<TodoTask | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const aiLock = useRef(false);
  const micLock = useRef(false);

  const parseText = async (text: string) => {
    const clean = text.trim();
    if (!clean || aiLock.current) return;
    aiLock.current = true;
    setAiError(null);
    try {
      const r = await parse.mutateAsync({ data: { text: clean, lists: todos.lists, time: getTimeContext() } });
      if (!r.tasks?.length) {
        setAiError('Memoria hat in diesem Text keine Aufgaben erkannt. Nichts wurde gespeichert. Formuliere es gern konkreter, z. B. „Bis Freitag Steuerunterlagen sortieren“.');
        return;
      }
      setEditor({ mode: 'new', source: 'ai', drafts: r.tasks.map(toDraft) });
    } catch (e) {
      setAiError(errorText(e, 'Die Aufgaben konnten nicht erkannt werden. Dein Text bleibt erhalten.'));
    } finally {
      aiLock.current = false;
    }
  };

  const doTranscribe = async (a: RecordedAudio) => {
    if (aiLock.current) return;
    aiLock.current = true;
    setAiError(null);
    let text = '';
    try {
      const r = await transcribe.mutateAsync({ data: { audio: a.base64, mimeType: a.mimeType } });
      text = r.text?.trim() ?? '';
      setPendingAudio(null);
    } catch (e) {
      setPendingAudio(a);
      setAiError(errorText(e, 'Die Aufnahme konnte nicht abgeschrieben werden. Sie bleibt hier gespeichert, bis du es erneut versuchst.'));
      return;
    } finally {
      aiLock.current = false;
    }
    if (!text) { setAiError('In der Aufnahme wurde keine Sprache erkannt. Nichts wurde gespeichert.'); return; }
    const combined = input.trim() ? `${input.trim()}\n${text}` : text;
    setInput(combined);
    await parseText(combined);
  };

  const rec = useRecorder((a) => { if (a) void doTranscribe(a); });
  const busyAi = parse.isPending || transcribe.isPending;

  const onMic = async () => {
    if (micLock.current || busyAi) return;
    micLock.current = true;
    try {
      if (rec.active) {
        const a = await rec.stop();
        if (a) void doTranscribe(a);
      } else {
        requireConsent(() => { void rec.start(); });
      }
    } finally {
      micLock.current = false;
    }
  };

  const toggle = async (t: TodoTask) => {
    if (busyId) return;
    setBusyId(t.id); setRowError(null);
    try { await todos.toggleTask(t.id); } catch (e) { setRowError(errorText(e, 'Der Status konnte nicht gespeichert werden.')); } finally { setBusyId(null); }
  };
  const remove = async () => {
    const t = confirmDelete;
    if (!t) return;
    setConfirmDelete(null); setRowError(null);
    try { await todos.deleteTask(t.id); } catch (e) { setRowError(errorText(e, 'Die Aufgabe konnte nicht gelöscht werden.')); }
  };
  const openEdit = (t: TodoTask) => setEditor({ mode: 'edit', source: 'edit', taskId: t.id, drafts: [toDraft(t)] });

  // Deep link from chat/notifications: /todos?taskId=… opens that task once, then the param is consumed.
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();
  const [linkMissing, setLinkMissing] = useState(false);
  const openEditRef = useRef(openEdit);
  openEditRef.current = openEdit;
  const tasksRef = useRef(todos.tasks);
  tasksRef.current = todos.tasks;
  useEffect(() => {
    if (!todos.ready || !taskId) return;
    const t = tasksRef.current.find((x) => x.id === taskId);
    router.setParams({ taskId: undefined });
    if (t) { setLinkMissing(false); setView(t.completedAt ? 'today' : 'lists'); openEditRef.current(t); }
    else setLinkMissing(true);
  }, [todos.ready, taskId]);

  const groups = useMemo(() => {
    const map = new Map<string, TodoTask[]>();
    for (const t of todos.tasks) {
      if (t.completedAt) continue;
      const k = t.listName.toLocaleLowerCase('de-DE');
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(t);
    }
    return [...map.values()]
      .map((items) => ({ name: items[0].listName, items: items.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || (a.dueTime ?? '').localeCompare(b.dueTime ?? '')) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de-DE'));
  }, [todos.tasks]);

  const openToday = todos.dailyTasks.filter((t) => !t.completedAt);
  const doneToday = todos.dailyTasks.filter((t) => t.completedAt);
  const overdue = openToday.filter((t) => t.dueDate && t.dueDate < todos.today).length;

  if (!todos.ready) {
    return (
      <View style={[s.screen, { backgroundColor: colors.background, paddingTop: top + 8, paddingHorizontal: 20 }]}>
        <BrandMark size={26} showProfile />
        {todos.loadError ? (
          <ErrorNote message={todos.loadError} onRetry={() => { void todos.reload(); }} />
        ) : (
          <View style={{ gap: 10, marginTop: 20 }}>
            {[0, 1, 2, 3].map((i) => <View key={i} style={[s.skeleton, { backgroundColor: colors.muted, opacity: 1 - i * 0.18 }]} />)}
          </View>
        )}
      </View>
    );
  }

  const row = (t: TodoTask, showList: boolean) => (
    <TaskRow key={t.id} t={t} today={todos.today} showList={showList} busy={busyId === t.id}
      onToggle={() => { void toggle(t); }} onEdit={() => openEdit(t)} onDelete={() => setConfirmDelete(t)} />
  );

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={0} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingTop: top + 8, paddingHorizontal: 20, paddingBottom: bottom + 40 }}>
        <BrandMark size={26} showProfile />
        <Text style={[s.kicker, { color: colors.mutedForeground }]}>
          {openToday.length ? `${openToday.length} offen für heute${overdue ? ` · ${overdue} überfällig` : ''}` : 'Für heute ist alles erledigt'}
        </Text>
        <Text style={[s.h1, { color: colors.foreground }]}>To do</Text>

        {/* Composer */}
        <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TextInput testID="todo-input" accessibilityLabel="Aufgaben eingeben" value={input} onChangeText={(v) => { setInput(v); if (aiError && !pendingAudio) setAiError(null); }}
            editable={!busyAi && !rec.active} multiline maxLength={4000}
            placeholder={'Was steht an? Eine oder viele Aufgaben, z. B.\n„Bis Sonntag Geschenk für Lea, Ende kommender Woche Steuer abgeben“'}
            placeholderTextColor={colors.mutedForeground}
            style={[s.composer, { color: colors.foreground }]} />
          {rec.active && (
            <View style={s.recRow}>
              <View style={[s.recDot, { backgroundColor: colors.recording }]} />
              <Text style={[s.small, { color: colors.foreground }]}>Aufnahme läuft · {formatDuration(rec.durationMs)}</Text>
            </View>
          )}
          {busyAi && (
            <View style={s.recRow}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={[s.small, { color: colors.mutedForeground }]}>{transcribe.isPending ? 'Aufnahme wird abgeschrieben …' : 'Memoria sortiert deine Aufgaben …'}</Text>
            </View>
          )}
          <View style={s.composerBar}>
            <Press testID="todo-mic" label={rec.active ? 'Aufnahme beenden' : 'Aufgaben einsprechen'} disabled={busyAi} onPress={() => { void onMic(); }}
              style={[s.round, { backgroundColor: rec.active ? colors.recording : colors.secondary }]}>
              <Feather name={rec.active ? 'square' : 'mic'} size={18} color={rec.active ? colors.card : colors.primary} />
            </Press>
            <Press testID="todo-manual" label="Aufgabe von Hand anlegen" disabled={busyAi || rec.active}
              onPress={() => setEditor({ mode: 'new', source: 'manual', drafts: [{ title: '', listName: todos.lists[0] ?? 'Allgemein', date: '', time: '', deadlineText: '' }] })}
              style={[s.round, { backgroundColor: colors.secondary }]}>
              <Feather name="edit-3" size={18} color={colors.primary} />
            </Press>
            <View style={{ flex: 1 }} />
            <Button testID="todo-parse" title="Ordnen" icon="layers" loading={parse.isPending}
              disabled={!input.trim() || busyAi || rec.active} onPress={() => requireConsent(() => { void parseText(input); })} />
          </View>
        </View>
        <Text style={[s.hint, { color: colors.mutedForeground }]}>
          Memoria erkennt Fristen und sortiert in Themenlisten. Vor dem Speichern prüfst du alles. Von Hand anlegen geht ohne KI.
        </Text>
        {rec.error && <ErrorNote message={rec.error.message} />}
        {aiError && (
          <ErrorNote message={aiError}
            onRetry={pendingAudio ? () => requireConsent(() => { void doTranscribe(pendingAudio); }) : input.trim() ? () => requireConsent(() => { void parseText(input); }) : undefined}
            retryLabel={pendingAudio ? 'Aufnahme erneut senden' : 'Erneut versuchen'} />
        )}
        {linkMissing && <ErrorNote message="Diese Aufgabe gibt es nicht mehr. Sie wurde vermutlich gelöscht." />}
        {(todos.error || rowError) && <ErrorNote message={rowError ?? todos.error ?? ''} />}

        {/* Segmented */}
        <View style={[s.segment, { backgroundColor: colors.muted }]}>
          {([['today', 'Heute'], ['lists', 'Themen'], ['calendar', 'Kalender']] as const).map(([k, l]) => (
            <Press key={k} testID={`todo-view-${k}`} label={l} accessibilityState={{ selected: view === k }} onPress={() => setView(k)}
              style={[s.segBtn, view === k && { backgroundColor: colors.card, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}>
              <Text style={[s.segText, { color: view === k ? colors.foreground : colors.mutedForeground }]}>{l}</Text>
            </Press>
          ))}
        </View>

        {view === 'calendar' ? (
          <TodoCalendar tasks={todos.tasks} today={todos.today} renderTask={(t) => row(t, true)} />
        ) : view === 'today' ? (
          <View>
            <Text style={[s.section, { color: colors.mutedForeground }]}>{longDate(todos.today)}</Text>
            {todos.dailyTasks.length === 0 ? (
              <Empty colors={colors} icon="sunrise" title="Ein freier Morgen" text="Nichts ist heute fällig oder überfällig. Neue Aufgaben ohne Datum erscheinen ebenfalls hier." />
            ) : (
              <View style={[s.group, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {openToday.map((t) => row(t, true))}
                {doneToday.length > 0 && (
                  <Text style={[s.doneHead, { color: colors.mutedForeground, borderTopColor: colors.border }]}>Heute erledigt · Tippe den Haken, um es rückgängig zu machen</Text>
                )}
                {doneToday.map((t) => row(t, true))}
              </View>
            )}
          </View>
        ) : groups.length === 0 ? (
          <Empty colors={colors} icon="layers" title="Noch keine Themenlisten" text="Sprich oder schreibe ein paar Aufgaben. Memoria legt passende Listen an und nutzt bestehende wieder." />
        ) : (
          groups.map((g) => (
            <View key={g.name}>
              <View style={s.listHead}>
                <Text numberOfLines={1} style={[s.listName, { color: colors.foreground }]}>{g.name}</Text>
                <Text style={[s.small, { color: colors.mutedForeground }]}>{g.items.length} offen</Text>
              </View>
              <View style={[s.group, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {g.items.map((t) => row(t, false))}
              </View>
            </View>
          ))
        )}

        <Insights colors={colors} consent={consent} todos={todos} notesById={new Set(notes.map((n) => n.id))}
          onEnable={() => requireConsent(() => { void todos.refreshRecommendations().catch(() => {}); })}
          onProfile={openProfile}
          onTask={(id) => { const t = todos.tasks.find((x) => x.id === id); if (t) openEdit(t); }} />

        <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border, marginTop: 22 }]}>
          <View style={s.notifyRow}>
            <View style={[s.iconTile, { backgroundColor: colors.accentSoft }]}><Feather name="bell" size={17} color={colors.accentForeground} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[s.rowTitle, { color: colors.foreground }]}>Morgendliche Erinnerung</Text>
              <Text style={[s.small, { color: colors.mutedForeground }]}>Täglich 08:00 auf diesem Gerät</Text>
            </View>
            {todos.notificationBusy && <ActivityIndicator size="small" color={colors.accent} />}
            <Switch testID="todo-notifications" accessibilityLabel="Morgendliche Benachrichtigungen"
              value={todos.notificationEnabled} disabled={!todos.notificationSupported || todos.notificationBusy}
              onValueChange={(v) => { void todos.setNotifications(v).catch(() => {}); }}
              trackColor={{ true: colors.accent, false: colors.input }} />
          </View>
          <Text style={[s.hint, { color: colors.mutedForeground, marginTop: 10 }]}>
            {todos.notificationSupported
              ? 'Lokale Mitteilungen werden für die nächsten 14 Tage um 08:00 auf deinem Gerät geplant und beim Öffnen oder Bearbeiten neu berechnet. Es gibt keine Push-Nachrichten von einem Server. Die Berechtigung wird erst beim Einschalten erfragt.'
              : 'Benachrichtigungen gibt es nur in der iOS- und Android-App. Im Browser ist diese Option deaktiviert.'}
          </Text>
          {todos.notificationError && <ErrorNote message={todos.notificationError} />}
        </View>
      </ScrollView>
      <ScrollToTopButton bottom={bottom + 8} onPress={(animated) => scroll.current?.scrollTo({ y: 0, animated })} />

      {editor && (
        <Editor key={editor.taskId ?? editor.source} state={editor} lists={todos.lists}
          onClose={() => setEditor(null)}
          onSave={async (proposals) => {
            if (editor.mode === 'edit' && editor.taskId) await todos.updateTask(editor.taskId, proposals[0]);
            else await todos.addTasks(proposals);
            if (editor.source === 'ai') setInput('');
            setEditor(null);
          }}
          onDelete={editor.mode === 'edit' && editor.taskId ? async () => { await todos.deleteTask(editor.taskId!); setEditor(null); } : undefined} />
      )}
      <ConfirmDialog visible={!!confirmDelete} title="Aufgabe löschen?" message={confirmDelete ? `„${confirmDelete.title}“ wird endgültig entfernt.` : ''}
        confirmLabel="Löschen" onCancel={() => setConfirmDelete(null)} onConfirm={() => { void remove(); }} />
    </KeyboardAvoidingView>
  );
}

function TaskRow({ t, today, showList, busy, onToggle, onEdit, onDelete }: {
  t: TodoTask; today: string; showList: boolean; busy: boolean; onToggle: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const colors = useColors();
  const done = !!t.completedAt;
  const due = dueLabel(t, today);
  const dueColor = due.tone === 'late' ? colors.destructive : due.tone === 'today' ? colors.accent : colors.mutedForeground;
  return (
    <View style={[s.task, { borderBottomColor: colors.border }]}>
      <Press testID={`todo-complete-${t.id}`} label={done ? `${t.title} wieder öffnen` : `${t.title} erledigen`} disabled={busy} onPress={onToggle} style={s.checkHit}>
        <View style={[s.check, { borderColor: done ? colors.accent : colors.mutedForeground, backgroundColor: done ? colors.accent : 'transparent' }]}>
          {busy ? <ActivityIndicator size="small" color={done ? colors.card : colors.accent} /> : done ? <Feather name="check" size={14} color={colors.card} /> : null}
        </View>
      </Press>
      <Press testID={`todo-edit-${t.id}`} label={`${t.title} bearbeiten`} onPress={onEdit} style={{ flex: 1, minWidth: 0, paddingVertical: 10 }}>
        <Text style={[s.rowTitle, { color: done ? colors.mutedForeground : colors.foreground, textDecorationLine: done ? 'line-through' : 'none' }]}>{t.title}</Text>
        <Text numberOfLines={1} style={[s.small, { color: dueColor, marginTop: 2 }]}>
          {done ? 'Erledigt' : due.text}{showList ? <Text style={{ color: colors.mutedForeground }}>{`  ·  ${t.listName}`}</Text> : null}
        </Text>
      </Press>
      <Press testID={`todo-delete-${t.id}`} label={`${t.title} löschen`} onPress={onDelete} style={s.checkHit}>
        <Feather name="trash-2" size={16} color={colors.mutedForeground} />
      </Press>
    </View>
  );
}

function Empty({ colors, icon, title, text }: { colors: Colors; icon: keyof typeof Feather.glyphMap; title: string; text: string }) {
  return (
    <View style={[s.empty, { borderColor: colors.border }]}>
      <View style={[s.iconTile, { backgroundColor: colors.secondary, width: 44, height: 44, borderRadius: 14 }]}><Feather name={icon} size={20} color={colors.primary} /></View>
      <Text style={[s.rowTitle, { color: colors.foreground, marginTop: 12 }]}>{title}</Text>
      <Text style={[s.hint, { color: colors.mutedForeground, textAlign: 'center', marginTop: 4 }]}>{text}</Text>
    </View>
  );
}

function Insights({ colors, consent, todos, notesById, onEnable, onProfile, onTask }: {
  colors: Colors; consent: boolean; todos: ReturnType<typeof useTodos>; notesById: Set<string>;
  onEnable: () => void; onProfile: () => void; onTask: (id: string) => void;
}) {
  const recs = todos.recommendations;
  return (
    <View style={{ marginTop: 28 }}>
      <View style={s.listHead}>
        <Text style={[s.listName, { color: colors.foreground }]}>Für dich vorgeschlagen</Text>
        <Press testID="todo-insights-refresh" label="Empfehlungen aktualisieren" disabled={todos.insightsLoading}
          onPress={() => (consent ? void todos.refreshRecommendations().catch(() => {}) : onEnable())} style={s.checkHit}>
          {todos.insightsLoading ? <ActivityIndicator size="small" color={colors.accent} /> : <Feather name="refresh-cw" size={16} color={colors.primary} />}
        </Press>
      </View>
      <Text style={[s.hint, { color: colors.mutedForeground, marginBottom: 10 }]}>
        Empfehlungen aus deinen Erinnerungen, deinem Profil und deinen Aufgaben. Hinweise, keine gespeicherten Fakten.
      </Text>
      {todos.insightsError && <ErrorNote message={todos.insightsError} onRetry={() => { void todos.refreshRecommendations().catch(() => {}); }} />}
      {!consent ? (
        <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[s.hint, { color: colors.foreground }]}>Dafür werden deine Erinnerungen, dein Profil und deine Aufgaben an die KI übertragen.</Text>
          <Button title="Persönliche Hinweise aktivieren" icon="zap" variant="soft" onPress={onEnable} style={{ marginTop: 12 }} />
        </View>
      ) : todos.insightsLoading && !recs.length ? (
        <View style={[s.skeleton, { backgroundColor: colors.muted, height: 96 }]} />
      ) : !recs.length ? (
        <Empty colors={colors} icon="compass" title="Gerade nichts Besonderes" text="Sobald deine Erinnerungen oder Aufgaben einen Anlass ergeben, erscheint hier ein Hinweis." />
      ) : (
        <View style={{ gap: 10 }}>
          {recs.map((r) => <RecCard key={r.id} r={r} colors={colors} notesById={notesById} tasks={todos.tasks} onProfile={onProfile} onTask={onTask} />)}
        </View>
      )}
    </View>
  );
}

function RecCard({ r, colors, notesById, tasks, onProfile, onTask }: {
  r: PersonalRecommendation; colors: Colors; notesById: Set<string>; tasks: TodoTask[]; onProfile: () => void; onTask: (id: string) => void;
}) {
  const linkedTasks = tasks.filter((t) => r.todoIds.includes(t.id));
  const linkedNotes = r.sourceIds.filter((id) => notesById.has(id));
  return (
    <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[s.badge, { color: colors.accentForeground, backgroundColor: colors.accentSoft }]}>Empfehlung · {shortDate(r.eventDate)}</Text>
      <Text style={[s.rowTitle, { color: colors.foreground, marginTop: 8 }]}>{r.title}</Text>
      <Text style={[s.body, { color: colors.foreground }]}>{r.message}</Text>
      {!!r.evidence && <Text style={[s.small, { color: colors.mutedForeground, marginTop: 6 }]}>Grundlage: {r.evidence}</Text>}
      <View style={s.chips}>
        {linkedNotes.map((id, i) => (
          <Press key={id} label="Erinnerung öffnen" onPress={() => router.push(`/note/${id}`)} style={[s.chip, { borderColor: colors.border }]}>
            <Feather name="book-open" size={13} color={colors.primary} /><Text style={[s.small, { color: colors.foreground }]}>Erinnerung {linkedNotes.length > 1 ? i + 1 : ''}</Text>
          </Press>
        ))}
        {r.usedProfile && (
          <Press label="Profil öffnen" onPress={onProfile} style={[s.chip, { borderColor: colors.border }]}>
            <Feather name="user" size={13} color={colors.primary} /><Text style={[s.small, { color: colors.foreground }]}>Profil</Text>
          </Press>
        )}
        {linkedTasks.map((t) => (
          <Press key={t.id} label={`Aufgabe ${t.title} öffnen`} onPress={() => onTask(t.id)} style={[s.chip, { borderColor: colors.border, maxWidth: '100%' }]}>
            <Feather name="check-square" size={13} color={colors.primary} /><Text numberOfLines={1} style={[s.small, { color: colors.foreground, flexShrink: 1 }]}>{t.title}</Text>
          </Press>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  kicker: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 0.1, marginTop: 4 },
  h1: { fontFamily: fonts.displayBold, fontSize: 34, letterSpacing: -1, marginTop: 2, marginBottom: 16 },
  h2: { fontFamily: fonts.display, fontSize: 26, letterSpacing: -0.5, marginTop: 4 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 14 },
  composer: { minHeight: 84, maxHeight: 200, fontFamily: fonts.body, fontSize: 16, lineHeight: 23, textAlignVertical: 'top', padding: 2 },
  composerBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  recDot: { width: 8, height: 8, borderRadius: 4 },
  hint: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, marginTop: 8 },
  small: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, marginTop: 4 },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 3, marginTop: 22, marginBottom: 6 },
  segBtn: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  segText: { fontFamily: fonts.semibold, fontSize: 14 },
  section: { fontFamily: fonts.semibold, fontSize: 13, letterSpacing: 0.2, marginTop: 14, marginBottom: 8 },
  group: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, overflow: 'hidden' },
  task: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingRight: 2 },
  checkHit: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 15.5, letterSpacing: -0.2 },
  doneHead: { fontFamily: fonts.medium, fontSize: 12, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4, borderTopWidth: StyleSheet.hairlineWidth },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 18, marginBottom: 6, minHeight: 32 },
  listName: { fontFamily: fonts.semibold, fontSize: 17, letterSpacing: -0.3, flexShrink: 1 },
  empty: { alignItems: 'center', borderWidth: 1, borderStyle: 'dashed', borderRadius: 20, padding: 24, marginTop: 10 },
  iconTile: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notifyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { alignSelf: 'flex-start', fontFamily: fonts.semibold, fontSize: 11.5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, minHeight: 36 },
  skeleton: { height: 58, borderRadius: 16 },
  modalHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 6 },
  label: { fontFamily: fonts.semibold, fontSize: 14 },
  field: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, fontFamily: fonts.body, fontSize: 16 },
  interpret: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40 },
});
