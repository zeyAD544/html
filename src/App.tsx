import React, { useState, useEffect, useRef, useCallback } from 'react';
import { FileItem } from './types/ide';
import { AIProviderConfig, AIProviderId } from './types/ai';
import { MCPServerConfig } from './types/mcp';
import { StorageService } from './services/storageService';
import { FsService } from './services/fileSystem/fsService';
import { McpService } from './services/mcp/mcpService';
import { TopNavigation, ActiveTab } from './components/navigation/TopNavigation';
import { LeftSidebar } from './components/layout/LeftSidebar';
import { AgentPanel } from './components/agent/AgentPanel';
import { ChatPanel } from './components/chat/ChatPanel';
import { McpPanel } from './components/mcp/McpPanel';
import { SkillsPanel } from './components/skills/SkillsPanel';
import { HistoryPanel } from './components/history/HistoryPanel';
import { PreviewPanel } from './components/preview/PreviewPanel';
import { CavemanMode } from './services/ai/cavemanMode';
import { HistorySession } from './services/historyService';
import { SettingsModal } from './components/settings/SettingsModal';
import { AdminModal } from './components/admin/AdminModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { AuthModal } from './components/auth/AuthModal';
import { MaintenanceBanner, MaintenanceScreen } from './components/platform/SystemNotices';
import { UpdateLogsPanel } from './components/platform/UpdateLogsPanel';
import { AgenciaLandingPage } from './components/landing/AgenciaLandingPage';
import { Loader2 } from 'lucide-react';

/**
 * Root shell:
 *  - Loading → spinner
 *  - Not authenticated → Agencia landing page (with optional auth modal overlay)
 *  - Authenticated → full IDE experience
 */
const AppShell: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { settings } = usePlatform();
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Loading state
  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#060606] text-ink select-none">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-white animate-spin" />
          <span className="font-mono text-xs text-moon tracking-widest uppercase">
            Verifying secure session...
          </span>
        </div>
      </div>
    );
  }

  if (settings?.maintenanceMode && user?.role !== 'super_admin' && user?.role !== 'admin') {
    return <MaintenanceScreen />;
  }

  // Not authenticated → show Agencia landing page
  if (!isAuthenticated) {
    return (
      <>
        <AgenciaLandingPage
          onCta={() => setShowAuthModal(true)}
          onChat={() => setShowAuthModal(true)}
        />
        {showAuthModal && (
          <AuthModalOverlay onClose={() => setShowAuthModal(false)} />
        )}
      </>
    );
  }

  return <AppContent />;
};

/** Wraps the existing AuthModal with a close button and backdrop */
const AuthModalOverlay: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { isAuthenticated } = useAuth();

  // Auto-close when user logs in
  useEffect(() => {
    if (isAuthenticated) onClose();
  }, [isAuthenticated, onClose]);

  return (
    <>
      {/* Close button */}
      <button
        onClick={onClose}
        className="fixed top-6 right-6 z-[101] w-10 h-10 rounded-full flex items-center justify-center text-white/50 hover:text-white transition-colors"
        style={{
          background: 'rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(16px)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
        }}
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </svg>
      </button>
      <AuthModal />
    </>
  );
};

const AppContent: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const { settings: _settings } = usePlatform();
  void _settings; void user;
  const [files, setFiles] = useState<FileItem[]>(() => StorageService.getFiles());
  const [providers, setProviders] = useState<Record<AIProviderId, AIProviderConfig>>(() => StorageService.getProviders());
  const [selectedProvider, setSelectedProvider] = useState<AIProviderId>('gemini');
  const [mcpServers, setMcpServers] = useState<MCPServerConfig[]>(() => McpService.getServers());
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [caveman, setCaveman] = useState<boolean>(() => CavemanMode.get());
  const [reopen, setReopen] = useState<{
    panel: 'chat' | 'agent';
    session: HistorySession<any>;
    nonce: number;
  } | null>(null);

  const toggleCaveman = useCallback(() => {
    setCaveman(prev => {
      CavemanMode.set(!prev);
      return !prev;
    });
  }, []);

  const handleReopenSession = useCallback((panel: 'chat' | 'agent', session: HistorySession<any>) => {
    setReopen(prev => ({ panel, session, nonce: (prev?.nonce || 0) + 1 }));
    setActiveTab(panel);
  }, []);

  const filesRef = useRef(files);
  useEffect(() => { filesRef.current = files; }, [files]);

  useEffect(() => { StorageService.saveFiles(files); }, [files]);
  useEffect(() => { StorageService.saveProviders(providers); }, [providers]);
  useEffect(() => { McpService.saveServers(mcpServers); }, [mcpServers]);

  // Pre-warm caches on mount
  useEffect(() => {
    import('./services/ai/freeModelService').then(({ FreeModelService }) => {
      FreeModelService.getInfo();
      FreeModelService.checkGate();
    });
  }, []);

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

  const handleClearProject = useCallback(() => { setFiles([]); }, []);

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-[#060606] text-white font-sans antialiased select-none noise-overlay">
      {/* Background: ambient glow + parallax stars + grid */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="titanium-ambient" />
        <div className="stars-layer-1" />
        <div className="stars-layer-2" />
      </div>

      {/* System Announcement Banner */}
      <MaintenanceBanner />

      {/* What's New Panel */}
      <UpdateLogsPanel />

      {/* ── Left Sidebar ── */}
      <LeftSidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenAdmin={() => setIsAdminOpen(true)}
        isAdmin={isAdmin}
      />

      {/* ── Main Content Area ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Toolbar */}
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
          caveman={caveman}
          onToggleCaveman={toggleCaveman}
        />

        {/* Main Workspace */}
        <main className="relative z-10 flex-1 min-h-0 overflow-hidden">
          <div
            id={`panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`tab-${activeTab}`}
            className="h-full w-full overflow-hidden"
          >
            {/* Always mounted to preserve state across tab switches */}
            <div className={activeTab === 'agent' ? 'h-full w-full' : 'absolute inset-0 pointer-events-none opacity-0'}>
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
                caveman={caveman}
                reopenSession={reopen?.panel === 'agent' ? reopen : null}
                onOpenChat={() => setActiveTab('chat')}
                onClearProject={handleClearProject}
              />
            </div>

            <div className={activeTab === 'chat' ? 'h-full w-full' : 'absolute inset-0 pointer-events-none opacity-0'}>
              <ChatPanel
                providers={providers}
                selectedProvider={selectedProvider}
                onSelectProvider={setSelectedProvider}
                onSelectModel={handleSelectModel}
                onOpenSettings={() => setIsSettingsOpen(true)}
                caveman={caveman}
                reopenSession={reopen?.panel === 'chat' ? reopen : null}
<<<<<<< HEAD
                mcpServers={mcpServers}
=======
>>>>>>> 1c1b5cce86c23c348ba4ac9db74ef86d235e944e
              />
            </div>

            {activeTab === 'history' && (
              <HistoryPanel onReopen={handleReopenSession} />
            )}

            {activeTab === 'preview' && (
              <PreviewPanel files={files} />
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
      </div>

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
        <AppShell />
      </PlatformProvider>
    </AuthProvider>
  );
};

export default App;
