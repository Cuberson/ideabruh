import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, ChevronDown, ChevronUp, Loader2, Square } from 'lucide-react';
import { useIdeation } from '../context/IdeationContext';
import { trackEvent } from '../lib/analytics';
import { parseIdeasFromMarkdown } from '../lib/ideaParser';
import { streamGenerateIdeas } from '../lib/ollama';
import { cn } from '../lib/utils';
import {
  composePrompt,
  MAX_CONTEXT_LENGTH,
  STRATEGIES,
  validateContextInput,
} from '../prompts/templates';
import type { GeneratedIdea, GenerationSession } from '../types/ideation';
import { IdeaCard } from './IdeaCard';
import { StrategyChips } from './StrategyChips';
import { StreamingMarkdown } from './StreamingMarkdown';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';

const CONTEXT_EXAMPLES: Array<{ label: string; text: string }> = [
  {
    label: 'Cold-chain pharma',
    text: 'Cold-chain pharmaceutical logistics for regional clinics',
  },
  {
    label: 'Dental claims',
    text: 'Independent dental practices managing insurance claims',
  },
  {
    label: 'Industrial tooling',
    text: 'Freelance industrial designers sourcing low-volume tooling',
  },
];

interface GeneratorViewProps {
  onOpenSettings: () => void;
  onOpenHistory: () => void;
}

interface ActiveRunResult {
  prompt: string;
  rawResponse: string;
  ideas: GeneratedIdea[];
  providerUsed: 'ollama' | 'openrouter' | 'gemini-fallback';
  durationMs: number;
}

