import { isSupabaseConfigured } from '../lib/supabaseClient';
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import AuthShell from './AuthShell';

export default function SignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const { signIn, resetPasswordForEmail } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    if (forgotMode) {
      const { error: resetError } = await resetPasswordForEmail(email.trim());
      setLoading(false);
      if (resetError) {
        setError(resetError.message);
      } else {
        setMessage('If an account exists for that email, a password reset link has been sent.');
      }
      return;
    }

    const { error: signInError } = await signIn({ email, password });

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
    } else {
      navigate('/');
    }
  };

  return (
    <AuthShell
      title={forgotMode ? 'Reset your password' : 'Welcome back'}
      subtitle={forgotMode ? 'Enter your email and we will send a recovery link' : 'Sign in to your Tether CRM workspace'}
    >
      {!isSupabaseConfigured && <p role="alert" className="mb-4 text-sm text-amber-700">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local, then restart Tether.</p>}
      {error && (
        <div role="alert" className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 rounded-lg p-3 text-xs mb-4">
          {error}
        </div>
      )}

      {message && (
        <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-lg p-3 text-xs mb-4">
          {message}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Email address</label>
          <input id="email" autoComplete="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full h-10 px-3.5 text-sm tether-input"
            placeholder="you@company.com"
          />
        </div>

        {!forgotMode && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="current-password" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Password</label>
              <button
                type="button"
                onClick={() => {
                  setForgotMode(true);
                  setError('');
                  setMessage('');
                }}
                className="text-[11px] font-semibold text-primary-600 dark:text-primary-400 hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input id="current-password" autoComplete="current-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 pl-3.5 pr-10 text-sm tether-input"
                placeholder="••••••••"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(p => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full h-10 mt-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 shadow-sm shadow-primary-500/20"
        >
          {loading && <Loader2 size={16} className="animate-spin" />}
          {forgotMode ? 'Send Reset Link' : 'Sign in'}
        </button>
      </form>

      <div className="mt-5 pt-5 border-t border-slate-100 dark:border-white/[0.06] text-center text-xs text-slate-500 dark:text-slate-400">
        {forgotMode ? (
          <button
            type="button"
            onClick={() => {
              setForgotMode(false);
              setError('');
              setMessage('');
            }}
            className="inline-flex items-center gap-1.5 text-primary-600 dark:text-primary-400 hover:underline font-semibold"
          >
            <ArrowLeft size={13} />
            Back to Sign in
          </button>
        ) : (
          <>
            Don&apos;t have an account?{' '}
            <Link to="/sign-up" className="text-primary-600 dark:text-primary-400 hover:underline font-semibold">
              Sign up
            </Link>
          </>
        )}
      </div>
    </AuthShell>
  );
}
