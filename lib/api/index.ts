import { useMutation } from '@tanstack/react-query';
import {
  chatWithMemoria,
  classifyMemory,
  getRecommendations,
  MistralApiError,
  parseTodos,
  setAuthTokenGetter,
  synthesizeMemoriaSpeech,
  transcribeAudio,
  validateMistralKey,
} from './mistral';
import type {
  ChatWithMemoria200,
  ClassifyMemory200,
  ClassifyMemoryBody,
  GetRecommendations200,
  MemoriaSpeechInput,
  MemoriaSpeechOutput,
  MemoryChatInput,
  ParseTodos200,
  TodoParseInput,
  TranscribeAudio200,
  TranscribeAudioBody,
} from './types';

export * from './types';
export {
  chatWithMemoria,
  classifyMemory,
  getRecommendations,
  MistralApiError,
  parseTodos,
  setAuthTokenGetter,
  synthesizeMemoriaSpeech,
  transcribeAudio,
  validateMistralKey,
};

export function useTranscribeAudio() {
  return useMutation<TranscribeAudio200, Error, { data: TranscribeAudioBody }>({
    mutationKey: ['transcribeAudio'],
    mutationFn: ({ data }) => transcribeAudio(data),
  });
}

export function useSynthesizeMemoriaSpeech() {
  return useMutation<MemoriaSpeechOutput, Error, { data: MemoriaSpeechInput }>({
    mutationKey: ['synthesizeMemoriaSpeech'],
    mutationFn: ({ data }) => synthesizeMemoriaSpeech(data),
  });
}

export function useClassifyMemory() {
  return useMutation<ClassifyMemory200, Error, { data: ClassifyMemoryBody }>({
    mutationKey: ['classifyMemory'],
    mutationFn: ({ data }) => classifyMemory(data),
  });
}

export function useChatWithMemoria() {
  return useMutation<ChatWithMemoria200, Error, { data: MemoryChatInput }>({
    mutationKey: ['chatWithMemoria'],
    mutationFn: ({ data }) => chatWithMemoria(data),
  });
}

export function useParseTodos() {
  return useMutation<ParseTodos200, Error, { data: TodoParseInput }>({
    mutationKey: ['parseTodos'],
    mutationFn: ({ data }) => parseTodos(data),
  });
}

export function useGetRecommendations() {
  return useMutation<GetRecommendations200, Error, { data: MemoryChatInput }>({
    mutationKey: ['getRecommendations'],
    mutationFn: ({ data }) => getRecommendations(data),
  });
}
