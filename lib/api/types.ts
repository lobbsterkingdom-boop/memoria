export type MistralKeyStatus = { valid: true };

export interface MemoriaSpeechInput {
  text: string;
}

export type MemoriaSpeechOutputMimeType = 'audio/wav';

export interface MemoriaSpeechOutput {
  audioData: string;
  mimeType: MemoriaSpeechOutputMimeType;
}

export interface ClientTime {
  now: string;
  localDate: string;
  timeZone: string;
}

export interface TodoProposal {
  title: string;
  listName: string;
  dueDate: string | null;
  dueTime: string | null;
  deadlineText: string;
}

export type TodoTask = TodoProposal & {
  id: string;
  createdAt: string;
  completedAt: string | null;
};

export interface TodoParseInput {
  text: string;
  lists: string[];
  time: ClientTime;
}

export interface PersonalRecommendation {
  id: string;
  title: string;
  message: string;
  eventDate: string;
  evidence: string;
  sourceIds: string[];
  todoIds: string[];
  usedProfile: boolean;
}

export type MemoryChatInputHistoryItemRole = 'user' | 'assistant';

export type MemoryChatInputHistoryItem = {
  role: MemoryChatInputHistoryItemRole;
  content: string;
};

export type MemoryNoteEntriesItem = {
  id: string;
  text: string;
  createdAt: string;
  summary: string;
};

export interface MemoryNote {
  id: string;
  title: string;
  category: string;
  entries: MemoryNoteEntriesItem[];
}

export interface ProfileField {
  id: string;
  label: string;
  value: string;
}

export interface UserProfile {
  name: string;
  birthday: string;
  weddingAnniversary: string;
  partnerName: string;
  motherName: string;
  fatherName: string;
  customFields: ProfileField[];
}

export interface MemoryChatInput {
  question: string;
  notes: MemoryNote[];
  profile?: UserProfile;
  todos?: TodoTask[];
  time?: ClientTime;
  history: MemoryChatInputHistoryItem[];
}

export type ParseTodos200 = {
  tasks: TodoProposal[];
};

export type GetRecommendations200 = {
  warning?: string;
  recommendations: PersonalRecommendation[];
};

export type TranscribeAudioBody = {
  audio: string;
  mimeType: string;
};

export type TranscribeAudio200 = {
  text: string;
};

export type ClassifyMemoryBody = {
  text: string;
  topics: string[];
};

export type ClassifyMemory200Category = 'Menschen' | 'Alltag' | 'Arbeit' | 'Wissen';

export type ClassifyMemory200 = {
  topic: string;
  category: ClassifyMemory200Category;
  summary: string;
};

export type ChatWithMemoria200 = {
  answer: string;
  sourceIds: string[];
  usedProfile?: boolean;
  todoIds?: string[];
};
