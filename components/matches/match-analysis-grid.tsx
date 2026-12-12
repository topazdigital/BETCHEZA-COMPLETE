'use client';

import Link from 'next/link';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  Clock,
  ListChecks,
  Scale,
  Sparkles,
  Target,
  ThumbsUp,
  Tv,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StatRow {
  label: string;
  home: string;
  away: string;
}

export interface AnalysisGridProps {
  homeName: string;
  awayName: string;
  homeLogo?: string;
  awayLogo?: string;
  homeForm?: string;
  awayForm?: string;
  leagueName: string;
  dateLabel: string;
  timeLabel: string;
  venue?: string;
  tv?: string;
  overview: string;
  keyFacts: string[];
  stats: StatRow[];
  h2h: { homeWins: number; draws: number; awayWins: number; lastLabel?: string };
  tip: { label: string; price: number; confidence: number; analysis: string };
}

function Card({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-[#c7d9f8] bg-white shadow-sm">
      <div className="flex items-center gap-2 bg-[linear-gradient(90deg,#0d2a5c_0%,#1b4f9c_100%)] px-3 py-2.5 text-white">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/15">{icon}</span>
        <h2 className="truncate text-sm font-bold">{title}</h2>
      </div>
      <div className="p-3">{children}</div>
    </section>
  );
}

function Crest({ name, src, size = 'h-10 w-10' }: { name: string; src?: string; size?: string }) {
  if (!src) {
    return (
      <span className={cn('flex items-center justify-center rounded-full bg-[#eaf1fe] text-sm font-black text-[#0b1e46]', size)}>
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} className={cn('object-contain', size)} />;
}

function FormColumn({ name, form, tone }: { name: string; form?: string; tone: 'home' | 'away' }) {
  const results = (form || '').replace(/[^WwDdLl]/g, '').slice(-5).toUpperCase().split('');
  return (
    <div className="min-w-0 flex-1 overflow-hidden rounded-lg border border-[#dbe6fa]">
      <div
        className={cn(
          'px-2 py-1.5 text-center text-[11px] font-bold text-white',
          tone === 'home' ? 'bg-[linear-gradient(90deg,#b91c1c,#ef4444)]' : 'bg-[linear-gradient(90deg,#1d4ed8,#3b82f6)]',
        )}
      >
        <span className="block truncate">{name}</span>
      </div>
      <div className="divide-y divide-[#eef3fd] bg-white">
        {results.length ? (
          results.map((r, i) => (
            <div key={i} className="flex items-center gap-1.5 px-2 py-1.5">
              <span
                className={cn(
                  'flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-white',
                  r === 'W' && 'bg-emerald-500',
                  r === 'D' && 'bg-amber-400 text-[#0b1e46]',
                  r === 'L' && 'bg-rose-500',
                )}
              >
                {r}
              </span>
              <span className="truncate text-[11px] text-slate-600">
                {r === 'W' ? 'Win' : r === 'D' ? 'Draw' : 'Loss'}
              </span>
            </div>
          ))
        ) : (
          <p className="px-2 py-6 text-center text-[11px] text-slate-400">No form data</p>
        )}
      </div>
    </div>
  );
}

/**
 * The "Match Analysis" tab cards: overview, key facts, team statistics,
 * head to head, recent form and our analysis.
 */
export function MatchAnalysisGrid({
  homeName,
  awayName,
  homeLogo,
  awayLogo,
  homeForm,
  awayForm,
  leagueName,
  dateLabel,
  timeLabel,
  venue,
  tv,
  overview,
  keyFacts,
  stats,
  h2h,
  tip,
}: AnalysisGridProps) {
  const info = [
    { icon: <Sparkles className="h-3.5 w-3.5 text-amber-500" />, label: 'Competition:', value: leagueName },
    { icon: <CalendarDays className="h-3.5 w-3.5 text-blue-600" />, label: 'Date:', value: dateLabel },
    { icon: <Clock className="h-3.5 w-3.5 text-blue-600" />, label: 'Time:', value: timeLabel },
    { icon: <CircleDot className="h-3.5 w-3.5 text-blue-600" />, label: 'Venue:', value: venue || 'To be confirmed' },
    { icon: <Tv className="h-3.5 w-3.5 text-blue-600" />, label: 'TV:', value: tv || 'Not listed' },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {/* Column 1 */}
      <div className="space-y-3">
        <Card title="Match Overview" icon={<ListChecks className="h-3.5 w-3.5" />}>
          <p className="text-[12px] leading-relaxed text-slate-600">{overview}</p>
          <ul className="mt-2.5 space-y-1.5">
            {info.map((row) => (
              <li key={row.label} className="flex items-start gap-1.5 text-[11px] leading-snug">
                <span className="mt-px shrink-0">{row.icon}</span>
                <span className="text-slate-600">
                  <strong className="font-bold text-[#0b1e46]">{row.label}</strong> {row.value}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Key Facts" icon={<Target className="h-3.5 w-3.5" />}>
          <ul className="space-y-2">
            {keyFacts.map((fact, i) => (
              <li key={i} className="flex items-start gap-2 text-[12px] leading-snug text-slate-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Column 2 */}
      <div className="space-y-3">
        <Card title="Team Statistics" icon={<BarChart3 className="h-3.5 w-3.5" />}>
          <div className="overflow-hidden rounded-lg border border-[#dbe6fa]">
            <div className="grid grid-cols-[1fr_1.3fr_1fr] items-center text-[11px] font-bold text-white">
              <span className="bg-[linear-gradient(90deg,#b91c1c,#ef4444)] px-2 py-1.5 text-center">{homeName}</span>
              <span className="bg-[#0b1e46] px-1 py-1.5 text-center text-[10px] uppercase tracking-wide text-white/60" />
              <span className="bg-[linear-gradient(90deg,#2563eb,#3b82f6)] px-2 py-1.5 text-center">{awayName}</span>
            </div>
            {stats.length ? (
              stats.map((row, i) => (
                <div
                  key={`${row.label}-${i}`}
                  className={cn('grid grid-cols-[1fr_1.3fr_1fr] items-center text-[12px]', i % 2 === 1 && 'bg-[#f6f9ff]')}
                >
                  <span className="px-2 py-2 text-center font-bold text-[#0b1e46]">{row.home}</span>
                  <span className="px-1 py-2 text-center text-[11px] text-slate-600">{row.label}</span>
                  <span className="px-2 py-2 text-center font-bold text-[#0b1e46]">{row.away}</span>
                </div>
              ))
            ) : (
              <p className="px-3 py-6 text-center text-[11px] text-slate-400">Statistics are not published for this match.</p>
            )}
          </div>
        </Card>

        <Card title="Head to Head" icon={<Scale className="h-3.5 w-3.5" />}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-col items-center gap-1">
              <Crest name={homeName} src={homeLogo} />
              <span className="max-w-[72px] truncate text-[10px] font-semibold text-[#0b1e46]">{homeName}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {[
                { value: h2h.homeWins, label: 'Wins' },
                { value: h2h.draws, label: 'Draws' },
                { value: h2h.awayWins, label: 'Wins' },
              ].map((cell, i) => (
                <div key={i} className="flex flex-col items-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#c7d9f8] bg-white text-sm font-black text-[#0b1e46] shadow-sm">
                    {cell.value}
                  </span>
                  <span className="mt-0.5 text-[9px] text-slate-500">{cell.label}</span>
                </div>
              ))}
            </div>
            <div className="flex min-w-0 flex-col items-center gap-1">
              <Crest name={awayName} src={awayLogo} />
              <span className="max-w-[72px] truncate text-[10px] font-semibold text-[#0b1e46]">{awayName}</span>
            </div>
          </div>
          {h2h.lastLabel && (
            <p className="mt-3 rounded-lg bg-[#eaf1fe] px-3 py-2 text-center text-[11px] font-semibold text-[#1d4ed8]">
              Last Meeting: {h2h.lastLabel}
            </p>
          )}
        </Card>
      </div>

      {/* Column 3 */}
      <div className="space-y-3">
        <Card title="Recent Form" icon={<Users className="h-3.5 w-3.5" />}>
          <div className="flex items-start gap-2">
            <FormColumn name={homeName} form={homeForm} tone="home" />
            <FormColumn name={awayName} form={awayForm} tone="away" />
          </div>
        </Card>

        <Card title="Our Analysis" icon={<Target className="h-3.5 w-3.5" />}>
          <p className="text-[12px] leading-relaxed text-slate-600">{tip.analysis}</p>
          <div className="mt-2.5 rounded-lg border border-[#c7d9f8] bg-[#f6f9ff] px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Our tip</p>
            <div className="mt-0.5 flex items-center gap-2">
              <ThumbsUp className="h-4 w-4 shrink-0 text-[#1d4ed8]" />
              <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-[#0b1e46]">
                {tip.label}
              </span>
              {tip.price > 0 && (
                <span className="shrink-0 rounded-md bg-[#0b1e46] px-2 py-0.5 font-mono text-[12px] font-black text-white">
                  {tip.price.toFixed(2)}
                </span>
              )}
            </div>
            {tip.confidence > 0 && (
              <p className="mt-1 text-[10px] text-slate-500">Model confidence {tip.confidence}%</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function QuickLinksCard() {
  const links = [
    { href: '/tips', label: "Today's Tips", icon: <Sparkles className="h-3.5 w-3.5" /> },
    { href: '/matches', label: 'Match Predictions', icon: <CalendarDays className="h-3.5 w-3.5" /> },
    { href: '/stats', label: 'Statistics', icon: <BarChart3 className="h-3.5 w-3.5" /> },
    { href: '/tipsters', label: 'Top Tipsters', icon: <Users className="h-3.5 w-3.5" /> },
    { href: '/competitions', label: 'Competitions', icon: <Target className="h-3.5 w-3.5" /> },
  ];
  return (
    <section className="overflow-hidden rounded-xl border border-[#c7d9f8] bg-white shadow-sm">
      <div className="flex items-center gap-2 bg-[linear-gradient(90deg,#0d2a5c_0%,#1b4f9c_100%)] px-3 py-2.5 text-white">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white/15">
          <Sparkles className="h-3.5 w-3.5" />
        </span>
        <h2 className="text-sm font-bold">Quick Links</h2>
      </div>
      <ul className="divide-y divide-[#eef3fd]">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="flex items-center gap-2 px-3 py-2.5 text-[12px] font-semibold text-[#0b1e46] transition hover:bg-[#f6f9ff]"
            >
              <span className="text-[#1d4ed8]">{link.icon}</span>
              {link.label}
              <span className="ml-auto text-slate-300">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
