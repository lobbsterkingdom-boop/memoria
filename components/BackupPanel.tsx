import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Button, ErrorNote, Press, useTopPad } from './kit';
import { useBackup } from '@/hooks/useBackup';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';

function formatExported(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function BackupRestoredNotice({ onDismiss }: { onDismiss: () => void }) {
  const colors = useColors();
  const top = useTopPad();
  return (
    <View accessibilityLiveRegion="polite" style={[s.restored, { top, backgroundColor: colors.secondary, borderColor: colors.border }]}>
      <Feather name="check-circle" size={19} color={colors.primary} />
      <Text style={[s.hint, { color: colors.foreground, flex: 1 }]}>Deine Daten wurden zusammengeführt und auf diesem Gerät gespeichert.</Text>
      <Press label="Bestätigung schließen" onPress={onDismiss} style={s.dismiss}>
        <Feather name="x" size={20} color={colors.primary} />
      </Press>
    </View>
  );
}

export function BackupPanel({ disabled, onRestored, onBusyChange }: { disabled: boolean; onRestored: () => void; onBusyChange?: (busy: boolean) => void }) {
  const colors = useColors();
  const { busy, error, status, preview, exportData, selectImport, confirmImport, cancelImport } = useBackup(onRestored);
  const off = disabled || busy;
  useEffect(() => { onBusyChange?.(busy); return () => onBusyChange?.(false); }, [busy, onBusyChange]);

  const Point = ({ icon, text }: { icon: keyof typeof Feather.glyphMap; text: string }) => (
    <View style={s.point}>
      <Feather name={icon} size={14} color={colors.primary} style={{ marginTop: 3 }} />
      <Text style={[s.hint, { color: colors.foreground, flex: 1 }]}>{text}</Text>
    </View>
  );

  return (
    <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={s.head}>
        <View style={[s.badge, { backgroundColor: colors.secondary }]}>
          <Feather name="smartphone" size={17} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.title, { color: colors.foreground }]} accessibilityRole="header">Auf neues Handy übertragen</Text>
          <Text style={[s.hint, { color: colors.mutedForeground }]}>Eine Datei mit allem: Erinnerungen, Abschriften, Profil, To-dos, Chat und Entwurf.</Text>
        </View>
      </View>

      <Text style={[s.hint, { color: colors.mutedForeground }]}>
        Nicht enthalten: Original-Audio, Berechtigungen und deine KI-Zustimmung. Beim Sichern wird nichts an die KI oder ins Internet gesendet.
      </Text>

      <View style={[s.warn, { backgroundColor: colors.destructive + '10', borderColor: colors.destructive + '30' }]}>
        <Feather name="shield" size={15} color={colors.destructive} style={{ marginTop: 2 }} />
        <Text style={[s.hint, { color: colors.foreground, flex: 1 }]}>
          Die Backupdatei ist nicht verschlüsselt und enthält persönliche Angaben im Klartext. Bewahre sie privat auf und übertrage sie nur über Dateien, AirDrop oder deinen eigenen sicheren Speicher.
        </Text>
      </View>

      {disabled && !busy && (
        <Text accessibilityLiveRegion="polite" style={[s.hint, { color: colors.mutedForeground }]}>
          Du hast ungespeicherte Profiländerungen. Speichere oder verwirf sie zuerst, dann ist das Backup wieder verfügbar.
        </Text>
      )}

      {!preview && (
        <View style={s.actions}>
          <Button testID="backup-export" title="Exportieren" icon="upload" variant="soft" disabled={off} onPress={() => { void exportData(); }} />
          <Button testID="backup-import" title="Backupdatei auswählen" icon="download" variant="ghost" disabled={off} onPress={() => { void selectImport(); }} />
          <Text style={[s.small, { color: colors.mutedForeground }]}>Nur Memoria-Backups (JSON) – keine Audio- oder Textdateien, keine Ordner.</Text>
        </View>
      )}

      {preview && (
        <View style={[s.preview, { borderColor: colors.border, backgroundColor: colors.background }]}>
          <Text style={[s.label, { color: colors.foreground }]} numberOfLines={2}>{preview.fileName}</Text>
          <Text style={[s.small, { color: colors.mutedForeground }]}>Erstellt am {formatExported(preview.exportedAt)}</Text>
          <View style={s.counts}>
            {[
              ['Erinnerungen', preview.notes], ['Einträge', preview.entries], ['To-dos', preview.todos], ['Chat', preview.chat],
            ].map(([k, v]) => (
              <View key={k as string} style={[s.count, { backgroundColor: colors.secondary }]}>
                <Text style={[s.countNum, { color: colors.foreground }]}>{v}</Text>
                <Text style={[s.small, { color: colors.mutedForeground }]}>{k}</Text>
              </View>
            ))}
          </View>
          <Text style={[s.small, { color: colors.mutedForeground }]}>{preview.hasProfile ? 'Mit Profilangaben' : 'Ohne Profilangaben'}</Text>
          <Text style={[s.label, { color: colors.foreground, marginTop: 4 }]}>So wird zusammengeführt</Text>
          <Point icon="check" text="Deine Daten auf diesem Gerät bleiben erhalten. Identische Einträge werden nicht doppelt angelegt." />
          <Point icon="git-branch" text="Weichen zwei Fassungen desselben Eintrags ab, bleiben beide getrennt erhalten." />
          <Point icon="user" text="Vorhandene Profilwerte bleiben. Importierte Werte füllen nur leere Felder; Abweichungen werden als eigene Felder gespeichert." />
          <Point icon="edit-3" text="Dein aktueller Entwurf bleibt erhalten. Ein abweichender importierter Entwurf wird darunter ergänzt." />
          <Text style={[s.small, { color: colors.mutedForeground }]}>Beende laufende Aufnahmen vor dem Import. Nach der Übernahme wird die App-Ansicht neu geladen.</Text>
          <View style={s.actions}>
            <Button testID="backup-confirm" title="Zusammenführen" icon="git-merge" loading={busy} disabled={off} onPress={() => { void confirmImport(); }} />
            <Button testID="backup-cancel" title="Abbrechen" variant="ghost" disabled={busy} onPress={cancelImport} />
          </View>
          <Text style={[s.small, { color: colors.mutedForeground }]}>Abbrechen ändert nichts.</Text>
        </View>
      )}

      {busy && (
        <View style={s.point} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[s.hint, { color: colors.mutedForeground }]}>Einen Moment bitte …</Text>
        </View>
      )}
      {status && !error && (
        <View style={s.point} accessibilityLiveRegion="polite">
          <Feather name="check-circle" size={15} color={colors.primary} style={{ marginTop: 2 }} />
          <Text style={[s.hint, { color: colors.foreground, flex: 1 }]}>{status}</Text>
        </View>
      )}
      {error && <ErrorNote message={error} />}
    </View>
  );
}

const s = StyleSheet.create({
  restored: { position: 'absolute', left: 16, right: 16, zIndex: 200, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10, flexDirection: 'row', alignItems: 'center' },
  dismiss: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.semibold, fontSize: 16, marginBottom: 2 },
  hint: { fontFamily: fonts.body, fontSize: 13, lineHeight: 20 },
  small: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
  label: { fontFamily: fonts.semibold, fontSize: 14 },
  warn: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  actions: { gap: 8 },
  preview: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  count: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, minWidth: 72 },
  countNum: { fontFamily: fonts.semibold, fontSize: 16 },
  point: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  row: { flexDirection: 'row', gap: 10, marginTop: 6 },
});
