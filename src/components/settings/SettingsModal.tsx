import React, { useState } from 'react';
import { X, Sparkles, Code, Keyboard, Info, Check } from 'lucide-react';
import { AIProviderConfig, AIProviderId } from '../../types/ai';
import { EditorTheme, IDEPreferences } from '../../types/ide';
import { ProviderCard } from './ProviderCard';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  providers: Record<AIProviderId, AIProviderConfig>;
  onUpdateProvider: (provider: AIProviderConfig) => void;
  preferences: IDEPreferences;
  onUpdatePreferences: (prefs: IDEPreferences) => void;
}

type SettingsTab = 'ai' | 'editor' | 'shortcuts' | 'about';

const TABS: { id: SettingsTab; icon: React.ElementType; label: string; accent: string; activeBg: string }[] = [
  { id: 'ai',        icon: Sparkles,  label: 'AI Providers', accent: 'text-spectrum', activeBg: 'bg-spectrum/10 border-l-spectrum' },
  { id: 'editor',    icon: Code,      label: 'Editor',       accent: 'text-beam',     activeBg: 'bg-beam/10 border-l-beam'     },
  { id: 'shortcuts', icon: Keyboard,  label: 'Shortcuts',    accent: 'text-aurora',   activeBg: 'bg-aurora/10 border-l-aurora' },
  { id: 'about',     icon: Info,      label: 'About',        accent: 'text-flare',    activeBg: 'bg-flare/10 border-l-flare'   },
];

