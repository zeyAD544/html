import React from 'react';
import { ShieldAlert, AlertCircle, Info, Wrench } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { useAuth } from '../../context/AuthContext';

export const MaintenanceBanner: React.FC = () => {
  const { settings } = usePlatform();
  if (!settings?.announcementActive || !settings.announcementMessage) return null;

  const icon = settings.announcementType === 'alert'
    ? <ShieldAlert className="w-4 h-4 shrink-0" />
    : settings.announcementType === 'warning'
    ? <AlertCircle className="w-4 h-4 shrink-0" />
    : <Info className="w-4 h-4 shrink-0" />;

  const colors = {
    info: 'bg-indigo-600/20 border-indigo-500/40 text-indigo-200',
    warning: 'bg-amber-500/20 border-amber-500/40 text-amber-200',
    alert: 'bg-rose-600/20 border-rose-500/40 text-rose-200',
  }[settings.announcementType];

  return (
    <div className={`flex items-center gap-2.5 px-4 py-2.5 border-b text-xs font-medium ${colors}`}>
      {icon}
      {settings.announcementTitle && (
        <span className="font-bold">{settings.announcementTitle}:</span>
      )}
      <span>{settings.announcementMessage}</span>
    </div>
  );
};

export const MaintenanceScreen: React.FC = () => {
  const { logout } = useAuth();

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-[#0A0B10] text-ink select-none">
      <div className="titanium-ambient" />
      <div className="relative z-10 text-center max-w-md px-8 py-12 titanium-card border border-amber-500/30">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center mx-auto mb-5">
          <Wrench className="w-7 h-7 text-amber-400" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">System Maintenance</h2>
        <p className="text-sm text-moon leading-relaxed mb-6">
          The platform is currently undergoing scheduled maintenance. Please check back shortly.
        </p>
        <button
          onClick={() => logout()}
          className="btn btn-ghost px-4 py-2 text-xs"
        >
          Sign Out
        </button>
      </div>
    </div>
  );
};
