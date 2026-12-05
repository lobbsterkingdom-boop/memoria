import React, { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, cancelAnimation,
} from 'react-native-reanimated';
import { useClassifyMemory, useTranscribeAudio } from '@/lib/api';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Button, CategoryTag, ErrorNote, Press, catColor, useTabBottomPad, useTopPad } from '@/components/kit';
import { CATEGORIES, useMemoria } from '@/context/MemoriaContext';
import { MAX_MS, RecordedAudio, errorText, formatDuration, useRecorder } from '@/hooks/useRecorder';
import { loadPendingAudio, savePendingAudio } from '@/hooks/pending-audio';
import { useColors } from '@/hooks/useColors';
import { BrandMark } from '@/components/Brand';
import { fonts } from '@/constants/fonts';
import { ScrollToTopButton } from '@/components/ScrollToTopButton';

type Phase = 'idle' | 'recording' | 'transcribing' | 'review' | 'confirm';
interface Proposal { topic: string; category: string; summary: string }

function greeting(name?: string) {
  const h = new Date().getHours();
  const person = name?.trim();
  if (h < 11) return person ? `Guten Morgen, ${person}.` : 'Guten Morgen.';
  if (h < 17) return person ? `Schön, dass du da bist, ${person}.` : 'Schön, dass du da bist.';
  return person ? `Guten Abend, ${person}.` : 'Guten Abend.';
}

