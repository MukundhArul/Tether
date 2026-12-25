import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2, Eye, EyeOff } from 'lucide-react';
import AuthShell from './AuthShell';

export default function SignUpPage() {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    const { error: signUpError, data } = await signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin + '/',
        data: {
          username: username.trim() || email.split('@')[0]
        }
      }
    });

    if (signUpError) {
      setError(signUpError.message);
      setLoading(false);
    } else if (data?.user?.identities?.length === 0) {
      setError('An account with this email already exists.');
      setLoading(false);
    } else if (data?.session) {
      navigate('/');
    } else {
      setMessage('Check your email for the confirmation link.');
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start managing your pipeline with Tether CRM"
    >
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
          <label htmlFor="username" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Username</label>
          <input id="username" autoComplete="username"
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full h-10 px-3.5 text-sm tether-input"
            placeholder="johndoe"
          />
        </div>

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

        <div>
          <label htmlFor="new-password" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Password</label>
          <div className="relative">
            <input id="new-password" autoComplete="new-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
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

        <button
          type="submit"
          disabled={loading || !!message}
          className="w-full h-10 mt-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 shadow-sm shadow-primary-500/20"
        >
          {loading && <Loader2 size={16} className="animate-spin" />}
          Create Account
        </button>
      </form>

      <div className="mt-5 pt-5 border-t border-slate-100 dark:border-white/[0.06] text-center text-xs text-slate-500 dark:text-slate-400">
        Already have an account?{' '}
        <Link to="/sign-in" className="text-primary-600 dark:text-primary-400 hover:underline font-semibold">
          Sign in
        </Link>
      </div>
    </AuthShell>
  );
}
