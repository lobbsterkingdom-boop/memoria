import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Press } from '@/components/kit';
import { calendarDays, shiftMonth, tasksOnDay } from '@/context/todo-calendar';
import type { TodoTask } from '@/context/todos';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';

const WEEK = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const toDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const fullDate = (iso: string) => toDate(iso).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const monthTitle = (month: string) => toDate(`${month}-01`).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });

export function TodoCalendar({ tasks, today, renderTask }: { tasks: TodoTask[]; today: string; renderTask: (task: TodoTask) => React.ReactNode }) {
  const colors = useColors();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const days = useMemo(() => calendarDays(month), [month]);
  const counts = useMemo(() => {
    const map = new Map<string, { open: number; done: number }>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const c = map.get(t.dueDate) ?? { open: 0, done: 0 };
      if (t.completedAt) c.done++; else c.open++;
      map.set(t.dueDate, c);
    }
    return map;
  }, [tasks]);
  const dayTasks = useMemo(() => tasksOnDay(tasks, selected), [tasks, selected]);
  const undated = useMemo(() => tasks.filter((t) => !t.dueDate).sort((a, b) => Number(!!a.completedAt) - Number(!!b.completedAt) || a.title.localeCompare(b.title, 'de-DE')), [tasks]);
  const goToday = () => { setMonth(today.slice(0, 7)); setSelected(today); };
  const isCurrent = month === today.slice(0, 7) && selected === today;

  return (
    <View style={{ marginTop: 14 }}>
      <View style={[st.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={st.head}>
          <Text accessibilityRole="header" numberOfLines={2} style={[st.month, { color: colors.foreground }]}>{monthTitle(month)}</Text>
          <Press testID="calendar-today" label="Zu heute springen" disabled={isCurrent} onPress={goToday}
            style={[st.todayBtn, { backgroundColor: colors.secondary }]}>
            <Text style={[st.todayText, { color: colors.primary }]}>Heute</Text>
          </Press>
          <Press testID="calendar-prev" label="Vorheriger Monat" onPress={() => setMonth((m) => shiftMonth(m, -1))} style={st.nav}>
            <Feather name="chevron-left" size={20} color={colors.primary} />
          </Press>
          <Press testID="calendar-next" label="Nächster Monat" onPress={() => setMonth((m) => shiftMonth(m, 1))} style={st.nav}>
            <Feather name="chevron-right" size={20} color={colors.primary} />
          </Press>
        </View>
        <View style={st.grid}>
          {WEEK.map((w) => (
            <View key={w} style={st.cell}><Text accessibilityRole="header" style={[st.week, { color: colors.mutedForeground }]}>{w}</Text></View>
          ))}
          {days.map((d) => {
            const inMonth = d.slice(0, 7) === month;
            const isSel = d === selected;
            const isToday = d === today;
            const c = counts.get(d);
            const late = !!c?.open && d < today;
            const parts = [fullDate(d), isToday ? 'heute' : '', c?.open ? `${c.open} offen` : '', c?.done ? `${c.done} erledigt` : ''].filter(Boolean).join(', ');
            return (
              <View key={d} style={st.cell}>
                <Press testID={`calendar-day-${d}`} label={parts} accessibilityState={{ selected: isSel }} onPress={() => { setSelected(d); if (!inMonth) setMonth(d.slice(0, 7)); }}
                  style={[st.day, isSel && { backgroundColor: colors.primary }, !isSel && isToday && { borderWidth: 1.5, borderColor: colors.accent }]}>
                  <Text style={[st.num, { color: isSel ? colors.primaryForeground : isToday ? colors.accent : inMonth ? colors.foreground : colors.mutedForeground, opacity: inMonth || isSel ? 1 : 0.5 }]}>
                    {Number(d.slice(8))}
                  </Text>
                  <View style={st.dots}>
                    {!!c?.open && <View style={[st.dot, { backgroundColor: isSel ? colors.primaryForeground : late ? colors.destructive : colors.accent }]} />}
                    {!!c?.done && <View style={[st.dot, st.ring, { borderColor: isSel ? colors.primaryForeground : colors.mutedForeground }]} />}
                  </View>
                </Press>
              </View>
            );
          })}
        </View>
        <View style={st.legend}>
          <View style={[st.dot, { backgroundColor: colors.accent }]} /><Text style={[st.small, { color: colors.mutedForeground }]}>offen</Text>
          <View style={[st.dot, st.ring, { borderColor: colors.mutedForeground, marginLeft: 10 }]} /><Text style={[st.small, { color: colors.mutedForeground }]}>erledigt</Text>
        </View>
      </View>

      <View testID="calendar-selected-tasks" accessibilityLabel={`Aufgaben am ${fullDate(selected)}`}>
        <View style={st.secHead}>
          <Text style={[st.secTitle, { color: colors.foreground }]} numberOfLines={2}>{selected === today ? `Heute · ${fullDate(selected)}` : fullDate(selected)}</Text>
          <Text style={[st.small, { color: colors.mutedForeground }]}>
            {dayTasks.length ? `${dayTasks.filter((t) => !t.completedAt).length} offen · ${dayTasks.filter((t) => t.completedAt).length} erledigt` : ''}
          </Text>
        </View>
        {dayTasks.length ? (
          <View style={[st.group, { backgroundColor: colors.card, borderColor: colors.border }]}>{dayTasks.map((t) => renderTask(t))}</View>
        ) : (
          <View style={[st.empty, { borderColor: colors.border }]}>
            <Feather name="calendar" size={18} color={colors.primary} />
            <Text style={[st.small, { color: colors.mutedForeground, flex: 1 }]}>An diesem Tag ist nichts geplant. Ein Datum vergibst du beim Anlegen oder Bearbeiten einer Aufgabe.</Text>
          </View>
        )}
      </View>

      <View style={st.secHead}>
        <Text style={[st.secTitle, { color: colors.foreground }]}>Ohne Datum</Text>
        <Text style={[st.small, { color: colors.mutedForeground }]}>{undated.length ? `${undated.filter((t) => !t.completedAt).length} offen` : ''}</Text>
      </View>
      {undated.length ? (
        <View style={[st.group, { backgroundColor: colors.card, borderColor: colors.border }]}>{undated.map((t) => renderTask(t))}</View>
      ) : (
        <Text style={[st.small, { color: colors.mutedForeground }]}>Keine Aufgaben ohne Datum.</Text>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, paddingHorizontal: 8, paddingTop: 10, paddingBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 6, marginBottom: 6 },
  month: { flex: 1, minWidth: 0, fontFamily: fonts.semibold, fontSize: 18, lineHeight: 22, letterSpacing: -0.3 },
  todayBtn: { minHeight: 34, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', marginRight: 2 },
  todayText: { fontFamily: fonts.semibold, fontSize: 13 },
  nav: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 2 },
  week: { fontFamily: fonts.semibold, fontSize: 11.5, paddingVertical: 4 },
  day: { width: '100%', maxWidth: 44, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: fonts.semibold, fontSize: 15 },
  dots: { flexDirection: 'row', gap: 3, height: 6, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  ring: { borderWidth: 1.2, backgroundColor: 'transparent' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 8, marginTop: 8 },
  small: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 17 },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 18, marginBottom: 6 },
  secTitle: { fontFamily: fonts.semibold, fontSize: 16, letterSpacing: -0.3, flexShrink: 1 },
  group: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, overflow: 'hidden' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, padding: 14 },
});
