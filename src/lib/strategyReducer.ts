import { STRATEGY_ORDER } from '../prompts/templates';
import type { StrategyId } from '../types/ideation';

export interface StrategyState {
  selected: StrategyId[];
  notice: string | null;
}

export type StrategyAction =
  | { type: 'TOGGLE_STRATEGY'; id: StrategyId }
  | { type: 'TOGGLE_APPLY_ALL' }
  | { type: 'SET_STRATEGIES'; ids: StrategyId[] }
  | { type: 'CLEAR_NOTICE' };

export const INITIAL_STRATEGY_STATE: StrategyState = {
  selected: [...STRATEGY_ORDER],
  notice: null,
};

export function isApplyAllActive(selected: readonly StrategyId[]): boolean {
  return STRATEGY_ORDER.every((id) => selected.includes(id));
}

export function strategyReducer(state: StrategyState, action: StrategyAction): StrategyState {
  switch (action.type) {
    case 'TOGGLE_STRATEGY': {
      const isSelected = state.selected.includes(action.id);
      if (isSelected) {
        if (state.selected.length <= 1) {
          return {
            ...state,
            notice: 'At least one ideation strategy must remain active.',
          };
        }
        const next = STRATEGY_ORDER.filter(
          (id) => id !== action.id && state.selected.includes(id),
        );
        return {
          selected: next,
          notice: null,
        };
      }
      const next = STRATEGY_ORDER.filter(
        (id) => id === action.id || state.selected.includes(id),
      );
      return {
        selected: next,
        notice: null,
      };
    }

    case 'TOGGLE_APPLY_ALL': {
      if (isApplyAllActive(state.selected)) {
        return {
          selected: ['micro-niche'],
          notice: null,
        };
      }
      return {
        selected: [...STRATEGY_ORDER],
        notice: null,
      };
    }

    case 'SET_STRATEGIES': {
      const filtered = STRATEGY_ORDER.filter((id) => action.ids.includes(id));
      if (filtered.length === 0) {
        return {
          ...state,
          notice: 'At least one ideation strategy must remain active.',
        };
      }
      return {
        selected: filtered,
        notice: null,
      };
    }

    case 'CLEAR_NOTICE':
      return {
        ...state,
        notice: null,
      };
  }
}
