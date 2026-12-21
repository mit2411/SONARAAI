import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Infinity as InfinityIcon,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import type { PaymentRecord, SubscriptionTier } from '../types/sonara';

export const UPI_MERCHANT_ID = 'mitpatel24112007@okhdfcbank';
export const UPI_MERCHANT_NAME = 'SONARA AI';

interface BillingViewProps {
  currentTier: SubscriptionTier;
  userId: string;
  userName: string;
  payments: PaymentRecord[];
  onSubmitUpiPayment: (payload: {
    planId: string;
    planLabel: string;
    tier: SubscriptionTier;
    amountInr: number;
    utrRef: string;
  }) => void;
}

interface SelectedPlan {
  id: string;
  name: string;
  label: string;
  tier: SubscriptionTier;
  amountInr: number;
}

export function BillingView({
  currentTier,
  userName,
  payments,
  onSubmitUpiPayment,
}: BillingViewProps) {
  const [annual, setAnnual] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<SelectedPlan | null>(null);
  const [utrRef, setUtrRef] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState('');

  const plans = [
    {
      id: 'free',
      audience: 'Free forever',
      name: 'Free',
      priceLabel: '₹0',
      amountInr: 0,
      cadence: 'forever',
      features: [
        'Full access to all songs for free',
        'Short sponsored ad every 2–3 songs',
        'Standard audio quality (128 kbps)',
        'Up to 6 skips per hour',
        'Create & share playlists',
      ],
      cta: currentTier === 'free' ? 'Current Plan' : 'Included',
      planTier: 'free' as SubscriptionTier,
      planKey: null,
    },
    {
      id: 'premium',
      audience: 'Most popular',
      name: 'Premium',
      priceLabel: annual ? '₹1,499' : '₹149',
      amountInr: annual ? 1499 : 149,
      cadence: annual ? '/year (save 16%)' : '/month',
      features: [
        'Ad-free listening everywhere',
        'Offline download for saved songs',
        'High-quality audio (320 kbps)',
        'Unlimited skips anytime',
        'Expanded AI Music Studio credits',
      ],
      cta: currentTier === 'premium' ? 'Active Plan' : 'Upgrade to Premium',
      planTier: 'premium' as SubscriptionTier,
      planKey: annual ? 'premium_yearly' : 'premium_monthly',
    },
    {
      id: 'creator_pro',
      audience: 'For artists & labels',
      name: 'Creator Pro',
      priceLabel: annual ? '₹3,999' : '₹399',
      amountInr: annual ? 3999 : 399,
      cadence: annual ? '/year (save 16%)' : '/month',
      features: [
        'Everything in Premium',
        'Unlimited track uploads & analytics',
        'Priority Music Studio & Lyric Lab',
        'Sponsored campaign tools',
        'Verified creator badge eligibility',
      ],
      cta: currentTier === 'creator_pro' ? 'Active Plan' : 'Get Creator Pro',
      planTier: 'creator_pro' as SubscriptionTier,
      planKey: annual ? 'creator_yearly' : 'creator_monthly',
    },
  ];

  const myLatestPending = payments.find((p) => p.status === 'pending_verification');

  const upiDeepLink = selectedPlan
    ? `upi://pay?pa=${encodeURIComponent(UPI_MERCHANT_ID)}&pn=${encodeURIComponent(
        UPI_MERCHANT_NAME
      )}&am=${selectedPlan.amountInr}&cu=INR&tn=${encodeURIComponent(selectedPlan.label)}`
    : '';

  const copyUpi = async () => {
    try {
      await navigator.clipboard.writeText(UPI_MERCHANT_ID);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setCopiedUpi(false);
    }
  };

  const handleConfirmPaid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    const cleanRef = utrRef.trim() || `UPI-${Date.now().toString().slice(-8)}`;
    onSubmitUpiPayment({
      planId: selectedPlan.id,
      planLabel: selectedPlan.label,
      tier: selectedPlan.tier,
      amountInr: selectedPlan.amountInr,
      utrRef: cleanRef,
    });
    setSubmittedNotice(
      `Payment confirmation sent for ${selectedPlan.label} (₹${selectedPlan.amountInr}). Ref: ${cleanRef}. Admin verification is pending against UPI ID ${UPI_MERCHANT_ID}.`
    );
    setUtrRef('');
    setSelectedPlan(null);
  };

  return (
    <div className="space-y-8 pb-8">
      {/* Hero Banner */}
      <div className="rounded-2xl border border-violet-500/25 bg-gradient-to-br from-[#19122e] via-[#10142a] to-[#0b0e18] text-white p-6 md:p-9 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-xl space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-300">
            <Crown className="h-4 w-4" />
            SONARA Premium
          </div>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight leading-tight">
            Unlock ad-free music without limits.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Every song stays free to play on SONARA. Upgrade anytime for offline downloads, 320 kbps high-quality audio, unlimited skips, and zero audio ad breaks.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/10 self-start shrink-0">
          <button
            onClick={() => setAnnual(false)}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
              !annual ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-200 hover:text-white'
            }`}
          >
            Monthly
          </button>
          <button
            onClick={() => setAnnual(true)}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
              annual ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-200 hover:text-white'
            }`}
          >
            Yearly · Save 16%
          </button>
        </div>
      </div>

      {/* Pending / Submitted Notice */}
      {(submittedNotice || myLatestPending) && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
          <Clock className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs leading-relaxed">
            <div className="font-semibold">
              {submittedNotice ? 'Confirmation received' : 'Payment awaiting verification'}
            </div>
            <p>
              {submittedNotice ||
                `Your ${myLatestPending?.planLabel} payment (₹${myLatestPending?.amountInr}, Ref: ${myLatestPending?.utrRef}) is awaiting verification in the Admin Console. Once verified, Premium unlocks permanently.`}
            </p>
          </div>
        </div>
      )}

      {/* Plans Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const isHighlight = plan.id === 'premium';
          const isCurrent = currentTier === plan.planTier;
          return (
            <div
              key={plan.id}
              className={`rounded-2xl border p-6 flex flex-col justify-between bg-white dark:bg-[#0f0f18] transition-colors ${
                isHighlight
                  ? 'border-blue-500/70'
                  : 'border-slate-200 dark:border-white/10'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {plan.audience}
                  </span>
                  {isCurrent && (
                    <span className="text-xs font-medium text-emerald-500">Active</span>
                  )}
                </div>
                <h2 className="text-2xl font-semibold mt-1">{plan.name}</h2>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-3xl font-semibold font-mono tabular-nums">
                    {plan.priceLabel}
                  </span>
                  <span className="text-xs text-slate-500">{plan.cadence}</span>
                </div>

                <ul className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                disabled={!plan.planKey || isCurrent}
                onClick={() =>
                  plan.planKey &&
                  setSelectedPlan({
                    id: plan.planKey,
                    name: plan.name,
                    label: `${plan.name} (${annual ? 'Yearly' : 'Monthly'})`,
                    tier: plan.planTier,
                    amountInr: plan.amountInr,
                  })
                }
                className={`mt-8 w-full py-2.5 px-4 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 ${
                  isHighlight
                    ? 'bg-blue-600 hover:bg-blue-500 text-white'
                    : 'border border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                {plan.cta}
              </button>
            </div>
          );
        })}
      </div>

      {/* Feature Comparison Highlights */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { icon: ShieldCheck, title: 'Ad-Free Listening', desc: 'Zero audio or banner breaks between tracks.' },
          { icon: Download, title: 'Offline Downloads', desc: 'Save songs locally for travel & low-network playback.' },
          { icon: Volume2, title: 'High-Quality 320k', desc: 'Crisper studio clarity compared to 128k Free.' },
          { icon: InfinityIcon, title: 'Unlimited Skips', desc: 'Skip freely past the 6/hr Free tier limit.' },
        ].map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f18] p-4 space-y-2"
          >
            <Icon className="h-5 w-5 text-blue-500" />
            <div className="text-sm font-semibold">{title}</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>

      {/* UPI Payment Info Card */}
      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f18] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-sm font-semibold">Direct UPI Payments Accepted</div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pay seamlessly with GPay, PhonePe, Paytm, or any BHIM UPI app to{' '}
            <span className="font-mono text-slate-900 dark:text-white font-medium">
              {UPI_MERCHANT_ID}
            </span>
          </p>
        </div>
        <button
          onClick={() => void copyUpi()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5 shrink-0"
        >
          {copiedUpi ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedUpi ? 'Copied UPI ID' : 'Copy UPI ID'}
        </button>
      </div>

      {/* UPI Checkout Modal */}
      {selectedPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Pay via UPI"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10101b] text-slate-900 dark:text-white p-6 shadow-2xl space-y-5 my-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Pay via UPI</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedPlan.label} · <span className="font-mono font-semibold text-slate-900 dark:text-white">₹{selectedPlan.amountInr}</span>
                </p>
              </div>
              <button
                onClick={() => setSelectedPlan(null)}
                aria-label="Close payment dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Real Scannable UPI QR Code */}
            <div className="flex flex-col items-center gap-3 p-5 rounded-xl bg-white text-slate-900 border border-slate-200">
              <QRCodeSVG value={upiDeepLink} size={176} level="M" includeMargin />
              <div className="text-center">
                <div className="text-xs font-medium text-slate-500">Scan with any UPI App</div>
                <div className="text-sm font-mono font-semibold mt-0.5">{UPI_MERCHANT_ID}</div>
              </div>
            </div>

            {/* Copy UPI & Open UPI App Deep Link */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void copyUpi()}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-medium hover:bg-slate-100 dark:hover:bg-white/5"
              >
                {copiedUpi ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedUpi ? 'Copied' : 'Copy UPI ID'}
              </button>
              <a
                href={upiDeepLink}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open UPI App
              </a>
            </div>

            {/* I have paid form */}
            <form onSubmit={handleConfirmPaid} className="space-y-3 pt-2 border-t border-slate-200 dark:border-white/10">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  UTR / Transaction Reference ID (recommended)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={utrRef}
                  onChange={(e) => setUtrRef(e.target.value)}
                  placeholder="e.g. 435112345678"
                  className="w-full rounded-lg border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-[#090910] px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                After paying ₹{selectedPlan.amountInr} as {userName}, click below. Your payment is logged as pending verification and unlocks permanently once confirmed in the Admin Console.
              </p>
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
              >
                I have paid
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
