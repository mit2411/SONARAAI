import { useState } from 'react';
import { Check, IndianRupee, Megaphone, Shield, Users, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AdCampaignItem, Artist, PaymentRecord, ReportItem, Track } from '../types/sonara';

const EST_RPM_PER_IMPRESSION_INR = 0.25;

interface AdminViewProps {
  isAdmin: boolean;
  tracks: Track[];
  artists: Artist[];
  reports: ReportItem[];
  ads: AdCampaignItem[];
  payments: PaymentRecord[];
  adImpressionsTotal: number;
  onVerifyPayment: (paymentId: string, decision: 'verified' | 'rejected') => void;
  onApproveTrack: (trackId: string, status: 'approved' | 'rejected') => void;
  onToggleArtistVerify: (artistId: string) => void;
  onUpdateReportStatus: (reportId: string, status: ReportItem['status']) => void;
  onToggleAdStatus: (adId: string) => void;
}

type AdminTab = 'monetization' | 'approvals' | 'reports' | 'artists' | 'ads';

export function AdminView({
  isAdmin,
  tracks,
  artists,
  reports,
  ads,
  payments,
  adImpressionsTotal,
  onVerifyPayment,
  onApproveTrack,
  onToggleArtistVerify,
  onUpdateReportStatus,
  onToggleAdStatus,
}: AdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('monetization');

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto mt-16 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-8 text-center">
        <Shield className="h-8 w-8 text-violet-500 mx-auto mb-3" />
        <h1 className="text-lg font-semibold">Admin Authorization Required</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
          Sign in with the verified platform administrator account to review UPI payments, view ad impressions and subscription revenue, and moderate content.
        </p>
      </div>
    );
  }

  const pendingTracks = tracks.filter((t) => t.approvalStatus === 'pending');
  const pendingPayments = payments.filter((p) => p.status === 'pending_verification');
  const verifiedPayments = payments.filter((p) => p.status === 'verified');
  const verifiedSubRevenue = verifiedPayments.reduce((sum, p) => sum + p.amountInr, 0);
  const estimatedAdRevenue = adImpressionsTotal * EST_RPM_PER_IMPRESSION_INR;

  const revenueChartData = [
    {
      label: 'Ad Revenue (Est.)',
      amount: Number(estimatedAdRevenue.toFixed(2)),
    },
    {
      label: 'Verified Subs',
      amount: verifiedSubRevenue,
    },
    {
      label: 'Pending UPI',
      amount: pendingPayments.reduce((sum, p) => sum + p.amountInr, 0),
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">Admin & Monetization Analytics</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Track live ad impressions, verify UPI subscription payments, and manage catalogue approvals.
        </p>
      </div>

      {/* Monetization KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Megaphone className="h-3.5 w-3.5 text-violet-500" />
            Ad Impressions
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1.5">
            {adImpressionsTotal.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Est. ₹{estimatedAdRevenue.toFixed(2)} (₹0.25/view)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <IndianRupee className="h-3.5 w-3.5 text-emerald-500" />
            Verified Sub Revenue
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1.5">
            ₹{verifiedSubRevenue.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {verifiedPayments.length} verified payments
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Users className="h-3.5 w-3.5 text-blue-500" />
            Pending UPI Reviews
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1.5">
            {pendingPayments.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Awaiting manual check
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-4">
          <div className="text-xs text-slate-500">Active Ad Campaigns</div>
          <div className="text-2xl font-semibold font-mono tabular-nums mt-1.5">
            {ads.filter((a) => a.status === 'active').length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {pendingTracks.length} track approvals open
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] w-fit">
        {(
          [
            { id: 'monetization', label: `Revenue & UPI (${pendingPayments.length})` },
            { id: 'ads', label: 'Ad Inventory' },
            { id: 'approvals', label: `Approvals (${pendingTracks.length})` },
            { id: 'reports', label: `Reports (${reports.length})` },
            { id: 'artists', label: 'Artists' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white dark:bg-[#171724] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'monetization' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] p-5">
            <h2 className="text-sm font-semibold mb-4">Earnings Breakdown (INR)</h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      background: '#0f0f18',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: 8,
                      color: '#f8fafc',
                    }}
                  />
                  <Bar dataKey="amount" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-white/10 text-sm font-semibold">
              UPI Subscription Payments
            </div>
            {payments.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No UPI payment confirmations submitted yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] text-slate-500">
                      <th className="py-2.5 px-4">Subscriber</th>
                      <th className="py-2.5 px-4">Plan</th>
                      <th className="py-2.5 px-4">UTR / Ref</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4 font-medium">{p.userName}</td>
                        <td className="py-3 px-4 text-slate-500">{p.planLabel}</td>
                        <td className="py-3 px-4 font-mono text-xs">{p.utrRef}</td>
                        <td className="py-3 px-4 font-mono text-right tabular-nums">₹{p.amountInr}</td>
                        <td className="py-3 px-4 text-xs capitalize">
                          {p.status.replace('_', ' ')}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {p.status === 'pending_verification' ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                onClick={() => onVerifyPayment(p.id, 'verified')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                              >
                                <Check className="h-3 w-3" /> Verify & Unlock
                              </button>
                              <button
                                onClick={() => onVerifyPayment(p.id, 'rejected')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-medium"
                              >
                                <X className="h-3 w-3" /> Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">{p.createdAtLabel}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'ads' && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] divide-y divide-slate-200 dark:divide-white/10 overflow-hidden">
          {ads.map((ad) => (
            <div key={ad.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
              <div>
                <div className="font-medium">{ad.title}</div>
                <div className="text-xs text-slate-500">
                  {ad.sponsor} · {ad.placement} · {ad.status} ·{' '}
                  <span className="font-mono tabular-nums">{ad.impressions.toLocaleString()}</span> impressions
                </div>
              </div>
              <button
                onClick={() => onToggleAdStatus(ad.id)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-medium"
              >
                {ad.status === 'active' ? 'Pause' : 'Activate'}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'approvals' && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] divide-y divide-slate-200 dark:divide-white/10 overflow-hidden">
          {pendingTracks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No pending tracks awaiting review.</div>
          ) : (
            pendingTracks.map((track) => (
              <div key={track.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-sm">
                <div>
                  <div className="font-medium">{track.title}</div>
                  <div className="text-xs text-slate-500">
                    {track.artistName} · {track.genre} · {track.sourceType}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => onApproveTrack(track.id, 'approved')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    onClick={() => onApproveTrack(track.id, 'rejected')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] divide-y divide-slate-200 dark:divide-white/10 overflow-hidden">
          {reports.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No moderation or copyright reports open.</div>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-sm">
                <div className="min-w-0">
                  <div className="font-medium">{r.targetTitle}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {r.targetType} · Status: {r.status} · {r.reason}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => onUpdateReportStatus(r.id, 'reviewing')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs"
                  >
                    Review
                  </button>
                  <button
                    onClick={() => onUpdateReportStatus(r.id, 'resolved')}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs"
                  >
                    Resolve
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'artists' && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0f0f17] divide-y divide-slate-200 dark:divide-white/10 overflow-hidden">
          {artists.map((artist) => (
            <div key={artist.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
              <div>
                <div className="font-medium">{artist.name}</div>
                <div className="text-xs text-slate-500">
                  {artist.handle} · {artist.location} · {artist.verified ? 'Verified' : 'Unverified'}
                </div>
              </div>
              <button
                onClick={() => onToggleArtistVerify(artist.id)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-medium"
              >
                {artist.verified ? 'Revoke' : 'Verify'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
