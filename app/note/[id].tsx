import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Button, ConfirmDialog, IconButton, Press, PromptDialog, catColor, formatDay, formatTime, useTopPad,
} from '@/components/kit';
import { CATEGORIES, Entry, useMemoria } from '@/context/MemoriaContext';
import { useColors } from '@/hooks/useColors';
import { BrandMark } from '@/components/Brand';
import { fonts } from '@/constants/fonts';

export default function NoteDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const top = useTopPad();
  const insets = useSafeAreaInsets();
  const { notes, ready, renameNote, setNoteCategory, updateEntry, deleteEntry, deleteNote } = useMemoria();
  const note = notes.find((n) => n.id === id);

  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<Entry | null>(null);
  const [deletingNote, setDeletingNote] = useState(false);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/memories'));

  if (!note) {
    return (
      <View style={[s.center, { backgroundColor: colors.background, paddingTop: top }]}>
        <Feather name="book" size={28} color={colors.mutedForeground} />
        <Text style={[s.body, { color: colors.mutedForeground, textAlign: 'center' }]}>
          {ready ? 'Diese Erinnerung gibt es nicht mehr.' : 'Lade …'}
        </Text>
        <Button title="Zu den Erinnerungen" variant="soft" onPress={() => router.replace('/memories')} />
      </View>
    );
  }

  const entries = [...note.entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const accent = catColor(colors, note.category);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[s.bar, { paddingTop: top }]}>
        <IconButton icon="arrow-left" label="Zurück" onPress={back} />
        <BrandMark size={22} inline />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <IconButton testID="rename-note" icon="edit-2" label="Umbenennen" onPress={() => { setRenameError(null); setRenaming(true); }} />
          <IconButton testID="delete-note" icon="trash-2" label="Erinnerung löschen" tone="danger" onPress={() => setDeletingNote(true)} />
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 48 }}>
        <Text style={[s.h1, { color: colors.foreground }]}>{note.title}</Text>
        <Text style={[s.meta, { color: colors.mutedForeground }]}>
          {note.entries.length} {note.entries.length === 1 ? 'Eintrag' : 'Einträge'} · seit {formatDay(note.createdAt)}
        </Text>
        <View style={s.cats}>
          {CATEGORIES.map((c) => {
            const on = note.category === c;
            const col = catColor(colors, c);
            return (
              <Press key={c} onPress={() => setNoteCategory(note.id, c)} label={`Kategorie ${c}`}
                style={[s.chip, { borderColor: on ? col : colors.border, backgroundColor: on ? col + '26' : 'transparent' }]}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: col }} />
                <Text style={[s.chipText, { color: on ? colors.foreground : colors.mutedForeground }]}>{c}</Text>
              </Press>
            );
          })}
        </View>

        <View style={{ marginTop: 18 }}>
          {entries.map((e, i) => (
            <View key={e.id} style={s.entry}>
              <View style={s.rail}>
                <View style={[s.node, { backgroundColor: i === 0 ? accent : colors.background, borderColor: accent }]} />
                {i < entries.length - 1 && <View style={[s.line, { backgroundColor: colors.border }]} />}
              </View>
              <View style={{ flex: 1, paddingBottom: 26 }}>
                <Text style={[s.day, { color: colors.foreground }]}>{formatDay(e.createdAt)}</Text>
                <Text style={[s.meta, { color: colors.mutedForeground, marginTop: 2 }]}>{formatTime(e.createdAt)} Uhr</Text>
                {e.summary ? <Text style={[s.summary, { color: colors.foreground }]}>{e.summary}</Text> : null}
                <View style={[s.paper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text selectable style={[s.body, { color: colors.foreground }]}>{e.text}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 16, marginTop: 10 }}>
                  <Press onPress={() => setEditing(e)} style={s.action} label="Eintrag bearbeiten">
                    <Feather name="edit-3" size={14} color={colors.primary} />
                    <Text style={[s.actionText, { color: colors.primary }]}>Bearbeiten</Text>
                  </Press>
                  <Press onPress={() => setDeletingEntry(e)} style={s.action} label="Eintrag löschen">
                    <Feather name="trash" size={14} color={colors.destructive} />
                    <Text style={[s.actionText, { color: colors.destructive }]}>Löschen</Text>
                  </Press>
                </View>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <PromptDialog
        visible={renaming}
        title="Erinnerung umbenennen"
        initial={note.title}
        error={renameError}
        onCancel={() => setRenaming(false)}
        onSave={(v) => {
          const r = renameNote(note.id, v);
          if (r.ok) setRenaming(false);
          else setRenameError(r.error ?? 'Das ging nicht.');
        }}
      />
      <PromptDialog
        visible={!!editing}
        title="Eintrag bearbeiten"
        initial={editing?.text ?? ''}
        multiline
        onCancel={() => setEditing(null)}
        onSave={(v) => { if (editing) updateEntry(note.id, editing.id, v.trim()); setEditing(null); }}
      />
      <ConfirmDialog
        visible={!!deletingEntry}
        title="Eintrag löschen?"
        message={note.entries.length === 1
          ? 'Das ist der einzige Eintrag. Die ganze Erinnerung verschwindet damit. Das lässt sich nicht rückgängig machen.'
          : `Der Eintrag vom ${deletingEntry ? formatDay(deletingEntry.createdAt) : ''} wird dauerhaft entfernt.`}
        confirmLabel="Löschen"
        onCancel={() => setDeletingEntry(null)}
        onConfirm={() => {
          if (!deletingEntry) return;
          const last = note.entries.length === 1;
          deleteEntry(note.id, deletingEntry.id);
          setDeletingEntry(null);
          if (last) back();
        }}
      />
      <ConfirmDialog
        visible={deletingNote}
        title={`„${note.title}“ löschen?`}
        message={`Alle ${note.entries.length} Einträge werden dauerhaft von diesem Gerät entfernt.`}
        confirmLabel="Alles löschen"
        onCancel={() => setDeletingNote(false)}
        onConfirm={() => { setDeletingNote(false); deleteNote(note.id); back(); }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingBottom: 10 },
  h1: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.5, marginTop: 8 },
  meta: { fontFamily: fonts.body, fontSize: 13, marginTop: 6 },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontFamily: fonts.medium, fontSize: 12 },
  entry: { flexDirection: 'row', gap: 14 },
  rail: { width: 14, alignItems: 'center' },
  node: { width: 13, height: 13, borderRadius: 7, borderWidth: 2, marginTop: 5 },
  line: { width: 2, flex: 1, marginTop: 4 },
  day: { fontFamily: fonts.semibold, fontSize: 15 },
  summary: { fontFamily: fonts.displayItalic, fontSize: 17, lineHeight: 24, marginTop: 10 },
  paper: { borderWidth: 1, borderRadius: 18, padding: 16, marginTop: 10 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 25 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  actionText: { fontFamily: fonts.medium, fontSize: 13 },
});
