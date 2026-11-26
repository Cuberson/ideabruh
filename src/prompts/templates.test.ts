import test from 'node:test';
import assert from 'node:assert/strict';
import {
  composePrompt,
  getStrategyDescriptors,
  MAX_CONTEXT_LENGTH,
  validateContextInput,
} from './templates';

test('getStrategyDescriptors preserves canonical strategy ordering and deduplicates', () => {
  const descriptors = getStrategyDescriptors(['x-for-y', 'micro-niche', 'x-for-y']);
  assert.equal(descriptors.length, 2);
  assert.equal(descriptors[0]?.id, 'micro-niche');
  assert.equal(descriptors[1]?.id, 'x-for-y');
});

test('validateContextInput rejects text exceeding 500 characters', () => {
  const valid = validateContextInput('a'.repeat(MAX_CONTEXT_LENGTH));
  assert.equal(valid.valid, true);
  assert.equal(valid.error, null);

  const invalid = validateContextInput('a'.repeat(MAX_CONTEXT_LENGTH + 1));
  assert.equal(invalid.valid, false);
  assert.ok(invalid.error?.includes('500'));
});

test('composePrompt generates structured prompt for all three strategies with <= 3 ideas constraint', () => {
  const prompt = composePrompt({
    strategies: ['micro-niche', 'large-scale', 'x-for-y'],
    context: 'Cold-chain pharma logistics',
  });

  assert.ok(prompt.includes('Generate exactly 3 distinct startup ideas'));
  assert.ok(prompt.includes('Micro-Niche Problem'));
  assert.ok(prompt.includes('Common Large-Scale Problem'));
  assert.ok(prompt.includes('"X for Y" Adaptation'));
  assert.ok(prompt.includes('Cold-chain pharma logistics'));
  assert.ok(prompt.includes('Output at most 3 idea sections.'));
});

test('composePrompt throws when no strategy is provided', () => {
  assert.throws(() => composePrompt({ strategies: [] }), /At least one ideation strategy/);
});