const SHORTCUTS = [
  { cmd: 'Save Current File',                         key: 'Ctrl + S' },
  { cmd: 'Quick Open / Find File',                    key: 'Ctrl + P' },
  { cmd: 'Command Palette',                           key: 'Ctrl + Shift + P' },
  { cmd: 'Inline AI Assistant',                       key: 'Ctrl + K' },
  { cmd: 'Toggle Terminal / Live Preview',            key: 'Ctrl + `' },
  { cmd: 'Global Search in Workspace',                key: 'Ctrl + Shift + F' },
  { cmd: 'Open Settings',                             key: 'Ctrl + ,' },
  { cmd: 'Close Active Tab',                          key: 'Ctrl + W' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  providers,
  onUpdateProvider,
  preferences,
  onUpdatePreferences,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('ai');

  if (!isOpen) return null;

  const themes: { id: EditorTheme; name: string }[] = [
    { id: 'vs-dark',       name: 'Dark Modern (VS Code)' },
    { id: 'one-dark-pro',  name: 'One Dark Pro' },
    { id: 'dracula',       name: 'Dracula' },
    { id: 'monokai',       name: 'Monokai' },
    { id: 'hc-black',      name: 'High Contrast Dark' },
    { id: 'vs-light',      name: 'Light Modern' },
    { id: 'github-light',  name: 'GitHub Light' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      style={{ background: 'rgba(10,14,26,0.85)', backdropFilter: 'blur(16px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-title"
          className="boot w-full max-w-4xl flex flex-col overflow-hidden border border-line"
          style={{
            height: 'min(86vh, 860px)',
            background: 'var(--color-panel)',
            boxShadow: '0 32px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(164,143,255,0.08), 0 0 60px rgba(99,102,241,0.04)',
            borderRadius: 'var(--radius-xl)',
          }}
        >
        {/* ── Header ── */}
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-line bg-rail">
          <div className="flex flex-col gap-px">
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-spectrum leading-none">
              Observatory · configuration
            </p>
            <h3
              id="settings-title"
              className="text-[16px] font-semibold text-ink leading-tight tracking-tight"
              style={{ fontFamily: '"Space Grotesk", "Inter", sans-serif' }}
            >
              Settings
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close settings"
            className="interactive flex items-center justify-center w-8 h-8 rounded-lg border border-transparent text-faint hover:text-moon hover:bg-raised hover:border-line transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── Body ── */}
        <div className="flex-1 flex overflow-hidden min-h-0">

          {/* Sidebar nav */}
          <nav
            aria-label="Settings sections"
            className="w-52 shrink-0 border-r border-line p-2.5 flex flex-col gap-0.5"
            style={{ background: 'var(--color-deepwell)' }}
          >
            {TABS.map(({ id, icon: Icon, label, accent, activeBg }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={[
                    'interactive flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-left font-mono text-[11px] border-l-2 transition-all',
                    active
                      ? `${activeBg} ${accent} font-medium`
                      : 'border-l-transparent text-faint hover:text-moon hover:bg-raised/50',
                  ].join(' ')}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Content */}
          <div className="flex-1 overflow-y-auto panel-scroll p-6">

            {/* ── AI Providers ── */}
            {activeTab === 'ai' && (
              <div className="flex flex-col gap-6">
                <div>
                  <h4
                    className="text-[18px] font-semibold text-ink mb-1 tracking-tight"
                    style={{ fontFamily: '"Space Grotesk", "Inter", sans-serif' }}
                  >
                    Universal AI engine
                  </h4>
                  <p className="text-[13px] text-moon max-w-lg leading-relaxed">
                    Add API keys or local endpoints. Everything stays in your browser — nothing leaves unless you send a request.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(Object.keys(providers) as AIProviderId[])
                    .filter(pid => pid !== 'ollama') // local Ollama models removed
                    .map(pid => (
                      <ProviderCard key={pid} provider={providers[pid]} onUpdate={onUpdateProvider} />
                    ))}
                </div>
              </div>
            )}

            {/* ── Editor ── */}
            {activeTab === 'editor' && (
              <div className="flex flex-col gap-5 max-w-xl">
                <div>
                  <h4
                    className="text-[18px] font-semibold text-ink mb-1 tracking-tight"
                    style={{ fontFamily: '"Space Grotesk", "Inter", sans-serif' }}
                  >
                    Editor preferences
                  </h4>
                  <p className="text-[13px] text-moon leading-relaxed">
                    Customize Monaco editor appearance, formatting, and layout.
                  </p>
                </div>

                {/* Theme */}
                <SettingRow label="Color Theme" description="Editor syntax and UI color scheme">
                  <select
                    value={preferences.theme}
                    onChange={e => onUpdatePreferences({ ...preferences, theme: e.target.value as EditorTheme })}
                    className="obs-input px-3 py-2 cursor-pointer w-52"
                  >
                    {themes.map(t => (
                      <option key={t.id} value={t.id} style={{ background: 'var(--color-panel)', color: 'var(--color-ink)' }}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </SettingRow>

                {/* Font size */}
                <SettingRow label="Font size" description="Editor font size in pixels (10–32)">
                  <input
                    type="number" min={10} max={32}
                    value={preferences.fontSize}
                    onChange={e => onUpdatePreferences({ ...preferences, fontSize: parseInt(e.target.value) || 14 })}
                    className="obs-input px-3 py-2 w-20 text-center"
                  />
                </SettingRow>

                {/* Tab size */}
                <SettingRow label="Tab size" description="Number of spaces a tab equals">
                  <input
                    type="number" min={2} max={8}
                    value={preferences.tabSize}
                    onChange={e => onUpdatePreferences({ ...preferences, tabSize: parseInt(e.target.value) || 2 })}
                    className="obs-input px-3 py-2 w-20 text-center"
                  />
                </SettingRow>

                {/* Toggles */}
                {([
                  { key: 'minimap',                label: 'Minimap',                  desc: 'Show code minimap on the right side'           },
                  { key: 'bracketPairColorization', label: 'Bracket colorization',     desc: 'Color matching brackets for readability'       },
                  { key: 'quickSuggestions',        label: 'Quick suggestions',        desc: 'Show completions automatically while typing'   },
                  { key: 'inlineSuggestions',       label: 'Inline suggestions',       desc: 'Ghost-text completions — press Tab to accept'  },
                ] as const).map(({ key, label, desc }) => (
                  <SettingRow key={key} label={label} description={desc}>
                    <Toggle
                      checked={!!preferences[key]}
                      onChange={v => onUpdatePreferences({ ...preferences, [key]: v })}
                    />
                  </SettingRow>
                ))}

                {/* Word wrap */}
                <SettingRow label="Word wrap" description="Wrap long lines to fit viewport width">
                  <Toggle
                    checked={preferences.wordWrap === 'on'}
                    onChange={v => onUpdatePreferences({ ...preferences, wordWrap: v ? 'on' : 'off' })}
                  />
                </SettingRow>
              </div>
            )}

            {/* ── Shortcuts ── */}
            {activeTab === 'shortcuts' && (
              <div className="flex flex-col gap-5">
                <div>
                  <h4
                    className="text-[18px] font-semibold text-ink mb-1 tracking-tight"
                    style={{ fontFamily: '"Space Grotesk", "Inter", sans-serif' }}
                  >
                    Keyboard shortcuts
                  </h4>
                  <p className="text-[13px] text-moon leading-relaxed">
                    VS Code–compatible hotkeys for maximum speed.
                  </p>
                </div>
                <div
                  className="overflow-hidden border border-line"
                  style={{ borderRadius: 'var(--radius-lg)' }}
                >
                  {SHORTCUTS.map((s, i) => (
                    <div
                      key={i}
                      className={[
                        'flex items-center justify-between px-4 py-2.5 text-[12px]',
                        i < SHORTCUTS.length - 1 ? 'border-b border-line' : '',
                      ].join(' ')}
                      style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(21,26,43,0.35)' }}
                    >
                      <span className="text-moon">{s.cmd}</span>
                      <kbd
                        className="font-mono text-[11px] text-ink px-2.5 py-1 border border-edge"
                        style={{
                          background: 'var(--color-raised)',
                          borderRadius: 'var(--radius-sm)',
                          boxShadow: '0 1px 0 var(--color-edge)',
                        }}
                      >
                        {s.key}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── About ── */}
            {activeTab === 'about' && (
              <div className="flex flex-col gap-5 max-w-sm">
                <div
                  className="w-11 h-11 flex items-center justify-center border border-flare/30"
                  style={{ background: 'rgba(240,180,84,0.08)', borderRadius: 'var(--radius-md)' }}
                >
                  <span
                    className="text-[22px] font-bold text-flare leading-none"
                    style={{ fontFamily: '"Space Grotesk", "Inter", sans-serif' }}
                  >
                    Z
                  </span>
                </div>

                <div>
                  <h4
                    className="text-[22px] font-semibold text-ink mb-2 tracking-tight"
                    style={{ fontFamily: '"Space Grotesk", "Inter", sans-serif' }}
                  >
                    ZeyAD IDE
                  </h4>
                  <p className="text-[13px] text-moon leading-relaxed">
                    A browser-native workspace with Monaco editing and a multi-provider AI agent. Built for building fast, locally.
                  </p>
                </div>

                <div
                  className="border border-line font-mono text-[11px] text-moon space-y-1.5 p-4"
                  style={{ background: 'var(--color-deepwell)', borderRadius: 'var(--radius-lg)' }}
                >
                  {[
                    ['Author',     'ZeyAD'],
                    ['Version',    '2.4.0 (Studio Release)'],
                    ['Engine',     'Monaco Editor v0.52.0'],
                    ['AI',         'Universal Stream (SSE/REST)'],
                    ['Languages',  '60+ syntax highlights'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex gap-3">
                      <span className="text-faint w-20 shrink-0">{k}</span>
                      <span className="text-ink">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Footer ── */}
        <div
          className="shrink-0 px-6 py-3 border-t border-line flex justify-end"
          style={{ background: 'rgba(11,14,24,0.70)' }}
        >
          <button onClick={onClose} className="btn btn-primary">
            <Check className="w-3.5 h-3.5" />
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

/* ── Helpers ── */

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-line last:border-0">
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="text-[13px] text-ink font-medium">{label}</span>
        {description && (
          <span className="font-mono text-[10px] text-faint">{description}</span>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="toggle"
    >
      <span className="toggle__knob" />
    </button>
  );
}
