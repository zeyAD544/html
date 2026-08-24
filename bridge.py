# bridge.py
# ─────────────────────────────────────────────────────────────────────────────
#  ZeyAD IDE — Roblox Studio Bridge
#  Runs a local WebSocket server that the IDE's MCP panel connects to.
#  Manages StudioMCP.exe (Roblox's own MCP proxy) as a stdio child process,
#  translating between the IDE's simple JSON protocol and MCP JSON-RPC 2.0.
#
#  IDE → bridge protocol (same shape as ZeroScript so the existing
#  ZeroScriptBridgeManager in mcpService.ts works without any changes):
#    On connect  ← { "type": "connected", "tools": [...], "studio": bool,
#                    "studio_app": bool, "mcp_alive": bool }
#    Tool call   → { "type": "call_tool", "name": "...", "arguments": {...},
#                    "timeout": 120000, "id": 1 }
#                ← { "type": "tool_result", "id": 1, "ok": true,
#                    "text": "...", "images": [] }
#    Tool list   → { "type": "list_tools", "id": 2 }
#                ← { "type": "tools", "id": 2, "tools": [...],
#                    "mcp_alive": bool }
#    Ping        → { "type": "ping", "id": 3 }
#                ← { "type": "pong", "id": 3 }
#    Status      → { "type": "studio_status", "id": 4 }
#                ← { "type": "studio_status", "id": 4, "studio": bool,
#                    "studio_app": bool, "mcp_alive": bool }
# ─────────────────────────────────────────────────────────────────────────────
from __future__ import annotations

import asyncio
import json
import os
import queue
import subprocess
import sys
import threading
import time

try:
    import websockets
    from websockets.asyncio.server import serve as ws_serve
except ImportError:
    try:
        import websockets
        from websockets.server import serve as ws_serve  # type: ignore[no-redef]
    except ImportError:
        print("[bridge] websockets not installed. Run:  pip install websockets")
        sys.exit(1)

# ── Config ────────────────────────────────────────────────────────────────────
HOST = "127.0.0.1"
PORT = int(os.environ.get("ZEYAD_BRIDGE_PORT", "17613"))
HERE = os.path.dirname(os.path.abspath(__file__))
BRIDGE_VERSION = "1.0.0"

# How long to wait for StudioMCP to advertise its first tools after init.
STUDIO_ATTACH_TIMEOUT = 12   # seconds, retried 1s apart
MCP_INIT_TIMEOUT     = 15   # seconds for the initialize handshake

# ── Logging ───────────────────────────────────────────────────────────────────
LOGS_DIR = os.path.join(HERE, "logs")
os.makedirs(LOGS_DIR, exist_ok=True)
LOG_PATH = os.path.join(LOGS_DIR, "bridge.log")
try:
    _log_file = open(LOG_PATH, "a", encoding="utf-8", errors="replace")
except Exception:
    _log_file = None

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

_USE_COLOR = False
try:
    if sys.platform == "win32":
        import ctypes
        k = ctypes.windll.kernel32
        h = k.GetStdHandle(-11)
        mode = ctypes.c_uint32()
        if k.GetConsoleMode(h, ctypes.byref(mode)):
            _USE_COLOR = bool(k.SetConsoleMode(h, mode.value | 0x0004))
    else:
        _USE_COLOR = sys.stdout.isatty()
except Exception:
    pass

_C = {"gr": "\033[92m", "yl": "\033[93m", "rd": "\033[91m",
      "cy": "\033[96m", "dim": "\033[2m", "rs": "\033[0m"} if _USE_COLOR else \
     {k: "" for k in ("gr", "yl", "rd", "cy", "dim", "rs")}


def log(msg: str, color: str = "dim") -> None:
    ts = time.strftime("%H:%M:%S")
    print(f"{_C['dim']}{ts}{_C['rs']} {_C.get(color,'')}{msg}{_C['rs']}", flush=True)
    if _log_file:
        try:
            _log_file.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {msg}\n")
            _log_file.flush()
        except Exception:
            pass


