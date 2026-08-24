import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { spawn, ChildProcess } from 'child_process'
import bodyParser from 'body-parser'

// In-memory registry of running MCP stdio child processes
interface ActiveMcpProcess {
  process: ChildProcess;
  buffer: string;
  pendingRequests: Map<number | string, { resolve: (val: any) => void; reject: (err: any) => void }>;
  reqIdCounter: number;
  config: { command: string; args: string[]; env?: Record<string, string> };
  tools: any[];
}

const activeMcpProcesses = new Map<string, ActiveMcpProcess>();

function expandEnvVars(str: string): string {
  return str.replace(/%([^%]+)%/g, (_, n) => process.env[n] || '');
}

// Repair common Windows stdio config mistakes (mirrors repairWindowsStdioCommand in mcpService.ts).
function repairWindowsSpawn(command: string, args: string[]): { command: string; args: string[] } {
  if (!command) return { command, args };
  const lower = command.toLowerCase();

  if (/\.bat$|\.cmd$/.test(lower)) {
    return { command: 'cmd.exe', args: ['/d', '/s', '/c', [command, ...args].join(' ')] };
  }

  if (lower === 'cmd' || lower === 'cmd.exe') {
    let fixed = [...args];
    if (fixed.length > 0 && /^c$/i.test(fixed[0])) fixed[0] = '/c';
    if (!fixed.some(a => /^\/(c|k|s)$/i.test(a))) fixed.unshift('/d', '/s', '/c');
    fixed = fixed.map(a => a.replace(/&&\s+\\(?=[\w.])/g, '&& '));
    return { command, args: fixed };
  }

  return { command, args };
}

