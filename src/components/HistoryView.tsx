import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Search, Trash2 } from 'lucide-react';
import { useIdeation } from '../context/IdeationContext';
import { trackEvent } from '../lib/analytics';
import { HISTORY_PAGE_SIZE, paginateHistory } from '../lib/historyStorage';
import { STRATEGIES } from '../prompts/templates';
import type { StrategyId } from '../types/ideation';
import { IdeaCard } from './IdeaCard';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Input } from './ui/input';

interface HistoryViewProps {
  onGoToGenerator: () => void;
}

function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function HistoryView({ onGoToGenerator }: HistoryViewProps) {
  const { history, removeHistorySession, clearAllHistory } = useIdeation();
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [strategyFilter, setStrategyFilter] = useState<StrategyId | 'all'>('all');
  const [page, setPage] = useState<number>(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((session) => {
      if (strategyFilter !== 'all' && !session.strategies.includes(strategyFilter)) {
        return false;
      }
      if (!q) {
        return true;
      }
      const inContext = session.context.toLowerCase().includes(q);
      const inTitles = session.ideas.some(
        (idea) =>
          idea.title.toLowerCase().includes(q) ||
          idea.pitch.toLowerCase().includes(q) ||
          idea.targetUser.toLowerCase().includes(q),
      );
      return inContext || inTitles;
    });
  }, [history, searchQuery, strategyFilter]);

  const paginated = useMemo(
    () => paginateHistory(filtered, page, HISTORY_PAGE_SIZE),
    [filtered, page],
  );

  const handleCopySession = async (sessionId: string, prompt: string, response: string) => {
    try {
      await navigator.clipboard.writeText(
        ['=== PROMPT ===', prompt, '', '=== RESPONSE ===', response].join('\n'),
      );
      setCopiedId(sessionId);
      trackEvent('copy_clicked', { source: 'history' });
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
            Generation History
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            Last {history.length} of 20 saved generations persisted in browser localStorage.
          </p>
        </div>

        {history.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    clearAllHistory();
                    setConfirmClear(false);
                    setExpandedId(null);
                  }}
                >
                  Confirm Clear All
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmClear(false)}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Clear History</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search titles, pitches, or context..."
              aria-label="Search generation history"
              className="pl-9"
            />
          </div>

          <div
            role="group"
            aria-label="Filter history by strategy"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            {(['all', 'micro-niche', 'large-scale', 'x-for-y'] as const).map((filterKey) => {
              const active = strategyFilter === filterKey;
              const label =
                filterKey === 'all' ? 'All' : STRATEGIES[filterKey].shortLabel;
              return (
                <button
                  key={filterKey}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setStrategyFilter(filterKey);
                    setPage(1);
                  }}
                  className={
                    active
                      ? 'rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-xs dark:bg-slate-800 dark:text-sky-300 cursor-pointer whitespace-nowrap'
                      : 'rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap'
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {history.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-4 py-14 text-center">
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                No saved generations yet
              </h2>
              <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
                Each generation automatically saves your selected strategies, prompt, and resulting startup concepts here.
              </p>
            </div>
            <Button type="button" onClick={onGoToGenerator}>
              Generate First Idea
            </Button>
          </CardContent>
        </Card>
      ) : paginated.items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-600 dark:text-slate-400">
            No history entries match your current filter.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {paginated.items.map((session) => {
            const isExpanded = expandedId === session.id;
            const isCopied = copiedId === session.id;
            const strategyNames = session.strategies
              .map((id) => STRATEGIES[id]?.shortLabel ?? id)
              .join(' · ');

            return (
              <Card key={session.id} data-testid={`history-item-${session.id}`}>
                <CardContent className="p-5 sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{formatTimestamp(session.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{strategyNames}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {session.ideas.length}{' '}
                          {session.ideas.length === 1 ? 'idea' : 'ideas'}
                        </span>
                      </div>

                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {session.ideas.length > 0
                          ? session.ideas.map((idea) => idea.title).join(' / ')
                          : 'Generated Session'}
                      </h2>

                      <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                        {session.context
                          ? `Context: ${session.context}`
                          : 'Open domain context'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          void handleCopySession(
                            session.id,
                            session.prompt,
                            session.rawResponse,
                          )
                        }
                        aria-label={`Copy prompt and response for ${
                          session.ideas[0]?.title ?? 'session'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-green-600 dark:text-green-400" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy Prompt</span>
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : session.id)
                        }
                        aria-expanded={isExpanded}
                      >
                        <span>{isExpanded ? 'Collapse' : 'Inspect'}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeHistorySession(session.id)}
                        aria-label={`Delete generation from ${formatTimestamp(
                          session.createdAt,
                        )}`}
                      >
                        <Trash2 className="h-4 w-4 text-slate-500 hover:text-red-500" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-6 space-y-6 border-t border-slate-100 pt-6 dark:border-slate-800">
                      {session.ideas.length > 0 && (
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                          {session.ideas.map((idea, idx) => (
                            <IdeaCard
                              key={idea.id}
                              idea={idea}
                              index={idx}
                              fullPrompt={session.prompt}
                              fullResponse={session.rawResponse}
                            />
                          ))}
                        </div>
                      )}

                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                        <div className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Full Prompt Sent
                        </div>
                        <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {session.prompt}
                        </pre>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}

          {paginated.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
              <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                Page {paginated.currentPage} of {paginated.totalPages} · {paginated.totalItems} sessions
              </span>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={paginated.currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={paginated.currentPage >= paginated.totalPages}
                  onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
