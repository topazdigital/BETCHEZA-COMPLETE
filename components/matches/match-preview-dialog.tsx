'use client';

import Link from 'next/link';
import { ArrowRight, Clock, ListChecks } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { TeamLogo } from '@/components/ui/team-logo';
import { matchToSlug } from '@/lib/utils/match-url';
import { formatTime, isToday } from '@/lib/utils/timezone';
import { cn } from '@/lib/utils';

export interface PreviewMatch {
  id: string;
  homeTeam: { id?: number | string; name: string; logo?: string; form?: string };
  awayTeam: { id?: number | string; name: string; logo?: string; form?: string };
  league: { name: string };
  sport?: { slug: string };
  kickoffTime: string | Date;
  status: string;
  homeScore?: number | null;
  awayScore?: number | null;
  odds?: { home: number; draw?: number; away: number };
}

function FormDots({ form }: { form?: string }) {
  const results = (form || '').replace(/[^WwDdLl]/g, '').slice(-5).toUpperCase().split('');
  if (!results.length) return <span className="text-[9px] font-semibold text-slate-400">No form</span>;
  return (
    <div className="flex shrink-0 gap-1">
      {results.map((r, i) => (
        <span
          key={i}
          className={cn(
            'flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-black text-white',
            r === 'W' && 'bg-emerald-500',
            r === 'D' && 'bg-amber-400 text-[#0b1e46]',
            r === 'L' && 'bg-rose-500',
            !['W', 'D', 'L'].includes(r) && 'bg-slate-400',
          )}
        >
          {r}
        </span>
      ))}
    </div>
  );
}

function TeamSide({ name, logo, id, sportSlug }: { name: string; logo?: string; id?: number | string; sportSlug?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        <TeamLogo teamName={name} logoUrl={logo} teamId={Number(id) || undefined} sportSlug={sportSlug} size="xl" className="!h-9 !w-9 bg-transparent" />
      </div>
      <span className="mt-1.5 text-[12px] font-bold leading-tight text-[#0b1e46]">{name}</span>
    </div>
  );
}

/**
 * Quick look at a fixture from the match list. Shows the real bookmaker
 * 1X2 prices and recent form. "Full match centre" opens every tab,
 * "All tips" opens the Betting Tips tab.
 */
export function MatchPreviewDialog({
  match,
  timezone,
  sportSlug,
  onClose,
}: {
  match: PreviewMatch | null;
  timezone: string;
  sportSlug?: string;
  onClose: () => void;
}) {
  if (!match) return null;

  const slug = matchToSlug(match.id, match.homeTeam.name, match.awayTeam.name);
  const kickoff = new Date(match.kickoffTime);
  const kickoffLabel = `${isToday(kickoff, timezone) ? 'Today' : kickoff.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatTime(kickoff, timezone)}`;
  const isLive = ['live', 'halftime', 'extra_time', 'penalties'].includes(match.status);
  const isFinished = ['finished', 'ft', 'full-time', 'aet', 'pen', 'post', 'final'].includes(match.status);
  const showScore = (isLive || isFinished) && match.homeScore !== null && match.homeScore !== undefined;
  const odds = match.odds;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        className="light-scope max-w-md gap-0 overflow-hidden border-slate-200 p-0 text-slate-900"
        style={{ backgroundColor: '#ffffff', color: '#0b1e46' }}
      >
        <div className="border-b border-slate-100 px-4 py-3 pr-11">
          <DialogTitle className="text-[15px] font-extrabold text-[#0b1e46]">Match preview</DialogTitle>
          <DialogDescription className="mt-0.5 text-[11px] text-slate-500">
            Form, kick-off and bookmaker prices at a glance.
          </DialogDescription>
        </div>

        <div className="space-y-3 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-[#eaf1fe] px-2 py-0.5 text-[10px] font-bold text-[#1d4ed8]">
              <span className="truncate max-w-[220px]">{match.league.name}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-500">
              <Clock className="h-3 w-3" />
              {kickoffLabel}
            </span>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-3">
            <TeamSide name={match.homeTeam.name.trim()} logo={match.homeTeam.logo} id={match.homeTeam.id} sportSlug={sportSlug} />
            <div className="flex flex-col items-center pt-1">
              {showScore ? (
                <>
                  <span className="font-mono text-xl font-black leading-none text-[#0b1e46]">
                    {match.homeScore}–{match.awayScore ?? 0}
                  </span>
                  <span className={cn('mt-1 text-[9px] font-bold uppercase tracking-wide', isLive ? 'text-rose-500' : 'text-slate-400')}>
                    {isLive ? 'Live' : 'Full time'}
                  </span>
                </>
              ) : (
                <span className="mt-2 text-[10px] font-black uppercase tracking-widest text-slate-400">vs</span>
              )}
            </div>
            <TeamSide name={match.awayTeam.name.trim()} logo={match.awayTeam.logo} id={match.awayTeam.id} sportSlug={sportSlug} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-[11px] font-semibold text-slate-600">{match.homeTeam.name.trim()}</span>
              <FormDots form={match.homeTeam.form} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-[11px] font-semibold text-slate-600">{match.awayTeam.name.trim()}</span>
              <FormDots form={match.awayTeam.form} />
            </div>
          </div>

          <div>
            <p className="mb-1 text-[9px] font-bold uppercase tracking-widest text-slate-400">
              Bookmaker 1X2 prices
            </p>
            {odds ? (
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg border border-slate-200 bg-white px-1 py-1.5">
                  <span className="block truncate text-[9px] font-semibold text-slate-500">{match.homeTeam.name.trim()}</span>
                  <b className="font-mono text-[13px] text-[#0b1e46]">{odds.home.toFixed(2)}</b>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-1 py-1.5">
                  <span className="block text-[9px] font-semibold text-slate-500">Draw</span>
                  <b className="font-mono text-[13px] text-[#0b1e46]">{odds.draw?.toFixed(2) ?? '–'}</b>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-1 py-1.5">
                  <span className="block truncate text-[9px] font-semibold text-slate-500">{match.awayTeam.name.trim()}</span>
                  <b className="font-mono text-[13px] text-[#0b1e46]">{odds.away.toFixed(2)}</b>
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500">
                No bookmaker prices for this match yet. All odds appear as soon as a book publishes them.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-100 px-4 py-3 sm:flex-row">
          <Link
            href={`/matches/${slug}`}
            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1d4ed8] text-[12px] font-bold text-white hover:bg-[#1e40af]"
          >
            Full match centre
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href={`/matches/${slug}?tab=tips`}
            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#c7d9f8] bg-white text-[12px] font-bold text-[#1d4ed8] hover:bg-[#eff5ff]"
          >
            <ListChecks className="h-3.5 w-3.5" />
            All tips
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
