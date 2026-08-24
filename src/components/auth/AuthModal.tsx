import React, { useState } from 'react';
import { Lock, User, Sparkles, Shield, ArrowRight, Eye, EyeOff, Loader2, KeyRound, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePlatform } from '../../context/PlatformContext';

export const AuthModal: React.FC = () => {
  const { login, register } = useAuth();
  const { settings } = usePlatform();
  const registrationEnabled = settings?.registrationEnabled ?? true;
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Please enter both username and password.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      if (isRegister) {
        await register(username.trim(), password);
      } else {
        await login(username.trim(), password);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const fillAdmin = () => {
    setIsRegister(false);
    setUsername('admin');
    setPassword('admin123');
    setError(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl animate-fade-in select-none">
      {/* Background Ambient Glows */}
      <div className="titanium-ambient" />

      <div className="relative z-10 w-full max-w-md titanium-card p-6 sm:p-8 overflow-hidden shadow-2xl border border-white/15">
        {/* Top Glow Accent */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-1.5 bg-gradient-to-r from-indigo-500 via-purple-500 to-rose-500 rounded-full blur-[1px]" />

        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-rose-500 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-indigo-500/25">
            <Shield className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isRegister ? 'Create Platform Account' : 'Welcome to Antigravity IDE'}
          </h2>
          <p className="text-xs text-moon mt-1">
            {isRegister
              ? 'Join to access high-speed AI Agent workflows and MCP tools'
              : 'Sign in to access your models, workspace, and tools'}
          </p>
        </div>

        {/* Switcher Tabs */}
        <div className="flex p-1 bg-white/5 border border-white/10 rounded-xl mb-6">
          <button
            type="button"
            onClick={() => { setIsRegister(false); setError(null); }}
            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              !isRegister ? 'bg-indigo-600 text-white shadow-md' : 'text-moon hover:text-white'
            }`}
          >
            Sign In
          </button>
          {registrationEnabled && (
            <button
              type="button"
              onClick={() => { setIsRegister(true); setError(null); }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                isRegister ? 'bg-indigo-600 text-white shadow-md' : 'text-moon hover:text-white'
              }`}
            >
              Register
            </button>
          )}
        </div>

        {/* Registration disabled notice */}
        {!registrationEnabled && (
          <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>New registrations are currently disabled by the administrator.</span>
          </div>
        )}

        {/* Error Notice */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <span>⚠️</span>
            <span className="flex-1">{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-mono text-[10px] font-semibold text-moon uppercase tracking-wider mb-1.5">
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-faint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="Enter username"
                className="obs-input w-full pl-9 pr-3 py-2.5 text-sm"
                autoFocus
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[10px] font-semibold text-moon uppercase tracking-wider mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-faint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="obs-input w-full pl-9 pr-10 py-2.5 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-faint hover:text-white"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full btn btn-primary py-2.5 rounded-xl font-semibold flex items-center justify-center gap-2 mt-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Authenticating...</span>
              </>
            ) : (
              <>
                <span>{isRegister ? 'Create Account' : 'Sign In to Workspace'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Quick Administrator Seed Helper */}
        <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-faint">
          <span>First time setup?</span>
          <button
            type="button"
            onClick={fillAdmin}
            className="text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1 hover:underline"
          >
            <KeyRound className="w-3 h-3" />
            <span>Use Admin Login (admin / admin123)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
