import React, { useRef, useState } from 'react';
import { Keyboard, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Button, ConfirmDialog, ErrorNote, IconButton, Press, useTopPad } from '@/components/kit';
import { BrandMark } from '@/components/Brand';
import { normalizeTodo, type TodoProposal } from '@/context/todos';
import { useColors } from '@/hooks/useColors';
import { errorText } from '@/hooks/useRecorder';
import { fonts } from '@/constants/fonts';
import { DatePickerPanel, TimePickerPanel } from '@/components/TodoPickers';
import { pickerDate } from '@/context/todo-picker';

export type Draft = { title: string; listName: string; date: string; time: string; deadlineText: string };
type EditorInput = { mode: 'new' | 'edit'; taskId?: string; drafts: Draft[]; source: 'ai' | 'manual' | 'edit' };

export function isoToGerman(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
function isoParts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function longDate(iso: string) {
  return isoParts(iso).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
export function shortDate(iso: string) {
  return isoParts(iso).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
}
const toProposal = (d: Draft): TodoProposal => ({ title: d.title, listName: d.listName, dueDate: d.date.trim() || null, dueTime: d.time.trim() || null, deadlineText: d.deadlineText });
function check(d: Draft): { ok: TodoProposal | null; error: string | null } {
  try { return { ok: normalizeTodo(toProposal(d)), error: null }; } catch (e) { return { ok: null, error: e instanceof Error ? e.message : 'Bitte prüfe die Eingaben.' }; }
}

export function TodoEditor({ state, lists, onClose, onSave, onDelete }: {
  state: EditorInput; lists: string[]; onClose: () => void;
  onSave: (p: TodoProposal[]) => Promise<void>; onDelete?: () => Promise<void>;
}) {
  const colors = useColors();
  const top = useTopPad();
  const insets = useSafeAreaInsets();
  const [drafts, setDrafts] = useState<Draft[]>(state.drafts);
  const initial = useRef(JSON.stringify(state.drafts));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lock = useRef(false);
  const nextId = useRef(state.drafts.length);
  const [ids, setIds] = useState<number[]>(() => state.drafts.map((_, i) => i));
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const [picker, setPicker] = useState<{ id: number; kind: 'date' | 'time' } | null>(null);
  const timeOpen = picker?.kind === 'time';
  const patchId = (id: number, p: Partial<Draft>) => {
    const i = idsRef.current.indexOf(id); if (i >= 0) patch(i, p);
  };
  const togglePicker = (id: number, kind: 'date' | 'time') => {
    Keyboard.dismiss();
    setPicker((p) => (p && p.id === id && p.kind === kind ? null : { id, kind }));
  };
  const removeRow = (i: number) => {
    const id = ids[i];
    setPicker((p) => (p?.id === id ? null : p));
    setIds((x) => x.filter((_, j) => j !== i));
    setDrafts((x) => x.filter((_, j) => j !== i));
  };
  const dirty = state.source === 'ai' || JSON.stringify(drafts) !== initial.current;
  const isEdit = state.mode === 'edit';

  const patch = (i: number, p: Partial<Draft>) => { setDrafts((d) => d.map((x, j) => (j === i ? { ...x, ...p } : x))); setError(null); };
  const close = () => { if (lock.current) return; if (dirty) setConfirmDiscard(true); else onClose(); };

  const save = async () => {
    if (lock.current || timeOpen) return;
    setShowErrors(true);
    const checked = drafts.map(check);
    const bad = checked.findIndex((c) => !c.ok);
    if (bad >= 0) { setError(`Aufgabe ${bad + 1}: ${checked[bad].error}`); return; }
    lock.current = true; setSaving(true); setError(null);
    try { await onSave(checked.map((c) => c.ok!)); }
    catch (e) { setError(errorText(e, 'Speichern fehlgeschlagen. Deine Eingaben bleiben erhalten.')); }
    finally { lock.current = false; setSaving(false); }
  };
  const del = async () => {
    setConfirmDelete(false);
    if (!onDelete || lock.current) return;
    lock.current = true; setSaving(true);
    try { await onDelete(); } catch (e) { setError(errorText(e, 'Die Aufgabe konnte nicht gelöscht werden.')); } finally { lock.current = false; setSaving(false); }
  };

  const field = [s.field, { backgroundColor: colors.background, color: colors.foreground, borderColor: colors.border }];
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={0} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[s.modalHead, { paddingTop: top + 8 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <BrandMark size={22} />
            <Text style={[s.kicker, { color: colors.mutedForeground }]}>
              {isEdit ? 'Aufgabe' : state.source === 'ai' ? `${drafts.length} erkannt · bitte prüfen` : 'Ohne KI'}
            </Text>
            <Text style={[s.h2, { color: colors.foreground }]}>{isEdit ? 'Bearbeiten' : state.source === 'ai' ? 'Vorschläge prüfen' : 'Neue Aufgabe'}</Text>
          </View>
          <IconButton icon="x" label="Schließen" onPress={close} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + (Platform.OS === 'web' ? 34 : 0) + 20, gap: 14 }}>
          {drafts.map((d, i) => {
            const c = check(d);
            const iso = pickerDate(d.date);
            const id = ids[i];
            const open = picker?.id === id ? picker.kind : null;
            return (
              <View key={id} style={[s.card, { backgroundColor: colors.card, borderColor: showErrors && c.error ? colors.destructive : colors.border, gap: 8 }]}>
                {drafts.length > 1 && (
                  <View style={s.listHead}>
                    <Text style={[s.small, { color: colors.mutedForeground }]}>Aufgabe {i + 1}</Text>
                    <Press label={`Aufgabe ${i + 1} entfernen`} disabled={saving} onPress={() => removeRow(i)} style={s.checkHit}>
                      <Feather name="minus-circle" size={17} color={colors.mutedForeground} />
                    </Press>
                  </View>
                )}
                <Text style={[s.label, { color: colors.foreground }]}>Aufgabe</Text>
                <TextInput testID={`todo-title-${i}`} accessibilityLabel="Aufgabe" value={d.title} onChangeText={(v) => patch(i, { title: v })}
                  editable={!saving} maxLength={300} placeholder="Was ist zu tun?" placeholderTextColor={colors.mutedForeground} style={field} />
                <Text style={[s.label, { color: colors.foreground }]}>Themenliste</Text>
                <TextInput testID={`todo-list-${i}`} accessibilityLabel="Themenliste" value={d.listName} onChangeText={(v) => patch(i, { listName: v })}
                  editable={!saving} maxLength={80} placeholder="z. B. Haushalt" placeholderTextColor={colors.mutedForeground} style={field} />
                {lists.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
                    {lists.map((l) => {
                      const on = l.toLocaleLowerCase('de-DE') === d.listName.trim().toLocaleLowerCase('de-DE');
                      return (
                        <Press key={l} label={`Liste ${l}`} disabled={saving} onPress={() => patch(i, { listName: l })}
                          style={[s.chip, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.secondary : colors.card }]}>
                          <Text style={[s.small, { color: colors.foreground }]}>{l}</Text>
                        </Press>
                      );
                    })}
                  </ScrollView>
                )}
                {!!d.deadlineText && (
                  <Text style={[s.small, { color: colors.mutedForeground }]}>Gesagt: „{d.deadlineText}“</Text>
                )}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 3, gap: 6 }}>
                    <Text style={[s.label, { color: colors.foreground }]}>Datum</Text>
                    <Press testID={`todo-date-${i}`} label={`Fälligkeitsdatum${d.date ? `, ${d.date}` : ''}, Kalender öffnen`} disabled={saving || timeOpen}
                      accessibilityState={{ expanded: open === 'date' }} onPress={() => togglePicker(id, 'date')}
                      style={[s.field, s.trigger, { backgroundColor: colors.background, borderColor: open === 'date' ? colors.primary : colors.border }]}>
                      <Feather name="calendar" size={16} color={colors.primary} />
                      <Text numberOfLines={1} style={[s.triggerText, { color: d.date ? colors.foreground : colors.mutedForeground }]}>{d.date || 'TT.MM.JJJJ'}</Text>
                    </Press>
                  </View>
                  <View style={{ flex: 2, gap: 6 }}>
                    <Text style={[s.label, { color: colors.foreground }]}>Uhrzeit</Text>
                    <Press testID={`todo-time-${i}`} label={`Uhrzeit${d.time ? `, ${d.time}` : ''}, Uhr öffnen`} disabled={saving || timeOpen}
                      accessibilityState={{ expanded: open === 'time' }} onPress={() => togglePicker(id, 'time')}
                      style={[s.field, s.trigger, { backgroundColor: colors.background, borderColor: open === 'time' ? colors.primary : colors.border }]}>
                      <Feather name="clock" size={16} color={colors.primary} />
                      <Text numberOfLines={1} style={[s.triggerText, { color: d.time ? colors.foreground : colors.mutedForeground }]}>{d.time || 'HH:MM'}</Text>
                    </Press>
                  </View>
                </View>
                {open === 'date' && (
                  <DatePickerPanel value={iso} index={i} disabled={saving}
                    onPick={(v) => patchId(id, { date: isoToGerman(v) })} onClose={() => setPicker(null)} />
                )}
                {open === 'time' && (
                  <TimePickerPanel value={d.time} index={i} disabled={saving}
                    onApply={(t) => { patchId(id, { time: t }); setPicker(null); }}
                    onCancel={() => setPicker(null)}
                    onClear={() => { patchId(id, { time: '' }); setPicker(null); }} />
                )}
                <View style={[s.interpret, { backgroundColor: c.error && d.date.trim() ? colors.muted : colors.accentSoft }]}>
                  <Feather name={iso ? 'calendar' : 'minus'} size={14} color={colors.accentForeground} />
                  <Text style={[s.small, { color: colors.accentForeground, flex: 1 }]}>
                    {iso ? `Fällig: ${longDate(iso)}${d.time.trim() ? `, ${d.time.trim()} Uhr` : ''}`
                      : d.date.trim() ? 'Datum noch nicht lesbar' : 'Ohne Datum – erscheint täglich in „Heute“'}
                  </Text>
                  {!!d.date && (
                    <Press label="Ohne Datum speichern" disabled={saving} onPress={() => { patch(i, { date: '', time: '' }); setPicker((p) => (p?.id === id ? null : p)); }} style={{ paddingVertical: 4, paddingHorizontal: 4 }}>
                      <Text style={[s.small, { color: colors.accentForeground, fontFamily: fonts.semibold }]}>Ohne Datum</Text>
                    </Press>
                  )}
                </View>
                {!d.date && !!d.deadlineText && (
                  <Text style={[s.small, { color: colors.foreground }]}>Diese Frist war nicht eindeutig, deshalb hat Memoria kein Datum geraten. Wähle ein Datum oder lass die Aufgabe ohne Datum.</Text>
                )}
                {showErrors && c.error && <Text style={[s.small, { color: colors.destructive }]}>{c.error}</Text>}
              </View>
            );
          })}
          {!isEdit && (
            <Button title="Weitere Aufgabe" icon="plus" variant="ghost" disabled={saving}
              onPress={() => { setIds((x) => [...x, nextId.current++]); setDrafts((x) => [...x, { title: '', listName: x[x.length - 1]?.listName ?? lists[0] ?? 'Allgemein', date: '', time: '', deadlineText: '' }]); }} />
          )}
          {timeOpen && (
            <Text style={[s.small, { color: colors.foreground, textAlign: 'center' }]}>Uhrzeit erst übernehmen oder abbrechen, dann speichern.</Text>
          )}
          {error && <ErrorNote message={error} />}
          <Button testID="todo-save" title={isEdit ? 'Änderungen sichern' : drafts.length > 1 ? `${drafts.length} Aufgaben speichern` : 'Aufgabe speichern'} icon="check"
            loading={saving} disabled={!drafts.length || timeOpen} onPress={() => { void save(); }} />
          {isEdit && onDelete && <Button title="Aufgabe löschen" variant="ghost" icon="trash-2" disabled={saving} onPress={() => setConfirmDelete(true)} />}
        </ScrollView>
      </KeyboardAvoidingView>
      <ConfirmDialog visible={confirmDiscard} title="Änderungen verwerfen?" message="Deine Eingaben wurden noch nicht gespeichert."
        confirmLabel="Verwerfen" onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); onClose(); }} />
      <ConfirmDialog visible={confirmDelete} title="Aufgabe löschen?" message="Die Aufgabe wird endgültig entfernt."
        confirmLabel="Löschen" onCancel={() => setConfirmDelete(false)} onConfirm={() => { void del(); }} />
    </Modal>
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
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46 },
  triggerText: { fontFamily: fonts.body, fontSize: 16, flex: 1 },
  interpret: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, minHeight: 40 },
});
