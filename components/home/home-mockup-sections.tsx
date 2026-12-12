'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  ChevronRight,
  Facebook,
  Headphones,
  Loader2,
  Mail,
  Megaphone,
  MessageCircle,
  Newspaper,
  Plane,
  Send,
  Trophy,
  Youtube,
} from 'lucide-react';
import { TeamLogo } from '@/components/ui/team-logo';
import { FlagIcon } from '@/components/ui/flag-icon';
import { matchToSlug } from '@/lib/utils/match-url';
import { getBestPick } from '@/lib/predictions/best-pick';
import { CaptchaChallenge, type CaptchaChallengeHandle } from '@/components/auth/captcha-challenge';
import type { Match } from '@/lib/hooks/use-matches';

/* ------------------------------------------------------------------ */
/* Latest Betting Tips (light card)                                    */
/* ------------------------------------------------------------------ */

export function LatestTipsCard({ matches }: { matches: Match[] }) {
  const rows = matches.slice(0, 5);
  return (
    <section className="flex h-full flex-col rounded-xl bg-[#f4f6fb] p-4 text-[#0b1e46] shadow-lg shadow-black/20">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Megaphone className="h-5 w-5 shrink-0 text-[#1d4ed8]" />
          <h2 className="truncate text-[15px] font-extrabold tracking-tight sm:text-[17px]">Latest Betting Tips</h2>
        </div>
        <Link href="/tips" className="flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-[#1d4ed8] hover:underline sm:text-[11px]">
          View All
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-10 text-xs text-slate-500">
          Tips will appear as soon as the next matches are listed.
        </div>
      ) : (
        <ul className="divide-y divide-slate-200">
          {rows.map((match, index) => {
            const isTest = String(match.id).startsWith('test');
            const href = isTest
              ? '/matches'
              : `/matches/${matchToSlug(match.id, match.homeTeam.name, match.awayTeam.name)}`;
            const pick = getBestPick(
              match.odds,
              match.homeTeam.name,
              match.awayTeam.name,
              match.markets,
              match.homeTeam.form,
              match.awayTeam.form,
              match.sport?.slug,
            );
            const odds = pick?.price ?? Math.min(match.odds?.home ?? 0, match.odds?.away ?? 0);
            return (
              <li key={match.id} className="flex items-center gap-2.5 py-2 first:pt-0 last:pb-0">
                <span className="hidden w-3 shrink-0 text-[11px] font-semibold text-slate-400 sm:block">
                  {index + 1}
                </span>
                <div className="flex shrink-0 flex-col gap-0.5">
                  <TeamLogo
                    teamName={match.homeTeam.name}
                    logoUrl={match.homeTeam.logo}
                    teamId={Number(match.homeTeam.id) || undefined}
                    sportSlug={match.sport?.slug}
                    size="xs"
                  />
                  <TeamLogo
                    teamName={match.awayTeam.name}
                    logoUrl={match.awayTeam.logo}
                    teamId={Number(match.awayTeam.id) || undefined}
                    sportSlug={match.sport?.slug}
                    size="xs"
                  />
                </div>
                <Link href={href} className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-bold leading-tight text-[#0b1e46]">
                    {match.homeTeam.name} vs {match.awayTeam.name}
                  </p>
                  <p className="truncate text-[11px] leading-tight text-slate-500">
                    {pick ? (
                      <>
                        <span className="font-bold text-[#1d4ed8]">{pick.market}</span>
                        {' · '}
                        <span className="font-semibold text-[#0b1e46]">{pick.label}</span>
                      </>
                    ) : (
                      'Tip loading…'
                    )}
                  </p>
                </Link>
                {/* Odds and confidence stack so the row never overflows a phone. */}
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="rounded-md bg-[#cfddfb] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-[#1d4ed8] sm:px-2.5 sm:py-1 sm:text-[11px]">
                    {odds > 0 ? odds.toFixed(2) : '—'}
                  </span>
                  <span
                    className="rounded-md bg-[#22c55e] px-1.5 py-0.5 text-[9px] font-extrabold text-white sm:px-2.5 sm:text-[10px]"
                    title="Model confidence"
                  >
                    {pick ? `${pick.confidence}%` : '—'}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* AI Predictor                                                        */
/* ------------------------------------------------------------------ */

export function AiPredictorCard() {
  return (
    <section className="relative flex h-full min-h-[240px] flex-col justify-center overflow-hidden rounded-xl border border-white/10 bg-[linear-gradient(140deg,#0b2450_0%,#123a86_60%,#0a1f45_100%)] p-5 text-white shadow-lg shadow-black/20">
      <div aria-hidden="true" className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-blue-500/25 blur-3xl" />
      <Image
        src="/images/ai-robot.jpg"
        alt="Betcheza AI Predictor robot"
        width={320}
        height={320}
        className="pointer-events-none absolute -bottom-6 -right-4 h-[92%] w-auto rounded-2xl object-contain opacity-95 [mask-image:linear-gradient(90deg,transparent,#000_28%)]"
      />
      <div className="relative max-w-[62%]">
        <h2 className="text-[17px] font-extrabold tracking-tight">Betcheza AI Predictor</h2>
        <p className="mt-2 text-[13px] font-medium leading-snug text-blue-100">
          Get intelligent match predictions powered by advanced analytics!
        </p>
        <Link
          href="/predictor"
          className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-lg bg-[#2563eb] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-blue-900/40 transition hover:bg-[#1d4ed8]"
        >
          Try AI Predictor
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Explore More banner                                                 */
/* ------------------------------------------------------------------ */

const EXPLORE_ITEMS = [
  { href: '/matches', label: 'Live Matches', icon: CalendarDays },
  { href: '/stats', label: 'Statistics', icon: BarChart3 },
  { href: '/aviator', label: 'Aviator', icon: Plane },
  { href: '/news', label: 'News Feed', icon: Newspaper },
];

export function ExploreMoreBanner() {
  return (
    <section className="overflow-hidden rounded-xl bg-[linear-gradient(100deg,#123a86_0%,#1d4ed8_55%,#2563eb_100%)] px-4 py-4 text-white shadow-lg shadow-black/20">
      <div className="flex flex-col items-center gap-4 lg:flex-row lg:justify-between">
        <h2 className="shrink-0 text-center text-lg font-black leading-tight lg:text-left lg:text-xl">
          Explore More
          <br className="hidden lg:block" /> on <span className="text-amber-300">Betcheza!</span>
        </h2>
        <div className="flex flex-1 flex-wrap items-center justify-center gap-x-4 gap-y-2">
          {EXPLORE_ITEMS.map((item, i) => (
            <div key={item.href} className="flex items-center gap-4">
              {i > 0 && <span aria-hidden="true" className="hidden h-10 w-px bg-white/25 lg:block" />}
              <Link href={item.href} className="flex items-center gap-1.5 text-[11px] font-semibold hover:text-amber-200">
                <item.icon className="h-5 w-5" />
                {item.label}
              </Link>
            </div>
          ))}
        </div>
        <Link
          href="/sports"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-2 text-xs font-extrabold text-[#08183b] transition hover:bg-amber-300"
        >
          Visit Now
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Sports statistics                                                   */
/* ------------------------------------------------------------------ */

function StatRing({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[conic-gradient(#3b82f6_0_72%,#1e3a8a_72%_100%)] p-[3px]">
        <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-[#0b1e46]">
          <span className="text-sm font-extrabold leading-none text-white">{value}</span>
        </div>
      </div>
      <span className="text-[10px] font-semibold text-blue-200/80">{label}</span>
    </div>
  );
}

export function SportsStatsCard({ match }: { match?: Match }) {
  const homeName = match?.homeTeam.name ?? 'Arsenal';
  const awayName = match?.awayTeam.name ?? 'Man Utd';
  const winRate = match?.odds?.home
    ? `${Math.min(99, Math.round(100 / match.odds.home))}%`
    : '72%';

  return (
    <section className="flex h-full flex-col rounded-xl border border-white/10 bg-[#0d2149] p-4 text-white shadow-lg shadow-black/20">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-blue-300" />
          <h2 className="text-[15px] font-extrabold">Sports Statistics</h2>
        </div>
        <Link href="/stats" className="flex items-center gap-0.5 text-[11px] font-semibold text-blue-300 hover:text-white">
          View More Stats
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="flex items-center justify-between gap-2 px-2">
        <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <TeamLogo teamName={homeName} size="lg" sportSlug={match?.sport?.slug} logoUrl={match?.homeTeam.logo} />
          <span className="truncate text-[11px] font-semibold">{homeName}</span>
        </div>
        <span className="text-sm font-black text-blue-200">VS</span>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <TeamLogo teamName={awayName} size="lg" sportSlug={match?.sport?.slug} logoUrl={match?.awayTeam.logo} />
          <span className="truncate text-[11px] font-semibold">{awayName}</span>
        </div>
      </div>

      <div className="mt-4 flex items-start justify-around">
        <StatRing value={winRate} label="Win Rate" />
        <StatRing value="18" label="Goals" />
        <StatRing value="6" label="Clean Sheets" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Top competitions (light card)                                       */
/* ------------------------------------------------------------------ */

export interface CompetitionItem {
  id: number;
  name: string;
  country: string;
  countryCode: string;
  slug?: string;
}

export function TopCompetitionsCard({ leagues }: { leagues: CompetitionItem[] }) {
  const rows = leagues.slice(0, 4);
  return (
    <section className="flex h-full flex-col rounded-xl bg-[#f4f6fb] p-4 text-[#0b1e46] shadow-lg shadow-black/20">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
          <Trophy className="h-5 w-5 text-[#1d4ed8]" />
          Top Competitions
        </h2>
        <Link href="/leagues" className="flex items-center gap-0.5 text-[11px] font-semibold text-[#1d4ed8] hover:underline">
          View All
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <ul className="divide-y divide-slate-200">
        {rows.map((league) => (
          <li key={league.id}>
            <Link
              href={league.slug ? `/leagues/${league.slug}` : '/leagues'}
              className="flex items-center gap-3 py-2 first:pt-0 last:pb-0"
            >
              <FlagIcon countryCode={league.countryCode} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-bold">{league.name}</span>
                <span className="block truncate text-[10px] text-slate-500">{league.country}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </Link>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="py-6 text-center text-xs text-slate-500">Competitions load with the match list.</li>
        )}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Stay updated                                                        */
/* ------------------------------------------------------------------ */

export function StayUpdatedCard() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [showCaptcha, setShowCaptcha] = useState(false);
  const captchaRef = useRef<CaptchaChallengeHandle>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email || busy) return;
    const captcha = captchaRef.current?.getResult();
    if (!captcha) {
      setShowCaptcha(true);
      setError('Please complete the security check below.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/email/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          topics: ['daily_tips', 'big_matches'],
          captchaToken: captcha.token,
          captchaId: captcha.id,
          companyFax: '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 || data.alreadySubscribed) {
        setError('This email is already subscribed.');
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Subscription failed');
      setDone(true);
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
      void captchaRef.current?.refresh();
    }
  };

  return (
    <section className="flex h-full flex-col rounded-xl border border-white/10 bg-[#0d2149] p-4 text-white shadow-lg shadow-black/20">
      <h2 className="flex items-center gap-2 text-[15px] font-extrabold">
        <Send className="h-5 w-5 text-blue-300" />
        Stay Updated
      </h2>
      <p className="mt-2 text-[12px] leading-snug text-blue-100/85">
        Get the latest tips, match analysis and winning strategies straight to your inbox.
      </p>

      {done ? (
        <p className="mt-3 rounded-lg bg-[#22c55e]/20 px-3 py-2 text-xs font-semibold text-emerald-200">
          You&apos;re in! Check your inbox.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Mail className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-200/60" />
              <input
                type="email"
                required
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
                className="h-9 w-full rounded-md border border-white/15 bg-white/10 pl-8 pr-2 text-[12px] text-white placeholder:text-blue-100/50 focus:border-blue-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !email}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#2563eb] px-4 text-[12px] font-bold text-white transition hover:bg-[#1d4ed8] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Subscribe'}
            </button>
          </div>
          {showCaptcha && <CaptchaChallenge ref={captchaRef} visible required />}
          {error && <p className="text-[11px] text-red-300">{error}</p>}
        </form>
      )}

      <div className="mt-3 flex items-center gap-2">
        {[
          { label: 'Facebook', icon: Facebook, href: 'https://facebook.com' },
          { label: 'X', icon: MessageCircle, href: 'https://x.com' },
          { label: 'YouTube', icon: Youtube, href: 'https://youtube.com' },
          { label: 'Telegram', icon: Send, href: 'https://t.me' },
          { label: 'WhatsApp', icon: Headphones, href: 'https://wa.me' },
        ].map((s) => (
          <a
            key={s.label}
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={s.label}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2563eb] text-white transition hover:bg-[#1d4ed8]"
          >
            <s.icon className="h-3.5 w-3.5" />
          </a>
        ))}
        <span className="ml-auto flex h-7 w-7 items-center justify-center rounded-full border border-white/40 text-[8px] font-bold text-white/80">
          18+
        </span>
      </div>
    </section>
  );
}
