import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_STRATEGY_STATE,
  isApplyAllActive,
  strategyReducer,
} from './strategyReducer';

test('strategyReducer starts with all three strategies active', () => {
  assert.equal(INITIAL_STRATEGY_STATE.selected.length, 3);
  assert.equal(isApplyAllActive(INITIAL_STRATEGY_STATE.selected), true);
});

test('strategyReducer prevents deselecting the last active strategy', () => {
  const singleState = { selected: ['micro-niche'] as const, notice: null };
  const next = strategyReducer(
    { selected: [...singleState.selected], notice: null },
    { type: 'TOGGLE_STRATEGY', id: 'micro-niche' },
  );

  assert.deepEqual(next.selected, ['micro-niche']);
  assert.ok(next.notice?.includes('At least one'));
});

test('strategyReducer Apply All activates all strategies when partially selected', () => {
  const partial = { selected: ['large-scale' as const], notice: null };
  const next = strategyReducer(partial, { type: 'TOGGLE_APPLY_ALL' });
  assert.deepEqual(next.selected, ['micro-niche', 'large-scale', 'x-for-y']);
});

test('strategyReducer Apply All reduces to single default strategy when all are active', () => {
  const next = strategyReducer(INITIAL_STRATEGY_STATE, { type: 'TOGGLE_APPLY_ALL' });
  assert.deepEqual(next.selected, ['micro-niche']);
});
