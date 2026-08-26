import { MCPServerConfig, MCPTool } from '../../types/mcp';

const MCP_SERVERS_KEY = 'nova_ide_mcp_servers';
const MCP_PROTOCOL_VERSION = '2025-03-26';
const CLIENT_INFO = { name: 'zeyad-ide', version: '1.0.0' };

const BRIDGE_DEFAULT_URL = 'ws://127.0.0.1:17613';
// How long to wait for the bridge's initial "connected" handshake message.
const BRIDGE_CONNECT_TIMEOUT_MS = 8000;
// How long to wait for a tool call response (matches bridge default of 120s + buffer).
const BRIDGE_TOOL_TIMEOUT_MS = 130000;

function sleep(ms: number) {
  return new Promise(r => setTimeout(r, ms));
}

// ─── ZeroScript Bridge WebSocket Manager ────────────────────────────────────
// One singleton per bridge URL. Keeps a single persistent WebSocket open,
// matches responses to their pending requests by id, and auto-reconnects.
// Speaks the ZeroScript bridge protocol: send JSON, receive JSON.
// ────────────────────────────────────────────────────────────────────────────
interface BridgeMessage {
  type: string;
  id?: number;
  [key: string]: any;
}

interface PendingRequest {
  resolve: (msg: BridgeMessage) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

class ZeroScriptBridgeManager {
  private ws: WebSocket | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  // Last "connected" message payload from the bridge — cached so callers can
  // read tools/status without another round trip.
  private lastStatus: BridgeMessage | null = null;
  private connectPromise: Promise<BridgeMessage> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private url: string;
  // Callbacks notified when status changes (e.g. studio connected/disconnected)
  private statusListeners = new Set<(status: BridgeMessage) => void>();

  constructor(url: string) {
    this.url = url;
  }

  // Open the socket and resolve with the first "connected" message from the
  // bridge. Reuses an in-flight connect if one is already in progress.
  connect(): Promise<BridgeMessage> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.lastStatus) {
      return Promise.resolve(this.lastStatus);
    }
    if (this.connectPromise) return this.connectPromise;

    this.connectPromise = new Promise((resolve, reject) => {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      try {
        this.ws = new WebSocket(this.url);
      } catch (e: any) {
        this.connectPromise = null;
        reject(new Error(`Could not open WebSocket to bridge: ${e.message}`));
        return;
      }

      const timeout = setTimeout(() => {
        this.connectPromise = null;
        this.ws?.close();
        reject(new Error(
          `Bridge at ${this.url} did not respond within ${BRIDGE_CONNECT_TIMEOUT_MS / 1000}s. ` +
          'Make sure bridge-start.bat is running (double-click it from the project folder).'
        ));
      }, BRIDGE_CONNECT_TIMEOUT_MS);

      this.ws.onmessage = (ev) => {
        let msg: BridgeMessage;
        try { msg = JSON.parse(ev.data as string); } catch { return; }
        this._dispatch(msg);
        // The bridge sends a "connected" message immediately on connect with
        // the full tool list and Studio status.
        if (msg.type === 'connected') {
          this.lastStatus = msg;
          clearTimeout(timeout);
          this.connectPromise = null;
          // Switch to the persistent message handler.
          this.ws!.onmessage = (e) => {
            let m: BridgeMessage;
            try { m = JSON.parse(e.data as string); } catch { return; }
            this._dispatch(m);
          };
          this._notifyListeners(msg);
          resolve(msg);
        }
      };

      this.ws.onerror = () => {
        clearTimeout(timeout);
        this.connectPromise = null;
        this._failAll('Bridge WebSocket error');
      };

      this.ws.onclose = () => {
        clearTimeout(timeout);
        this.connectPromise = null;
        this.lastStatus = null;
        this._failAll('Bridge connection closed');
        // Notify listeners that the bridge is down so the UI can update immediately.
        this._notifyListeners({ type: 'disconnected' });
        // Schedule a quiet reconnect so status listeners can be notified when back.
        this.reconnectTimer = setTimeout(() => this._silentReconnect(), 3000);
      };
    });

