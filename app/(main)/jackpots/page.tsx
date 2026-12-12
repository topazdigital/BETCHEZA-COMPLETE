import type { Metadata } from 'next';
import Link from 'next/link';
import JackpotsBoard from './jackpots-board';
import { SUPPORTED_BOOKMAKERS } from '@/lib/jackpot-types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kenya Jackpot Predictions Today | SportPesa & Betika',
  description: 'Free AI jackpot predictions for all Kenyan bookmakers today. SportPesa Mega Jackpot (17 games), SportPesa Midweek Jackpot, Betika Grand Jackpot, OdiBets Jackpot Bonanza, Mozzartbet Mega Jackpot — banker picks & confidence ratings updated daily.',
  keywords: [
    'Kenya jackpot predictions today',
    'jackpot predictions today Kenya',
    'free jackpot predictions Kenya',
    'Kenya jackpot tips today',
    'best jackpot predictions Kenya',
    'most accurate jackpot tips Kenya',
    'SportPesa jackpot predictions',
    'SportPesa Mega Jackpot prediction',
    'SportPesa Mega Jackpot predictions today',
    'SportPesa Mega Jackpot prediction today',
    'SportPesa Mega Jackpot tips today',
    'SportPesa Mega Jackpot 17 games',
    'mega jackpot prediction 17 games',
    'mega jackpot prediction today',
    'mega jackpot tips today',
    'mega jackpot prediction Kenya',
    'SportPesa Midweek Jackpot predictions',
    'SportPesa Midweek Jackpot tips today',
    'Betika jackpot predictions',
    'Betika Grand Jackpot predictions',
    'Betika Grand Jackpot tips today',
    'OdiBets jackpot predictions',
    'OdiBets jackpot tips today',
    'Mozzartbet jackpot predictions',
    'Mozzartbet Mega Jackpot predictions',
    'Betin jackpot predictions',
    'jackpot banker Kenya',
    'jackpot banker today Kenya',
    'AI jackpot tips Kenya',
    'jackpot analysis Kenya',
    'sure jackpot prediction Kenya',
    'jackpot free picks Kenya',
    'jackpot tips Kenya free',
    'how to win jackpot Kenya',
    'winning jackpot tips Kenya',
    'best betting tips Kenya jackpot',
    'jackpot predictions free Kenya',
    'Betcheza jackpot',
    'jackpot winners Kenya',
  ],
  openGraph: {
    title: 'Kenya Jackpot Predictions Today | Free AI Tips — Betcheza',
    description: 'Free AI-powered jackpot predictions for SportPesa Mega & Midweek Jackpot, Betika Grand Jackpot, OdiBets, Betin and Mozzartbet. All 17-game jackpot cards covered — updated daily.',
    url: 'https://www.betcheza.co.ke/jackpots',
    type: 'website',
    siteName: 'Betcheza',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Kenya Jackpot Predictions Today | Betcheza',
    description: 'Free AI jackpot tips for SportPesa Mega Jackpot, Betika Grand Jackpot, OdiBets & Mozzartbet. 17-game predictions with confidence ratings.',
  },
  alternates: { canonical: 'https://www.betcheza.co.ke/jackpots' },
  robots: { index: true, follow: true },
};

