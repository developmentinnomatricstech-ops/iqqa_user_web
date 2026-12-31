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

type InternalView = AuthTab | 'linkGoogle';

interface AuthFormProps {
  initialTab?: AuthTab;
  onSuccess?: () => void;
  onClose?: () => void;
  standalone?: boolean;
}

const GoogleIcon: React.FC = () => (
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
);

export const AuthFormCard: React.FC<AuthFormProps> = ({
  initialTab = 'login',
  onSuccess,
  onClose,
  standalone = false,
}) => {
  const navigate = useNavigate();
  const { loginWithPassword, loginWithGoogle, registerAccount } = useApp();
  const [tab, setTab] = useState<InternalView>(initialTab);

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

  // Google link fields (for 409 GOOGLE_LINK_REQUIRED)
  const [pendingGoogleToken, setPendingGoogleToken] = useState('');
  const [pendingGoogleEmail, setPendingGoogleEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setError(null);
    setResetSent(false);
    setResetUnavailable(false);
    setPendingGoogleToken('');
    setLinkPassword('');
  }, [initialTab]);

  const switchTab = (next: InternalView) => {
    setTab(next);
    setError(null);
    if (next !== 'forgot') {
      setResetSent(false);
      setResetUnavailable(false);
    }
    if (next !== 'linkGoogle') {
      setPendingGoogleToken('');
      setPendingGoogleEmail('');
      setLinkPassword('');
    }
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

  const handleGoogleClick = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const res = await loginWithGoogle();
      if (res.ok) {
        onSuccess?.();
        return;
      }
      if (res.linkRequired && res.idToken) {
        setPendingGoogleToken(res.idToken);
        setPendingGoogleEmail(res.email || '');
        setTab('linkGoogle');
        setError(null);
        return;
      }
      if (!res.cancelled && res.message) {
        setError(res.message);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLinkGoogleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!linkPassword) {
      setError('Please enter your existing account password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await loginWithGoogle({
        idToken: pendingGoogleToken,
        password: linkPassword,
      });
      if (res.ok) {
        setPendingGoogleToken('');
        setLinkPassword('');
        onSuccess?.();
        return;
      }
      setError(res.message || 'Could not link Google account.');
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
        : tab === 'linkGoogle'
          ? 'Link Google account'
          : 'Reset password';

  const subtitle =
    tab === 'login'
      ? 'Sign in with your IQQA customer account'
      : tab === 'register'
        ? 'Register to browse live stores & place orders'
        : tab === 'linkGoogle'
          ? 'Confirm your existing password to link Google Sign-In'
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
      {(tab === 'login' || tab === 'register') && (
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
            disabled={submitting || googleLoading}
          >
            {submitting ? 'Signing in...' : 'Login'}
          </button>

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button
            type="button"
            className="auth-google-btn"
            disabled={submitting || googleLoading}
            onClick={() => void handleGoogleClick()}
          >
            <GoogleIcon />
            {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
          </button>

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
            disabled={submitting || googleLoading}
          >
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button
            type="button"
            className="auth-google-btn"
            disabled={submitting || googleLoading}
            onClick={() => void handleGoogleClick()}
          >
            <GoogleIcon />
            {googleLoading ? 'Connecting to Google...' : 'Sign up with Google'}
          </button>

          <p className="auth-switch-hint">
            Already have an account?{' '}
            <button type="button" onClick={() => switchTab('login')}>
              Login
            </button>
          </p>
        </form>
      )}

      {tab === 'linkGoogle' && (
        <form onSubmit={(e) => void handleLinkGoogleSubmit(e)} className="auth-form">
          <button
            type="button"
            className="auth-back-link"
            onClick={() => switchTab('login')}
          >
            <ArrowLeft size={14} /> Back to Login
          </button>

          <div className="auth-info-box">
            <strong>Existing account found</strong>
            <span>
              {pendingGoogleEmail ? (
                <>
                  An IQQA account already uses <strong>{pendingGoogleEmail}</strong>. Enter your existing password once to link Google Sign-In.
                </>
              ) : (
                'An IQQA account already exists with this email. Enter your existing password once to link Google Sign-In.'
              )}
            </span>
          </div>

          <div className="form-group">
            <label className="form-label">Existing Account Password</label>
            <div className="input-with-icon">
              <Lock size={16} />
              <input
                className="form-input"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your existing password"
                value={linkPassword}
                onChange={(e) => setLinkPassword(e.target.value)}
                required
                autoFocus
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
            {submitting ? 'Linking account...' : 'Link Google & Sign In'}
          </button>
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
                  <strong>Online password reset coming soon</strong>
                  <span>
                    Please contact IQQA Support for help resetting your account password.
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
        Secure sign-in • Fast checkout &amp; order tracking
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
        <div className="modal-handle" aria-hidden="true" />
        <AuthFormCard
          initialTab={authModalTab}
          onSuccess={closeAuthModal}
          onClose={closeAuthModal}
        />
      </div>
    </div>
  );
};
