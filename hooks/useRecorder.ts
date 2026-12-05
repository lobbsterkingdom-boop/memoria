import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';

export const MAX_MS = 3 * 60 * 1000;
export const MAX_BYTES = 20 * 1024 * 1024;

export interface RecordedAudio {
  base64: string;
  mimeType: string;
  bytes: number;
}

export type RecorderError =
  | { kind: 'permission'; canAskAgain: boolean; message: string }
  | { kind: 'start' | 'stop' | 'size'; message: string };

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => {
      const s = String(r.result ?? '');
      resolve(s.includes(',') ? s.split(',')[1] : s);
    };
    r.onerror = () => reject(new Error('Die Aufnahme konnte nicht gelesen werden.'));
    r.readAsDataURL(blob);
  });
}

export function useRecorder(onLimitReached?: (audio: RecordedAudio | null) => void) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 200);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<RecorderError | null>(null);
  const stoppingRef = useRef(false);
  const limitRef = useRef(onLimitReached);
  limitRef.current = onLimitReached;

  const start = useCallback(async () => {
    setError(null);
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError({
          kind: 'permission',
          canAskAgain: perm.canAskAgain,
          message: 'Memoria braucht Zugriff auf dein Mikrofon, um Gespräche aufzunehmen.',
        });
        return false;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setActive(true);
      return true;
    } catch (e) {
      setError({ kind: 'start', message: `Die Aufnahme konnte nicht starten. ${e instanceof Error ? e.message : ''}`.trim() });
      return false;
    }
  }, [recorder]);

  const stop = useCallback(async (): Promise<RecordedAudio | null> => {
    if (stoppingRef.current) return null;
    stoppingRef.current = true;
    try {
      await recorder.stop();
      setActive(false);
      if (Platform.OS !== 'web') {
        setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      }
      const uri = recorder.uri;
      if (!uri) throw new Error('Keine Audiodatei gefunden.');
      let base64: string;
      let mimeType: string;
      if (Platform.OS === 'web') {
        const blob = await (await fetch(uri)).blob();
        mimeType = blob.type || 'audio/webm';
        base64 = await blobToBase64(blob);
      } else {
        base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
        mimeType = 'audio/mp4';
      }
      const bytes = Math.floor((base64.length * 3) / 4);
      if (bytes > MAX_BYTES) {
        setError({ kind: 'size', message: 'Die Aufnahme ist größer als 20 MB. Bitte nimm kürzere Abschnitte auf.' });
        return null;
      }
      return { base64, mimeType, bytes };
    } catch (e) {
      setActive(false);
      setError({ kind: 'stop', message: `Die Aufnahme konnte nicht gesichert werden. ${e instanceof Error ? e.message : ''}`.trim() });
      return null;
    } finally {
      stoppingRef.current = false;
    }
  }, [recorder]);

  const stopRef = useRef(stop);
  stopRef.current = stop;

  const ms = state.durationMillis ?? 0;
  useEffect(() => {
    if (active && ms >= MAX_MS && !stoppingRef.current) {
      stopRef.current().then((a) => limitRef.current?.(a));
    }
  }, [active, ms]);

  const cancel = useCallback(async () => {
    try {
      await recorder.stop();
    } catch {
      // ignore
    }
    setActive(false);
  }, [recorder]);

  return { start, stop, cancel, active, durationMs: active ? ms : 0, error, clearError: () => setError(null) };
}

export function formatDuration(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function errorText(e: unknown, fallback: string) {
  if (e instanceof Error && e.message) return `${fallback} (${e.message})`;
  return fallback;
}
