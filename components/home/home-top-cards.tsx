'use client';

import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  ChevronRight,
  Clock,
  ShieldCheck,
  Star,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { TeamLogo } from '@/components/ui/team-logo';
import { matchToSlug } from '@/lib/utils/match-url';
import { tipsterHref } from '@/lib/utils/slug';
import type { Match } from '@/lib/hooks/use-matches';

export interface HomeTipster {
  id: number;
  username: string;
  displayName?: string;
  winRate: number;
  roi: number;
  totalTips: number;
  streak: number;
  avatar?: string | null;
}

function CardShell({
  icon,
  title,
  href,
  action,
  children,
  className,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  href: string;
  action: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`flex h-full flex-col rounded-xl border border-white/10 bg-[#0d2149] p-4 shadow-lg shadow-black/20 ${className ?? ''}`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-amber-300">{icon}</span>
          <h2 className="truncate text-[15px] font-extrabold tracking-tight text-white">
            {title}
          </h2>
        </div>
        <Link
          href={href}
          className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-blue-300 hover:text-white"
        >
          {action}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <div className="flex-1">{children}</div>
    </section>
  );
}

function kickoffLabel(value: string | Date) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value));
}

function kickoffDayLabel(value: string | Date) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(value));
}

export function HomeTopMatchesCard({
  matches,
  isLoading,
  isTest,
  mode = 'today',
}: {
  matches: Match[];
  isLoading?: boolean;
  isTest?: boolean;
  /** 'watchlist' shows the next big fixtures after a quiet day. */
  mode?: 'today' | 'watchlist';
}) {
  const rows = matches.slice(0, 3);
  const isWatchlist = mode === 'watchlist';
  return (
    <CardShell
      icon={<Trophy className="h-5 w-5" />}
      title={
        <span className="flex items-center gap-1.5">
          Today&apos;s Top Matches
          {isTest && (
            <span className="rounded bg-amber-400 px-1 py-0.5 text-[9px] font-bold uppercase text-[#08183b]">
              Test
            </span>
          )}
        </span>
      }
      href="/matches"
      action="View All Matches"
    >
      {isWatchlist && rows.length > 0 && (
        <p className="mb-2 -mt-1 rounded-md bg-amber-400/10 px-2 py-1 text-[10px] font-semibold leading-snug text-amber-200">
          Quiet day on the pitch — here are the next big fixtures.
        </p>
      )}
      {rows.length === 0 ? (
        <div className="flex h-[190px] flex-col items-center justify-center rounded-lg bg-white/5 px-4 text-center">
          <Clock className="h-6 w-6 text-blue-200/70" />
          <p className="mt-2 text-xs font-semibold text-white">
            {isLoading ? 'Loading matches…' : 'No matches scheduled right now'}
          </p>
          <Link href="/matches" className="mt-1 text-[11px] font-semibold text-blue-300 hover:text-white">
            Browse all matches
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-white/10">
          {rows.map((match) => {
            const isTestMatch = String(match.id).startsWith('test');
            const href = isTestMatch
              ? '/matches'
              : `/matches/${matchToSlug(match.id, match.homeTeam.name, match.awayTeam.name)}`;
            const odds = match.odds;
            const pick = odds
              ? [
                  { label: '1', value: odds.home },
                  ...(odds.draw !== undefined ? [{ label: 'X', value: odds.draw }] : []),
                  { label: '2', value: odds.away },
                ].reduce((best, cur) => (cur.value < best.value ? cur : best))
              : null;
            const pickName =
              pick?.label === '1'
                ? match.homeTeam.name
                : pick?.label === '2'
                  ? match.awayTeam.name
                  : 'Draw';
            return (
              <li key={match.id} className="flex items-center gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="w-10 shrink-0 text-center">
                  <p className="text-[11px] font-bold tabular-nums text-white">
                    {kickoffLabel(match.kickoffTime)}
                  </p>
                  <p className="text-[9px] leading-tight text-blue-200/60">
                    {isWatchlist ? kickoffDayLabel(match.kickoffTime) : 'Today'}
                  </p>
                </div>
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
                  <p className="truncate text-[11px] font-semibold leading-tight text-white">
                    {match.homeTeam.name}
                  </p>
                  <p className="truncate text-[11px] leading-tight text-blue-200/70">
                    vs {match.awayTeam.name}
                  </p>
                  <p className="mt-0.5 truncate text-[9px] text-blue-300/60">
                    {pick ? `1X2: ${pickName}` : 'Odds'}
                  </p>
                </Link>
                <div className="shrink-0 rounded-md bg-[#cfddfb] px-2 py-1 text-center">
                  <p className="text-[11px] font-extrabold tabular-nums text-[#0b1e46]">
                    {pick ? pick.value.toFixed(2) : '—'}
                  </p>
                </div>
                <Link
                  href={href}
                  className="hidden shrink-0 items-center gap-1 rounded-md bg-[#22c55e] px-2.5 py-1.5 text-[10px] font-bold text-white transition hover:bg-[#16a34a] sm:flex"
                >
                  View Tip
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </CardShell>
  );
}

export function HomeTopTipstersCard({ tipsters }: { tipsters: HomeTipster[] }) {
  const rows = tipsters.slice(0, 5);
  return (
    <CardShell
      icon={<Star className="h-5 w-5" />}
      title="Top Tipsters"
      href="/leaderboard"
      action="View Rankings"
    >
      {rows.length === 0 ? (
        <div className="flex h-[190px] flex-col items-center justify-center rounded-lg bg-white/5 px-4 text-center">
          <Users className="h-6 w-6 text-blue-200/70" />
          <p className="mt-2 text-xs font-semibold text-white">No ranked tipsters yet</p>
          <Link href="/become-tipster" className="mt-1 text-[11px] font-semibold text-blue-300 hover:text-white">
            Become a tipster
          </Link>
        </div>
      ) : (
        <ul className="space-y-1">
          {rows.map((tipster, index) => (
            <li key={tipster.id}>
              <Link
                href={tipsterHref(tipster.username || tipster.displayName || '', tipster.username || tipster.id)}
                className="group flex items-center gap-2.5 rounded-lg px-1 py-1.5 transition hover:bg-white/5"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[10px] font-extrabold text-[#08183b]">
                  {index + 1}
                </span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1d4ed8] text-[11px] font-bold text-white">
                  {tipster.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={tipster.avatar} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    (tipster.displayName || tipster.username || '?').charAt(0).toUpperCase()
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white group-hover:text-amber-200">
                  {tipster.displayName || tipster.username}
                </span>
                <span className="shrink-0 rounded-full bg-[#22c55e] px-2 py-1 text-[10px] font-extrabold text-white">
                  +{Math.round(tipster.winRate ?? 0)}%
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </CardShell>
  );
}

export function CompetitionsCard() {
  return (
    <section className="relative flex h-full min-h-[220px] flex-col items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[linear-gradient(160deg,#0b2450_0%,#12336f_55%,#0a1f45_100%)] p-4 text-center shadow-lg shadow-black/20">
      <div aria-hidden="true" className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-400/20 blur-2xl" />
      <div aria-hidden="true" className="absolute -left-8 bottom-0 h-32 w-32 rounded-full bg-blue-500/20 blur-2xl" />
      <Trophy className="relative h-14 w-14 text-amber-400 drop-shadow-[0_0_12px_rgba(251,191,36,0.5)]" />
      <h2 className="relative mt-2 text-lg font-black leading-tight text-white">
        Join Our
        <br />
        Competitions
      </h2>
      <p className="relative mt-1 text-[11px] font-medium text-amber-200">
        Win Big Cash Prizes
        <br />
        with Betcheza!
      </p>
      <Link
        href="/competitions"
        className="relative mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-1.5 text-[11px] font-extrabold text-[#08183b] transition hover:bg-amber-300"
      >
        Play Now
        <ArrowRight className="h-3 w-3" />
      </Link>
    </section>
  );
}

const TRUST_ITEMS = [
  { icon: BarChart3, title: 'Expert Analysis', note: '& Stats' },
  { icon: ShieldCheck, title: 'High-Value Tips', note: 'Daily' },
  { icon: Users, title: 'Trusted by', note: 'Millions' },
  { icon: Zap, title: 'Winning Strategies', note: 'That Work' },
];

export function TrustBar() {
  return (
    <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-4">
      {TRUST_ITEMS.map((item) => (
        <div key={item.title} className="flex items-center gap-2.5 bg-[#0d2149] px-3 py-3">
          <item.icon className="h-6 w-6 shrink-0 text-blue-300" />
          <div className="min-w-0">
            <p className="truncate text-[11px] font-bold leading-tight text-white">{item.title}</p>
            <p className="truncate text-[10px] leading-tight text-blue-200/60">{item.note}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SectionLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-0.5 text-[11px] font-semibold text-blue-300 hover:text-white">
      {label}
      <ChevronRight className="h-3.5 w-3.5" />
    </Link>
  );
}
