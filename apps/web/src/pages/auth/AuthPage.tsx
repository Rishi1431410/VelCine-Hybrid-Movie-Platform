import React, { useState } from 'react';
import { Mail, Lock, User, Eye, EyeOff, ArrowRight, AlertCircle } from 'lucide-react';
import { AuthClient, AuthUserProfile } from '../../services/authClient';
import { VelCineBrandMark } from '../../components/brand/VelCineLogo';
import { useBrandLogo } from '../../context/BrandContext';

interface AuthPageProps {
  mode: 'login' | 'signup';
  onSwitchMode: (nextMode: 'login' | 'signup') => void;
  onAuthSuccess: (user: AuthUserProfile, token: string) => void;
  onContinueAsGuest: () => void;
  onInfoToast?: (title: string, desc: string) => void;
}

export function AuthPage({
  mode,
  onSwitchMode,
  onAuthSuccess,
  onContinueAsGuest,
  onInfoToast,
}: AuthPageProps) {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isSignup = mode === 'signup';

  const { logoPreset, customLogoUrl } = useBrandLogo();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = isSignup
        ? await AuthClient.signup({ email: email.trim(), password, username: username.trim() || undefined })
        : await AuthClient.login(email.trim(), password);

      if (res.error || !res.user || !res.token) {
        setErrorMsg(res.error || 'Authentication failed.');
        return;
      }
      onAuthSuccess(res.user, res.token);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    const res = await AuthClient.getGoogleOAuthUrl();
    if (res.configured && res.url && typeof window !== 'undefined') {
      window.location.href = res.url;
      return;
    }
    const msg =
      res.message ||
      'Google OAuth credentials are not configured in this local environment. Use Email & Password or Guest Mode.';
    setErrorMsg(msg);
    onInfoToast?.('Google Sign-In Setup', msg);
  };

  return (
    <div
      data-testid="auth-page"
      className="min-h-[75vh] flex items-center justify-center px-4 py-12 text-[#F4F1EA]"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#12151C] border border-white/10 shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5 text-center">
          <div className="inline-flex items-center gap-2 justify-center mb-1">
            <VelCineBrandMark preset={logoPreset} customUrl={customLogoUrl} size={30} />
          </div>
          <h1 className="font-editorial text-2xl font-bold">
            {isSignup ? 'Create Your Account' : 'Welcome Back'}
          </h1>
          <p className="text-xs text-[#8E95A5]">
            {isSignup
              ? 'Sync watchlists, audio preferences, and watch progress seamlessly — guest data merges automatically.'
              : 'Sign in to access your watchlist, resume points, and personal taste profile.'}
          </p>
        </div>

        {errorMsg && (
          <div
            data-testid="auth-error-msg"
            className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2"
          >
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignup && (
            <label className="block space-y-1.5 text-xs">
              <span className="text-[#8E95A5]">Display Name</span>
              <div className="relative">
                <User size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Cinema Member"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#E11D48]"
                />
              </div>
            </label>
          )}

          <label className="block space-y-1.5 text-xs">
            <span className="text-[#8E95A5]">Email Address</span>
            <div className="relative">
              <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8E95A5]" />
              <input
                type="email"
                required
                data-testid="auth-email-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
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
                data-testid="auth-password-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#E11D48]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={loading}
            data-testid="auth-submit-btn"
            className="w-full py-2.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <span>{loading ? 'Please wait...' : isSignup ? 'Create Account' : 'Sign In'}</span>
            <ArrowRight size={14} />
          </button>
        </form>

        <div className="relative flex items-center justify-center">
          <span className="w-full border-t border-white/10" />
          <span className="px-3 bg-[#12151C] text-[10px] font-mono uppercase text-[#8E95A5]">or</span>
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          className="w-full py-2.5 rounded-xl bg-white text-[#08090C] hover:bg-zinc-200 text-xs font-semibold cursor-pointer transition-colors"
        >
          Continue with Google
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[#8E95A5]">
          <button
            type="button"
            onClick={() => onSwitchMode(isSignup ? 'login' : 'signup')}
            className="hover:text-[#F4F1EA] underline cursor-pointer"
          >
            {isSignup ? 'Already have an account? Sign In' : 'Need an account? Sign Up'}
          </button>
          <button
            type="button"
            onClick={onContinueAsGuest}
            className="hover:text-[#F59E0B] cursor-pointer font-medium"
          >
            Continue as Guest
          </button>
        </div>
      </div>
    </div>
  );
}