    return this.connectPromise;
  }

  private _silentReconnect() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    this.connect().then(msg => this._notifyListeners(msg)).catch(() => {
      // Will retry via the onclose handler.
    });
  }

  private _dispatch(msg: BridgeMessage) {
    if (msg.id == null) {
      // Unsolicited message — update cached status if it's a status push.
      if (msg.type === 'connected') {
        this.lastStatus = msg;
        this._notifyListeners(msg);
      }
      return;
    }
    const p = this.pending.get(msg.id);
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(msg.id);
    p.resolve(msg);
  }

  private _failAll(reason: string) {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error(reason));
    }
    this.pending.clear();
  }

  private _notifyListeners(msg: BridgeMessage) {
    for (const cb of this.statusListeners) {
      try { cb(msg); } catch { /* ignore */ }
    }
  }

  // Send a message and wait for the matching response.
  send(payload: Record<string, any>, timeoutMs = 15000): Promise<BridgeMessage> {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('Bridge is not connected'));
        return;
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Bridge request timed out after ${timeoutMs / 1000}s`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ ...payload, id }));
      } catch (e: any) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new Error(`Bridge send failed: ${e.message}`));
      }
    });
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this._failAll('Disconnected by user');
    this.lastStatus = null;
    this.ws?.close();
    this.ws = null;
    this.connectPromise = null;
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  getCachedStatus(): BridgeMessage | null {
    return this.lastStatus;
  }

  onStatusChange(cb: (status: BridgeMessage) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }
}

// Registry: one manager per bridge URL (typically just one at 17613).
const _bridgeManagers = new Map<string, ZeroScriptBridgeManager>();

function getBridgeManager(url: string): ZeroScriptBridgeManager {
  const key = url.toLowerCase();
  if (!_bridgeManagers.has(key)) {
    _bridgeManagers.set(key, new ZeroScriptBridgeManager(url));
  }
  return _bridgeManagers.get(key)!;
}

/** Public: get the bridge manager for a server config (creates one if needed). */
export function getBridgeForServer(server: MCPServerConfig): ZeroScriptBridgeManager {
  const url = server.url || BRIDGE_DEFAULT_URL;
  return getBridgeManager(url);
}

async function fetchRpc(
  url: string,
  payload: any,
  sessionId?: string | null,
  timeoutMs = 12000
): Promise<{ data: any; session: string | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    };
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    const newSession = response.headers.get('mcp-session-id') || sessionId || null;

    if (!response.ok && payload.method !== 'notifications/initialized') {
      throw new Error(`HTTP ${response.status}: ${response.statusText || 'request failed'}`);
    }

    const contentType = response.headers.get('content-type') || '';
    let data: any = null;

    if (contentType.includes('text/event-stream')) {
      const raw = await response.text();
      const frames = raw.split('\n').filter(l => l.startsWith('data:'));
      for (let i = frames.length - 1; i >= 0; i--) {
        try {
          const parsed = JSON.parse(frames[i].slice(5).trim());
          if (!payload.id || parsed.id === undefined || parsed.id === payload.id) {
            data = parsed;
            break;
          }
        } catch {
          continue;
        }
      }
      if (!data && !response.ok) {
        throw new Error(`HTTP ${response.status}: server returned an unreadable SSE stream.`);
      }
    } else if (response.status !== 202) {
      data = await response.json();
    }

    return { data, session: newSession };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Default MCP server presets.
 * The Roblox Studio preset uses stdio transport — it spawns cmd.exe which runs
 * the official Roblox MCP batch file at %LOCALAPPDATA%\Roblox\mcp.bat.
 */
export const DEFAULT_MCP_SERVERS: MCPServerConfig[] = [
  {
    id: 'zeroscript-bridge',
    name: 'Roblox Studio Bridge',
    type: 'bridge',
    url: BRIDGE_DEFAULT_URL,
    enabled: true,
    autoApprove: false,
    status: 'disconnected',
    description: 'Connects to the local Python bridge (bridge-start.bat) — routes all Roblox Studio MCP tools over a persistent WebSocket on ws://127.0.0.1:17613.',
    preset: 'roblox',
    tools: [],
    resources: []
  },
  {
    id: 'roblox-mcp',
    name: 'Roblox_Studio',
    type: 'plugin',
    enabled: false,
    autoApprove: false,
    status: 'disconnected',
    description: 'Direct bridge to Roblox Studio via the ZeyAD IDE plugin — no subprocess, commands run natively inside Studio.',
    preset: 'roblox',
    tools: [],
    resources: []
  },
  {
    id: 'filesystem-mcp',
    name: 'Local Filesystem MCP',
    type: 'http',
    url: 'http://localhost:3002/mcp',
    enabled: false,
    autoApprove: true,
    status: 'disconnected',
    description: 'File system operations for reading, searching, and batch modifying project files.',
    preset: 'filesystem',
    tools: [],
    resources: []
  }
];

export const McpService = {
  getServers(): MCPServerConfig[] {
    try {
      const data = localStorage.getItem(MCP_SERVERS_KEY);
      if (!data) return DEFAULT_MCP_SERVERS;
      const parsed = JSON.parse(data);
      // Ensure defaults are present
      const serverMap = new Map<string, MCPServerConfig>();
      for (const s of DEFAULT_MCP_SERVERS) serverMap.set(s.id, s);
      for (const s of parsed) serverMap.set(s.id, s);
      // Heal legacy Roblox entries: the old "cmd /c mcp.bat" stdio form never
      // worked reliably — upgrade anything referencing it to the direct plugin.
      return Array.from(serverMap.values()).map(s => {
        if (s.id === 'roblox-mcp' && s.type !== 'plugin') {
          return { ...s, type: 'plugin' as const, command: undefined, args: undefined };
        }
        // Ensure bridge servers always have a url set.
        if (s.id === 'zeroscript-bridge' && s.type === 'bridge' && !s.url) {
          return { ...s, url: BRIDGE_DEFAULT_URL };
        }
        if (s.type !== 'stdio') return s;
        const joined = [s.command, ...(s.args || [])].join(' ').toLowerCase();
        if (!joined.includes('mcp.bat')) return s;
        return { ...s, type: 'plugin' as const, command: undefined, args: undefined };
      });
    } catch {
      return DEFAULT_MCP_SERVERS;
    }
  },

  saveServers(servers: MCPServerConfig[]): void {
    try {
      localStorage.setItem(MCP_SERVERS_KEY, JSON.stringify(servers));
    } catch (e) {
      console.error('Failed to save MCP servers', e);
    }
  },

  /**
   * Connect to an MCP server.
   *  - stdio servers: POST /api/mcp/start → Vite backend spawns the child process
   *  - http servers: POST to the server URL with JSON-RPC tools/list
   */
  async connectServer(server: MCPServerConfig): Promise<{ success: boolean; tools: MCPTool[]; error?: string }> {
    try {
      // ── ZeroScript WebSocket bridge ──────────────────────────────────────
      if (server.type === 'bridge') {
        const mgr = getBridgeForServer(server);
        // Disconnect any stale socket before reconnecting so we always get a
        // fresh "connected" handshake with the current tool list.
        if (!mgr.isConnected()) {
          mgr.disconnect();
        }
        const status = await mgr.connect();
        // The bridge "connected" message contains the full tool list.
        const rawTools: any[] = status.tools || [];
        const tools: MCPTool[] = rawTools.map((t: any) => ({
          name: t.name,
          description: t.description || '',
          inputSchema: t.inputSchema || { type: 'object', properties: {} },
          serverName: server.name,
          serverId: server.id
        }));
        const studioConnected: boolean | null = status.studio ?? null;
        const studioApp: boolean | null = status.studio_app ?? null;
        const extraWarning = tools.length === 0
          ? (studioApp === false
              ? 'Bridge connected — but no tools available. Open Roblox Studio and enable its MCP server (Assistant Settings → MCP Servers → "Enable Studio as MCP server").'
              : 'Bridge connected — 0 tools reported. Studio may still be loading; try again in a few seconds.')
          : (!studioConnected && studioApp === true
              ? `${tools.length} tools loaded. Studio is open but no place is loaded yet — open a place to use Studio tools.`
              : undefined);
        return { success: true, tools, error: extraWarning };
      }

      if (server.type === 'plugin') {
        // Direct Studio bridge: the ZeyAD IDE plugin inside Roblox Studio
        // heartbeats the dev server with its tool manifest.
        const response = await fetch(`/api/studio/status?server=${encodeURIComponent(server.name)}`);
        const data = await response.json();
        if (!data.online) {
          return {
            success: false,
            tools: [],
            error: 'Studio plugin not reachable. Checklist: 1) Roblox Studio is open, 2) Plugins tab → "ZeyAD IDE" button is ON, 3) dev server running (npm run dev), 4) Output window shows "[ZeyAD IDE] Connected to IDE at …". Then hit Connect again.'
          };
        }
        const tools: MCPTool[] = (data.tools || []).map((t: any) => ({
          name: t.name,
          description: t.description || '',
          inputSchema: { type: 'object', properties: t.params || {} },
          serverName: server.name,
          serverId: server.id
        }));
        return { success: true, tools };
      }

      if (server.type === 'stdio') {
        // Call the Vite dev server backend that spawns the real process
        const response = await fetch('/api/mcp/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serverName: server.name,
            command: server.command,
            args: server.args || [],
            env: server.env || {}
          })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          return { success: false, tools: [], error: data.error || 'Failed to start MCP process.' };
        }

        const tools: MCPTool[] = (data.tools || []).map((t: any) => ({
          name: t.name,
          description: t.description || '',
          inputSchema: t.inputSchema,
          serverName: server.name,
          serverId: server.id
        }));

        return { success: true, tools };
      }

      // HTTP / SSE / streamable transport — full MCP handshake:
      // 1) initialize  2) notifications/initialized  3) tools/list (session-aware)
      const initRes = await fetchRpc(server.url!, {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: CLIENT_INFO
        }
      });

      const initData = initRes.data;
      if (!initData || initData.error || !initData.result) {
        const detail = initData?.error?.message || 'server did not answer the initialize handshake.';
        throw new Error(`Handshake failed — ${detail}`);
      }
      const serverInfo = initData.result.serverInfo ? ` (${initData.result.serverInfo.name} v${initData.result.serverInfo.version})` : '';

      await sleep(50);
      await fetchRpc(
        server.url!,
        { jsonrpc: '2.0', method: 'notifications/initialized', params: {} },
        initRes.session,
        6000
      ).catch(() => undefined);

      const listRes = await fetchRpc(
        server.url!,
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        initRes.session
      );

      if (!listRes.data || listRes.data.error) {
        throw new Error(listRes.data?.error?.message || 'Connected, but tools/list returned no result.');
      }

      const tools: MCPTool[] = (listRes.data.result?.tools || []).map((t: any) => ({
        name: t.name,
        description: t.description || '',
        inputSchema: t.inputSchema,
        serverName: server.name,
        serverId: server.id
      }));

      return { success: true, tools, error: tools.length === 0 && serverInfo ? `No tools exposed by ${serverInfo}` : undefined };
    } catch (err: any) {
      return {
        success: false,
        tools: [],
        error: err.message || 'Connection failed. Make sure the MCP server/process is available.'
      };
    }
  },

  /**
   * Disconnect / stop a running MCP server.
   * Only relevant for stdio servers where we spawned a child process.
   */
  async disconnectServer(server: MCPServerConfig): Promise<void> {
    if (server.type === 'bridge') {
      getBridgeForServer(server).disconnect();
      return;
    }
    if (server.type === 'stdio') {
      try {
        await fetch('/api/mcp/stop', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ serverName: server.name })
        });
      } catch (e) {
        console.warn('Failed to stop MCP process:', e);
      }
    }
  },

  /**
   * Execute an MCP tool call.
   *  - stdio servers: POST /api/mcp/call → forwarded to the child process stdin
   *  - http servers: POST JSON-RPC tools/call to the server URL
   */
  async executeToolCall(
    server: MCPServerConfig,
    toolName: string,
    args: Record<string, any>
  ): Promise<{ success: boolean; result?: any; error?: string }> {
    try {
      // ── ZeroScript WebSocket bridge ──────────────────────────────────────
      if (server.type === 'bridge') {
        const mgr = getBridgeForServer(server);
        // Reconnect if the socket dropped.
        if (!mgr.isConnected()) {
          await mgr.connect();
        }
        const response = await mgr.send(
          { type: 'call_tool', name: toolName, arguments: args, timeout: BRIDGE_TOOL_TIMEOUT_MS },
          BRIDGE_TOOL_TIMEOUT_MS + 5000
        );
        if (!response.ok) {
          return { success: false, error: response.error || 'Tool call failed.' };
        }
        // Bridge returns { ok: true, text: "...", images: [...] }
        let result: any = response.text ?? '';
        // Attempt to parse JSON results so callers get a structured object.
        if (typeof result === 'string' && result.length > 0 && /^[[{]/.test(result.trim())) {
          try { result = JSON.parse(result); } catch { /* keep raw string */ }
        }
        if (response.images && response.images.length > 0) {
          result = { text: result, images: response.images };
        }
        return { success: true, result };
      }

      if (server.type === 'plugin') {
        const response = await fetch('/api/studio/exec', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ server: server.name, tool: toolName, args, timeoutMs: 300000 })
        });
        const data = await response.json();
        if (!response.ok || !data.success) {
          return { success: false, error: data.error || 'Studio bridge call failed.' };
        }
        let result = data.result;
        if (typeof result === 'string' && result.length > 0 && /^[[{]/.test(result.trim())) {
          try { result = JSON.parse(result); } catch { /* keep raw string */ }
        }
        return { success: true, result };
      }

      if (server.type === 'stdio') {
        const response = await fetch('/api/mcp/call', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serverName: server.name,
            toolName,
            arguments: args
          })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          return { success: false, error: data.error || 'Tool call failed.' };
        }

        return { success: true, result: data.result };
      }

      // HTTP transport — handshake per call (sessions are not persisted between calls)
      const initRes = await fetchRpc(server.url!, {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO }
      });
      if (!initRes.data || initRes.data.error) {
        throw new Error(initRes.data?.error?.message || 'Server did not answer the initialize handshake.');
      }

      await sleep(50);
      await fetchRpc(
        server.url!,
        { jsonrpc: '2.0', method: 'notifications/initialized', params: {} },
        initRes.session,
        6000
      ).catch(() => undefined);

      const callId = Math.floor(Math.random() * 1e9);
      const callRes = await fetchRpc(
        server.url!,
        {
          jsonrpc: '2.0',
          id: callId,
          method: 'tools/call',
          params: { name: toolName, arguments: args }
        },
        initRes.session,
        30000
      );

      if (!callRes.data || callRes.data.error) {
        throw new Error(callRes.data?.error?.message || 'MCP tool returned no result.');
      }

      return { success: true, result: callRes.data.result };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Failed to call MCP tool.'
      };
    }
  },

  /**
   * Check the live status of all running stdio MCP processes on the backend.
   */
  async getRunningStatus(): Promise<any> {
    try {
      const res = await fetch('/api/mcp/status');
      return await res.json();
    } catch {
      return { runningServers: [] };
    }
  },

  /**
   * Compile active MCP tools into AI system prompt injection.
   */
  compileMcpPrompt(servers: MCPServerConfig[]): string {
    const enabledServers = servers.filter(s => s.enabled);
    const allTools: MCPTool[] = enabledServers.flatMap(s => s.tools);

    if (allTools.length === 0) return '';

<<<<<<< HEAD
    // Check if any Roblox Studio server is connected
    const hasRoblox = enabledServers.some(s =>
      s.id === 'roblox-mcp' || s.id === 'zeroscript-bridge' || s.preset === 'roblox'
    );

=======
>>>>>>> 1c1b5cce86c23c348ba4ac9db74ef86d235e944e
    let prompt = `\n\n### Model Context Protocol (MCP) Active Tools:\nYou have permission to interact with external systems and environments via connected MCP Servers (such as Roblox Studio MCP).
