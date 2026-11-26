import type { PromptTemplate, StrategyDefinition, StrategyId } from '../types/ideation';

export const MAX_CONTEXT_LENGTH = 500;
export const MAX_IDEAS_PER_GENERATION = 3;
export const MAX_FEATURES_PER_IDEA = 3;

export const STRATEGY_ORDER: readonly StrategyId[] = [
  'micro-niche',
  'large-scale',
  'x-for-y',
] as const;

export const STRATEGIES: Record<StrategyId, StrategyDefinition> = {
  'micro-niche': {
    id: 'micro-niche',
    label: 'Micro-Niche Problem',
    shortLabel: 'Micro-Niche',
    descriptor:
      'Uncover a high-urgency workflow bottleneck inside a hyper-specific vertical or overlooked regulatory niche with clear willingness to pay.',
    guidance:
      'Focus on narrow, underserved operators (e.g., independent specialty clinics, customs brokers, marine surveyors) rather than generic horizontal tools.',
    exampleAngle: 'Automated compliance ledger for independent cold-chain pharma couriers',
  },
  'large-scale': {
    id: 'large-scale',
    label: 'Common Large-Scale Problem',
    shortLabel: 'Large-Scale',
    descriptor:
      'Target a widespread, recurring friction experienced by millions of teams or consumers where a 10x simpler workflow unlocks mass adoption.',
    guidance:
      'Focus on universal pain points (scheduling, invoicing, procurement, onboarding, coordination) with an immediately obvious wedge.',
    exampleAngle: 'Zero-setup supplier invoice reconciliation for mid-market finance teams',
  },
  'x-for-y': {
    id: 'x-for-y',
    label: '"X for Y" Adaptation',
    shortLabel: 'X for Y',
    descriptor:
      'Transfer a proven product mechanic or business model ("X") into a structurally distinct industry or audience ("Y") where it does not yet exist.',
    guidance:
      'Explicitly state the proven model X and the target domain Y, explaining why the adaptation fits Y’s unique constraints.',
    exampleAngle: 'Stripe Billing for fractional industrial equipment leasing',
  },
};

export const DEFAULT_PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: 'micro-niche',
    version: 1,
    label: STRATEGIES['micro-niche'].label,
    systemDirective:
      'Identify a hyper-specific operational pain point with high willingness to pay and low incumbent focus.',
    promptSnippet:
      'Strategy: Micro-Niche Problem — Solve an acute, overlooked bottleneck for a tightly defined professional or industry niche.',
    updatedAt: 1700000000000,
  },
  {
    id: 'large-scale',
    version: 1,
    label: STRATEGIES['large-scale'].label,
    systemDirective:
      'Target a pervasive everyday workflow friction affecting a broad market, proposing a sharper 10x simpler product wedge.',
    promptSnippet:
      'Strategy: Common Large-Scale Problem — Eliminate a widespread, recurring inefficiency with a clear, fast-adoption wedge.',
    updatedAt: 1700000000000,
  },
  {
    id: 'x-for-y',
    version: 1,
    label: STRATEGIES['x-for-y'].label,
    systemDirective:
      'Adapt a proven category-defining mechanism ("X") to an underserved domain ("Y") with tailored workflows.',
    promptSnippet:
      'Strategy: "X for Y" Adaptation — Apply a proven product model ("X") to a distinct target market ("Y") that lacks modern tooling.',
    updatedAt: 1700000000000,
  },
];

export function getStrategyDescriptors(selected: readonly StrategyId[]): StrategyDefinition[] {
  const unique = Array.from(new Set(selected));
  const ordered = STRATEGY_ORDER.filter((id) => unique.includes(id));
  return ordered.map((id) => STRATEGIES[id]);
}

export function validateContextInput(context: string): {
  valid: boolean;
  trimmed: string;
  length: number;
  error: string | null;
} {
  const length = context.length;
  if (length > MAX_CONTEXT_LENGTH) {
    return {
      valid: false,
      trimmed: context.trim(),
      length,
      error: `Context must be ${MAX_CONTEXT_LENGTH} characters or fewer (currently ${length}).`,
    };
  }
  return {
    valid: true,
    trimmed: context.trim(),
    length,
    error: null,
  };
}

export interface ComposePromptOptions {
  strategies: readonly StrategyId[];
  context?: string;
  templates?: readonly PromptTemplate[];
}

export function composePrompt(options: ComposePromptOptions): string {
  const activeStrategies = getStrategyDescriptors(options.strategies);
  if (activeStrategies.length === 0) {
    throw new Error('At least one ideation strategy must be active.');
  }

  const contextCheck = validateContextInput(options.context ?? '');
  if (!contextCheck.valid) {
    throw new Error(contextCheck.error ?? 'Context exceeds maximum length.');
  }

  const templateMap = new Map<StrategyId, PromptTemplate>();
  for (const tpl of options.templates ?? DEFAULT_PROMPT_TEMPLATES) {
    templateMap.set(tpl.id, tpl);
  }

  const ideaCount = Math.min(activeStrategies.length, MAX_IDEAS_PER_GENERATION);

  const strategyBlocks = activeStrategies.slice(0, MAX_IDEAS_PER_GENERATION).map((strategy, idx) => {
    const cached = templateMap.get(strategy.id);
    const directive = cached?.promptSnippet ?? `Strategy: ${strategy.label} — ${strategy.descriptor}`;
    return `${idx + 1}. ${directive}\n   Guidance: ${strategy.guidance}`;
  });

  const userContextBlock = contextCheck.trimmed
    ? `Founder Context / Domain Focus:\n"${contextCheck.trimmed}"`
    : 'Founder Context / Domain Focus:\nOpen domain — choose concrete, realistic B2B or prosumer markets with clear monetization.';

  return [
    `You are a pragmatic startup product strategist. Generate exactly ${ideaCount} distinct startup ${
      ideaCount === 1 ? 'idea' : 'ideas'
    } (one per selected strategy below, never more than ${MAX_IDEAS_PER_GENERATION} total).`,
    '',
    'Selected Ideation Strategies:',
    ...strategyBlocks,
    '',
    userContextBlock,
    '',
    'Output Format Requirements (follow this exact markdown structure for each idea):',
    '### Idea <N>: <Concise Product Name>',
    '- **Strategy**: <Exact strategy label used>',
    '- **Pitch**: <Exactly one crisp sentence explaining what it does and the core value>',
    '- **Target User**: <Specific buyer or user persona>',
    '- **Core Features**:',
    '  - <Feature 1 (concrete capability, concise)>',
    '  - <Feature 2 (concrete capability, concise)>',
    '  - <Feature 3 (concrete capability, concise)>',
    '',
    'Constraints:',
    `- Output at most ${ideaCount} idea sections.`,
    '- Keep each Pitch to exactly one clear sentence.',
    `- Include at most ${MAX_FEATURES_PER_IDEA} bullet points under Core Features per idea.`,
    '- Avoid buzzwords, fake metrics, or preamble outside the structured idea sections.',
  ].join('\n');
}
