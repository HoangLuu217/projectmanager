import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { authService } from '../auth/authService';
import { useAuth } from '../auth/AuthContext';
import { getPostLoginPath } from '../auth/authUtils';
import { Modal } from '../components/ui/Modal';

type Turnstile = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
};

export const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(Array.from({ length: 6 }, () => ''));
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [otpModal, setOtpModal] = useState<{ title: string; message: string } | null>(null);
  const [accountNotice, setAccountNotice] = useState<{ title: string; message: string } | null>(null);
  const captchaRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
  const supportEmail = ((import.meta.env.VITE_SUPPORT_EMAIL as string | undefined)?.trim() || 'hotroquanlyduan@gmail.com');
  const isEmailValid = useMemo(() => /\S+@\S+\.\S+/.test(email.trim()), [email]);
  const otpValue = otpDigits.join('');

  const getRedirectPath = (): string | null => {
    const params = new URLSearchParams(location.search);
    const redirect = params.get('redirect');
    if (!redirect) {
      return null;
    }

    if (!redirect.startsWith('/') || redirect.startsWith('//')) {
      return null;
    }

    return redirect;
  };

  const openOtpModal = (title: string, message: string) => {
    setError(null);
    setInfo(null);
    setOtpModal({ title, message });
  };

  const openAccountNotice = (title: string, message: string) => {
    setError(null);
    setInfo(null);
    setOtpModal(null);
    setAccountNotice({ title, message });
  };

  const isAccountInactiveError = (rawMessage?: string | null) => {
    const value = String(rawMessage || '').trim().toLowerCase();
    return value === 'user_inactive' || value === 'account is inactive';
  };

  const resetOtpFlow = () => {
    setStep('email');
    setOtpDigits(Array.from({ length: 6 }, () => ''));
    setExpiresAt(null);
    setSecondsLeft(0);
    setCaptchaToken(null);
  };

  const buildLockedMessage = (retryAt?: string | null, lockMinutes?: number | null) => {
    const durationText = lockMinutes ? `for ${lockMinutes} minutes` : 'for a temporary period';
    const retryText = retryAt
      ? `You can try again at ${new Date(retryAt).toLocaleString('en-US')}.`
      : 'Please try again later.';
    return `Your account is temporarily locked ${durationText}. ${retryText}`;
  };

  const buildOtpErrorMessage = (code: string, data?: any) => {
    const remaining = typeof data?.remaining_attempts === 'number' ? data.remaining_attempts : null;
    const maxAttempts = typeof data?.max_attempts === 'number' ? data.max_attempts : 5;
    const lockMinutes = typeof data?.lock_minutes === 'number' ? data.lock_minutes : 15;
    const remainingText = remaining !== null ? `${remaining} attempts remaining.` : '';
    const lockText = `After ${maxAttempts} failed attempts, your account will be locked for ${lockMinutes} minutes.`;

    if (code === 'OTP_EXPIRED') {
      return `Your OTP has expired. ${remainingText} ${lockText}`.trim();
    }

    if (code === 'OTP_MAX_ATTEMPTS') {
      return `You exceeded the allowed number of attempts. ${lockText}`.trim();
    }

    return `The OTP is incorrect. ${remainingText} ${lockText}`.trim();
  };

  const resolveAuthErrorMessage = (rawMessage?: string) => {
    if (!rawMessage) {
      return 'Unable to send OTP. Please try again.';
    }

    if (rawMessage === 'CAPTCHA_INVALID') {
      return 'Captcha is invalid or expired. Please verify again.';
    }

    if (rawMessage === 'CAPTCHA_UNREACHABLE') {
      return 'Captcha verification is temporarily unavailable. Please try again in a few minutes.';
    }

    if (rawMessage.includes('timeout') || rawMessage.includes('ECONNABORTED')) {
      return 'OTP request timed out. Please check your network and try again.';
    }

    if (rawMessage === 'Network Error') {
      return 'Cannot reach the backend. Make sure the API server is running on port 3000.';
    }

    if (isAccountInactiveError(rawMessage)) {
      return 'Your account is currently locked. Please contact an administrator to restore access.';
    }

    return rawMessage;
  };

  useEffect(() => {
    const persistedNotice = sessionStorage.getItem('auth_notice');
    if (persistedNotice === 'ACCOUNT_INACTIVE') {
      openAccountNotice(
        'Account Locked',
        'Your account has been locked by an administrator. Sign-in is disabled until your account is reactivated.',
      );
      sessionStorage.removeItem('auth_notice');
    }

    const params = new URLSearchParams(window.location.search);
    const callbackError = params.get('error');
    if (callbackError) {
      if (isAccountInactiveError(callbackError)) {
        openAccountNotice(
          'Account Locked',
          'Your account has been locked by an administrator. Please contact support to reactivate your access.',
        );
      } else {
        setError(`Login failed: ${callbackError}`);
      }
      window.history.replaceState({}, '', '/login');
    }
  }, []);

  useEffect(() => {
    if ((!siteKey) || (step === 'otp' && secondsLeft > 0)) {
      return;
    }

    let cancelled = false;
    setCaptchaToken(null);

    const renderTurnstile = () => {
      const turnstile = (window as unknown as { turnstile?: Turnstile }).turnstile;
      if (!captchaRef.current || !turnstile?.render) {
        if (!cancelled) {
          window.setTimeout(renderTurnstile, 200);
        }
        return;
      }

      if (widgetIdRef.current && turnstile.remove) {
        turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }

      widgetIdRef.current = turnstile.render(captchaRef.current, {
        sitekey: siteKey,
        callback: (token: string) => setCaptchaToken(token),
        'expired-callback': () => setCaptchaToken(null),
        'error-callback': () => setCaptchaToken(null),
        theme: 'light',
      });
    };

    renderTurnstile();

    return () => {
      cancelled = true;
      const turnstile = (window as unknown as { turnstile?: Turnstile }).turnstile;
      if (widgetIdRef.current && turnstile?.remove) {
        turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [step, siteKey, secondsLeft]);

  useEffect(() => {
    if (step !== 'otp' || secondsLeft <= 0) {
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [step, secondsLeft]);

  const handleGoogleLogin = () => {
    const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
    window.location.href = `${apiBaseUrl}/auth/google/login`;
  };

  const handleGitlabLogin = () => {
    const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
    window.location.href = `${apiBaseUrl}/auth/gitlab/login`;
  };

  const handleRequestOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setInfo(null);

    if (!email.trim() || !isEmailValid) {
      setError('Please enter a valid email to receive OTP.');
      return;
    }

    if (!siteKey) {
      setError('Turnstile site key is missing.');
      return;
    }

    if (!captchaToken) {
      setError('Please complete captcha verification before requesting OTP.');
      return;
    }

    try {
      setIsLoading(true);
      const response = await authService.requestOtp(email, captchaToken);
      setExpiresAt(response.expires_at);
      setSecondsLeft(30);
      setStep('otp');
      setOtpDigits(Array.from({ length: 6 }, () => ''));
      setInfo('OTP sent. Check your email inbox.');
      setCaptchaToken(null);
      window.setTimeout(() => otpRefs.current[0]?.focus(), 0);
    } catch (err: any) {
      const data = err?.response?.data;
      const code = data?.message;
      if (isAccountInactiveError(code)) {
        openAccountNotice(
          'Account Locked',
          'This account is locked, so OTP login is unavailable. Contact an administrator to reactivate your account.',
        );
        resetOtpFlow();
        return;
      }
      if (code === 'OTP_LOCKED') {
        openOtpModal('Account Locked', buildLockedMessage(data?.retry_at, data?.lock_minutes));
        resetOtpFlow();
        return;
      }

      const rawMessage = typeof code === 'string' && code.length > 0
        ? code
        : typeof err?.message === 'string'
          ? err.message
          : undefined;
      const message = resolveAuthErrorMessage(rawMessage);
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setInfo(null);

    if (otpValue.length !== 6) {
      setError('Please enter the 6-digit OTP.');
      return;
    }

    try {
      setIsLoading(true);
      const response = await authService.verifyOtp(email, otpValue);
      login(response.access_token, response.refresh_token, false, 'local');
      const redirectPath = getRedirectPath();
      navigate(redirectPath || getPostLoginPath(response.access_token));
    } catch (err: any) {
      const data = err?.response?.data;
      const code = data?.message;
      if (isAccountInactiveError(code)) {
        openAccountNotice(
          'Account Locked',
          'Your account has been locked by an administrator. OTP verification is blocked until your account is reactivated.',
        );
        return;
      }
      if (code === 'OTP_LOCKED') {
        openOtpModal('Account Locked', buildLockedMessage(data?.retry_at, data?.lock_minutes));
        return;
      }

      if (code === 'OTP_INVALID' || code === 'OTP_EXPIRED' || code === 'OTP_MAX_ATTEMPTS') {
        openOtpModal('OTP Verification', buildOtpErrorMessage(code, data));
        return;
      }

      const rawMessage = typeof code === 'string' && code.length > 0
        ? code
        : typeof err?.message === 'string'
          ? err.message
          : undefined;
      const message = resolveAuthErrorMessage(rawMessage);
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!value) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    const digitsOnly = value.replace(/\D/g, '');
    if (!digitsOnly) {
      return;
    }

    const next = [...otpDigits];
    if (digitsOnly.length > 1) {
      digitsOnly
        .slice(0, next.length - index)
        .split('')
        .forEach((digit, offset) => {
          next[index + offset] = digit;
        });
      setOtpDigits(next);
      const lastIndex = Math.min(index + digitsOnly.length - 1, next.length - 1);
      window.setTimeout(() => otpRefs.current[lastIndex]?.focus(), 0);
      return;
    }

    next[index] = digitsOnly;
    setOtpDigits(next);

    if (index < next.length - 1) {
      window.setTimeout(() => otpRefs.current[index + 1]?.focus(), 0);
    }
  };

  const handleOtpKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    const { key } = event;

    if (key === 'Backspace') {
      if (!otpDigits[index] && index > 0) {
        event.preventDefault();
        const next = [...otpDigits];
        next[index - 1] = '';
        setOtpDigits(next);
        otpRefs.current[index - 1]?.focus();
      }
      return;
    }

    if (key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      otpRefs.current[index - 1]?.focus();
      return;
    }

    if (key === 'ArrowRight' && index < otpDigits.length - 1) {
      event.preventDefault();
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const pasted = event.clipboardData.getData('text');
    if (!pasted) {
      return;
    }

    event.preventDefault();
    const digitsOnly = pasted.replace(/\D/g, '').slice(0, 6);
    if (!digitsOnly) {
      return;
    }

    const next = [...otpDigits];
    digitsOnly.split('').forEach((digit, idx) => {
      next[idx] = digit;
    });
    setOtpDigits(next);
    otpRefs.current[Math.min(digitsOnly.length, next.length) - 1]?.focus();
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-left">
          <h1 className="brand-title">Project Management Platform</h1>
          <p className="brand-subtitle">
            Plan projects, organize sprint work, and deliver tasks on time in one shared workspace.
          </p>
          <div className="feature-list">
            <div className="feature-item">
              <span className="feature-dot" />
              Track project progress, sprint status, and task updates in real time.
            </div>
            <div className="feature-item">
              <span className="feature-dot" />
              Keep account access secure with Turnstile-protected OTP verification.
            </div>
            <div className="feature-item">
              <span className="feature-dot" />
              Onboard teammates quickly with Google or GitLab SSO and start collaborating immediately.
            </div>
          </div>
        </div>

        <div className="login-right">
          <div>
            <h2 className="section-title">Sign in</h2>
            <p className="section-subtitle">Use SSO or sign in with email OTP.</p>
          </div>

          {accountNotice ? (
            <div className="account-lock-notice" role="alert">
              <div className="account-lock-notice__title">
                <i className="bi bi-lock-fill" aria-hidden="true" />
                <span>{accountNotice.title}</span>
              </div>
              <p>{accountNotice.message}</p>
              <button type="button" className="btn btn-secondary" onClick={() => setAccountNotice(null)}>
                Dismiss
              </button>
            </div>
          ) : null}

          <div className="oauth-grid">
            <button type="button" className="btn btn-google" onClick={handleGoogleLogin}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M21.35 11.1H12v2.9h5.31c-.23 1.38-1.6 4.05-5.31 4.05-3.2 0-5.81-2.64-5.81-5.9s2.61-5.9 5.81-5.9c1.82 0 3.04.78 3.74 1.45l2.55-2.47C16.94 3.54 14.78 2.5 12 2.5 6.98 2.5 2.9 6.63 2.9 11.65S6.98 20.8 12 20.8c6.9 0 8.58-4.88 8.58-7.41 0-.5-.05-.88-.12-1.29Z" />
              </svg>
              Google
            </button>
            <button type="button" className="btn btn-gitlab" onClick={handleGitlabLogin}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M23.546 10.93L13.067.452c-.604-.603-1.582-.603-2.188 0L8.708 2.627l2.76 2.76c.645-.215 1.379-.07 1.889.441.516.515.658 1.258.428 1.9l2.658 2.66c.645-.23 1.387-.096 1.9.428.718.718.718 1.88 0 2.598-.719.718-1.881.718-2.6 0-.539-.541-.674-1.337-.404-1.996L12.86 8.955v6.525c.176.086.342.203.488.348.713.721.713 1.883 0 2.592-.719.719-1.881.719-2.6 0-.719-.719-.719-1.879 0-2.598.177-.177.384-.317.6-.406v-6.6c-.217-.09-.424-.23-.6-.407-.545-.545-.676-1.342-.396-2.009L7.636 3.7.45 10.88c-.6.605-.6 1.584 0 2.189l10.48 10.477c.604.604 1.582.604 2.186 0l10.43-10.43c.605-.603.605-1.582 0-2.187" />
              </svg>
              GitLab
            </button>
          </div>

          <div className="divider">Or sign in with OTP</div>

          {step === 'email' ? (
            <form className="form-stack" onSubmit={handleRequestOtp}>
              <input
                className="input-field"
                type="email"
                placeholder="Your email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
              <div className="captcha-box">
                {siteKey ? <div ref={captchaRef} /> : <div className="helper-text">VITE_TURNSTILE_SITE_KEY is missing, so Cloudflare Turnstile cannot be rendered.</div>}
              </div>
              {error ? <div className="error-text">{error}</div> : null}
              {info ? <div className="helper-text">{info}</div> : null}
              <button className="btn btn-primary" type="submit" disabled={isLoading || !captchaToken || !isEmailValid}>
                {isLoading ? 'Sending OTP...' : 'Send OTP'}
              </button>
              <div className="helper-text">OTP expires in 5 minutes. Requests are accepted only after valid captcha verification.</div>
            </form>
          ) : (
            <form className="form-stack" onSubmit={handleVerifyOtp}>
              <div className="status-chip">OTP sent to {email}</div>
              <div className="otp-inputs" onPaste={handleOtpPaste}>
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    className="otp-box"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={1}
                    value={digit}
                    onChange={(event) => handleOtpChange(index, event.target.value)}
                    onKeyDown={(event) => handleOtpKeyDown(index, event)}
                    ref={(el) => {
                      otpRefs.current[index] = el;
                    }}
                    aria-label={`OTP digit ${index + 1}`}
                  />
                ))}
              </div>
              {expiresAt ? <div className="helper-text">Expires at {new Date(expiresAt).toLocaleTimeString('en-US')}</div> : null}
              {secondsLeft > 0 ? <div className="helper-text">Resend available in {secondsLeft}s</div> : <div className="helper-text">You can request a new OTP now.</div>}
              {error ? <div className="error-text">{error}</div> : null}
              {info ? <div className="helper-text">{info}</div> : null}
              {secondsLeft <= 0 ? (
                <div className="captcha-box">
                  {siteKey ? <div ref={captchaRef} /> : <div className="helper-text">VITE_TURNSTILE_SITE_KEY is missing, so Cloudflare Turnstile cannot be rendered.</div>}
                </div>
              ) : null}
              <div className="otp-actions">
                <button className="btn btn-primary" type="submit" disabled={isLoading}>
                  {isLoading ? 'Verifying...' : 'Verify OTP'}
                </button>
                <button className="btn btn-secondary" type="button" onClick={handleRequestOtp} disabled={isLoading || secondsLeft > 0 || !captchaToken}>
                  Resend OTP
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {otpModal ? (
        <Modal title={otpModal.title} message={otpModal.message} onClose={() => setOtpModal(null)} actionLabel="Got it" />
      ) : null}

      <div style={{ marginTop: '30px', textAlign: 'center', color: '#666', fontSize: '18px', width: '100%' }}>
        Support: <a href={`mailto:${supportEmail}`} style={{ color: '#0052cc', textDecoration: 'none' }}>{supportEmail}</a>
      </div>
    </div>
  );
};