# ── StudioMCP.exe launcher ────────────────────────────────────────────────────
def _find_studio_mcp() -> str | None:
    """
    Return the path to the newest StudioMCP.exe that lives next to a real
    RobloxStudioBeta.exe, falling back to any StudioMCP.exe found.
    On macOS returns the StudioMCP binary inside the app bundle.
    """
    override = os.environ.get("ZEYAD_STUDIO_MCP_PATH", "")
    if override:
        p = os.path.expandvars(os.path.expanduser(override))
        if os.path.isfile(p):
            return p
        candidate = os.path.join(p, "StudioMCP.exe")
        if os.path.isfile(candidate):
            return candidate

    if sys.platform == "darwin":
        for app in (
            "/Applications/RobloxStudio.app",
            os.path.expanduser("~/Applications/RobloxStudio.app"),
            "/Applications/Roblox.app",
            os.path.expanduser("~/Applications/Roblox.app"),
        ):
            exe = os.path.join(app, "Contents", "MacOS", "StudioMCP")
            if os.path.isfile(exe):
                return exe
        return None

    # Windows: scan %LOCALAPPDATA%\Roblox\Versions\*\StudioMCP.exe
    roots = []
    local = os.environ.get("LOCALAPPDATA", "")
    if local:
        roots.append(os.path.join(local, "Roblox", "Versions"))
    for env in ("ProgramFiles", "ProgramFiles(x86)"):
        val = os.environ.get(env, "")
        if val:
            roots.append(os.path.join(val, "Roblox", "Versions"))

    paired: list[str] = []
    orphans: list[str] = []
    for root in roots:
        if not os.path.isdir(root):
            continue
        try:
            for ver_dir in os.listdir(root):
                full = os.path.join(root, ver_dir)
                if not os.path.isdir(full):
                    continue
                mcp = os.path.join(full, "StudioMCP.exe")
                if not os.path.isfile(mcp):
                    continue
                has_studio = any(
                    os.path.isfile(os.path.join(full, n))
                    for n in ("RobloxStudioBeta.exe", "RobloxStudio.exe")
                )
                (paired if has_studio else orphans).append(mcp)
        except OSError:
            continue

    candidates = paired or orphans
    if not candidates:
        return None
    return max(candidates, key=lambda p: os.path.getmtime(p))


