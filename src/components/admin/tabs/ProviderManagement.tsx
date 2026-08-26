import React, { useState, useEffect } from 'react';
import { Globe, Plus, Check, X, Loader2, Trash2, RefreshCw, Eye, EyeOff, Server, Power, PowerOff, Cpu, Pencil } from 'lucide-react';
import { ManagedProvider, ProviderProtocol } from '../../../types/admin';
import { AuthClient } from '../../../services/auth/authClient';

export const ProviderManagement: React.FC = () => {
  const [providers, setProviders] = useState<ManagedProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);

  // Edit form state
  const [editProvider, setEditProvider] = useState<ManagedProvider | null>(null);
  const [editName, setEditName] = useState('');
  const [editBaseUrl, setEditBaseUrl] = useState('');
  const [editApiKey, setEditApiKey] = useState('');
  const [editProtocol, setEditProtocol] = useState<ProviderProtocol>('openai');

  // Add form state
  const [newName, setNewName] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const [newApiKey, setNewApiKey] = useState('');
  const [newProtocol, setNewProtocol] = useState<ProviderProtocol>('openai');
  const [showKey, setShowKey] = useState(false);

  // Fetching state
  const [fetchingId, setFetchingId] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetchSuccess, setFetchSuccess] = useState<string | null>(null);

  const fetchProviders = async () => {
    setLoading(true);
    try {
      const res = await AuthClient.request<{ success: boolean; providers: ManagedProvider[] }>('/api/admin/providers');
      setProviders(res.providers);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProviders();
  }, []);

  const handleToggleEnable = async (provider: ManagedProvider) => {
    try {
      await AuthClient.request('/api/admin/providers', {
        method: 'POST',
        body: JSON.stringify({ ...provider, enabled: !provider.enabled }),
      });
      fetchProviders();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await AuthClient.request('/api/admin/providers', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          baseUrl: newBaseUrl.trim(),
          apiTokens: newApiKey.split('\n').map(l => l.trim()).filter(Boolean),
          protocol: newProtocol,
          enabled: true,
        }),
      });
      setIsAddOpen(false);
      setNewName('');
      setNewBaseUrl('');
      setNewApiKey('');
      setNewProtocol('openai');
      fetchProviders();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProvider) return;
    try {
      await AuthClient.request('/api/admin/providers', {
        method: 'POST',
        body: JSON.stringify({
          id: editProvider.id,
          name: editName.trim(),
          baseUrl: editBaseUrl.trim(),
          protocol: editProtocol,
          enabled: editProvider.enabled,
          discoveredModels: editProvider.discoveredModels || [],
          apiTokens: editApiKey.trim() ? editApiKey.split('\n').map(l => l.trim()).filter(Boolean) : undefined,
        }),
      });
      setEditProvider(null);
      setEditApiKey('');
      fetchProviders();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleFetchModels = async (provider: ManagedProvider) => {
    setFetchingId(provider.id);
    setFetchError(null);
    setFetchSuccess(null);
    try {
      const res = await AuthClient.request<{ success: boolean; models: string[]; newModels: string[] }>(
        '/api/admin/providers/fetch-models',
        {
          method: 'POST',
          body: JSON.stringify({ id: provider.id }),
        }
      );
      if (res.newModels?.length > 0) {
        setFetchSuccess(`Fetched ${res.newModels.length} new model(s) from ${provider.name}`);
      } else {
        setFetchSuccess('No new models found (all already discovered)');
      }
      setTimeout(() => setFetchSuccess(null), 4000);
      fetchProviders();
    } catch (err: any) {
      setFetchError(err.message || 'Failed to fetch models');
      setTimeout(() => setFetchError(null), 5000);
    } finally {
      setFetchingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this provider?')) return;
    try {
      await AuthClient.request(`/api/admin/providers?id=${id}`, { method: 'DELETE' });
      fetchProviders();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const protocolLabels: Record<ProviderProtocol, string> = {
    openai: 'OpenAI Compatible',
    anthropic: 'Anthropic Claude',
    gemini: 'Google Gemini',
    ollama: 'Ollama (Local)',
  };

  const protocolColors: Record<ProviderProtocol, string> = {
    openai: 'bg-blue-500/15 text-blue-400 border-blue-500/25',
    anthropic: 'bg-orange-500/15 text-orange-400 border-orange-500/25',
    gemini: 'bg-violet-500/15 text-violet-400 border-violet-500/25',
    ollama: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
  };

  const defaultEndpoints: Record<ProviderProtocol, string> = {
    openai: 'https://api.openai.com',
    anthropic: 'https://api.anthropic.com',
    gemini: 'https://generativelanguage.googleapis.com/v1beta',
    ollama: 'http://localhost:11434',
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold text-white text-sm">Custom AI Providers</h3>
          <p className="text-xs text-moon">
            Add API endpoints to auto-discover available models. Users can then select from discovered models.
          </p>
        </div>
        <button
          onClick={() => setIsAddOpen(true)}
          className="btn btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Provider</span>
        </button>
      </div>

      {/* Status messages */}
      {fetchSuccess && (
        <div className="px-3 py-2 rounded-lg text-xs bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
          {fetchSuccess}
        </div>
      )}
      {fetchError && (
        <div className="px-3 py-2 rounded-lg text-xs bg-rose-500/10 border border-rose-500/25 text-rose-300">
          {fetchError}
        </div>
      )}

      {providers.length === 0 && !loading ? (
        <div className="obs-card p-8 border border-white/10 text-center">
          <Server className="w-8 h-8 text-faint mx-auto mb-3" />
          <p className="text-sm text-moon mb-1">No providers configured yet.</p>
          <p className="text-xs text-faint">
            Add a provider endpoint and API key to auto-discover available models.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {providers.map(p => (
            <div
              key={p.id}
              className={`obs-card p-4 flex flex-col justify-between border transition-all ${
                p.enabled ? 'border-white/10' : 'border-white/5 opacity-60'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-white text-xs truncate max-w-[150px]">{p.name}</h4>
                      <span className={`inline-block px-1.5 py-0.5 rounded-full text-[8px] font-mono border ${protocolColors[p.protocol]}`}>
                        {protocolLabels[p.protocol]}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => handleToggleEnable(p)}
                    className={`p-1.5 rounded-lg border transition-colors ${
                      p.enabled
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                        : 'border-white/10 bg-white/5 text-faint'
                    }`}
                    title={p.enabled ? 'Enabled' : 'Disabled'}
                  >
                    {p.enabled ? <Power className="w-3.5 h-3.5" /> : <PowerOff className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-faint">Endpoint:</span>
                    <span className="text-moon truncate max-w-[160px]" title={p.baseUrl}>{p.baseUrl}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-faint">API Keys:</span>
                    <span className="text-moon">{p.maskedApiKeys?.length ? `${p.maskedApiKeys.length} token${p.maskedApiKeys.length !== 1 ? 's' : ''}` : (p.maskedApiKey || '—')}</span>
                  </div>
                </div>

                {/* Discovered models */}
                <div className="mt-3 pt-3 border-t border-white/10">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono text-faint uppercase tracking-wider">
                      Discovered Models ({p.discoveredModels?.length || 0})
                    </span>
                    {p.lastFetchedAt && (
                      <span className="text-[9px] text-faint">
                        Last fetched: {new Date(p.lastFetchedAt).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                  {p.discoveredModels && p.discoveredModels.length > 0 ? (
                    <div className="max-h-32 overflow-y-auto space-y-0.5">
                      {p.discoveredModels.map(m => (
                        <div
                          key={m}
                          className="flex items-center gap-1.5 px-2 py-1 rounded bg-white/5 text-[10px] text-moon font-mono"
                        >
                          <Cpu className="w-2.5 h-2.5 text-faint shrink-0" />
                          <span className="truncate">{m}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-faint italic">No models discovered yet.</p>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-end gap-2">
                <button
                  onClick={() => {
                    setEditProvider(p);
                    setEditName(p.name);
                    setEditBaseUrl(p.baseUrl);
                    setEditApiKey('');
                    setEditProtocol(p.protocol);
                  }}
                  className="btn btn-ghost px-2.5 py-1 text-[10px] flex items-center gap-1"
                  title="Edit provider settings"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
                <button
                  onClick={() => handleFetchModels(p)}
                  disabled={fetchingId === p.id}
                  className="btn btn-ghost px-2.5 py-1 text-[10px] flex items-center gap-1 disabled:opacity-40"
                  title="Fetch available models from endpoint"
                >
                  {fetchingId === p.id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  <span>{fetchingId === p.id ? 'Fetching...' : 'Fetch Models'}</span>
                </button>
                <button
                  onClick={() => handleDelete(p.id)}
                  className="p-1 rounded text-faint hover:text-rose-400"
                  title="Delete Provider"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Provider Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md titanium-card p-6 border border-white/15">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base">Add New AI Provider</h3>
              <button onClick={() => setIsAddOpen(false)} className="text-faint hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNew} className="space-y-3 text-xs">
              <div>
                <label className="block text-moon mb-1">Provider Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. My OpenAI Proxy, Together AI, Fireworks..."
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Protocol / API Type</label>
                <select
                  value={newProtocol}
                  onChange={e => {
                    const proto = e.target.value as ProviderProtocol;
                    setNewProtocol(proto);
                    if (!newBaseUrl || Object.values(defaultEndpoints).includes(newBaseUrl)) {
                      setNewBaseUrl(defaultEndpoints[proto]);
                    }
                  }}
                  className="obs-input w-full p-2"
                >
                  <option value="openai">OpenAI Compatible (e.g. Together, Fireworks, DeepSeek, OpenRouter)</option>
                  <option value="anthropic">Anthropic Claude</option>
                  <option value="gemini">Google Gemini / Vertex AI</option>
                  <option value="ollama">Ollama (Local)</option>
                </select>
              </div>

              <div>
                <label className="block text-moon mb-1">Base URL / Endpoint</label>
                <input
                  type="text"
                  required
                  placeholder="https://api.example.com"
                  value={newBaseUrl}
                  onChange={e => setNewBaseUrl(e.target.value)}
                  className="obs-input w-full p-2"
                />
                <p className="text-[10px] text-faint mt-1">
                  The base URL without trailing slash. Models will be fetched from <code>{newBaseUrl || '...'}/v1/models</code>
                </p>
              </div>

              <div>
                <label className="block text-moon mb-1">API Keys (one per line for fallback)</label>
                <p className="text-[10px] text-faint mb-1.5">
                  Add multiple tokens — if one hits its limit, the next one is used automatically.
                </p>
                <textarea
                  rows={3}
                  placeholder="sk-•••••••• (one per line, optional for local endpoints)"
                  value={newApiKey}
                  onChange={e => setNewApiKey(e.target.value)}
                  className="obs-input w-full p-2 font-mono text-[11px]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsAddOpen(false)} className="btn btn-ghost px-3 py-1.5">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary px-3 py-1.5">
                  Add Provider
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Edit Provider Modal */}
      {editProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md titanium-card p-6 border border-white/15">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-white text-base">Edit Provider: {editProvider.name}</h3>
              <button onClick={() => setEditProvider(null)} className="text-faint hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block text-moon mb-1">Provider Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Protocol / API Type</label>
                <select
                  value={editProtocol}
                  onChange={e => setEditProtocol(e.target.value as ProviderProtocol)}
                  className="obs-input w-full p-2"
                >
                  <option value="openai">OpenAI Compatible (e.g. Together, Fireworks, DeepSeek, OpenRouter)</option>
                  <option value="anthropic">Anthropic Claude</option>
                  <option value="gemini">Google Gemini / Vertex AI</option>
                  <option value="ollama">Ollama (Local)</option>
                </select>
              </div>

              <div>
                <label className="block text-moon mb-1">Base URL / Endpoint</label>
                <input
                  type="text"
                  required
                  value={editBaseUrl}
                  onChange={e => setEditBaseUrl(e.target.value)}
                  className="obs-input w-full p-2"
                />
              </div>

              <div>
                <label className="block text-moon mb-1">Add API Keys (one per line, leave blank to keep current)</label>
                <p className="text-[10px] text-faint mb-1.5">
                  New tokens are prepended to the existing list. Existing keys stay unless you remove them.
                </p>
                <textarea
                  rows={3}
                  placeholder="Paste new tokens here, one per line (or leave blank to keep existing)"
                  value={editApiKey}
                  onChange={e => setEditApiKey(e.target.value)}
                  className="obs-input w-full p-2 font-mono text-[11px]"
                />
                {editProvider.maskedApiKeys && editProvider.maskedApiKeys.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <span className="text-[10px] text-faint font-mono">Current tokens:</span>
                    {editProvider.maskedApiKeys.map((mk, i) => (
                      <div key={i} className="flex items-center gap-2 text-[10px] font-mono text-moon bg-white/5 rounded px-2 py-1">
                        <span className="text-faint">#{i + 1}</span>
                        <span className="flex-1 truncate">{mk}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditProvider(null)} className="btn btn-ghost px-3 py-1.5">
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
