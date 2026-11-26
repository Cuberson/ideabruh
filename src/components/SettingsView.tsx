import { useState } from 'react';
import { Check, Moon, RefreshCw, Sun } from 'lucide-react';
import { useIdeation } from '../context/IdeationContext';
import { checkBackendHealth } from '../lib/ollama';
import type { ModelSettings, PromptTemplate, ProviderMode } from '../types/ideation';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { Slider } from './ui/slider';
import { Textarea } from './ui/textarea';

export function SettingsView() {
  const {
    settings,
    updateSettings,
    resetSettings,
    theme,
    setTheme,
    templates,
    saveTemplate,
    resetTemplates,
  } = useIdeation();

  const [draft, setDraft] = useState<ModelSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [healthStatus, setHealthStatus] = useState<{
    checked: boolean;
    ollamaReachable: boolean;
    geminiConfigured: boolean;
  } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateSnippetDraft, setTemplateSnippetDraft] = useState<string>('');

  const handleSaveSettings = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleResetDefaults = () => {
    resetSettings();
    setDraft({
      endpoint: 'http://localhost:11434',
      model: 'llama3.1:8b-instruct-q4_K_M',
      temperature: 0.7,
      timeoutMs: 120_000,
      providerMode: 'auto',
    });
  };

  const handleTestConnection = async () => {
    setCheckingHealth(true);
    try {
      const res = await checkBackendHealth(draft.endpoint);
      setHealthStatus({
        checked: true,
        ollamaReachable: res.ollamaReachable,
        geminiConfigured: res.geminiConfigured,
      });
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleStartTemplateEdit = (tpl: PromptTemplate) => {
    setEditingTemplateId(tpl.id);
    setTemplateSnippetDraft(tpl.promptSnippet);
  };

  const handleSaveTemplateEdit = async (tpl: PromptTemplate) => {
    await saveTemplate({
      ...tpl,
      promptSnippet: templateSnippetDraft.trim() || tpl.promptSnippet,
    });
    setEditingTemplateId(null);
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
          Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Configure local Ollama model parameters, appearance, and IndexedDB-cached prompt templates.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Ollama & Model Configuration</CardTitle>
            <CardDescription>
              Default local runtime targets llama3.1:8b-instruct-q4_K_M with a 120s timeout and 2x exponential backoff retries.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-5">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="ollama-endpoint">Ollama Base URL</Label>
                  <Input
                    id="ollama-endpoint"
                    type="url"
                    value={draft.endpoint}
                    onChange={(e) => setDraft({ ...draft, endpoint: e.target.value })}
                    placeholder="http://localhost:11434"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="ollama-model">Model Identifier</Label>
                  <Input
                    id="ollama-model"
                    type="text"
                    value={draft.model}
                    onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                    placeholder="llama3.1:8b-instruct-q4_K_M"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="provider-mode">Execution Mode</Label>
                  <Select
                    value={draft.providerMode}
                    onValueChange={(value) =>
                      setDraft({ ...draft, providerMode: value as ProviderMode })
                    }
                  >
                    <SelectTrigger id="provider-mode" aria-label="Execution Mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">
                        Auto (Local Ollama + Cloud Fallback)
                      </SelectItem>
                      <SelectItem value="ollama-only">
                        Ollama Only (Strict Localhost)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="model-temperature">Temperature</Label>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {draft.temperature.toFixed(2)}
                    </span>
                  </div>
                  <div className="pt-2.5">
                    <Slider
                      id="model-temperature"
                      aria-label="Model Temperature"
                      min={0}
                      max={1.2}
                      step={0.05}
                      value={[draft.temperature]}
                      onValueChange={(vals) =>
                        setDraft({ ...draft, temperature: vals[0] ?? 0.7 })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleTestConnection()}
                    disabled={checkingHealth}
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${checkingHealth ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Test Connection</span>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleResetDefaults}
                  >
                    Reset Defaults
                  </Button>
                </div>

                <Button type="submit">
                  {savedNotice ? (
                    <>
                      <Check className="h-4 w-4 text-green-500" aria-hidden="true" />
                      <span>Settings Saved</span>
                    </>
                  ) : (
                    <span>Save Parameters</span>
                  )}
                </Button>
              </div>

              {healthStatus && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  {healthStatus.ollamaReachable
                    ? `Local Ollama connected at ${draft.endpoint}.`
                    : `Local Ollama not detected at ${draft.endpoint}${
                        healthStatus.geminiConfigured
                          ? ' — Auto mode will stream via server-side cloud fallback.'
                          : '.'
                      }`}
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              Switch between light and dark workspace themes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div
              role="group"
              aria-label="Theme selection"
              className="grid grid-cols-2 gap-3"
            >
              <Button
                type="button"
                variant={theme === 'light' ? 'default' : 'outline'}
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
              >
                <Sun className="h-4 w-4" aria-hidden="true" />
                <span>Light</span>
              </Button>
              <Button
                type="button"
                variant={theme === 'dark' ? 'default' : 'outline'}
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
              >
                <Moon className="h-4 w-4" aria-hidden="true" />
                <span>Dark</span>
              </Button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active theme is saved locally and restored automatically on reload.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <CardTitle>Cached Strategy Prompt Templates</CardTitle>
            <CardDescription>
              Stored in IndexedDB for instant offline prompt composition.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void resetTemplates()}
          >
            Reset Cached Templates
          </Button>
        </CardHeader>

        <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
          {templates.map((tpl) => {
            const isEditing = editingTemplateId === tpl.id;
            return (
              <div key={tpl.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <span>{tpl.label}</span>
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                      · v{tpl.version}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleSaveTemplateEdit(tpl)}
                      >
                        Save
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingTemplateId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleStartTemplateEdit(tpl)}
                    >
                      Edit Snippet
                    </Button>
                  )}
                </div>

                {isEditing ? (
                  <Textarea
                    value={templateSnippetDraft}
                    onChange={(e) => setTemplateSnippetDraft(e.target.value)}
                    aria-label={`Edit prompt snippet for ${tpl.label}`}
                    rows={2}
                  />
                ) : (
                  <p className="font-mono text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {tpl.promptSnippet}
                  </p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