function mcpStdioPlugin(): Plugin {
  return {
    name: 'vite-plugin-mcp-stdio-bridge',
    configureServer(server) {
      server.middlewares.use(bodyParser.json());

      // Endpoint: Start MCP server subprocess (e.g. cmd.exe /c cd /d %LOCALAPPDATA%\Roblox && .\mcp.bat)
      server.middlewares.use('/api/mcp/start', async (req: any, res: any) => {
        if (req.method !== 'POST') return res.end();

        const { serverName, command, args = [], env = {} } = req.body || {};
        if (!serverName || !command) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'serverName and command are required' }));
        }

        try {
          // Kill existing process if running
          if (activeMcpProcesses.has(serverName)) {
            const existing = activeMcpProcesses.get(serverName);
            existing?.process.kill();
            activeMcpProcesses.delete(serverName);
          }

          // Expand environment variables in command & args, then repair Windows quirks
          const expanded = repairWindowsSpawn(
            expandEnvVars(command),
            args.map((a: string) => expandEnvVars(a))
          );
          const expandedCommand = expanded.command;
          const expandedArgs = expanded.args;

          console.log(`[MCP Bridge] Spawning ${serverName}:`, expandedCommand, expandedArgs);

          const child = spawn(expandedCommand, expandedArgs, {
            shell: true,
            stdio: ['pipe', 'pipe', 'pipe'],
            env: { ...process.env, ...env }
          });

          const mcpEntry: ActiveMcpProcess = {
            process: child,
            buffer: '',
            pendingRequests: new Map(),
            reqIdCounter: 1,
            config: { command, args, env },
            tools: []
          };

          activeMcpProcesses.set(serverName, mcpEntry);

          let stderrTail = '';
          let exitedDuringHandshake = false;

          // Handle stdout (JSON-RPC 2.0 lines)
          child.stdout?.on('data', (chunk: Buffer) => {
            mcpEntry.buffer += chunk.toString('utf-8');
            const lines = mcpEntry.buffer.split('\n');
            mcpEntry.buffer = lines.pop() || '';

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              try {
                const msg = JSON.parse(trimmed);
                console.log(`[MCP Bridge <- ${serverName}]`, trimmed.substring(0, 150));
                if (msg.id !== undefined && mcpEntry.pendingRequests.has(msg.id)) {
                  const handler = mcpEntry.pendingRequests.get(msg.id);
                  mcpEntry.pendingRequests.delete(msg.id);
                  if (msg.error) {
                    handler?.reject(new Error(msg.error.message || 'MCP JSON-RPC Error'));
                  } else {
                    handler?.resolve(msg.result);
                  }
                }
              } catch {
                // Ignore non-JSON log lines from stdio
              }
            }
          });

          child.stderr?.on('data', (chunk: Buffer) => {
            const text = chunk.toString('utf-8');
            console.error(`[MCP Bridge ${serverName} STDERR]:`, text);
            stderrTail = (stderrTail + text).slice(-800);
          });

          child.on('exit', (code) => {
            console.log(`[MCP Bridge] ${serverName} process exited with code ${code}`);
            exitedDuringHandshake = true;
            for (const [, p] of mcpEntry.pendingRequests) p.reject(new Error(`Process exited (code ${code}).`));
            mcpEntry.pendingRequests.clear();
            activeMcpProcesses.delete(serverName);
          });

          // Helper to send JSON-RPC message and wait for response
          const sendRpc = (method: string, params: any = {}): Promise<any> => {
            return new Promise((resolve, reject) => {
              const id = mcpEntry.reqIdCounter++;
              const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';
              
              const timeout = setTimeout(() => {
                mcpEntry.pendingRequests.delete(id);
                reject(new Error(`MCP request timeout for method: ${method}`));
              }, 15000);

              mcpEntry.pendingRequests.set(id, {
                resolve: (val) => { clearTimeout(timeout); resolve(val); },
                reject: (err) => { clearTimeout(timeout); reject(err); }
              });

              child.stdin?.write(payload);
            });
          };

          // Step 1: Initialize handshake — the connection is only real if this succeeds
          let initOk = false;
          try {
            await sendRpc('initialize', {
              protocolVersion: '2024-11-05',
              capabilities: {},
              clientInfo: { name: 'zeyad-ide', version: '1.0.0' }
            });
            initOk = true;
          } catch (e: any) {
            console.warn(`[MCP Bridge] ${serverName} initialize failed:`, e.message);
          }

          // Step 2: Send initialized notification
          if (initOk) {
            child.stdin?.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }) + '\n');
          }

          // Step 3: Fetch real live tools
          let liveTools: any[] = [];
          let toolsWarning: string | undefined;
          if (initOk) {
            const toolsResult = await sendRpc('tools/list', {}).catch((e) => {
              toolsWarning = `Connected, but tools/list failed: ${e.message}`;
              return { tools: [] };
            });
            liveTools = toolsResult?.tools || [];
          }

          // A connection is only reported as made when the process is alive AND answered initialize.
          if (!initOk || exitedDuringHandshake || !child.pid || child.exitCode !== null) {
            const reason = exitedDuringHandshake || child.exitCode !== null
              ? 'The process started and immediately exited.'
              : 'The process never answered the MCP initialize handshake.';
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({
              success: false,
              error: `${reason}${stderrTail ? `\nServer output:\n${stderrTail.trim()}` : ''}`
            }));
          }

          mcpEntry.tools = liveTools;

          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({
            success: true,
            status: 'connected',
            serverName,
            pid: child.pid,
            warning: toolsWarning,
            tools: liveTools
          }));
        } catch (err: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message || 'Failed to spawn MCP process' }));
        }
      });

      // Endpoint: Call tool on MCP subprocess
      server.middlewares.use('/api/mcp/call', async (req: any, res: any) => {
        if (req.method !== 'POST') return res.end();

        const { serverName, toolName, arguments: toolArgs = {} } = req.body || {};
        const mcpEntry = activeMcpProcesses.get(serverName);

        if (!mcpEntry || !mcpEntry.process) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify({ error: `MCP Server "${serverName}" is not running.` }));
        }

        try {
          const id = mcpEntry.reqIdCounter++;
          const payload = JSON.stringify({
            jsonrpc: '2.0',
            id,
            method: 'tools/call',
            params: { name: toolName, arguments: toolArgs }
          }) + '\n';

          const resultPromise = new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
              mcpEntry.pendingRequests.delete(id);
              reject(new Error(`MCP Tool call timeout for: ${toolName}`));
            }, 30000);

            mcpEntry.pendingRequests.set(id, {
              resolve: (val) => { clearTimeout(timeout); resolve(val); },
              reject: (err) => { clearTimeout(timeout); reject(err); }
            });

            mcpEntry.process.stdin?.write(payload);
          });

          const result = await resultPromise;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, result }));
        } catch (err: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message || 'Failed to execute tool' }));
        }
      });

      // Endpoint: Stop MCP server
      server.middlewares.use('/api/mcp/stop', (req: any, res: any) => {
        const { serverName } = req.body || {};
        if (activeMcpProcesses.has(serverName)) {
          const entry = activeMcpProcesses.get(serverName);
          entry?.process.kill();
          activeMcpProcesses.delete(serverName);
        }
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: true }));
      });

      // Endpoint: Get list of active servers
      server.middlewares.use('/api/mcp/status', (_req: any, res: any) => {
        const list = Array.from(activeMcpProcesses.entries()).map(([name, entry]) => ({
          name,
          pid: entry.process.pid,
          toolsCount: entry.tools.length,
          tools: entry.tools,
          config: entry.config
        }));
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ runningServers: list }));
      });

      // ============================================================
      // Roblox Studio DIRECT bridge — the in-Studio ZeyAD IDE plugin
      // polls these endpoints; no subprocess required.
      // ============================================================
      interface StudioJob { id: number; server: string; tool: string; args: any; createdAt: number }
      const studioQueues = new Map<string, StudioJob[]>();
      const studioResults = new Map<number, { status: 'pending' | 'done' | 'error'; result?: any; error?: string }>();
      const studioHeartbeats = new Map<string, { lastSeen: number; version: string; tools: any[] }>();
      let studioJobId = 1;

      const sleepMs = (ms: number) => new Promise(r => setTimeout(r, ms));

      function pruneStudioResults() {
        const cutoff = Date.now() - 10 * 60 * 1000;
        studioResults.forEach((entry, id) => {
          if (entry.status !== 'pending' && (entry as any).at < cutoff) studioResults.delete(id);
        });
      }

      // IDE → enqueue a tool call and long-poll for the plugin's result
      server.middlewares.use('/api/studio/exec', async (req: any, res: any) => {
        if (req.method !== 'POST') return res.end();
        const { server: srvName, tool, args = {}, timeoutMs = 120000 } = req.body || {};
        if (!srvName || !tool) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ success: false, error: 'server and tool are required' }));
        }
        const jobId = studioJobId++;
        studioResults.set(jobId, { status: 'pending' });
        const queue = studioQueues.get(srvName) || [];
        queue.push({ id: jobId, server: srvName, tool, args, createdAt: Date.now() });
        studioQueues.set(srvName, queue);

        const deadline = Date.now() + Math.min(timeoutMs, 600000);
        while (Date.now() < deadline) {
          const entry = studioResults.get(jobId);
          if (entry && entry.status !== 'pending') {
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(
              entry.status === 'done'
                ? { success: true, result: entry.result }
                : { success: false, error: entry.error || 'Tool failed inside Studio.' }
            ));
          }
          await sleepMs(100);
        }
        studioResults.delete(jobId);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, error: `Timed out after ${Math.round(timeoutMs / 1000)}s — is Roblox Studio running with the ZeyAD IDE bridge plugin enabled?` }));
      });

      // Plugin → long-poll for the next queued job
      server.middlewares.use('/api/studio/poll', async (req: any, res: any) => {
        const url = new URL(req.url, 'http://localhost');
        const srvName = url.searchParams.get('server') || '';
        const waitMs = Math.min(parseInt(url.searchParams.get('wait') || '20000', 10) || 20000, 25000);
        const deadline = Date.now() + waitMs;
        while (Date.now() <= deadline) {
          const queue = studioQueues.get(srvName);
          const job = queue?.shift();
          if (job) {
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ jobId: job.id, tool: job.tool, args: job.args }));
          }
          await sleepMs(150);
        }
        res.statusCode = 204;
        res.end();
      });

      // Plugin → post back a job result
      server.middlewares.use('/api/studio/done', (req: any, res: any) => {
        const { jobId, ok, result, error } = req.body || {};
        if (typeof jobId !== 'number') {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'jobId required' }));
        }
        const entry: any = ok
          ? { status: 'done', result }
          : { status: 'error', error: error || 'Unknown plugin error' };
        entry.at = Date.now();
        studioResults.set(jobId, entry);
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true }));
      });

      // Plugin → heartbeat with its supported tool manifest
      server.middlewares.use('/api/studio/heartbeat', (req: any, res: any) => {
        const { server: srvName, version = '0', tools = [] } = req.body || {};
        if (!srvName) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'server required' }));
        }
        studioHeartbeats.set(srvName, { lastSeen: Date.now(), version, tools });
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true }));
      });

      // IDE → check whether the plugin is alive and get its tools
      server.middlewares.use('/api/studio/status', (req: any, res: any) => {
        const url = new URL(req.url, 'http://localhost');
        const srvName = url.searchParams.get('server') || '';
        const hb = studioHeartbeats.get(srvName);
        if (!hb || Date.now() - hb.lastSeen > 15000) {
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify({ online: false }));
        }
        pruneStudioResults();
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ online: true, version: hb.version, tools: hb.tools }));
      });
    }
  };
}

import { authAndAdminPlugin } from './server/apiPlugin.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    mcpStdioPlugin(),
    authAndAdminPlugin()
  ],
  server: {
    port: 3000,
    proxy: {
      // Felo API blocks browser CORS — proxy it same-origin instead
      '/felo': {
        target: 'https://openapi.felo.ai',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/felo/, '')
      }
    }
  }
})


