import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { useSynthesizeMemoriaSpeech } from '@/lib/api';
import { errorText } from '@/hooks/useRecorder';

type Reply = { id: string; content: string };
const unavailable = 'Die Audioantwort konnte nicht abgespielt werden. Deine Antwort bleibt lesbar.';

function splitText(text: string) {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > 2800) {
    let end = rest.lastIndexOf(' ', 2800);
    if (end < 1800) end = 2800;
    chunks.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

export function useSpokenReply() {
  const [enabled, setEnabled] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const enabledRef = useRef(true);
  const focused = useRef(false);
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastReply = useRef<Reply | null>(null);
  const player = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const activePlayback = useRef<(() => void) | null>(null);
  const activeFile = useRef<string | null>(null);
  const synthesis = useSynthesizeMemoriaSpeech();

  const clearTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const stop = useCallback(async () => {
    generation.current++;
    clearTimer();
    setSpeakingId(null);
    if (Platform.OS === 'web') {
      activePlayback.current?.();
    } else {
      try {
        player.current?.pause();
        player.current?.remove();
      } catch {
        // The player may already have completed.
      }
      player.current = null;
      activePlayback.current?.();
      if (activeFile.current) {
        void FileSystem.deleteAsync(activeFile.current, { idempotent: true }).catch(() => {});
        activeFile.current = null;
      }
    }
  }, [clearTimer]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => {
      focused.current = false;
      void stop();
    };
  }, [stop]));

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void stop();
    });
    return () => listener.remove();
  }, [stop]);

  const playAudio = useCallback(async (audioData: string, turn: number) => {
    if (Platform.OS === 'web') {
      const binary = atob(audioData);
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
      const audio = new window.Audio(url);
      await new Promise<void>((resolve, reject) => {
        let finished = false;
        const settle = (reason?: Error) => {
          if (finished) return;
          finished = true;
          clearTimer();
          audio.onended = null;
          audio.onerror = null;
          activePlayback.current = null;
          URL.revokeObjectURL(url);
          if (reason) reject(reason);
          else resolve();
        };
        const finish = () => settle();
        activePlayback.current = () => {
          audio.pause();
          audio.currentTime = 0;
          finish();
        };
        audio.onended = finish;
        audio.onerror = () => settle(new Error(unavailable));
        timer.current = setTimeout(() => {
          audio.pause();
          settle(new Error(unavailable));
        }, 180_000);
        void audio.play().catch((e) => {
          settle(e instanceof Error ? e : new Error(unavailable));
        });
      });
      return;
    }

    const cacheDirectory = FileSystem.cacheDirectory;
    if (!cacheDirectory) throw new Error(unavailable);
    const path = `${cacheDirectory}memoria-reply-${Date.now()}-${turn}.wav`;
    activeFile.current = path;
    await FileSystem.writeAsStringAsync(path, audioData, { encoding: FileSystem.EncodingType.Base64 });
    if (turn !== generation.current || !focused.current) {
      activeFile.current = null;
      void FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
      return;
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    if (turn !== generation.current || !focused.current) {
      activeFile.current = null;
      void FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
      return;
    }
    const currentPlayer = createAudioPlayer({ uri: path }, { updateInterval: 500 });
    player.current = currentPlayer;
    await new Promise<void>((resolve, reject) => {
      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        clearTimer();
        currentPlayer.remove();
        if (player.current === currentPlayer) player.current = null;
        if (activePlayback.current === finish) activePlayback.current = null;
        if (activeFile.current === path) activeFile.current = null;
        void FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
      };
      const finish = () => {
        if (finished) return;
        cleanup();
        resolve();
      };
      const fail = (reason: Error) => {
        if (finished) return;
        cleanup();
        reject(reason);
      };
      activePlayback.current = finish;
      currentPlayer.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) finish();
      });
      timer.current = setTimeout(() => {
        fail(new Error(unavailable));
      }, 180_000);
      currentPlayer.play();
    });
  }, [clearTimer]);

  const speak = useCallback(async (reply: Reply, automatic = false) => {
    if (!focused.current || (automatic && !enabledRef.current)) return;
    lastReply.current = reply;
    await stop();
    const turn = generation.current;
    if (!focused.current) return;
    setError(null);
    const chunks = splitText(reply.content);
    if (!chunks.length) return;
    setSpeakingId(reply.id);
    try {
      for (const text of chunks) {
        if (turn !== generation.current || !focused.current) return;
        const response = await synthesis.mutateAsync({ data: { text } });
        if (turn !== generation.current || !focused.current) return;
        await playAudio(response.audioData, turn);
      }
      if (turn === generation.current) setSpeakingId(null);
    } catch (e) {
      if (turn !== generation.current) return;
      setSpeakingId(null);
      setError(errorText(e, unavailable));
      await stop();
    }
  }, [playAudio, stop, synthesis]);

  const toggle = () => {
    enabledRef.current = !enabledRef.current;
    setEnabled(enabledRef.current);
    setError(null);
    if (!enabledRef.current) void stop();
  };

  return {
    enabled, speakingId, error, speak, stop, toggle,
    retry: () => { if (lastReply.current) void speak(lastReply.current); },
  };
}