# ── MCPClient: one stdio child process ───────────────────────────────────────
class MCPClient:
    """Manages one StudioMCP.exe child process with JSON-RPC 2.0 over stdio."""

    def __init__(self) -> None:
        self.proc: subprocess.Popen | None = None
        self._req_id = 1
        self._lock   = threading.Lock()   # guards stdin writes
        self._call_lock = threading.Lock()  # serialise tool calls
        self._pending: dict[int, queue.Queue] = {}
        self._pend_lock = threading.Lock()
        self.tools_cache: list[dict] = []
        self._reader_thread: threading.Thread | None = None
        self.last_exit: int | None = None
        self._stderr_buf: list[str] = []

    # ── lifecycle ─────────────────────────────────────────────────────────
    def start(self) -> None:
        exe = _find_studio_mcp()
        if not exe:
            raise FileNotFoundError(
                "StudioMCP.exe not found. Open Roblox Studio and enable "
                "'Studio as MCP server' (Assistant Settings → MCP Servers)."
            )
        log(f"[studio] launching {exe}", "cy")
        env = dict(os.environ)
        try:
            self.proc = subprocess.Popen(
                [exe],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
                encoding="utf-8",
                errors="replace",
                env=env,
            )
        except OSError as e:
            raise RuntimeError(f"Failed to launch StudioMCP.exe: {e}") from e

        with self._pend_lock:
            self._pending.clear()

        self._reader_thread = threading.Thread(
            target=self._reader, args=(self.proc,), daemon=True)
        self._reader_thread.start()
        threading.Thread(
            target=self._stderr_drain, args=(self.proc,), daemon=True).start()

        # MCP handshake
        self._request("initialize", {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "zeyad-ide-bridge", "version": BRIDGE_VERSION},
        }, timeout=MCP_INIT_TIMEOUT)
        self._notify("notifications/initialized")

        # Wait for tools to appear (Studio may attach a moment after init)
        for _ in range(STUDIO_ATTACH_TIMEOUT):
            if self.refresh_tools(timeout=3):
                break
            if not self.is_alive():
                break
            time.sleep(1.0)

        log(f"[studio] ready — {len(self.tools_cache)} tools", "gr")

    def is_alive(self) -> bool:
        return self.proc is not None and self.proc.poll() is None

    def stop(self) -> None:
        with self._pend_lock:
            for q in self._pending.values():
                try: q.put_nowait(None)
                except Exception: pass
            self._pending.clear()
        if self.proc:
            try:
                if sys.platform == "win32":
                    subprocess.run(
                        ["taskkill", "/F", "/T", "/PID", str(self.proc.pid)],
                        capture_output=True, timeout=6)
                else:
                    self.proc.terminate()
            except Exception:
                pass
        self.proc = None

    def restart(self) -> None:
        log("[studio] restarting...", "yl")
        self.stop()
        time.sleep(0.5)
        self.start()

    # ── I/O threads ───────────────────────────────────────────────────────
    def _reader(self, proc: subprocess.Popen) -> None:
        stream = proc.stdout
        while True:
            try:
                line = stream.readline()
            except Exception:
                break
            if line == "":
                break
            line = line.strip()
            if not line:
                continue
            try:
                msg = json.loads(line)
            except Exception:
                continue
            mid = msg.get("id")
            if mid is None:
                continue
            with self._pend_lock:
                q = self._pending.get(mid)
            if q is not None:
                try: q.put_nowait(msg)
                except Exception: pass
        self.last_exit = proc.poll()
        log(f"[studio] process exited (code {self.last_exit})", "rd")
        with self._pend_lock:
            for q in self._pending.values():
                try: q.put_nowait(None)
                except Exception: pass

    def _stderr_drain(self, proc: subprocess.Popen) -> None:
        try:
            for line in iter(proc.stderr.readline, ""):
                line = line.rstrip()
                if line:
                    self._stderr_buf.append(line)
                    if len(self._stderr_buf) > 10:
                        self._stderr_buf.pop(0)
                    log(f"[studio] stderr: {line}", "dim")
        except Exception:
            pass

    # ── JSON-RPC ──────────────────────────────────────────────────────────
    def _next_id(self) -> int:
        with self._lock:
            rid = self._req_id
            self._req_id += 1
            return rid

    def _notify(self, method: str, params: dict | None = None) -> None:
        payload = {"jsonrpc": "2.0", "method": method, "params": params or {}}
        with self._lock:
            self.proc.stdin.write(json.dumps(payload) + "\n")
            self.proc.stdin.flush()

    def _request(self, method: str, params: dict, timeout: float) -> dict | None:
        if not self.is_alive():
            return None
        rid = self._next_id()
        q: queue.Queue = queue.Queue(maxsize=1)
        with self._pend_lock:
            self._pending[rid] = q
        try:
            payload = {"jsonrpc": "2.0", "id": rid, "method": method, "params": params}
            with self._lock:
                self.proc.stdin.write(json.dumps(payload) + "\n")
                self.proc.stdin.flush()
            try:
                return q.get(timeout=timeout)
            except queue.Empty:
                return None
        finally:
            with self._pend_lock:
                self._pending.pop(rid, None)

    # ── high-level ────────────────────────────────────────────────────────
    def refresh_tools(self, timeout: float = 20) -> bool:
        msg = self._request("tools/list", {}, timeout=timeout)
        if msg and "result" in msg:
            self.tools_cache = msg["result"].get("tools", [])
        return bool(self.tools_cache)

    def call_tool(self, name: str, arguments: dict, timeout: float) -> dict:
        """Returns {"text": str, "images": list}. Raises on error/timeout."""
        with self._call_lock:
            for attempt in (1, 2):
                if not self.is_alive():
                    self.restart()
                msg = self._request(
                    "tools/call", {"name": name, "arguments": arguments}, timeout)
                if msg is None:
                    if not self.is_alive():
                        self.restart()
                        msg = self._request(
                            "tools/call", {"name": name, "arguments": arguments}, timeout)
                    if msg is None:
                        raise TimeoutError(
                            f"No response from StudioMCP after {timeout}s.")
                if msg.get("error"):
                    err = msg["error"]
                    txt = err.get("message", json.dumps(err))
                    # Retry once on transient Studio-disconnect messages
                    no_studio = ("no roblox studio", "no active studio",
                                 "not connected", "no studio instance")
                    if attempt == 1 and any(m in txt.lower() for m in no_studio):
                        log(f"[studio] {name}: transient drop, retrying...", "yl")
                        time.sleep(1.5)
                        continue
                    raise RuntimeError(txt)
                content = msg.get("result", {}).get("content", [])
                text = "\n".join(
                    it.get("text", "") for it in content if it.get("type") == "text")
                images = [
                    {"data": it["data"], "mimeType": it.get("mimeType", "image/jpeg")}
                    for it in content
                    if it.get("type") == "image" and it.get("data")
                ]
                if not text and not images and content:
                    text = json.dumps(content)[:4000]
                return {"text": text, "images": images}
        raise RuntimeError("call_tool: exhausted retries")  # unreachable


