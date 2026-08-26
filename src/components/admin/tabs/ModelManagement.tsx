import React, { useState, useEffect } from 'react';
import { Cpu, Plus, Check, X, Shield, Eye, EyeOff, Key, Sparkles, Trash2, Power, PowerOff, Gift, Loader2, Globe, Pencil } from 'lucide-react';
import { ManagedModel, ManagedProvider } from '../../../types/admin';
import { AIProviderId } from '../../../types/ai';
import type { UserRole } from '../../../types/auth';
import { AuthClient } from '../../../services/auth/authClient';

export const ModelManagement: React.FC = () => {
  const [models, setModels] = useState<ManagedModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editModel, setEditModel] = useState<ManagedModel | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [providers, setProviders] = useState<ManagedProvider[]>([]);
  const [selectedProviderValue, setSelectedProviderValue] = useState<string>('gemini');

  // Flatten discovered models from all providers for quick-pick
  const discoveredOptions = providers
    .filter(p => p.enabled && p.discoveredModels?.length)
    .flatMap(p => p.discoveredModels.map(m => ({
      modelId: m,
      providerName: p.name,
      providerProtocol: p.protocol,
      apiKey: p.apiKey,
      apiTokens: p.apiTokens || (p.apiKey ? [p.apiKey] : []),
      providerId: p.id,
      baseUrl: p.baseUrl,
    })));

  const fetchProviders = async () => {
    try {
      const res = await AuthClient.request<{ success: boolean; providers: ManagedProvider[] }>('/api/admin/providers');
      setProviders(res.providers || []);
    } catch { /* providers tab may not be used yet */ }
  };

  useEffect(() => { fetchProviders(); }, []);

  // New model form
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newProvider, setNewProvider] = useState<AIProviderId>('gemini');
  const [newDescription, setNewDescription] = useState('');
  const [newContextWindow, setNewContextWindow] = useState(128000);
  const [newApiKey, setNewApiKey] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const [newRank, setNewRank] = useState('user');
  const [newProviderRef, setNewProviderRef] = useState<string>('');

  // Edit-model form (full edit incl. ID rename)
  const [editFull, setEditFull] = useState<ManagedModel | null>(null);
  const [editId, setEditId] = useState('');
  const [editName, setEditName] = useState('');
  const [editProvider, setEditProvider] = useState<AIProviderId>('gemini');
  const [editDescription, setEditDescription] = useState('');
  const [editContextWindow, setEditContextWindow] = useState(128000);
  const [editApiKey, setEditApiKey] = useState('');
  const [editBaseUrl, setEditBaseUrl] = useState('');
  const [editRank, setEditRank] = useState('user');

  const rolesForRank = (rank: string): UserRole[] =>
    rank === 'pro'
      ? ['super_admin', 'admin', 'moderator', 'analyst', 'pro']
      : rank === 'staff'
        ? ['super_admin', 'admin', 'moderator', 'analyst']
        : ['super_admin', 'admin', 'moderator', 'analyst', 'pro', 'user'];

  const rankOfRoles = (roles?: UserRole[]): string => {
    if (!roles || roles.length === 0) return 'user';
    if (roles.includes('user')) return 'user';
    if (roles.includes('pro')) return 'pro';
    return 'staff';
  };

  const openEditFull = (m: ManagedModel) => {
    setEditFull(m);
    setEditId(m.id);
    setEditName(m.name);
    setEditProvider(m.provider as AIProviderId);
    setEditDescription(m.description || '');
    setEditContextWindow(m.contextWindow);
    setEditApiKey('');
    setEditBaseUrl((m as any).baseUrl || '');
    setEditRank(rankOfRoles(m.allowedRoles as UserRole[] | undefined));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFull) return;
    try {
      await AuthClient.request('/api/admin/models', {
        method: 'POST',
        body: JSON.stringify({
          id: editId.trim(),
          renameFrom: editId.trim() !== editFull.id ? editFull.id : undefined,
          name: editName.trim(),
          provider: editProvider,
          providerRef: (editFull as any).providerRef || undefined,
          description: editDescription.trim(),
          contextWindow: Number(editContextWindow),
          apiKey: editApiKey.trim() || undefined,
          baseUrl: editBaseUrl.trim() || undefined,
          allowedRoles: rolesForRank(editRank),
          enabled: editFull.enabled,
          isPublic: editFull.isPublic,
        }),
      });
      setEditFull(null);
      fetchModels();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const fetchModels = async () => {
    setLoading(true);
    try {
      const res = await AuthClient.request<{ success: boolean; models: ManagedModel[] }>('/api/admin/models');
      setModels(res.models);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModels();
  }, []);

  const handleToggleEnable = async (model: ManagedModel) => {
    try {
      await AuthClient.request('/api/admin/models', {
        method: 'POST',
        body: JSON.stringify({ ...model, enabled: !model.enabled }),
      });
      fetchModels();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await AuthClient.request('/api/admin/models', {
        method: 'POST',
        body: JSON.stringify({
          id: newId.trim(),
          name: newName.trim(),
          provider: newProvider,
          providerRef: newProviderRef || undefined,
          description: newDescription.trim(),
          contextWindow: Number(newContextWindow),
          apiKey: newApiKey.trim() || undefined,
          baseUrl: newBaseUrl.trim() || undefined,
          allowedRoles: rolesForRank(newRank),
          enabled: true,
          isPublic: true,
        }),
      });
      setIsAddOpen(false);
      setNewId('');
      setNewName('');
      setNewDescription('');
      setNewApiKey('');
      setNewBaseUrl('');
      setNewProviderRef('');
      setSelectedProviderValue('gemini');
      fetchModels();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleUpdateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModel) return;
    try {
      await AuthClient.request('/api/admin/models', {
        method: 'POST',
        body: JSON.stringify({
          ...editModel,
          apiKey: apiKeyInput.trim() || undefined,
        }),
      });
      setEditModel(null);
      setApiKeyInput('');
      fetchModels();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(`Delete model ${id}?`)) return;
    try {
      await AuthClient.request(`/api/admin/models?id=${id}`, { method: 'DELETE' });
      fetchModels();
    } catch (err: any) {
      alert(err.message);
    }
  };

  // ── Free model ────────────────────────────────────────────────────────
  const [freeModel, setFreeModel] = useState<{
    modelId: string;
    hasKey: boolean;
    maskedApiKey?: string;
    name?: string;
  } | null>(null);
  const [freeModelId, setFreeModelId] = useState('');
  const [freeKeyInput, setFreeKeyInput] = useState('');
  const [savingFree, setSavingFree] = useState(false);
  const [freeSaved, setFreeSaved] = useState(false);

  const fetchFreeModel = async () => {
    try {
      const res = await AuthClient.request<{ success: boolean; freeModel: any }>('/api/admin/free-model');
      setFreeModel(res.freeModel);
      setFreeModelId(res.freeModel?.modelId || '');
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveFreeModel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFree(true);
    setFreeSaved(false);
    try {
      await AuthClient.request('/api/admin/free-model', {
        method: 'POST',
        body: JSON.stringify({
          modelId: freeModelId,
          apiKey: freeKeyInput.trim() || undefined,
        }),
      });
      setFreeKeyInput('');
      setFreeSaved(true);
      setTimeout(() => setFreeSaved(false), 2500);
      fetchFreeModel();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSavingFree(false);
    }
  };

  useEffect(() => { fetchFreeModel(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold text-white text-sm">Configured AI Engines & Model Vault</h3>
          <p className="text-xs text-moon">Manage provider credentials securely. Client browsers never receive server keys.</p>
        </div>
        <button
          onClick={() => setIsAddOpen(true)}
          className="btn btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Register Model</span>
        </button>
      </div>

      {/* Free Model — platform-provided, capped daily usage for everyone */}
      <form
        onSubmit={handleSaveFreeModel}
        className="obs-card p-4 border border-emerald-500/20 bg-emerald-500/[0.03] space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Gift className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-semibold text-white text-xs">Free Model for Everyone</h4>
              <p className="text-[10px] text-moon">
                Users without their own API key can use this model — usage counts against each user's daily quota (Quota &amp; Limits / User Management).
              </p>
            </div>
          </div>
          {freeModel?.hasKey && (
            <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
              KEY SET {freeModel.maskedApiKey ? `· ${freeModel.maskedApiKey}` : ''}
            </span>
          )}
        </div>

        <div>
          <label className="block text-[10px] font-mono text-faint uppercase tracking-wider mb-1">Model</label>
          <select
            value={freeModelId}
            onChange={e => setFreeModelId(e.target.value)}
            className="obs-input w-full p-2 text-xs"
          >
            <option value="">— Select a model —</option>
            {models.filter(m => m.enabled).map(m => (
              <option key={m.id} value={m.id}>{m.name} ({m.provider})</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label className="block text-[10px] font-mono text-faint uppercase tracking-wider mb-1">
              Platform API key {freeModel?.hasKey ? '(leave blank to keep current)' : ''}
            </label>
            <input
              type="password"
              placeholder={freeModel?.hasKey ? '••••••••••••' : 'Paste the API key users will share...'}
              value={freeKeyInput}
              onChange={e => setFreeKeyInput(e.target.value)}
              className="obs-input w-full p-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={savingFree || !freeModelId}
            className="btn btn-primary px-4 py-2 text-xs flex items-center gap-1.5 disabled:opacity-40"
          >
            {savingFree ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : freeSaved ? <Check className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{savingFree ? 'Saving...' : freeSaved ? 'Saved!' : 'Save Free Model'}</span>
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {models.map(m => (
          <div
            key={m.id}
            className={`obs-card p-4 flex flex-col justify-between border transition-all ${
              m.enabled ? 'border-white/10' : 'border-white/5 opacity-60'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                    <Cpu className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-white text-xs truncate max-w-[150px]">{m.name}</h4>
                    <span className={`font-mono text-[9px] uppercase tracking-wider ${
                      rankOfRoles(m.allowedRoles as UserRole[] | undefined) === 'pro'
                        ? 'text-amber-400'
                        : rankOfRoles(m.allowedRoles as UserRole[] | undefined) === 'staff'
                          ? 'text-cyan-400'
                          : 'text-faint'
                    }`}>
                      {rankOfRoles(m.allowedRoles as UserRole[] | undefined) === 'pro' ? 'Pro rank' : rankOfRoles(m.allowedRoles as UserRole[] | undefined) === 'staff' ? 'Staff rank' : 'Member rank'}
                    </span>
                    {m.providerRef && (() => {
                      const prov = providers.find(p => p.id === m.providerRef);
                      return prov ? (
                        <span className="font-mono text-[8px] text-violet-400 flex items-center gap-1 mt-0.5" title="Inherits API config from this provider">
                          <Globe className="w-2 h-2" /> {prov.name}
                        </span>
                      ) : null;
                    })()}
                  </div>
                </div>
                <button
                  onClick={() => handleToggleEnable(m)}
                  className={`p-1.5 rounded-lg border transition-colors ${
                    m.enabled
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                      : 'border-white/10 bg-white/5 text-faint'
                  }`}
                  title={m.enabled ? 'Enabled for users' : 'Disabled'}
                >
                  {m.enabled ? <Power className="w-3.5 h-3.5" /> : <PowerOff className="w-3.5 h-3.5" />}
                </button>
              </div>

              <p className="text-xs text-moon mt-3 line-clamp-2 leading-relaxed">
                {m.description || 'No description provided.'}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-faint">Backend Key:</span>
                <span className="text-moon">{m.maskedApiKey || '••••••••'}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-faint">Context Window:</span>
                <span className="text-moon">{(m.contextWindow / 1000).toFixed(0)}k tokens</span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  onClick={() => openEditFull(m)}
                  className="btn btn-ghost px-2.5 py-1 text-[10px] flex items-center gap-1"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
                <button
                  onClick={() => { setEditModel(m); setApiKeyInput(''); }}
                  className="btn btn-ghost px-2.5 py-1 text-[10px] flex items-center gap-1"
                >
                  <Key className="w-3 h-3" />
                  <span>Key</span>
                </button>
                <button
                  onClick={() => handleDelete(m.id)}
                  className="p-1 rounded text-faint hover:text-rose-400"
                  title="Remove Model"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Model Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md titanium-card p-6 border border-white/15">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base">Register Custom Model Engine</h3>
              <button onClick={() => setIsAddOpen(false)} className="text-faint hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNew} className="space-y-3 text-xs">
              {discoveredOptions.length > 0 && (
                <div className="p-3 rounded-lg bg-cyan-500/5 border border-cyan-500/15">
                  <label className="block text-[10px] font-mono text-cyan-300 uppercase tracking-wider mb-1.5">
                    <Globe className="inline w-3 h-3 mr-1" />
                    Quick Pick from Providers
                  </label>
                  <select
                    onChange={e => {
                      const idx = Number(e.target.value);
                      if (isNaN(idx)) return;
                      const opt = discoveredOptions[idx];
                      setNewId(opt.modelId);
                      setNewName(opt.modelId.split('/').pop()?.replace(/-/g, ' ') || opt.modelId);
                      setNewProvider(opt.providerProtocol as AIProviderId);
                      // Check if this provider exists as a custom provider to highlight it
                      const match = providers.find(p => p.id === opt.providerId);
                      if (match) {
                        setSelectedProviderValue(`provider:${match.id}`);
                        setNewProviderRef(match.id);
                        // Auto-select the first token from the provider
                        const tokens = match.apiTokens || (match.apiKey ? [match.apiKey] : []);
                        if (tokens.length > 0) setNewApiKey(tokens[0]);
                      } else {
                        setSelectedProviderValue(opt.providerProtocol);
                        setNewProviderRef('');
                        if (opt.apiKey) setNewApiKey(opt.apiKey);
                      }
                      // Normalize: chat providers expect the version segment in baseUrl
                      // (openai → {base}/v1/chat/completions, anthropic → {base}/v1/messages)
                      let url = (opt.baseUrl || '').replace(/\/+$/, '');
                      if (url && (opt.providerProtocol === 'openai' || opt.providerProtocol === 'anthropic') && !url.endsWith('/v1')) {
                        url = `${url}/v1`;
                      }
                      setNewBaseUrl(url);
                    }}
                    defaultValue=""
                    className="obs-input w-full p-2"
                  >
                    <option value="" disabled>— Pick a discovered model —</option>
                    {discoveredOptions.map((opt, i) => (
                      <option key={`${opt.providerId}-${opt.modelId}`} value={i}>
                        {opt.modelId} ({opt.providerName})
                      </option>
                    ))}
                  </select>
                  <p className="text-[9px] text-faint mt-1">Auto-fills all fields from the provider endpoint</p>
                </div>
              )}

              <div>
                <label className="block text-moon mb-1">Model ID / Identifier</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. meta-llama/llama-3.3-70b"
                  value={newId}
                  onChange={e => setNewId(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Llama 3.3 70B Turbo"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Provider Protocol</label>
                <select
                  value={selectedProviderValue}
                  onChange={e => {
                    const v = e.target.value;
                    setSelectedProviderValue(v);
                    if (v.startsWith('provider:')) {
                      const pid = v.slice('provider:'.length);
                      const p = providers.find(x => x.id === pid);
                      if (p) {
                        setNewProvider(p.protocol as AIProviderId);
                        setNewProviderRef(pid);
                        // Auto-fill baseUrl from provider
                        let url = (p.baseUrl || '').replace(/\/+$/, '');
                        if (url && (p.protocol === 'openai' || p.protocol === 'anthropic') && !url.endsWith('/v1')) {
                          url = `${url}/v1`;
                        }
                        setNewBaseUrl(url);
                        // Auto-select first token
                        const tokens = p.apiTokens || (p.apiKey ? [p.apiKey] : []);
                        if (tokens.length > 0) setNewApiKey(tokens[0]);
                      }
                    } else {
                      setNewProvider(v as AIProviderId);
                      setNewProviderRef('');
                    }
                  }}
                  className="obs-input w-full p-2"
                >
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                  <option value="anthropic">Anthropic Claude</option>
                  <option value="deepseek">DeepSeek</option>
                  <option value="groq">Groq</option>
                  <option value="openrouter">OpenRouter</option>
                  <option value="felo">Felo Platform</option>
                  <option value="ollama">Ollama (Localhost)</option>
                  <option value="custom">Custom Server</option>
                  {providers.filter(p => p.enabled).length > 0 && (
                    <optgroup label="── Custom Providers ──">
                      {providers.filter(p => p.enabled).map(p => (
                        <option key={p.id} value={`provider:${p.id}`}>{p.name} ({p.protocol})</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-moon mb-1">Intended Rank</label>
                <select
                  value={newRank}
                  onChange={e => setNewRank(e.target.value)}
                  className="obs-input w-full p-2"
                >
                  <option value="user">Member (everyone)</option>
                  <option value="pro">Pro</option>
                  <option value="staff">Staff only</option>
                </select>
                <p className="text-[10px] text-faint mt-1">
                  The model appears grouped under this rank — users below it see it locked.
                </p>
              </div>

              <div>
                <label className="block text-moon mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Brief model summary and capabilities..."
                  value={newDescription}
                  onChange={e => setNewDescription(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">API Token</label>
                {newProviderRef ? (() => {
                  const prov = providers.find(p => p.id === newProviderRef);
                  const tokens = prov?.apiTokens || (prov?.apiKey ? [prov.apiKey] : []);
                  const maskedTokens = prov?.maskedApiKeys || tokens.map(() => '••••••••');
                  if (tokens.length > 0) {
                    return (
                      <>
                        <select
                          value={newApiKey}
                          onChange={e => setNewApiKey(e.target.value)}
                          className="obs-input w-full p-2"
                        >
                          {tokens.map((tok, i) => (
                            <option key={i} value={tok}>
                              Token {i + 1}: {maskedTokens[i] || '••••••••'}{i === 0 ? ' (primary)' : ''}
                            </option>
                          ))}
                        </select>
                        <p className="text-[10px] text-faint mt-1">
                          Inherited from <span className="text-moon">{prov?.name}</span> — {tokens.length} token{tokens.length !== 1 ? 's' : ''} configured. All fallback automatically.
                        </p>
                      </>
                    );
                  }
                  return (
                    <input
                      type="password"
                      placeholder="No tokens configured on this provider"
                      disabled
                      className="obs-input w-full p-2 opacity-50"
                    />
                  );
                })() : (
                  <input
                    type="password"
                    placeholder="sk-•••••••• (manual entry)"
                    value={newApiKey}
                    onChange={e => setNewApiKey(e.target.value)}
                    className="obs-input w-full p-2"
                  />
                )}
              </div>

              <div>
                <label className="block text-moon mb-1">Base URL (custom providers only)</label>
                <input
                  type="text"
                  placeholder="https://api.example.com/v1 — leave blank for built-in providers"
                  value={newBaseUrl}
                  onChange={e => setNewBaseUrl(e.target.value)}
                  className="obs-input w-full p-2"
                />
                <p className="text-[10px] text-faint mt-1">
                  Routes chat requests to this endpoint with the vault key instead of the built-in provider.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsAddOpen(false)} className="btn btn-ghost px-3 py-1.5">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary px-3 py-1.5">
                  Register Engine
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit API Key Modal */}
      {editModel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md titanium-card p-6 border border-white/15">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base">Update API Key: {editModel.name}</h3>
              <button onClick={() => setEditModel(null)} className="text-faint hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateKey} className="space-y-3 text-xs">
              <p className="text-moon leading-relaxed">
                Enter the secret API key for <strong className="text-white">{editModel.provider}</strong>. It will be stored securely on the backend server and masked.
              </p>

              <div>
                <label className="block text-moon mb-1">New API Key</label>
                <input
                  type="password"
                  required
                  placeholder="sk-••••••••"
                  value={apiKeyInput}
                  onChange={e => setApiKeyInput(e.target.value)}
                  className="obs-input w-full p-2"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditModel(null)} className="btn btn-ghost px-3 py-1.5">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary px-3 py-1.5">
                  Save Key to Vault
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Model Modal (full edit incl. ID rename + rank) */}
      {editFull && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md titanium-card p-6 border border-white/15 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base">Edit Model: {editFull.name}</h3>
              <button onClick={() => setEditFull(null)} className="text-faint hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block text-moon mb-1">Model ID / Identifier</label>
                <input
                  type="text"
                  required
                  value={editId}
                  onChange={e => setEditId(e.target.value)}
                  className="obs-input w-full p-2"
                />
                <p className="text-[10px] text-faint mt-1">Changing this renames the model (keys and usage history move with it).</p>
              </div>

              <div>
                <label className="block text-moon mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Intended Rank</label>
                <select
                  value={editRank}
                  onChange={e => setEditRank(e.target.value)}
                  className="obs-input w-full p-2"
                >
                  <option value="user">Member (everyone)</option>
                  <option value="pro">Pro</option>
                  <option value="staff">Staff only</option>
                </select>
              </div>

              <div>
                <label className="block text-moon mb-1">Provider Protocol</label>
                <select
                  value={editProvider}
                  onChange={e => setEditProvider(e.target.value as AIProviderId)}
                  className="obs-input w-full p-2"
                >
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                  <option value="anthropic">Anthropic Claude</option>
                  <option value="deepseek">DeepSeek</option>
                  <option value="groq">Groq</option>
                  <option value="openrouter">OpenRouter</option>
                  <option value="felo">Felo Platform</option>
                  <option value="ollama">Ollama (Localhost)</option>
                  <option value="custom">Custom Server</option>
                  {providers.filter(p => p.enabled).length > 0 && (
                    <optgroup label="── Custom Providers ──">
                      {providers.filter(p => p.enabled).map(p => (
                        <option key={p.id} value={p.protocol}>{p.name} ({p.protocol})</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-moon mb-1">Base URL</label>
                <input
                  type="text"
                  placeholder="https://api.example.com/v1 — leave blank for built-in providers"
                  value={editBaseUrl}
                  onChange={e => setEditBaseUrl(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">API Key (leave blank to keep current)</label>
                <input
                  type="password"
                  placeholder={editFull.maskedApiKey || 'sk-••••••••'}
                  value={editApiKey}
                  onChange={e => setEditApiKey(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={e => setEditDescription(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Context Window</label>
                <input
                  type="number"
                  value={editContextWindow}
                  onChange={e => setEditContextWindow(Number(e.target.value))}
                  className="obs-input w-full p-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditFull(null)} className="btn btn-ghost px-3 py-1.5">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary px-3 py-1.5">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
