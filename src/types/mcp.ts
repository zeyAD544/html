export interface MCPTool {
  name: string;
  description: string;
  inputSchema?: {
    type?: string;
    properties?: Record<string, any>;
    required?: string[];
  };
  serverName: string;
  serverId: string;
}

export interface MCPResource {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
  serverId: string;
}

export interface MCPServerConfig {
  id: string;
  name: string;
  /** Transport type: 'stdio' spawns a local process, 'http' sends JSON-RPC over HTTP,
   *  'plugin' talks to the in-Studio ZeyAD IDE bridge,
   *  'bridge' connects to a ZeroScript-compatible WebSocket bridge (ws://127.0.0.1:PORT) */
  type: 'stdio' | 'sse' | 'http' | 'websocket' | 'plugin' | 'bridge';
  /** For http/sse/websocket/bridge: the server URL (bridge defaults to ws://127.0.0.1:17613) */
  url?: string;
  /** For stdio: the command to run (e.g. "cmd.exe", "npx", "node") */
  command?: string;
  /** For stdio: args passed to the command (e.g. ["/c", "cd /d %LOCALAPPDATA%\\Roblox && .\\mcp.bat"]) */
  args?: string[];
  /** Optional environment variables for the subprocess */
  env?: Record<string, string>;
  enabled: boolean;
  autoApprove: boolean; // If true, AI can call tools automatically without manual confirmation
  status: 'connected' | 'connecting' | 'disconnected' | 'error';
  errorMessage?: string;
  tools: MCPTool[];
  resources: MCPResource[];
  description?: string;
  preset?: 'roblox' | 'filesystem' | 'github' | 'custom';
}

export interface MCPToolCallRequest {
  id: string;
  toolName: string;
  serverId: string;
  serverName: string;
  arguments: Record<string, any>;
  status: 'pending' | 'approved' | 'rejected' | 'executing' | 'completed' | 'failed';
  result?: any;
  error?: string;
  timestamp: Date;
}