When you need to use an MCP tool, output a specialized JSON tool call block formatted as:
\`\`\`mcp_tool_call
{
  "tool": "tool_name",
  "arguments": { ... }
}
\`\`\`

Available Tools:`;

    for (const tool of allTools) {
      prompt += `\n- **${tool.name}** (Server: ${tool.serverName}): ${tool.description}\n  Parameters: ${JSON.stringify(tool.inputSchema?.properties || {})}`;
    }

<<<<<<< HEAD
    // Roblox-specific guidance when Studio is connected
    if (hasRoblox) {
      prompt += `

### Roblox Studio Connected
You have direct access to a running Roblox Studio instance. Use Studio tools to:
1. **Inspect the game tree** before writing code — understand existing structure first
2. **Create instances** directly in Studio (Parts, Models, Scripts, etc.)
3. **Execute Luau code** live in Studio to test ideas
4. **Search** for instances by name or type

When writing Roblox/Luau code:
- Use modern conventions: \`--!strict\`, \`task.wait()\`, \`game:GetService()\`, \`Instance.new()\`
- Reference instances with dot-notation: \`game.Workspace.MyPart\`
- Set Parent LAST when creating instances (performance)
- Use pcall for anything that can fail (DataStore, HTTP, findFirstChild chains)`;
    }

