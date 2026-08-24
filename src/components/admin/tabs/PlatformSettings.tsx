import React, { useState, useEffect } from 'react';
import { Settings, Save, Megaphone, ShieldAlert, Cpu } from 'lucide-react';
import { PlatformSettings as IPlatformSettings } from '../../../types/admin';
import { AuthClient } from '../../../services/auth/authClient';

export const PlatformSettings: React.FC = () => {
  const [settings, setSettings] = useState<IPlatformSettings | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    AuthClient.request<{ success: boolean; settings: IPlatformSettings }>('/api/admin/settings')
      .then(res => setSettings(res.settings))
      .catch(console.error);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      await AuthClient.request('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify(settings),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (!settings) return <div className="p-8 text-moon">Loading settings...</div>;

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-2xl text-xs">
      <div>
        <h3 className="font-bold text-white text-sm">System Platform Settings</h3>
        <p className="text-moon">Global configuration switches, system announcements, and maintenance modes.</p>
      </div>

      {/* Security & Access Toggles */}
      <div className="obs-card p-5 border border-white/10 space-y-4">
        <h4 className="text-xs font-semibold text-white font-mono uppercase tracking-wider">Access & Security Switches</h4>

        <div className="flex items-center justify-between py-2 border-b border-white/5">
          <div>
            <div className="font-semibold text-white">Public User Registration</div>
            <div className="text-faint text-[11px]">Allow new visitors to register accounts from the login screen.</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.registrationEnabled}
            onClick={() => setSettings({ ...settings, registrationEnabled: !settings.registrationEnabled })}
            className="toggle"
          >
            <span className="toggle__knob" />
          </button>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-white/5">
          <div>
            <div className="font-semibold text-white">Maintenance Mode</div>
            <div className="text-faint text-[11px]">Lock platform for non-admin users with an active maintenance screen.</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.maintenanceMode}
            onClick={() => setSettings({ ...settings, maintenanceMode: !settings.maintenanceMode })}
            className="toggle"
          >
            <span className="toggle__knob" />
          </button>
        </div>
      </div>

      {/* Announcement Banner */}
      <div className="obs-card p-5 border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-white font-mono uppercase tracking-wider flex items-center gap-1.5">
            <Megaphone className="w-3.5 h-3.5 text-indigo-400" />
            <span>Platform Broadcast Announcement</span>
          </h4>
          <button
            type="button"
            role="switch"
            aria-checked={settings.announcementActive}
            onClick={() => setSettings({ ...settings, announcementActive: !settings.announcementActive })}
            className="toggle"
          >
            <span className="toggle__knob" />
          </button>
        </div>

        <div>
          <label className="block text-moon mb-1">Headline</label>
          <input
            type="text"
            value={settings.announcementTitle}
            onChange={e => setSettings({ ...settings, announcementTitle: e.target.value })}
            className="obs-input w-full p-2"
          />
        </div>

        <div>
          <label className="block text-moon mb-1">Message Body</label>
          <textarea
            rows={2}
            value={settings.announcementMessage}
            onChange={e => setSettings({ ...settings, announcementMessage: e.target.value })}
            className="obs-input w-full p-2"
          />
        </div>

        <div>
          <label className="block text-moon mb-1">Banner Alert Level</label>
          <select
            value={settings.announcementType}
            onChange={e => setSettings({ ...settings, announcementType: e.target.value as any })}
            className="obs-input w-full p-2"
          >
            <option value="info">Info (Indigo)</option>
            <option value="warning">Notice / Warning (Amber)</option>
            <option value="alert">Critical Alert (Rose)</option>
          </select>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button type="submit" className="btn btn-primary px-4 py-2 text-xs flex items-center gap-2">
          <Save className="w-3.5 h-3.5" />
          <span>Save Platform Settings</span>
        </button>
        {saved && <span className="text-xs text-emerald-400 font-medium">✓ Settings saved!</span>}
      </div>
    </form>
  );
};
