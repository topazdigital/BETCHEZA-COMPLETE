'use client';

import Link from 'next/link';
import { CheckCircle2, Lightbulb, Sparkles, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getBestPick, type BestPickMarket } from '@/lib/predictions/best-pick';

interface BestBetCardProps {
  homeTeam: string;
  awayTeam: string;
  homeForm?: string;
  awayForm?: string;
  sport?: string;
  status?: string;
  odds?: { home: number; draw?: number; away: number } | null;
  markets?: BestPickMarket[] | null;
  tipsHref?: string;
}

function formPoints(form?: string): number {
  const chars = (form || '').replace(/[^WwDdLl]/g, '').slice(-5).toUpperCase().split('');
  if (!chars.length) return 0;
  const wins = chars.filter(c => c === 'W').length;
  return Math.round((wins / chars.length) * 100);
}

/**
 * "Betting Tips" panel for the match page. Reads the shared best-pick engine,
 * so the pick here matches the pick on the cards and the homepage.
 */
export function BestBetCard({
  homeTeam,
  awayTeam,
  homeForm,
  awayForm,
  sport,
  status,
  odds,
  markets,
  tipsHref = '#tips',
}: BestBetCardProps) {
  const pick = getBestPick(odds, homeTeam, awayTeam, markets || undefined, homeForm, awayForm, sport);
  if (!pick) return null;

  const homeWins = formPoints(homeForm);
  const awayWins = formPoints(awayForm);
  const reasons = [
    pick.market === 'Match Winner'
      ? `${pick.label} has the strongest model probability (${pick.confidence}%).`
      : `${pick.market} is the best-value market for this match (${pick.confidence}% probability).`,
    homeForm || awayForm
      ? `Recent form: ${homeTeam} ${homeWins}% wins, ${awayTeam} ${awayWins}% wins in the last 5.`
      : 'Both teams have full form data from their last five matches.',
    pick.price >= 1.25 && pick.price <= 2.8
      ? `The price (${pick.price.toFixed(2)}) sits in the value window.`
      : `The price (${pick.price.toFixed(2)}) reflects the risk of this outcome.`,
  ];

  const settled = ['finished', 'ft', 'full-time', 'aet', 'pen', 'post'].includes((status || '').toLowerCase());

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex items-center gap-2 border-b border-border/60 px-4 py-2.5">
        <Sparkles className="h-4 w-4 text-amber-500" />
        <h2 className="text-sm font-bold text-foreground">AI Best Bet</h2>
        <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
          {pick.market}
        </span>
      </div>

      <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_190px]">
        <div className="min-w-0">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-bold text-foreground">{pick.label}</p>
              <span className="shrink-0 font-mono text-lg font-black text-emerald-600 dark:text-emerald-400">
                {pick.price.toFixed(2)}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {pick.market} · {pick.confidence}% confidence
            </p>
          </div>

          <ul className="mt-2.5 space-y-1.5">
            {reasons.map((reason, i) => (
              <li key={i} className="flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                <span className="min-w-0">{reason}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href={tipsHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-[11px] font-bold text-primary-foreground transition hover:bg-primary/90"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              View More Tips
            </Link>
            {odds && (
              <Link
                href="/bookmakers"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-[11px] font-semibold text-foreground transition hover:bg-muted"
              >
                <TrendingUp className="h-3.5 w-3.5" />
                Compare Bookmakers
              </Link>
            )}
          </div>
        </div>

        {odds && (
          <div className="rounded-xl border border-border bg-muted/30 p-2.5">
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Match Odds</p>
            {[
              { label: 'Home Win', value: odds.home },
              ...(odds.draw !== undefined ? [{ label: 'Draw', value: odds.draw }] : []),
              { label: 'Away Win', value: odds.away },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between border-b border-border/40 py-1 last:border-0"
              >
                <span className="text-[11px] text-muted-foreground">{row.label}</span>
                <span className="font-mono text-xs font-bold text-foreground">{row.value.toFixed(2)}</span>
              </div>
            ))}
            <Link
              href={settled ? tipsHref : '/bookmakers'}
              className={cn(
                'mt-2 block rounded-lg bg-[#22c55e] px-3 py-1.5 text-center text-[11px] font-extrabold text-white transition hover:bg-[#16a34a]',
              )}
            >
              {settled ? 'See Result & Tips' : 'Bet Now'}
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