=======
>>>>>>> 1c1b5cce86c23c348ba4ac9db74ef86d235e944e
    return prompt;
  }
};

function stripFences(text: string): string {
  const fence = text.match(/```(?:json|jsonc)?\s*([\s\S]*?)```/i);
  return (fence ? fence[1] : text).trim();
}

function extractJsonBlock(text: string): any {
  const cleaned = stripFences(text);
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstArray = cleaned.indexOf('[');
    const firstObj = cleaned.indexOf('{');
    const start = firstArray === -1 ? firstObj
      : firstObj === -1 ? firstArray
      : Math.min(firstArray, firstObj);
    if (start === -1) throw new Error('No JSON found in the response.');
    const lastArray = cleaned.lastIndexOf(']');
    const lastObj = cleaned.lastIndexOf('}');
    const end = Math.max(lastArray, lastObj);
    if (end <= start) throw new Error('JSON in the response is incomplete.');
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

export const MCP_AI_CONFIG_PROMPT = `You convert Model Context Protocol (MCP) server configurations into the exact format used by ZeyAD IDE.

Accept ANY input format: Claude Desktop ("mcpServers" object), Cursor, VS Code (mcp.json), Windsurf, or a single server object. Fix typos in keys, expand environment variable placeholders, and normalize transport types.

Output rules:
- Reply with ONLY a JSON array — no prose, no markdown fences.
- Each element is one server object with EXACTLY these keys:
  "name": short unique display name (string, required)
  "type": "stdio" | "http" | "sse" | "websocket" (required)
  For stdio servers: "command" (string), "args" (array of strings), optional "env" (object of strings)
  For remote servers: "url" (full endpoint URL string)
  Optional: "description" (one sentence)
- On Windows prefer stdio commands like {"command":"cmd.exe","args":["/c","npx","-y","<package>"]} over bare npx.
- If a field cannot be determined, omit it. Never invent URLs.
- If the input contains no usable server definition, output []`;

export function repairWindowsStdioCommand(
  command: string,
  args: string[]
): { command: string; args: string[] } {
  if (!command) return { command, args };
  const lower = command.toLowerCase();

  // A .bat/.cmd can't be spawned directly on Windows — wrap it with cmd.exe.
  if (/\.bat$|\.cmd$/.test(lower)) {
    return {
      command: 'cmd.exe',
      args: ['/d', '/s', '/c', [command, ...args].join(' ')]
    };
  }

  if (lower === 'cmd' || lower === 'cmd.exe') {
    let fixed = [...args];

    // Bare "c" token is a mangled "/c" switch.
    if (fixed.length > 0 && /^c$/i.test(fixed[0])) fixed[0] = '/c';

    // cmd.exe needs a /C or /K switch to run anything.
    if (!fixed.some(a => /^\/(c|k|s)$/i.test(a))) fixed.unshift('/d', '/s', '/c');

    // Stray leading backslash after "cd X &&" makes "\file.bat" a drive-root path.
    fixed = fixed.map(a => a.replace(/&&\s+\\(?=[\w.])/g, '&& '));

    return { command, args: fixed };
  }

  return { command, args };
}

export const McpConfigParser = {
  /**
   * Parse raw JSON (any common MCP config format) into normalized server configs.
   */
  parse(text: string): { servers: MCPServerConfig[]; error?: string } {
    let parsed: any;
    try {
      parsed = extractJsonBlock(text);
    } catch (e: any) {
      return { servers: [], error: e.message || 'Invalid JSON.' };
    }

    let rawList: any[] = [];
    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const wrapper = parsed.mcpServers || parsed.servers || parsed.mcp_servers;
      if (wrapper && typeof wrapper === 'object' && !Array.isArray(wrapper)) {
        rawList = Object.entries(wrapper).map(([key, val]: [string, any]) => ({ name: key, ...val }));
      } else if (Array.isArray(wrapper)) {
        rawList = wrapper;
      } else {
        rawList = [parsed];
      }
    }

    const servers: MCPServerConfig[] = [];
    for (const raw of rawList) {
      if (!raw || typeof raw !== 'object') continue;
      const cfg = raw.config && typeof raw.config === 'object' ? raw.config : raw;
      const name = String(raw.name || raw.serverName || cfg.name || '').trim();
      if (!name) continue;

      const url = String(cfg.url || cfg.endpoint || raw.url || '').trim();
      const command = String(cfg.command || raw.command || '').trim();
      const typeRaw = String(cfg.type || raw.type || (url ? 'http' : 'stdio')).toLowerCase();
      const type: MCPServerConfig['type'] =
        typeRaw === 'sse' || typeRaw === 'streamable-http'
          ? 'http'
          : ['http', 'websocket'].includes(typeRaw) && url
          ? (typeRaw as MCPServerConfig['type'])
          : 'stdio';

      if (type === 'stdio' && !command) continue;
      if (type !== 'stdio' && !url) continue;

      const argsRaw = cfg.args ?? raw.args ?? [];
      const envRaw = cfg.env ?? raw.env ?? {};

      const stdio =
        type === 'stdio'
          ? repairWindowsStdioCommand(
              command,
              Array.isArray(argsRaw) ? argsRaw.map(String).filter(Boolean) : []
            )
          : null;

      servers.push({
        id: 'mcp_' + Math.random().toString(36).substring(2, 9),
        name,
        type,
        ...(type === 'stdio'
          ? {
              command: stdio!.command,
              args: stdio!.args,
              env: envRaw && typeof envRaw === 'object' ? Object.fromEntries(Object.entries(envRaw).map(([k, v]) => [k, String(v)])) : undefined
            }
          : { url }),
        enabled: true,
        autoApprove: false,
        status: 'disconnected',
        description: String(raw.description || cfg.description || '').trim() || undefined,
        preset: 'custom',
        tools: [],
        resources: []
      });
    }

    if (servers.length === 0) {
      return { servers: [], error: 'No valid server definitions found. Each needs a name plus a command or URL.' };
    }
    return { servers };
  }
};