# ── Bridge state ──────────────────────────────────────────────────────────────
_client = MCPClient()
_ws_clients: set = set()


def _studio_status() -> dict:
    """
    Probe whether Studio is connected.
    Uses the list_roblox_studios tool if available; otherwise infers from
    whether the client is alive and has tools.
    """
    alive = _client.is_alive()
    if not alive:
        return {"studio": False, "studio_app": False, "mcp_alive": False}

    # Try the lightweight probe tool
    probe = None
    for tool in _client.tools_cache:
        if tool.get("name") == "list_roblox_studios":
            probe = tool
            break

    if probe:
        try:
            result = _client.call_tool("list_roblox_studios", {}, timeout=6)
            studios = []
            try:
                studios = json.loads(result["text"]).get("studios") or []
            except Exception:
                pass
            app_connected = bool(studios)
            place_loaded: bool | None = None
            if app_connected:
                try:
                    sr = _client.call_tool("get_studio_state", {}, timeout=6)
                    low = sr["text"].lower()
                    no_place = ("no place", "has disconnected", "not opened",
                                "doesn't have a place")
                    place_loaded = not any(m in low for m in no_place)
                except Exception:
                    place_loaded = None
            return {
                "studio": place_loaded if app_connected else False,
                "studio_app": app_connected,
                "mcp_alive": True,
            }
        except Exception:
            pass

    # Fallback: alive with tools means Studio is probably attached
    has_tools = bool(_client.tools_cache)
    return {
        "studio": has_tools,
        "studio_app": has_tools,
        "mcp_alive": alive,
    }


def _tools_for_ide() -> list[dict]:
    """Return the tool list in the shape the IDE expects."""
    out = []
    for t in _client.tools_cache:
        out.append({
            "name": t.get("name", ""),
            "description": t.get("description", ""),
            "inputSchema": t.get("inputSchema", {"type": "object", "properties": {}}),
        })
    return out


async def _broadcast_status() -> None:
    """Push a fresh status snapshot to every connected IDE tab."""
    if not _ws_clients:
        return
    try:
        st = await asyncio.to_thread(_studio_status)
        payload = json.dumps({
            "type": "connected",
            "mcp_alive": _client.is_alive(),
            "studio":     st["studio"],
            "studio_app": st["studio_app"],
            "tools":      _tools_for_ide(),
            "port":       PORT,
        })
    except Exception:
        return
    for ws in list(_ws_clients):
        try:
            await ws.send(payload)
        except Exception:
            pass


