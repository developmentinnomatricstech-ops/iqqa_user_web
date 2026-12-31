import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ApiError, iqqaApi } from '../services/api';

export type AuthTab = 'login' | 'register' | 'forgot';

interface AuthFormProps {
  initialTab?: AuthTab;
  onSuccess?: () => void;
  onClose?: () => void;
  standalone?: boolean;
}

export const AuthFormCard: React.FC<AuthFormProps> = ({
  initialTab = 'login',
  onSuccess,
  onClose,
  standalone = false,
}) => {
  const navigate = useNavigate();
  const { loginWithPassword, registerAccount } = useApp();
  const [tab, setTab] = useState<AuthTab>(initialTab);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Forgot password fields
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetUnavailable, setResetUnavailable] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState(false);

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';

  useEffect(() => {
    setTab(initialTab);
    setError(null);
    setResetSent(false);
    setResetUnavailable(false);
    setGoogleNotice(false);
  }, [initialTab]);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
    setGoogleNotice(false);
    if (next !== 'forgot') {
      setResetSent(false);
      setResetUnavailable(false);
    }
  };

  const handleGoogleClick = () => {
    setError(null);
    setGoogleNotice(true);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginWithPassword(identifier, loginPassword);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onSuccess?.();
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() && !phone.trim()) {
      setError('Please enter at least an email or phone number.');
      return;
    }
    if (regPassword.length < 12) {
      setError('Password must be at least 12 characters long.');
      return;
    }
    if (regPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await registerAccount({
        name,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        password: regPassword,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onSuccess?.();
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetUnavailable(false);

    const value = resetIdentifier.trim();
    if (!value) {
      setError('Please enter your registered email or phone number.');
      return;
    }
    const isEmail = value.includes('@');
    if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!isEmail && value.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit phone number.');
      return;
    }

    setSubmitting(true);
    try {
      await iqqaApi.forgotPassword(value);
      setResetSent(true);
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 404 || err.status === 405 || err.status === 501)
      ) {
        setResetUnavailable(true);
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Unable to send reset request. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const heading =
    tab === 'login'
      ? 'Welcome back'
      : tab === 'register'
        ? 'Create account'
        : 'Reset password';

  const subtitle =
    tab === 'login'
      ? 'Sign in with your IQQA customer account'
      : tab === 'register'
        ? 'Register to browse live stores & place orders'
        : 'Enter your registered email or phone number';

  return (
    <div className={standalone ? 'card auth-standalone-card' : ''}>
      <div className="auth-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src="/assets/images/iqqa_logo_2.png"
            alt="IQQA"
            style={{
              width: 44,
              height: 44,
              borderRadius: 11,
              objectFit: 'cover',
              background: '#000',
              border: '1px solid #000',
              flexShrink: 0,
            }}
          />
          <div>
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{heading}</h2>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--secondary-text)' }}>
              {subtitle}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="Close login modal"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Same screen Login / Register toggle */}
      {tab !== 'forgot' && (
        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            className={`auth-tab ${tab === 'login' ? 'active' : ''}`}
            onClick={() => switchTab('login')}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'register'}
            className={`auth-tab ${tab === 'register' ? 'active' : ''}`}
            onClick={() => switchTab('register')}
          >
            Register
          </button>
        </div>
      )}

      {tab === 'login' && (
        <form onSubmit={(e) => void handleLogin(e)} className="auth-form">
          <div className="form-group">
            <label className="form-label">Email or Phone Number</label>
            <div className="input-with-icon">
              <Mail size={16} />
              <input
                className="form-input"
                placeholder="you@example.com or 9876543210"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <label className="form-label">Password</label>
              <button
                type="button"
                className="auth-forgot-link"
                onClick={() => {
                  setResetIdentifier(identifier);
                  switchTab('forgot');
                }}
              >
                Forgot password?
              </button>
            </div>
            <div className="input-with-icon">
              <Lock size={16} />
              <input
                className="form-input"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="input-eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {error && <div className="form-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary btn-full"
            style={{ minHeight: 46 }}
            disabled={submitting}
          >
            {submitting ? 'Signing in...' : 'Login'}
          </button>

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button
            type="button"
            className="auth-google-btn"
            onClick={handleGoogleClick}
          >
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.01 24.01 0 0 0 0 21.56l7.98-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            Continue with Google
          </button>

          {googleNotice && (
            <div className="auth-info-box">
              <strong>Google Sign-In not connected on backend yet</strong>
              <span>
                {googleClientId
                  ? 'Backend verification endpoint (POST /auth/google) is still pending. Please login with email or phone for now.'
                  : 'Add POST /auth/google on the backend and set VITE_GOOGLE_CLIENT_ID in .env to enable Google Sign-In. Please login with email or phone for now.'}
              </span>
            </div>
          )}

          <p className="auth-switch-hint">
            New to IQQA?{' '}
            <button type="button" onClick={() => switchTab('register')}>
              Create an account
            </button>
          </p>
        </form>
      )}

      {tab === 'register' && (
        <form onSubmit={(e) => void handleRegister(e)} className="auth-form">
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <div className="input-with-icon">
              <User size={16} />
              <input
                className="form-input"
                placeholder="Enter your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Email</label>
              <div className="input-with-icon">
                <Mail size={16} />
                <input
                  className="form-input"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Phone (optional if email)</label>
              <div className="input-with-icon">
                <Phone size={16} />
                <input
                  className="form-input"
                  type="tel"
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Password (min 12 chars)</label>
              <div className="input-with-icon">
                <Lock size={16} />
                <input
                  className="form-input"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Min 12 characters"
                  minLength={12}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Confirm Password</label>
              <div className="input-with-icon">
                <Lock size={16} />
                <input
                  className="form-input"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Re-enter password"
                  minLength={12}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          <label className="auth-show-pass">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(e) => setShowPassword(e.target.checked)}
            />
            Show password
          </label>

          {error && <div className="form-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary btn-full"
            style={{ minHeight: 46 }}
            disabled={submitting}
          >
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button
            type="button"
            className="auth-google-btn"
            onClick={handleGoogleClick}
          >
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.01 24.01 0 0 0 0 21.56l7.98-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            Sign up with Google
          </button>

          {googleNotice && (
            <div className="auth-info-box">
              <strong>Google Sign-In not connected on backend yet</strong>
              <span>
                {googleClientId
                  ? 'Backend verification endpoint (POST /auth/google) is still pending. Please register with email or phone for now.'
                  : 'Add POST /auth/google on the backend and set VITE_GOOGLE_CLIENT_ID in .env to enable Google Sign-In. Please register with email or phone for now.'}
              </span>
            </div>
          )}

          <p className="auth-switch-hint">
            Already have an account?{' '}
            <button type="button" onClick={() => switchTab('login')}>
              Login
            </button>
          </p>
        </form>
      )}

      {tab === 'forgot' && (
        <div className="auth-form">
          <button
            type="button"
            className="auth-back-link"
            onClick={() => switchTab('login')}
          >
            <ArrowLeft size={14} /> Back to Login
          </button>

          {resetSent ? (
            <div className="auth-status-box">
              <CheckCircle2 size={28} color="#0a0a0a" />
              <div style={{ fontSize: 15, fontWeight: 800 }}>Check your messages</div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--secondary-text)', lineHeight: 1.5 }}>
                If an IQQA account exists for <strong>{resetIdentifier.trim()}</strong>, password reset instructions have been sent.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-full"
                style={{ marginTop: 6 }}
                onClick={() => switchTab('login')}
              >
                Return to Login
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleForgotPassword(e)} className="auth-form">
              <div className="form-group">
                <label className="form-label">Registered Email or Phone</label>
                <div className="input-with-icon">
                  <KeyRound size={16} />
                  <input
                    className="form-input"
                    placeholder="you@example.com or 9876543210"
                    value={resetIdentifier}
                    onChange={(e) => setResetIdentifier(e.target.value)}
                    required
                  />
                </div>
              </div>

              {error && <div className="form-error">{error}</div>}

              {resetUnavailable && (
                <div className="auth-info-box">
                  <strong>Password reset endpoint not enabled yet</strong>
                  <span>
                    The current IQQA backend API doesn&apos;t include <code>POST /auth/forgot-password</code> yet. Please contact IQQA Support to reset your account password.
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ alignSelf: 'flex-start', marginTop: 4 }}
                    onClick={() => {
                      onClose?.();
                      navigate('/support');
                    }}
                  >
                    Contact Support
                  </button>
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                style={{ minHeight: 46 }}
                disabled={submitting}
              >
                {submitting ? 'Sending request...' : 'Send Reset Instructions'}
              </button>
            </form>
          )}
        </div>
      )}

      <div className="auth-local-note">
        Connected to the shared IQQA customer API (HttpOnly session cookie).
      </div>
    </div>
  );
};

export const AuthModal: React.FC = () => {
  const { authModalOpen, authModalTab, closeAuthModal } = useApp();

  if (!authModalOpen) return null;

  return (
    <div className="modal-backdrop" onClick={closeAuthModal}>
      <div
        className="modal-sheet"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Login, Register, or Reset Password"
      >
        <AuthFormCard
          initialTab={authModalTab}
          onSuccess={closeAuthModal}
          onClose={closeAuthModal}
        />
      </div>
    </div>
  );
};
