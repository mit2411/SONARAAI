import { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  updateProfile,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  AppleLogo,
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  CircleNotch,
  DeviceMobile,
  EnvelopeSimple,
  Key,
  LockKey,
  User,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { SONARA_LOGO_URL } from '../data/catalog';
import { appleProvider, auth, googleProvider } from '../lib/firebase';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLegal: (page: 'privacy' | 'terms') => void;
  inline?: boolean;
}

type AuthMethod = 'email' | 'phone';
type EmailMode = 'signin' | 'signup' | 'reset';

const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+1', label: 'US / CA (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+61', label: 'Australia (+61)' },
  { code: '+65', label: 'Singapore (+65)' },
];

export function AuthModal({ open, onClose, onOpenLegal, inline = false }: AuthModalProps) {
  const [method, setMethod] = useState<AuthMethod>('email');
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');

  // Email fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  // Phone fields
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [phoneName, setPhoneName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [resendTimer, setResendTimer] = useState(0);

  // Common state
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  const clearRecaptcha = () => {
    try {
      recaptchaVerifierRef.current?.clear();
    } catch {
      // Ignore already-cleared widget errors
    }
    recaptchaVerifierRef.current = null;
  };

  useEffect(() => {
    if (!open) {
      clearRecaptcha();
      setOtpSent(false);
      setOtpCode('');
      setConfirmationResult(null);
      setResendTimer(0);
      setError('');
      setNotice('');
    }
    return () => {
      clearRecaptcha();
    };
  }, [open]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = window.setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendTimer]);

  if (!inline && !open) return null;

  const formatAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('operation-not-allowed')) {
      return method === 'phone'
        ? 'Phone OTP sign-in is not enabled in Firebase Authentication yet. Enable "Phone" under Authentication > Sign-in method, or use Google / Apple / Email.'
        : 'This sign-in provider is not enabled yet in Firebase Authentication. Check Authentication > Sign-in method in Firebase Console.';
    }
    if (msg.includes('account-exists-with-different-credential')) {
      return 'An account already exists with this email using another sign-in method (Google, Apple, or Email). Please sign in with that method.';
    }
    if (msg.includes('unauthorized-domain')) {
      return 'This domain is not yet authorized in Firebase Authentication > Settings > Authorized domains.';
    }
    if (msg.includes('billing-not-enabled')) {
      return 'Phone SMS requires billing enabled on the Firebase project. Please use Google, Apple, or Email Sign-In.';
    }
    if (msg.includes('invalid-phone-number')) {
      return 'Please enter a valid mobile number with digits only.';
    }
    if (msg.includes('invalid-verification-code')) {
      return 'Incorrect 6-digit OTP code. Please check and try again.';
    }
    if (msg.includes('code-expired') || msg.includes('session-expired')) {
      return 'OTP expired. Please request a new code.';
    }
    if (msg.includes('too-many-requests')) {
      return 'Too many attempts right now. Please wait a minute and try again.';
    }
    if (msg.includes('captcha-check-failed')) {
      return 'Security verification failed. Please retry sending the OTP.';
    }
    if (msg.includes('popup-closed-by-user')) {
      return 'Sign-in window was closed before completing.';
    }
    if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
      return 'Invalid email or password.';
    }
    if (msg.includes('email-already-in-use')) {
      return 'An account with this email already exists.';
    }
    if (msg.includes('weak-password')) {
      return 'Password should be at least 6 characters.';
    }
    return msg.replace(/^Firebase:\s*/i, '').replace(/auth\//gi, '');
  };

  const ensureTermsAgreed = () => {
    if (!agreedToTerms) {
      setError('Please agree to the Privacy Policy and Terms & Conditions to continue.');
      return false;
    }
    return true;
  };

  const handleGoogle = async () => {
    if (!ensureTermsAgreed()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApple = async () => {
    if (!ensureTermsAgreed()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await signInWithPopup(auth, appleProvider);
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureTermsAgreed()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (emailMode === 'signin') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onClose();
      } else if (emailMode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
        }
        onClose();
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        setNotice('Password reset instructions sent to your email.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!ensureTermsAgreed()) return;

    const digits = phoneNumber.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 13) {
      setError('Enter a valid mobile number (e.g., 9876543210).');
      return;
    }
    const fullPhone = `${countryCode}${digits}`;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      clearRecaptcha();
      if (!recaptchaContainerRef.current) {
        throw new Error('Verification container not ready. Please try again.');
      }
      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'invisible',
      });
      recaptchaVerifierRef.current = verifier;
      const result = await signInWithPhoneNumber(auth, fullPhone, verifier);
      setConfirmationResult(result);
      setOtpSent(true);
      setResendTimer(30);
      setNotice(`6-digit OTP sent to ${fullPhone}.`);
    } catch (err) {
      clearRecaptcha();
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) {
      setError('Please request an OTP first.');
      return;
    }
    const code = otpCode.replace(/\D/g, '');
    if (code.length !== 6) {
      setError('Enter the 6-digit OTP code sent to your phone.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const cred = await confirmationResult.confirm(code);
      if (phoneName.trim() && !cred.user.displayName) {
        await updateProfile(cred.user, { displayName: phoneName.trim().slice(0, 120) });
      }
      clearRecaptcha();
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const switchMethod = (next: AuthMethod) => {
    setMethod(next);
    setError('');
    setNotice('');
  };

  const card = (
    <div
      className={`w-full max-w-md ${
        inline ? '' : 'max-h-[92vh] overflow-y-auto'
      } rounded-2xl border border-slate-200 dark:border-white/12 bg-white/95 dark:bg-[#0e0e18]/95 backdrop-blur-xl text-slate-900 dark:text-[#f2f3f7] p-6 sm:p-7 shadow-2xl`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src={SONARA_LOGO_URL}
            alt="SONARA AI"
            className="h-11 w-11 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="text-xl font-display font-semibold tracking-tight truncate">
              {method === 'phone'
                ? otpSent
                  ? 'Verify OTP'
                  : 'Phone Sign-In'
                : emailMode === 'signin'
                  ? 'Sign in to SONARA'
                  : emailMode === 'signup'
                    ? 'Create account'
                    : 'Reset password'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sign in or join to unlock your personal music dashboard.
            </p>
          </div>
        </div>
        {!inline && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors shrink-0"
          >
            <X size={18} weight="bold" />
          </button>
        )}
      </div>

      {/* Unified Terms Consent Checkbox (gates Google, Apple, Email & Phone OTP) */}
      <label
        className={`mb-4 flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer select-none transition-colors ${
          agreedToTerms
            ? 'border-cyan-500/40 bg-cyan-500/[0.06]'
            : 'border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/[0.03] hover:border-cyan-500/35'
        }`}
      >
        <input
          type="checkbox"
          checked={agreedToTerms}
          onChange={(e) => {
            setAgreedToTerms(e.target.checked);
            if (e.target.checked) setError('');
          }}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-white/20 text-cyan-500 focus:ring-cyan-500 accent-cyan-500 shrink-0"
        />
        <span className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          I agree to the{' '}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              if (!inline) onClose();
              onOpenLegal('privacy');
            }}
            className="font-medium text-cyan-600 dark:text-cyan-400 underline underline-offset-2 hover:text-cyan-300"
          >
            Privacy Policy
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              if (!inline) onClose();
              onOpenLegal('terms');
            }}
            className="font-medium text-cyan-600 dark:text-cyan-400 underline underline-offset-2 hover:text-cyan-300"
          >
            Terms & Conditions
          </button>
          .
        </span>
      </label>

      {/* Social Sign-In Buttons: Google + Apple */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={busy || !agreedToTerms}
          onClick={() => void handleGoogle()}
          className="w-full flex items-center justify-center gap-2.5 min-h-[44px] py-2.5 px-3 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-blue-600 text-white text-[11px] font-bold shrink-0">
            G
          </span>
          Google
        </button>

        <button
          type="button"
          disabled={busy || !agreedToTerms}
          onClick={() => void handleApple()}
          className="w-full flex items-center justify-center gap-2.5 min-h-[44px] py-2.5 px-3 rounded-xl border border-slate-900/20 dark:border-white/20 bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90 text-xs font-semibold transition-opacity disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <AppleLogo size={17} weight="fill" className="shrink-0" />
          Apple
        </button>
      </div>

      <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
        <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
        <span>or continue with</span>
        <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
      </div>

        {/* Segmented Method Switch: Email | Phone */}
        <div className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/[0.05]">
          <button
            type="button"
            onClick={() => switchMethod('email')}
            className={`inline-flex items-center justify-center gap-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              method === 'email'
                ? 'bg-white dark:bg-[#19192a] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <EnvelopeSimple size={15} weight={method === 'email' ? 'fill' : 'regular'} />
            Email
          </button>
          <button
            type="button"
            onClick={() => switchMethod('phone')}
            className={`inline-flex items-center justify-center gap-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              method === 'phone'
                ? 'bg-white dark:bg-[#19192a] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <DeviceMobile size={15} weight={method === 'phone' ? 'fill' : 'regular'} />
            Phone OTP
          </button>
        </div>

        {/* Feedback Alerts */}
        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
            <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {/* Email Login / Signup / Reset Form */}
        {method === 'email' && (
          <form onSubmit={(e) => void handleEmailSubmit(e)} className="mt-4 space-y-3.5">
            {emailMode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Display name
                </label>
                <div className="relative">
                  <User size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Aarav Mehta"
                    className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/60"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Email address
              </label>
              <div className="relative">
                <EnvelopeSimple size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/60"
                />
              </div>
            </div>

            {emailMode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <LockKey size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/60"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !agreedToTerms}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white py-2.5 px-4 text-sm font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {busy ? (
                <CircleNotch size={16} className="animate-spin" />
              ) : (
                <>
                  <span>
                    {emailMode === 'signin'
                      ? 'Sign In with Email'
                      : emailMode === 'signup'
                        ? 'Create Account'
                        : 'Send Reset Link'}
                  </span>
                  <ArrowRight size={16} weight="bold" />
                </>
              )}
            </button>

            <div className="pt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              {emailMode === 'signin' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('signup');
                      setError('');
                    }}
                    className="hover:text-cyan-500 transition-colors"
                  >
                    Create account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode('reset');
                      setError('');
                    }}
                    className="hover:text-cyan-500 transition-colors"
                  >
                    Forgot password?
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('signin');
                    setError('');
                  }}
                  className="hover:text-cyan-500 transition-colors"
                >
                  Back to sign in
                </button>
              )}
            </div>
          </form>
        )}

        {/* Phone OTP Login Form */}
        {method === 'phone' && (
          <form
            onSubmit={(e) => void (otpSent ? handleVerifyOtp(e) : handleSendOtp(e))}
            className="mt-4 space-y-3.5"
          >
            {!otpSent ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Mobile number
                  </label>
                  <div className="flex gap-2">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] px-2.5 py-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-cyan-500/60 shrink-0"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1">
                      <DeviceMobile size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        inputMode="numeric"
                        required
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value.replace(/[^\d\s-]/g, ''))}
                        placeholder="98765 43210"
                        className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] pl-9 pr-3 py-2.5 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-cyan-500/60"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Your name (optional)
                  </label>
                  <div className="relative">
                    <User size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={phoneName}
                      onChange={(e) => setPhoneName(e.target.value)}
                      placeholder="Display name for new account"
                      className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/60"
                    />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Enter 6-digit OTP
                </label>
                <div className="relative">
                  <Key size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#090910] pl-9 pr-3 py-2.5 text-base font-mono tracking-[0.35em] tabular-nums focus:outline-none focus:ring-2 focus:ring-cyan-500/60"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !agreedToTerms}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white py-2.5 px-4 text-sm font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {busy ? (
                <CircleNotch size={16} className="animate-spin" />
              ) : (
                <>
                  <span>{otpSent ? 'Verify & Sign In' : 'Send OTP'}</span>
                  <ArrowRight size={16} weight="bold" />
                </>
              )}
            </button>

            {otpSent && (
              <div className="pt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                    setError('');
                    setNotice('');
                  }}
                  className="hover:text-cyan-500 transition-colors"
                >
                  Change number
                </button>
                <button
                  type="button"
                  disabled={busy || resendTimer > 0}
                  onClick={() => void handleSendOtp()}
                  className="inline-flex items-center gap-1 hover:text-cyan-500 transition-colors disabled:opacity-50"
                >
                  <ArrowCounterClockwise size={13} />
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                </button>
              </div>
            )}
          </form>
        )}

      {/* Dedicated invisible reCAPTCHA mount point for Firebase Phone Auth */}
      <div ref={recaptchaContainerRef} className="mt-2" />
    </div>
  );

  if (inline) return card;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to SONARA AI"
    >
      {card}
    </div>
  );
}
