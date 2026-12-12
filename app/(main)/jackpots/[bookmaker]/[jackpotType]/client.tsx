'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Copy, Check, ExternalLink, RefreshCw } from 'lucide-react';
import type { Jackpot, Bookmaker } from '@/lib/jackpot-types';
import { SUPPORTED_BOOKMAKERS } from '@/lib/jackpot-types';
import { JackpotGamesTable } from '@/components/jackpots/jackpot-round';
import { JackpotLockedGames, JackpotUnlockModal, useJackpotAccess } from '@/components/jackpots/jackpot-unlock';
import { countdownLabel, formatDeadline, formatKES, parseAmount, shortDate } from '@/components/jackpots/jackpot-theme';

interface Props {
  bookmaker: Bookmaker;
  jackpotTypeSlug: string;
  jackpotTypeTitle: string;
  gameCount: number;
  prize: string;
}

function Countdown({ iso }: { iso?: string | null }) {
  const [label, setLabel] = useState('');
  useEffect(() => {
    const calc = () => setLabel(countdownLabel(iso));
    calc();
    const t = setInterval(calc, 30000);
    return () => clearInterval(t);
  }, [iso]);
  return <span>{label || '—'}</span>;
}

function CopyPicksButton({ jackpot }: { jackpot: Jackpot }) {
  const [copied, setCopied] = useState(false);
  function doCopy() {
    const lines = jackpot.games.map((g, i) => `${i + 1}. ${g.home} vs ${g.away}: ${g.aiPrediction || g.prediction || '?'}`);
    const text = `${jackpot.bookmakerName} ${jackpot.title} Predictions\nPrize: ${jackpot.currency} ${parseAmount(jackpot.jackpotAmount).toLocaleString()}\n\n${lines.join('\n')}\n\nPowered by Betcheza.co.ke`;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }
  return (
    <button onClick={doCopy} className="jp-btn-ghost px-2 py-1 text-[10px]">
      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
      {copied ? 'Copied' : 'Copy Picks'}
    </button>
  );
}

