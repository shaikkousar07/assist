import { useState } from 'react';
import { Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import AssistLogo from './AssistLogo.jsx';

export default function AuthScreen({ onAuthenticated, theme, onToggleTheme }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isRegister = mode === 'register';

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    if (isRegister && !name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (isRegister && password.length < 8) {
      setError('Password must be at least 8 characters and include letters and a number.');
      return;
    }

    setSubmitting(true);
    try {
      await onAuthenticated(mode, {
        name: name.trim(),
        email: cleanEmail,
        password,
      });
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="flex min-h-screen w-full flex-col items-center justify-center px-4 py-10"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      <div className="absolute top-4 right-4">
        <button
          type="button"
          onClick={onToggleTheme}
          className="rounded-lg border px-3 py-1.5 text-xs font-medium transition"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          {theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>
      </div>

      <div
        className="animate-fade-in-up w-full max-w-md rounded-2xl border p-7 shadow-xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Brand */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <AssistLogo className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">
            {isRegister ? 'Create your Assist account' : 'Sign in to Assist'}
          </h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Private, authenticated AI chat protected with session security
          </p>
        </div>

        {/* Mode switch */}
        <div
          className="mb-5 grid grid-cols-2 rounded-xl border p-1"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="rounded-lg py-1.5 text-xs font-medium transition"
            style={{
              backgroundColor: !isRegister ? 'var(--bg-surface)' : 'transparent',
              color: !isRegister ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className="rounded-lg py-1.5 text-xs font-medium transition"
            style={{
              backgroundColor: isRegister ? 'var(--bg-surface)' : 'transparent',
              color: isRegister ? 'var(--text-primary)' : 'var(--text-muted)',
            }}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {isRegister && (
            <div>
              <label
                htmlFor="assist-name"
                className="mb-1.5 block text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Full name
              </label>
              <input
                id="assist-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={80}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          )}

          <div>
            <label
              htmlFor="assist-email"
              className="mb-1.5 block text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Email address
            </label>
            <input
              id="assist-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={254}
              className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="assist-password"
              className="mb-1.5 block text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Password
            </label>
            <div className="relative">
              <input
                id="assist-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isRegister ? 'Min 8 chars, letters & number' : 'Enter your password'}
                maxLength={128}
                className="w-full rounded-xl border py-2.5 pr-10 pl-3.5 text-sm outline-none transition"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 transition hover:opacity-80"
                style={{ color: 'var(--text-muted)' }}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-500">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: 'var(--accent-btn-bg)',
              color: 'var(--accent-btn-fg)',
            }}
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isRegister ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <div
          className="mt-5 flex items-center justify-center gap-1.5 text-[11px]"
          style={{ color: 'var(--text-muted)' }}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>HttpOnly cookie sessions · Rate-limited · Isolated chat history</span>
        </div>
      </div>
    </div>
  );
}