export default function JackpotsPage() {
  const baseUrl = 'https://www.betcheza.co.ke';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Kenya Jackpot Predictions Today',
    description: 'Free AI-powered jackpot predictions for all Kenyan bookmakers — SportPesa Mega Jackpot, Betika Grand Jackpot, OdiBets Jackpot Bonanza, Mozzartbet Mega Jackpot.',
    url: `${baseUrl}/jackpots`,
    publisher: { '@type': 'Organization', name: 'Betcheza', url: baseUrl },
    breadcrumb: {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
        { '@type': 'ListItem', position: 2, name: 'Jackpots', item: `${baseUrl}/jackpots` },
      ],
    },
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'How many games are in the SportPesa Mega Jackpot?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'The SportPesa Mega Jackpot has 17 games. You must correctly predict the outcome of all 17 matches to win the jackpot prize of KES 100M+. Betcheza provides free AI predictions for all 17 games with confidence ratings. Visit betcheza.co.ke/jackpots/sportpesa/mega-jackpot for today\'s free picks.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the SportPesa Mega Jackpot prediction today?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Betcheza publishes free AI predictions for the SportPesa Mega Jackpot every weekend. The Mega Jackpot has 17 games with a prize pool of KES 100M+. Visit betcheza.co.ke/jackpots/sportpesa/mega-jackpot for today\'s 17-game tips with confidence ratings and banker picks.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the SportPesa Midweek Jackpot prediction today?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Betcheza publishes free AI predictions for the SportPesa Midweek Jackpot every week. The Midweek Jackpot has 13 games. Visit betcheza.co.ke/jackpots/sportpesa/midweek-jackpot for today\'s tips.',
        },
      },
      {
        '@type': 'Question',
        name: 'Which bookmakers offer jackpots in Kenya?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'The main jackpot bookmakers in Kenya are SportPesa (Mega Jackpot and Midweek Jackpot), Betika (Grand Jackpot, Midweek Jackpot, Daily Jackpot), OdiBets (Jackpot Bonanza), Betin Kenya (Grand Jackpot, Midweek Jackpot), and Mozzartbet (Mega Jackpot). Betcheza covers all of them with free AI predictions.',
        },
      },
      {
        '@type': 'Question',
        name: 'Are Betcheza jackpot predictions free?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. All jackpot predictions on Betcheza are 100% free. No subscription or payment is needed. You get full access to all game picks, confidence ratings, banker tips, and AI reasoning.',
        },
      },
      {
        '@type': 'Question',
        name: 'How accurate are the jackpot predictions?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Betcheza\'s AI analyzes team form, head-to-head records, home/away statistics, goals data, and live odds to generate predictions with confidence percentages. High-confidence picks (80%+) make the best banker selections.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the Betika Grand Jackpot prediction today?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Betcheza provides free AI predictions for the Betika Grand Jackpot every round. Visit betcheza.co.ke/jackpots/betika/grand-jackpot for today\'s 17-game tips with confidence ratings.',
        },
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <div id="jp" className="-mt-3 sm:-mt-4">
        <div className="mx-auto max-w-[1440px] space-y-2.5 px-2 py-3 sm:space-y-3 sm:px-4 sm:py-5">

          {/* ── Hero ── */}
          <section className="jp-hero">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/jackpots/hero.jpg" alt="" aria-hidden="true" className="jp-hero-img" />
            <div className="jp-hero-shade" />
            <div className="relative z-10 flex min-h-[150px] flex-col justify-between gap-3 px-4 py-4 sm:min-h-[180px] sm:flex-row sm:items-center sm:px-8 sm:py-6">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] jp-gold sm:text-xs">Betcheza Jackpots</div>
                <h1 className="mt-1 text-[26px] font-black leading-none text-white sm:text-4xl xl:text-5xl">
                  Jackpot <span className="jp-gold">Predictions</span>
                </h1>
                <p className="mt-1 text-xs font-semibold text-[#d7e6ff] sm:text-base">
                  Compare jackpots. Study every fixture. Make your picks.
                </p>
                <p className="mt-1 hidden max-w-xl text-xs text-[#a9bce0] sm:block">
                  Free AI picks, banker selections and confidence ratings for every Kenyan jackpot.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="rounded-lg bg-[#ffc21e] px-3 py-2 text-[#0b1730] shadow-lg">
                  <div className="text-sm font-black leading-none sm:text-lg">Dream Big...</div>
                  <div className="text-sm font-black leading-none sm:text-lg">Win Big!</div>
                </div>
              </div>
            </div>
          </section>

          {/* ── Live board ── */}
          <JackpotsBoard />

          {/* ── All jackpot pages ── */}
          <section className="jp-card p-2.5 sm:p-3">
            <h2 className="jp-sub mb-2">All Jackpot Pages</h2>
            <div className="flex flex-wrap gap-1.5">
              {SUPPORTED_BOOKMAKERS.map((bk) =>
                bk.jackpotTypes.map((type) => {
                  const typeSlug = type.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
                  return (
                    <Link
                      key={`${bk.slug}-${typeSlug}`}
                      href={`/jackpots/${bk.slug}/${typeSlug}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-[#dbe7ff] transition-colors hover:bg-white/10"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: bk.color }} />
                      {bk.name} {type}
                    </Link>
                  );
                })
              )}
            </div>
          </section>

          {/* ── SEO copy ── */}
          <section className="jp-card space-y-2 p-3 sm:p-4">
            <h2 className="text-sm font-bold text-white">Free Jackpot Predictions for All Kenyan Bookmakers</h2>
            <p className="text-[11px] leading-relaxed text-[#a9bce0] sm:text-xs">
              Betcheza publishes <strong className="text-white">free AI jackpot predictions</strong> for every major Kenyan bookmaker jackpot, including the
              <strong className="text-white"> SportPesa Mega Jackpot (17 games)</strong>, SportPesa Midweek Jackpot,
              <strong className="text-white"> Betika Grand Jackpot</strong>, Betika Midweek Jackpot, OdiBets Jackpot Bonanza,
              Mozzartbet Mega Jackpot, and Betin Grand Jackpot. Our AI analyses form, head-to-head records and odds to generate
              <strong className="text-white"> banker picks</strong> and confidence ratings for each game — all free.
            </p>
            <p className="text-[11px] leading-relaxed text-[#a9bce0] sm:text-xs">
              The <strong className="text-white">SportPesa Mega Jackpot prediction today</strong> is our most popular page, covering all 17 games with
              AI confidence ratings. We also provide <strong className="text-white">SportPesa Midweek Jackpot tips</strong> and
              <strong className="text-white"> Betika Grand Jackpot analysis</strong> for every round. Use our
              <strong className="text-white"> jackpot banker tips</strong> to find the most predictable games and double-chance options for trickier fixtures.
            </p>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <Link href="/jackpots/results" className="jp-btn-ghost px-3 py-1.5 text-[11px]">
              ✅ Past Results &amp; Winning Combinations
            </Link>
            <p className="text-[10px] text-[#93a7ca]">
              AI picks are for information only. Play responsibly. Helpline <strong className="text-[#dbe7ff]">0800 723 253</strong>.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
