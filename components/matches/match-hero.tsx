'use client';

import { MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MatchHeroProps {
  homeName: string;
  awayName: string;
  homeLogo?: string;
  awayLogo?: string;
  homeForm?: string;
  awayForm?: string;
  leagueName: string;
  kickoffDate: string;
  kickoffTime: string;
  venue?: string;
  homePosition?: string;
  homePoints?: number;
  awayPosition?: string;
  awayPoints?: number;
  isLive?: boolean;
  isFinished?: boolean;
  homeScore?: number | null;
  awayScore?: number | null;
  liveLabel?: string;
}

function FormDots({ form }: { form?: string }) {
  const results = (form || '').replace(/[^WwDdLl]/g, '').slice(-5).toUpperCase().split('');
  if (!results.length) return null;
  return (
    <div className="mt-1 flex items-center justify-center gap-1">
      {results.map((r, i) => (
        <span
          key={i}
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black text-white shadow-sm',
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

function Crest({ name, src }: { name: string; src?: string }) {
  if (!src) {
    return (
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-lg font-black text-white ring-2 ring-white/30 sm:h-20 sm:w-20 sm:text-2xl">
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      className="h-12 w-12 object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)] sm:h-20 sm:w-20 lg:h-24 lg:w-24"
    />
  );
}

function TeamBlock({
  name,
  logo,
  form,
  position,
  points,
}: {
  name: string;
  logo?: string;
  form?: string;
  position?: string;
  points?: number;
}) {
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <Crest name={name} src={logo} />
      <span className="mt-1.5 line-clamp-2 break-words text-[12px] font-black leading-[1.15] text-white drop-shadow sm:mt-2 sm:text-lg lg:text-2xl">
        {name.replace(/\s+(FC|AFC)$/i, '').trim()}
      </span>
      <FormDots form={form} />
      {(position || points !== undefined) && (
        <span className="mt-1 flex flex-wrap items-center justify-center gap-x-1 px-0.5 text-center text-[9px] font-semibold leading-tight text-blue-100/85 sm:text-[11px]">
          {position ? <span>Pos: {position}</span> : null}
          {points !== undefined ? <span>Pts: {points}</span> : null}
        </span>
      )}
    </div>
  );
}

/**
 * Stadium-look header for a single match: crests, form, league pill,
 * kick-off card and the score (when live or finished).
 */
export function MatchHero({
  homeName,
  awayName,
  homeLogo,
  awayLogo,
  homeForm,
  awayForm,
  leagueName,
  kickoffDate,
  kickoffTime,
  venue,
  homePosition,
  homePoints,
  awayPosition,
  awayPoints,
  isLive,
  isFinished,
  homeScore,
  awayScore,
  liveLabel,
}: MatchHeroProps) {
  const showScore = isLive || isFinished;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-[#1d4278] shadow-xl">
      {/* Sky + floodlight glow */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#0b2350_0%,#1c4ea8_46%,#0a2657_100%)]" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(65% 55% at 50% -10%, rgba(191,219,254,0.75) 0%, rgba(191,219,254,0) 72%), radial-gradient(30% 35% at 6% 12%, rgba(250,204,21,0.30) 0%, rgba(250,204,21,0) 70%), radial-gradient(30% 35% at 94% 12%, rgba(250,204,21,0.30) 0%, rgba(250,204,21,0) 70%)',
        }}
      />
      {/* Pitch strip at the bottom */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-[linear-gradient(180deg,rgba(16,185,129,0)_0%,rgba(16,185,129,0.30)_70%,rgba(16,185,129,0.55)_100%)] sm:h-14" />

      <div className="relative px-2.5 pb-4 pt-3 sm:px-6 sm:pb-6 sm:pt-4">
        {/* League pill */}
        <div className="mb-3 flex justify-center sm:mb-4">
          <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-white/25 bg-[#0b2450]/80 px-3 py-1 text-[10px] font-bold text-white shadow-sm backdrop-blur sm:py-1.5 sm:text-xs">
            <span className="text-amber-300">🏆</span>
            {leagueName}
          </span>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-0.5 sm:gap-3">
          <TeamBlock name={homeName} logo={homeLogo} form={homeForm} position={homePosition} points={homePoints} />

          <div className="flex flex-col items-center">
            <div className="rounded-xl bg-white/95 px-2 py-1.5 text-center shadow-lg ring-1 ring-white/50 sm:px-4 sm:py-2.5">
              <p className="text-[10px] font-bold text-[#0b1e46] sm:text-[11px]">{kickoffDate}</p>
              <p className="font-mono text-xl font-black leading-tight text-[#0b1e46] sm:text-2xl">{kickoffTime}</p>
              {venue && (
                <p className="mt-0.5 flex max-w-[92px] items-center justify-center gap-1 text-[8px] leading-tight text-slate-500 sm:max-w-[150px] sm:text-[10px]">
                  <MapPin className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{venue}</span>
                </p>
              )}
            </div>

            {showScore ? (
              <div className="mt-2 text-center">
                <p className="font-mono text-2xl font-black leading-none text-white drop-shadow sm:text-3xl">
                  {homeScore ?? 0} <span className="text-white/50">–</span> {awayScore ?? 0}
                </p>
                <p className="mt-1 text-[9px] font-bold uppercase tracking-wide text-amber-300 sm:text-[10px]">
                  {isFinished ? 'Full Time' : liveLabel || 'Live'}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-2xl font-black tracking-tight text-white drop-shadow sm:text-3xl">VS</p>
            )}
          </div>

          <TeamBlock name={awayName} logo={awayLogo} form={awayForm} position={awayPosition} points={awayPoints} />
        </div>
      </div>
    </section>
  );
}
