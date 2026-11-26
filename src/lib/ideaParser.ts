import { MAX_FEATURES_PER_IDEA, MAX_IDEAS_PER_GENERATION, STRATEGIES } from '../prompts/templates';
import type { GeneratedIdea, OllamaNdjsonChunk, StrategyId } from '../types/ideation';

export function parseOllamaNdjsonLine(line: string): OllamaNdjsonChunk | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const response = typeof record.response === 'string' ? record.response : '';
    const done = typeof record.done === 'boolean' ? record.done : false;
    const model = typeof record.model === 'string' ? record.model : undefined;
    const error = typeof record.error === 'string' ? record.error : undefined;

    return {
      model,
      response,
      done,
      error,
    };
  } catch {
    return null;
  }
}

function resolveStrategyId(labelText: string, fallbackStrategy?: StrategyId): {
  id: StrategyId | 'combined';
  label: string;
} {
  const normalized = labelText.toLowerCase();
  if (normalized.includes('micro') || normalized.includes('niche')) {
    return { id: 'micro-niche', label: STRATEGIES['micro-niche'].label };
  }
  if (normalized.includes('large') || normalized.includes('common')) {
    return { id: 'large-scale', label: STRATEGIES['large-scale'].label };
  }
  if (normalized.includes('x for y') || normalized.includes('adaptation')) {
    return { id: 'x-for-y', label: STRATEGIES['x-for-y'].label };
  }
  if (fallbackStrategy) {
    return { id: fallbackStrategy, label: STRATEGIES[fallbackStrategy].label };
  }
  return { id: 'combined', label: labelText.trim() || 'Combined Strategy' };
}

function cleanMarkdownInline(value: string): string {
  return value
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function extractOneSentence(text: string): string {
  const cleaned = cleanMarkdownInline(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return '';
  }
  const match = cleaned.match(/^(.+?[.!?])(?:\s+|$)/);
  return match ? match[1].trim() : cleaned;
}

export function parseIdeasFromMarkdown(
  markdown: string,
  activeStrategies: readonly StrategyId[] = [],
): GeneratedIdea[] {
  const trimmed = markdown.trim();
  if (!trimmed) {
    return [];
  }

  const headingRegex = /^#{2,3}\s+(?:Idea\s*\d*\s*[:.-]?\s*)?(.+)$/gm;
  const matches: Array<{ index: number; heading: string }> = [];
  let match: RegExpExecArray | null = headingRegex.exec(trimmed);

  while (match !== null) {
    matches.push({
      index: match.index,
      heading: cleanMarkdownInline(match[1]),
    });
    match = headingRegex.exec(trimmed);
  }

  if (matches.length === 0) {
    return [];
  }

  const sections = matches
    .slice(0, MAX_IDEAS_PER_GENERATION)
    .map((current, idx) => {
      const next = matches[idx + 1];
      const block = trimmed.slice(current.index, next ? next.index : trimmed.length).trim();
      return {
        heading: current.heading,
        block,
        idx,
      };
    });

  return sections.map((section) => {
    const lines = section.block.split('\n').slice(1);
    let strategyRaw = '';
    let pitch = '';
    let targetUser = '';
    const features: string[] = [];
    let inFeatures = false;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        continue;
      }

      const strategyMatch = line.match(/^[-*]?\s*\*?\*?Strategy\*?\*?\s*:\s*\*?\*?\s*(.+)$/i);
      if (strategyMatch) {
        inFeatures = false;
        strategyRaw = cleanMarkdownInline(strategyMatch[1]);
        continue;
      }

      const pitchMatch = line.match(
        /^[-*]?\s*\*?\*?(?:One-Sentence\s*)?Pitch\*?\*?\s*:\s*\*?\*?\s*(.+)$/i,
      );
      if (pitchMatch) {
        inFeatures = false;
        pitch = extractOneSentence(pitchMatch[1]);
        continue;
      }

      const targetMatch = line.match(/^[-*]?\s*\*?\*?Target\s*Users?\*?\*?\s*:\s*\*?\*?\s*(.+)$/i);
      if (targetMatch) {
        inFeatures = false;
        targetUser = cleanMarkdownInline(targetMatch[1]);
        continue;
      }

      const featureHeaderMatch = line.match(
        /^[-*]?\s*\*?\*?Core\s*Features?(?:\s*Set)?\*?\*?\s*:\s*\*?\*?\s*(.*)$/i,
      );
      if (featureHeaderMatch) {
        inFeatures = true;
        const inlineRest = cleanMarkdownInline(featureHeaderMatch[1]);
        if (inlineRest && features.length < MAX_FEATURES_PER_IDEA) {
          features.push(inlineRest);
        }
        continue;
      }

      if (inFeatures) {
        const bulletMatch = line.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
        if (bulletMatch && features.length < MAX_FEATURES_PER_IDEA) {
          features.push(cleanMarkdownInline(bulletMatch[1]));
          continue;
        }
      }
    }

    const fallbackStrategy = activeStrategies[section.idx] ?? activeStrategies[0];
    const resolvedStrategy = resolveStrategyId(strategyRaw, fallbackStrategy);

    return {
      id: `idea-${section.idx + 1}`,
      strategyId: resolvedStrategy.id,
      strategyLabel: resolvedStrategy.label,
      title: section.heading.replace(/^Idea\s*\d+\s*[:.-]\s*/i, '').trim() || `Concept ${section.idx + 1}`,
      pitch: pitch || 'Streamlined solution addressing a high-leverage operational bottleneck.',
      targetUser: targetUser || 'Early-adopter domain operators',
      features: features.slice(0, MAX_FEATURES_PER_IDEA),
      rawMarkdown: section.block,
    };
  });
}
