import { useState } from 'react';
import { ArrowLeft, BookOpen, CaretDown, Clock, Compass } from '@phosphor-icons/react';
import { EDITORIAL_FAQS, EDITORIAL_GUIDES, type EditorialGuide } from '../data/editorialGuides';
import type { NavRoute } from '../types/sonara';

interface EditorialGuidesViewProps {
  initialGuideId?: string | null;
  onNavigate: (route: NavRoute) => void;
}

const CATEGORIES = ['All', 'Streaming', 'Indian Music', 'Radio', 'Focus & Mood', 'Licensing', 'Creators'] as const;

export function EditorialGuidesView({ initialGuideId = null, onNavigate }: EditorialGuidesViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeGuideId, setActiveGuideId] = useState<string | null>(initialGuideId);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const activeGuide: EditorialGuide | null = activeGuideId
    ? EDITORIAL_GUIDES.find((g) => g.id === activeGuideId) || null
    : null;

  const filteredGuides =
    selectedCategory === 'All'
      ? EDITORIAL_GUIDES
      : EDITORIAL_GUIDES.filter((g) => g.category === selectedCategory);

  if (activeGuide) {
    const related = EDITORIAL_GUIDES.filter((g) => g.id !== activeGuide.id).slice(0, 3);
    return (
      <div className="max-w-4xl mx-auto pb-12 space-y-6">
        <button
          type="button"
          onClick={() => {
            setActiveGuideId(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-cyan-500 transition-colors"
        >
          <ArrowLeft size={14} weight="bold" />
          Back to all Music Guides
        </button>

        <article className="sonara-glass rounded-2xl p-6 md:p-10 space-y-6">
          <header className="space-y-3 border-b border-slate-200/70 dark:border-white/10 pb-6">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
              <span className="text-cyan-600 dark:text-cyan-400">{activeGuide.category}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <Clock size={13} weight="bold" />
                {activeGuide.readTime}
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400">{activeGuide.publishedDate}</span>
            </div>
            <h1 className="text-2xl md:text-4xl font-display font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              {activeGuide.title}
            </h1>
            <p className="text-sm md:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeGuide.summary}
            </p>
          </header>

          <div className="space-y-7 text-sm md:text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
            {activeGuide.sections.map((sec) => (
              <section key={sec.heading} className="space-y-3">
                <h2 className="text-lg md:text-xl font-display font-semibold text-slate-900 dark:text-white">
                  {sec.heading}
                </h2>
                {sec.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </section>
            ))}
          </div>

          <div className="pt-6 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Published by the SONARA AI Editorial Team · Questions?{' '}
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium"
              >
                Contact us
              </button>
            </p>
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors"
            >
              <Compass size={14} weight="bold" />
              Explore Live Music
            </button>
          </div>
        </article>

        <section className="space-y-3">
          <h2 className="text-lg font-display font-bold tracking-tight">More Guides to Read</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {related.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setActiveGuideId(g.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="sonara-glass-card rounded-2xl p-4 text-left space-y-2"
              >
                <div className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
                  {g.category} · {g.readTime}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                  {g.title}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{g.summary}</p>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-10">
      <header className="sonara-glass rounded-2xl p-6 md:p-8 space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
          <BookOpen size={16} weight="duotone" />
          SONARA AI Editorial & Knowledge Base
        </div>
        <h1 className="text-2xl md:text-4xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
          Music Guides, Licensing & Listening Tips
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
          Original articles written to help listeners discover free full-length songs, explore Indian and global internet radio stations, understand music copyrights, and support independent creators online.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              selectedCategory === cat
                ? 'bg-cyan-600 text-white'
                : 'sonara-glass text-slate-700 dark:text-slate-300 hover:border-cyan-400/50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredGuides.map((guide) => (
          <article
            key={guide.id}
            className="sonara-glass-card rounded-2xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
                <span className="text-cyan-600 dark:text-cyan-400 font-semibold">{guide.category}</span>
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <Clock size={12} weight="bold" />
                  {guide.readTime}
                </span>
              </div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white leading-snug">
                {guide.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {guide.summary}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveGuideId(guide.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 transition-colors"
            >
              Read Full Guide →
            </button>
          </article>
        ))}
      </section>

      <section className="sonara-glass rounded-2xl p-6 md:p-8 space-y-4">
        <div className="space-y-1">
          <h2 className="text-xl font-display font-bold tracking-tight text-slate-900 dark:text-white">
            Frequently Asked Questions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clear answers about free listening, live radio sources, official YouTube embeds, and privacy.
          </p>
        </div>

        <div className="divide-y divide-slate-200/70 dark:divide-white/10">
          {EDITORIAL_FAQS.map((faq, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={faq.question} className="py-3.5">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-white hover:text-cyan-500 transition-colors"
                >
                  <span>{faq.question}</span>
                  <CaretDown
                    size={16}
                    weight="bold"
                    className={`shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-cyan-500' : 'text-slate-400'}`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-2.5 text-xs md:text-sm text-slate-600 dark:text-slate-300 leading-relaxed pr-6">
                    {faq.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
