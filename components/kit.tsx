import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';

export const WEB_TOP = Platform.OS === 'web' ? 67 : 0;
export const WEB_BOTTOM = Platform.OS === 'web' ? 84 : 0;

export function useTopPad() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'web' ? WEB_TOP : insets.top + 8;
}
export function useTabBottomPad() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'web' ? WEB_BOTTOM + 16 : insets.bottom + 72;
}

export function catColor(colors: ReturnType<typeof useColors>, c: string) {
  switch (c) {
    case 'Menschen': return colors.catMenschen;
    case 'Arbeit': return colors.catArbeit;
    case 'Wissen': return colors.catWissen;
    default: return colors.catAlltag;
  }
}

export function formatDay(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
}
export function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}
export function relativeDay(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Gestern';
  if (diff < 7) return `Vor ${diff} Tagen`;
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
}

export function Press({
  onPress, style, children, disabled, testID, label, accessibilityState,
}: {
  onPress?: () => void; style?: StyleProp<ViewStyle>; children: React.ReactNode; disabled?: boolean; testID?: string; label?: string;
  accessibilityState?: import('react-native').AccessibilityState;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [style, { opacity: disabled ? 0.45 : pressed ? 0.82 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
    >
      {children}
    </Pressable>
  );
}

export function Button({
  title, onPress, variant = 'primary', icon, loading, disabled, testID, style,
}: {
  title: string; onPress: () => void; variant?: 'primary' | 'soft' | 'ghost' | 'danger'; icon?: keyof typeof Feather.glyphMap;
  loading?: boolean; disabled?: boolean; testID?: string; style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  const bg = variant === 'primary' ? colors.primary : variant === 'danger' ? colors.destructive : variant === 'soft' ? colors.secondary : 'transparent';
  const fg = variant === 'primary' ? colors.primaryForeground : variant === 'danger' ? colors.destructiveForeground : colors.primary;
  return (
    <Press testID={testID} onPress={onPress} disabled={disabled || loading} label={title}
      style={[styles.btn, { backgroundColor: bg, borderRadius: 999 }, variant === 'ghost' && { borderWidth: 1, borderColor: colors.border }, style]}>
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon ? <Feather name={icon} size={17} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
    </Press>
  );
}

export function IconButton({ icon, onPress, label, tone = 'default', testID }: {
  icon: keyof typeof Feather.glyphMap; onPress: () => void; label: string; tone?: 'default' | 'danger'; testID?: string;
}) {
  const colors = useColors();
  return (
    <Press testID={testID} label={label} onPress={onPress}
      style={[styles.iconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Feather name={icon} size={18} color={tone === 'danger' ? colors.destructive : colors.foreground} />
    </Press>
  );
}

export function CategoryTag({ category }: { category: string }) {
  const colors = useColors();
  const c = catColor(colors, category);
  return (
    <View style={[styles.tag, { backgroundColor: c + '22' }]}>
      <View style={[styles.dot, { backgroundColor: c }]} />
      <Text style={[styles.tagText, { color: colors.foreground }]}>{category}</Text>
    </View>
  );
}

export function ErrorNote({ message, onRetry, retryLabel = 'Erneut versuchen', extra }: {
  message: string; onRetry?: () => void; retryLabel?: string; extra?: React.ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={[styles.error, { backgroundColor: colors.destructive + '14', borderColor: colors.destructive + '40' }]}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Feather name="alert-circle" size={18} color={colors.destructive} style={{ marginTop: 1 }} />
        <Text style={[styles.errorText, { color: colors.foreground }]}>{message}</Text>
      </View>
      {(onRetry || extra) && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          {onRetry && <Button title={retryLabel} icon="rotate-cw" variant="soft" onPress={onRetry} />}
          {extra}
        </View>
      )}
    </View>
  );
}

function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(35,48,47,0.38)' }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Schließen" />
        <View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 20) + 4 }]}>
          {children}
        </View>
      </View>
    </Modal>
  );
}

