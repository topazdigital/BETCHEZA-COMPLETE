'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { SUPPORTED_BOOKMAKERS } from '@/lib/jackpot-types';
import type { Jackpot } from '@/lib/jackpot-types';
import { JackpotGamesTable } from '@/components/jackpots/jackpot-round';
import { JackpotNotifyButton } from '@/components/jackpots/jackpot-notify-button';
import {
  countdownLabel,
  formatDeadline,
  formatKES,
  jackpotTypeName,
  parseAmount,
  pickText,
  shortDate,
} from '@/components/jackpots/jackpot-theme';

type Tab = 'all' | 'active' | 'upcoming' | 'results';

const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'all', label: 'All Jackpots', icon: '🏆' },
  { id: 'active', label: 'Active', icon: '🟢' },
  { id: 'upcoming', label: 'Upcoming', icon: '📅' },
  { id: 'results', label: 'Results', icon: '✅' },
];

const DAY_MS = 24 * 60 * 60 * 1000;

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

function amountOf(j: Jackpot): number {
  return parseAmount(j.jackpotAmount);
}

function deadlineMs(j: Jackpot): number {
  const t = new Date(j.deadline).getTime();
  return Number.isNaN(t) ? 0 : t;
}

// A round that closed more than a day ago must be settled, not shown as active.
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
function isStale(j: Jackpot): boolean {
  const t = deadlineMs(j);
  return t > 0 && Date.now() - t > STALE_AFTER_MS;
}

