import React, { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import { Press } from '@/components/kit';
import { calendarDays, shiftMonth } from '@/context/todo-calendar';
import { localDate } from '@/context/todos';
import { formatPickerTime } from '@/context/todo-picker';
import { useClockDrag } from '@/hooks/useClockDrag';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';

const WEEK = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const toDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const fullDate = (iso: string) => toDate(iso).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const monthTitle = (month: string) => toDate(`${month}-01`).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
const pad = (n: number) => String(n).padStart(2, '0');
const webDragStyle: ViewStyle & { touchAction: 'none' } = { touchAction: 'none' };

/* ---------- Embedded month calendar ---------- */
export function DatePickerPanel({ value, index, disabled, onPick, onClose }: {
  value: string | null; index: number; disabled?: boolean; onPick: (iso: string) => void; onClose: () => void;
}) {
  const colors = useColors();
  const today = localDate();
  const [month, setMonth] = useState((value ?? today).slice(0, 7));
  const days = useMemo(() => calendarDays(month), [month]);
  return (
    <View testID={`date-picker-${index}`} style={[p.panel, { backgroundColor: colors.background, borderColor: colors.border }]}>
      <View style={p.head}>
        <Text accessibilityRole="header" numberOfLines={2} style={[p.title, { color: colors.foreground }]}>{monthTitle(month)}</Text>
        <Press testID={`date-picker-today-${index}`} label="Zu heute springen" disabled={disabled} onPress={() => setMonth(today.slice(0, 7))}
          style={[p.pill, { backgroundColor: colors.secondary }]}>
          <Text style={[p.pillText, { color: colors.primary }]}>Heute</Text>
        </Press>
        <Press testID={`date-picker-prev-${index}`} label="Vorheriger Monat" disabled={disabled} onPress={() => setMonth((m) => shiftMonth(m, -1))} style={p.nav}>
          <Feather name="chevron-left" size={19} color={colors.primary} />
        </Press>
        <Press testID={`date-picker-next-${index}`} label="Nächster Monat" disabled={disabled} onPress={() => setMonth((m) => shiftMonth(m, 1))} style={p.nav}>
          <Feather name="chevron-right" size={19} color={colors.primary} />
        </Press>
      </View>
      <View style={p.grid}>
        {WEEK.map((w) => <View key={w} style={p.cell}><Text style={[p.week, { color: colors.mutedForeground }]}>{w}</Text></View>)}
        {days.map((d) => {
          const inMonth = d.slice(0, 7) === month;
          const sel = d === value;
          const isToday = d === today;
          return (
            <View key={d} style={p.cell}>
              <Press testID={`date-picker-day-${d}-${index}`} label={`${fullDate(d)}${isToday ? ', heute' : ''}`} accessibilityState={{ selected: sel }}
                disabled={disabled} onPress={() => { onPick(d); if (!inMonth) setMonth(d.slice(0, 7)); }}
                style={[p.day, sel && { backgroundColor: colors.primary }, !sel && isToday && { borderWidth: 1.5, borderColor: colors.accent }]}>
                <Text style={[p.num, { color: sel ? colors.primaryForeground : isToday ? colors.accent : inMonth ? colors.foreground : colors.mutedForeground, opacity: inMonth || sel ? 1 : 0.5 }]}>
                  {Number(d.slice(8))}
                </Text>
              </Press>
            </View>
          );
        })}
      </View>
      <View style={p.foot}>
        <Text style={[p.small, { color: colors.mutedForeground, flex: 1 }]} numberOfLines={2}>{value ? fullDate(value) : 'Tippe auf einen Tag.'}</Text>
        <Press testID={`date-picker-close-${index}`} label="Kalender schließen" onPress={onClose} style={[p.pill, { backgroundColor: colors.secondary }]}>
          <Text style={[p.pillText, { color: colors.primary }]}>Fertig</Text>
        </Press>
      </View>
    </View>
  );
}

/* ---------- Analog 24h clock ---------- */
type Mode = 'hour' | 'minute';
export function TimePickerPanel({ value, index, disabled, onApply, onCancel, onClear }: {
  value: string; index: number; disabled?: boolean; onApply: (hhmm: string) => void; onCancel: () => void; onClear: () => void;
}) {
  const colors = useColors();
  const init = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  const valid = !!init && Number(init[1]) < 24 && Number(init[2]) < 60;
  const [hour, setHour] = useState(valid ? Number(init![1]) : 9);
  const [minute, setMinute] = useState(valid ? Number(init![2]) : 0);
  const [mode, setMode] = useState<Mode>('hour');
  const [size, setSize] = useState(0);

  const onLayout = (e: LayoutChangeEvent) => setSize(Math.min(e.nativeEvent.layout.width, 264));
  const { faceRef, panHandlers } = useClockDrag({
    mode, disabled, onHour: setHour, onMinute: setMinute, onHourEnd: () => setMode('minute'),
  });
  const step = (d: number) => mode === 'hour' ? setHour((h) => (h + d + 24) % 24) : setMinute((m) => (m + d + 60) % 60);

  const c = size / 2;
  const outer = size * 0.4, inner = size * 0.24;
  const pos = (frac: number, r: number) => ({ x: c + r * Math.sin(frac * 2 * Math.PI), y: c - r * Math.cos(frac * 2 * Math.PI) });
  const handR = mode === 'hour' ? (hour === 0 || hour > 12 ? inner : outer) : outer;
  const handFrac = mode === 'hour' ? (hour % 12) / 12 : minute / 60;
  const tip = pos(handFrac, handR);
  const btn = 30;

  const hours = Array.from({ length: 24 }, (_, h) => h);
  const minutes = Array.from({ length: 60 }, (_, m) => m);

  return (
    <View testID={`time-picker-${index}`} style={[p.panel, { backgroundColor: colors.background, borderColor: colors.border }]}>
      <View style={p.readout}>
        <Press testID={`clock-mode-hour-${index}`} label={`Stunde wählen, aktuell ${hour}`} disabled={disabled} accessibilityState={{ selected: mode === 'hour' }} onPress={() => setMode('hour')}
          style={[p.seg, { backgroundColor: mode === 'hour' ? colors.secondary : 'transparent' }]}>
          <Text style={[p.big, { color: mode === 'hour' ? colors.primary : colors.foreground }]}>{pad(hour)}</Text>
        </Press>
        <Text style={[p.big, { color: colors.mutedForeground }]}>:</Text>
        <Press testID={`clock-mode-minute-${index}`} label={`Minute wählen, aktuell ${minute}`} disabled={disabled} accessibilityState={{ selected: mode === 'minute' }} onPress={() => setMode('minute')}
          style={[p.seg, { backgroundColor: mode === 'minute' ? colors.secondary : 'transparent' }]}>
          <Text style={[p.big, { color: mode === 'minute' ? colors.primary : colors.foreground }]}>{pad(minute)}</Text>
        </Press>
        <Text style={[p.small, { color: colors.mutedForeground, marginLeft: 6 }]}>Uhr</Text>
      </View>
      <Text style={[p.small, { color: colors.mutedForeground, textAlign: 'center' }]}>
        {mode === 'hour' ? 'Zeiger drehen: außen 1–12, innen 13–00.' : 'Zeiger auf die gewünschte Minute drehen. −/+ zum Feinstellen.'}
      </Text>

      <View onLayout={onLayout} style={{ width: '100%', alignItems: 'center' }}>
        {size > 0 && (
          <View ref={faceRef} testID={`clock-face-${index}`} collapsable={false} {...panHandlers}
            style={[{ width: size, height: size }, Platform.OS === 'web' && webDragStyle]}>
            <Svg width={size} height={size} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Circle cx={c} cy={c} r={c - 2} fill={colors.card} stroke={colors.border} strokeWidth={1} />
              {mode === 'minute' && minutes.map((m) => {
                const a = pos(m / 60, outer + btn / 2 + 2), b = pos(m / 60, outer + btn / 2 - (m % 5 ? 2 : 5));
                return <Line key={m} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colors.mutedForeground} strokeWidth={m % 5 ? 0.8 : 1.4} opacity={0.6} />;
              })}
              <Line x1={c} y1={c} x2={tip.x} y2={tip.y} stroke={colors.primary} strokeWidth={2.5} strokeLinecap="round" />
              <Circle cx={c} cy={c} r={4} fill={colors.primary} />
              <Circle cx={tip.x} cy={tip.y} r={btn / 2} fill={colors.primary} opacity={0.18} />
              <Circle cx={tip.x} cy={tip.y} r={4} fill={colors.primary} />
            </Svg>
            {mode === 'hour' ? hours.map((h) => {
              const r = h === 0 || h > 12 ? inner : outer;
              const q = pos((h % 12) / 12, r);
              const on = h === hour;
              return (
                <Press key={h} testID={`clock-hour-${h}-${index}`} label={`${h} Uhr`} accessibilityState={{ selected: on }} disabled={disabled}
                  onPress={() => { setHour(h); setMode('minute'); }}
                  style={[p.num24, { left: q.x - btn / 2, top: q.y - btn / 2, width: btn, height: btn, backgroundColor: on ? colors.primary : 'transparent' }]}>
                  <Text style={[r === inner ? p.innerText : p.outerText, { color: on ? colors.primaryForeground : r === inner ? colors.mutedForeground : colors.foreground }]}>
                    {h === 0 ? '00' : h}
                  </Text>
                </Press>
              );
            }) : minutes.map((m) => {
              const major = m % 5 === 0;
              const q = pos(m / 60, outer - (major ? 0 : 0));
              const on = m === minute;
              const w = major ? btn : 12;
              return (
                <Press key={m} testID={`clock-minute-${m}-${index}`} label={`Minute ${m}`} accessibilityState={{ selected: on }} disabled={disabled}
                  onPress={() => setMinute(m)}
                  style={[p.num24, { left: q.x - w / 2, top: q.y - w / 2, width: w, height: w, backgroundColor: on ? colors.primary : 'transparent' }]}>
                  {major ? <Text style={[p.outerText, { color: on ? colors.primaryForeground : colors.foreground }]}>{pad(m)}</Text> : null}
                </Press>
              );
            })}
          </View>
        )}
      </View>

      <View style={p.steps}>
        <Press testID={`clock-step-down-${index}`} label={mode === 'hour' ? 'Eine Stunde früher' : 'Eine Minute früher'} disabled={disabled} onPress={() => step(-1)}
          style={[p.stepBtn, { borderColor: colors.border }]}>
          <Feather name="minus" size={18} color={colors.primary} />
        </Press>
        <Text style={[p.small, { color: colors.foreground, flex: 1, textAlign: 'center' }]}>{mode === 'hour' ? 'Stunde' : 'Minute'} feinstellen</Text>
        <Press testID={`clock-step-up-${index}`} label={mode === 'hour' ? 'Eine Stunde später' : 'Eine Minute später'} disabled={disabled} onPress={() => step(1)}
          style={[p.stepBtn, { borderColor: colors.border }]}>
          <Feather name="plus" size={18} color={colors.primary} />
        </Press>
      </View>

      <View style={p.actions}>
        <Press testID={`clock-clear-${index}`} label="Uhrzeit entfernen" disabled={disabled} onPress={onClear} style={[p.act, { borderColor: colors.border, borderWidth: 1 }]}>
          <Text style={[p.pillText, { color: colors.mutedForeground }]}>Ohne Zeit</Text>
        </Press>
        <Press testID={`clock-cancel-${index}`} label="Abbrechen" disabled={disabled} onPress={onCancel} style={[p.act, { borderColor: colors.border, borderWidth: 1 }]}>
          <Text style={[p.pillText, { color: colors.primary }]}>Abbrechen</Text>
        </Press>
        <Press testID={`clock-apply-${index}`} label={`${formatPickerTime(hour, minute)} Uhr übernehmen`} disabled={disabled} onPress={() => onApply(formatPickerTime(hour, minute))}
          style={[p.act, { backgroundColor: colors.primary }]}>
          <Text style={[p.pillText, { color: colors.primaryForeground }]}>Übernehmen</Text>
        </Press>
      </View>
    </View>
  );
}

const p = StyleSheet.create({
  panel: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 4, paddingVertical: 8, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 6 },
  title: { flex: 1, minWidth: 0, fontFamily: fonts.semibold, fontSize: 16, letterSpacing: -0.3 },
  pill: { minHeight: 34, paddingHorizontal: 11, borderRadius: 999, justifyContent: 'center', alignItems: 'center' },
  pillText: { fontFamily: fonts.semibold, fontSize: 13 },
  nav: { width: 34, height: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 1 },
  week: { fontFamily: fonts.semibold, fontSize: 11, paddingVertical: 3 },
  day: { width: '100%', maxWidth: 42, minHeight: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: fonts.semibold, fontSize: 14.5 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  small: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17 },
  readout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  seg: { borderRadius: 12, paddingHorizontal: 10, minHeight: 48, justifyContent: 'center' },
  big: { fontFamily: fonts.displayBold, fontSize: 34, letterSpacing: -1 },
  num24: { position: 'absolute', borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  outerText: { fontFamily: fonts.semibold, fontSize: 14 },
  innerText: { fontFamily: fonts.medium, fontSize: 12 },
  steps: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  stepBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 4 },
  act: { flexGrow: 1, minHeight: 44, borderRadius: 999, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
});
