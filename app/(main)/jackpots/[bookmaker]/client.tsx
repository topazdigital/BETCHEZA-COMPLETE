'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Copy, Check, ExternalLink, RefreshCw } from 'lucide-react';
import type { Jackpot, Bookmaker } from '@/lib/jackpot-types';
import { SUPPORTED_BOOKMAKERS } from '@/lib/jackpot-types';
import { JackpotGamesTable } from '@/components/jackpots/jackpot-round';
import { JackpotLockedGames, JackpotUnlockModal, useJackpotAccess } from '@/components/jackpots/jackpot-unlock';
import {
  countdownLabel,
  formatDeadline,
  formatKES,
  jackpotTypeName,
  parseAmount,
  shortDate,
} from '@/components/jackpots/jackpot-theme';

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
  const [expanded, setExpanded] = useState(true);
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
            <button onClick={() => setExpanded((v) => !v)} className="jp-btn-ghost px-2 py-1 text-[10px]">
              {expanded ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {expanded && (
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
        )}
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

function SettledCard({ jackpot, color }: { jackpot: Jackpot; color: string }) {
  const [expanded, setExpanded] = useState(false);
  const winners = jackpot.result?.winnersCount ?? 0;
  return (
    <section className="jp-card overflow-hidden">
      <div className="h-0.5 w-full" style={{ background: color }} />
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <div className="min-w-0">
          <div className="truncate text-[11px] font-bold text-white">{jackpot.title}</div>
          <div className="text-[10px] text-[#93a7ca]">
            Settled {shortDate(jackpot.result?.settledAt || jackpot.updatedAt)} · {formatKES(parseAmount(jackpot.jackpotAmount))} pool
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${winners > 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/10 text-[#a9bce0]'}`}>
            {winners > 0 ? `${winners} won` : 'Rollover'}
          </span>
          <button onClick={() => setExpanded((v) => !v)} className="jp-btn-ghost px-2 py-1 text-[10px]">
            {expanded ? 'Hide' : 'Results'}
          </button>
        </div>
      </div>
      {expanded && (
        <div className="px-2 pb-2 sm:px-3">
          {jackpot.result?.winningCombination && (
            <div className="mb-2 flex flex-wrap gap-1">
              {jackpot.result.winningCombination.split(/\s+/).map((p, i) => (
                <span
                  key={i}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded border text-[10px] font-bold ${
                    p === '1' ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                      : p === 'X' ? 'border-yellow-500/30 bg-yellow-500/15 text-yellow-300'
                        : p === '2' ? 'border-sky-500/30 bg-sky-500/15 text-sky-300'
                          : 'border-white/15 bg-white/5 text-[#a9bce0]'
                  }`}
                >
                  {p}
                </span>
              ))}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="jp-table min-w-[360px] sm:min-w-0">
              <thead>
                <tr>
                  <th className="w-6">#</th>
                  <th>Match</th>
                  <th className="text-center">Pick</th>
                  <th className="text-center">Score</th>
                  <th className="text-center">FT</th>
                </tr>
              </thead>
              <tbody>
                {jackpot.games.map((g, i) => {
                  const pick = g.aiPrediction || g.prediction;
                  const won = pick && g.result ? (pick.length === 1 ? pick === g.result : pick.includes(g.result)) : null;
                  return (
                    <tr key={g.id || i}>
                      <td className="tabular-nums text-[#7f95bd]">{i + 1}</td>
                      <td className="max-w-[190px]">
                        <span className="font-semibold text-white">{g.home}</span>
                        <span className="text-[#7f95bd]"> vs </span>
                        <span className="font-semibold text-white">{g.away}</span>
                      </td>
                      <td className="text-center">
                        <span className={`text-[10px] font-bold ${won === true ? 'text-emerald-400' : won === false ? 'text-rose-400' : 'text-[#a9bce0]'}`}>
                          {pick || '—'}
                        </span>
                      </td>
                      <td className="text-center tabular-nums text-[#dbe7ff]">
                        {g.homeScore !== undefined && g.awayScore !== undefined ? `${g.homeScore}–${g.awayScore}` : '—'}
                      </td>
                      <td className="text-center">
                        {g.result ? (
                          <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9px] font-bold text-white">{g.result}</span>
                        ) : (
                          <span className="text-[9px] text-[#7f95bd]">ppd</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

export default function BookmakerJackpotClient({ bookmaker }: { bookmaker: Bookmaker }) {
  const [jackpots, setJackpots] = useState<Jackpot[]>([]);
  const [settled, setSettled] = useState<Jackpot[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchData() {
    setLoading(true);
    try {
      const [activeRes, settledRes] = await Promise.all([
        fetch(`/api/jackpot?active=true&bookmaker=${bookmaker.slug}`, { cache: 'no-store' }),
        fetch(`/api/jackpot?settled=true&bookmaker=${bookmaker.slug}`, { cache: 'no-store' }),
      ]);
      const activeData = (await activeRes.json()) as { jackpots: Jackpot[] };
      const settledData = (await settledRes.json()) as { jackpots: Jackpot[] };
      const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
      setJackpots(
        (activeData.jackpots || []).filter((j) => {
          const t = new Date(j.deadline).getTime();
          return Number.isNaN(t) || t === 0 || Date.now() - t <= STALE_AFTER_MS;
        })
      );
      setSettled(settledData.jackpots || []);
    } catch {
      /* keep empty state */
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmaker.slug]);

  const stats = useMemo(() => {
    const pool = jackpots.reduce((s, j) => s + parseAmount(j.jackpotAmount), 0);
    const games = jackpots.reduce((s, j) => s + j.games.length, 0);
    const next = jackpots
      .map((j) => new Date(j.deadline).getTime())
      .filter((t) => !Number.isNaN(t) && t > Date.now())
      .sort((a, b) => a - b)[0];
    return [
      { icon: '🏆', label: 'Active Jackpots', value: String(jackpots.length) },
      { icon: '🎯', label: 'Games Covered', value: String(games) },
      { icon: '💰', label: 'Prize Pool', value: formatKES(pool) },
      { icon: '📅', label: 'Next Deadline', value: next ? shortDate(new Date(next).toISOString()) : 'TBA' },
    ];
  }, [jackpots]);

  return (
    <div id="jp" className="-mt-3 sm:-mt-4">
      <div className="mx-auto max-w-[1440px] space-y-2.5 px-2 py-3 sm:space-y-3 sm:px-4 sm:py-5">

        {/* ── Hero ── */}
        <section className="jp-hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/jackpots/hero.jpg" alt="" aria-hidden="true" className="jp-hero-img" />
          <div className="jp-hero-shade" />
          <div className="relative z-10 flex min-h-[140px] flex-col justify-between gap-3 px-4 py-4 sm:min-h-[170px] sm:flex-row sm:items-center sm:px-8 sm:py-6">
            <div className="min-w-0">
              <Link href="/jackpots" className="inline-flex items-center gap-1 text-[10px] font-bold text-[#a9bce0] hover:text-white">
                <ArrowLeft className="h-3 w-3" /> All Jackpots
              </Link>
              <h1 className="mt-1 text-[24px] font-black leading-none text-white sm:text-4xl xl:text-5xl">
                {bookmaker.name} <span className="jp-gold">Jackpots</span>
              </h1>
              <p className="mt-1 text-xs font-semibold text-[#d7e6ff] sm:text-base">
                {bookmaker.jackpotTypes.join(' · ')}
              </p>
              <p className="mt-1 hidden max-w-xl text-xs text-[#a9bce0] sm:block">
                Free AI picks with confidence ratings, banker selections and double-chance tips.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="grid h-12 w-12 place-items-center rounded-xl text-sm font-black text-white shadow-lg" style={{ background: bookmaker.color }}>
                {bookmaker.name.slice(0, 2).toUpperCase()}
              </div>
              <a href={bookmaker.website} target="_blank" rel="noopener noreferrer" className="jp-btn-gold px-3 py-2 text-[11px]">
                Visit {bookmaker.name} <ExternalLink className="h-3 w-3" />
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
                <RefreshCw className="h-4 w-4 animate-spin" /> Loading {bookmaker.name} jackpots…
              </div>
            ) : jackpots.length === 0 ? (
              <div className="jp-card px-4 py-10 text-center">
                <div className="text-3xl">🏆</div>
                <p className="mt-2 text-sm font-bold text-white">No active {bookmaker.name} jackpots</p>
                <p className="mx-auto mt-1 max-w-sm text-xs text-[#93a7ca]">
                  {bookmaker.name} usually offers {bookmaker.jackpotTypes.join(', ')}. Check back when the next round is published.
                </p>
                <a href={bookmaker.website} target="_blank" rel="noopener noreferrer" className="jp-btn-gold mt-3 px-4 py-1.5 text-xs">
                  Visit {bookmaker.name} <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ) : (
              jackpots.map((j) => <JackpotCard key={j.id} jackpot={j} color={bookmaker.color} />)
            )}

            {!loading && settled.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="jp-sub">Previous Jackpots</h2>
                  <Link href="/jackpots/results" className="text-[10px] font-bold jp-gold hover:underline">Full history →</Link>
                </div>
                {settled.slice(0, 4).map((j) => (
                  <SettledCard key={j.id} jackpot={j} color={bookmaker.color} />
                ))}
              </section>
            )}
          </div>

          {/* ── Sidebar ── */}
          <aside className="space-y-2.5 sm:space-y-3">
            <section className="jp-card p-3">
              <h3 className="jp-title mb-1">📖 How to Play</h3>
              <ol className="space-y-1 text-[11px] text-[#a9bce0]">
                <li><span className="font-bold jp-gold">1.</span> Pick the result of every game: 1, X or 2.</li>
                <li><span className="font-bold jp-gold">2.</span> Start with the highest-confidence bankers.</li>
                <li><span className="font-bold jp-gold">3.</span> Use double chance on tight fixtures.</li>
                <li><span className="font-bold jp-gold">4.</span> Submit before the first kick-off.</li>
              </ol>
              <Link href="/betting-academy" className="jp-btn-gold mt-2 w-full py-1.5 text-[11px]">Read Guide →</Link>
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
    </div>
  );
}
