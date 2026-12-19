import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, Camera, Check, Eye, EyeOff, Loader2, X } from 'lucide-react';
import { ApiError, apiRequest, fileToDataUrl, setAuthToken } from '../lib/api';
import { getPasswordChecks } from '../lib/format';
import type { AppRoute, UserProfile } from '../types';
import { ConnectlyLogo } from './BrandMark';

interface AuthViewProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
  onAuthenticated: (user: UserProfile) => void;
  onNavigate: (route: AppRoute) => void;
}

export function AuthView({ mode, onSwitchMode, onAuthenticated, onNavigate }: AuthViewProps) {
  const [identifier, setIdentifier] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const passwordChecks = getPasswordChecks(password);
  const strengthCount = passwordChecks.filter((c) => c.met).length;

  async function handleAvatarSelect(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      setAvatarDataUrl(dataUrl);
      setFieldErrors((prev) => ({ ...prev, avatar: '' }));
    } catch (err) {
      setFieldErrors((prev) => ({
        ...prev,
        avatar: err instanceof Error ? err.message : 'Unable to load image.',
      }));
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});

    if (mode === 'login') {
      if (!identifier.trim() || !password) {
        setError('Please enter both your username or email and password.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier: identifier.trim(), password, remember }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to sign in. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Client-side validation mirroring backend rules
    const nextFieldErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      nextFieldErrors.fullName = 'Please enter your full name.';
    }
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username.trim())) {
      nextFieldErrors.username = 'Use 3–24 letters, numbers, or underscores.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      nextFieldErrors.email = 'Please enter a valid email address.';
    }
    if (strengthCount < 4) {
      nextFieldErrors.password = 'Password must meet all four requirements below.';
    }
    if (password !== confirmPassword) {
      nextFieldErrors.confirmPassword = 'Passwords do not match.';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError(Object.values(nextFieldErrors)[0]);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          username: username.trim().toLowerCase(),
          email: email.trim().toLowerCase(),
          password,
          confirmPassword,
          avatarDataUrl: avatarDataUrl || '',
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Unable to create your account. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F7FC] text-[#25243A] dark:bg-[#11111C] dark:text-[#F2F2FA]">
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-12 px-6 py-10 lg:grid-cols-12">
        {/* Left editorial panel */}
        <div className="hidden flex-col justify-between lg:col-span-5 lg:flex">
          <div>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'landing' })}
              className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#6E6E86] transition-colors hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:text-[#F2F2FA]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to home
            </button>
            <div className="mt-12 flex items-center gap-3">
              <ConnectlyLogo size={36} />
              <span className="font-display text-2xl font-bold tracking-tight">Connectly</span>
            </div>
            <h1 className="mt-6 font-display text-4xl font-bold leading-tight tracking-tight [text-wrap:balance]">
              {mode === 'login' ? 'Welcome back to your circle.' : 'Share your story with Connectly.'}
            </h1>
            <p className="mt-4 max-w-sm text-base leading-relaxed text-[#6E6E86] dark:text-[#A0A0BA]">
              Connect. Share. Discover. Follow people you admire, publish moments that matter, and join real threads.
            </p>
          </div>
          <div className="mt-12 overflow-hidden rounded-3xl border border-[#E8E7F0] dark:border-[#2A2940]">
            <img
              src="/src/assets/images/post_artisan_coffee_1797693278311.jpg"
              alt="Ceramic latte cup and sketchbook on a sunlit stone table"
              referrerPolicy="no-referrer"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        </div>

        {/* Right form card */}
        <div className="mx-auto w-full max-w-md lg:col-span-7">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'landing' })}
              className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#6E6E86] dark:text-[#A0A0BA]"
            >
              <ArrowLeft className="h-4 w-4" />
              Home
            </button>
            <div className="flex items-center gap-2">
              <ConnectlyLogo size={26} />
              <span className="font-display text-lg font-bold">Connectly</span>
            </div>
          </div>

          <div className="rounded-3xl border border-[#E8E7F0] bg-white p-7 sm:p-9 dark:border-[#2A2940] dark:bg-[#191827]">
            <div className="mb-6 flex items-center gap-1 rounded-xl bg-[#F0EFF8] p-1 dark:bg-[#232236]">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setFieldErrors({});
                  onSwitchMode('login');
                }}
                className={`flex-1 cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                  mode === 'login'
                    ? 'bg-white text-[#25243A] shadow-sm dark:bg-[#191827] dark:text-[#F2F2FA]'
                    : 'text-[#6E6E86] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:text-[#F2F2FA]'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setFieldErrors({});
                  onSwitchMode('register');
                }}
                className={`flex-1 cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                  mode === 'register'
                    ? 'bg-white text-[#25243A] shadow-sm dark:bg-[#191827] dark:text-[#F2F2FA]'
                    : 'text-[#6E6E86] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:text-[#F2F2FA]'
                }`}
              >
                Create account
              </button>
            </div>

            <h2 className="font-display text-2xl font-bold tracking-tight">
              {mode === 'login' ? 'Sign in to Connectly' : 'Join Connectly'}
            </h2>
            <p className="mt-1 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">
              {mode === 'login'
                ? 'Enter your username or email to open your feed.'
                : 'Create your account to publish, comment, and follow creators.'}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-[#FF719A]/40 bg-[#FF719A]/10 px-4 py-3 text-sm font-medium text-[#A3264F] dark:text-[#FFB0C7]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {mode === 'login' ? (
                <>
                  <div>
                    <label htmlFor="login-identifier" className="mb-1.5 block text-sm font-medium">
                      Username or email
                    </label>
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="mayalin or you@example.com"
                      className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm text-[#25243A] outline-none transition-colors placeholder:text-[#85859A] focus:border-[#6C63FF] focus:bg-white dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#F2F2FA] dark:focus:border-[#7D75FF]"
                    />
                  </div>

                  <div>
                    <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 pr-11 text-sm text-[#25243A] outline-none transition-colors placeholder:text-[#85859A] focus:border-[#6C63FF] focus:bg-white dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#F2F2FA] dark:focus:border-[#7D75FF]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#6E6E86] hover:text-[#25243A] dark:text-[#A0A0BA] dark:hover:text-[#F2F2FA]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#6E6E86] dark:text-[#A0A0BA]">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#6C63FF]"
                    />
                    Remember this session for 30 days
                  </label>
                </>
              ) : (
                <>
                  {/* Optional avatar picker */}
                  <div className="flex items-center gap-4 pb-1">
                    <div className="relative h-16 w-16 shrink-0">
                      {avatarDataUrl ? (
                        <>
                          <img
                            src={avatarDataUrl}
                            alt="Selected profile picture preview"
                            className="h-16 w-16 rounded-full object-cover ring-2 ring-[#6C63FF]/30"
                          />
                          <button
                            type="button"
                            onClick={() => setAvatarDataUrl(null)}
                            aria-label="Remove profile picture"
                            className="absolute -right-1 -top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#25243A] text-white shadow hover:bg-[#FF719A]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-full border border-dashed border-[#6C63FF]/50 bg-[#F0EFF8] text-[#6C63FF] transition-colors hover:bg-[#6C63FF]/10 dark:bg-[#232236] dark:text-[#8E87FF]"
                        >
                          <Camera className="h-5 w-5" />
                        </button>
                      )}
                    </div>
                    <div className="text-sm">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="cursor-pointer font-semibold text-[#6C63FF] hover:text-[#5B52F0] dark:text-[#8E87FF]"
                      >
                        {avatarDataUrl ? 'Change photo' : 'Upload profile picture'}
                      </button>
                      <p className="text-xs text-[#6E6E86] dark:text-[#A0A0BA]">Optional · JPEG, PNG, WebP, or GIF</p>
                      {fieldErrors.avatar && <p className="mt-1 text-xs text-[#C73161]">{fieldErrors.avatar}</p>}
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        void handleAvatarSelect(file);
                        e.target.value = '';
                      }}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-fullname" className="mb-1.5 block text-sm font-medium">
                        Full name
                      </label>
                      <input
                        id="reg-fullname"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm outline-none transition-colors placeholder:text-[#85859A] focus:border-[#6C63FF] focus:bg-white dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#F2F2FA]"
                      />
                      {fieldErrors.fullName && <p className="mt-1 text-xs text-[#C73161]">{fieldErrors.fullName}</p>}
                    </div>
                    <div>
                      <label htmlFor="reg-username" className="mb-1.5 block text-sm font-medium">
                        Username
                      </label>
                      <input
                        id="reg-username"
                        type="text"
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="alexrivera"
                        className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm outline-none transition-colors placeholder:text-[#85859A] focus:border-[#6C63FF] focus:bg-white dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#F2F2FA]"
                      />
                      {fieldErrors.username && <p className="mt-1 text-xs text-[#C73161]">{fieldErrors.username}</p>}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-email" className="mb-1.5 block text-sm font-medium">
                      Email address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm outline-none transition-colors placeholder:text-[#85859A] focus:border-[#6C63FF] focus:bg-white dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#F2F2FA]"
                    />
                    {fieldErrors.email && <p className="mt-1 text-xs text-[#C73161]">{fieldErrors.email}</p>}
                  </div>

                  <div>
                    <label htmlFor="reg-password" className="mb-1.5 block text-sm font-medium">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 pr-11 text-sm outline-none transition-colors placeholder:text-[#85859A] focus:border-[#6C63FF] focus:bg-white dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#F2F2FA]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#6E6E86] hover:text-[#25243A] dark:text-[#A0A0BA]"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      {passwordChecks.map((check) => (
                        <span
                          key={check.label}
                          className={`inline-flex items-center gap-1.5 ${
                            check.met ? 'font-medium text-[#2A9466] dark:text-[#4AD198]' : 'text-[#6E6E86] dark:text-[#A0A0BA]'
                          }`}
                        >
                          <Check className={`h-3.5 w-3.5 ${check.met ? 'opacity-100' : 'opacity-30'}`} />
                          {check.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-confirm" className="mb-1.5 block text-sm font-medium">
                      Confirm password
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full rounded-xl border border-[#E8E7F0] bg-[#F7F7FC] px-4 py-2.5 text-sm outline-none transition-colors placeholder:text-[#85859A] focus:border-[#6C63FF] focus:bg-white dark:border-[#2A2940] dark:bg-[#11111C] dark:text-[#F2F2FA]"
                    />
                    {fieldErrors.confirmPassword && (
                      <p className="mt-1 text-xs text-[#C73161]">{fieldErrors.confirmPassword}</p>
                    )}
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#6C63FF] px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-[#5B52F0] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
