import { ArrowLeft, FileText, Shield } from 'lucide-react';

interface LegalPageViewProps {
  page: 'privacy' | 'terms';
  onSwitchPage: (page: 'privacy' | 'terms') => void;
  onBack: () => void;
}

export function LegalPageView({ page, onSwitchPage, onBack }: LegalPageViewProps) {
  const isPrivacy = page === 'privacy';

  return (
    <div className="max-w-3xl mx-auto pb-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-cyan-500 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to App
        </button>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10101a] p-1">
          <button
            onClick={() => onSwitchPage('privacy')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              isPrivacy
                ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            Privacy Policy
          </button>
          <button
            onClick={() => onSwitchPage('terms')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              !isPrivacy
                ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Terms & Conditions
          </button>
        </div>
      </div>

      <article className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0e0e18] p-6 md:p-10 space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <header className="border-b border-slate-200 dark:border-white/10 pb-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-cyan-600 dark:text-cyan-400 mb-2">
            {isPrivacy ? <Shield className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
            SONARA AI Legal
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isPrivacy ? 'Privacy Policy' : 'Terms & Conditions'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Last updated: December 20, 2026
          </p>
        </header>

        {isPrivacy ? (
          <div className="space-y-5">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">1. Information We Collect</h2>
              <p>
                When you create an account or sign in to SONARA AI, we may collect basic profile information such as your display name, email address, and profile photo, along with your playlists, liked songs, listening history, and optional creator submissions.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">2. Local Storage & Preferences</h2>
              <p>
                We use browser storage to remember your theme preference (light or dark mode), audio quality selection, offline playlist markers, playback queue, and ad-impression counters so your listening session remains smooth across visits.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">3. Third-Party Music Sources</h2>
              <p>
                SONARA AI connects to authorized public music sources including Audius, Jamendo Creative Commons (via Openverse), Internet Archive (Public Domain and Creative Commons audio), official YouTube embeds, and the iTunes Search catalog. If you optionally connect your Spotify account, authorization tokens are stored securely on the server session and can be disconnected anytime from Settings.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">4. Advertising & Payments</h2>
              <p>
                Free-tier accounts display sponsored banners and short audio ad breaks to support free streaming. If you submit a Premium subscription payment via UPI (<span className="font-mono text-xs">mitpatel24112007@okhdfcbank</span>), only your plan selection and optional UTR/reference ID are stored for manual verification. We do not store bank passwords, UPI PINs, or card numbers.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">5. Your Rights & Data Control</h2>
              <p>
                You can update your playlists, remove saved favorites, sign out at any time, or clear browser storage to reset local preferences. To request account or data deletion, contact us using the email below.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">6. Contact</h2>
              <p>
                Questions about this Privacy Policy can be sent to{' '}
                <a href="mailto:mitpatel24112007@gmail.com" className="text-cyan-600 dark:text-cyan-400 hover:underline">
                  mitpatel24112007@gmail.com
                </a>.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">1. Acceptance of Terms</h2>
              <p>
                By checking the agreement box and signing in to or using SONARA AI, you agree to these Terms & Conditions and our Privacy Policy. If you do not agree, please do not use the service.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">2. Free Tier & Advertising</h2>
              <p>
                Free users may stream available tracks at standard quality with a skip limit and periodic sponsored banners or audio ad breaks. Ad frequency and campaign content may change over time to support the platform.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">3. Premium Subscriptions & UPI Payments</h2>
              <p>
                Premium and Creator Pro tiers unlock ad-free listening, offline download markers, 320 kbps audio preferences, and unlimited skips. Manual UPI payments submitted to{' '}
                <span className="font-mono text-xs">mitpatel24112007@okhdfcbank</span> remain marked as pending verification until confirmed by an administrator.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">4. Music Licensing & Acceptable Use</h2>
              <p>
                You agree to use SONARA AI solely for personal, non-commercial listening and authorized creative workflows. External streams are provided under Public Domain, Creative Commons, or authorized preview terms by their respective platforms. You must not scrape, redistribute, or upload copyrighted content you do not own or have permission to share.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">5. Creator Uploads & Moderation</h2>
              <p>
                Creators submitting music or community posts confirm they hold all necessary rights. SONARA AI reserves the right to review, reject, or remove content that violates these terms or applicable copyright laws.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">6. Changes & Contact</h2>
              <p>
                We may update these Terms & Conditions as new features are introduced. Continued use of SONARA AI after updates indicates acceptance. For support, email{' '}
                <a href="mailto:mitpatel24112007@gmail.com" className="text-cyan-600 dark:text-cyan-400 hover:underline">
                  mitpatel24112007@gmail.com
                </a>.
              </p>
            </section>
          </div>
        )}
      </article>
    </div>
  );
}
