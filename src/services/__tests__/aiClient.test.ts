import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOllamaChatPayload,
  buildOpenAiChatPayload,
  consumeOllamaNdjsonBuffer,
  consumeOpenAiSseBuffer,
  normalizeBaseUrl,
} from '../aiClient.ts';
import type { AppSettings, ChatMessage } from '../../types/chat.ts';

const baseSettings: AppSettings = {
  backendType: 'ollama',
  baseUrl: 'https://pc.tailnet.ts.net/',
  apiKey: '',
  selectedModel: 'gemma4:latest',
  systemPrompt: 'You are helpful.',
  temperature: 0.6,
  autoSpeak: false,
  speechLanguage: 'ko-KR',
  sttEndpoint: '',
  githubRepo: '',
};

test('normalizeBaseUrl strips trailing slashes and whitespace', () => {
  assert.equal(
    normalizeBaseUrl('  https://pc.tailnet.ts.net///  '),
    'https://pc.tailnet.ts.net'
  );
});

test('consumeOllamaNdjsonBuffer parses complete lines and keeps partial tail', () => {
  const chunk =
    '{"message":{"content":"안녕","thinking":"생각"},"done":false}\n' +
    '{"message":{"content":"하세요"},"done":true,"eval_count":20,"eval_duration":1000000000,"prompt_eval_count":10}\n' +
    '{"message":{"content":"partial';

  const { events, remaining } = consumeOllamaNdjsonBuffer(chunk);
  assert.equal(events.length, 2);
  assert.equal(events[0].contentDelta, '안녕');
  assert.equal(events[0].thinkingDelta, '생각');
  assert.equal(events[0].done, false);

  assert.equal(events[1].contentDelta, '하세요');
  assert.equal(events[1].done, true);
  assert.equal(events[1].stats?.tokensPerSec, 20);
  assert.equal(events[1].stats?.totalTokens, 30);
  assert.equal(remaining, '{"message":{"content":"partial');
});

test('consumeOpenAiSseBuffer parses SSE deltas and [DONE]', () => {
  const sse =
    'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n' +
    'data: {"choices":[{"delta":{"reasoning_content":"Step 1"}}]}\n\n' +
    'data: [DONE]\n';

  const { events, remaining } = consumeOpenAiSseBuffer(sse);
  assert.equal(events.length, 3);
  assert.equal(events[0].contentDelta, 'Hello');
  assert.equal(events[1].thinkingDelta, 'Step 1');
  assert.equal(events[2].done, true);
  assert.equal(remaining, '');
});

test('buildOllamaChatPayload formats multimodal images as base64 array', () => {
  const messages: ChatMessage[] = [
    {
      id: '1',
      role: 'user',
      content: '이 사진 설명해줘',
      createdAt: 1,
      images: [
        {
          id: 'img1',
          uri: 'file:///a.jpg',
          base64: 'QUJD',
          mimeType: 'image/jpeg',
        },
      ],
    },
  ];

  const payload = buildOllamaChatPayload(messages, baseSettings) as {
    model: string;
    messages: Array<{ role: string; content: string; images?: string[] }>;
  };

  assert.equal(payload.model, 'gemma4:latest');
  assert.equal(payload.messages.length, 2);
  assert.equal(payload.messages[0].role, 'system');
  assert.deepEqual(payload.messages[1].images, ['QUJD']);
});

test('buildOpenAiChatPayload formats multimodal images as image_url data URI', () => {
  const messages: ChatMessage[] = [
    {
      id: '1',
      role: 'user',
      content: 'What is this?',
      createdAt: 1,
      images: [
        {
          id: 'img1',
          uri: 'file:///a.png',
          base64: 'MTIz',
          mimeType: 'image/png',
        },
      ],
    },
  ];

  const payload = buildOpenAiChatPayload(messages, {
    ...baseSettings,
    backendType: 'openai',
  }) as {
    messages: Array<{ role: string; content: unknown }>;
  };

  assert.equal(payload.messages.length, 2);
  assert.deepEqual(payload.messages[1].content, [
    { type: 'text', text: 'What is this?' },
    {
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,MTIz' },
    },
  ]);
});