export default function RecordScreen() {
  const colors = useColors();
  const top = useTopPad();
  const bottom = useTabBottomPad();
  const reduce = useReducedMotion();
  const { requireConsent, notes, profile, draft, setDraft, findNoteByTopic, addEntry, ready } = useMemoria();
  const transcribe = useTranscribeAudio();
  const classify = useClassifyMemory();
  const pageScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [phase, setPhase] = useState<Phase>('idle');
  const [audio, setAudio] = useState<RecordedAudio | null>(null);
  const [text, setText] = useState('');
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ id: string; title: string; merged: boolean } | null>(null);

  const restored = useRef(false);
  useEffect(() => {
    if (ready && !restored.current) {
      restored.current = true;
      if (draft) {
        setText(draft);
        setPhase('review');
      }
      loadPendingAudio().then((pending) => {
          if (pending) {
            setAudio(pending);
            setPhase('review');
            setError('Deine letzte Aufnahme ist noch da. Tippe auf „Erneut versuchen“, um sie abzuschreiben.');
          }
      }).catch((e) => setError(errorText(e, 'Die Aufnahme konnte nicht wiederhergestellt werden.')));
    }
    if (audio) {
      savePendingAudio(audio).catch((e) => setError(errorText(e, 'Bitte die Vorschau geöffnet lassen.')));
    }
  }, [ready, draft, audio]);

  const runTranscribe = (a: RecordedAudio) => {
    setPhase('transcribing');
    setError(null);
    transcribe.mutate(
      { data: { audio: a.base64, mimeType: a.mimeType } },
      {
        onSuccess: (res) => {
          const t = (res.text ?? '').trim();
          if (!t) {
            setError('In der Aufnahme wurde keine Sprache erkannt. Du kannst es erneut versuchen oder selbst schreiben.');
            setPhase('review');
            return;
          }
          setText(t);
          setDraft(t);
          setAudio(null);
          savePendingAudio(null).catch((e) => setError(errorText(e, 'Die alte Audio-Zwischenspeicherung konnte nicht entfernt werden.')));
          setPhase('review');
        },
        onError: (e) => {
          setError(errorText(e, 'Die Abschrift hat nicht geklappt. Deine Aufnahme ist noch da.'));
          setPhase('review');
        },
      },
    );
  };

  const rec = useRecorder((a) => {
    if (a) {
      setAudio(a);
      runTranscribe(a);
    } else setPhase('idle');
  });

  const startRec = () =>
    requireConsent(async () => {
      setError(null);
      setSaved(null);
      const ok = await rec.start();
      if (ok) {
        if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        setPhase('recording');
      }
    });

  const stopRec = async () => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const a = await rec.stop();
    if (a) {
      setAudio(a);
      runTranscribe(a);
    } else setPhase('idle');
  };

  const runClassify = () =>
    requireConsent(() => {
      setError(null);
      setDraft(text);
      classify.mutate(
        { data: { text: text.trim(), topics: notes.map((n) => n.title) } },
        {
          onSuccess: (res) => {
            const match = findNoteByTopic(res.topic);
            setProposal({ topic: match ? match.title : res.topic, category: match ? match.category : res.category, summary: res.summary });
            setPhase('confirm');
          },
          onError: (e) => setError(errorText(e, 'Das Einordnen hat nicht geklappt. Dein Text ist sicher gespeichert.')),
        },
      );
    });

  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!proposal || !proposal.topic.trim() || saving) return;
    const existed = !!findNoteByTopic(proposal.topic);
    setSaving(true);
    setError(null);
    let note;
    try {
      note = await addEntry({ topic: proposal.topic, category: proposal.category, text: text.trim(), summary: proposal.summary });
    } catch (e) {
      setError(errorText(e, 'Speichern auf dem Gerät hat nicht geklappt. Dein Text und die Einordnung sind noch da.'));
      return;
    } finally {
      setSaving(false);
    }
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setDraft(null);
    setText('');
    setAudio(null);
    setProposal(null);
    setSaved({ id: note.id, title: note.title, merged: existed });
    setPhase('idle');
    savePendingAudio(null).catch((e) => setError(errorText(e, 'Die alte Audio-Zwischenspeicherung konnte nicht entfernt werden.')));
  };

  const discard = () => {
    setDraft(null);
    setText('');
    setAudio(null);
    setProposal(null);
    setError(null);
    setPhase('idle');
    savePendingAudio(null).catch((e) => setError(errorText(e, 'Die Audio-Zwischenspeicherung konnte nicht entfernt werden.')));
  };

  // breathing ring
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (phase === 'recording' && !reduce) {
      pulse.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true);
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 200 });
    }
  }, [phase, reduce, pulse]);
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.14 }], opacity: 0.55 - pulse.value * 0.3 }));

  const recording = phase === 'recording';
  const progress = Math.min(1, rec.durationMs / MAX_MS);
  const remaining = MAX_MS - rec.durationMs;
  const matchExisting = proposal ? findNoteByTopic(proposal.topic) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAwareScrollViewCompat
        ref={pageScroll}
        contentContainerStyle={{ paddingTop: top + 12, paddingBottom: bottom + 24, paddingHorizontal: 22, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={20}
      >
        <BrandMark showProfile />
        <Text style={[s.kicker, { color: colors.mutedForeground }]}>{new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
        <Text style={[s.h1, { color: colors.foreground }]}>
          {phase === 'review' ? 'Lies kurz drüber.' : phase === 'confirm' ? 'Wohin damit?' : greeting(profile.name)}
        </Text>

        {(phase === 'idle' || phase === 'recording' || phase === 'transcribing') && (
          <View style={{ flex: 1 }}>
            <Text style={[s.lead, { color: colors.mutedForeground }]}>
              {recording
                ? 'Ich höre zu. Tippe noch einmal, wenn ihr fertig seid.'
                : phase === 'transcribing'
                  ? 'Ich schreibe mit, was gesagt wurde …'
                  : 'Ein Tippen genügt. Den Rest sortiere ich für dich.'}
            </Text>

            <View style={s.stage}>
              <Animated.View style={[s.ring, { borderColor: recording ? colors.recording : colors.accent }, ringStyle]} />
              <View style={[s.halo, { backgroundColor: recording ? colors.recording + '1F' : colors.accentSoft }]} />
              <Pressable
                testID="record-button"
                accessibilityRole="button"
                accessibilityLabel={recording ? 'Aufnahme beenden' : 'Aufnahme starten'}
                disabled={phase === 'transcribing'}
                onPress={recording ? stopRec : startRec}
                style={({ pressed }) => [s.mic, { backgroundColor: recording ? colors.recording : colors.primary, transform: [{ scale: pressed ? 0.95 : 1 }], opacity: phase === 'transcribing' ? 0.6 : 1 }]}
              >
                <Feather name={recording ? 'square' : phase === 'transcribing' ? 'feather' : 'mic'} size={recording ? 30 : 38} color={colors.primaryForeground} />
              </Pressable>
            </View>

            <View style={{ alignItems: 'center', minHeight: 70 }}>
              {recording ? (
                <>
                  <Text style={[s.timer, { color: colors.foreground }]}>{formatDuration(rec.durationMs)}</Text>
                  <View style={[s.track, { backgroundColor: colors.muted }]}>
                    <View style={[s.fill, { backgroundColor: remaining < 30000 ? colors.recording : colors.primary, width: `${progress * 100}%` }]} />
                  </View>
                  <Text style={[s.meta, { color: remaining < 30000 ? colors.recording : colors.mutedForeground }]}>
                    {remaining < 30000 ? `Noch ${Math.ceil(remaining / 1000)} Sekunden, dann stoppe ich automatisch` : 'Höchstens 3 Minuten pro Aufnahme'}
                  </Text>
                </>
              ) : phase === 'transcribing' ? (
                <Animated.Text entering={reduce ? undefined : FadeIn} style={[s.meta, { color: colors.mutedForeground }]}>Abschrift läuft · meist nur ein paar Sekunden</Animated.Text>
              ) : (
                <Text style={[s.meta, { color: colors.mutedForeground }]}>Bis 3 Minuten · bitte nur mit Zustimmung aller</Text>
              )}
            </View>

            {rec.error && (
              <ErrorNote
                message={rec.error.message}
                onRetry={startRec}
                retryLabel="Nochmal versuchen"
                extra={rec.error.kind === 'permission' && !rec.error.canAskAgain && Platform.OS !== 'web'
                  ? <Button title="Einstellungen öffnen" variant="ghost" icon="settings" onPress={() => Linking.openSettings()} />
                  : undefined}
              />
            )}

            {saved && phase === 'idle' && (
              <Animated.View entering={reduce ? undefined : FadeIn.duration(400)}>
                <Press onPress={() => router.push(`/note/${saved.id}`)} style={[s.savedCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[s.savedIcon, { backgroundColor: colors.catAlltag + '2A' }]}>
                    <Feather name="check" size={18} color={colors.catAlltag} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.savedTitle, { color: colors.foreground }]}>Gemerkt unter „{saved.title}“</Text>
                    <Text style={[s.meta, { color: colors.mutedForeground, textAlign: 'left', marginTop: 2 }]}>
                      {saved.merged ? 'Zu den bisherigen Einträgen hinzugefügt' : 'Neue Erinnerung angelegt'}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
                </Press>
              </Animated.View>
            )}

            {phase === 'idle' && (
              <Press testID="write-instead" onPress={() => requireConsent(() => { setSaved(null); setText(''); setPhase('review'); })} style={s.writeLink}>
                <Feather name="edit-3" size={15} color={colors.primary} />
                <Text style={[s.link, { color: colors.primary }]}>Lieber aufschreiben</Text>
              </Press>
            )}
          </View>
        )}

        {phase === 'review' && (
          <Animated.View entering={reduce ? undefined : FadeIn.duration(300)} style={{ gap: 14, marginTop: 8 }}>
            <Text style={[s.lead, { color: colors.mutedForeground, marginTop: 0 }]}>
              Korrigiere ruhig Namen oder Details. Erst wenn du speicherst, wird es eingeordnet.
            </Text>
            {error && (
              <ErrorNote
                message={error}
                onRetry={audio ? () => runTranscribe(audio) : text.trim() ? runClassify : undefined}
                retryLabel={audio ? 'Abschrift wiederholen' : 'Einordnen wiederholen'}
              />
            )}
            <View style={[s.paper, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[s.paperDate, { color: colors.mutedForeground }]}>
                {new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })} · Abschrift
              </Text>
              <TextInput
                testID="transcript-input"
                value={text}
                onChangeText={(v) => { setText(v); setDraft(v); }}
                multiline
                placeholder="Was soll ich mir merken?"
                placeholderTextColor={colors.mutedForeground}
                style={[s.paperInput, { color: colors.foreground }]}
              />
            </View>
            <Button testID="classify-button" title={classify.isPending ? 'Ich ordne ein …' : 'Einordnen und merken'} icon="bookmark" loading={classify.isPending} disabled={!text.trim()} onPress={runClassify} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Neu aufnehmen" variant="ghost" icon="mic" onPress={() => { setError(null); setAudio(null); startRec(); }} style={{ flex: 1 }} />
              <Button title="Verwerfen" variant="ghost" icon="x" onPress={discard} style={{ flex: 1 }} />
            </View>
          </Animated.View>
        )}

        {phase === 'confirm' && proposal && (
          <Animated.View entering={reduce ? undefined : FadeIn.duration(300)} style={{ gap: 16, marginTop: 8 }}>
            <View style={[s.paper, { backgroundColor: colors.card, borderColor: colors.border, gap: 12 }]}>
              <Text style={[s.paperDate, { color: colors.mutedForeground }]}>Thema</Text>
              <TextInput
                testID="topic-input"
                value={proposal.topic}
                onChangeText={(v) => setProposal({ ...proposal, topic: v })}
                style={[s.topicInput, { color: colors.foreground, borderColor: colors.border }]}
              />
              <Text style={[s.meta, { color: matchExisting ? colors.primary : colors.mutedForeground, textAlign: 'left' }]}>
                {matchExisting
                  ? `Passt zu „${matchExisting.title}“ · wird als ${matchExisting.entries.length + 1}. Eintrag ergänzt`
                  : 'Wird als neue Erinnerung angelegt'}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {CATEGORIES.map((c) => {
                  const on = proposal.category === c;
                  const col = catColor(colors, c);
                  return (
                    <Press key={c} onPress={() => setProposal({ ...proposal, category: c })}
                      style={[s.chip, { borderColor: on ? col : colors.border, backgroundColor: on ? col + '26' : 'transparent' }]}>
                      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: col }} />
                      <Text style={[s.chipText, { color: colors.foreground }]}>{c}</Text>
                    </Press>
                  );
                })}
              </View>
              {proposal.summary ? (
                <Text style={[s.summary, { color: colors.foreground }]}>„{proposal.summary}“</Text>
              ) : null}
            </View>
            {error && <ErrorNote message={error} onRetry={save} retryLabel="Erneut speichern" />}
            <Button testID="save-button" title="Speichern" icon="check" loading={saving} disabled={!proposal.topic.trim()} onPress={save} />
            <Button title="Zurück zum Text" variant="ghost" icon="arrow-left" onPress={() => { setError(null); setPhase('review'); }} />
          </Animated.View>
        )}

        {phase === 'idle' && notes.length > 0 && (
          <View style={{ marginTop: 28 }}>
            <Text style={[s.kicker, { color: colors.mutedForeground, marginBottom: 10 }]}>Zuletzt gemerkt</Text>
            {notes.slice(0, 3).map((n) => (
              <Press key={n.id} onPress={() => router.push(`/note/${n.id}`)} style={[s.recent, { borderColor: colors.border }]}>
                <Text style={[s.recentTitle, { color: colors.foreground }]} numberOfLines={1}>{n.title}</Text>
                <CategoryTag category={n.category} />
              </Press>
            ))}
          </View>
        )}
      </KeyboardAwareScrollViewCompat>
      <ScrollToTopButton bottom={bottom + 8} onPress={(animated) => pageScroll.current?.scrollTo({ y: 0, animated })} />
    </View>
  );
}

