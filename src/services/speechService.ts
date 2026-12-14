import { requireOptionalNativeModule } from 'expo';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

export interface NativeSpeechModule {
  ExpoSpeechRecognitionModule: {
    requestPermissionsAsync: () => Promise<{ granted: boolean }>;
    start: (options: {
      lang?: string;
      interimResults?: boolean;
      continuous?: boolean;
    }) => void;
    stop: () => void;
    abort: () => void;
    addListener: (
      eventName: string,
      listener: (event: Record<string, unknown>) => void
    ) => { remove: () => void };
  };
}

let cachedSpeechModule: NativeSpeechModule | null | undefined;

export function getNativeSpeechModule(): NativeSpeechModule | null {
  if (cachedSpeechModule !== undefined) {
    return cachedSpeechModule;
  }

  try {
    const native = requireOptionalNativeModule('ExpoSpeechRecognition');
    if (!native && Platform.OS !== 'web') {
      cachedSpeechModule = null;
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech-recognition') as NativeSpeechModule;
    cachedSpeechModule = mod?.ExpoSpeechRecognitionModule ? mod : null;
  } catch {
    cachedSpeechModule = null;
  }
  return cachedSpeechModule;
}

export function isNativeSttSupported(): boolean {
  if (Platform.OS === 'web') {
    const g = globalThis as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(g.SpeechRecognition || g.webkitSpeechRecognition);
  }
  return getNativeSpeechModule() !== null;
}

export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' 코드 블록 생략. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .trim();
}

export function speakText(
  text: string,
  language = 'ko-KR',
  callbacks?: { onDone?: () => void; onError?: () => void }
): void {
  const clean = stripMarkdownForSpeech(text);
  if (!clean) {
    callbacks?.onDone?.();
    return;
  }
  Speech.stop();
  Speech.speak(clean, {
    language,
    rate: 1.0,
    pitch: 1.0,
    onDone: callbacks?.onDone,
    onStopped: callbacks?.onDone,
    onError: callbacks?.onError,
  });
}

export function stopSpeaking(): void {
  Speech.stop();
}
