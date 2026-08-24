import React, { useState, useEffect, useRef, useCallback } from 'react';
import { FileItem } from './types/ide';
import { AIProviderConfig, AIProviderId } from './types/ai';
import { MCPServerConfig } from './types/mcp';
import { StorageService } from './services/storageService';
import { FsService } from './services/fileSystem/fsService';
import { McpService } from './services/mcp/mcpService';
import { TopNavigation, ActiveTab } from './components/navigation/TopNavigation';
import { AgentPanel } from './components/agent/AgentPanel';
import { McpPanel } from './components/mcp/McpPanel';
import { SkillsPanel } from './components/skills/SkillsPanel';
import { SettingsModal } from './components/settings/SettingsModal';
import { AdminModal } from './components/admin/AdminModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { AuthGate } from './components/auth/AuthGate';
import { MaintenanceBanner, MaintenanceScreen } from './components/platform/SystemNotices';

// Inner shell — checks platform settings and gates maintenance mode
const AppShell: React.FC = () => {
  const { user } = useAuth();
  const { settings } = usePlatform();

  if (settings?.maintenanceMode && user?.role !== 'super_admin' && user?.role !== 'admin') {
    return <MaintenanceScreen />;
  }

  return <AppContent />;
};

const AppContent: React.FC = () => {
  const { user } = useAuth();
  const { settings: _settings } = usePlatform(); // available for future use
  void _settings; void user;
  const [files, setFiles] = useState<FileItem[]>(() => StorageService.getFiles());
  const [providers, setProviders] = useState<Record<AIProviderId, AIProviderConfig>>(() => StorageService.getProviders());
  const [selectedProvider, setSelectedProvider] = useState<AIProviderId>('gemini');
  const [mcpServers, setMcpServers] = useState<MCPServerConfig[]>(() => McpService.getServers());
  const [activeTab, setActiveTab] = useState<ActiveTab>('agent');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);

  const filesRef = useRef(files);
  useEffect(() => { filesRef.current = files; }, [files]);

  useEffect(() => { StorageService.saveFiles(files); }, [files]);
  useEffect(() => { StorageService.saveProviders(providers); }, [providers]);
  useEffect(() => { McpService.saveServers(mcpServers); }, [mcpServers]);

  const handleAgentWriteFile = useCallback((path: string, content: string): FileItem | null => {
    if (!path) return null;
    const result = FsService.writeFileAtPath(filesRef.current, path, content);
    filesRef.current = result.files;
    setFiles(result.files);
    return FsService.findFileById(result.files, result.fileId);
  }, []);

  const handleAgentDeleteFilePath = useCallback((path: string) => {
    const target = FsService.findFileByPath(filesRef.current, path);
    if (!target || target.isFolder) return;
    filesRef.current = FsService.deleteFile(filesRef.current, target.id);
    setFiles(prev => FsService.deleteFile(prev, target.id));
  }, []);

  const handleExecuteMcpTool = useCallback(async (
    server: MCPServerConfig, toolName: string, args: Record<string, any>
  ) => McpService.executeToolCall(server, toolName, args), []);

  const handleSelectModel = useCallback((providerId: AIProviderId, model: string) => {
    setProviders(prev => ({
      ...prev,
      [providerId]: { ...prev[providerId], selectedModel: model }
    }));
  }, []);

  return (
    <div className="relative flex flex-col h-screen w-screen overflow-hidden bg-[#0A0B10] text-slate-100 font-sans antialiased select-none">
      {/* Background Ambient Glows */}
      <div className="titanium-ambient" />

      {/* System Announcement Banner */}
      <MaintenanceBanner />

      {/* Top Header Command Center */}
      <TopNavigation
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        providers={providers}
        selectedProvider={selectedProvider}
        onSelectProvider={setSelectedProvider}
        onSelectModel={handleSelectModel}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenAdmin={() => setIsAdminOpen(true)}
        files={files}
      />

      {/* Main Workspace Stage */}
      <main className="relative z-10 flex-1 min-h-0 overflow-hidden p-3 sm:p-4">
        <div
          id={`panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          className="h-full w-full overflow-hidden rounded-2xl titanium-card"
        >
          {activeTab === 'agent' && (
            <AgentPanel
              files={files}
              activeFile={null}
              providers={providers}
              selectedProvider={selectedProvider}
              onSelectProvider={setSelectedProvider}
              onSelectModel={handleSelectModel}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onWriteFile={handleAgentWriteFile}
              onDeleteFilePath={handleAgentDeleteFilePath}
              onSelectFile={() => {}}
              mcpServers={mcpServers}
            />
          )}

          {activeTab === 'mcp' && (
            <McpPanel
              servers={mcpServers}
              onUpdateServers={setMcpServers}
              onExecuteTool={handleExecuteMcpTool}
              selectedProvider={selectedProvider}
              providers={providers}
            />
          )}

          {activeTab === 'skills' && (
            <SkillsPanel
              files={files}
              onUpdateFiles={setFiles}
            />
          )}
        </div>
      </main>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        providers={providers}
        onUpdateProvider={(updated) =>
          setProviders(prev => ({ ...prev, [updated.id]: updated }))
        }
        preferences={StorageService.getPreferences()}
        onUpdatePreferences={(p) => StorageService.savePreferences(p)}
      />

      {/* Full Admin Control Center */}
      <AdminModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
      />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <PlatformProvider>
        <AuthGate>
          <AppShell />
        </AuthGate>
      </PlatformProvider>
    </AuthProvider>
  );
};

export default App;
