import test from 'node:test';
import assert from 'node:assert/strict';
import { isModelArtifactFilename, parseDotEnvKeys } from './envDetector';

test('parseDotEnvKeys detects configured provider keys and ignores placeholders/comments', () => {
  const sampleEnv = `
# Commented out key should be ignored
# OPENAI_API_KEY=sk-ignored
GEMINI_API_KEY="MY_GEMINI_API_KEY"
OPENROUTER_API_KEY='sk-or-v1-test-token-123'
export ANTHROPIC_API_KEY=sk-ant-real-key
`;

  const parsed = parseDotEnvKeys(sampleEnv);
  assert.deepEqual(parsed.detectedProviders, ['openrouter', 'anthropic']);
  assert.equal(parsed.openrouterKey, 'sk-or-v1-test-token-123');
});

test('isModelArtifactFilename identifies local model files cleanly', () => {
  assert.equal(isModelArtifactFilename('llama-3.1-8b.Q4_K_M.gguf'), true);
  assert.equal(isModelArtifactFilename('Modelfile'), true);
  assert.equal(isModelArtifactFilename('weights.safetensors'), true);
  assert.equal(isModelArtifactFilename('package.json'), false);
});
