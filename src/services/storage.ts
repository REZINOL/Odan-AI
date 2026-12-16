import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppSettings, ChatSession } from '../types/chat';

const SESSIONS_KEY = '@gemma_mobile/sessions_v1';
const SETTINGS_KEY = '@gemma_mobile/settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  backendType: 'ollama',
  baseUrl: 'http://100.80.25.100:11434',
  apiKey: '',
  selectedModel: 'gemma4:12b',
  systemPrompt:
    '당신은 사용자의 로컬 PC에서 실행되는 친절하고 유능한 AI 어시스턴트 Gemma입니다. 명확하고 구조화된 한국어로 답변하세요.',
  temperature: 0.7,
  autoSpeak: false,
  speechLanguage: 'ko-KR',
  sttEndpoint: '',
  githubRepo: 'REZINOL/Odan-AI',
};

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function loadSessions(): Promise<ChatSession[]> {
  try {
    const raw = await AsyncStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatSession[];
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function saveSessions(sessions: ChatSession[]): Promise<void> {
  const sorted = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(sorted));
}

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function deriveSessionTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '새 대화';
  return cleaned.length > 34 ? `${cleaned.slice(0, 34)}...` : cleaned;
}
