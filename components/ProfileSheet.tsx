import React, { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Button, ConfirmDialog, ErrorNote, IconButton, Press, useTopPad } from './kit';
import { BrandMark } from './Brand';
import { BackupPanel } from './BackupPanel';
import { uid, useMemoria } from '@/context/MemoriaContext';
import { emptyProfile, isProfileDate, normalizeProfile, normalizeProfileDate, UserProfile } from '@/context/profile';
import { useColors } from '@/hooks/useColors';
import { errorText } from '@/hooks/useRecorder';
import { fonts } from '@/constants/fonts';
import { validateMistralKey } from '@/lib/api';
import { deleteMistralApiKey, getMistralApiKey, saveMistralApiKey } from '@/context/mistral-key';

type BasicKey = 'name' | 'birthday' | 'weddingAnniversary' | 'partnerName' | 'motherName' | 'fatherName';

const clone = (p: UserProfile): UserProfile => ({ ...p, customFields: p.customFields.map((f) => ({ ...f })) });

export function ProfileSheet({ onRestored }: { onRestored?: () => void } = {}) {
  const colors = useColors();
  const top = useTopPad();
  const insets = useSafeAreaInsets();
  const { profile, saveProfile, profileOpen, closeProfile, ready } = useMemoria();
  const [draft, setDraft] = useState<UserProfile>(emptyProfile);
  const [saving, setSaving] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showValidation, setShowValidation] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDeleteMistralKey, setConfirmDeleteMistralKey] = useState(false);
  const [mistralKeyInput, setMistralKeyInput] = useState('');
  const [mistralKeySaved, setMistralKeySaved] = useState(false);
  const [mistralKeyBusy, setMistralKeyBusy] = useState(false);
  const [mistralKeyError, setMistralKeyError] = useState<string | null>(null);
  const [mistralKeyNotice, setMistralKeyNotice] = useState<string | null>(null);
  const lock = useRef(false);
  const baseline = useRef('');
  const profileRef = useRef(profile);
  profileRef.current = profile;

  // Fresh draft from the latest saved profile each time the sheet opens.
  useEffect(() => {
    if (profileOpen) {
      const p = clone(profileRef.current);
      setDraft(p);
      baseline.current = JSON.stringify(p);
      setError(null);
      setShowValidation(false);
      setConfirmDiscard(false);
      setMistralKeyInput('');
      setMistralKeyError(null);
      setMistralKeyNotice(null);
      void getMistralApiKey().then((key) => setMistralKeySaved(Boolean(key))).catch((e) => {
        setMistralKeyError(errorText(e, 'Der lokale Mistral-Schlüssel konnte nicht gelesen werden.'));
      });
    }
  }, [profileOpen]);

  const dirty = JSON.stringify(draft) !== baseline.current;
  const set = (key: BasicKey) => (v: string) => {
    setError(null);
    setDraft((d) => ({ ...d, [key]: v }));
  };
  const setField = (id: string, patch: { label?: string; value?: string }) => {
    setError(null);
    setDraft((d) => ({ ...d, customFields: d.customFields.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
  };
  const addField = () => setDraft((d) => (d.customFields.length >= 30 ? d : { ...d, customFields: [...d.customFields, { id: uid(), label: '', value: '' }] }));
  const removeField = (id: string) => setDraft((d) => ({ ...d, customFields: d.customFields.filter((f) => f.id !== id) }));
  const saveMistralKey = async () => {
    const key = mistralKeyInput.trim();
    if (!key || mistralKeyBusy) return;
    setMistralKeyBusy(true);
    setMistralKeyError(null);
    setMistralKeyNotice(null);
    try {
      await validateMistralKey({ headers: { Authorization: `Bearer ${key}` } });
      await saveMistralApiKey(key);
      setMistralKeyInput('');
      setMistralKeySaved(true);
      setMistralKeyNotice('Der Schlüssel wurde geprüft und lokal gespeichert.');
    } catch (e) {
      setMistralKeyError(errorText(e, 'Der Schlüssel konnte nicht geprüft und gespeichert werden.'));
    } finally {
      setMistralKeyBusy(false);
    }
  };
  const removeMistralKey = async () => {
    setConfirmDeleteMistralKey(false);
    setMistralKeyBusy(true);
    setMistralKeyError(null);
    setMistralKeyNotice(null);
    try {
      await deleteMistralApiKey();
      setMistralKeyInput('');
      setMistralKeySaved(false);
      setMistralKeyNotice('Der lokale Mistral-Schlüssel wurde entfernt.');
    } catch (e) {
      setMistralKeyError(errorText(e, 'Der Schlüssel konnte nicht entfernt werden.'));
    } finally {
      setMistralKeyBusy(false);
    }
  };

  const close = () => {
    if (lock.current || backupBusy) return;
    if (dirty) setConfirmDiscard(true);
    else closeProfile();
  };
  const discard = () => { setConfirmDiscard(false); closeProfile(); };

  const save = async () => {
    if (lock.current || backupBusy || !ready) return;
    lock.current = true;
    setSaving(true);
    setError(null);
    setShowValidation(true);
    try {
      const clean = normalizeProfile(draft);
      await saveProfile(clean);
      closeProfile();
    } catch (e) {
      setError(errorText(e, 'Dein Profil konnte nicht gespeichert werden. Deine Eingaben bleiben hier erhalten.'));
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  const fieldStyle = [s.field, { backgroundColor: colors.card, color: colors.foreground, borderColor: colors.border }];
  const input = (key: BasicKey, label: string, testID: string, opts: { placeholder: string; date?: boolean }) => {
    const invalidDate = Boolean(opts.date && showValidation && !isProfileDate(normalizeProfileDate(draft[key])));
    return (
    <View style={s.group}>
      <Text style={[s.label, { color: colors.foreground }]}>{label}</Text>
      <TextInput testID={testID} accessibilityLabel={label} value={draft[key]} onChangeText={set(key)} editable={!saving && !backupBusy}
        placeholder={opts.placeholder} placeholderTextColor={colors.mutedForeground}
        maxLength={opts.date ? 32 : 200}
        keyboardType={opts.date ? 'numbers-and-punctuation' : 'default'}
        autoCapitalize={opts.date ? 'none' : 'words'} autoCorrect={false}
        onBlur={opts.date ? () => {
          setShowValidation(true);
          setDraft((d) => ({ ...d, [key]: normalizeProfileDate(d[key]) }));
        } : undefined}
        style={[fieldStyle, invalidDate && { borderColor: colors.destructive }]} />
      {opts.date && <Text accessibilityLiveRegion="polite" style={[s.hint, { color: invalidDate ? colors.destructive : colors.mutedForeground }]}>
        {invalidDate ? 'Bitte prüfe dieses Datum, z. B. 14.03.1988.' : 'TT.MM.JJJJ · Punkte werden bei Bedarf ergänzt.'}
      </Text>}
    </View>
  );
  };

  return (
    <Modal visible={profileOpen} animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={0} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[s.header, { paddingTop: top + 8 }]}>
          <View style={{ flex: 1 }}>
            <BrandMark size={22} />
            <Text style={[s.kicker, { color: colors.mutedForeground }]}>Persönliche Angaben</Text>
            <Text style={[s.heading, { color: colors.foreground }]} accessibilityRole="header">Mein Profil</Text>
          </View>
          <IconButton icon="x" label="Profil schließen" onPress={close} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          contentContainerStyle={{ padding: 22, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 16) + 20, gap: 14 }}>
          <View style={[s.privacy, { backgroundColor: colors.secondary }]}>
            <Feather name="lock" size={15} color={colors.primary} style={{ marginTop: 2 }} />
            <Text style={[s.hint, { color: colors.foreground, flex: 1 }]}>
              Alles ist freiwillig und wird nur auf diesem Gerät gespeichert. Memoria sendet dein Profil erst mit einer Chat-Anfrage an die KI, nachdem du der KI-Nutzung zugestimmt hast.
            </Text>
          </View>

          <Text style={[s.section, { color: colors.mutedForeground }]}>KI-ZUGANG</Text>
          <View style={[s.privacy, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
            <Feather name="key" size={15} color={colors.primary} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[s.label, { color: colors.foreground }]}>Eigener Mistral API-Key</Text>
              <Text style={[s.hint, { color: colors.mutedForeground }]}>
                {mistralKeySaved
                  ? 'Ein Schlüssel ist auf diesem Gerät gespeichert. Er wird nicht im Memoria-Backup gesichert.'
                  : 'Erstelle einen API-Key in deinem Mistral-Konto und füge ihn hier ein.'}
              </Text>
              <TextInput
                testID="mistral-api-key-input"
                accessibilityLabel="Mistral API-Key"
                value={mistralKeyInput}
                onChangeText={(value) => { setMistralKeyInput(value); setMistralKeyError(null); setMistralKeyNotice(null); }}
                placeholder={mistralKeySaved ? 'Neuen Schlüssel zum Ersetzen eingeben' : 'Mistral API-Key'}
                placeholderTextColor={colors.mutedForeground}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={512}
                editable={!mistralKeyBusy && !backupBusy}
                style={[s.field, { color: colors.foreground, borderColor: colors.border, marginTop: 4 }]}
              />
            </View>
          </View>
          <Text style={[s.hint, { color: colors.mutedForeground }]}>
            Mobil wird der Schlüssel verschlüsselt im Geräteschlüsselbund gespeichert; in der Webapp liegt er im lokalen Browserspeicher. Bei KI-Anfragen wird er direkt über HTTPS an Mistral gesendet, aber nicht mit exportiert. Mistral berechnet die Nutzung deinem Mistral-Konto.
          </Text>
          {mistralKeyError && <ErrorNote message={mistralKeyError} />}
          {mistralKeyNotice && <Text accessibilityLiveRegion="polite" style={[s.hint, { color: colors.primary }]}>{mistralKeyNotice}</Text>}
          <Button
            testID="mistral-api-key-save"
            title={mistralKeySaved ? 'Neuen Schlüssel prüfen und speichern' : 'Schlüssel prüfen und speichern'}
            icon="check"
            loading={mistralKeyBusy}
            disabled={!mistralKeyInput.trim() || mistralKeyBusy || backupBusy}
            onPress={() => { void saveMistralKey(); }}
          />
          {mistralKeySaved && (
            <Button
              testID="mistral-api-key-delete"
              title="Gespeicherten Schlüssel entfernen"
              icon="trash-2"
              variant="ghost"
              disabled={mistralKeyBusy || backupBusy}
              onPress={() => setConfirmDeleteMistralKey(true)}
            />
          )}

          <Text style={[s.section, { color: colors.mutedForeground }]}>DATEN SICHERN</Text>
          <BackupPanel disabled={dirty || saving || !ready} onRestored={() => onRestored?.()} onBusyChange={setBackupBusy} />

          <Text style={[s.section, { color: colors.mutedForeground }]}>ÜBER DICH</Text>
          {input('name', 'Dein Name', 'profile-name', { placeholder: 'Wie heißt du?' })}
          {input('birthday', 'Geburtstag', 'profile-birthday', { placeholder: '14.03.1988', date: true })}

          <Text style={[s.section, { color: colors.mutedForeground }]}>PARTNERSCHAFT</Text>
          {input('partnerName', 'Name deines Partners oder deiner Partnerin', 'profile-partner-name', { placeholder: 'Name' })}
          {input('weddingAnniversary', 'Hochzeitstag', 'profile-wedding-anniversary', { placeholder: '22.06.2015', date: true })}

          <Text style={[s.section, { color: colors.mutedForeground }]}>FAMILIE</Text>
          {input('motherName', 'Name deiner Mutter', 'profile-mother-name', { placeholder: 'Name' })}
          {input('fatherName', 'Name deines Vaters', 'profile-father-name', { placeholder: 'Name' })}

          <Text style={[s.section, { color: colors.mutedForeground }]}>WEITERE ANGABEN</Text>
          {draft.customFields.length === 0 && (
            <Text style={[s.hint, { color: colors.mutedForeground }]}>
              Zum Beispiel Lieblingsessen, Allergien oder der Name deines Hundes.
            </Text>
          )}
          {draft.customFields.map((f, i) => (
            <View key={f.id} style={[s.custom, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={s.customHead}>
                <TextInput testID={`profile-custom-label-${i}`} accessibilityLabel={`Bezeichnung für eigenes Feld ${i + 1}`}
                  value={f.label} onChangeText={(v) => setField(f.id, { label: v })} editable={!saving && !backupBusy} maxLength={80}
                  placeholder="Bezeichnung" placeholderTextColor={colors.mutedForeground}
                  style={[s.customLabel, { color: colors.foreground }]} />
                <IconButton testID={`profile-custom-delete-${i}`} icon="trash-2" tone="danger"
                  label={`Eigenes Feld ${i + 1} entfernen`} onPress={() => { if (!saving && !backupBusy) removeField(f.id); }} />
              </View>
              <View style={[s.divider, { backgroundColor: colors.border }]} />
              <TextInput testID={`profile-custom-value-${i}`} accessibilityLabel={`Inhalt für eigenes Feld ${i + 1}`}
                value={f.value} onChangeText={(v) => setField(f.id, { value: v })} editable={!saving && !backupBusy} maxLength={2000} multiline
                placeholder="Inhalt" placeholderTextColor={colors.mutedForeground}
                style={[s.customValue, { color: colors.foreground }]} />
            </View>
          ))}
          <Press testID="profile-add-field" label="Eigenes Feld hinzufügen" onPress={addField}
            disabled={saving || backupBusy || draft.customFields.length >= 30}
            style={[s.add, { borderColor: colors.border }]}>
            <Feather name="plus" size={16} color={colors.primary} />
            <Text style={[s.addText, { color: colors.primary }]}>Eigenes Feld hinzufügen</Text>
          </Press>

          {error && <ErrorNote message={error} onRetry={() => { void save(); }} />}
          <Button testID="profile-save" title="Profil speichern" icon="check" loading={saving} disabled={!ready || saving || backupBusy}
            onPress={() => { void save(); }} style={{ marginTop: 6 }} />
          <Button title="Abbrechen" variant="ghost" disabled={saving || backupBusy} onPress={close} />
        </ScrollView>
      </KeyboardAvoidingView>
      <ConfirmDialog visible={confirmDiscard} title="Änderungen verwerfen?"
        message="Deine Profiländerungen wurden noch nicht gespeichert."
        confirmLabel="Verwerfen" onCancel={() => setConfirmDiscard(false)} onConfirm={discard} />
      <ConfirmDialog visible={confirmDeleteMistralKey} title="Mistral-Schlüssel entfernen?"
        message="Memoria kann danach keine KI-Anfragen mehr an Mistral senden, bis du einen Schlüssel speicherst."
        confirmLabel="Schlüssel entfernen" onCancel={() => setConfirmDeleteMistralKey(false)} onConfirm={() => { void removeMistralKey(); }} />
    </Modal>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingBottom: 8 },
  kicker: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 0.1 },
  heading: { fontFamily: fonts.display, fontSize: 28, marginTop: 5 },
  privacy: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 16 },
  section: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1.2, marginTop: 12 },
  group: { gap: 6 },
  label: { fontFamily: fonts.semibold, fontSize: 15 },
  field: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 13, fontFamily: fonts.body, fontSize: 16 },
  hint: { fontFamily: fonts.body, fontSize: 13, lineHeight: 20 },
  custom: { borderWidth: 1, borderRadius: 16, paddingLeft: 14, paddingRight: 4, paddingVertical: 4 },
  customHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  customLabel: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, paddingVertical: 10 },
  divider: { height: StyleSheet.hairlineWidth, marginRight: 10 },
  customValue: { fontFamily: fonts.body, fontSize: 16, paddingVertical: 10, paddingRight: 10, minHeight: 44, textAlignVertical: 'top' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed' },
  addText: { fontFamily: fonts.semibold, fontSize: 15 },
});
