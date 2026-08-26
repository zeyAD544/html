import React, { useState } from 'react';
import { Check, AlertCircle, Eye, EyeOff, Loader2, PlayCircle, Plus, X } from 'lucide-react';
import { AIProviderConfig, AIProviderId } from '../../types/ai';
import { AiService } from '../../services/ai/aiService';

interface ProviderCardProps {
  provider: AIProviderConfig;
  onUpdate: (updated: AIProviderConfig) => void;
}

export const ProviderCard: React.FC<ProviderCardProps> = ({ provider, onUpdate }) => {
  const [showKey, setShowKey]         = useState(false);
  const [testing, setTesting]         = useState(false);
  const [testResult, setTestResult]   = useState<{ success: boolean; message: string } | null>(null);
  const [addModel, setAddModel]       = useState('');
  const [showAdd, setShowAdd]         = useState(false);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await AiService.testConnection(provider.id, provider);
      setTestResult(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Connection failed';
      setTestResult({ success: false, message: msg });
    } finally {
      setTesting(false);
    }
  };

  const handleAddModel = () => {
    const model = addModel.trim();
    if (!model) return;
    if (!provider.customModels.includes(model)) {
      onUpdate({ ...provider, customModels: [...provider.customModels, model], selectedModel: model });
    }
    setAddModel('');
    setShowAdd(false);
  };

  const handleRemoveModel = (model: string) => {
    const next = provider.customModels.filter(m => m !== model);
    onUpdate({
      ...provider,
      customModels: next,
      selectedModel: provider.selectedModel === model ? (next[0] ?? '') : provider.selectedModel,
    });
  };

  const hasKey = provider.id !== 'ollama';

  return (
    <div className="obs-card obs-card--interactive flex flex-col gap-3 p-4">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-spectrum shrink-0" />
          <h4
            className="text-[14px] font-semibold text-ink"
            style={{ fontFamily: '"IBM Plex Sans", sans-serif' }}
          >
            {provider.name}
          </h4>
        </div>
        <button
          onClick={handleTest}
          disabled={testing}
          className="interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-mono text-[11px] border border-line text-moon hover:text-ink hover:border-edge hover:bg-raised transition-colors disabled:opacity-40"
        >
          {testing
            ? <Loader2 className="w-3.5 h-3.5 animate-spin text-spectrum" />
            : <PlayCircle className="w-3.5 h-3.5 text-aurora" />}
          {testing ? 'Testing…' : 'Test'}
        </button>
      </div>

      {/* Test result */}
      {testResult && (
        <div className={[
          'flex items-start gap-2 px-3 py-2.5 rounded-lg border text-[12px]',
          testResult.success
            ? 'border-aurora/30 bg-aurora/8 text-aurora'
            : 'border-ember/30 bg-ember/8 text-ember',
        ].join(' ')}>
          {testResult.success
            ? <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            : <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
          <span className="leading-snug">{testResult.message}</span>
        </div>
      )}

      {/* API key */}
      {hasKey && (
        <div className="flex flex-col gap-1">
          <label className="font-mono text-[10px] text-faint">API Key</label>
          <div className="relative flex items-center">
            <input
              type={showKey ? 'text' : 'password'}
              value={provider.apiKey}
              onChange={e => onUpdate({ ...provider, apiKey: e.target.value })}
              placeholder={`${provider.name} API key — stored in browser`}
              className="obs-input w-full px-3 py-2 pr-9"
            />
            <button
              type="button"
              onClick={() => setShowKey(v => !v)}
              className="interactive absolute right-2.5 text-faint hover:text-moon transition-colors"
              aria-label={showKey ? 'Hide key' : 'Show key'}
            >
              {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Base URL */}
      <div className="flex flex-col gap-1">
        <label className="font-mono text-[10px] text-faint">API endpoint base URL</label>
        <input
          type="text"
          value={provider.baseUrl}
          onChange={e => onUpdate({ ...provider, baseUrl: e.target.value })}
          placeholder={provider.defaultBaseUrl}
          className="obs-input w-full px-3 py-2"
        />
      </div>

      {/* Model selector */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label className="font-mono text-[10px] text-faint">Default model</label>
          <button
            onClick={() => setShowAdd(v => !v)}
            className="interactive font-mono text-[10px] text-spectrum hover:text-nova flex items-center gap-0.5 transition-colors"
          >
            <Plus className="w-3 h-3" />
            Add custom
          </button>
        </div>

        <select
          value={provider.selectedModel}
          onChange={e => onUpdate({ ...provider, selectedModel: e.target.value })}
          className="obs-input w-full px-3 py-2 cursor-pointer"
        >
          {provider.customModels.map(m => (
            <option key={m} value={m} style={{ background: 'var(--color-panel)', color: 'var(--color-ink)' }}>
              {m}
            </option>
          ))}
        </select>

        {/* Add model row */}
        {showAdd && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={addModel}
              onChange={e => setAddModel(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleAddModel(); }}
              placeholder="e.g. gpt-4.5-preview"
              className="obs-input flex-1 px-2.5 py-2"
              autoFocus
            />
            <button
              onClick={handleAddModel}
              className="btn btn-primary px-3 py-2"
              style={{ background: 'var(--color-spectrum)' }}
            >
              Add
            </button>
          </div>
        )}

        {/* Custom model chips */}
        {provider.customModels.length > 1 && (
          <div className="flex flex-wrap gap-1.5 mt-0.5">
            {provider.customModels.map(m => (
              <span
                key={m}
                className={[
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] border',
                  m === provider.selectedModel
                    ? 'text-spectrum border-spectrum/30 bg-spectrum/10'
                    : 'text-faint border-line bg-raised/40',
                ].join(' ')}
              >
                {m}
                <button
                  onClick={() => handleRemoveModel(m)}
                  className="interactive opacity-50 hover:opacity-100 transition-opacity"
                  aria-label={`Remove ${m}`}
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
