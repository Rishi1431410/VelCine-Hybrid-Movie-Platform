import React, { useEffect, useState } from 'react';
import { Shield, Lock, Mail, Eye, EyeOff, ArrowRight, AlertCircle, UserPlus } from 'lucide-react';
import { AuthClient, AuthUserProfile } from '../../services/authClient';

interface AdminLoginPageProps {
  onAdminAuthenticated: (user: AuthUserProfile, token: string) => void;
  onBackHome: () => void;
}

export function AdminLoginPage({ onAdminAuthenticated, onBackHome }: AdminLoginPageProps) {
  const [adminExists, setAdminExists] = useState<boolean>(true);
  const [setupMode, setSetupMode] = useState<boolean>(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('VelCine Admin');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.adminExists === 'boolean') {
          setAdminExists(data.adminExists);
          if (!data.adminExists) {
            setSetupMode(true);
          }
        }
      })
      .catch(() => null);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Administrator email and password are required.');
      return;
    }

    setLoading(true);
    try {
      if (setupMode && !adminExists) {
        const resp = await fetch('/api/auth/admin/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email: email.trim(), password, username: username.trim() }),
        });
        const data = await resp.json();
        if (!resp.ok || !data?.user || !data?.token) {
          setErrorMsg(data?.error || 'Unable to initialize admin account.');
          return;
        }
        AuthClient.saveSession(data.token, data.user);
        onAdminAuthenticated(data.user, data.token);
        return;
      }

      const res = await AuthClient.login(email.trim(), password.trim());
      if (res.error || !res.user || !res.token) {
        setErrorMsg(res.error || 'Invalid administrator credentials.');
        return;
      }
      if (res.user.role !== 'admin') {
        await AuthClient.logout();
        setErrorMsg('Access denied: Administrator role is required for console access.');
        return;
      }
      onAdminAuthenticated(res.user, res.token);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      data-testid="admin-login-page"
      className="min-h-[82vh] flex items-center justify-center px-4 py-12 text-[#F4F1EA]"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#12151C] border border-white/10 shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#E11D48]/15 border border-[#E11D48]/30 flex items-center justify-center text-[#E11D48]">
            <Shield size={22} />
          </div>
          <h1 className="font-editorial text-2xl font-bold">
            {setupMode && !adminExists ? 'First-Run Admin Setup' : 'VelCine Admin Console'}
          </h1>
          <p className="text-xs text-[#8E95A5]">
            {setupMode && !adminExists
              ? 'No administrator account exists yet. Create the root operator account below (locks permanently once created).'
              : 'Authorized operator authentication required. Set VELCINE_ADMIN_EMAIL / VELCINE_ADMIN_PASSWORD in .env and run pnpm admin:seed if needed.'}
          </p>
        </div>

        {errorMsg && (
          <div
            data-testid="admin-login-error"
            className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2"
          >
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {setupMode && !adminExists && (
            <label className="block space-y-1.5 text-xs">
              <span className="text-[#8E95A5]">Operator Name</span>
              <div className="relative">
                <UserPlus size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
                />
              </div>
            </label>
          )}

          <label className="block space-y-1.5 text-xs">
            <span className="text-[#8E95A5]">Administrator Email</span>
            <div className="relative">
              <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
              <input
                type="email"
                required
                data-testid="admin-email-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@domain"
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#E11D48]"
              />
            </div>
          </label>

          <label className="block space-y-1.5 text-xs">
            <span className="text-[#8E95A5]">Password</span>
            <div className="relative">
              <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                data-testid="admin-password-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#E11D48]"
              />
              <button
                type="button"
                data-testid="toggle-password-visibility"
                aria-label="Toggle password visibility"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={loading}
            data-testid="admin-login-submit"
            className="w-full py-2.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <span>
              {loading
                ? 'Verifying...'
                : setupMode && !adminExists
                  ? 'Initialize Admin Account'
                  : 'Sign In to Admin Console'}
            </span>
            <ArrowRight size={14} />
          </button>
        </form>

        <div className="p-3.5 rounded-2xl bg-white/5 border border-white/5 space-y-1 text-left text-[11px] text-[#8E95A5]">
          <span className="font-mono uppercase font-bold text-[#F59E0B] tracking-wider block">Operator Quick Reference</span>
          <p>Local seed credentials default to configured .env values. If resetting or locked out, run <code className="text-[#F4F1EA] font-mono">pnpm admin:seed</code> in terminal.</p>
        </div>

        <div className="text-center pt-1">
          <button
            type="button"
            onClick={onBackHome}
            className="text-xs text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
          >
            Return to VelCine Home
          </button>
        </div>
      </div>
    </div>
  );
}
