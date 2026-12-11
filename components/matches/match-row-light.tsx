'use client';

import Link from 'next/link';
import { TeamLogo } from '@/components/ui/team-logo';
import { matchToSlug } from '@/lib/utils/match-url';
import { formatTime, isToday } from '@/lib/utils/timezone';
import { liveStatusLabel } from '@/lib/utils/live-status';

interface MatchRowLightProps {
  match: {
    id: string;
    homeTeam: { id?: number | string; name: string; logo?: string; form?: string };
    awayTeam: { id?: number | string; name: string; logo?: string; form?: string };
    league: { name: string; countryCode?: string; slug?: string };
    sport: { slug: string };
    kickoffTime: string | Date;
    status: string;
    homeScore?: number | null;
    awayScore?: number | null;
    minute?: number;
    odds?: { home: number; draw?: number; away: number };
    markets?: Array<{ key?: string; name: string; outcomes: Array<{ name: string; price: number }> }>;
  };
  timezone: string;
}

/** One fixture row in the light "Today's Matches" card. */
export function MatchRowLight({ match, timezone }: MatchRowLightProps) {
  const slug = matchToSlug(match.id, match.homeTeam.name, match.awayTeam.name);
  const isLive = match.status === 'live' || match.status === 'halftime' || match.status === 'extra_time' || match.status === 'penalties';
  const isFinished = ['finished', 'ft', 'full-time', 'aet', 'pen', 'post', 'final'].includes(match.status);
  const kickoff = new Date(match.kickoffTime);
  const timeLabel = isToday(kickoff, timezone)
    ? formatTime(kickoff, timezone)
    : `${kickoff.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${formatTime(kickoff, timezone)}`;

  return (
    <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-2.5 last:border-0 hover:bg-slate-50">
      <div className="w-[62px] shrink-0 text-center">
        {isLive ? (
          <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
            {liveStatusLabel(match.sport.slug, match.status, match.minute ?? 0)}
          </span>
        ) : isFinished ? (
          <span className="text-[10px] font-bold uppercase text-slate-400">FT</span>
        ) : (
          <span className="text-[12px] font-semibold tabular-nums text-[#0b1e46]">{timeLabel}</span>
        )}
      </div>

      <Link href={`/matches/${slug}`} className="flex min-w-0 flex-1 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-right text-[13px] font-semibold text-[#0b1e46]">
          {match.homeTeam.name.trim()}
        </span>
        <TeamLogo
          teamName={match.homeTeam.name}
          logoUrl={match.homeTeam.logo}
          teamId={Number(match.homeTeam.id) || undefined}
          sportSlug={match.sport.slug}
          size="xs"
        />
        <span className="shrink-0 text-[10px] font-medium text-slate-400">vs</span>
        <TeamLogo
          teamName={match.awayTeam.name}
          logoUrl={match.awayTeam.logo}
          teamId={Number(match.awayTeam.id) || undefined}
          sportSlug={match.sport.slug}
          size="xs"
        />
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#0b1e46]">
          {match.awayTeam.name.trim()}
        </span>
        {(isLive || isFinished) && match.homeScore !== null && match.homeScore !== undefined && (
          <span className="ml-1 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0b1e46]">
            {match.homeScore}-{match.awayScore ?? 0}
          </span>
        )}
      </Link>

      <div className="flex shrink-0 items-center gap-1.5">
        <Link
          href={`/matches/${slug}`}
          className="rounded-md bg-[#1d4ed8] px-2.5 py-1 text-[10px] font-bold text-white transition hover:bg-[#1e40af]"
        >
          Preview
        </Link>
        <Link
          href={`/matches/${slug}#tips`}
          className="rounded-md bg-[#16a34a] px-2.5 py-1 text-[10px] font-bold text-white transition hover:bg-[#15803d]"
        >
          All Tips
        </Link>
      </div>
    </div>
  );
}