const s = StyleSheet.create({
  kicker: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 0.1 },
  h1: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, marginTop: 6, letterSpacing: -0.5 },
  lead: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, marginTop: 10, maxWidth: 340 },
  stage: { alignItems: 'center', justifyContent: 'center', height: 280, marginTop: 8 },
  ring: { position: 'absolute', width: 210, height: 210, borderRadius: 105, borderWidth: 2 },
  halo: { position: 'absolute', width: 184, height: 184, borderRadius: 92 },
  mic: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center' },
  timer: { fontFamily: fonts.display, fontSize: 44, letterSpacing: 1 },
  track: { width: 200, height: 4, borderRadius: 2, marginTop: 10, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  meta: { fontFamily: fonts.body, fontSize: 13, marginTop: 8, textAlign: 'center' },
  writeLink: { flexDirection: 'row', gap: 8, alignItems: 'center', alignSelf: 'center', padding: 12, marginTop: 8 },
  link: { fontFamily: fonts.semibold, fontSize: 14 },
  savedCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, borderWidth: 1, marginTop: 8 },
  savedIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  savedTitle: { fontFamily: fonts.semibold, fontSize: 15 },
  paper: { borderRadius: 22, borderWidth: 1, padding: 18 },
  paperDate: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  paperInput: { fontFamily: fonts.body, fontSize: 17, lineHeight: 26, minHeight: 200, textAlignVertical: 'top', marginTop: 10 },
  topicInput: { fontFamily: fonts.display, fontSize: 26, borderBottomWidth: 1, paddingVertical: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontFamily: fonts.medium, fontSize: 13 },
  summary: { fontFamily: fonts.displayItalic, fontSize: 16, lineHeight: 23 },
  recent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 14, borderBottomWidth: 1 },
  recentTitle: { fontFamily: fonts.display, fontSize: 18, flex: 1 },
});
