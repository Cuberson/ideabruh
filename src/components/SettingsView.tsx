import { useRef, useState } from 'react';
import {
  Check,
  FolderSearch,
  KeyRound,
  Moon,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useIdeation } from '../context/IdeationContext';
import {
  runEnvironmentScan,
  scanDirectoryPicker,
  scanSelectedFiles,
  type FolderScanOutput,
} from '../lib/envDetector';
import { checkBackendHealth } from '../lib/ollama';
import { DEFAULT_MODEL_SETTINGS } from '../lib/settingsStorage';
import type {
  DetectedApiKey,
  ModelSettings,
  PromptTemplate,
  ProviderMode,
} from '../types/ideation';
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
import { Switch } from './ui/switch';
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
    scanPermissionGranted,
    setScanPermissionGranted,
    sessionOpenRouterKey,
    setSessionOpenRouterKey,
    envScanResult,
    setEnvScanResult,
  } = useIdeation();

  const [draft, setDraft] = useState<ModelSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [healthStatus, setHealthStatus] = useState<{
    checked: boolean;
    ollamaReachable: boolean;
    geminiConfigured: boolean;
    openrouterConfigured: boolean;
    staticHost: boolean;
  } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(false);
  const [scanningEnv, setScanningEnv] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateSnippetDraft, setTemplateSnippetDraft] = useState<string>('');
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveSettings = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleResetDefaults = () => {
    resetSettings();
    setDraft({ ...DEFAULT_MODEL_SETTINGS });
  };

  const handleTestConnection = async () => {
    setCheckingHealth(true);
    try {
      const res = await checkBackendHealth(draft.endpoint);
      setHealthStatus({
        checked: true,
        ollamaReachable: res.ollamaReachable,
        geminiConfigured: res.geminiConfigured,
        openrouterConfigured: res.openrouterConfigured,
        staticHost: res.staticHost,
      });
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleRunEnvironmentScan = async () => {
    if (!scanPermissionGranted) {
      return;
    }
    setScanningEnv(true);
    setScanError(null);
    try {
      const result = await runEnvironmentScan(draft.endpoint);
      setEnvScanResult(result);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to scan local runtimes.');
    } finally {
      setScanningEnv(false);
    }
  };

  const applyFolderScanResults = async (folderData: FolderScanOutput) => {
    if (folderData.openrouterKey) {
      setSessionOpenRouterKey(folderData.openrouterKey);
    }

    const baseResult = envScanResult ?? (await runEnvironmentScan(draft.endpoint));
    const updatedKeys: DetectedApiKey[] = baseResult.apiKeys.map((item) => {
      if (folderData.detectedProviders.includes(item.provider)) {
        return {
          ...item,
          detected: true,
          source: 'local-folder',
        };
      }
      return item;
    });

    setEnvScanResult({
      ...baseResult,
      scannedAt: new Date().toISOString(),
      apiKeys: updatedKeys,
      localModelFiles: Array.from(
        new Set([...baseResult.localModelFiles, ...folderData.localModelFiles]),
      ),
    });
  };

  const handleFolderScan = async () => {
    if (!scanPermissionGranted) {
      return;
    }
    setScanError(null);
    try {
      const pickerResult = await scanDirectoryPicker();
      if (pickerResult) {
        await applyFolderScanResults(pickerResult);
        return;
      }
      folderInputRef.current?.click();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      folderInputRef.current?.click();
    }
  };

  const handleFallbackFileInputChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = event.target.files;
    if (!files || files.length === 0) {
      return;
    }
    const output = await scanSelectedFiles(files);
    await applyFolderScanResults(output);
    event.target.value = '';
  };

  const handleSelectDetectedModel = (modelName: string, providerId: string) => {
    const next: ModelSettings = {
      ...draft,
      model: modelName,
      providerMode: providerId === 'ollama' ? 'ollama-only' : draft.providerMode,
    };
    setDraft(next);
    updateSettings(next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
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
          Configure local Ollama, OpenRouter routing, browser scan permissions, theme, and cached templates.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Model & Provider Configuration</CardTitle>
            <CardDescription>
              Supports local Ollama (llama3.1:8b-instruct-q4_K_M), OpenRouter cloud models, or automatic fallback.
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
                  <Label htmlFor="ollama-model">Local Ollama Model</Label>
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
                        Auto (Ollama, OpenRouter, Cloud)
                      </SelectItem>
                      <SelectItem value="ollama-only">
                        Ollama Only (Strict Localhost)
                      </SelectItem>
                      <SelectItem value="openrouter">
                        OpenRouter (Cloud API)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="openrouter-model">OpenRouter Model</Label>
                  <Input
                    id="openrouter-model"
                    type="text"
                    value={draft.openrouterModel}
                    onChange={(e) => setDraft({ ...draft, openrouterModel: e.target.value })}
                    placeholder="meta-llama/llama-3.1-8b-instruct:free"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="model-temperature">Temperature</Label>
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {draft.temperature.toFixed(2)}
                  </span>
                </div>
                <div className="pt-2">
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
                  {healthStatus.staticHost
                    ? 'Static hosting detected (GitHub Pages mode) — client will connect directly to local Ollama or OpenRouter if granted.'
                    : healthStatus.ollamaReachable
                      ? `Local Ollama connected at ${draft.endpoint}.`
                      : `Local Ollama not detected at ${draft.endpoint}${
                          healthStatus.openrouterConfigured
                            ? ' — OpenRouter key detected on server.'
                            : healthStatus.geminiConfigured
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

      {/* Local Environment & Permissions Section */}
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-sky-500 dark:text-sky-400" aria-hidden="true" />
              <span>Local Environment &amp; Permissions</span>
            </CardTitle>
            <CardDescription>
              Grant explicit browser permission to probe running local LLM programs (Ollama, LM Studio, LocalAI) and optionally inspect a local project folder for model files or .env keys.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Switch
              id="local-scan-permission"
              checked={scanPermissionGranted}
              onCheckedChange={setScanPermissionGranted}
              aria-label="Grant permission to scan local LLM programs and folders"
            />
            <Label
              htmlFor="local-scan-permission"
              className="text-sm font-medium cursor-pointer whitespace-nowrap"
            >
              {scanPermissionGranted ? 'Permission Granted' : 'Permission Off'}
            </Label>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={!scanPermissionGranted || scanningEnv}
              onClick={() => void handleRunEnvironmentScan()}
            >
              <Radar
                className={`h-4 w-4 ${scanningEnv ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{scanningEnv ? 'Scanning...' : 'Scan Programs & Models'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!scanPermissionGranted}
              onClick={() => void handleFolderScan()}
            >
              <FolderSearch className="h-4 w-4" aria-hidden="true" />
              <span>Scan Local Folder (.env / Models)</span>
            </Button>

            <input
              ref={folderInputRef}
              type="file"
              aria-label="Select local folder or .env file"
              className="hidden"
              multiple
              onChange={(e) => void handleFallbackFileInputChange(e)}
            />

            {sessionOpenRouterKey && (
              <span className="text-xs font-medium text-green-700 dark:text-green-400">
                OpenRouter session key active in memory
              </span>
            )}
          </div>

          {!scanPermissionGranted && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No local ports or folders are queried until you enable permission above. Browsers restrict silent OS-wide app enumeration, so scanning uses explicit port checks and user-selected folder access.
            </p>
          )}

          {scanError && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {scanError}
            </p>
          )}

          {envScanResult && (
            <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-5 md:grid-cols-2 dark:border-slate-800">
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Detected Local Programs &amp; Models
                </h4>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {envScanResult.programs.map((prog) => (
                    <div key={prog.id} className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {prog.name}
                        </span>
                        <span
                          className={
                            prog.running
                              ? 'text-xs font-medium text-green-700 dark:text-green-400'
                              : prog.installed
                                ? 'text-xs font-medium text-amber-700 dark:text-amber-400'
                                : 'text-xs text-slate-500 dark:text-slate-400'
                          }
                        >
                          {prog.running
                            ? 'Running'
                            : prog.installed
                              ? 'Installed (Stopped)'
                              : 'Not Detected'}
                        </span>
                      </div>

                      {prog.models.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {prog.models.map((modelName) => (
                            <button
                              key={modelName}
                              type="button"
                              onClick={() => handleSelectDetectedModel(modelName, prog.id)}
                              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-800 hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-400 cursor-pointer"
                            >
                              Use {modelName}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {envScanResult.localModelFiles.length > 0 && (
                  <div className="space-y-1.5 pt-2">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Local Model Files Found ({envScanResult.localModelFiles.length})
                    </div>
                    <ul className="space-y-1 font-mono text-xs text-slate-600 dark:text-slate-400">
                      {envScanResult.localModelFiles.slice(0, 8).map((file) => (
                        <li key={file} className="truncate">
                          {file}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Detected API Keys (Presence Only)
                </h4>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {envScanResult.apiKeys.map((apiKey) => (
                    <div
                      key={apiKey.envName}
                      className="flex items-center justify-between gap-2 p-3.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <KeyRound
                          className="h-3.5 w-3.5 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                        <span className="truncate font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                          {apiKey.envName}
                        </span>
                      </div>

                      <span
                        className={
                          apiKey.detected
                            ? 'text-xs font-medium text-green-700 dark:text-green-400 shrink-0'
                            : 'text-xs text-slate-500 dark:text-slate-400 shrink-0'
                        }
                      >
                        {apiKey.detected
                          ? apiKey.source === 'local-folder'
                            ? 'Detected (Folder)'
                            : 'Configured (Server)'
                          : 'Not Found'}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Secret values are never persisted to browser storage or rendered on screen.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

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
