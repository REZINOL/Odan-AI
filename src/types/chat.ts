export type BackendType = 'ollama' | 'openai';

export interface Attachment {
  id: string;
  uri: string;
  base64: string;
  mimeType: string;
  width?: number;
  height?: number;
}

export interface MessageStats {
  tokensPerSec?: number;
  totalTokens?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  thinking?: string;
  images?: Attachment[];
  createdAt: number;
  model?: string;
  stats?: MessageStats;
  isError?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  model: string;
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  backendType: BackendType;
  baseUrl: string;
  apiKey: string;
  selectedModel: string;
  systemPrompt: string;
  temperature: number;
  autoSpeak: boolean;
  speechLanguage: string;
  sttEndpoint: string;
  githubRepo: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  size?: string;
}