# ── WebSocket handler ─────────────────────────────────────────────────────────
async def _handler(ws) -> None:
    _ws_clients.add(ws)
    peer = getattr(ws, "remote_address", ("?",))[0]
    log(f"IDE connected  ({peer})  [{len(_ws_clients)} client(s)]", "gr")

    try:
        # Send initial status + tool list
        st = await asyncio.to_thread(_studio_status)
        await ws.send(json.dumps({
            "type":       "connected",
            "mcp_alive":  _client.is_alive(),
            "studio":     st["studio"],
            "studio_app": st["studio_app"],
            "tools":      _tools_for_ide(),
            "port":       PORT,
        }))

        async for raw in ws:
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            mtype = msg.get("type")
            rid   = msg.get("id")

            if mtype == "ping":
                await ws.send(json.dumps({"type": "pong", "id": rid}))

            elif mtype == "studio_status":
                st = await asyncio.to_thread(_studio_status)
                await ws.send(json.dumps({
                    "type":       "studio_status",
                    "id":         rid,
                    "studio":     st["studio"],
                    "studio_app": st["studio_app"],
                    "mcp_alive":  _client.is_alive(),
                }))

            elif mtype == "list_tools":
                try:
                    await asyncio.to_thread(_client.refresh_tools, 8)
                except Exception:
                    pass
                st = await asyncio.to_thread(_studio_status)
                await ws.send(json.dumps({
                    "type":       "tools",
                    "id":         rid,
                    "tools":      _tools_for_ide(),
                    "mcp_alive":  _client.is_alive(),
                    "studio":     st["studio"],
                    "studio_app": st["studio_app"],
                }))

            elif mtype == "call_tool":
                name      = msg.get("name", "")
                arguments = msg.get("arguments") or {}
                timeout   = float(msg.get("timeout", 120000)) / 1000.0
                log(f"-> {name}({', '.join(str(k) for k in arguments)})", "cy")

                async def _run_tool(ws=ws, name=name, arguments=arguments,
                                    timeout=timeout, rid=rid):
                    t0 = time.monotonic()
                    try:
                        result = await asyncio.to_thread(
                            _client.call_tool, name, arguments, timeout)
                        elapsed = time.monotonic() - t0
                        log(f"<- {name} ({elapsed:.1f}s): "
                            f"{(result['text'] or '')[:80].replace(chr(10),' ')}", "gr")
                        await ws.send(json.dumps({
                            "type":   "tool_result",
                            "id":     rid,
                            "ok":     True,
                            "text":   result["text"],
                            "images": result["images"],
                        }))
                    except Exception as exc:
                        elapsed = time.monotonic() - t0
                        log(f"<- {name} ERROR ({elapsed:.1f}s): {exc}", "rd")
                        await ws.send(json.dumps({
                            "type":  "tool_result",
                            "id":    rid,
                            "ok":    False,
                            "error": str(exc),
                            "kind":  type(exc).__name__,
                        }))

                asyncio.create_task(_run_tool())

            else:
                await ws.send(json.dumps({
                    "type":  "error",
                    "id":    rid,
                    "error": f"unknown message type: {mtype}",
                }))

    except websockets.exceptions.ConnectionClosed:
        pass
    except Exception as exc:
        log(f"handler error: {exc}", "rd")
    finally:
        _ws_clients.discard(ws)
        log(f"IDE disconnected  [{len(_ws_clients)} client(s)]", "yl")


# ── Background watchdog ───────────────────────────────────────────────────────
async def _watchdog() -> None:
    """Restart StudioMCP.exe if it dies unexpectedly, push status on changes."""
    prev_alive = _client.is_alive()
    while True:
        await asyncio.sleep(5)
        alive = _client.is_alive()
        if not alive:
            log("[studio] process dead — auto-restarting...", "yl")
            try:
                await asyncio.to_thread(_client.start)
                await _broadcast_status()
            except Exception as exc:
                log(f"[studio] restart failed: {exc}", "rd")
        elif alive != prev_alive:
            await _broadcast_status()
        prev_alive = alive


# ── Entry point ───────────────────────────────────────────────────────────────
async def _main() -> None:
    print(f"\n{_C['cy']}  ZeyAD IDE Bridge  v{BRIDGE_VERSION}{_C['rs']}  "
          f"{_C['dim']}— ws://{HOST}:{PORT}{_C['rs']}\n")
    log(f"===== BRIDGE START  v{BRIDGE_VERSION}  pid={os.getpid()} =====", "cy")

    # Launch StudioMCP.exe in the background so a slow Studio doesn't block
    # the socket from opening.
    async def _boot_studio():
        try:
            await asyncio.to_thread(_client.start)
            await _broadcast_status()
        except Exception as exc:
            log(f"[studio] initial start failed: {exc}", "rd")
            log("         Open Roblox Studio and enable its MCP server, then "
                "the bridge will connect automatically.", "yl")

    try:
        server = await ws_serve(
            _handler, HOST, PORT,
            ping_interval=20, ping_timeout=20,
            max_size=16 * 1024 * 1024,
        )
    except OSError as exc:
        if getattr(exc, "errno", None) in (98, 10048) or "10048" in str(exc):
            log(f"Port {PORT} is already in use. Is another bridge already running? "
                f"If so, just connect the IDE — no need to start a second bridge.", "rd")
            log(f"To use a different port set:  set ZEYAD_BRIDGE_PORT=17614", "yl")
            return
        raise

    log(f"Listening on ws://{HOST}:{PORT}  — open the IDE and click Connect on the "
        "Roblox Studio Bridge card.", "cy")

    asyncio.create_task(_boot_studio())
    asyncio.create_task(_watchdog())

    async with server:
        await asyncio.Future()  # run forever


if __name__ == "__main__":
    try:
        asyncio.run(_main())
    except KeyboardInterrupt:
        log("Shutting down...", "yl")
        _client.stop()
    finally:
        log("===== BRIDGE STOP =====", "cy")
        if _log_file:
            try:
                _log_file.close()
            except Exception:
                pass