export function GeneratorView({ onOpenSettings, onOpenHistory }: GeneratorViewProps) {
  const {
    strategyState,
    contextText,
    setContextText,
    settings,
    templates,
    addHistorySession,
    sessionOpenRouterKey,
  } = useIdeation();

  const [streamingText, setStreamingText] = useState<string>('');
  const [activePrompt, setActivePrompt] = useState<string>('');
  const [completedResult, setCompletedResult] = useState<ActiveRunResult | null>(null);
  const [showRawPrompt, setShowRawPrompt] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const contextCheck = validateContextInput(contextText);

  const generateMutation = useMutation({
    mutationFn: async () => {
      const prompt = composePrompt({
        strategies: strategyState.selected,
        context: contextText,
        templates,
      });

      setActivePrompt(prompt);
      setStreamingText('');
      setCompletedResult(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      const streamResult = await streamGenerateIdeas(prompt, settings, {
        signal: controller.signal,
        sessionOpenRouterKey,
        onToken: (_token, accumulated) => {
          setStreamingText(accumulated);
        },
      });

      const parsedIdeas = parseIdeasFromMarkdown(
        streamResult.rawResponse,
        strategyState.selected,
      );

      const activeModelLabel =
        streamResult.providerUsed === 'openrouter'
          ? settings.openrouterModel
          : settings.model;

      const session: GenerationSession = {
        id:
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `session-${Date.now()}`,
        createdAt: new Date().toISOString(),
        strategies: [...strategyState.selected],
        context: contextCheck.trimmed,
        prompt,
        rawResponse: streamResult.rawResponse,
        ideas: parsedIdeas,
        model: activeModelLabel,
        providerUsed: streamResult.providerUsed,
        durationMs: streamResult.durationMs,
      };

      addHistorySession(session);
      trackEvent('idea_generated', {
        strategyCount: strategyState.selected.length,
        ideaCount: parsedIdeas.length,
        provider: streamResult.providerUsed,
      });

      return {
        prompt,
        rawResponse: streamResult.rawResponse,
        ideas: parsedIdeas,
        providerUsed: streamResult.providerUsed,
        durationMs: streamResult.durationMs,
      };
    },
    onSuccess: (data) => {
      setCompletedResult(data);
      abortControllerRef.current = null;
    },
    onError: () => {
      abortControllerRef.current = null;
    },
  });

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!contextCheck.valid || generateMutation.isPending) {
      return;
    }
    generateMutation.mutate();
  };

  const handleStop = () => {
    abortControllerRef.current?.abort();
  };

  const isStreaming = generateMutation.isPending;
  const displayedRawText = isStreaming
    ? streamingText
    : completedResult?.rawResponse ?? streamingText;
  const displayedIdeas = isStreaming
    ? parseIdeasFromMarkdown(streamingText, strategyState.selected)
    : completedResult?.ideas ?? [];

  const headerModelName =
    settings.providerMode === 'openrouter' ? settings.openrouterModel : settings.model;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50 text-balance">
            Startup Idea Generator
          </h1>
          <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Combine up to three structured ideation lenses and optional market context to stream concrete product concepts.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-slate-200 cursor-pointer"
          >
            {headerModelName}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-slate-200 cursor-pointer"
          >
            Detect Environment
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={onOpenHistory}
            className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-slate-200 cursor-pointer"
          >
            View History
          </button>
        </div>
      </div>

      <Card>
        <CardContent className="p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <StrategyChips />

            <div className="border-t border-slate-100 pt-6 dark:border-slate-800/80 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor="founder-context">
                  Optional Market or Domain Context
                </Label>
                <span
                  data-testid="context-char-count"
                  className={cn(
                    'font-mono text-xs tabular-nums',
                    contextCheck.valid
                      ? 'text-slate-500 dark:text-slate-400'
                      : 'font-semibold text-red-600 dark:text-red-400',
                  )}
                >
                  {contextCheck.length} / {MAX_CONTEXT_LENGTH}
                </span>
              </div>

              <Textarea
                id="founder-context"
                value={contextText}
                onChange={(e) => setContextText(e.target.value)}
                placeholder="Describe an industry, workflow bottleneck, buyer persona, or constraint (optional, max 500 characters)..."
                aria-invalid={!contextCheck.valid}
                aria-describedby="context-help"
                rows={3}
              />

              <div id="context-help" className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Quick context:</span>
                  {CONTEXT_EXAMPLES.map((example) => (
                    <button
                      key={example.label}
                      type="button"
                      onClick={() => setContextText(example.text)}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:border-slate-700 cursor-pointer"
                    >
                      {example.label}
                    </button>
                  ))}
                </div>
              </div>

              {!contextCheck.valid && contextCheck.error && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{contextCheck.error}</span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5 dark:border-slate-800/80">
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Generates up to {strategyState.selected.length}{' '}
                {strategyState.selected.length === 1 ? 'idea' : 'ideas'} ({strategyState.selected.map((id) => STRATEGIES[id].shortLabel).join(' · ')})
              </p>

              <div className="flex items-center gap-3">
                {isStreaming && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleStop}
                  >
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Stop</span>
                  </Button>
                )}

                <Button
                  type="submit"
                  size="lg"
                  disabled={!contextCheck.valid || isStreaming}
                >
                  {isStreaming ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <>
                      <span>Generate Ideas</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {generateMutation.isError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Generation Failed</p>
              <p className="text-xs text-red-800 dark:text-red-300">
                {generateMutation.error instanceof Error
                  ? generateMutation.error.message
                  : 'Unable to complete generation.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button type="button" variant="outline" size="sm" onClick={onOpenSettings}>
              Open Settings
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => generateMutation.mutate()}
              disabled={!contextCheck.valid}
            >
              Retry
            </Button>
          </div>
        </div>
      )}

      {(isStreaming || completedResult) && (
        <section aria-labelledby="generated-ideas-heading" className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2
                id="generated-ideas-heading"
                className="text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                {isStreaming ? 'Generating Concepts' : 'Generated Startup Concepts'}
              </h2>
              {completedResult && (
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {completedResult.ideas.length}{' '}
                  {completedResult.ideas.length === 1 ? 'idea' : 'ideas'} ·{' '}
                  {(completedResult.durationMs / 1000).toFixed(1)}s ·{' '}
                  {completedResult.providerUsed === 'ollama'
                    ? `Local Ollama (${settings.model})`
                    : completedResult.providerUsed === 'openrouter'
                      ? `OpenRouter (${settings.openrouterModel})`
                      : 'Cloud Stream Fallback'}
                </p>
              )}
            </div>

            {activePrompt && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowRawPrompt((prev) => !prev)}
                aria-expanded={showRawPrompt}
              >
                <span>{showRawPrompt ? 'Hide Prompt & Stream' : 'Inspect Prompt & Raw Stream'}</span>
                {showRawPrompt ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            )}
          </div>

          {displayedIdeas.length > 0 && (
            <div
              data-testid="idea-cards-grid"
              className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
            >
              {displayedIdeas.map((idea, index) => (
                <IdeaCard
                  key={idea.id}
                  idea={idea}
                  index={index}
                  fullPrompt={activePrompt}
                  fullResponse={displayedRawText}
                />
              ))}
            </div>
          )}

          {(isStreaming || showRawPrompt || (completedResult && displayedIdeas.length === 0)) &&
            displayedRawText && (
              <div className="space-y-4">
                {showRawPrompt && activePrompt && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
                    <div className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Composed Prompt Template
                    </div>
                    <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {activePrompt}
                    </pre>
                  </div>
                )}

                <StreamingMarkdown content={displayedRawText} isStreaming={isStreaming} />
              </div>
            )}

          {isStreaming && !displayedRawText && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {strategyState.selected.map((id) => (
                <div
                  key={id}
                  className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="mt-4 h-6 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="mt-4 h-4 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
                  <div className="mt-2 h-4 w-5/6 rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {!isStreaming && !completedResult && !generateMutation.isError && (
        <section
          aria-label="Workspace overview"
          className="rounded-xl border border-dashed border-slate-200 bg-white/60 p-8 dark:border-slate-800 dark:bg-slate-900/40"
        >
          <div className="mx-auto max-w-2xl text-center space-y-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Ready to synthesize startup concepts
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Select one or more strategies above, optionally constrain the domain or target customer, and click Generate Ideas to stream structured briefs ready to copy or revisit in History.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
