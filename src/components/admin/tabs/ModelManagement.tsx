import React, { useState, useEffect } from 'react';
import { Cpu, Plus, Check, X, Shield, Eye, EyeOff, Key, Sparkles, Trash2, Power, PowerOff } from 'lucide-react';
import { ManagedModel } from '../../../types/admin';
import { AIProviderId } from '../../../types/ai';
import { AuthClient } from '../../../services/auth/authClient';

export const ModelManagement: React.FC = () => {
  const [models, setModels] = useState<ManagedModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editModel, setEditModel] = useState<ManagedModel | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');

  // New model form
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newProvider, setNewProvider] = useState<AIProviderId>('gemini');
  const [newDescription, setNewDescription] = useState('');
  const [newContextWindow, setNewContextWindow] = useState(128000);
  const [newApiKey, setNewApiKey] = useState('');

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
          description: newDescription.trim(),
          contextWindow: Number(newContextWindow),
          apiKey: newApiKey.trim() || undefined,
          enabled: true,
          isPublic: true,
        }),
      });
      setIsAddOpen(false);
      setNewId('');
      setNewName('');
      setNewDescription('');
      setNewApiKey('');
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
                    <span className="font-mono text-[9px] text-faint uppercase tracking-wider">{m.provider}</span>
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
                  onClick={() => { setEditModel(m); setApiKeyInput(''); }}
                  className="btn btn-ghost px-2.5 py-1 text-[10px] flex items-center gap-1"
                >
                  <Key className="w-3 h-3" />
                  <span>Update Key</span>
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
                  value={newProvider}
                  onChange={e => setNewProvider(e.target.value as AIProviderId)}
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
                </select>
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
                <label className="block text-moon mb-1">Provider API Key (Vault Storage)</label>
                <input
                  type="password"
                  placeholder="sk-••••••••"
                  value={newApiKey}
                  onChange={e => setNewApiKey(e.target.value)}
                  className="obs-input w-full p-2"
                />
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
    </div>
  );
};
