import React, { useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import { Button, ConfirmDialog, ErrorNote, IconButton, Press, catColor, useTopPad } from './kit';
import { CATEGORIES, Category, useMemoria } from '@/context/MemoriaContext';
import { useColors } from '@/hooks/useColors';
import { errorText } from '@/hooks/useRecorder';
import { BrandMark } from './Brand';
import { fonts } from '@/constants/fonts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function ManualNote({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useColors();
  const top = useTopPad();
  const insets = useSafeAreaInsets();
  const { addEntry, findNoteByTopic, ready } = useMemoria();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [category, setCategory] = useState<Category>('Alltag');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const lock = useRef(false);
  const existing = findNoteByTopic(title);

  const reset = () => {
    setTitle('');
    setText('');
    setCategory('Alltag');
    setError(null);
    setConfirmDiscard(false);
    onClose();
  };

  const close = () => {
    if (lock.current) return;
    if (title.trim() || text.trim()) setConfirmDiscard(true);
    else reset();
  };

  const save = async () => {
    if (lock.current || !ready || !title.trim() || !text.trim()) return;
    lock.current = true;
    setSaving(true);
    setError(null);
    try {
      const body = text.trim();
      const note = await addEntry({
        topic: title.trim(),
        text: body,
        category: existing?.category ?? category,
        // Manual notes never need an AI request just to save locally.
        summary: body.length > 160 ? `${body.slice(0, 157)}…` : body,
      });
      reset();
      router.push(`/note/${note.id}`);
    } catch (e) {
      setError(errorText(e, 'Deine Erinnerung konnte nicht gespeichert werden. Dein Text bleibt hier erhalten.'));
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={0} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[s.header, { paddingTop: top + 8 }]}>
          <View style={{ flex: 1 }}>
            <BrandMark size={22} />
            <Text style={[s.kicker, { color: colors.mutedForeground }]}>Ohne Aufnahme</Text>
            <Text style={[s.heading, { color: colors.foreground }]}>Erinnerung schreiben</Text>
          </View>
          <IconButton icon="x" label="Erinnerung schließen" onPress={close} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          contentContainerStyle={{ padding: 22, paddingBottom: Math.max(insets.bottom, 16) + 20, gap: 12 }}>
          <Text style={[s.label, { color: colors.foreground }]}>Person oder Thema</Text>
          <TextInput testID="manual-note-title" accessibilityLabel="Person oder Thema" value={title} onChangeText={setTitle}
            editable={!saving} maxLength={80} placeholder="Zum Beispiel Marcel oder Arbeit"
            placeholderTextColor={colors.mutedForeground}
            style={[s.field, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]} />
          {existing ? (
            <Text style={[s.hint, { color: colors.primary }]}>
              Dein Text wird als neuer datierter Eintrag zu „{existing.title}“ hinzugefügt. Die bisherigen Einträge bleiben erhalten.
            </Text>
          ) : (
            <>
              <Text style={[s.label, { color: colors.foreground, marginTop: 8 }]}>Kategorie</Text>
              <View style={s.categories}>
                {CATEGORIES.map((c) => (
                  <Press key={c} label={`Kategorie ${c}`} disabled={saving} onPress={() => setCategory(c)}
                    style={[s.chip, { borderColor: category === c ? colors.primary : colors.border, backgroundColor: category === c ? colors.secondary : colors.card }]}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: catColor(colors, c) }} />
                    <Text style={[s.hint, { color: colors.foreground }]}>{c}</Text>
                  </Press>
                ))}
              </View>
            </>
          )}
          <Text style={[s.label, { color: colors.foreground, marginTop: 8 }]}>Was möchtest du dir merken?</Text>
          <TextInput testID="manual-note-text" accessibilityLabel="Erinnerungstext" value={text} onChangeText={setText}
            editable={!saving} multiline placeholder="Schreibe die wichtigen Details hier auf …"
            placeholderTextColor={colors.mutedForeground}
            style={[s.field, s.body, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }]} />
          <Text style={[s.hint, { color: colors.mutedForeground }]}>
            Mit aktuellem Datum auf deinem Gerät gespeichert. Memoria kann diese Erinnerung später genauso wie deine aufgenommenen Erinnerungen nutzen.
          </Text>
          {error && <ErrorNote message={error} onRetry={() => { void save(); }} />}
          <Button testID="manual-note-save" title={existing ? 'Eintrag hinzufügen' : 'Erinnerung speichern'} icon="check"
            loading={saving} disabled={!ready || !title.trim() || !text.trim()} onPress={() => { void save(); }} style={{ marginTop: 8 }} />
          <Button title="Abbrechen" variant="ghost" disabled={saving} onPress={close} />
        </ScrollView>
      </KeyboardAvoidingView>
      <ConfirmDialog visible={confirmDiscard} title="Entwurf verwerfen?"
        message="Deine eingegebene Erinnerung wurde noch nicht gespeichert."
        confirmLabel="Verwerfen" onCancel={() => setConfirmDiscard(false)} onConfirm={reset} />
    </Modal>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingBottom: 8 },
  kicker: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 0.1 },
  heading: { fontFamily: fonts.display, fontSize: 28, marginTop: 5 },
  label: { fontFamily: fonts.semibold, fontSize: 15 },
  field: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 13, fontFamily: fonts.body, fontSize: 16 },
  body: { minHeight: 200, textAlignVertical: 'top', lineHeight: 24 },
  hint: { fontFamily: fonts.body, fontSize: 13, lineHeight: 20 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
});