function JackpotCard({ jackpot, color }: { jackpot: Jackpot; color: string }) {
  const { hasAccess, walletBalance, openUnlock, closeUnlock, unlockOpen, setAccess } = useJackpotAccess();
  const hasPredictions = jackpot.games.some((g) => g.aiPrediction || g.prediction);
  const lockedCount = Math.min(5, jackpot.games.length);
  const visible = hasAccess ? jackpot.games : jackpot.games.slice(0, Math.max(0, jackpot.games.length - lockedCount));
  const avg = hasPredictions
    ? Math.round(jackpot.games.reduce((s, g) => s + (g.aiConfidence || 60), 0) / jackpot.games.length)
    : null;

  return (
    <>
      <section className="jp-card overflow-hidden">
        <div className="h-1 w-full" style={{ background: color }} />
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
          <div className="min-w-0">
            <h2 className="jp-title truncate">🏆 {jackpot.title}</h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#93a7ca]">
              <span>{jackpot.games.length} games</span>
              <span>·</span>
              <span>⏱ Ends: {formatDeadline(jackpot.deadline)}</span>
              {avg !== null && (
                <>
                  <span>·</span>
                  <span>Avg confidence {avg}%</span>
                </>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-base font-black jp-gold tabular-nums">{formatKES(parseAmount(jackpot.jackpotAmount))}</span>
            {hasPredictions && hasAccess && <CopyPicksButton jackpot={jackpot} />}
          </div>
        </div>
        <div className="px-2 py-2 sm:px-3">
          {jackpot.aiAnalysis && (
            <p className="mb-2 rounded-lg border border-[#ffc21e]/20 bg-[#ffc21e]/5 px-2.5 py-1.5 text-[11px] leading-relaxed text-[#dbe7ff]">
              🧠 {jackpot.aiAnalysis}
            </p>
          )}
          {!hasPredictions ? (
            <p className="py-6 text-center text-xs text-[#93a7ca]">AI predictions coming soon — check back shortly.</p>
          ) : (
            <>
              <JackpotGamesTable games={visible} initialRows={visible.length} />
              {!hasAccess && <JackpotLockedGames count={lockedCount} onUnlock={openUnlock} />}
            </>
          )}
        </div>
      </section>
      <JackpotUnlockModal
        open={unlockOpen}
        onClose={closeUnlock}
        walletBalance={walletBalance}
        onUnlocked={() => setAccess({ hasAccess: true })}
      />
    </>
  );
}

export default function JackpotTypeClient({ bookmaker, jackpotTypeSlug, jackpotTypeTitle, gameCount, prize }: Props) {
  const [jackpots, setJackpots] = useState<Jackpot[]>([]);
  const [settled, setSettled] = useState<Jackpot[]>([]);
  const [loading, setLoading] = useState(true);
  const base = `${bookmaker.name} ${jackpotTypeTitle}`;

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const [activeRes, settledRes] = await Promise.all([
          fetch(`/api/jackpot?active=true&bookmaker=${bookmaker.slug}`, { cache: 'no-store' }),
          fetch(`/api/jackpot?settled=true&bookmaker=${bookmaker.slug}`, { cache: 'no-store' }),
        ]);
        const activeData = (await activeRes.json()) as { jackpots: Jackpot[] };
        const settledData = (await settledRes.json()) as { jackpots: Jackpot[] };
        if (!alive) return;
        const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
        const all: Jackpot[] = (activeData.jackpots || []).filter((j) => {
          const t = new Date(j.deadline).getTime();
          return Number.isNaN(t) || t === 0 || Date.now() - t <= STALE_AFTER_MS;
        });
        const filtered = all.filter(
          (j) =>
            j.title.toLowerCase().includes(jackpotTypeTitle.toLowerCase()) ||
            j.title.toLowerCase().replace(/\s+/g, '-') === jackpotTypeSlug
        );
        setJackpots(filtered.length > 0 ? filtered : all.slice(0, 1));
        setSettled(
          (settledData.jackpots || []).filter((j) => j.title.toLowerCase().includes(jackpotTypeTitle.toLowerCase()))
        );
      } catch {
        /* keep empty state */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [bookmaker.slug, jackpotTypeSlug, jackpotTypeTitle]);

  const stats = useMemo(() => {
    const next = jackpots
      .map((j) => new Date(j.deadline).getTime())
      .filter((t) => !Number.isNaN(t) && t > Date.now())
      .sort((a, b) => a - b)[0];
    const games = jackpots.reduce((s, j) => s + j.games.length, 0) || gameCount;
    return [
      { icon: '🎯', label: 'Games', value: String(games) },
      { icon: '💰', label: 'Prize Pool', value: jackpots[0] ? formatKES(parseAmount(jackpots[0].jackpotAmount)) : prize },
      { icon: '📅', label: 'Next Deadline', value: next ? shortDate(new Date(next).toISOString()) : 'TBA' },
      { icon: '🆓', label: 'All Picks', value: 'Free' },
    ];
  }, [jackpots, gameCount, prize]);

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* ── Hero ── */}
      <section className="jp-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/jackpots/hero.jpg" alt="" aria-hidden="true" className="jp-hero-img" />
        <div className="jp-hero-shade" />
        <div className="relative z-10 flex min-h-[140px] flex-col justify-between gap-3 px-4 py-4 sm:min-h-[170px] sm:flex-row sm:items-center sm:px-8 sm:py-6">
          <div className="min-w-0">
            <Link href={`/jackpots/${bookmaker.slug}`} className="inline-flex items-center gap-1 text-[10px] font-bold text-[#a9bce0] hover:text-white">
              <ArrowLeft className="h-3 w-3" /> {bookmaker.name} Jackpots
            </Link>
            <h1 className="mt-1 text-[22px] font-black leading-none text-white sm:text-4xl xl:text-5xl">
              {base} <span className="jp-gold">Prediction</span>
            </h1>
            <p className="mt-1 text-xs font-semibold text-[#d7e6ff] sm:text-base">
              Free AI tips for all {gameCount} games — updated daily
            </p>
            <p className="mt-1 hidden max-w-xl text-xs text-[#a9bce0] sm:block">
              Confidence ratings, banker picks and double-chance options for every fixture.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="grid h-12 w-12 place-items-center rounded-xl text-sm font-black text-white shadow-lg" style={{ background: bookmaker.color }}>
              {bookmaker.name.slice(0, 2).toUpperCase()}
            </div>
            <a href={bookmaker.website} target="_blank" rel="noopener noreferrer" className="jp-btn-gold px-3 py-2 text-[11px]">
              Place Picks <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </section>

      {/* ── Stats ── */}
      <section className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="jp-card flex items-center gap-2 px-2.5 py-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 text-base">{s.icon}</span>
            <div className="min-w-0">
              <div className="truncate text-[10px] font-semibold text-[#93a7ca]">{s.label}</div>
              <div className="truncate text-sm font-extrabold text-white tabular-nums">{s.value}</div>
            </div>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-2.5 sm:gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* ── Main ── */}
        <div className="min-w-0 space-y-2.5 sm:space-y-3">
          {loading ? (
            <div className="jp-card flex items-center justify-center gap-2 py-12 text-xs text-[#93a7ca]">
              <RefreshCw className="h-4 w-4 animate-spin" /> Loading {base} predictions…
            </div>
          ) : jackpots.length === 0 ? (
            <div className="jp-card px-4 py-10 text-center">
              <div className="text-3xl">🏆</div>
              <p className="mt-2 text-sm font-bold text-white">No active {base}</p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-[#93a7ca]">
                Predictions appear here as soon as {bookmaker.name} releases the games. Check back soon.
              </p>
              <Link href={`/jackpots/${bookmaker.slug}`} className="jp-btn-gold mt-3 px-4 py-1.5 text-xs">
                All {bookmaker.name} Jackpots
              </Link>
            </div>
          ) : (
            jackpots.map((j) => <JackpotCard key={j.id} jackpot={j} color={bookmaker.color} />)
          )}

          {!loading && settled.length > 0 && (
            <section className="jp-card p-2.5 sm:p-3">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="jp-sub">Previous Rounds</h2>
                <Link href="/jackpots/results" className="text-[10px] font-bold jp-gold hover:underline">Full history →</Link>
              </div>
              <div className="divide-y divide-white/5">
                {settled.slice(0, 5).map((j) => {
                  const winners = j.result?.winnersCount ?? 0;
                  return (
                    <div key={j.id} className="flex items-center gap-2 py-1.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-bold text-white">{j.title}</div>
                        <div className="text-[10px] text-[#93a7ca]">{shortDate(j.result?.settledAt || j.updatedAt)}</div>
                      </div>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${winners > 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/10 text-[#a9bce0]'}`}>
                        {winners > 0 ? `${winners} won` : 'Rollover'}
                      </span>
                      <span className="shrink-0 text-[10px] font-extrabold jp-gold tabular-nums">{formatKES(parseAmount(j.jackpotAmount))}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* ── Sidebar ── */}
        <aside className="space-y-2.5 sm:space-y-3">
          <section className="jp-card p-3">
            <h3 className="jp-title mb-1">📖 How to Play</h3>
            <ol className="space-y-1 text-[11px] text-[#a9bce0]">
              <li><span className="font-bold jp-gold">1.</span> Predict all {gameCount} games: 1, X or 2.</li>
              <li><span className="font-bold jp-gold">2.</span> Anchor your slip with 80%+ bankers.</li>
              <li><span className="font-bold jp-gold">3.</span> Cover tight games with double chance.</li>
              <li><span className="font-bold jp-gold">4.</span> Submit before the first kick-off.</li>
            </ol>
            <Link href="/betting-academy" className="jp-btn-gold mt-2 w-full py-1.5 text-[11px]">Read Guide →</Link>
          </section>

          <section className="jp-card p-3">
            <h3 className="jp-title mb-2">🔗 Other {bookmaker.name} Jackpots</h3>
            <div className="flex flex-wrap gap-1.5">
              {bookmaker.jackpotTypes
                .filter((t) => t !== jackpotTypeTitle)
                .map((t) => {
                  const slug = t.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
                  return (
                    <Link
                      key={t}
                      href={`/jackpots/${bookmaker.slug}/${slug}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-[#dbe7ff] hover:bg-white/10"
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: bookmaker.color }} />
                      {t}
                    </Link>
                  );
                })}
              <Link
                href={`/jackpots/${bookmaker.slug}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-[#dbe7ff] hover:bg-white/10"
              >
                All {bookmaker.name}
              </Link>
            </div>
          </section>

          <section className="jp-card p-3">
            <h3 className="jp-title mb-2">🔗 Other Bookmakers</h3>
            <div className="flex flex-wrap gap-1.5">
              {SUPPORTED_BOOKMAKERS.filter((b) => b.slug !== bookmaker.slug).map((b) => (
                <Link
                  key={b.slug}
                  href={`/jackpots/${b.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-[#dbe7ff] hover:bg-white/10"
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: b.color }} />
                  {b.name}
                </Link>
              ))}
            </div>
          </section>

          <section className="jp-card flex items-center gap-2 p-3">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-extrabold italic text-white">Play Responsibly,</div>
              <div className="text-[10px] text-[#93a7ca]">Bet wisely. It&apos;s just a game.</div>
            </div>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/25 text-[10px] font-black text-white">18+</span>
          </section>
        </aside>
      </div>

      <p className="px-1 text-[10px] text-[#93a7ca]">
        <strong className="text-[#dbe7ff]">Disclaimer:</strong> Predictions are generated by AI for information only and do not guarantee wins.
        Play responsibly. Kenya helpline <strong className="text-[#dbe7ff]">0800 723 253</strong> (free, 24/7).
      </p>
    </div>
  );
}
