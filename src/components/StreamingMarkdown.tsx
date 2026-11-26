import React from 'react';
import { cn } from '../lib/utils';

interface StreamingMarkdownProps {
  content: string;
  isStreaming: boolean;
  className?: string;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-sky-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function StreamingMarkdown({
  content,
  isStreaming,
  className,
}: StreamingMarkdownProps) {
  const lines = content.split('\n');

  return (
    <div
      aria-live={isStreaming ? 'polite' : 'off'}
      className={cn(
        'rounded-xl border border-slate-200 bg-white p-5 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {isStreaming ? 'Streaming Response' : 'Raw Markdown Output'}
        </span>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {content.length} chars
        </span>
      </div>

      <div className="space-y-2">
        {lines.map((rawLine, index) => {
          const line = rawLine.trimEnd();
          if (!line.trim()) {
            return <div key={index} className="h-1.5" />;
          }

          if (line.startsWith('### ')) {
            return (
              <h3
                key={index}
                className="pt-2 text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {renderInlineFormatting(line.slice(4))}
              </h3>
            );
          }

          if (line.startsWith('## ')) {
            return (
              <h2
                key={index}
                className="pt-2 text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                {renderInlineFormatting(line.slice(3))}
              </h2>
            );
          }

          const bulletMatch = line.match(/^\s*[-*]\s+(.+)$/);
          if (bulletMatch) {
            return (
              <div key={index} className="flex items-start gap-2.5 pl-2">
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400 dark:bg-sky-400"
                />
                <span>{renderInlineFormatting(bulletMatch[1])}</span>
              </div>
            );
          }

          return <p key={index}>{renderInlineFormatting(line)}</p>;
        })}

        {isStreaming && (
          <span
            aria-hidden="true"
            className="inline-block h-4 w-2 animate-pulse bg-sky-400 align-middle"
          />
        )}
      </div>
    </div>
  );
}
