import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIdeasFromMarkdown, parseOllamaNdjsonLine } from './ideaParser';

test('parseOllamaNdjsonLine parses valid streaming NDJSON chunks and ignores blanks', () => {
  assert.equal(parseOllamaNdjsonLine('   '), null);
  assert.equal(parseOllamaNdjsonLine('not-json'), null);

  const chunk = parseOllamaNdjsonLine(
    JSON.stringify({ model: 'llama3.1:8b-instruct-q4_K_M', response: '### Idea', done: false }),
  );
  assert.deepEqual(chunk, {
    model: 'llama3.1:8b-instruct-q4_K_M',
    response: '### Idea',
    done: false,
    error: undefined,
  });
});

test('parseIdeasFromMarkdown extracts up to 3 ideas with max 3 feature bullets each', () => {
  const sampleMarkdown = `
### Idea 1: ColdTrace Ledger
- **Strategy**: Micro-Niche Problem
- **Pitch**: Automated temperature excursion compliance logbook for independent pharma couriers. Second sentence ignored.
- **Target User**: Regional cold-chain courier owners
- **Core Features**:
  - Bluetooth logger ingestion
  - One-click FDA audit packet export
  - Automated lane deviation alerts
  - Extra fourth feature should be capped

### Idea 2: BillSnap Sync
- **Strategy**: Common Large-Scale Problem
- **Pitch**: Zero-setup supplier invoice matching for finance teams.
- **Target User**: Mid-market controllers
- **Core Features**:
  - PDF line-item extraction
  - ERP two-way reconciliation

### Idea 3: LeaseFlow
- **Strategy**: "X for Y" Adaptation
- **Pitch**: Stripe Billing for fractional industrial equipment leasing.
- **Target User**: Heavy machinery rental operators
- **Core Features**:
  - Usage-metered invoicing
  - Automated maintenance escrow

### Idea 4: Overflow Concept
- **Strategy**: Micro-Niche Problem
- **Pitch**: Should not appear because max 3 ideas are returned.
`;

  const ideas = parseIdeasFromMarkdown(sampleMarkdown, ['micro-niche', 'large-scale', 'x-for-y']);
  assert.equal(ideas.length, 3);

  assert.equal(ideas[0]?.title, 'ColdTrace Ledger');
  assert.equal(
    ideas[0]?.pitch,
    'Automated temperature excursion compliance logbook for independent pharma couriers.',
  );
  assert.equal(ideas[0]?.targetUser, 'Regional cold-chain courier owners');
  assert.equal(ideas[0]?.features.length, 3);

  assert.equal(ideas[1]?.strategyId, 'large-scale');
  assert.equal(ideas[2]?.strategyId, 'x-for-y');
});

test('parseIdeasFromMarkdown handles **Pitch:** and asterisk bullet variants', () => {
  const variantMarkdown = `
### Idea 1: FlowState AI

**Strategy:** Common Large-Scale Problem
**Pitch:** An automated workspace tool that silences distractions during deep work.
**Target User:** Remote software engineers
**Core Features:**
*   **Behavioral Triggering:** Detects flow markers automatically.
*   **Unified Silencing:** Pauses Slack and Teams notifications.
`;

  const ideas = parseIdeasFromMarkdown(variantMarkdown, ['large-scale']);
  assert.equal(ideas.length, 1);
  assert.equal(ideas[0]?.title, 'FlowState AI');
  assert.equal(
    ideas[0]?.pitch,
    'An automated workspace tool that silences distractions during deep work.',
  );
  assert.equal(ideas[0]?.targetUser, 'Remote software engineers');
  assert.equal(ideas[0]?.features.length, 2);
});
