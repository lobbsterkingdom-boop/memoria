import React, { useMemo, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Button, CategoryTag, Press, catColor, relativeDay, useTabBottomPad, useTopPad } from '@/components/kit';
import { ManualNote } from '@/components/ManualNote';
import { ScrollToTopButton } from '@/components/ScrollToTopButton';
import { CATEGORIES, Note, latestEntryDate, useMemoria } from '@/context/MemoriaContext';
import { useColors } from '@/hooks/useColors';
import { BrandMark } from '@/components/Brand';
import { fonts } from '@/constants/fonts';

const EXAMPLES = [
  { title: 'Marcel', line: 'Reise nach Lissabon, später: Verlobung mit Jana' },
  { title: 'Zahnarzt Dr. Okafor', line: 'Kontrolle im Herbst, Zahnseide-Tipp' },
  { title: 'Projekt Ladenumbau', line: 'Was im Montagsmeeting entschieden wurde' },
];

export default function MemoriesScreen() {
  const colors = useColors();
  const top = useTopPad();
  const bottom = useTabBottomPad();
  const { notes, ready } = useMemoria();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const pageScroll = useRef<FlatList<Note>>(null);

  const list = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('de-DE');
    return [...notes]
      .filter((n) => !cat || n.category === cat)
      .filter((n) => !needle || n.title.toLocaleLowerCase('de-DE').includes(needle) ||
        n.entries.some((e) => e.text.toLocaleLowerCase('de-DE').includes(needle) || e.summary.toLocaleLowerCase('de-DE').includes(needle)))
      .sort((a, b) => latestEntryDate(b).localeCompare(latestEntryDate(a)));
  }, [notes, q, cat]);

  const renderItem = ({ item }: { item: Note }) => {
    const last = [...item.entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return (
      <Press testID={`note-${item.id}`} onPress={() => router.push(`/note/${item.id}`)}
        style={[s.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[s.spine, { backgroundColor: catColor(colors, item.category) }]} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={s.row}>
            <Text style={[s.title, { color: colors.foreground }]} numberOfLines={1}>{item.title}</Text>
            <Text style={[s.date, { color: colors.mutedForeground }]}>{last ? relativeDay(last.createdAt) : ''}</Text>
          </View>
          {last && <Text style={[s.preview, { color: colors.mutedForeground }]} numberOfLines={2}>{last.summary || last.text}</Text>}
          <View style={[s.row, { marginTop: 4 }]}>
            <CategoryTag category={item.category} />
            <Text style={[s.date, { color: colors.mutedForeground }]}>
              {item.entries.length} {item.entries.length === 1 ? 'Eintrag' : 'Einträge'}
            </Text>
          </View>
        </View>
      </Press>
    );
  };

  const empty = notes.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        ref={pageScroll}
        data={list}
        keyExtractor={(n) => n.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingTop: top + 12, paddingHorizontal: 20, paddingBottom: bottom + 20, gap: 12 }}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 6 }}>
            <View>
              <BrandMark showProfile />
              <Text style={[s.kicker, { color: colors.mutedForeground }]}>{ready ? `${notes.length} ${notes.length === 1 ? 'Erinnerung' : 'Erinnerungen'}` : ' '}</Text>
              <Text style={[s.h1, { color: colors.foreground }]}>Was du dir gemerkt hast</Text>
            </View>
            <Button testID="new-written-note" title="Erinnerung schreiben" icon="edit-3" disabled={!ready} onPress={() => setWriting(true)} />
            {!empty && (
              <>
                <View style={[s.search, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Feather name="search" size={17} color={colors.mutedForeground} />
                  <TextInput testID="search-input" value={q} onChangeText={setQ} placeholder="Name, Thema oder Stichwort"
                    placeholderTextColor={colors.mutedForeground} style={[s.searchInput, { color: colors.foreground }]} />
                  {q ? <Press label="Suche leeren" onPress={() => setQ('')}><Feather name="x-circle" size={17} color={colors.mutedForeground} /></Press> : null}
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {[null, ...CATEGORIES].map((c) => {
                    const on = cat === c;
                    return (
                      <Press key={c ?? 'all'} onPress={() => setCat(c)}
                        style={[s.chip, { backgroundColor: on ? colors.primary : colors.card, borderColor: on ? colors.primary : colors.border }]}>
                        {c && <View style={[s.dot, { backgroundColor: catColor(colors, c) }]} />}
                        <Text style={[s.chipText, { color: on ? colors.primaryForeground : colors.foreground }]}>{c ?? 'Alle'}</Text>
                      </Press>
                    );
                  })}
                </ScrollView>
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          !ready ? (
            <View style={{ gap: 12 }}>
              {[0, 1, 2].map((i) => <View key={i} style={[s.skeleton, { backgroundColor: colors.muted }]} />)}
            </View>
          ) : empty ? (
            <View style={{ gap: 16, marginTop: 8 }}>
              <Text style={[s.emptyLead, { color: colors.foreground }]}>
                Hier sammelt sich alles, was du aufnimmst oder aufschreibst. Einträge zur gleichen Person oder Sache bleiben zusammen.
              </Text>
              <Text style={[s.kicker, { color: colors.mutedForeground, marginTop: 6 }]}>Beispiele · nicht gespeichert</Text>
              {EXAMPLES.map((e) => (
                <View key={e.title} style={[s.example, { borderColor: colors.border }]}>
                  <Text style={[s.title, { color: colors.mutedForeground, fontSize: 18 }]}>{e.title}</Text>
                  <Text style={[s.preview, { color: colors.mutedForeground }]}>{e.line}</Text>
                </View>
              ))}
              <Press onPress={() => router.navigate('/')} style={[s.cta, { backgroundColor: colors.primary }]}>
                <Feather name="mic" size={17} color={colors.primaryForeground} />
                <Text style={[s.ctaText, { color: colors.primaryForeground }]}>Erste Erinnerung aufnehmen</Text>
              </Press>
            </View>
          ) : (
            <View style={{ alignItems: 'center', paddingVertical: 40, gap: 8 }}>
              <Feather name="wind" size={26} color={colors.mutedForeground} />
              <Text style={[s.emptyLead, { color: colors.mutedForeground, textAlign: 'center' }]}>Dazu finde ich gerade nichts.</Text>
              <Press onPress={() => { setQ(''); setCat(null); }}><Text style={[s.ctaText, { color: colors.primary }]}>Filter zurücksetzen</Text></Press>
            </View>
          )
        }
      />
      <ScrollToTopButton bottom={bottom + 8} onPress={(animated) => pageScroll.current?.scrollToOffset({ offset: 0, animated })} />
      <ManualNote visible={writing} onClose={() => setWriting(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  kicker: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 0.1 },
  h1: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, marginTop: 6, letterSpacing: -0.4 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, height: 48 },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, height: 48 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, height: 36 },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  card: { flexDirection: 'row', gap: 14, borderWidth: 1, borderRadius: 20, padding: 16, overflow: 'hidden' },
  spine: { width: 4, borderRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontFamily: fonts.display, fontSize: 20, flex: 1 },
  date: { fontFamily: fonts.body, fontSize: 12 },
  preview: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  skeleton: { height: 104, borderRadius: 20, opacity: 0.7 },
  emptyLead: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  example: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: 16, gap: 4 },
  cta: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', height: 50, borderRadius: 999, marginTop: 8 },
  ctaText: { fontFamily: fonts.semibold, fontSize: 15 },
});
