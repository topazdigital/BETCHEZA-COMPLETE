'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type { Match } from '@/lib/hooks/use-matches';

interface HomeHeroProps {
  liveMatches: Match[];
  featuredMatches: Match[];
  isLoading: boolean;
  stats: {
    live: number;
    today: number;
    isLoading: boolean;
  };
  isAuthenticated: boolean;
  welcomeName?: string;
  onRegister: () => void;
}

const SLIDE_MS = 6500;

export function HomeHero({
  stats,
  isAuthenticated,
  welcomeName,
  onRegister,
}: HomeHeroProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const timer = useRef<number | null>(null);

  const go = useCallback((next: number) => {
    setIndex(((next % 4) + 4) % 4);
  }, []);

  useEffect(() => {
    if (paused) return;
    timer.current = window.setTimeout(() => go(index + 1), SLIDE_MS);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [index, paused, go]);

  const slides = [
    {
      key: 'strategy',
      label: 'The 7-day plan',
      title: (
        <>
          Turn 1,000 KSh
          <br />
          into{' '}
          <Link
            href="/strategy"
            className="text-amber-300 underline decoration-amber-400/60 decoration-2 underline-offset-4 transition hover:text-amber-200"
          >
            165,000 KSh
          </Link>
          <br />
          in 7 Days!
        </>
      ),
      highlightHref: '/strategy',
      text: (
        <>
          Get Expert Betting Tips, Analysis &amp; Winning Strategies
          <br className="hidden sm:block" /> from{' '}
          <span className="font-bold text-amber-300">Betcheza!</span>
        </>
      ),
      primary: { label: "View Today's Tips", href: '/tips' },
      secondary: { label: 'See the 7-Day Plan', href: '/strategy' },
      image: '/images/hero-phone.jpg',
      imageAlt: 'Betcheza fan holding a phone in a blue stadium',
      overlay:
        'bg-[linear-gradient(90deg,#071a3f_0%,rgba(7,26,63,0.92)_30%,rgba(10,37,86,0.35)_55%,rgba(13,48,116,0)_78%)]',
      lockup: true,
    },
    {
      key: 'live',
      label: 'Live now',
      title: (
        <>
          Every match.
          <br />
          Every minute.
          <br />
          <span className="text-amber-300">Live tips.</span>
        </>
      ),
      text: (
        <>
          Follow live scores and get sharp picks while the game is still open.
          <br className="hidden sm:block" /> Never miss a kickoff again.
        </>
      ),
      primary: { label: 'Go Live', href: '/live' },
      secondary: { label: 'Today\'s Matches', href: '/matches' },
      image: '/images/hero-fan.jpg',
      imageAlt: 'Betcheza fans watching a live match',
      overlay:
        'bg-[linear-gradient(90deg,#071a3f_0%,rgba(7,26,63,0.94)_32%,rgba(12,42,96,0.45)_62%,rgba(13,48,116,0)_85%)]',
      lockup: false,
      stat: `${stats.live} live now`,
    },
    {
      key: 'competitions',
      label: 'Win cash',
      title: (
        <>
          Compete.
          <br />
          Climb the board.
          <br />
          <span className="text-amber-300">Win real cash.</span>
        </>
      ),
      text: (
        <>
          Join weekly competitions and tipster challenges.
          <br className="hidden sm:block" /> Top the leaderboard and take the prize.
        </>
      ),
      primary: { label: 'Join a Competition', href: '/competitions' },
      secondary: { label: 'View Leaderboard', href: '/leaderboard' },
      image: null,
      imageAlt: '',
      overlay: 'bg-[linear-gradient(110deg,#071a3f_0%,#0f2f6e_55%,#1d4ed8_100%)]',
      lockup: false,
      icon: Trophy,
    },
    {
      key: 'ai',
      label: 'AI Predictor',
      title: (
        <>
          Let AI pick
          <br />
          your next
          <br />
          <span className="text-amber-300">winning bet.</span>
        </>
      ),
      text: (
        <>
          Form, head-to-head, injuries and odds — analysed in seconds.
          <br className="hidden sm:block" /> Smart picks, clear reasons.
        </>
      ),
      primary: { label: 'Try AI Predictor', href: '/predictor' },
      secondary: { label: 'How It Works', href: '/how-it-works' },
      image: '/images/ai-robot.jpg',
      imageAlt: 'Betcheza AI Predictor robot',
      overlay:
        'bg-[linear-gradient(90deg,#071a3f_0%,rgba(7,26,63,0.95)_38%,rgba(10,37,86,0.5)_65%,rgba(13,48,116,0.1)_90%)]',
      lockup: false,
    },
  ];

  const active = slides[index];

  return (
    <section
      aria-label="Betcheza highlights"
      className="relative isolate overflow-hidden bg-[#06122c]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Backgrounds */}
      {slides.map((slide, i) =>
        slide.image ? (
          <Image
            key={slide.key}
            src={slide.image}
            alt={slide.imageAlt}
            fill
            priority={i === 0}
            sizes="100vw"
            className={`object-cover object-[right_center] transition-opacity duration-700 ${
              i === index ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : null
      )}
      <div aria-hidden="true" className={`absolute inset-0 ${active.overlay}`} />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-24 bg-[linear-gradient(0deg,#081a3d_0%,rgba(8,26,61,0)_100%)]"
      />
      <div aria-hidden="true" className="absolute inset-0 bg-[#071a3f]/45 sm:hidden" />

      <div className="relative mx-auto grid w-full max-w-7xl gap-6 px-4 py-8 sm:px-6 sm:py-10 lg:min-h-[352px] lg:grid-cols-[1.15fr_.85fr] lg:px-4 lg:py-12">
        <div key={active.key} className="hero-slide">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-100">
              <Sparkles className="h-3 w-3 text-amber-300" />
              {active.label}
            </span>
            {'stat' in active && active.stat && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-500/90 px-2 py-1 text-[10px] font-bold text-white">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                {active.stat}
              </span>
            )}
            {isAuthenticated && welcomeName && (
              <span className="text-xs font-semibold text-blue-200/90">
                Hi, {welcomeName}
              </span>
            )}
          </div>

          <h1
            id="home-hero-title"
            className="max-w-xl text-balance text-[2rem] font-black leading-[0.98] tracking-[-0.03em] text-white sm:text-[2.75rem] lg:text-[3.1rem]"
          >
            {active.title}
          </h1>

          {active.key === 'strategy' && (
            <svg
              aria-hidden="true"
              viewBox="0 0 220 16"
              className="mt-2 h-4 w-52 text-amber-400"
              fill="none"
            >
              <path d="M3 11C45 4 120 2 217 8" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
            </svg>
          )}

          <p className="mt-3 max-w-lg text-[13px] font-medium leading-snug text-blue-50 sm:text-[15px]">
            {active.text}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Link
              href={active.primary.href}
              className="group inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-amber-400 px-5 text-sm font-extrabold text-[#08183b] shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
            >
              {active.primary.label}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              href={active.secondary.href}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              {active.secondary.label}
            </Link>
            {!isAuthenticated && (
              <button
                type="button"
                onClick={onRegister}
                className="inline-flex h-10 items-center gap-1.5 px-1 text-sm font-semibold text-blue-100 hover:text-white"
              >
                <Users className="h-4 w-4" />
                Join free
              </button>
            )}
          </div>

          {/* Controls */}
          <div className="mt-6 flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              {slides.map((s, i) => (
                <button
                  key={s.key}
                  type="button"
                  aria-label={`Show slide ${i + 1}: ${s.label}`}
                  aria-current={i === index}
                  onClick={() => go(i)}
                  className={`h-1.5 rounded-full transition-all ${
                    i === index ? 'w-7 bg-amber-400' : 'w-3 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => go(index - 1)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/25 text-white/80 hover:bg-white/15 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => go(index + 1)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/25 text-white/80 hover:bg-white/15 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Right column */}
        <div className="relative hidden items-center justify-end lg:flex">
          {active.lockup ? (
            <Link
              href="/strategy"
              aria-label="See the 7-day strategy"
              className="group relative rotate-[-4deg] rounded-2xl border border-white/25 bg-white/10 px-6 py-4 text-right shadow-2xl backdrop-blur-md transition hover:bg-white/15"
            >
              <p className="text-3xl font-black italic leading-none tracking-tight text-white drop-shadow">
                Bet Smart
                <span className="mt-1 block text-amber-300">Win Big!</span>
              </p>
              <span className="mt-2 ml-auto block h-1 w-20 rounded-full bg-amber-400" />
              <Sparkles className="absolute -right-2 -top-2 h-5 w-5 text-amber-300" />
            </Link>
          ) : 'icon' in active && active.icon ? (
            <active.icon className="h-28 w-28 text-amber-400 drop-shadow-[0_0_24px_rgba(251,191,36,0.45)]" />
          ) : (
            <div className="rounded-2xl border border-white/15 bg-white/5 px-5 py-4 text-right backdrop-blur-sm">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-200">
                Betcheza
              </p>
              <p className="mt-1 text-xl font-black text-white">Bet Smart</p>
              <p className="text-xl font-black text-amber-300">Win Big!</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