export default function JackpotsBoard() {
  const [active, setActive] = useState<Jackpot[]>([]);
  const [settled, setSettled] = useState<Jackpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [a, s] = await Promise.all([
          fetch('/api/jackpot?active=true', { cache: 'no-store' }).then((r) => r.json()),
          fetch('/api/jackpot?settled=true', { cache: 'no-store' }).then((r) => r.json()),
        ]);
        if (!alive) return;
        setActive(
          ((a as { jackpots?: Jackpot[] }).jackpots || []).filter(
            (j) => !isStale(j) && (j.games.length > 0 || amountOf(j) > 0)
          )
        );
        setSettled((s as { jackpots?: Jackpot[] }).jackpots || []);
      } catch {
        /* keep empty state */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Group by bookmaker order, then biggest prize first.
  const sortedActive = useMemo(() => {
    const order = (slug: string) => {
      const i = SUPPORTED_BOOKMAKERS.findIndex((b) => b.slug === slug);
      return i < 0 ? 99 : i;
    };
    return [...active].sort(
      (a, b) => order(a.bookmakerSlug) - order(b.bookmakerSlug) || amountOf(b) - amountOf(a)
    );
  }, [active]);

  const tiles = useMemo(() => {
    const now = Date.now();
    if (tab === 'active') return sortedActive.filter((j) => deadlineMs(j) - now <= DAY_MS);
    if (tab === 'upcoming') return sortedActive.filter((j) => deadlineMs(j) - now > DAY_MS);
    return sortedActive;
  }, [sortedActive, tab]);

  const selected = useMemo(() => {
    const found = sortedActive.find((j) => j.id === selectedId);
    return found || sortedActive[0] || null;
  }, [sortedActive, selectedId]);

  const stats = useMemo(() => {
    const pool = sortedActive.reduce((sum, j) => sum + amountOf(j), 0);
    const games = sortedActive.reduce((sum, j) => sum + j.games.length, 0);
    const next = sortedActive
      .map((j) => deadlineMs(j))
      .filter((t) => t > Date.now())
      .sort((a, b) => a - b)[0];
    return [
      { icon: '🏆', label: 'Active Jackpots', value: String(sortedActive.length) },
      { icon: '🎯', label: 'Games Covered', value: String(games) },
      { icon: '💰', label: 'Total Prize Pool', value: formatKES(pool) },
      { icon: '📅', label: 'Next Deadline', value: next ? shortDate(new Date(next).toISOString()) : 'TBA' },
    ];
  }, [sortedActive]);

  // Best pick from each active jackpot, so the sidebar covers every bookmaker.
  const bankers = useMemo(() => {
    const rows: Array<{ id: string; bookmaker: string; type: string; pick: string; conf: number }> = [];
    for (const j of sortedActive) {
      const best = [...j.games]
        .filter((g) => g.aiPrediction || g.prediction)
        .sort((a, b) => (b.aiConfidence ?? 0) - (a.aiConfidence ?? 0))[0];
      if (!best) continue;
      rows.push({
        id: `${j.id}-${best.id}`,
        bookmaker: j.bookmakerName,
        type: jackpotTypeName(j.title, j.bookmakerName),
        pick: pickText(best.aiPrediction || best.prediction, best.home, best.away),
        conf: best.aiConfidence ?? 0,
      });
    }
    return rows.sort((a, b) => b.conf - a.conf).slice(0, 4);
  }, [sortedActive]);

  const recentResults = settled.slice(0, 3);
  const pastResults = settled.slice(0, 4);

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Stats strip */}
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

      {/* Tabs */}
      <div className="grid grid-cols-4 items-center gap-1 pb-0.5 sm:flex sm:flex-wrap">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`jp-tab justify-center sm:justify-start ${tab === t.id ? 'on' : ''}`}>
            <span className="hidden text-[11px] leading-none sm:inline">{t.icon}</span>
            <span className="sm:hidden">{t.id === 'all' ? 'All' : t.label}</span>
            <span className="hidden sm:inline">{t.label}</span>
            {t.id === 'all' && sortedActive.length > 0 && <span className="rounded-full bg-white/20 px-1.5 text-[9px] font-bold">{sortedActive.length}</span>}
          </button>
        ))}
        <div className="ml-auto hidden shrink-0 pl-2 sm:block">
          <JackpotNotifyButton className="h-7 text-[10px]" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* ── Main column ── */}
        <div className="min-w-0 space-y-2.5 sm:space-y-3">
          {/* Jackpot tiles */}
          {loading ? (
            <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="jp-card h-[132px] animate-pulse" />
              ))}
            </div>
          ) : tiles.length === 0 ? (
            <div className="jp-card px-4 py-8 text-center">
              <div className="text-3xl">🏆</div>
              <p className="mt-2 text-sm font-bold text-white">No jackpots in this tab right now</p>
              <p className="mt-1 text-xs text-[#93a7ca]">New rounds appear here as soon as the bookmakers publish them.</p>
              <button onClick={() => setTab('all')} className="jp-btn-gold mt-3 px-4 py-1.5 text-xs">Show all jackpots</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
              {tiles.slice(0, 8).map((j) => {
                const isOn = selected?.id === j.id;
                return (
                  <div
                    key={j.id}
                    onClick={() => setSelectedId(j.id)}
                    className={`jp-tile flex cursor-pointer flex-col p-2.5 text-center ${isOn ? 'on' : ''}`}
                  >
                    <div className="truncate text-[11px] font-extrabold text-white">{j.bookmakerName}</div>
                    <div className="truncate text-[10px] font-extrabold uppercase tracking-wide jp-gold">
                      {jackpotTypeName(j.title, j.bookmakerName)}
                    </div>
                    <div className="mt-1.5 text-[9px] uppercase tracking-wider text-[#93a7ca]">Prize Pool</div>
                    <div className="text-base font-black leading-tight jp-gold tabular-nums sm:text-lg">{formatKES(amountOf(j))}</div>
                    <div className="mt-1 text-[10px] leading-tight text-[#a9bce0]">
                      🎯 {j.games.length} Games · Ends: {shortDate(j.deadline)}
                    </div>
                    <div className="mt-1 text-[10px] font-semibold text-[#dbe7ff]">
                      <Countdown iso={j.deadline} />
                    </div>
                    <Link
                      href={`/jackpots/${j.bookmakerSlug}`}
                      onClick={(e) => e.stopPropagation()}
                      className="jp-btn-gold mt-2 w-full py-1.5 text-[11px]"
                    >
                      View Predictions →
                    </Link>
                  </div>
                );
              })}
            </div>
          )}

          {/* Current round / results */}
          {tab === 'results' ? (
            <section className="jp-card overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
                <h2 className="jp-title">✅ Past Jackpot Results</h2>
                <Link href="/jackpots/results" className="text-[10px] font-bold jp-gold hover:underline">View All →</Link>
              </div>
              {settled.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-[#93a7ca]">No settled jackpots yet. Results appear after the final match.</p>
              ) : (
                <div className="divide-y divide-white/5">
                  {settled.slice(0, 8).map((j) => {
                    const winners = j.result?.winnersCount ?? 0;
                    return (
                      <div key={j.id} className="flex items-center gap-2 px-3 py-2 sm:px-4">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-bold text-white">{j.title}</div>
                          <div className="text-[10px] text-[#93a7ca]">
                            {shortDate(j.result?.settledAt || j.updatedAt)} · {j.games.length} games
                          </div>
                        </div>
                        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${winners > 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/10 text-[#a9bce0]'}`}>
                          {winners > 0 ? `${winners} won` : 'Rollover'}
                        </span>
                        <span className="shrink-0 text-[11px] font-extrabold jp-gold tabular-nums">{formatKES(amountOf(j))}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : selected ? (
            <section className="jp-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5 sm:px-4">
                <h2 className="jp-title min-w-0 truncate">🏆 {selected.title} – Current Round</h2>
                <span className="text-[10px] font-bold text-[#a9bce0]">⏱ Ends: {formatDeadline(selected.deadline)}</span>
              </div>
              <div className="px-2 py-2 sm:px-3">
                <JackpotGamesTable games={selected.games} initialRows={5} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-3 py-2 sm:px-4">
                <p className="min-w-0 flex-1 truncate text-[10px] text-[#a9bce0]">
                  💡 {selected.aiAnalysis || 'Back the highest-confidence picks to anchor your slip.'}
                </p>
                <Link href={`/jackpots/${selected.bookmakerSlug}`} className="shrink-0 text-[10px] font-bold jp-gold hover:underline">
                  Full Analysis →
                </Link>
              </div>
            </section>
          ) : null}

          {/* Past results strip */}
          {pastResults.length > 0 && tab !== 'results' && (
            <section className="jp-card p-2.5 sm:p-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="jp-title">🏅 Past Jackpot Results</h3>
                <Link href="/jackpots/results" className="text-[10px] font-bold jp-gold hover:underline">View All Results →</Link>
              </div>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                {pastResults.map((j) => {
                  const bk = SUPPORTED_BOOKMAKERS.find((b) => b.slug === j.bookmakerSlug);
                  const winners = j.result?.winnersCount ?? 0;
                  return (
                    <div key={j.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
                      <div className="flex items-center gap-1.5">
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded text-[8px] font-black text-white" style={{ background: bk?.color || '#334155' }}>
                          {j.bookmakerName.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="truncate text-[10px] font-bold text-white">{jackpotTypeName(j.title, j.bookmakerName)}</span>
                      </div>
                      <div className="mt-1 text-[9px] text-[#93a7ca]">{shortDate(j.result?.settledAt || j.updatedAt)}</div>
                      <div className="mt-0.5 truncate text-[10px] font-extrabold jp-gold">
                        {winners > 0 ? `Won – ${formatKES(amountOf(j))}` : `Rollover – ${formatKES(amountOf(j))}`}
                      </div>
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
            <div className="mb-2 flex items-center justify-between">
              <h3 className="jp-title">⭐ Banker Picks</h3>
              <Link href="/jackpots/results" className="text-[10px] font-bold jp-gold hover:underline">View All →</Link>
            </div>
            {bankers.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-[#93a7ca]">Banker picks appear when the AI rates the fixtures.</p>
            ) : (
              <div className="space-y-2">
                {bankers.map((b) => (
                  <div key={b.id} className="flex items-start gap-2">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-[9px] font-bold text-emerald-400">✓</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-bold text-white">{b.bookmaker} {b.type}</div>
                      <div className="truncate text-[10px] text-[#a9bce0]">{b.pick}</div>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold jp-gold tabular-nums">{b.conf}%</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="jp-card p-3">
            <h3 className="jp-title mb-1">📖 Jackpot Guide</h3>
            <p className="text-[11px] leading-relaxed text-[#a9bce0]">Learn how to play, maximise your chances and win big.</p>
            <Link href="/betting-academy" className="jp-btn-gold mt-2 w-full py-1.5 text-[11px]">Read Guide →</Link>
          </section>

          <section className="jp-card p-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="jp-title">🏆 Recent Jackpot Results</h3>
              <Link href="/jackpots/results" className="text-[10px] font-bold jp-gold hover:underline">View All →</Link>
            </div>
            {recentResults.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-[#93a7ca]">No results yet.</p>
            ) : (
              <div className="space-y-2">
                {recentResults.map((j) => {
                  const winners = j.result?.winnersCount ?? 0;
                  return (
                    <div key={j.id} className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-bold text-white">{j.title}</div>
                        <div className="text-[9px] text-[#93a7ca]">{shortDate(j.result?.settledAt || j.updatedAt)}</div>
                      </div>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${winners > 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/10 text-[#a9bce0]'}`}>
                        {winners > 0 ? 'Won' : 'Rollover'}
                      </span>
                      <span className="shrink-0 text-[10px] font-extrabold jp-gold tabular-nums">{formatKES(amountOf(j))}</span>
                    </div>
                  );
                })}
              </div>
            )}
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
    </div>
  );
}
