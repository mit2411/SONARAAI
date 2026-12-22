import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowRight,
  ArrowSquareOut,
  CheckCircle,
  CircleNotch,
  Copy,
  EnvelopeSimple,
  LockKey,
  User,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { SONARA_LOGO_URL } from '../data/catalog';
import { auth, googleProvider } from '../lib/firebase';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLegal: (page: 'privacy' | 'terms') => void;
  inline?: boolean;
}

type EmailMode = 'signin' | 'signup' | 'reset';

const FIREBASE_AUTH_SETTINGS_URL =
  'https://console.firebase.google.com/project/sigma-territory-hn2tx/authentication/settings';

export function AuthModal({ open, onClose, onOpenLegal, inline = false }: AuthModalProps) {
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showDomainHelp, setShowDomainHelp] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open && !inline) {
      setError('');
      setNotice('');
      setShowDomainHelp(false);
    }
  }, [open, inline]);

  if (!inline && !open) return null;

  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  const formatAuthError = (err: unknown): { message: string; isDomainError?: boolean } => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const msg = err instanceof Error ? err.message : String(err);

    if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
      return {
        isDomainError: true,
        message: `Google Sign-In is blocked on "${currentHost}" because it is not listed under Firebase Authorized Domains.`,
      };
    }
    if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
      return {
        message:
          'This sign-in method is not enabled in Firebase Authentication yet. Check Authentication → Sign-in method.',
      };
    }
    if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
      return {
        message:
          'Your browser blocked the Google Sign-In popup. Please allow popups for this site and click Continue with Google again.',
      };
    }
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      msg.includes('popup-closed-by-user')
    ) {
      return { message: 'Sign-in window was closed before completing.' };
    }
    if (
      code === 'auth/account-exists-with-different-credential' ||
      msg.includes('account-exists-with-different-credential')
    ) {
      return {
        message:
          'An account already exists with this email using a different sign-in method. Please sign in with that method.',
      };
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      msg.includes('invalid-credential')
    ) {
      return { message: 'Invalid email or password.' };
    }
    if (code === 'auth/email-already-in-use' || msg.includes('email-already-in-use')) {
      return { message: 'An account with this email already exists.' };
    }
    if (code === 'auth/weak-password' || msg.includes('weak-password')) {
      return { message: 'Password should be at least 6 characters.' };
    }
    if (code === 'auth/too-many-requests' || msg.includes('too-many-requests')) {
      return { message: 'Too many attempts right now. Please wait a minute and try again.' };
    }
    return {
      message: msg.replace(/^Firebase:\s*/i, '').replace(/auth\//gi, ''),
    };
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
    setShowDomainHelp(false);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      const formatted = formatAuthError(err);
      setError(formatted.message);
      setShowDomainHelp(Boolean(formatted.isDomainError));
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
    setShowDomainHelp(false);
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
      const formatted = formatAuthError(err);
      setError(formatted.message);
      setShowDomainHelp(Boolean(formatted.isDomainError));
    } finally {
      setBusy(false);
    }
  };

  const card = (
    <div
      className={`sonara-modal-enter w-full max-w-md ${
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
              {emailMode === 'signin'
                ? 'Sign in to SONARA'
                : emailMode === 'signup'
                  ? 'Create account'
                  : 'Reset password'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sign in with Google or Email to open your dashboard.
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

      {/* Unified Terms Consent Checkbox (gates Google and Email) */}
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

      {/* Google Sign-In Button */}
      <button
        type="button"
        disabled={busy || !agreedToTerms}
        onClick={() => void handleGoogle()}
        className="w-full flex items-center justify-center gap-3 min-h-[46px] py-2.5 px-4 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.1] text-sm font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
      >
        <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-blue-600 text-white text-xs font-bold shrink-0">
          G
        </span>
        Continue with Google
      </button>

      <div className="my-4 flex items-center gap-3 text-[11px] text-slate-400">
        <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
        <span>or continue with email</span>
        <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 space-y-2">
          <div className="flex items-start gap-2.5">
            <WarningCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          {showDomainHelp && (
            <div className="pl-6 space-y-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span>Add</span>
                <code className="font-mono font-semibold text-white bg-black/40 px-1.5 py-0.5 rounded break-all">
                  {currentHost}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(currentHost);
                    setCopiedHost(true);
                    window.setTimeout(() => setCopiedHost(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 font-medium"
                >
                  <Copy size={11} />
                  {copiedHost ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                Keep <strong>both</strong> <code className="font-mono">mit2411.github.io</code> and this preview domain inside <strong>Authorized domains</strong>.
              </div>
              <a
                href={FIREBASE_AUTH_SETTINGS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-cyan-600 dark:text-cyan-300 underline underline-offset-2"
              >
                Open Firebase Authentication Settings
                <ArrowSquareOut size={12} />
              </a>
            </div>
          )}
        </div>
      )}

      {notice && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle size={16} weight="fill" className="shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Email Login / Signup / Reset Form */}
      <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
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
                  setShowDomainHelp(false);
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
                  setShowDomainHelp(false);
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
                setShowDomainHelp(false);
              }}
              className="hover:text-cyan-500 transition-colors"
            >
              Back to sign in
            </button>
          )}
        </div>
      </form>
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
