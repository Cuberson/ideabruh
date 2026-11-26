import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOpenRouterSseLine } from './openrouter';

test('parseOpenRouterSseLine parses streaming SSE content deltas and [DONE] sentinel', () => {
  assert.equal(parseOpenRouterSseLine(''), null);
  assert.equal(parseOpenRouterSseLine(': OPENROUTER PROCESSING'), null);

  const delta = parseOpenRouterSseLine(
    'data: {"choices":[{"delta":{"content":"### Idea 1"},"finish_reason":null}]}',
  );
  assert.deepEqual(delta, {
    content: '### Idea 1',
    done: false,
  });

  const done = parseOpenRouterSseLine('data: [DONE]');
  assert.deepEqual(done, {
    content: '',
    done: true,
  });
});

test('parseOpenRouterSseLine extracts upstream OpenRouter errors', () => {
  const errChunk = parseOpenRouterSseLine(
    'data: {"error":{"message":"Rate limit exceeded"}}',
  );
  assert.deepEqual(errChunk, {
    content: '',
    done: true,
    error: 'Rate limit exceeded',
  });
});
