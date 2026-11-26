import { useState } from 'react';
import { Check, Copy, Users } from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import type { GeneratedIdea } from '../types/ideation';
import { Button } from './ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from './ui/card';

interface IdeaCardProps {
  idea: GeneratedIdea;
  index: number;
  fullPrompt: string;
  fullResponse: string;
}

export function IdeaCard({ idea, index, fullPrompt, fullResponse }: IdeaCardProps) {
  const [copied, setCopied] = useState<boolean>(false);
  const [copyError, setCopyError] = useState<boolean>(false);

  const handleCopyPrompt = async () => {
    const clipboardText = [
      '=== PROMPT ===',
      fullPrompt,
      '',
      '=== RESPONSE ===',
      fullResponse,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(clipboardText);
      setCopied(true);
      setCopyError(false);
      trackEvent('copy_clicked', {
        strategy: idea.strategyId,
        ideaTitle: idea.title,
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
      setTimeout(() => setCopyError(false), 2500);
    }
  };

  return (
    <Card
      data-testid={`idea-card-${index + 1}`}
      className="flex h-full flex-col justify-between transition-colors duration-150 hover:border-slate-300 dark:hover:border-slate-700"
    >
      <div>
        <CardHeader className="pb-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            <span>Idea 0{index + 1}</span>
            <span aria-hidden="true">·</span>
            <span>{idea.strategyLabel}</span>
          </div>
          <CardTitle className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-50">
            {idea.title}
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-5">
          <div>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {idea.pitch}
            </p>
          </div>

          <div className="border-t border-slate-100 pt-4 dark:border-slate-800/80">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Target User</span>
            </div>
            <p className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
              {idea.targetUser}
            </p>
          </div>

          <div className="border-t border-slate-100 pt-4 dark:border-slate-800/80">
            <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Core Feature Set
            </h4>
            {idea.features.length > 0 ? (
              <ul className="mt-2.5 space-y-2">
                {idea.features.slice(0, 3).map((feature, featureIndex) => (
                  <li
                    key={featureIndex}
                    className="flex items-start gap-2.5 text-sm leading-snug text-slate-700 dark:text-slate-300"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500 dark:bg-sky-400"
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                No core feature bullets returned.
              </p>
            )}
          </div>
        </CardContent>
      </div>

      <CardFooter>
        <Button
          type="button"
          variant={copied ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => void handleCopyPrompt()}
          aria-label={`Copy prompt and response for ${idea.title}`}
          className="w-full justify-center"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-green-600 dark:text-green-400" aria-hidden="true" />
              <span className="text-green-700 dark:text-green-400">Copied Prompt</span>
            </>
          ) : copyError ? (
            <span className="text-red-600 dark:text-red-400">Clipboard unavailable</span>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copy Prompt</span>
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}
