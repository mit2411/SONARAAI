import { useState, type FormEvent } from 'react';
import { ArrowLeft, Envelope, FileText, Info, Scales, Shield } from '@phosphor-icons/react';

export type LegalPageId = 'about' | 'contact' | 'privacy' | 'terms' | 'dmca';

interface LegalPageViewProps {
  page: LegalPageId;
  onSwitchPage: (page: LegalPageId) => void;
  onBack: () => void;
}

const PAGE_TABS: Array<{ id: LegalPageId; label: string; icon: typeof Shield }> = [
  { id: 'about', label: 'About Us', icon: Info },
  { id: 'contact', label: 'Contact', icon: Envelope },
  { id: 'privacy', label: 'Privacy Policy', icon: Shield },
  { id: 'terms', label: 'Terms', icon: FileText },
  { id: 'dmca', label: 'DMCA', icon: Scales },
];

export function LegalPageView({ page, onSwitchPage, onBack }: LegalPageViewProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('General Question');
  const [message, setMessage] = useState('');
  const [sentNotice, setSentNotice] = useState(false);

  const handleContactSubmit = (e: FormEvent) => {
    e.preventDefault();
    const subject = encodeURIComponent(`[SONARA AI] ${topic} — ${name || 'Listener'}`);
    const body = encodeURIComponent(`From: ${name || 'Listener'} (${email || 'not provided'})\n\n${message}`);
    setSentNotice(true);
    window.location.href = `mailto:mitpatel24112007@gmail.com?subject=${subject}&body=${body}`;
  };

  return (
    <div className="max-w-4xl mx-auto pb-12 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-cyan-500 transition-colors"
        >
          <ArrowLeft size={15} weight="bold" />
          Back to Home
        </button>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-white/10 sonara-glass p-1 gap-0.5">
          {PAGE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = page === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSwitchPage(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon size={14} weight={active ? 'fill' : 'regular'} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <article className="sonara-glass rounded-2xl p-6 md:p-10 space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {page === 'about' && (
          <>
            <header className="border-b border-slate-200/70 dark:border-white/10 pb-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400 mb-2">
                <Info size={16} weight="duotone" />
                About SONARA AI
              </div>
              <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                Free Music Discovery, Live Global Radio &amp; Editorial Guides
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Operated independently by Mit Patel · Serving listeners worldwide
              </p>
            </header>

            <div className="space-y-5">
              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Our Mission</h2>
                <p>
                  SONARA AI was built to make discovering full-length music, live 24/7 worldwide radio stations, and practical listening guides simple, fast, and accessible to everyone. Instead of hiding content behind forced sign-up gates or cluttered pop-ups, listeners can open the site and explore immediately.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">What You Can Find Here</h2>
                <p>
                  We curate free, legally authorized audio from <strong>Audius</strong> (independent full-length releases), <strong>Internet Archive</strong> (Public Domain and Creative Commons music collections), <strong>Radio Browser</strong> (verified HTTPS live stations covering Hindi, Filmi, Punjabi, South Indian, Lo-Fi, Pop, Rock, Jazz, and Electronic music), and <strong>SomaFM</strong> (ad-free listener-supported studio channels). For popular commercial music videos, our Discover section offers official, visible <strong>YouTube embedded playback</strong> so creators receive rightful credit.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Original Editorial Content</h2>
                <p>
                  Beyond playback, SONARA AI publishes original guides covering free music streaming, regional Indian genres, live internet radio reliability, focus playlist curation, music licensing basics, and independent artist growth strategies. Our goal is to educate listeners and support independent musicians transparently.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Independent &amp; Transparent</h2>
                <p>
                  SONARA AI is an independent web publication operated by Mit Patel. For feedback, partnerships, creator submissions, or policy inquiries, reach us anytime at{' '}
                  <a href="mailto:mitpatel24112007@gmail.com" className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium">
                    mitpatel24112007@gmail.com
                  </a>.
                </p>
              </section>
            </div>
          </>
        )}

        {page === 'contact' && (
          <>
            <header className="border-b border-slate-200/70 dark:border-white/10 pb-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400 mb-2">
                <Envelope size={16} weight="duotone" />
                Contact Us
              </div>
              <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                Get in Touch With SONARA AI
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                We typically reply within 1–2 business days.
              </p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-5 space-y-4">
                <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/50 dark:bg-white/[0.04] p-4 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">General Support &amp; Feedback</div>
                  <a href="mailto:mitpatel24112007@gmail.com" className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline break-all font-medium">
                    mitpatel24112007@gmail.com
                  </a>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    For broken radio streams, playlist suggestions, account help, or advertising questions.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/50 dark:bg-white/[0.04] p-4 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">Copyright &amp; DMCA Notices</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Email the track title, exact link, and proof of ownership to the address above with subject line <span className="font-mono">DMCA Notice</span>. Verified requests are reviewed promptly.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/50 dark:bg-white/[0.04] p-4 space-y-1">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">Publisher</div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">SONARA AI — Mit Patel</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">India · https://sonaraai.netlify.app/</p>
                </div>
              </div>

              <form onSubmit={handleContactSubmit} className="md:col-span-7 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="contact-name" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Your Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      placeholder="Enter your name"
                      className="w-full rounded-xl border border-slate-300/80 dark:border-white/15 bg-white/70 dark:bg-white/[0.06] px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/70"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="contact-email" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Your Email
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-slate-300/80 dark:border-white/15 bg-white/70 dark:bg-white/[0.06] px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/70"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="contact-topic" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Topic
                  </label>
                  <select
                    id="contact-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full rounded-xl border border-slate-300/80 dark:border-white/15 bg-white/90 dark:bg-[#10121e] px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/70"
                  >
                    <option>General Question</option>
                    <option>Broken Stream / Bug Report</option>
                    <option>Creator Submission Inquiry</option>
                    <option>Privacy / Data Deletion Request</option>
                    <option>DMCA / Copyright Notice</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="contact-message" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    required
                    placeholder="Tell us how we can help..."
                    className="w-full rounded-xl border border-slate-300/80 dark:border-white/15 bg-white/70 dark:bg-white/[0.06] px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/70"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors"
                >
                  <Envelope size={14} weight="bold" />
                  Open Email Draft
                </button>
                {sentNotice && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400">
                    Your email client should open with this draft addressed to mitpatel24112007@gmail.com.
                  </p>
                )}
              </form>
            </div>
          </>
        )}

        {page === 'privacy' && (
          <>
            <header className="border-b border-slate-200/70 dark:border-white/10 pb-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400 mb-2">
                <Shield size={16} weight="duotone" />
                SONARA AI Legal
              </div>
              <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                Privacy Policy
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Last updated: December 22, 2026
              </p>
            </header>

            <div className="space-y-5">
              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">1. Information We Collect</h2>
                <p>
                  Browsing Music Guides, listening to free full-length streams, and tuning into live radio on SONARA AI do not require an account. If you optionally sign in using Google or Email via Firebase Authentication, we collect basic profile information (display name, email address, and profile photo) along with your saved playlists, liked tracks, and listening history so they can sync across your devices.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">2. Google AdSense &amp; Third-Party Advertising Cookies</h2>
                <p>
                  We use <strong>Google AdSense</strong> to display advertisements on content pages and help keep SONARA AI free. Third-party vendors, including Google, use cookies (such as the DoubleClick cookie) to serve ads based on a user’s prior visits to this website or other websites on the internet.
                </p>
                <p>
                  Google’s use of advertising cookies enables it and its partners to serve ads to our users based on their visit to SONARA AI and/or other sites across the web. You may opt out of personalized advertising at any time by visiting{' '}
                  <a href="https://adssettings.google.com/" target="_blank" rel="noopener noreferrer" className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium">
                    Google Ads Settings
                  </a>{' '}
                  or by visiting{' '}
                  <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer" className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium">
                    www.aboutads.info
                  </a>.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">3. Local Storage &amp; Preferences</h2>
                <p>
                  We store lightweight settings inside your browser’s local storage to remember your theme (light or dark mode), audio quality preferences, playlist markers, playback queue, and ad-impression limits so your listening experience remains consistent across visits.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">4. Third-Party Music &amp; Video Sources</h2>
                <p>
                  Audio streams and metadata are loaded directly from authorized public directories including <strong>Audius</strong>, <strong>Internet Archive</strong>, <strong>Radio Browser</strong>, and <strong>SomaFM</strong>. Embedded music videos in Discover use the official privacy-enhanced <strong>YouTube</strong> embed player (<span className="font-mono text-xs">youtube-nocookie.com</span>). These services operate under their own privacy policies and terms.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">5. Payments &amp; Security</h2>
                <p>
                  We do not store bank passwords, UPI PINs, or payment card numbers. If you submit a voluntary upgrade request via UPI (<span className="font-mono text-xs">mitpatel24112007@okhdfcbank</span>), only the selected plan and reference ID (UTR) are recorded for verification.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">6. Your Privacy Rights &amp; Data Deletion</h2>
                <p>
                  Depending on your location (including under GDPR, CCPA/CPRA, and India’s DPDP Act), you may request access to, correction of, or deletion of your personal data. You can also manage cookies directly through your browser settings. To submit a deletion request, email{' '}
                  <a href="mailto:mitpatel24112007@gmail.com" className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium">
                    mitpatel24112007@gmail.com
                  </a>.
                </p>
              </section>
            </div>
          </>
        )}

        {page === 'terms' && (
          <>
            <header className="border-b border-slate-200/70 dark:border-white/10 pb-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400 mb-2">
                <FileText size={16} weight="duotone" />
                SONARA AI Legal
              </div>
              <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                Terms &amp; Conditions
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Last updated: December 22, 2026
              </p>
            </header>

            <div className="space-y-5">
              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">1. Acceptance of Terms</h2>
                <p>
                  By accessing or using SONARA AI (https://sonaraai.netlify.app/), you agree to comply with these Terms &amp; Conditions and our Privacy Policy. If you do not agree, please discontinue use of the site.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">2. Free Access, Advertising &amp; Optional Upgrades</h2>
                <p>
                  Public guides, free full-length streams, and live radio channels are provided free of charge and supported in part by advertising (including Google AdSense). Optional Premium and Creator Pro plans remove site ads and unlock extra studio features. Manual UPI upgrade submissions remain pending until verified.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">3. Music Licensing &amp; YouTube Embeds</h2>
                <p>
                  All external streams come from Public Domain, Creative Commons, open-access creator platforms (Audius, Internet Archive, Radio Browser, SomaFM), or official visible YouTube embedded players. You agree not to scrape, download, redistribute, or circumvent access controls of copyrighted content.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">4. User Accounts &amp; Creator Submissions</h2>
                <p>
                  Creators submitting tracks or community posts confirm they own or hold authorization for all submitted materials. We reserve the right to review, moderate, or remove any content that violates law, copyright, or community guidelines.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">5. Limitation of Liability</h2>
                <p>
                  External stream availability depends on third-party public directories and stations. SONARA AI is provided on an &ldquo;as is&rdquo; basis without warranties regarding uninterrupted uptime of external feeds.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">6. Contact</h2>
                <p>
                  For questions regarding these Terms &amp; Conditions, email{' '}
                  <a href="mailto:mitpatel24112007@gmail.com" className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium">
                    mitpatel24112007@gmail.com
                  </a>.
                </p>
              </section>
            </div>
          </>
        )}

        {page === 'dmca' && (
          <>
            <header className="border-b border-slate-200/70 dark:border-white/10 pb-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400 mb-2">
                <Scales size={16} weight="duotone" />
                Copyright &amp; Takedown
              </div>
              <h1 className="text-2xl md:text-3xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
                DMCA &amp; Copyright Policy
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Last updated: December 22, 2026
              </p>
            </header>

            <div className="space-y-5">
              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Respect for Intellectual Property</h2>
                <p>
                  SONARA AI respects the intellectual property rights of artists, labels, broadcasters, and publishers. We do not host pirated commercial MP3 files or bypass YouTube or streaming platform protections. Our platform only streams from open-licensed APIs (Audius, Internet Archive Public Domain/CC, Radio Browser, SomaFM) and official visible YouTube embeds.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">How to Submit a Takedown Notice</h2>
                <p>
                  If you believe a listing, community post, or creator-uploaded track on SONARA AI infringes your copyright, please send an email with subject line <strong>DMCA Takedown Notice</strong> to{' '}
                  <a href="mailto:mitpatel24112007@gmail.com" className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium">
                    mitpatel24112007@gmail.com
                  </a>{' '}
                  including:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-300">
                  <li>Your full name, role, and contact details.</li>
                  <li>Identification of the copyrighted work claimed to be infringed.</li>
                  <li>The exact track title, source link, or URL on SONARA AI.</li>
                  <li>A good-faith statement that the use is not authorized by the copyright owner.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Action &amp; Third-Party Hosts</h2>
                <p>
                  We review verified notices promptly and remove infringing user-submitted items or index references from SONARA AI. For content streamed directly from third-party public hosts (such as Audius, Internet Archive, Radio Browser, or YouTube), please also notify the original hosting provider so the source file itself is updated.
                </p>
              </section>
            </div>
          </>
        )}
      </article>
    </div>
  );
}
