--[[
	ZeyAD IDE ↔ Roblox Studio Bridge Plugin
	Connects to the ZeroScript WebSocket bridge (ws://127.0.0.1:17613)
	so the IDE can execute MCP tools directly inside Studio.
	
	Installation:
	  Copy this to: %localappdata%\Roblox\Plugins\ZeyADBridge.lua
	  Then restart Studio and enable the plugin.
	
	The plugin:
	  1. Connects to the bridge WebSocket on startup
	  2. Registers all available Studio MCP tools
	  3. Listens for tool call requests and executes them
	  4. Reports Studio status (place loaded, play state, etc.)
]]

local HttpService    = game:GetService("HttpService")
local Selection      = game:GetService("Selection")
local ChangeHistory  = game:GetService("ChangeHistoryService")
local RunService     = game:GetService("RunService")
local Players        = game:GetService("Players")
local ServerScriptService = game:GetService("ServerScriptService")
local ReplicatedStorage   = game:GetService("ReplicatedStorage")

local PLUGIN = plugin
local BRIDGE_URL = "ws://127.0.0.1:17613"
local RECONNECT_DELAY = 3
local HEARTBEAT_INTERVAL = 5

-- ── State ───────────────────────────────────────────────────────────────────

local ws = nil
local connected = false
local pendingCalls = {}
local nextId = 1

-- ── Tool Registry ───────────────────────────────────────────────────────────

local Tools = {}

function Tools.list_children(args)
	local path = args.path or "game.Workspace"
	local depth = args.depth or 1
	
	local ok, obj = pcall(function()
		local parts = string.split(path, ".")
		local current = game
		for _, part in parts do
			if part == "game" then continue end
			current = current:FindFirstChild(part)
			if not current then return nil end
		end
		return current
	end)
	
	if not ok or not obj then
		return { error = "Instance not found: " .. path }
	end
	
	local results = {}
	local function scan(inst, d)
		if d > depth then return end
		for _, child in inst:GetChildren() do
			table.insert(results, {
				name = child.Name,
				className = child.ClassName,
				path = child:GetFullName(),
				childCount = #child:GetChildren(),
			})
			scan(child, d + 1)
		end
	end
	scan(obj, 0)
	
	return { children = results, count = #results }
end

function Tools.inspect_instance(args)
	local path = args.path or "game.Workspace"
	local ok, obj = pcall(function()
		local parts = string.split(path, ".")
		local current = game
		for _, part in parts do
			if part == "game" then continue end
			current = current:FindFirstChild(part)
			if not current then return nil end
		end
		return current
	end)
	
	if not ok or not obj then
		return { error = "Instance not found: " .. path }
	end
	
	local props = {}
	for _, desc in obj:GetProperties() do
		local ok2, val = pcall(function() return obj[desc.Name] end)
		if ok2 and val ~= nil then
			local ok3, str = pcall(tostring, val)
			props[desc.Name] = ok3 and str or "(unreadable)"
		end
	end
	
	local children = {}
	for _, child in obj:GetChildren() do
		table.insert(children, {
			name = child.Name,
			className = child.ClassName,
			path = child:GetFullName(),
		})
	end
	
	return {
		name = obj.Name,
		className = obj.ClassName,
		path = obj:GetFullName(),
		properties = props,
		children = children,
	}
end

function Tools.execute_luau(args)
	local code = args.code
	if not code then return { error = "No code provided" } end
	
	local ok, result = pcall(function()
		local func, err = loadstring(code)
		if not func then return { error = "Load error: " .. tostring(err) } end
		return { result = func() }
	end)
	
	if not ok then
		return { error = "Runtime error: " .. tostring(result) }
	end
	return result
end

function Tools.create_instance(args)
	local className = args.className
	local parentPath = args.parent or "game.Workspace"
	local properties = args.properties or {}
	
	if not className then return { error = "className required" } end
	
	local ok, parent = pcall(function()
		local parts = string.split(parentPath, ".")
		local current = game
		for _, part in parts do
			if part == "game" then continue end
			current = current:FindFirstChild(part)
			if not current then return nil end
		end
		return current
	end)
	
	if not ok or not parent then
		return { error = "Parent not found: " .. parentPath }
	end
	
	local ok2, inst = pcall(function()
		ChangeHistory:SetWaypoint("ZeyAD_Create")
		local obj = Instance.new(className)
		for k, v in pairs(properties) do
			pcall(function() obj[k] = v end)
		end
		obj.Parent = parent
		ChangeHistory:SetWaypoint("ZeyAD_CreateDone")
		return obj
	end)
	
	if not ok2 or not inst then
		return { error = "Failed to create: " .. tostring(inst) }
	end
	
	return {
		name = inst.Name,
		className = inst.ClassName,
		path = inst:GetFullName(),
	}
end

function Tools.modify_instance(args)
	local path = args.path
	local properties = args.properties or {}
	
	if not path then return { error = "path required" } end
	
	local ok, obj = pcall(function()
		local parts = string.split(path, ".")
		local current = game
		for _, part in parts do
			if part == "game" then continue end
			current = current:FindFirstChild(part)
			if not current then return nil end
		end
		return current
	end)
	
	if not ok or not obj then
		return { error = "Instance not found: " .. path }
	end
	
	ChangeHistory:SetWaypoint("ZeyAD_Modify")
	for k, v in pairs(properties) do
		pcall(function() obj[k] = v end)
	end
	ChangeHistory:SetWaypoint("ZeyAD_ModifyDone")
	
	return { success = true, path = obj:GetFullName() }
end

function Tools.delete_instance(args)
	local path = args.path
	if not path then return { error = "path required" } end
	
	local ok, obj = pcall(function()
		local parts = string.split(path, ".")
		local current = game
		for _, part in parts do
			if part == "game" then continue end
			current = current:FindFirstChild(part)
			if not current then return nil end
		end
		return current
	end)
	
	if not ok or not obj then
		return { error = "Instance not found: " .. path }
	end
	
	ChangeHistory:SetWaypoint("ZeyAD_Delete")
	obj:Destroy()
	ChangeHistory:SetWaypoint("ZeyAD_DeleteDone")
	
	return { success = true }
end

function Tools.search_game_tree(args)
	local keywords = args.keywords or ""
	local instanceType = args.instanceType
	local maxResults = args.maxResults or 50
	
	local results = {}
	local function search(inst, depth)
		if #results >= maxResults then return end
		if depth > 10 then return end
		
		local match = true
		if keywords ~= "" then
			match = string.find(inst.Name:lower(), keywords:lower()) ~= nil
		end
		if match and instanceType then
			match = inst:IsA(instanceType)
		end
		
		if match and (keywords ~= "" or instanceType) then
			table.insert(results, {
				name = inst.Name,
				className = inst.ClassName,
				path = inst:GetFullName(),
			})
		end
		
		for _, child in inst:GetChildren() do
			search(child, depth + 1)
			if #results >= maxResults then return end
		end
	end
	
	search(game, 0)
	return { results = results, count = #results }
end

function Tools.get_selection()
	local sel = Selection:Get()
	local results = {}
	for _, inst in sel do
		table.insert(results, {
			name = inst.Name,
			className = inst.ClassName,
			path = inst:GetFullName(),
		})
	end
	return { selection = results }
end

function Tools.set_selection(args)
	local paths = args.paths or {}
	local instances = {}
	
	for _, path in paths do
		local ok, obj = pcall(function()
			local parts = string.split(path, ".")
			local current = game
			for _, part in parts do
				if part == "game" then continue end
				current = current:FindFirstChild(part)
				if not current then return nil end
			end
			return current
		end)
		if ok and obj then
			table.insert(instances, obj)
		end
	end
	
	Selection:Set(instances)
	return { success = true, count = #instances }
end

function Tools.get_studio_status()
	local placeName = "Unknown"
	pcall(function() placeName = game.PlaceId > 0 and tostring(game.PlaceId) or "Unsaved" end)
	
	return {
		placeName = placeName,
		placeId = game.PlaceId,
		gameId = game.GameId,
		isPlaying = false,
		isEdit = true,
		playerCount = #Players:GetPlayers(),
		workspaceChildCount = #game.Workspace:GetChildren(),
		serverScriptChildCount = #ServerScriptService:GetChildren(),
		replicatedStorageChildCount = #ReplicatedStorage:GetChildren(),
	}
end

function Tools.screen_capture(args)
	-- Screen capture requires the plugin to be in a LocalScript context
	-- For now return a placeholder
	return { message = "Screen capture requires play mode. Use Studio's built-in screenshot." }
end

-- ── Tool metadata for registration ───────────────────────────────────────────

local ToolMeta = {
	list_children = {
		description = "List children of an instance in the game tree",
		parameters = {
			path = "Dot-notation path (e.g. game.Workspace)",
			depth = "How many levels deep to scan (default 1)",
		},
	},
	inspect_instance = {
		description = "Get properties, attributes, and children of an instance",
		parameters = {
			path = "Dot-notation path to the instance",
		},
	},
	execute_luau = {
		description = "Execute arbitrary Luau code in Studio",
		parameters = {
			code = "The Luau code to execute",
		},
	},
	create_instance = {
		description = "Create a new Roblox instance",
		parameters = {
			className = "The ClassName to create (e.g. Part, Model, Script)",
			parent = "Parent path (default: game.Workspace)",
			properties = "Table of properties to set",
		},
	},
	modify_instance = {
		description = "Modify properties of an existing instance",
		parameters = {
			path = "Dot-notation path to the instance",
			properties = "Table of properties to set",
		},
	},
	delete_instance = {
		description = "Delete an instance from the game",
		parameters = {
			path = "Dot-notation path to the instance",
		},
	},
	search_game_tree = {
		description = "Search the game tree by keywords or instance type",
		parameters = {
			keywords = "Search term (case-insensitive, matches name)",
			instanceType = "Filter by ClassName (e.g. Part, Script)",
			maxResults = "Max results (default 50)",
		},
	},
	get_selection = {
		description = "Get the current Studio selection",
		parameters = {},
	},
	set_selection = {
		description = "Set the Studio selection to specific instances",
		parameters = {
			paths = "Array of dot-notation paths",
		},
	},
	get_studio_status = {
		description = "Get current Studio state (place info, play state, etc.)",
		parameters = {},
	},
}

-- ── WebSocket Bridge ─────────────────────────────────────────────────────────

local function getToolsList()
	local list = {}
	for name, _ in pairs(Tools) do
		local meta = ToolMeta[name] or {}
		table.insert(list, {
			name = name,
			description = meta.description or "",
			inputSchema = {
				type = "object",
				properties = meta.parameters or {},
			},
		})
	end
	return list
end

local function handleMessage(msg)
	if msg.type == "call_tool" then
		local toolName = msg.name
		local args = msg.arguments or {}
		local id = msg.id
		
		task.spawn(function()
			local result
			local ok, err = pcall(function()
				if Tools[toolName] then
					result = Tools[toolName](args)
				else
					result = { error = "Unknown tool: " .. tostring(toolName) }
				end
			end)
			
			if not ok then
				result = { error = "Tool error: " .. tostring(err) }
			end
			
			local response = {
				type = "tool_result",
				id = id,
				ok = true,
				text = HttpService:JSONEncode(result),
			}
			
			pcall(function()
				ws:Send(HttpService:JSONEncode(response))
			end)
		end)
		
	elseif msg.type == "ping" then
		pcall(function()
			ws:Send(HttpService:JSONEncode({ type = "pong", id = msg.id }))
		end)
	end
end

local function connect()
	if ws then
		pcall(function() ws:Close() end)
	end
	
	local ok, socket = pcall(function()
		return WebSocket.connect(BRIDGE_URL)
	end)
	
	if not ok then
		warn("[ZeyAD Bridge] Connection failed:", socket)
		task.delay(RECONNECT_DELAY, connect)
		return
	end
	
	ws = socket
	connected = true
	
	-- Send hello with tool list
	pcall(function()
		ws:Send(HttpService:JSONEncode({
			type = "connected",
			tools = getToolsList(),
			studio = true,
			studio_app = true,
			version = "1.0.0",
		}))
	end)
	
	-- Message handler
	task.spawn(function()
		while ws do
			local ok2, raw = pcall(function() return ws:Read() end)
			if not ok2 or not raw then
				break
			end
			
			local ok3, msg = pcall(function()
				return HttpService:JSONDecode(raw)
			end)
			
			if ok3 and msg then
				handleMessage(msg)
			end
		end
		
		-- Disconnected
		connected = false
		warn("[ZeyAD Bridge] Disconnected, reconnecting in " .. RECONNECT_DELAY .. "s...")
		task.delay(RECONNECT_DELAY, connect)
	end)
	
	-- Heartbeat: send status periodically
	task.spawn(function()
		while ws and connected do
			task.wait(HEARTBEAT_INTERVAL)
			if ws and connected then
				pcall(function()
					ws:Send(HttpService:JSONEncode({
						type = "status",
						tools = getToolsList(),
						studio = true,
						studio_app = true,
					}))
				end)
			end
		end
	end)
	
	PLUGIN.Unloading:Connect(function()
		if ws then
			pcall(function() ws:Close() end)
		end
	end)
end

-- ── Plugin UI ────────────────────────────────────────────────────────────────

local toolbar = PLUGIN:CreateToolbar("ZeyAD Bridge")
local toggleBtn = toolbar:CreateButton(
	"Connect",
	"Connect to ZeyAD IDE bridge",
	"rbxassetid://6031265976",
	"ZeyAD Bridge"
)

local statusLabel = nil

local widget = PLUGIN:CreateDockWidgetPluginGui("ZeyADBridgeStatus", DockWidgetPluginGuiInfo.new(
	Enum.InitialDockState.Right, false, false, 300, 200, 250, 150
))
widget.Title = "ZeyAD Bridge"
widget.Name = "ZeyADBridgeWidget"

local frame = Instance.new("Frame")
frame.Size = UDim2.fromScale(1, 1)
frame.BackgroundColor3 = Color3.fromRGB(30, 30, 30)
frame.BorderSizePixel = 0
frame.Parent = widget

local layout = Instance.new("UIListLayout")
layout.SortOrder = Enum.SortOrder.LayoutOrder
layout.Padding = UDim.new(0, 8)
layout.Parent = frame

local padding = Instance.new("UIPadding")
padding.PaddingTop = UDim.new(0, 12)
padding.PaddingLeft = UDim.new(0, 12)
padding.PaddingRight = UDim.new(0, 12)
padding.Parent = frame

local title = Instance.new("TextLabel")
title.Text = "ZeyAD IDE Bridge"
title.Font = Enum.Font.GothamBold
title.TextSize = 16
title.TextColor3 = Color3.fromRGB(255, 255, 255)
title.BackgroundTransparency = 1
title.Size = UDim2.new(1, 0, 0, 24)
title.TextXAlignment = Enum.TextXAlignment.Left
title.LayoutOrder = 1
title.Parent = frame

statusLabel = Instance.new("TextLabel")
statusLabel.Text = "Status: Disconnected"
statusLabel.Font = Enum.Font.Gotham
statusLabel.TextSize = 13
statusLabel.TextColor3 = Color3.fromRGB(150, 150, 150)
statusLabel.BackgroundTransparency = 1
statusLabel.Size = UDim2.new(1, 0, 0, 20)
statusLabel.TextXAlignment = Enum.TextXAlignment.Left
statusLabel.LayoutOrder = 2
statusLabel.Parent = frame

local toolCount = Instance.new("TextLabel")
toolCount.Text = "Tools: 0"
toolCount.Font = Enum.Font.Gotham
toolCount.TextSize = 13
toolCount.TextColor3 = Color3.fromRGB(150, 150, 150)
toolCount.BackgroundTransparency = 1
toolCount.Size = UDim2.new(1, 0, 0, 20)
toolCount.TextXAlignment = Enum.TextXAlignment.Left
toolCount.LayoutOrder = 3
toolCount.Parent = frame

local bridgeUrl = Instance.new("TextLabel")
bridgeUrl.Text = "Bridge: " .. BRIDGE_URL
bridgeUrl.Font = Enum.Font.Code
bridgeUrl.TextSize = 11
bridgeUrl.TextColor3 = Color3.fromRGB(100, 100, 100)
bridgeUrl.BackgroundTransparency = 1
bridgeUrl.Size = UDim2.new(1, 0, 0, 16)
bridgeUrl.TextXAlignment = Enum.TextXAlignment.Left
bridgeUrl.LayoutOrder = 4
bridgeUrl.Parent = frame

local function updateStatus()
	if connected then
		statusLabel.Text = "Status: Connected"
		statusLabel.TextColor3 = Color3.fromRGB(67, 181, 129)
		toolCount.Text = "Tools: " .. #getToolsList()
	else
		statusLabel.Text = "Status: Disconnected"
		statusLabel.TextColor3 = Color3.fromRGB(240, 71, 71)
		toolCount.Text = "Tools: 0"
	end
end

-- Update status periodically
task.spawn(function()
	while true do
		updateStatus()
		task.wait(1)
	end
end)

toggleBtn.Click:Connect(function()
	widget.Enabled = not widget.Enabled
	if widget.Enabled and not connected then
		connect()
	end
end)

-- Auto-connect on startup
task.delay(1, connect)

print("[ZeyAD Bridge] Plugin loaded. Connecting to " .. BRIDGE_URL)