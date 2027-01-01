import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ApiError, iqqaApi } from '../services/api';

export type AuthTab = 'login' | 'register' | 'forgot';

type InternalView = AuthTab | 'linkGoogle';
type ForgotStep = 'email' | 'otp' | 'password' | 'done';
type RegisterStep = 'details' | 'otp';

const OTP_COOLDOWN_SECONDS = 60;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeOtpInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

function validateNewPassword(password: string, confirm: string): string | null {
  if (password.length < 12) {
    return 'Password must be at least 12 characters long.';
  }
  if (new TextEncoder().encode(password).length > 72) {
    return 'Password must be 72 bytes or fewer.';
  }
  if (password !== confirm) {
    return 'Passwords do not match.';
  }
  return null;
}

function formatOtpError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.code === 'OTP_UNAVAILABLE' || err.code === 'OTP_EMAIL_UNAVAILABLE') {
      return 'Email OTP service is temporarily unavailable. Please try again in a few minutes.';
    }
    if (err.code === 'RATE_LIMITED' || err.status === 429) {
      return err.retryAfterSeconds
        ? `Too many requests. Please wait ${err.retryAfterSeconds}s and try again.`
        : 'Too many OTP requests. Please wait a minute and try again.';
    }
    return err.message || fallback;
  }
  return fallback;
}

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
  const { loginWithPassword, loginWithGoogle, registerAccount } = useApp();
  const [tab, setTab] = useState<InternalView>(initialTab);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields + Email OTP step
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [registerStep, setRegisterStep] = useState<RegisterStep>('details');
  const [signupOtp, setSignupOtp] = useState('');
  const [signupCooldown, setSignupCooldown] = useState(0);
  const [signupVerificationToken, setSignupVerificationToken] = useState('');
  const [verifiedSignupEmail, setVerifiedSignupEmail] = useState('');
  const [otpTargetEmail, setOtpTargetEmail] = useState('');

  // Forgot password Email OTP flow
  const [forgotStep, setForgotStep] = useState<ForgotStep>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetCooldown, setResetCooldown] = useState(0);

  // Google link fields (for 409 GOOGLE_LINK_REQUIRED)
  const [pendingGoogleToken, setPendingGoogleToken] = useState('');
  const [pendingGoogleEmail, setPendingGoogleEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setError(null);
    setNotice(null);
    setRegisterStep('details');
    setSignupOtp('');
    setSignupVerificationToken('');
    setVerifiedSignupEmail('');
    setOtpTargetEmail('');
    setForgotStep('email');
    setResetOtp('');
    setResetToken('');
    setNewPassword('');
    setConfirmNewPassword('');
    setPendingGoogleToken('');
    setLinkPassword('');
  }, [initialTab]);

  // Countdown timer for Signup OTP resend cooldown
  useEffect(() => {
    if (signupCooldown <= 0) return;
    const id = window.setInterval(() => {
      setSignupCooldown((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [signupCooldown]);

  // Countdown timer for Password Reset OTP resend cooldown
  useEffect(() => {
    if (resetCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResetCooldown((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resetCooldown]);

  const switchTab = (next: InternalView) => {
    setTab(next);
    setError(null);
    setNotice(null);
    if (next !== 'register') {
      setRegisterStep('details');
      setSignupOtp('');
      setSignupVerificationToken('');
      setVerifiedSignupEmail('');
      setOtpTargetEmail('');
    }
    if (next !== 'forgot') {
      setForgotStep('email');
      setResetOtp('');
      setResetToken('');
      setNewPassword('');
      setConfirmNewPassword('');
    }
    if (next !== 'linkGoogle') {
      setPendingGoogleToken('');
      setPendingGoogleEmail('');
      setLinkPassword('');
    }
  };

  /* -------------------- Login -------------------- */
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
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

  /* -------------------- Google Sign-In -------------------- */
  const handleGoogleClick = async () => {
    setError(null);
    setNotice(null);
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

  /* -------------------- Register + Email OTP -------------------- */
  const handleRegisterDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!cleanEmail) {
      setError('Please enter your email address to receive a verification code.');
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (cleanPhone && cleanPhone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit phone number.');
      return;
    }
    const pwdError = validateNewPassword(regPassword, confirmPassword);
    if (pwdError) {
      setError(pwdError);
      return;
    }

    // If email was already verified and hasn't changed, complete registration directly
    if (signupVerificationToken && verifiedSignupEmail === cleanEmail) {
      setSubmitting(true);
      try {
        const res = await registerAccount({
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone || undefined,
          password: regPassword,
          verificationToken: signupVerificationToken,
        });
        if (!res.ok) {
          if (res.code === 'INVALID_VERIFICATION_TOKEN') {
            setSignupVerificationToken('');
            setVerifiedSignupEmail('');
          }
          setError(res.message);
          return;
        }
        setSignupVerificationToken('');
        setVerifiedSignupEmail('');
        setOtpTargetEmail('');
        onSuccess?.();
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Email provided -> send 6-digit signup OTP first
    setSubmitting(true);
    try {
      await iqqaApi.requestOtp(cleanEmail, 'SIGNUP');
      setSignupOtp('');
      setSignupVerificationToken('');
      setVerifiedSignupEmail('');
      setOtpTargetEmail(cleanEmail);
      setRegisterStep('otp');
      setSignupCooldown(OTP_COOLDOWN_SECONDS);
      setNotice(`We sent a 6-digit verification code to ${cleanEmail}.`);
    } catch (err) {
      if (err instanceof ApiError && err.retryAfterSeconds) {
        setSignupCooldown(err.retryAfterSeconds);
      }
      setError(formatOtpError(err, 'Could not send verification code. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendSignupOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || signupCooldown > 0 || resending) return;
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      await iqqaApi.requestOtp(cleanEmail, 'SIGNUP');
      setSignupCooldown(OTP_COOLDOWN_SECONDS);
      setNotice(`A new 6-digit code was sent to ${cleanEmail}.`);
    } catch (err) {
      if (err instanceof ApiError && err.retryAfterSeconds) {
        setSignupCooldown(err.retryAfterSeconds);
      }
      setError(formatOtpError(err, 'Could not resend verification code.'));
    } finally {
      setResending(false);
    }
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim().toLowerCase();
    const otp = sanitizeOtpInput(signupOtp);
    if (otp.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    try {
      const verifyRes = await iqqaApi.verifySignupOtp(cleanEmail, otp);
      const verificationToken = verifyRes.data.verificationToken;
      setSignupVerificationToken(verificationToken);
      setVerifiedSignupEmail(cleanEmail);
      const regRes = await registerAccount({
        name: name.trim(),
        email: cleanEmail,
        phone: phone.trim() || undefined,
        password: regPassword,
        verificationToken,
      });
      if (!regRes.ok) {
        if (regRes.code === 'INVALID_VERIFICATION_TOKEN') {
          setSignupVerificationToken('');
          setVerifiedSignupEmail('');
        }
        setError(regRes.message);
        return;
      }
      setSignupVerificationToken('');
      setVerifiedSignupEmail('');
      setOtpTargetEmail('');
      onSuccess?.();
    } catch (err) {
      setError(formatOtpError(err, 'The code is invalid or expired. Request a new code if needed.'));
    } finally {
      setSubmitting(false);
    }
  };

  /* -------------------- Forgot Password Email OTP Flow -------------------- */
  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setSubmitting(true);
    try {
      await iqqaApi.requestOtp(cleanEmail, 'PASSWORD_RESET');
      setResetEmail(cleanEmail);
      setResetOtp('');
      setResetToken('');
      setForgotStep('otp');
      setResetCooldown(OTP_COOLDOWN_SECONDS);
      setNotice(`If an account exists for ${cleanEmail}, a 6-digit code has been sent.`);
    } catch (err) {
      if (err instanceof ApiError && err.retryAfterSeconds) {
        setResetCooldown(err.retryAfterSeconds);
      }
      setError(formatOtpError(err, 'Unable to send OTP. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendResetOtp = async () => {
    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail || resetCooldown > 0 || resending) return;
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      await iqqaApi.requestOtp(cleanEmail, 'PASSWORD_RESET');
      setResetCooldown(OTP_COOLDOWN_SECONDS);
      setNotice(`If an account exists for ${cleanEmail}, a new 6-digit code has been sent.`);
    } catch (err) {
      if (err instanceof ApiError && err.retryAfterSeconds) {
        setResetCooldown(err.retryAfterSeconds);
      }
      setError(formatOtpError(err, 'Could not resend OTP. Please try again.'));
    } finally {
      setResending(false);
    }
  };

  const handleVerifyResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = resetEmail.trim().toLowerCase();
    const otp = sanitizeOtpInput(resetOtp);
    if (otp.length !== 6) {
      setError('Please enter the 6-digit OTP code sent to your email.');
      return;
    }

    setSubmitting(true);
    try {
      const verifyRes = await iqqaApi.verifyPasswordResetOtp(cleanEmail, otp);
      setResetToken(verifyRes.data.resetToken);
      setForgotStep('password');
      setNotice('Code verified! Choose a new password below.');
    } catch (err) {
      setError(formatOtpError(err, 'The code is invalid or expired. Request a new code if needed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const pwdError = validateNewPassword(newPassword, confirmNewPassword);
    if (pwdError) {
      setError(pwdError);
      return;
    }

    setSubmitting(true);
    try {
      await iqqaApi.resetPasswordWithOtp({
        email: resetEmail.trim().toLowerCase(),
        resetToken,
        newPassword,
      });
      setIdentifier(resetEmail.trim().toLowerCase());
      setLoginPassword('');
      setResetToken('');
      setResetOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setForgotStep('done');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_VERIFICATION_TOKEN') {
        setResetToken('');
        setResetOtp('');
        setForgotStep('email');
        setError('Your reset link expired. Please request a new OTP code.');
        return;
      }
      setError(formatOtpError(err, 'Could not reset password. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const heading =
    tab === 'login'
      ? 'Welcome back'
      : tab === 'register'
        ? registerStep === 'otp'
          ? 'Verify your email'
          : 'Create account'
        : tab === 'linkGoogle'
          ? 'Link Google account'
          : forgotStep === 'done'
            ? 'Password updated'
            : forgotStep === 'password'
              ? 'Set new password'
              : forgotStep === 'otp'
                ? 'Enter OTP code'
                : 'Reset password';

  const subtitle =
    tab === 'login'
      ? 'Sign in with your IQQA customer account'
      : tab === 'register'
        ? registerStep === 'otp'
          ? `Enter the 6-digit code sent to ${email.trim().toLowerCase()}`
          : 'Register to place orders & track deliveries'
        : tab === 'linkGoogle'
          ? 'Confirm your existing password to link Google Sign-In'
          : forgotStep === 'email'
            ? 'Enter your registered email to receive a 6-digit OTP'
            : forgotStep === 'otp'
              ? `Enter the 6-digit code sent to ${resetEmail.trim().toLowerCase()}`
              : forgotStep === 'password'
                ? 'Create a strong new password (min 12 characters)'
                : 'Sign in with your new password';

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
      {(tab === 'login' || (tab === 'register' && registerStep === 'details')) && (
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

      {/* ==================== LOGIN ==================== */}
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
                  if (identifier.includes('@')) {
                    setResetEmail(identifier.trim().toLowerCase());
                  }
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

      {/* ==================== REGISTER (DETAILS) ==================== */}
      {tab === 'register' && registerStep === 'details' && (
        <form onSubmit={(e) => void handleRegisterDetails(e)} className="auth-form">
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
                  required
                  value={email}
                  onChange={(e) => {
                    const next = e.target.value;
                    const normalized = next.trim().toLowerCase();
                    setEmail(next);
                    // Invalidate any previous OTP/verification if the email changes
                    if (verifiedSignupEmail && normalized !== verifiedSignupEmail) {
                      setSignupVerificationToken('');
                      setVerifiedSignupEmail('');
                    }
                    if (otpTargetEmail && normalized !== otpTargetEmail) {
                      setSignupOtp('');
                      setOtpTargetEmail('');
                    }
                  }}
                />
              </div>
              {signupVerificationToken &&
              verifiedSignupEmail === email.trim().toLowerCase() ? (
                <span className="auth-otp-hint" style={{ color: '#0a0a0a', fontWeight: 600 }}>
                  Email verified
                </span>
              ) : (
                <span className="auth-otp-hint">Verified with a 6-digit OTP</span>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Phone (optional)</label>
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
            {submitting
              ? signupVerificationToken &&
                verifiedSignupEmail === email.trim().toLowerCase()
                ? 'Creating account...'
                : 'Sending OTP...'
              : signupVerificationToken &&
                  verifiedSignupEmail === email.trim().toLowerCase()
                ? 'Create Account'
                : 'Send Verification OTP'}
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

      {/* ==================== REGISTER (EMAIL OTP VERIFY) ==================== */}
      {tab === 'register' && registerStep === 'otp' && (
        <form onSubmit={(e) => void handleVerifySignupOtp(e)} className="auth-form">
          <button
            type="button"
            className="auth-back-link"
            onClick={() => {
              setRegisterStep('details');
              setError(null);
              setNotice(null);
            }}
          >
            <ArrowLeft size={14} /> Edit details / change email
          </button>

          {notice && (
            <div className="auth-info-box">
              <span>{notice}</span>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="signup-otp-input">
              6-digit Email Verification Code
            </label>
            <input
              id="signup-otp-input"
              className="form-input auth-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={6}
              value={signupOtp}
              onChange={(e) => setSignupOtp(sanitizeOtpInput(e.target.value))}
              required
              autoFocus
            />
            <span className="auth-otp-hint">Code expires in 5 minutes.</span>
          </div>

          {error && <div className="form-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary btn-full"
            style={{ minHeight: 46 }}
            disabled={submitting || signupOtp.length !== 6}
          >
            <ShieldCheck size={16} />
            {submitting ? 'Verifying & creating account...' : 'Verify & Create Account'}
          </button>

          <div className="auth-resend-row">
            <span>Didn&apos;t receive the code?</span>
            <button
              type="button"
              className="auth-resend-btn"
              disabled={signupCooldown > 0 || resending}
              onClick={() => void handleResendSignupOtp()}
            >
              <RefreshCw size={13} />
              {resending
                ? 'Sending...'
                : signupCooldown > 0
                  ? `Resend in ${signupCooldown}s`
                  : 'Resend OTP'}
            </button>
          </div>
        </form>
      )}

      {/* ==================== LINK GOOGLE ==================== */}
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

      {/* ==================== FORGOT PASSWORD (EMAIL OTP) ==================== */}
      {tab === 'forgot' && (
        <div className="auth-form">
          {forgotStep !== 'done' && (
            <>
              <button
                type="button"
                className="auth-back-link"
                onClick={() => switchTab('login')}
              >
                <ArrowLeft size={14} /> Back to Login
              </button>

              <div className="auth-steps" aria-label="Password reset steps">
                <span className={`auth-step ${forgotStep === 'email' ? 'active' : 'done'}`}>
                  1. Email
                </span>
                <span className="auth-step-sep" />
                <span
                  className={`auth-step ${
                    forgotStep === 'otp' ? 'active' : forgotStep === 'password' ? 'done' : ''
                  }`}
                >
                  2. OTP
                </span>
                <span className="auth-step-sep" />
                <span className={`auth-step ${forgotStep === 'password' ? 'active' : ''}`}>
                  3. Password
                </span>
              </div>
            </>
          )}

          {forgotStep === 'email' && (
            <form onSubmit={(e) => void handleSendResetOtp(e)} className="auth-form">
              <div className="form-group">
                <label className="form-label" htmlFor="reset-email-input">
                  Registered Email Address
                </label>
                <div className="input-with-icon">
                  <KeyRound size={16} />
                  <input
                    id="reset-email-input"
                    className="form-input"
                    type="email"
                    placeholder="you@example.com"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    required
                    autoFocus
                  />
                </div>
              </div>

              {error && <div className="form-error">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                style={{ minHeight: 46 }}
                disabled={submitting}
              >
                {submitting ? 'Sending OTP...' : 'Send 6-digit OTP'}
              </button>
            </form>
          )}

          {forgotStep === 'otp' && (
            <form onSubmit={(e) => void handleVerifyResetOtp(e)} className="auth-form">
              {notice && (
                <div className="auth-info-box">
                  <span>{notice}</span>
                </div>
              )}

              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label className="form-label" htmlFor="reset-otp-input">
                    6-digit OTP Code
                  </label>
                  <button
                    type="button"
                    className="auth-forgot-link"
                    onClick={() => {
                      setForgotStep('email');
                      setError(null);
                      setNotice(null);
                    }}
                  >
                    Change email
                  </button>
                </div>
                <input
                  id="reset-otp-input"
                  className="form-input auth-otp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  maxLength={6}
                  value={resetOtp}
                  onChange={(e) => setResetOtp(sanitizeOtpInput(e.target.value))}
                  required
                  autoFocus
                />
                <span className="auth-otp-hint">Code expires in 5 minutes. Check spam if needed.</span>
              </div>

              {error && <div className="form-error">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                style={{ minHeight: 46 }}
                disabled={submitting || resetOtp.length !== 6}
              >
                {submitting ? 'Verifying code...' : 'Verify OTP'}
              </button>

              <div className="auth-resend-row">
                <span>Didn&apos;t receive the code?</span>
                <button
                  type="button"
                  className="auth-resend-btn"
                  disabled={resetCooldown > 0 || resending}
                  onClick={() => void handleResendResetOtp()}
                >
                  <RefreshCw size={13} />
                  {resending
                    ? 'Sending...'
                    : resetCooldown > 0
                      ? `Resend in ${resetCooldown}s`
                      : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          {forgotStep === 'password' && (
            <form onSubmit={(e) => void handleResetPasswordSubmit(e)} className="auth-form">
              {notice && (
                <div className="auth-info-box">
                  <span>{notice}</span>
                </div>
              )}

              <div className="form-group">
                <label className="form-label" htmlFor="new-password-input">
                  New Password (min 12 chars)
                </label>
                <div className="input-with-icon">
                  <Lock size={16} />
                  <input
                    id="new-password-input"
                    className="form-input"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter new password"
                    minLength={12}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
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

              <div className="form-group">
                <label className="form-label" htmlFor="confirm-new-password-input">
                  Confirm New Password
                </label>
                <div className="input-with-icon">
                  <Lock size={16} />
                  <input
                    id="confirm-new-password-input"
                    className="form-input"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Re-enter new password"
                    minLength={12}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              {error && <div className="form-error">{error}</div>}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                style={{ minHeight: 46 }}
                disabled={submitting}
              >
                {submitting ? 'Updating password...' : 'Reset Password'}
              </button>
            </form>
          )}

          {forgotStep === 'done' && (
            <div className="auth-status-box">
              <CheckCircle2 size={30} color="#0a0a0a" />
              <div style={{ fontSize: 16, fontWeight: 800 }}>Password reset successful</div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--secondary-text)', lineHeight: 1.5 }}>
                Your password for <strong>{resetEmail.trim().toLowerCase()}</strong> has been updated and all previous sessions have been signed out.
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
          )}
        </div>
      )}

      <div className="auth-local-note">
        Secure email OTP verification • Fast checkout &amp; order tracking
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
