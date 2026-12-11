'use client';

import Link from 'next/link';
import { CheckCircle2, ChevronRight, Circle, XCircle } from 'lucide-react';
import type { StrategyPick } from '@/app/api/strategy/predictions/route';
import { cn } from '@/lib/utils';

interface StrategyPicksTableProps {
  picks: StrategyPick[];
  combinedOdds: number;
}

function ResultIcon({ result }: { result?: string }) {
  if (result === 'win') return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />;
  if (result === 'loss') return <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />;
  return <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />;
}

/** Picks table in the shape of the strategy design: #, League, Match, Pick, Odds, Why. */
export function StrategyPicksTable({ picks, combinedOdds }: StrategyPicksTableProps) {
  return (
    <div>
      <div className="overflow-x-auto">
      <table className="w-full min-w-[380px] border-collapse text-left sm:min-w-[560px]">
        <thead>
          <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
            <th className="w-7 px-2 py-1.5 font-bold">#</th>
            <th className="hidden px-2 py-1.5 font-bold sm:table-cell">League</th>
            <th className="px-2 py-1.5 font-bold">Match</th>
            <th className="px-2 py-1.5 font-bold">Pick</th>
            <th className="px-2 py-1.5 text-right font-bold">Odds</th>
            <th className="hidden px-2 py-1.5 font-bold md:table-cell">Why this pick?</th>
          </tr>
        </thead>
        <tbody>
          {picks.map((pick, i) => (
            <tr key={pick.id} className="border-b border-slate-100 last:border-0">
              <td className="px-2 py-2 align-middle text-[11px] font-semibold text-slate-400">{i + 1}</td>
              <td className="hidden px-2 py-2 align-middle sm:table-cell">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0b1e46]">
                  <span className="flex h-4 w-4 items-center justify-center rounded bg-slate-100 text-[8px]">⚽</span>
                  <span className="max-w-[110px] truncate">{pick.league}</span>
                </span>
              </td>
              <td className="px-2 py-2 align-middle">
                <div className="flex items-center gap-1.5">
                  <ResultIcon result={pick.result} />
                  <span className="text-[12px] font-semibold text-[#0b1e46]">
                    {pick.homeTeam} <span className="text-slate-400">vs</span> {pick.awayTeam}
                  </span>
                </div>
                {pick.liveScore && (
                  <span className="ml-5 text-[10px] font-bold text-rose-500">{pick.liveScore}</span>
                )}
              </td>
              <td className="px-2 py-2 align-middle">
                <span className="block text-[11px] font-semibold text-[#0b1e46]">{pick.pick}</span>
                <span className="block text-[9px] font-medium uppercase tracking-wide text-slate-400">{pick.market}</span>
              </td>
              <td className="px-2 py-2 text-right align-middle">
                <span className="inline-block rounded bg-[#e8f0fe] px-2 py-1 font-mono text-[11px] font-bold text-[#1d4ed8]">
                  {pick.odds.toFixed(2)}
                </span>
              </td>
              <td className="hidden px-2 py-2 align-middle md:table-cell">
                <span className="line-clamp-2 text-[11px] text-slate-500">{pick.reasoning}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>

    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#eef4ff] px-3 py-2">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0b1e46]">
          <span aria-hidden="true">🧮</span>
          {picks.map((_, i) => `Pick ${i + 1}`).join(' × ')}
          {' = Daily combined odds: '}
          <span className="font-mono text-[13px] font-black text-[#1d4ed8]">{combinedOdds > 0 ? combinedOdds.toFixed(2) : '—'}</span>
        </p>
        <Link
          href="/matches"
          className={cn(
            'inline-flex items-center gap-1 rounded-md bg-[#16a34a] px-3 py-1.5 text-[11px] font-bold text-white',
            'transition hover:bg-[#15803d]',
          )}
        >
          View Full Analysis
          <ChevronRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );
}
