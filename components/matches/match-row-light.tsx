'use client';

import Link from 'next/link';
import { Eye, ListChecks } from 'lucide-react';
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
  /** Opens the quick preview dialog. Falls back to the match page link. */
  onPreview?: (match: MatchRowLightProps['match']) => void;
}

/** One fixture row in the light "Today's Matches" card. */
export function MatchRowLight({ match, timezone, onPreview }: MatchRowLightProps) {
  const slug = matchToSlug(match.id, match.homeTeam.name, match.awayTeam.name);
  const isLive = match.status === 'live' || match.status === 'halftime' || match.status === 'extra_time' || match.status === 'penalties';
  const isFinished = ['finished', 'ft', 'full-time', 'aet', 'pen', 'post', 'final'].includes(match.status);
  const kickoff = new Date(match.kickoffTime);
  const timeLabel = isToday(kickoff, timezone)
    ? formatTime(kickoff, timezone)
    : `${kickoff.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${formatTime(kickoff, timezone)}`;
  const showScore = (isLive || isFinished) && match.homeScore !== null && match.homeScore !== undefined;

  const buttonBase =
    'flex h-7 items-center justify-center gap-1 rounded-md px-2 text-[11px] font-bold transition-colors sm:h-6 sm:px-2 sm:text-[10px]';

  return (
    <div className="border-b border-slate-100 px-2.5 py-2 last:border-0 hover:bg-slate-50/80 sm:flex sm:items-center sm:gap-3 sm:px-3 sm:py-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <div className="w-11 shrink-0 text-center sm:w-[64px]">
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

        {/* Teams stack on phones, so both names keep room, and sit on one line from sm up. */}
        <Link href={`/matches/${slug}`} className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
          <span className="flex min-w-0 items-center gap-1.5 sm:flex-1 sm:justify-end">
            <span className="min-w-0 truncate text-left text-[12.5px] font-semibold leading-snug text-[#0b1e46] sm:text-right sm:text-[13px]">
              {match.homeTeam.name.trim()}
            </span>
            <TeamLogo
              teamName={match.homeTeam.name}
              logoUrl={match.homeTeam.logo}
              teamId={Number(match.homeTeam.id) || undefined}
              sportSlug={match.sport.slug}
              size="xs"
            />
          </span>
          <span className="hidden shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-500 sm:inline">
            vs
          </span>
          <span className="flex min-w-0 items-center gap-1.5 sm:flex-1">
            <TeamLogo
              teamName={match.awayTeam.name}
              logoUrl={match.awayTeam.logo}
              teamId={Number(match.awayTeam.id) || undefined}
              sportSlug={match.sport.slug}
              size="xs"
            />
            <span className="min-w-0 truncate text-[12.5px] font-semibold leading-snug text-[#0b1e46] sm:text-[13px]">
              {match.awayTeam.name.trim()}
            </span>
          </span>
        </Link>

        {showScore && (
          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0b1e46]">
            {match.homeScore}-{match.awayScore ?? 0}
          </span>
        )}
      </div>

      <div className="mt-1.5 flex items-stretch gap-1.5 pl-[52px] sm:mt-0 sm:shrink-0 sm:pl-0">
        {onPreview ? (
          <button
            type="button"
            onClick={() => onPreview(match)}
            aria-label={`Preview ${match.homeTeam.name} vs ${match.awayTeam.name}`}
            className={`${buttonBase} flex-1 border border-[#c7d9f8] bg-white text-[#1d4ed8] hover:bg-[#eff5ff] sm:flex-none`}
          >
            <Eye className="h-3 w-3" />
            Preview
          </button>
        ) : (
          <Link
            href={`/matches/${slug}`}
            className={`${buttonBase} flex-1 border border-[#c7d9f8] bg-white text-[#1d4ed8] hover:bg-[#eff5ff] sm:flex-none`}
          >
            <Eye className="h-3 w-3" />
            Preview
          </Link>
        )}
        <Link
          href={`/matches/${slug}?tab=tips`}
          aria-label={`All tips for ${match.homeTeam.name} vs ${match.awayTeam.name}`}
          className={`${buttonBase} flex-1 bg-[#16a34a] text-white hover:bg-[#15803d] sm:flex-none`}
        >
          <ListChecks className="h-3 w-3" />
          All Tips
        </Link>
      </div>
    </div>
  );
}
