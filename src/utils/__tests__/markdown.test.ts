import assert from 'node:assert/strict';
import test from 'node:test';
import { parseInlineSpans, parseMarkdownBlocks } from '../markdown.ts';

test('parseMarkdownBlocks handles headings, lists, blockquotes, and code blocks', () => {
  const md = [
    '# 제목',
    '',
    '일반 문장입니다.',
    '',
    '- 항목 1',
    '1. 순서 항목',
    '',
    '> 인용문',
    '',
    '```python',
    'print("hello")',
    '```',
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.deepEqual(blocks, [
    { type: 'heading', level: 1, text: '제목' },
    { type: 'paragraph', text: '일반 문장입니다.' },
    { type: 'list_item', ordered: false, marker: '•', text: '항목 1' },
    { type: 'list_item', ordered: true, marker: '1.', text: '순서 항목' },
    { type: 'blockquote', text: '인용문' },
    { type: 'code', language: 'python', code: 'print("hello")' },
  ]);
});

test('parseMarkdownBlocks supports unclosed code blocks while streaming', () => {
  const blocks = parseMarkdownBlocks('```ts\nconst x = 1;');
  assert.deepEqual(blocks, [
    { type: 'code', language: 'ts', code: 'const x = 1;' },
  ]);
});

test('parseInlineSpans parses bold, italic, code, and links', () => {
  const spans = parseInlineSpans(
    '이것은 **굵게**, *기울임*, `코드`, [링크](https://example.com) 테스트'
  );
  assert.deepEqual(spans, [
    { type: 'text', text: '이것은 ' },
    { type: 'bold', text: '굵게' },
    { type: 'text', text: ', ' },
    { type: 'italic', text: '기울임' },
    { type: 'text', text: ', ' },
    { type: 'code', text: '코드' },
    { type: 'text', text: ', ' },
    { type: 'link', label: '링크', url: 'https://example.com' },
    { type: 'text', text: ' 테스트' },
  ]);
});
