import type { AppSettings, ChatMessage, MessageStats, ModelInfo } from '../types/chat';

export interface StreamCallbacks {
  onDelta: (delta: string, thinkingDelta?: string) => void;
  onComplete: (stats?: MessageStats) => void;
  onError: (error: Error) => void;
}

export interface StreamHandle {
  abort: () => void;
}

export interface ParsedChunkEvent {
  contentDelta: string;
  thinkingDelta: string;
  done: boolean;
  stats?: MessageStats;
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function stripV1Suffix(url: string): string {
  return normalizeBaseUrl(url).replace(/\/v1$/i, '');
}

function buildHeaders(settings: AppSettings, includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  const key = settings.apiKey.trim();
  if (key) {
    headers['Authorization'] = key.startsWith('Bearer ') ? key : `Bearer ${key}`;
  }
  return headers;
}

export function consumeOllamaNdjsonBuffer(buffer: string): {
  events: ParsedChunkEvent[];
  remaining: string;
} {
  const lines = buffer.split('\n');
  const remaining = lines.pop() ?? '';
  const events: ParsedChunkEvent[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    try {
      const json = JSON.parse(line) as {
        message?: { content?: string; thinking?: string };
        response?: string;
        done?: boolean;
        eval_count?: number;
        eval_duration?: number;
        prompt_eval_count?: number;
      };

      const contentDelta = json.message?.content ?? json.response ?? '';
      const thinkingDelta = json.message?.thinking ?? '';
      let stats: MessageStats | undefined;

      if (json.done) {
        const totalTokens =
          (json.eval_count ?? 0) + (json.prompt_eval_count ?? 0) || undefined;
        const tokensPerSec =
          json.eval_count && json.eval_duration && json.eval_duration > 0
            ? Number((json.eval_count / (json.eval_duration / 1e9)).toFixed(1))
            : undefined;
        stats = { tokensPerSec, totalTokens };
      }

      events.push({
        contentDelta,
        thinkingDelta,
        done: Boolean(json.done),
        stats,
      });
    } catch {
      // Ignore malformed partial line
    }
  }

  return { events, remaining };
}

export function consumeOpenAiSseBuffer(buffer: string): {
  events: ParsedChunkEvent[];
  remaining: string;
} {
  const lines = buffer.split('\n');
  const remaining = lines.pop() ?? '';
  const events: ParsedChunkEvent[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || !line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (!payload) continue;
    if (payload === '[DONE]') {
      events.push({ contentDelta: '', thinkingDelta: '', done: true });
      continue;
    }

    try {
      const json = JSON.parse(payload) as {
        choices?: Array<{
          delta?: {
            content?: string;
            reasoning_content?: string;
            thinking?: string;
          };
          finish_reason?: string | null;
        }>;
        usage?: {
          total_tokens?: number;
        };
      };

      const choice = json.choices?.[0];
      const contentDelta = choice?.delta?.content ?? '';
      const thinkingDelta =
        choice?.delta?.reasoning_content ?? choice?.delta?.thinking ?? '';
      const done = Boolean(choice?.finish_reason);
      const stats = json.usage?.total_tokens
        ? { totalTokens: json.usage.total_tokens }
        : undefined;

      if (contentDelta || thinkingDelta || done || stats) {
        events.push({ contentDelta, thinkingDelta, done, stats });
      }
    } catch {
      // Ignore incomplete SSE line
    }
  }

  return { events, remaining };
}

export function buildOllamaChatPayload(
  messages: ChatMessage[],
  settings: AppSettings
): Record<string, unknown> {
  const formatted: Array<Record<string, unknown>> = [];

  if (settings.systemPrompt.trim()) {
    formatted.push({
      role: 'system',
      content: settings.systemPrompt.trim(),
    });
  }

  for (const msg of messages) {
    if (msg.isError || msg.role === 'system') continue;
    const item: Record<string, unknown> = {
      role: msg.role,
      content: msg.content,
    };
    if (msg.images && msg.images.length > 0) {
      item.images = msg.images
        .map((img) => img.base64)
        .filter((b64) => Boolean(b64));
    }
    formatted.push(item);
  }

  return {
    model: settings.selectedModel,
    messages: formatted,
    stream: true,
    options: {
      temperature: settings.temperature,
    },
  };
}

export function buildOpenAiChatPayload(
  messages: ChatMessage[],
  settings: AppSettings
): Record<string, unknown> {
  const formatted: Array<Record<string, unknown>> = [];

  if (settings.systemPrompt.trim()) {
    formatted.push({
      role: 'system',
      content: settings.systemPrompt.trim(),
    });
  }

  for (const msg of messages) {
    if (msg.isError || msg.role === 'system') continue;
    if (msg.images && msg.images.length > 0) {
      const parts: Array<Record<string, unknown>> = [];
      if (msg.content.trim()) {
        parts.push({ type: 'text', text: msg.content });
      }
      for (const img of msg.images) {
        if (!img.base64) continue;
        parts.push({
          type: 'image_url',
          image_url: {
            url: `data:${img.mimeType || 'image/jpeg'};base64,${img.base64}`,
          },
        });
      }
      formatted.push({ role: msg.role, content: parts });
    } else {
      formatted.push({ role: msg.role, content: msg.content });
    }
  }

  return {
    model: settings.selectedModel,
    messages: formatted,
    stream: true,
    temperature: settings.temperature,
  };
}

function formatByteSize(bytes?: number): string | undefined {
  if (!bytes || bytes <= 0) return undefined;
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(0)} MB`;
}

export async function fetchAvailableModels(settings: AppSettings): Promise<ModelInfo[]> {
  const base = normalizeBaseUrl(settings.baseUrl);
  if (!base) {
    throw new Error('서버 주소(Base URL)를 입력해 주세요.');
  }

  const headers = buildHeaders(settings, false);

  if (settings.backendType === 'ollama') {
    const res = await fetch(`${stripV1Suffix(base)}/api/tags`, { headers });
    if (!res.ok) {
      throw new Error(`Ollama 연결 실패 (HTTP ${res.status})`);
    }
    const data = (await res.json()) as {
      models?: Array<{ name: string; model?: string; size?: number }>;
    };
    return (data.models ?? []).map((m) => ({
      id: m.name || m.model || 'unknown',
      name: m.name || m.model || 'unknown',
      size: formatByteSize(m.size),
    }));
  }

  // Open WebUI (/api/models) or standard OpenAI-compatible (/v1/models)
  const candidates = base.endsWith('/v1')
    ? [`${base}/models`]
    : [`${base}/api/models`, `${base}/v1/models`];

  let lastStatus = 0;
  for (const endpoint of candidates) {
    try {
      const res = await fetch(endpoint, { headers });
      if (!res.ok) {
        lastStatus = res.status;
        continue;
      }
      const data = (await res.json()) as {
        data?: Array<{ id: string; name?: string }>;
        models?: Array<{ id?: string; name?: string }>;
      };
      const list = data.data ?? data.models ?? [];
      return list
        .map((m) => ({
          id: m.id ?? m.name ?? '',
          name: m.name ?? m.id ?? '',
        }))
        .filter((m) => Boolean(m.id));
    } catch {
      // Try next endpoint candidate
    }
  }

  if (lastStatus === 401 || lastStatus === 403) {
    throw new Error('인증 실패: Open WebUI API 키(Bearer Token)를 확인해 주세요.');
  }
  throw new Error(
    lastStatus
      ? `모델 목록 조회 실패 (HTTP ${lastStatus})`
      : '서버에 연결할 수 없습니다. Tailscale 및 서버 주소를 확인해 주세요.'
  );
}

function getOpenAiChatEndpoints(baseUrl: string): string[] {
  const base = normalizeBaseUrl(baseUrl);
  if (base.endsWith('/v1')) {
    return [`${base}/chat/completions`];
  }
  return [`${base}/api/chat/completions`, `${base}/v1/chat/completions`];
}

export function streamChatCompletion(
  messages: ChatMessage[],
  settings: AppSettings,
  callbacks: StreamCallbacks
): StreamHandle {
  const base = normalizeBaseUrl(settings.baseUrl);
  if (!base) {
    callbacks.onError(new Error('설정에서 PC 서버 주소를 먼저 입력해 주세요.'));
    return { abort: () => {} };
  }

  const endpoints =
    settings.backendType === 'ollama'
      ? [`${stripV1Suffix(base)}/api/chat`]
      : getOpenAiChatEndpoints(base);

  const payload =
    settings.backendType === 'ollama'
      ? buildOllamaChatPayload(messages, settings)
      : buildOpenAiChatPayload(messages, settings);

  let activeXhr: XMLHttpRequest | null = null;
  let aborted = false;

  const runAttempt = (attemptIndex: number) => {
    if (aborted) return;
    const url = endpoints[attemptIndex];
    const xhr = new XMLHttpRequest();
    activeXhr = xhr;

    let processedLength = 0;
    let lineBuffer = '';
    let completed = false;
    let latestStats: MessageStats | undefined;

    const flushChunks = (isFinal: boolean) => {
      const responseText = xhr.responseText || '';
      if (responseText.length > processedLength) {
        const fresh = responseText.slice(processedLength);
        processedLength = responseText.length;
        lineBuffer += fresh;
      }

      if (isFinal && lineBuffer && !lineBuffer.endsWith('\n')) {
        lineBuffer += '\n';
      }

      const parsed =
        settings.backendType === 'ollama'
          ? consumeOllamaNdjsonBuffer(lineBuffer)
          : consumeOpenAiSseBuffer(lineBuffer);
      lineBuffer = parsed.remaining;

      for (const evt of parsed.events) {
        if (evt.contentDelta || evt.thinkingDelta) {
          callbacks.onDelta(evt.contentDelta, evt.thinkingDelta || undefined);
        }
        if (evt.stats) {
          latestStats = { ...latestStats, ...evt.stats };
        }
        if (evt.done && !completed) {
          completed = true;
          callbacks.onComplete(latestStats);
        }
      }
    };

    xhr.open('POST', url, true);
    const headers = buildHeaders(settings, true);
    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value);
    }

    xhr.onprogress = () => {
      if (aborted || xhr.status >= 400) return;
      flushChunks(false);
    };

    xhr.onload = () => {
      if (aborted) return;

      // Fallback from /api/chat/completions -> /v1/chat/completions on 404/405
      if (
        (xhr.status === 404 || xhr.status === 405) &&
        attemptIndex + 1 < endpoints.length
      ) {
        runAttempt(attemptIndex + 1);
        return;
      }

      if (xhr.status >= 400) {
        let detail = `HTTP ${xhr.status}`;
        try {
          const errJson = JSON.parse(xhr.responseText) as {
            error?: string | { message?: string };
            detail?: string;
          };
          if (typeof errJson.error === 'string') detail = errJson.error;
          else if (errJson.error?.message) detail = errJson.error.message;
          else if (errJson.detail) detail = errJson.detail;
        } catch {
          if (xhr.responseText) {
            detail = xhr.responseText.slice(0, 180);
          }
        }
        callbacks.onError(new Error(`서버 오류: ${detail}`));
        return;
      }

      flushChunks(true);
      if (!completed) {
        completed = true;
        callbacks.onComplete(latestStats);
      }
    };

    xhr.onerror = () => {
      if (aborted) return;
      callbacks.onError(
        new Error(
          'PC 서버에 연결할 수 없습니다. Tailscale 연결 상태와 서버 주소를 확인해 주세요.'
        )
      );
    };

    xhr.ontimeout = () => {
      if (aborted) return;
      callbacks.onError(new Error('응답 시간이 초과되었습니다.'));
    };

    xhr.timeout = 180000;
    xhr.send(JSON.stringify(payload));
  };

  runAttempt(0);

  return {
    abort: () => {
      aborted = true;
      try {
        activeXhr?.abort();
      } catch {
        // Ignore abort error
      }
    },
  };
}

export async function transcribeAudioFile(
  fileUri: string,
  settings: AppSettings
): Promise<string> {
  const customEndpoint = settings.sttEndpoint.trim();
  const base = normalizeBaseUrl(settings.baseUrl);
  const candidates = customEndpoint
    ? [customEndpoint]
    : [
        `${base}/api/v1/audio/transcriptions`,
        `${stripV1Suffix(base)}/v1/audio/transcriptions`,
      ];

  const headers = buildHeaders(settings, false);

  for (const endpoint of candidates) {
    const form = new FormData();
    form.append('file', {
      uri: fileUri,
      name: 'voice.m4a',
      type: 'audio/m4a',
    } as unknown as Blob);
    form.append('model', 'whisper-1');

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: form,
      });
      if (!res.ok) continue;
      const json = (await res.json()) as { text?: string };
      if (typeof json.text === 'string') {
        return json.text.trim();
      }
    } catch {
      // Try next endpoint
    }
  }

  throw new Error(
    '음성 인식 서버(Open WebUI / Whisper STT)에 연결하지 못했습니다. 설정을 확인하거나 키보드 마이크 버튼을 사용해 주세요.'
  );
}
