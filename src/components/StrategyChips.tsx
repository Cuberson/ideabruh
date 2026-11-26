import { AlertCircle, Check } from 'lucide-react';
import { useIdeation } from '../context/IdeationContext';
import { isApplyAllActive } from '../lib/strategyReducer';
import { cn } from '../lib/utils';
import { STRATEGIES, STRATEGY_ORDER } from '../prompts/templates';
import { Label } from './ui/label';
import { Switch } from './ui/switch';

export function StrategyChips() {
  const { strategyState, toggleStrategy, toggleApplyAll } = useIdeation();
  const applyAllOn = isApplyAllActive(strategyState.selected);

  return (
    <section aria-labelledby="strategy-selector-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h2
            id="strategy-selector-heading"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Ideation Strategies
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {strategyState.selected.length} of {STRATEGY_ORDER.length} active · At least 1 required
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Switch
            id="apply-all-strategies"
            checked={applyAllOn}
            onCheckedChange={toggleApplyAll}
            aria-label="Apply all three ideation strategies"
          />
          <Label
            htmlFor="apply-all-strategies"
            className="text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
          >
            Apply All
          </Label>
        </div>
      </div>

      <div
        role="group"
        aria-label="Selectable startup ideation strategies"
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {STRATEGY_ORDER.map((strategyId) => {
          const strategy = STRATEGIES[strategyId];
          const active = strategyState.selected.includes(strategyId);

          return (
            <button
              key={strategyId}
              type="button"
              aria-pressed={active}
              onClick={() => toggleStrategy(strategyId)}
              className={cn(
                'group flex flex-col items-start justify-between gap-2 rounded-lg border p-4 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background cursor-pointer',
                active
                  ? 'border-slate-900 bg-slate-900 text-slate-50 dark:border-sky-400 dark:bg-sky-950/50 dark:text-slate-50'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800/60',
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-semibold leading-tight">
                  {strategy.label}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors',
                    active
                      ? 'border-sky-400 bg-sky-400 text-slate-950'
                      : 'border-slate-300 bg-transparent dark:border-slate-700',
                  )}
                >
                  {active && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                </span>
              </div>
              <p
                className={cn(
                  'text-xs leading-relaxed',
                  active
                    ? 'text-slate-200 dark:text-slate-300'
                    : 'text-slate-600 dark:text-slate-400',
                )}
              >
                {strategy.descriptor}
              </p>
            </button>
          );
        })}
      </div>

      {strategyState.notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>{strategyState.notice}</span>
        </div>
      )}
    </section>
  );
}
