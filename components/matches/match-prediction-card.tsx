'use client';

import Link from 'next/link';
import { ArrowRight, Star, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MatchPredictionCardProps {
  label: string;
  price: number;
  confidence: number;
  market?: string;
  href?: string;
}

/**
 * Gold-accented prediction panel that sits beside the match hero,
 * matching the "Match Prediction" card in the design.
 */
export function MatchPredictionCard({ label, price, confidence, market, href = '#tips' }: MatchPredictionCardProps) {
  const filled = Math.max(1, Math.min(5, Math.round(confidence / 20)));

  return (
    <section className="overflow-hidden rounded-2xl border border-[#2b4d86] bg-[linear-gradient(180deg,#12306a_0%,#0a2350_100%)] p-4 text-white shadow-xl">
      <div className="flex items-center gap-2 text-sm font-black">
        <Trophy className="h-4 w-4 text-amber-300" />
        Match Prediction
      </div>

      <p className="mt-3 text-center text-base font-bold leading-snug text-white sm:text-lg">{label}</p>
      <p className="mt-1 text-center font-mono text-4xl font-black leading-none text-amber-300">{price.toFixed(2)}</p>

      <div className="mt-2 flex items-center justify-center gap-0.5" aria-label={`Confidence ${confidence}%`}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className={cn('h-4 w-4', i < filled ? 'fill-amber-300 text-amber-300' : 'fill-transparent text-white/35')}
          />
        ))}
      </div>

      <p className="mt-1 text-center text-[11px] font-semibold text-blue-100/85">Our Confidence: {confidence}%</p>
      {market && <p className="mt-0.5 text-center text-[10px] text-blue-200/60">{market}</p>}

      <Link
        href={href}
        className="mt-3 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-400"
      >
        Back this Tip
        <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}
