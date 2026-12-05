import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useChatWithMemoria, useTranscribeAudio } from '@/lib/api';
import { ConfirmDialog, ErrorNote, Press, catColor, useTabBottomPad, useTopPad } from '@/components/kit';
import { ChatMessage, uid, useMemoria } from '@/context/MemoriaContext';
import { errorText, formatDuration, useRecorder, RecordedAudio } from '@/hooks/useRecorder';
import { useColors } from '@/hooks/useColors';
import { BrandMark } from '@/components/Brand';
import { fonts } from '@/constants/fonts';
import { useSpokenReply } from '@/hooks/useSpokenReply';
import { CHAT_CONTENT_PADDING, CHAT_MESSAGE_MARGIN, useChatScrollAnchor } from '@/hooks/useChatScrollAnchor';
import { ScrollToTopButton } from '@/components/ScrollToTopButton';
import { useTodos } from '@/context/TodoContext';
import { getTimeContext } from '@/context/todos';

const EXAMPLE_QUESTIONS = [
  'Was habe ich auf meiner letzten Reise erlebt?',
  'Was muss ich diese Woche noch erledigen?',
  'Was wurde im letzten Meeting entschieden?',
];

export default function ChatScreen() {
  const colors = useColors();
  const top = useTopPad();
  const bottom = useTabBottomPad();
  const reduce = useReducedMotion();
  const { notes, profile, openProfile, chat, pushChat, clearChat, requireConsent } = useMemoria();
  const currentProfile = useRef(profile);
  currentProfile.current = profile;
  const { tasks } = useTodos();
  const currentTasks = useRef(tasks);
  currentTasks.current = tasks;
  const ask = useChatWithMemoria();
  const transcribe = useTranscribeAudio();
  const [input, setInput] = useState('');
  const [error, setError] = useState<{ msg: string; retry: () => void } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const speech = useSpokenReply();
  const sending = useRef(false);
  const micLock = useRef(false);
  const [preparingMic, setPreparingMic] = useState(false);
  const [voiceProcessing, setVoiceProcessing] = useState(false);
  const [awaitingReply, setAwaitingReply] = useState(false);
  const transcribing = useRef(false);

  const doTranscribe = async (a: RecordedAudio) => {
    if (transcribing.current) return;
    transcribing.current = true;
    setVoiceProcessing(true);
    setError(null);
    try {
      // Await the actual request, not observer callbacks: those can be dropped
      // when the screen/mutation observer changes while recording is processed.
      const r = await transcribe.mutateAsync({ data: { audio: a.base64, mimeType: a.mimeType } });
      const spoken = (r.text ?? '').trim();
      if (!spoken) throw new Error('Keine Sprache erkannt. Bitte sprich deine Frage erneut ein.');
      const question = [input.trim(), spoken].filter(Boolean).join(' ');
      // Retain the transcript even if the following chat request cannot start.
      setInput(question);
      await send(question, chat, true);
    } catch (e) {
      setError({
        msg: errorText(e, 'Deine Frage konnte nicht abgeschrieben werden. Die Aufnahme ist für einen erneuten Versuch noch da.'),
        retry: () => { void doTranscribe(a); },
      });
    } finally {
      transcribing.current = false;
      setVoiceProcessing(false);
    }
  };
  const rec = useRecorder((a) => { if (a) void doTranscribe(a); });

  const toggleMic = () => {
    if (micLock.current || sending.current || transcribing.current) return;
    const run = async () => {
      if (micLock.current) return;
      micLock.current = true;
      setPreparingMic(true);
      try {
        await speech.stop();
        if (rec.active) {
          const a = await rec.stop();
          if (a) void doTranscribe(a);
        } else {
          setError(null);
          await rec.start();
        }
      } finally {
        micLock.current = false;
        setPreparingMic(false);
      }
    };
    if (rec.active) void run();
    else requireConsent(() => { void run(); });
  };

  const send = async (question: string, historySnapshot: ChatMessage[], addUser: boolean) => {
    const q = question.trim();
    if (!q || sending.current) return;
    sending.current = true;
    setAwaitingReply(true);
    void speech.stop();
    if (addUser) {
      pushChat({ id: uid(), role: 'user', content: q, createdAt: new Date().toISOString() });
      setInput('');
    }
    setError(null);
    try {
      const r = await ask.mutateAsync({
        data: {
          question: q,
          notes: notes.map((n) => ({ id: n.id, title: n.title, category: n.category, entries: n.entries })),
          profile: currentProfile.current,
          todos: currentTasks.current,
          time: getTimeContext(),
          history: historySnapshot.slice(-12).map((m) => ({ role: m.role, content: m.content })),
        },
      });
      const reply: ChatMessage = { id: uid(), role: 'assistant', content: r.answer, sourceIds: r.sourceIds ?? [], usedProfile: r.usedProfile ?? false, todoIds: r.todoIds ?? [], createdAt: new Date().toISOString() };
      pushChat(reply);
      void speech.speak(reply, true);
    } catch (e) {
      setError({
        msg: errorText(e, 'Deine Frage steht im Chat, aber Memoria konnte gerade nicht antworten.'),
        retry: () => { void send(q, historySnapshot, false); },
      });
    } finally {
      sending.current = false;
      setAwaitingReply(false);
    }
  };

  const submit = () => requireConsent(() => { void send(input, chat, true); });

  const data = useMemo(() => [...chat].reverse(), [chat]);
  const scrollAnchor = useChatScrollAnchor(data[0]);
  const busy = awaitingReply || voiceProcessing || preparingMic;
  const noteMap = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);

  const renderItem = ({ item }: { item: ChatMessage }) => {
    const mine = item.role === 'user';
    const sources = (item.sourceIds ?? []).map((id) => noteMap.get(id)).filter((n): n is NonNullable<typeof n> => !!n);
    return (
      <Animated.View testID={`chat-message-${item.id}`}
        onLayout={(event) => scrollAnchor.onMessageLayout(item.id, event.nativeEvent.layout.height)}
        entering={reduce || Platform.OS === 'web' ? undefined : FadeIn.duration(250)}
        style={[s.msgWrap, { alignItems: mine ? 'flex-end' : 'flex-start' }]}>
        <View style={[mine ? s.mine : s.theirs, mine ? { backgroundColor: colors.primary } : { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text selectable style={[mine ? s.mineText : s.theirText, { color: mine ? colors.primaryForeground : colors.foreground }]}>{item.content}</Text>
        </View>
        {!mine && (
          <Press
            label={speech.speakingId === item.id ? 'Vorlesen stoppen' : 'Antwort vorlesen'}
            onPress={() => speech.speakingId === item.id ? void speech.stop() : void speech.speak(item)}
            disabled={rec.active || busy}
            style={[s.src, { borderColor: colors.border, marginTop: 6 }]}
          >
            <Feather name={speech.speakingId === item.id ? 'square' : 'volume-2'} size={14} color={colors.primary} />
            <Text style={[s.srcText, { color: colors.primary }]}>{speech.speakingId === item.id ? 'Vorlesen stoppen' : 'Vorlesen'}</Text>
          </Press>
        )}
        {!mine && item.usedProfile && (
          <Press testID="chat-profile-source" label="Quelle: Dein Profil öffnen" onPress={openProfile}
            style={[s.src, { borderColor: colors.border, marginTop: 6 }]}>
            <Feather name="user" size={14} color={colors.primary} />
            <Text style={[s.srcText, { color: colors.primary }]}>Aus deinem Profil</Text>
          </Press>
        )}
        {!mine && tasks.filter(t => item.todoIds?.includes(t.id)).map(t => (
          <Press key={t.id} label={`To-do-Quelle ${t.title}`} onPress={() => router.push({ pathname: '/todos', params: { taskId: t.id } })}
            style={[s.src, { borderColor: colors.border, marginTop: 6 }]}>
            <Feather name="check-square" size={14} color={colors.primary} />
            <Text style={[s.srcText, { color: colors.primary }]}>{t.title}</Text>
          </Press>
        ))}
        {sources.length > 0 && (
          <View style={s.sources}>
            <Text style={[s.srcLabel, { color: colors.mutedForeground }]}>Aus deinen Erinnerungen</Text>
            {sources.map((n) => (
              <Press key={n.id} onPress={() => router.push(`/note/${n.id}`)} label={`Quelle ${n.title}`}
                style={[s.src, { borderColor: colors.border, backgroundColor: colors.background }]}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: catColor(colors, n.category) }} />
                <Text style={[s.srcText, { color: colors.foreground }]}>{n.title}</Text>
                <Feather name="arrow-up-right" size={13} color={colors.mutedForeground} />
              </Press>
            ))}
          </View>
        )}
      </Animated.View>
    );
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.background }} keyboardVerticalOffset={0}>
      <View style={{ paddingTop: top + 12, paddingHorizontal: 22 }}>
        <BrandMark showProfile />
      </View>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={[s.kicker, { color: colors.mutedForeground }]}>
            {notes.length === 0 ? 'Noch keine Erinnerungen' : `Kennt ${notes.length} ${notes.length === 1 ? 'Erinnerung' : 'Erinnerungen'}`}
          </Text>
          <Text style={[s.h1, { color: colors.foreground }]}>Frag mich einfach.</Text>
        </View>
        <Press testID="chat-audio-toggle" label={speech.enabled ? 'Automatisches Vorlesen ausschalten' : 'Automatisches Vorlesen einschalten'}
          onPress={speech.toggle} style={[s.clear, { borderColor: colors.border }]}>
          <Feather name={speech.enabled ? 'volume-2' : 'volume-x'} size={18} color={speech.enabled ? colors.primary : colors.mutedForeground} />
        </Press>
        {chat.length > 0 && (
          <Press label="Verlauf löschen" onPress={() => setConfirmClear(true)} style={[s.clear, { borderColor: colors.border }]}>
            <Feather name="rotate-ccw" size={16} color={colors.mutedForeground} />
          </Press>
        )}
      </View>

      <View style={{ flex: 1 }}>
        <FlatList
        ref={scrollAnchor.list}
        inverted={chat.length > 0}
        data={data}
        keyExtractor={(m) => m.id}
        renderItem={renderItem}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onLayout={(event) => scrollAnchor.onViewportLayout(event.nativeEvent.layout.height)}
        onContentSizeChange={scrollAnchor.onContentSizeChange}
        onScrollBeginDrag={scrollAnchor.onScrollBeginDrag}
        contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: CHAT_CONTENT_PADDING, flexGrow: 1 }}
        ListHeaderComponent={awaitingReply ? (
          <View style={[s.theirs, s.typing, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[s.srcLabel, { color: colors.mutedForeground }]}>Ich suche in deinen Erinnerungen …</Text>
          </View>
        ) : undefined}
        ListEmptyComponent={
          <View style={{ gap: 12, paddingTop: 8 }}>
            <Text style={[s.lead, { color: colors.mutedForeground }]}>
              {notes.length === 0
                ? 'Ich kann deine Erinnerungen, To-dos und Profilangaben für dich durchsuchen.'
                : 'Ich antworte anhand deiner Erinnerungen, To-dos und Profilangaben und zeige dir die Quellen.'}
            </Text>
            <Text style={[s.kicker, { color: colors.mutedForeground, marginTop: 8 }]}>Beispielfragen</Text>
            {EXAMPLE_QUESTIONS.map((q) => (
              <Press key={q} onPress={() => setInput(q)} style={[s.example, { borderColor: colors.border }]}>
                <Text style={[s.exampleText, { color: colors.foreground }]}>{q}</Text>
                <Feather name="corner-down-left" size={14} color={colors.mutedForeground} />
              </Press>
            ))}
          </View>
        }
      />
        <ScrollToTopButton onPress={scrollAnchor.scrollToBeginning} />
      </View>

      <View style={{ paddingHorizontal: 16, paddingBottom: bottom - 8, paddingTop: 6, gap: 8 }}>
        {error && <ErrorNote message={error.msg} onRetry={error.retry} />}
        {speech.error && <ErrorNote message={speech.error} onRetry={speech.retry} />}
        {rec.error && <ErrorNote message={rec.error.message} onRetry={toggleMic} />}
        <Text style={[s.srcLabel, { color: colors.mutedForeground }]}>
          {awaitingReply ? 'Frage gesendet · Memoria antwortet …' : voiceProcessing ? 'Deine Frage wird abgeschrieben und automatisch gesendet …' : preparingMic ? 'Aufnahme wird vorbereitet …' : rec.active ? 'Aufnahme stoppen – deine Frage wird direkt gesendet.' : speech.speakingId ? 'Memoria spricht. Du kannst sie mit dem Mikrofon unterbrechen.' : speech.enabled ? 'Sprachfragen werden direkt gesendet · Antworten werden vorgelesen' : 'Sprachfragen werden direkt gesendet · Vorlesen ist aus'}
        </Text>
        <View style={[s.composer, { backgroundColor: colors.card, borderColor: rec.active ? colors.recording : colors.border }]}>
          {rec.active ? (
            <View style={s.recRow}>
              <View style={[s.recDot, { backgroundColor: colors.recording }]} />
              <Text style={[s.exampleText, { color: colors.foreground }]}>Ich höre · {formatDuration(rec.durationMs)}</Text>
            </View>
          ) : (
            <TextInput
              testID="chat-input"
              value={input}
              onChangeText={setInput}
              placeholder={transcribe.isPending ? 'Schreibe deine Frage ab …' : 'Was möchtest du wissen?'}
              placeholderTextColor={colors.mutedForeground}
              multiline
              editable={!busy}
              style={[s.input, { color: colors.foreground }]}
            />
          )}
          <Press testID="chat-mic" label={rec.active ? 'Aufnahme beenden und Frage senden' : 'Frage einsprechen'} onPress={toggleMic} disabled={busy}
            style={[s.round, { backgroundColor: rec.active ? colors.recording : colors.secondary }]}>
            {transcribe.isPending ? <ActivityIndicator size="small" color={colors.primary} />
              : <Feather name={rec.active ? 'square' : 'mic'} size={18} color={rec.active ? colors.primaryForeground : colors.primary} />}
          </Press>
          {!rec.active && (
            <Press testID="chat-send" label="Senden" onPress={submit} disabled={!input.trim() || busy}
              style={[s.round, { backgroundColor: colors.primary }]}>
              <Feather name="arrow-up" size={18} color={colors.primaryForeground} />
            </Press>
          )}
        </View>
      </View>

      <ConfirmDialog
        visible={confirmClear}
        title="Verlauf löschen?"
        message="Nur das Gespräch mit Memoria wird entfernt. Deine Erinnerungen bleiben."
        confirmLabel="Verlauf löschen"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => { void speech.stop(); clearChat(); setConfirmClear(false); }}
      />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 22, paddingBottom: 6, gap: 12 },
  kicker: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 0.1 },
  h1: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, marginTop: 6, letterSpacing: -0.4 },
  lead: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  clear: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  msgWrap: { marginVertical: CHAT_MESSAGE_MARGIN },
  mine: { maxWidth: '84%', borderRadius: 22, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 11 },
  theirs: { maxWidth: '92%', borderRadius: 22, borderBottomLeftRadius: 6, paddingHorizontal: 16, paddingVertical: 13, borderWidth: 1 },
  mineText: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  theirText: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 6, alignSelf: 'flex-start' },
  sources: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 8, maxWidth: '92%' },
  srcLabel: { fontFamily: fonts.medium, fontSize: 12 },
  src: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  srcText: { fontFamily: fonts.medium, fontSize: 13 },
  example: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, padding: 14 },
  exampleText: { fontFamily: fonts.body, fontSize: 15, flex: 1 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderWidth: 1, borderRadius: 26, padding: 6, paddingLeft: 16 },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 16, maxHeight: 120, paddingVertical: 10, minHeight: 40 },
  recRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 40 },
  recDot: { width: 10, height: 10, borderRadius: 5 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
