'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Radio,
  Sparkles,
  Trophy,
  Zap,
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

const DOTS = 4;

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
    setIndex(((next % DOTS) + DOTS) % DOTS);
  }, []);

  useEffect(() => {
    if (paused) return;
    timer.current = window.setTimeout(() => go(index + 1), SLIDE_MS);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [index, paused, go]);

  const controls = (
    <div className="mt-3 flex items-center gap-2.5 sm:mt-4">
      <div className="flex items-center gap-1.5">
        {Array.from({ length: DOTS }).map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Show slide ${i + 1}`}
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
  );

  return (
    <section
      aria-label="Betcheza highlights"
      className="relative isolate h-[320px] w-full overflow-hidden bg-[#06122c] sm:h-[300px] lg:h-[285px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* ---------------- Slide 1: the 7-day plan ---------------- */}
      {index === 0 && (
        <>
          <Image
            src="/images/hero-phone.jpg"
            alt="Betcheza fan holding a phone in a blue stadium"
            fill
            priority
            sizes="100vw"
            className="object-cover object-[right_center]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(90deg,#071a3f_0%,rgba(7,26,63,0.93)_34%,rgba(10,37,86,0.35)_60%,rgba(13,48,116,0)_80%)]"
          />
          <div className="relative mx-auto flex h-full max-w-7xl items-center px-4 sm:px-6">
            <div className="hero-slide w-full">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-100">
                <Sparkles className="h-3 w-3 text-amber-300" />
                The 7-day plan
              </span>
              <h1 className="mt-2 max-w-xl text-[1.55rem] font-black leading-[1.02] tracking-[-0.03em] text-white sm:text-[2rem] lg:text-[2.15rem]">
                Turn 1,000 KSh
                <br />
                into{' '}
                <Link
                  href="/strategy"
                  className="text-amber-300 underline decoration-amber-400/60 decoration-2 underline-offset-4 transition hover:text-amber-200"
                >
                  165,000 KSh
                </Link>{' '}
                in 7 Days!
              </h1>
              <p className="mt-2 line-clamp-2 max-w-md text-[12px] font-medium leading-snug text-blue-100 sm:text-[13px]">
                Get expert betting tips, analysis and winning strategies from{' '}
                <span className="font-bold text-amber-300">Betcheza!</span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link
                  href="/tips"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-4 text-[13px] font-extrabold text-[#08183b] shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
                >
                  View Today&apos;s Tips
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="/strategy"
                  className="inline-flex h-9 items-center rounded-lg border border-white/25 bg-white/10 px-3.5 text-[13px] font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                >
                  See the 7-Day Plan
                </Link>
              </div>
              {controls}
            </div>

            <Link
              href="/strategy"
              aria-label="See the 7-day strategy"
              className="absolute right-6 top-6 hidden rotate-[-4deg] rounded-2xl border border-white/25 bg-white/10 px-5 py-3 text-right shadow-2xl backdrop-blur-md transition hover:bg-white/15 lg:block"
            >
              <p className="text-2xl font-black italic leading-none text-white">
                Bet Smart
                <span className="mt-1 block text-amber-300">Win Big!</span>
              </p>
              <span className="mt-2 ml-auto block h-1 w-16 rounded-full bg-amber-400" />
            </Link>
          </div>
        </>
      )}

      {/* ---------------- Slide 2: live action ---------------- */}
      {index === 1 && (
        <>
          <Image
            src="/images/hero-fan.jpg"
            alt="Betcheza fan watching a live match"
            fill
            sizes="100vw"
            className="object-cover object-[72%_center]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(100deg,#071a3f_0%,rgba(7,26,63,0.95)_38%,rgba(120,20,30,0.35)_70%,rgba(13,48,116,0.1)_100%)]"
          />
          <div className="relative mx-auto flex h-full max-w-7xl items-center px-4 sm:px-6">
            <div className="hero-slide w-full">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-red-100">
                  <Radio className="h-3 w-3 text-red-300" />
                  Live now
                </span>
                {stats.live > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-500 px-2 py-1 text-[10px] font-bold text-white">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                    {stats.live} live
                  </span>
                )}
              </div>
              <h1 className="mt-2 max-w-xl text-[1.55rem] font-black leading-[1.02] tracking-[-0.03em] text-white sm:text-[2rem] lg:text-[2.15rem]">
                Every match. Every minute.
                <br />
                <span className="text-red-300">Live tips.</span>
              </h1>
              <p className="mt-2 line-clamp-2 max-w-md text-[12px] font-medium leading-snug text-blue-100 sm:text-[13px]">
                Follow live scores and get sharp picks while the game is still open.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link
                  href="/live"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-500 px-4 text-[13px] font-extrabold text-white shadow-lg shadow-red-900/30 transition hover:bg-red-600"
                >
                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                  Go Live
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="/matches"
                  className="inline-flex h-9 items-center rounded-lg border border-white/25 bg-white/10 px-3.5 text-[13px] font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                >
                  Today&apos;s Matches
                </Link>
              </div>
              {controls}
            </div>

            {/* Unique live score chip */}
            <div className="absolute right-6 top-1/2 hidden -translate-y-1/2 rounded-2xl border border-red-400/30 bg-[#0b1e46]/80 px-4 py-3 text-right shadow-2xl backdrop-blur-md lg:block">
              <p className="flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-widest text-red-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />
                Live scores
              </p>
              <p className="mt-1 text-2xl font-black text-white">
                {stats.live} <span className="text-sm font-semibold text-blue-200">games</span>
              </p>
              <p className="text-[11px] text-blue-200/80">{stats.today} matches today</p>
            </div>
          </div>
        </>
      )}

      {/* ---------------- Slide 3: competitions (unique gold layout) ---------------- */}
      {index === 2 && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_18%_120%,rgba(251,191,36,0.35),transparent_45%),radial-gradient(circle_at_85%_-20%,rgba(37,99,235,0.6),transparent_50%),linear-gradient(110deg,#071a3f_0%,#0f2f6e_60%,#1d4ed8_100%)]"
          />
          <div className="relative mx-auto flex h-full max-w-7xl items-center px-4 sm:px-6">
            <div className="hero-slide flex w-full items-center gap-5">
              <div className="hidden shrink-0 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/10 p-4 lg:flex">
                <Trophy className="h-16 w-16 text-amber-300 drop-shadow-[0_0_20px_rgba(251,191,36,0.5)]" />
              </div>
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-amber-200">
                  <Trophy className="h-3 w-3" />
                  Win cash
                </span>
                <h1 className="mt-2 max-w-xl text-[1.55rem] font-black leading-[1.02] tracking-[-0.03em] text-white sm:text-[2rem] lg:text-[2.15rem]">
                  Compete. Climb the board.
                  <br />
                  <span className="text-amber-300">Win real cash.</span>
                </h1>
                <p className="mt-2 line-clamp-2 max-w-md text-[12px] font-medium leading-snug text-blue-100 sm:text-[13px]">
                  Join weekly competitions and tipster challenges — up to KES 50,000 in prizes.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Link
                    href="/competitions"
                    className="group inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-4 text-[13px] font-extrabold text-[#08183b] shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
                  >
                    Join a Competition
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                  <Link
                    href="/leaderboard"
                    className="inline-flex h-9 items-center rounded-lg border border-white/25 bg-white/10 px-3.5 text-[13px] font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                  >
                    View Leaderboard
                  </Link>
                </div>
                {controls}
              </div>
            </div>
            <div className="absolute right-6 top-1/2 hidden -translate-y-1/2 flex-col items-center gap-1 rounded-2xl border border-amber-300/30 bg-[#0b1e46]/60 px-5 py-4 text-center backdrop-blur-md lg:flex">
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-200">
                Prize pool
              </span>
              <span className="text-2xl font-black text-amber-300">KES 50K</span>
              <span className="text-[10px] text-blue-200/80">Weekly winners</span>
            </div>
          </div>
        </>
      )}

      {/* ---------------- Slide 4: AI predictor ---------------- */}
      {index === 3 && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_80%_50%,rgba(34,211,238,0.28),transparent_45%),linear-gradient(100deg,#05122b_0%,#0b2450_55%,#12336f_100%)]"
          />
          <Image
            src="/images/ai-robot.jpg"
            alt="Betcheza AI Predictor robot"
            width={300}
            height={300}
            className="absolute -right-6 bottom-0 hidden h-[92%] w-auto object-contain opacity-90 [mask-image:linear-gradient(90deg,transparent,#000_30%)] lg:block"
          />
          <div className="relative mx-auto flex h-full max-w-7xl items-center px-4 sm:px-6">
            <div className="hero-slide w-full">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-cyan-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-200">
                <Zap className="h-3 w-3" />
                AI Predictor
              </span>
              <h1 className="mt-2 max-w-xl text-[1.55rem] font-black leading-[1.02] tracking-[-0.03em] text-white sm:text-[2rem] lg:text-[2.15rem]">
                Let AI pick your next
                <br />
                <span className="text-cyan-300">winning bet.</span>
              </h1>
              <p className="mt-2 line-clamp-2 max-w-md text-[12px] font-medium leading-snug text-blue-100 sm:text-[13px]">
                Form, head-to-head, injuries and odds — analysed in seconds.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link
                  href="/predictor"
                  className="group inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#22d3ee] px-4 text-[13px] font-extrabold text-[#05122b] shadow-lg shadow-cyan-900/30 transition hover:bg-cyan-300"
                >
                  Try AI Predictor
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="/how-it-works"
                  className="inline-flex h-9 items-center rounded-lg border border-white/25 bg-white/10 px-3.5 text-[13px] font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                >
                  How It Works
                </Link>
              </div>
              {controls}
            </div>

            <div className="absolute right-6 top-1/2 hidden -translate-y-1/2 rounded-2xl border border-cyan-300/25 bg-[#0b1e46]/70 px-4 py-3 backdrop-blur-md lg:block">
              <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-200">
                AI confidence
              </p>
              <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-white/15">
                <div className="h-full w-[87%] rounded-full bg-cyan-300" />
              </div>
              <p className="mt-1 text-right text-[11px] font-bold text-cyan-200">87%</p>
            </div>
          </div>
        </>
      )}

      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-12 bg-[linear-gradient(0deg,#081a3d_0%,rgba(8,26,61,0)_100%)]"
      />

      {!isAuthenticated && (
        <button
          type="button"
          onClick={onRegister}
          className="absolute bottom-3 right-4 hidden text-[11px] font-semibold text-blue-200/80 hover:text-white sm:block"
        >
          New here? Join free →
        </button>
      )}
      {isAuthenticated && welcomeName && (
        <span className="absolute bottom-3 right-4 hidden text-[11px] font-semibold text-blue-200/80 sm:block">
          Hi, {welcomeName}
        </span>
      )}
    </section>
  );
}