export function ConfirmDialog({ visible, title, message, confirmLabel, onConfirm, onCancel }: {
  visible: boolean; title: string; message: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void;
}) {
  const colors = useColors();
  return (
    <Sheet visible={visible} onClose={onCancel}>
      <Text style={[styles.sheetTitle, { color: colors.foreground }]}>{title}</Text>
      <Text style={[styles.sheetBody, { color: colors.mutedForeground }]}>{message}</Text>
      <View style={styles.sheetRow}>
        <Button title="Abbrechen" variant="ghost" onPress={onCancel} style={{ flex: 1 }} />
        <Button testID="confirm-delete" title={confirmLabel} variant="danger" onPress={onConfirm} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

export function PromptDialog({ visible, title, initial, multiline, onSave, onCancel, error, children }: {
  visible: boolean; title: string; initial: string; multiline?: boolean; onSave: (v: string) => void; onCancel: () => void;
  error?: string | null; children?: React.ReactNode;
}) {
  const colors = useColors();
  const [value, setValue] = useState(initial);
  const [lastInitial, setLastInitial] = useState(initial);
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setValue(initial);
  }
  return (
    <Sheet visible={visible} onClose={onCancel}>
      <Text style={[styles.sheetTitle, { color: colors.foreground }]}>{title}</Text>
      <TextInput
        value={value}
        onChangeText={setValue}
        multiline={multiline}
        autoFocus
        style={[styles.input, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border },
          multiline && { minHeight: 180, maxHeight: 320, textAlignVertical: 'top' }]}
        placeholderTextColor={colors.mutedForeground}
      />
      {children}
      {error ? <Text style={[styles.sheetBody, { color: colors.destructive, marginTop: 8 }]}>{error}</Text> : null}
      <View style={styles.sheetRow}>
        <Button title="Abbrechen" variant="ghost" onPress={onCancel} style={{ flex: 1 }} />
        <Button title="Sichern" onPress={() => onSave(value)} disabled={!value.trim()} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

export function StorageBanner({ message, onRetry, onDismiss }: { message: string; onRetry: () => void; onDismiss: () => void }) {
  const colors = useColors();
  const top = useTopPad();
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: top, paddingHorizontal: 14 }]}>
      <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: colors.card, borderColor: colors.destructive + '66' }]}>
        <Feather name="alert-triangle" size={18} color={colors.destructive} />
        <Text style={[styles.errorText, { color: colors.foreground }]}>{message}</Text>
        <Press label="Erneut speichern" onPress={onRetry} style={[styles.bannerBtn, { backgroundColor: colors.secondary }]}>
          <Feather name="rotate-cw" size={15} color={colors.primary} />
        </Press>
        <Press label="Hinweis schließen" onPress={onDismiss} style={styles.bannerBtn}>
          <Feather name="x" size={15} color={colors.mutedForeground} />
        </Press>
      </View>
    </View>
  );
}

export function LoadErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  const colors = useColors();
  const top = useTopPad();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: top + 40, paddingHorizontal: 24, gap: 16 }}>
      <Text style={[styles.sheetTitle, { color: colors.foreground, fontSize: 30 }]}>Kurz innehalten.</Text>
      <ErrorNote message={message} onRetry={onRetry} retryLabel="Erneut laden" />
      <Text style={[styles.sheetBody, { color: colors.mutedForeground }]}>
        Memoria startet nicht mit einer leeren Sammlung, solange deine Daten nicht sicher gelesen wurden.
        Schließe die App ganz und öffne sie erneut, falls es weiterhin nicht klappt.
      </Text>
    </View>
  );
}

export function ConsentModal({ visible, onAccept, onCancel }: { visible: boolean; onAccept: () => void; onCancel: () => void }) {
  const colors = useColors();
  const [a, setA] = useState(false);
  const [b, setB] = useState(false);
  const Check = ({ on, toggle, text }: { on: boolean; toggle: () => void; text: string }) => (
    <Pressable onPress={toggle} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={styles.checkRow}>
      <View style={[styles.check, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : colors.card }]}>
        {on && <Feather name="check" size={14} color={colors.primaryForeground} />}
      </View>
      <Text style={[styles.sheetBody, { color: colors.foreground, flex: 1, marginTop: 0 }]}>{text}</Text>
    </Pressable>
  );
  return (
    <Sheet visible={visible} onClose={onCancel}>
      <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false}>
        <View style={[styles.consentBadge, { backgroundColor: colors.accentSoft }]}>
          <Feather name="shield" size={18} color={colors.accentForeground} />
        </View>
        <Text style={[styles.sheetTitle, { color: colors.foreground }]}>Bevor wir anfangen</Text>
        <Text style={[styles.sheetBody, { color: colors.mutedForeground }]}>
          Deine Erinnerungen und To-dos werden auf diesem Gerät gespeichert. Für KI-Funktionen sendet Memoria Daten an einen KI-Dienst:
          Audio für Abschriften, Texte zum Einordnen sowie Erinnerungen, To-dos und Profilangaben für den Chat und persönliche Hinweise.
          Hinweise werden während der App-Nutzung regelmäßig aktualisiert. Die Daten werden lokal gespeichert;
          es gibt kein Konto und keine synchronisierte Sicherung.
        </Text>
        <View style={{ gap: 14, marginTop: 18 }}>
          <Check on={a} toggle={() => setA(!a)} text="Ich verstehe, dass Audio, Erinnerungen, To-dos und Profilangaben für die KI-Funktionen an einen KI-Dienst gesendet werden." />
          <Check on={b} toggle={() => setB(!b)} text="Ich nehme Gespräche nur auf, wenn alle Beteiligten zugestimmt haben." />
        </View>
      </ScrollView>
      <View style={styles.sheetRow}>
        <Button title="Später" variant="ghost" onPress={onCancel} style={{ flex: 1 }} />
        <Button testID="consent-accept" title="Einverstanden" disabled={!a || !b} onPress={onAccept} style={{ flex: 1.4 }} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20, height: 50 },
  btnText: { fontFamily: fonts.semibold, fontSize: 15 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  tagText: { fontFamily: fonts.medium, fontSize: 12 },
  error: { borderWidth: 1, borderRadius: 16, padding: 14 },
  errorText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, flex: 1 },
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, width: '100%', maxWidth: 560, alignSelf: 'center' },
  sheetTitle: { fontFamily: fonts.display, fontSize: 24, marginBottom: 6 },
  sheetBody: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, marginTop: 4 },
  sheetRow: { flexDirection: 'row', gap: 10, marginTop: 22 },
  input: { borderWidth: 1, borderRadius: 16, padding: 14, fontFamily: fonts.body, fontSize: 16, lineHeight: 23, marginTop: 12 },
  checkRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, padding: 12 },
  bannerBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  consentBadge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
});
