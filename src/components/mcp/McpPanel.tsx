import React, { useEffect, useRef, useState } from 'react';
import {
  Plus, Trash2, RefreshCw, ChevronDown, ChevronRight, Play,
  ShieldCheck, ShieldAlert, Gamepad2, Cpu, Power, PowerOff,
  Terminal, AlertTriangle, CheckCircle2, FileJson, Sparkles,
  Radio, Circle, X,
} from 'lucide-react';
import { MCPServerConfig } from '../../types/mcp';
import { AIProviderConfig, AIProviderId } from '../../types/ai';
import { AiService } from '../../services/ai/aiService';
import { McpService, McpConfigParser, MCP_AI_CONFIG_PROMPT, getBridgeForServer } from '../../services/mcp/mcpService';
import { PanelMast } from '../layout/PanelMast';

interface McpPanelProps {
  servers: MCPServerConfig[];
  onUpdateServers: (servers: MCPServerConfig[]) => void;
  onExecuteTool: (server: MCPServerConfig, toolName: string, args: Record<string, unknown>) => Promise<unknown>;
  selectedProvider: AIProviderId;
  providers: Record<AIProviderId, AIProviderConfig>;
}

export const McpPanel: React.FC<McpPanelProps> = ({
  servers, onUpdateServers, onExecuteTool, selectedProvider, providers,
}) => {
  const [isAdding, setIsAdding]           = useState(false);
  const [newName, setNewName]             = useState('');
  const [newType, setNewType]             = useState<'stdio' | 'http'>('stdio');
  const [newCommand, setNewCommand]       = useState('cmd.exe');
  const [newArgs, setNewArgs]             = useState('/c cd /d %LOCALAPPDATA%\\Roblox && .\\mcp.bat');
  const [newUrl, setNewUrl]               = useState('http://localhost:3001/mcp');
  const [connectingId, setConnectingId]   = useState<string | null>(null);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({ 'roblox-mcp': true });
  const [toolResult, setToolResult]       = useState<{ toolName: string; result: unknown } | null>(null);
  const [toolTestInput, setToolTestInput] = useState<{ serverId: string; toolName: string } | null>(null);
  const [toolTestArgs, setToolTestArgs]   = useState('{}');
  const [showImport, setShowImport]       = useState(false);
  const [importJson, setImportJson]       = useState('');
  const [importBusy, setImportBusy]       = useState(false);
  const [importError, setImportError]     = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<MCPServerConfig[]>([]);
  const importAbortRef = useRef<AbortController | null>(null);

  const [bridgeStatus, setBridgeStatus] = useState<Record<string, {
    studio: boolean | null;
    studioApp: boolean | null;
    toolCount: number;
  }>>({});

  // Periodically check bridge connection status and sync with UI
  useEffect(() => {
    const interval = setInterval(() => {
      for (const server of servers) {
        if (server.type !== 'bridge' || !server.enabled) continue;
        const mgr = getBridgeForServer(server);
        const isConnected = mgr.isConnected();
        const cached = mgr.getCachedStatus();

        // Sync status: if bridge is connected but UI shows disconnected, update it
        if (isConnected && cached && server.status !== 'connected') {
          const rawTools: any[] = cached.tools || [];
          const tools = rawTools.map((t: any) => ({
            name: t.name, description: t.description || '',
            inputSchema: t.inputSchema || { type: 'object', properties: {} },
            serverName: server.name, serverId: server.id
          }));
          onUpdateServers(servers.map(s => s.id === server.id ? {
            ...s,
            status: 'connected' as const,
            tools,
            errorMessage: undefined,
          } : s));
          setBridgeStatus(prev => ({
            ...prev,
            [server.id]: {
              studio: cached.studio ?? null,
              studioApp: cached.studio_app ?? null,
              toolCount: Array.isArray(cached.tools) ? cached.tools.length : 0,
            },
          }));
        }

        // Sync disconnection: if bridge is disconnected but UI shows connected, update it
        if (!isConnected && server.status === 'connected') {
          onUpdateServers(servers.map(s => s.id === server.id ? {
            ...s,
            status: 'disconnected' as const,
            tools: [],
            errorMessage: 'Bridge disconnected',
          } : s));
        }
      }
    }, 2000); // Check every 2 seconds

    return () => clearInterval(interval);
  }, [servers, onUpdateServers]);

  // Subscribe to bridge status for ALL bridge servers (not just connected ones)
  // so we detect when the bridge reconnects or studio connects/disconnects.
  useEffect(() => {
    const unsubs: (() => void)[] = [];
    for (const server of servers) {
      if (server.type !== 'bridge') continue;
      const mgr = getBridgeForServer(server);

      // On mount: if the bridge manager already has a cached status, sync it.
      const cached = mgr.getCachedStatus();
      if (cached && mgr.isConnected() && server.status !== 'connected') {
        const rawTools: any[] = cached.tools || [];
        const tools = rawTools.map((t: any) => ({
          name: t.name, description: t.description || '',
          inputSchema: t.inputSchema || { type: 'object', properties: {} },
          serverName: server.name, serverId: server.id
        }));
        onUpdateServers(servers.map(s => s.id === server.id ? { ...s, status: 'connected' as const, tools, errorMessage: undefined } : s));
        setBridgeStatus(prev => ({
          ...prev,
          [server.id]: {
            studio: cached.studio ?? null,
            studioApp: cached.studio_app ?? null,
            toolCount: Array.isArray(cached.tools) ? cached.tools.length : 0,
          },
        }));
      }

      // Subscribe to future status changes (connects, disconnects, studio changes)
      const unsub = mgr.onStatusChange(msg => {
        const rawTools: any[] = msg.tools || [];
        const tools = rawTools.map((t: any) => ({
          name: t.name, description: t.description || '',
          inputSchema: t.inputSchema || { type: 'object', properties: {} },
          serverName: server.name, serverId: server.id
        }));
        const newStatus = mgr.isConnected() ? 'connected' : 'disconnected';
        onUpdateServers(servers.map(s => s.id === server.id ? {
          ...s,
          status: newStatus,
          tools: tools.length > 0 ? tools : s.tools,
          errorMessage: newStatus === 'disconnected' ? 'Bridge disconnected' : undefined,
        } : s));
        setBridgeStatus(prev => ({
          ...prev,
          [server.id]: {
            studio: msg.studio ?? null,
            studioApp: msg.studio_app ?? null,
            toolCount: Array.isArray(msg.tools) ? msg.tools.length : prev[server.id]?.toolCount ?? 0,
          },
        }));
      });
      unsubs.push(unsub);
    }
    return () => { for (const u of unsubs) u(); };
  }, [servers, onUpdateServers]);

  // Auto-connect to enabled bridge servers on mount — attempts a real connection
  // if the bridge manager doesn't already have an open socket.
  useEffect(() => {
    for (const server of servers) {
      if (server.type !== 'bridge' || !server.enabled) continue;
      if (server.status === 'connected') continue;
      const mgr = getBridgeForServer(server);
      // If the bridge manager already has an open socket, sync status immediately
      if (mgr.isConnected() && mgr.getCachedStatus()) {
        const cached = mgr.getCachedStatus()!;
        const rawTools: any[] = cached.tools || [];
        const tools = rawTools.map((t: any) => ({
          name: t.name, description: t.description || '',
          inputSchema: t.inputSchema || { type: 'object', properties: {} },
          serverName: server.name, serverId: server.id
        }));
        onUpdateServers(servers.map(s => s.id === server.id ? { ...s, status: 'connected' as const, tools, errorMessage: undefined } : s));
      } else {
        // No open socket — try connecting silently. If it fails, show a helpful
        // error so the user knows the bridge is unreachable.
        mgr.connect().then(msg => {
          const rawTools: any[] = msg.tools || [];
          const tools = rawTools.map((t: any) => ({
            name: t.name, description: t.description || '',
            inputSchema: t.inputSchema || { type: 'object', properties: {} },
            serverName: server.name, serverId: server.id
          }));
          onUpdateServers(servers.map(s => s.id === server.id ? {
            ...s, status: 'connected' as const, tools, errorMessage: undefined,
          } : s));
          setBridgeStatus(prev => ({
            ...prev,
            [server.id]: {
              studio: msg.studio ?? null,
              studioApp: msg.studio_app ?? null,
              toolCount: Array.isArray(msg.tools) ? msg.tools.length : 0,
            },
          }));
        }).catch(err => {
          const msg = err instanceof Error ? err.message : String(err);
          // Provide a specific hint when the bridge is unreachable
          const hint = msg.includes('127.0.0.1') || msg.includes('17613')
            ? '\n\nTip: If the bridge is running on your local machine but the IDE is hosted remotely (e.g. Freebuff Cloud), the browser can\'t reach ws://127.0.0.1:17613. Run the IDE locally on the same machine as the bridge, or expose the bridge via a tunnel (e.g. ngrok).' : '';
          updateServer(server.id, {
            status: 'error',
            errorMessage: `Bridge unreachable — ${msg}${hint}`,
          });
        });
      }
    }
  }, []); // run once on mount

  const updateServer = (id: string, patch: Partial<MCPServerConfig>) =>
    onUpdateServers(servers.map(s => s.id === id ? { ...s, ...patch } : s));

  const handleConnect = async (server: MCPServerConfig) => {
    setConnectingId(server.id);
    const res = await McpService.connectServer(server);
    setConnectingId(null);
    updateServer(server.id, {
      status: res.success ? 'connected' : 'error',
      tools: res.tools.length > 0 ? res.tools : server.tools,
      errorMessage: res.error,
    });
  };

  const handleDisconnect = async (server: MCPServerConfig) => {
    await McpService.disconnectServer(server);
    updateServer(server.id, { status: 'disconnected', tools: [] });
  };

  const handleDelete = (id: string) => {
    const s = servers.find(sv => sv.id === id);
    if (s) McpService.disconnectServer(s);
    onUpdateServers(servers.filter(sv => sv.id !== id));
  };

  const handleAdd = () => {
    if (!newName.trim()) return;
    const next: MCPServerConfig = {
      id: 'mcp_' + Math.random().toString(36).substring(2, 9),
      name: newName.trim(),
      type: newType,
      ...(newType === 'stdio'
        ? { command: newCommand.trim(), args: newArgs.split(/\s*,\s*|\n/).map(a => a.trim()).filter(Boolean) }
        : { url: newUrl.trim() }),
      enabled: true, autoApprove: false,
      status: 'disconnected', tools: [], resources: [],
    };
    onUpdateServers([...servers, next]);
    setIsAdding(false);
    setNewName('');
  };

  const handleTestTool = async (server: MCPServerConfig, toolName: string) => {
    try {
      const args = JSON.parse(toolTestArgs);
      const res = await onExecuteTool(server, toolName, args);
      setToolResult({ toolName, result: res });
      setToolTestInput(null);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Invalid JSON';
      setToolResult({ toolName, result: { error: msg } });
    }
  };

  const applyImport = (result: { servers: MCPServerConfig[]; error?: string }) => {
    if (result.error) { setImportError(result.error); setImportPreview([]); return; }
    setImportError(null);
    setImportPreview(result.servers);
  };

  const handleAiImport = async () => {
    if (importBusy || !importJson.trim()) return;
    setImportBusy(true); setImportError(null); setImportPreview([]);
    let full = '';
    const ctrl = new AbortController();
    importAbortRef.current = ctrl;
    try {
      await AiService.streamWithSystemPrompt(
        selectedProvider, providers[selectedProvider],
        [{ role: 'user', id: 'mcp_' + Date.now(), timestamp: new Date(),
           content: `Convert this MCP configuration for ZeyAD IDE:\n\n${importJson}` }],
        MCP_AI_CONFIG_PROMPT,
        {
          onChunk: c => { full += c; },
          onDone: t => {
            full = t || full;
            try { applyImport(McpConfigParser.parse(full)); }
            catch (e: unknown) { setImportError(e instanceof Error ? e.message : 'Parse failed'); }
          },
          onError: err => setImportError(err.message || 'AI request failed'),
        },
        ctrl.signal,
      );
    } catch (e: unknown) {
      if (!(e instanceof Error && e.name === 'AbortError'))
        setImportError(e instanceof Error ? e.message : 'AI request failed');
    } finally { setImportBusy(false); importAbortRef.current = null; }
  };

  const handleAddImported = () => {
    if (!importPreview.length) return;
    const names = new Set(servers.map(s => s.name.toLowerCase()));
    const fresh = importPreview
      .filter(s => !names.has(s.name.toLowerCase()))
      .map((s, i) => ({ ...s, id: `mcp_${Date.now().toString(36)}${i}` }));
    onUpdateServers([...servers, ...fresh]);
    setImportPreview([]); setImportJson(''); setShowImport(false);
  };

  return (
    <div className="h-full flex flex-col text-ink select-none text-xs overflow-hidden">

      <PanelMast
        eyebrow="Observatory · mcp relay"
        title="Server connections"
        accent="ion"
        action={
          <button
            onClick={() => setIsAdding(v => !v)}
            className="interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-mono text-[10px] text-ion border border-ion/30 hover:bg-ion/10 transition-colors"
          >
            <Plus className="w-3 h-3" />
            Add server
          </button>
        }
      />

      {/* Description strip */}
      <div className="px-4 py-2.5 font-mono text-[10px] text-faint border-b border-line bg-panel/30 leading-relaxed">
        Connect to real MCP servers via{' '}
        <span className="text-ion">stdio</span> or{' '}
        <span className="text-ion">HTTP</span> transport — same protocol as VS Code, Cursor and Claude Desktop.
      </div>

      {/* Bridge status indicator */}
      {servers.some(s => s.type === 'bridge') && (
        <div className="px-4 py-2 border-b border-line bg-deepwell/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-aurora animate-pulse" />
            <span className="font-mono text-[10px] text-moon">Bridge auto-checking every 2s</span>
          </div>
          <button
            onClick={() => {
              for (const server of servers) {
                if (server.type !== 'bridge' || !server.enabled) continue;
                const mgr = getBridgeForServer(server);
                if (mgr.isConnected() && mgr.getCachedStatus()) {
                  const cached = mgr.getCachedStatus()!;
                  const rawTools: any[] = cached.tools || [];
                  const tools = rawTools.map((t: any) => ({
                    name: t.name, description: t.description || '',
                    inputSchema: t.inputSchema || { type: 'object', properties: {} },
                    serverName: server.name, serverId: server.id
                  }));
                  onUpdateServers(servers.map(s => s.id === server.id ? {
                    ...s,
                    status: 'connected' as const,
                    tools,
                    errorMessage: undefined,
                  } : s));
                } else {
                  handleConnect(server);
                }
              }
            }}
            className="interactive flex items-center gap-1.5 px-2 py-1 rounded font-mono text-[10px] text-aurora border border-aurora/30 hover:bg-aurora/10 transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            Refresh
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto panel-scroll">

        {/* Import section */}
        <div className="border-b border-line">
          <button
            onClick={() => setShowImport(v => !v)}
            className="interactive w-full flex items-center justify-between px-4 py-2.5 text-moon hover:text-ink hover:bg-raised/30 transition-colors"
          >
            <span className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider font-medium">
              <FileJson className="w-3.5 h-3.5 text-ion" />
              Import config JSON
            </span>
            {showImport
              ? <ChevronDown className="w-3.5 h-3.5 text-faint" />
              : <ChevronRight className="w-3.5 h-3.5 text-faint" />}
          </button>

          {showImport && (
            <div className="px-4 pb-4 flex flex-col gap-3 bg-void/50">
              <p className="font-mono text-[10px] text-faint leading-relaxed">
                Paste config from Claude Desktop, Cursor, VS Code or anywhere. AI adjusts it for ZeyAD IDE.
              </p>
              <textarea
                value={importJson}
                onChange={e => setImportJson(e.target.value)}
                placeholder={'{\n  "mcpServers": {\n    "filesystem": {\n      "command": "npx",\n      "args": ["-y", "@modelcontextprotocol/server-filesystem"]\n    }\n  }\n}'}
                rows={7}
                disabled={importBusy}
                className="obs-input w-full px-3 py-2 resize-none"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={handleAiImport}
                  disabled={importBusy || !importJson.trim()}
                  className="btn btn-ghost flex items-center gap-1.5 text-spectrum border-spectrum/30 hover:bg-spectrum/10"
                >
                  {importBusy
                    ? <RefreshCw className="w-3 h-3 animate-spin" />
                    : <Sparkles className="w-3 h-3" />}
                  {importBusy ? 'Adjusting…' : 'Prepare with AI'}
                </button>
                <button
                  onClick={() => applyImport(McpConfigParser.parse(importJson))}
                  disabled={importBusy || !importJson.trim()}
                  className="btn btn-ghost"
                >
                  Parse directly
                </button>
              </div>

              {importError && (
                <div className="badge-ember rounded-lg px-3 py-2 font-mono text-[10px] break-all"
                  style={{ background: 'rgba(242,109,109,0.08)', border: '1px solid rgba(242,109,109,0.25)' }}>
                  {importError}
                </div>
              )}

              {importPreview.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="font-mono text-[10px] text-aurora font-semibold">
                    Ready — {importPreview.length} server{importPreview.length !== 1 ? 's' : ''}:
                  </p>
                  {importPreview.map(s => (
                    <div key={s.id} className="obs-card px-3 py-2 font-mono text-[10px]">
                      <span className="text-ink">{s.name}</span>
                      <span className="text-faint"> · {s.type} · </span>
                      <span className="text-ion truncate">
                        {s.type === 'stdio' ? `${s.command} ${(s.args ?? []).join(' ')}` : s.url}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-end">
                    <button onClick={handleAddImported} className="btn btn-primary">
                      Add {importPreview.length} server{importPreview.length !== 1 ? 's' : ''}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Add server form */}
        {isAdding && (
          <div className="px-4 py-4 border-b border-line bg-void/50 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] text-moon uppercase tracking-wider font-medium">New MCP server</p>
              <button onClick={() => setIsAdding(false)} className="interactive text-faint hover:text-moon">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text" value={newName} onChange={e => setNewName(e.target.value)}
              placeholder="Server name (e.g. Roblox_Studio)"
              className="obs-input w-full px-3 py-2"
            />
            <div className="flex items-center gap-3">
              <label className="font-mono text-[10px] text-faint">Transport</label>
              <select
                value={newType}
                onChange={e => setNewType(e.target.value as 'stdio' | 'http')}
                className="obs-input px-2.5 py-1.5 cursor-pointer"
              >
                <option value="stdio" style={{ background: 'var(--color-panel)' }}>stdio (local process)</option>
                <option value="http"  style={{ background: 'var(--color-panel)' }}>HTTP (JSON-RPC)</option>
              </select>
            </div>
            {newType === 'stdio' ? (
              <>
                <div className="flex flex-col gap-1">
                  <label className="font-mono text-[10px] text-faint">Command</label>
                  <input type="text" value={newCommand} onChange={e => setNewCommand(e.target.value)}
                    placeholder="cmd.exe" className="obs-input w-full px-3 py-2" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-mono text-[10px] text-faint">Arguments (comma or newline separated)</label>
                  <textarea value={newArgs} onChange={e => setNewArgs(e.target.value)} rows={3}
                    placeholder="/c, cd /d %LOCALAPPDATA%\Roblox && .\mcp.bat"
                    className="obs-input w-full px-3 py-2 resize-none" />
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[10px] text-faint">URL</label>
                <input type="text" value={newUrl} onChange={e => setNewUrl(e.target.value)}
                  placeholder="http://localhost:3001/mcp" className="obs-input w-full px-3 py-2" />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => setIsAdding(false)} className="btn btn-ghost">Cancel</button>
              <button onClick={handleAdd} className="btn btn-primary" style={{ background: 'var(--color-ion)', color: 'var(--color-void)' }}>
                Add server
              </button>
            </div>
          </div>
        )}

        {/* Servers list */}
        <div className="p-4 flex flex-col gap-3">
          {servers.map(server => {
            const toolsOpen   = expandedTools[server.id] ?? false;
            const connecting  = connectingId === server.id;
            const connected   = server.status === 'connected';

            return (
              <div
                key={server.id}
                className={[
                  'obs-card flex flex-col gap-2.5 p-3 transition-all',
                  connected
                    ? 'border-aurora/30 bg-aurora/5'
                    : server.status === 'error'
                      ? 'border-ember/25 bg-ember/5'
                      : '',
                ].join(' ')}
              >
                {/* Server header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {server.preset === 'roblox'
                      ? <Gamepad2 className="w-4 h-4 text-ember shrink-0" />
                      : <Cpu className="w-4 h-4 text-ion shrink-0" />}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-ink text-[12px]">{server.name}</span>
                        <span className={[
                          'badge',
                          server.type === 'stdio'   ? 'badge-spectrum' :
                          server.type === 'plugin'  ? 'badge-aurora' :
                          server.type === 'bridge'  ? 'badge-aurora' : 'badge-ion',
                        ].join(' ')}>
                          {server.type === 'bridge' ? 'ws-bridge' : server.type}
                        </span>
                      </div>
                      <p className="font-mono text-[9px] text-faint truncate max-w-[200px] mt-0.5">
                        {server.type === 'plugin'
                          ? 'ZeyAD IDE Bridge (in-Studio)'
                          : server.type === 'bridge'
                            ? (server.url || 'ws://127.0.0.1:17613')
                            : server.type === 'stdio'
                              ? `${server.command} ${(server.args ?? []).join(' ')}`
                              : server.url}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {connected ? (
                      <button
                        onClick={() => handleDisconnect(server)}
                        className="interactive w-7 h-7 flex items-center justify-center rounded-lg text-aurora hover:bg-ember/15 hover:text-ember transition-colors"
                        title="Disconnect"
                      >
                        <PowerOff className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        onClick={() => handleConnect(server)}
                        disabled={connecting}
                        className="interactive w-7 h-7 flex items-center justify-center rounded-lg text-moon hover:bg-aurora/15 hover:text-aurora transition-colors disabled:opacity-40"
                        title="Connect"
                      >
                        {connecting
                          ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-ion" />
                          : <Power className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(server.id)}
                      className="interactive w-7 h-7 flex items-center justify-center rounded-lg text-moon hover:bg-ember/15 hover:text-ember transition-colors"
                      title="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Status row */}
                <div className="flex items-center justify-between px-2.5 py-2 rounded-lg border border-line"
                  style={{ background: 'var(--color-deepwell)' }}>
                  <div className="flex items-center gap-1.5">
                    {connected
                      ? <CheckCircle2 className="w-3.5 h-3.5 text-aurora shrink-0" />
                      : server.status === 'error'
                        ? <AlertTriangle className="w-3.5 h-3.5 text-flare shrink-0" />
                        : <span className="w-2 h-2 rounded-full bg-faint shrink-0" />}
                    <span className={[
                      'font-mono text-[10px]',
                      connected ? 'text-aurora' : server.status === 'error' ? 'text-flare' : 'text-moon',
                    ].join(' ')}>
                      {connected
                        ? `Connected · ${server.tools.length} tool${server.tools.length !== 1 ? 's' : ''}`
                        : server.status === 'error' ? 'Error' : 'Disconnected'}
                    </span>
                  </div>

                  {/* Auto-approve toggle */}
                  <button
                    onClick={() => updateServer(server.id, { autoApprove: !server.autoApprove })}
                    className={[
                      'interactive flex items-center gap-1 px-2 py-1 rounded font-mono text-[10px] border transition-colors',
                      server.autoApprove
                        ? 'text-aurora border-aurora/35 bg-aurora/8 hover:bg-aurora/15'
                        : 'text-flare border-flare/35 bg-flare/8 hover:bg-flare/15',
                    ].join(' ')}
                    title={server.autoApprove ? 'Auto-execute tools' : 'Confirm before execute'}
                  >
                    {server.autoApprove
                      ? <><ShieldCheck className="w-3 h-3" /> Auto</>
                      : <><ShieldAlert className="w-3 h-3" /> Confirm</>}
                  </button>
                </div>

                {/* Error message */}
                {server.status === 'error' && server.errorMessage && (
                  <div className="px-3 py-2.5 rounded-lg border border-ember/25 bg-ember/8">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-ember shrink-0 mt-0.5" />
                      <div className="font-mono text-[10px] text-ember leading-relaxed whitespace-pre-wrap break-all">
                        {server.errorMessage.split('\n\nTip:').map((part, i) => (
                          <React.Fragment key={i}>
                            {i > 0 && (
                              <span className="block mt-2 pt-2 border-t border-ember/15 text-moon/70">
                                <span className="text-ember font-semibold">Tip:</span>
                              </span>
                            )}
                            {i > 0 ? part : part}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Transport details */}
                {server.type === 'bridge' && (
                  <div className="font-mono text-[10px] px-3 py-2 rounded-lg border border-line bg-deepwell/80 flex flex-col gap-1">
                    <div className="flex items-center gap-1.5">
                      <Radio className="w-3 h-3 text-aurora" />
                      <span className="text-aurora font-semibold">Roblox Studio Bridge</span>
                    </div>
                    <span className="text-faint">URL: <span className="text-ink">{server.url || 'ws://127.0.0.1:17613'}</span></span>
                    {connected && (() => {
                      const bs = bridgeStatus[server.id];
                      return (
                        <div className="flex items-center gap-1.5">
                          <Circle className={`w-2 h-2 fill-current ${
                            bs?.studio ? 'text-aurora' : bs?.studioApp ? 'text-flare' : 'text-faint'
                          }`} />
                          <span className={bs?.studio ? 'text-aurora' : bs?.studioApp ? 'text-flare' : 'text-faint'}>
                            {bs?.studio ? 'Studio connected — place loaded'
                              : bs?.studioApp ? 'Studio open — no place loaded'
                              : bs?.studioApp === false ? 'Studio offline'
                              : 'Checking status…'}
                          </span>
                        </div>
                      );
                    })()}
                    <span className="text-faint">Run <span className="text-ink">bridge-start.bat</span> to start.</span>
                  </div>
                )}
                {server.type === 'stdio' && (
                  <div className="font-mono text-[10px] px-3 py-2 rounded-lg border border-line bg-deepwell/80 flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <Terminal className="w-3 h-3 text-spectrum" />
                      <span className="text-spectrum font-semibold">stdio config</span>
                    </div>
                    <span className="text-faint">command: <span className="text-ink">{server.command}</span></span>
                    <span className="text-faint">args: <span className="text-ink">[{(server.args ?? []).map(a => `"${a}"`).join(', ')}]</span></span>
                  </div>
                )}

                {/* Tools list */}
                {server.tools.length > 0 && (
                  <div>
                    <button
                      onClick={() => setExpandedTools(p => ({ ...p, [server.id]: !toolsOpen }))}
                      className="interactive w-full flex items-center justify-between py-1 text-moon hover:text-ink transition-colors"
                    >
                      <span className="font-mono text-[11px] font-medium">
                        Tools ({server.tools.length})
                      </span>
                      {toolsOpen
                        ? <ChevronDown className="w-3 h-3 text-faint" />
                        : <ChevronRight className="w-3 h-3 text-faint" />}
                    </button>

                    {toolsOpen && (
                      <div className="flex flex-col gap-1.5 mt-1.5">
                        {server.tools.map(tool => (
                          <div key={tool.name} className="obs-card px-3 py-2 flex flex-col gap-1">
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[10px] text-ion font-semibold">{tool.name}</span>
                              <button
                                onClick={() => {
                                  const same = toolTestInput?.toolName === tool.name && toolTestInput.serverId === server.id;
                                  setToolTestInput(same ? null : { serverId: server.id, toolName: tool.name });
                                  setToolTestArgs('{}');
                                }}
                                className="interactive flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] text-moon border border-line hover:border-ion/40 hover:text-ion transition-colors"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                Run
                              </button>
                            </div>
                            <p className="font-mono text-[10px] text-faint leading-tight">{tool.description}</p>

                            {/* Inline test */}
                            {toolTestInput?.serverId === server.id && toolTestInput.toolName === tool.name && (
                              <div className="mt-1 flex flex-col gap-1.5 border-t border-line pt-2">
                                <textarea
                                  value={toolTestArgs}
                                  onChange={e => setToolTestArgs(e.target.value)}
                                  placeholder='{"arg": "value"}'
                                  rows={3}
                                  className="obs-input w-full px-2.5 py-2 resize-none"
                                />
                                <div className="flex justify-end">
                                  <button
                                    onClick={() => handleTestTool(server, tool.name)}
                                    className="btn btn-primary text-[10px] px-3 py-1.5"
                                    style={{ background: 'var(--color-aurora)', color: 'var(--color-void)' }}
                                  >
                                    Execute
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {server.tools.length === 0 && !connected && (
                  <p className="font-mono text-[10px] text-faint text-center py-1 italic">
                    Click connect to discover tools
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tool result footer */}
      {toolResult && (
        <div className="shrink-0 border-t border-line px-4 py-3 flex flex-col gap-2"
          style={{ background: 'var(--color-deepwell)' }}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] text-aurora font-semibold">
              ✓ {toolResult.toolName}
            </span>
            <button
              onClick={() => setToolResult(null)}
              className="interactive font-mono text-[10px] text-faint hover:text-moon"
            >
              Dismiss
            </button>
          </div>
          <pre className="obs-input px-3 py-2 font-mono text-[10px] text-ink overflow-x-auto max-h-32 overflow-y-auto whitespace-pre-wrap">
            {JSON.stringify(toolResult.result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};
