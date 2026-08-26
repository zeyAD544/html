/**
 * RobloxStudioService — Client-side bridge for Roblox Studio MCP integration.
 * Wraps the MCP bridge connection and provides typed helpers for common
 * Studio operations (inspect, create, modify, execute Luau, etc.).
 */

import { MCPServerConfig } from '../../types/mcp';
import { McpService, getBridgeForServer } from '../mcp/mcpService';

export interface StudioInstance {
  name: string;
  className: string;
  path: string;
  childCount?: number;
}

export interface StudioStatus {
  placeName: string;
  placeId: number;
  gameId: number;
  isPlaying: boolean;
  isEdit: boolean;
  playerCount: number;
  workspaceChildCount: number;
}

export interface ToolCallResult {
  success: boolean;
  result?: any;
  error?: string;
}

/**
 * Find the active Roblox Studio MCP server from the config list.
 */
function findStudioServer(servers: MCPServerConfig[]): MCPServerConfig | undefined {
  return servers.find(
    s => s.enabled && (s.id === 'roblox-mcp' || s.id === 'zeroscript-bridge') && s.status === 'connected'
  );
}

export const RobloxStudioService = {
  /**
   * Check if a Roblox Studio server is connected.
   */
  isConnected(servers: MCPServerConfig[]): boolean {
    const server = findStudioServer(servers);
    return !!server && server.status === 'connected';
  },

  /**
   * Get the active Studio server, or null.
   */
  getServer(servers: MCPServerConfig[]): MCPServerConfig | null {
    return findStudioServer(servers) || null;
  },

  /**
   * Execute a tool call on the connected Studio server.
   */
  async callTool(
    servers: MCPServerConfig[],
    toolName: string,
    args: Record<string, any>
  ): Promise<ToolCallResult> {
    const server = findStudioServer(servers);
    if (!server) {
      return { success: false, error: 'No Roblox Studio server connected' };
    }
    return McpService.executeToolCall(server, toolName, args);
  },

  /**
   * List children of an instance.
   */
  async listChildren(
    servers: MCPServerConfig[],
    path: string = 'game.Workspace',
    depth: number = 1
  ): Promise<StudioInstance[]> {
    const res = await this.callTool(servers, 'list_children', { path, depth });
    if (!res.success || res.result?.error) return [];
    return res.result?.children || [];
  },

  /**
   * Inspect an instance — returns properties, attributes, children.
   */
  async inspectInstance(
    servers: MCPServerConfig[],
    path: string
  ): Promise<Record<string, any> | null> {
    const res = await this.callTool(servers, 'inspect_instance', { path });
    if (!res.success || res.result?.error) return null;
    return res.result;
  },

  /**
   * Execute arbitrary Luau code inside Studio.
   */
  async executeLuau(
    servers: MCPServerConfig[],
    code: string
  ): Promise<{ result?: any; error?: string }> {
    const res = await this.callTool(servers, 'execute_luau', { code });
    if (!res.success) return { error: res.error };
    return res.result || {};
  },

  /**
   * Create a new instance in Studio.
   */
  async createInstance(
    servers: MCPServerConfig[],
    className: string,
    parentPath: string = 'game.Workspace',
    properties: Record<string, any> = {}
  ): Promise<StudioInstance | null> {
    const res = await this.callTool(servers, 'create_instance', {
      className,
      parent: parentPath,
      properties,
    });
    if (!res.success || res.result?.error) return null;
    return res.result;
  },

  /**
   * Modify an existing instance's properties.
   */
  async modifyInstance(
    servers: MCPServerConfig[],
    path: string,
    properties: Record<string, any>
  ): Promise<boolean> {
    const res = await this.callTool(servers, 'modify_instance', { path, properties });
    return res.success && !res.result?.error;
  },

  /**
   * Delete an instance.
   */
  async deleteInstance(
    servers: MCPServerConfig[],
    path: string
  ): Promise<boolean> {
    const res = await this.callTool(servers, 'delete_instance', { path });
    return res.success && !res.result?.error;
  },

  /**
   * Search the game tree by keywords or instance type.
   */
  async searchGameTree(
    servers: MCPServerConfig[],
    keywords: string = '',
    instanceType?: string,
    maxResults: number = 50
  ): Promise<StudioInstance[]> {
    const args: Record<string, any> = { keywords, maxResults };
    if (instanceType) args.instanceType = instanceType;
    const res = await this.callTool(servers, 'search_game_tree', args);
    if (!res.success || res.result?.error) return [];
    return res.result?.results || [];
  },

  /**
   * Get current Studio status.
   */
  async getStatus(servers: MCPServerConfig[]): Promise<StudioStatus | null> {
    const res = await this.callTool(servers, 'get_studio_status', {});
    if (!res.success || res.result?.error) return null;
    return res.result;
  },

  /**
   * Get the current Studio selection.
   */
  async getSelection(servers: MCPServerConfig[]): Promise<StudioInstance[]> {
    const res = await this.callTool(servers, 'get_selection', {});
    if (!res.success || res.result?.error) return [];
    return res.result?.selection || [];
  },

  /**
   * Set the Studio selection.
   */
  async setSelection(
    servers: MCPServerConfig[],
    paths: string[]
  ): Promise<boolean> {
    const res = await this.callTool(servers, 'set_selection', { paths });
    return res.success && !res.result?.error;
  },

  /**
   * Compile a Roblox-aware system prompt injection for the AI.
   * Injects into the system prompt when Studio is connected.
   */
  compileRobloxPrompt(servers: MCPServerConfig[]): string {
    const server = findStudioServer(servers);
    if (!server) return '';

    const toolList = server.tools.map(t =>
      `- **${t.name}**: ${t.description}`
    ).join('\n');

    return `

### Roblox Studio Connected
You have direct access to a running Roblox Studio instance via MCP tools.
Use these tools to inspect, create, modify, and delete instances in the game.

Available Studio Tools:
${toolList}

When working with Roblox/Luau code:
1. Always use modern Luau conventions: \`--!strict\`, \`task.wait()\`, \`game:GetService()\`
2. You can inspect the game tree before writing code to understand the existing structure
3. You can create instances directly in Studio using the create_instance tool
4. You can execute Luau code live in Studio using the execute_luau tool
5. Use dot-notation paths like "game.Workspace.MyPart" to reference instances

Output tool calls as:
\`\`\`mcp_tool_call
{
  "tool": "tool_name",
  "arguments": { ... }
}
\`\`\`
`;
  },
};
