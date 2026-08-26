import React, { useState } from 'react';
import { 
  BarChart3, 
  Users, 
  Cpu, 
  Gauge, 
  ShieldAlert, 
  Settings, 
  FileText, 
  X, 
  Shield, 
  LogOut, 
  Globe, 
  Bell 
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AnalyticsDashboard } from './tabs/AnalyticsDashboard';
import { UserManagement } from './tabs/UserManagement';
import { ModelManagement } from './tabs/ModelManagement';
import { UsageLimits } from './tabs/UsageLimits';
import { AccountModeration } from './tabs/AccountModeration';
import { PlatformSettings } from './tabs/PlatformSettings';
import { AuditLogs } from './tabs/AuditLogs';
import { ProviderManagement } from './tabs/ProviderManagement';
import { UpdatesManagement } from './tabs/UpdatesManagement';

export type AdminTab = 'analytics' | 'users' | 'providers' | 'models' | 'limits' | 'moderation' | 'settings' | 'audit' | 'updates';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TABS: { id: AdminTab; label: string; icon: React.ElementType; roles: string[] }[] = [
  { id: 'analytics',   label: 'Analytics & Trends', icon: BarChart3,   roles: ['super_admin', 'admin', 'moderator', 'analyst'] },
  { id: 'users',       label: 'User Management',   icon: Users,       roles: ['super_admin', 'admin'] },
  { id: 'providers',   label: 'AI Providers',      icon: Globe,       roles: ['super_admin', 'admin'] },
  { id: 'models',      label: 'AI Models & Vault', icon: Cpu,         roles: ['super_admin', 'admin'] },
  { id: 'limits',      label: 'Quotas & Limits',   icon: Gauge,       roles: ['super_admin', 'admin'] },
  { id: 'moderation',  label: 'Account Moderation',icon: ShieldAlert, roles: ['super_admin', 'admin', 'moderator'] },
  { id: 'settings',    label: 'Platform Settings', icon: Settings,    roles: ['super_admin', 'admin'] },
  { id: 'audit',       label: 'Audit Trail',       icon: FileText,    roles: ['super_admin', 'admin', 'analyst'] },
  { id: 'updates',     label: 'Update Logs',        icon: Bell,        roles: ['super_admin', 'admin'] },
];

export const AdminModal: React.FC<AdminModalProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');

  if (!isOpen) return null;

  const allowedTabs = TABS.filter(t => user?.role === 'super_admin' || t.roles.includes(user?.role || ''));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-2xl animate-fade-in select-none">
      <div className="relative w-full h-full max-w-7xl titanium-card flex flex-col md:flex-row overflow-hidden shadow-2xl border border-white/15">
        
        {/* Sidebar Navigation */}
        <aside className="w-full md:w-64 bg-black/40 border-b md:border-b-0 md:border-r border-white/10 flex flex-col justify-between shrink-0 p-4">
          <div>
            {/* Admin Header */}
            <div className="flex items-center gap-3 px-2 py-3 mb-4">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-rose-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-500/20 text-white">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-white text-sm">Admin Control Center</h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span className="font-mono text-[9px] uppercase tracking-wider text-moon">
                    {user?.role.replace('_', ' ')}
                  </span>
                </div>
              </div>
            </div>

            {/* Nav Tabs */}
            <nav className="space-y-1">
              {allowedTabs.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    onClick={() => setActiveTab(id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-xs transition-all ${
                      active
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                        : 'text-moon hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* User footer */}
          <div className="pt-4 border-t border-white/10 flex items-center justify-between px-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center font-bold text-xs">
                {user?.username[0]?.toUpperCase()}
              </div>
              <div className="text-xs">
                <div className="font-semibold text-white truncate max-w-[100px]">{user?.username}</div>
                <div className="text-[10px] text-faint font-mono">Operator</div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-moon hover:text-white hover:bg-white/10"
              title="Close Admin Panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* Main Content Stage */}
        <main className="flex-1 min-h-0 flex flex-col bg-black/20 overflow-hidden">
          {/* Header Mast */}
          <div className="h-14 border-b border-white/10 px-6 flex items-center justify-between shrink-0">
            <h3 className="font-bold text-white text-base capitalize">
              {TABS.find(t => t.id === activeTab)?.label}
            </h3>
            <button
              onClick={onClose}
              className="btn btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              <span>Exit Admin</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Tab Body */}
          <div className="flex-1 min-h-0 overflow-y-auto panel-scroll p-6">
            {activeTab === 'analytics' && <AnalyticsDashboard />}
            {activeTab === 'users' && <UserManagement />}
            {activeTab === 'providers' && <ProviderManagement />}
            {activeTab === 'models' && <ModelManagement />}
            {activeTab === 'limits' && <UsageLimits />}
            {activeTab === 'moderation' && <AccountModeration />}
            {activeTab === 'settings' && <PlatformSettings />}
            {activeTab === 'audit' && <AuditLogs />}
            {activeTab === 'updates' && <UpdatesManagement />}
          </div>
        </main>
      </div>
    </div>
  );
};
