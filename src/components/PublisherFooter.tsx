import { SONARA_LOGO_URL } from '../data/catalog';
import type { NavRoute } from '../types/sonara';

interface PublisherFooterProps {
  onNavigate: (route: NavRoute) => void;
}

export function PublisherFooter({ onNavigate }: PublisherFooterProps) {
  const navLinks: Array<{ label: string; route: NavRoute }> = [
    { label: 'Music Guides', route: 'guides' },
    { label: 'About Us', route: 'about' },
    { label: 'Contact', route: 'contact' },
    { label: 'Privacy Policy', route: 'privacy' },
    { label: 'Terms & Conditions', route: 'terms' },
    { label: 'DMCA & Copyright', route: 'dmca' },
  ];

  return (
    <footer className="mt-12 sonara-glass rounded-2xl p-6 md:p-8 space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <img
              src={SONARA_LOGO_URL}
              alt="SONARA AI"
              className="h-9 w-9 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
            />
            <div>
              <div className="text-sm font-display font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                SONARA <span className="text-cyan-500 dark:text-cyan-400">AI</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Free Music Discovery, Live Radio &amp; Editorial Guides
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
            SONARA AI connects listeners with open-licensed full-length music from Audius and Internet Archive, 24/7 live HTTPS stations via Radio Browser and SomaFM, original editorial guides, and official embedded YouTube music videos.
          </p>
        </div>

        <div className="md:col-span-4 space-y-2.5">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">Publisher &amp; Policies</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            {navLinks.map((link) => (
              <button
                key={link.route}
                type="button"
                onClick={() => {
                  onNavigate(link.route);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-left text-slate-600 dark:text-slate-400 hover:text-cyan-500 transition-colors"
              >
                {link.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-3 space-y-2.5">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">Contact &amp; Support</div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Questions, feedback, creator inquiries, or copyright notices:
          </p>
          <a
            href="mailto:mitpatel24112007@gmail.com"
            className="block text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline break-all"
          >
            mitpatel24112007@gmail.com
          </a>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div>© 2026 SONARA AI · Operated by Mit Patel</div>
        <div className="flex flex-wrap items-center gap-3">
          <a href="./guides.html" className="hover:text-cyan-500 transition-colors">Guides Index</a>
          <a href="./about.html" className="hover:text-cyan-500 transition-colors">About</a>
          <a href="./privacy-policy.html" className="hover:text-cyan-500 transition-colors">Privacy</a>
          <a href="./terms.html" className="hover:text-cyan-500 transition-colors">Terms</a>
          <a href="./dmca.html" className="hover:text-cyan-500 transition-colors">DMCA</a>
        </div>
      </div>
    </footer>
  );
}
